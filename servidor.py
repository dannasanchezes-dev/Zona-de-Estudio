import json
import os
import secrets
import sqlite3
import time
from datetime import datetime
from functools import wraps
from urllib.parse import urlencode

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, redirect, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()

CARPETA = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(CARPETA, 'zona_estudio.db')
GOOGLE_AUTORIZACION = 'https://accounts.google.com/o/oauth2/v2/auth'
GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'
GOOGLE_API = 'https://classroom.googleapis.com/v1'

app = Flask(__name__, static_folder='.', static_url_path='')
app.secret_key = os.getenv('SECRET_KEY') or secrets.token_hex(32)
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['SESSION_COOKIE_SECURE'] = os.getenv('COOKIE_SECURE', 'false').lower() == 'true'
app.config['MAX_CONTENT_LENGTH'] = 1 * 1024 * 1024


def db():
    conexion = sqlite3.connect(DB)
    conexion.row_factory = sqlite3.Row
    return conexion


def preparar_base_datos():
    with db() as con:
        con.execute('''CREATE TABLE IF NOT EXISTS usuarios(
            id INTEGER PRIMARY KEY, nombre TEXT NOT NULL,
            correo TEXT UNIQUE NOT NULL, clave TEXT NOT NULL)''')
        con.execute('''CREATE TABLE IF NOT EXISTS datos_usuario(
            usuario_id INTEGER PRIMARY KEY, datos TEXT NOT NULL,
            FOREIGN KEY(usuario_id) REFERENCES usuarios(id))''')
        con.execute('''CREATE TABLE IF NOT EXISTS tokens_classroom(
            usuario_id INTEGER PRIMARY KEY, token TEXT NOT NULL,
            FOREIGN KEY(usuario_id) REFERENCES usuarios(id))''')


def requiere_sesion(funcion):
    @wraps(funcion)
    def revisar(*args, **kwargs):
        if not session.get('usuario_id'):
            return jsonify({'error': 'Inicia sesión para continuar.'}), 401
        return funcion(*args, **kwargs)
    return revisar


def credenciales_google():
    return bool(os.getenv('GOOGLE_CLIENT_ID') and os.getenv('GOOGLE_CLIENT_SECRET'))


def url_retorno_google():
    return os.getenv('GOOGLE_REDIRECT_URI', 'http://localhost:5000/api/classroom/retorno')


def obtener_token_classroom(usuario_id):
    with db() as con:
        fila = con.execute(
            'SELECT token FROM tokens_classroom WHERE usuario_id=?',
            (usuario_id,)
        ).fetchone()

    if not fila:
        return None, 'Primero conecta tu cuenta de Google Classroom.', 400

    token = json.loads(fila['token'])
    vence = float(token.get('expires_at', 0))

    if vence and time.time() >= vence - 60:
        refresh_token = token.get('refresh_token')
        if not refresh_token:
            return None, 'La autorización venció. Desconecta y vuelve a conectar Google Classroom.', 401
        if not credenciales_google():
            return None, 'Faltan las credenciales de Google en el archivo .env.', 503

        try:
            respuesta = requests.post(GOOGLE_TOKEN, data={
                'client_id': os.getenv('GOOGLE_CLIENT_ID'),
                'client_secret': os.getenv('GOOGLE_CLIENT_SECRET'),
                'refresh_token': refresh_token,
                'grant_type': 'refresh_token'
            }, timeout=30)
            respuesta.raise_for_status()
            nuevo_token = respuesta.json()
            token.update(nuevo_token)
            token['refresh_token'] = refresh_token
            token['expires_at'] = time.time() + int(nuevo_token.get('expires_in', 3600))
            with db() as con:
                con.execute(
                    'UPDATE tokens_classroom SET token=? WHERE usuario_id=?',
                    (json.dumps(token), usuario_id)
                )
        except requests.RequestException:
            return None, 'No se pudo renovar la autorización. Vuelve a conectar Classroom.', 401

    access_token = token.get('access_token')
    if not access_token:
        return None, 'No se encontró una autorización válida. Vuelve a conectar Classroom.', 401
    return access_token, None, 200


def pedir_google(url, access_token, params=None):
    try:
        respuesta = requests.get(
            url,
            headers={'Authorization': 'Bearer ' + access_token},
            params=params or {},
            timeout=30
        )
        respuesta.raise_for_status()
        return respuesta.json(), None
    except requests.HTTPError as error:
        codigo = error.response.status_code if error.response is not None else 502
        if codigo == 401:
            return None, 'Google rechazó la autorización. Vuelve a conectar tu cuenta.'
        if codigo == 403:
            return None, 'Google no permitió consultar estos datos. Revisa los permisos de Classroom.'
        return None, 'Google Classroom no pudo responder la consulta.'
    except requests.RequestException:
        return None, 'No fue posible comunicarse con Google Classroom. Revisa tu conexión.'


@app.route('/')
def inicio():
    pagina = 'index.html' if session.get('usuario_id') else 'login.html'
    return send_from_directory(CARPETA, pagina)


@app.route('/api/registro', methods=['POST'])
def registro():
    datos = request.get_json(silent=True) or {}
    nombre = str(datos.get('nombre', '')).strip()
    correo = str(datos.get('correo', '')).strip().lower()
    clave = str(datos.get('contrasena', ''))

    if not nombre or not correo or len(clave) < 6:
        return jsonify({'error': 'Completa los datos. La contraseña debe tener mínimo 6 caracteres.'}), 400
    if len(nombre) > 100 or len(correo) > 180 or '@' not in correo:
        return jsonify({'error': 'Revisa el nombre y el correo electrónico.'}), 400

    try:
        with db() as con:
            cur = con.execute(
                'INSERT INTO usuarios(nombre,correo,clave) VALUES(?,?,?)',
                (nombre, correo, generate_password_hash(clave))
            )
            datos_iniciales = {
                'materias': [], 'tareas': [], 'evaluaciones': [],
                'miniNotas': [], 'historial': []
            }
            con.execute(
                'INSERT INTO datos_usuario(usuario_id,datos) VALUES(?,?)',
                (cur.lastrowid, json.dumps(datos_iniciales, ensure_ascii=False))
            )
        session.clear()
        session['usuario_id'] = cur.lastrowid
        return jsonify({'ok': True})
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Ese correo ya tiene una cuenta.'}), 409


@app.route('/api/login', methods=['POST'])
def login():
    datos = request.get_json(silent=True) or {}
    correo = str(datos.get('correo', '')).strip().lower()
    clave = str(datos.get('contrasena', ''))
    with db() as con:
        usuario = con.execute(
            'SELECT * FROM usuarios WHERE correo=?', (correo,)
        ).fetchone()
    if not usuario or not check_password_hash(usuario['clave'], clave):
        return jsonify({'error': 'El correo o la contraseña no son correctos.'}), 401
    session.clear()
    session['usuario_id'] = usuario['id']
    return jsonify({'ok': True})


@app.route('/api/sesion')
def sesion():
    return jsonify({'activa': bool(session.get('usuario_id'))})


@app.route('/api/salir', methods=['POST'])
def salir():
    session.clear()
    return jsonify({'ok': True})


@app.route('/api/datos', methods=['GET', 'PUT'])
@requiere_sesion
def datos_usuario():
    usuario_id = session['usuario_id']
    with db() as con:
        if request.method == 'GET':
            fila = con.execute(
                'SELECT datos FROM datos_usuario WHERE usuario_id=?',
                (usuario_id,)
            ).fetchone()
            return jsonify(json.loads(fila['datos']) if fila else {})

        datos = request.get_json(silent=True) or {}
        campos = ['materias', 'tareas', 'evaluaciones', 'miniNotas', 'historial']
        datos_guardar = {campo: datos.get(campo, []) for campo in campos}
        con.execute(
            'INSERT OR REPLACE INTO datos_usuario(usuario_id,datos) VALUES(?,?)',
            (usuario_id, json.dumps(datos_guardar, ensure_ascii=False))
        )
    return jsonify({'ok': True})


# EVALUACIONES CON IA


def pedir_ia(prompt):
    try:
        respuesta = requests.post(
            'http://localhost:11434/api/chat',
            json={
                'model': 'qwen2.5:3b',
                'messages': [
                    {
                        'role': 'system',
                        'content': (
                            'Eres un profesor universitario. '
                            'Crea evaluaciones educativas claras. '
                            'Devuelve únicamente JSON válido.'
                        )
                    },
                    {
                        'role': 'user',
                        'content': prompt
                    }
                ],
                'format': 'json',
                'stream': False,
                'options': {
                    'temperature': 0.3
                }
            },
            timeout=180
        )

        respuesta.raise_for_status()
        contenido = respuesta.json()['message']['content']

        return json.loads(contenido), None

    except requests.ConnectionError:
        return None, 'No se pudo conectar con Ollama. Comprueba que esté abierto.'

    except requests.Timeout:
        return None, 'La generación tardó demasiado. Intenta nuevamente.'

    except (requests.RequestException, ValueError, KeyError):
        return None, 'No se pudo generar la evaluación. Comprueba que el modelo esté instalado.'




@app.route('/api/ia/estado')
@requiere_sesion
def ia_estado():
    try:
        respuesta = requests.get(
            'http://localhost:11434/api/tags',
            timeout=5
        )
        respuesta.raise_for_status()

        modelos = respuesta.json().get('models', [])
        instalado = any(
            modelo.get('name', '').startswith('qwen2.5:3b')
            for modelo in modelos
        )

        if instalado:
            mensaje = 'Inteligencia artificial local disponible.'
        else:
            mensaje = 'No se encontró el modelo Qwen 2.5:3b.'

        return jsonify({
            'configurada': instalado,
            'modelo': 'qwen2.5:3b',
            'mensaje': mensaje
        })

    except requests.RequestException:
        return jsonify({
            'configurada': False,
            'modelo': 'qwen2.5:3b',
            'mensaje': 'Ollama no está disponible. Comprueba que esté abierto.'
        })


@app.route('/api/ia/evaluacion', methods=['POST'])
@requiere_sesion
def evaluacion_ia():
    datos = request.get_json(silent=True) or {}
    tema = str(datos.get('tema', '')).strip()
    dificultad = str(datos.get('dificultad', 'Intermedia'))
    try:
        cantidad = int(datos.get('cantidad', 5))
    except (TypeError, ValueError):
        return jsonify({'error': 'La cantidad de preguntas no es válida.'}), 400

    if not tema or len(tema) > 180:
        return jsonify({'error': 'Escribe un tema de máximo 180 caracteres.'}), 400
    if dificultad not in ['Básica', 'Intermedia', 'Avanzada']:
        return jsonify({'error': 'Selecciona un nivel de dificultad válido.'}), 400
    if cantidad < 3 or cantidad > 8:
        return jsonify({'error': 'Selecciona entre 3 y 8 preguntas.'}), 400

    prompt = f'''Crea exactamente {cantidad} preguntas de selección múltiple sobre el tema: {tema}.
Nivel de dificultad: {dificultad}.
Cada pregunta debe tener cuatro opciones diferentes y una sola respuesta correcta.
Las preguntas deben ser claras, apropiadas para un estudiante universitario y no repetirse.
Devuelve este formato JSON, sin texto adicional:
{{"preguntas":[{{"pregunta":"Enunciado","opciones":["Opción A","Opción B","Opción C","Opción D"],"correcta":0,"explicacion":"Explicación breve de la respuesta"}}]}}
El campo correcta debe ser un número entero entre 0 y 3 que indique la posición de la opción correcta.'''

    resultado, error = pedir_ia(prompt)
    if error:
        return jsonify({'error': error}), 503

    preguntas = resultado.get('preguntas', []) if isinstance(resultado, dict) else []
    preguntas_validas = []
    for pregunta in preguntas:
        if not isinstance(pregunta, dict):
            continue
        opciones = pregunta.get('opciones')
        correcta = pregunta.get('correcta')
        if (isinstance(pregunta.get('pregunta'), str)
                and isinstance(opciones, list) and len(opciones) == 4
                and all(isinstance(opcion, str) and opcion.strip() for opcion in opciones)
                and isinstance(correcta, int) and 0 <= correcta <= 3):
            preguntas_validas.append({
                'pregunta': pregunta['pregunta'].strip(),
                'opciones': [opcion.strip() for opcion in opciones],
                'correcta': correcta,
                'explicacion': str(pregunta.get('explicacion', ''))[:600]
            })

    if len(preguntas_validas) != cantidad:
        return jsonify({'error': 'La evaluación generada no cumplió el formato solicitado. Intenta nuevamente.'}), 502
    return jsonify({'tema': tema, 'dificultad': dificultad, 'preguntas': preguntas_validas})


# GOOGLE CLASSROOM
@app.route('/api/classroom/estado')
@requiere_sesion
def classroom_estado():
    with db() as con:
        fila = con.execute(
            'SELECT token FROM tokens_classroom WHERE usuario_id=?',
            (session['usuario_id'],)
        ).fetchone()
    configurado = credenciales_google()
    conectado = bool(fila)
    if conectado:
        mensaje = 'Tu cuenta de Google Classroom está conectada.'
    elif configurado:
        mensaje = 'Google está configurado. Conecta tu cuenta para consultar cursos y actividades.'
    else:
        mensaje = 'Falta configurar Google Cloud y las credenciales OAuth en .env.'
    return jsonify({'configurado': configurado, 'conectado': conectado, 'mensaje': mensaje})


@app.route('/api/classroom/conectar')
@requiere_sesion
def classroom_conectar():
    if not credenciales_google():
        return jsonify({'error': 'Configura GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en .env.'}), 503

    estado = secrets.token_urlsafe(32)
    session['google_state'] = estado
    parametros = {
        'client_id': os.getenv('GOOGLE_CLIENT_ID'),
        'redirect_uri': url_retorno_google(),
        'response_type': 'code',
        'scope': 'https://www.googleapis.com/auth/classroom.courses.readonly https://www.googleapis.com/auth/classroom.coursework.students.readonly',
        'access_type': 'offline',
        'prompt': 'consent',
        'include_granted_scopes': 'true',
        'state': estado
    }
    return redirect(GOOGLE_AUTORIZACION + '?' + urlencode(parametros))


@app.route('/api/classroom/retorno')
def classroom_retorno():
    estado_guardado = session.get('google_state')
    estado_recibido = request.args.get('state')
    if not session.get('usuario_id') or not estado_guardado or estado_recibido != estado_guardado:
        return 'La autorización no coincide con la sesión. Vuelve a intentarlo desde Zona de Estudio.', 400
    session.pop('google_state', None)

    if request.args.get('error'):
        return redirect('/index.html#classroom')
    codigo = request.args.get('code')
    if not codigo or not credenciales_google():
        return 'No se recibió el código de autorización o faltan las credenciales de Google.', 400

    try:
        respuesta = requests.post(GOOGLE_TOKEN, data={
            'code': codigo,
            'client_id': os.getenv('GOOGLE_CLIENT_ID'),
            'client_secret': os.getenv('GOOGLE_CLIENT_SECRET'),
            'redirect_uri': url_retorno_google(),
            'grant_type': 'authorization_code'
        }, timeout=30)
        respuesta.raise_for_status()
        token_nuevo = respuesta.json()
        token_nuevo['expires_at'] = time.time() + int(token_nuevo.get('expires_in', 3600))

        with db() as con:
            anterior = con.execute(
                'SELECT token FROM tokens_classroom WHERE usuario_id=?',
                (session['usuario_id'],)
            ).fetchone()
            if not token_nuevo.get('refresh_token') and anterior:
                token_anterior = json.loads(anterior['token'])
                token_nuevo['refresh_token'] = token_anterior.get('refresh_token')
            con.execute(
                'INSERT OR REPLACE INTO tokens_classroom(usuario_id,token) VALUES(?,?)',
                (session['usuario_id'], json.dumps(token_nuevo))
            )
        return redirect('/index.html#classroom')
    except requests.RequestException:
        return 'No se pudo completar la conexión con Google. Revisa las credenciales y la URL de retorno.', 400


@app.route('/api/classroom/sincronizar')
@requiere_sesion
def classroom_sincronizar():
    access_token, error, codigo = obtener_token_classroom(session['usuario_id'])
    if error:
        return jsonify({'error': error}), codigo

    cursos = []
    siguiente_pagina = None
    while True:
        parametros = {'courseStates': 'ACTIVE', 'pageSize': 100}
        if siguiente_pagina:
            parametros['pageToken'] = siguiente_pagina
        datos_cursos, error = pedir_google(GOOGLE_API + '/courses', access_token, parametros)
        if error:
            return jsonify({'error': error}), 502

        for curso in datos_cursos.get('courses', []):
            actividades = []
            pagina_trabajos = None
            while True:
                parametros_trabajos = {'pageSize': 100, 'orderBy': 'dueDate asc'}
                if pagina_trabajos:
                    parametros_trabajos['pageToken'] = pagina_trabajos
                datos_trabajos, error = pedir_google(
                    GOOGLE_API + '/courses/' + str(curso['id']) + '/courseWork',
                    access_token,
                    parametros_trabajos
                )
                if error:
                    return jsonify({'error': error}), 502
                for actividad in datos_trabajos.get('courseWork', []):
                    fecha = actividad.get('dueDate')
                    hora = actividad.get('dueTime', {})
                    fecha_entrega = None
                    if fecha:
                        fecha_entrega = '{:04d}-{:02d}-{:02d}'.format(
                            fecha.get('year', 0), fecha.get('month', 0), fecha.get('day', 0)
                        )
                        if hora:
                            fecha_entrega += ' {:02d}:{:02d}'.format(
                                hora.get('hours', 0), hora.get('minutes', 0)
                            )
                    actividades.append({
                        'id': actividad.get('id'),
                        'titulo': actividad.get('title', 'Actividad sin título'),
                        'descripcion': actividad.get('description', ''),
                        'fechaEntrega': fecha_entrega,
                        'estado': actividad.get('state', ''),
                        'enlace': actividad.get('alternateLink', '')
                    })
                pagina_trabajos = datos_trabajos.get('nextPageToken')
                if not pagina_trabajos:
                    break

            cursos.append({
                'id': curso.get('id'),
                'curso': curso.get('name', 'Curso sin nombre'),
                'seccion': curso.get('section', ''),
                'profesor': curso.get('ownerId', ''),
                'actividades': actividades
            })

        siguiente_pagina = datos_cursos.get('nextPageToken')
        if not siguiente_pagina:
            break

    return jsonify({'cursos': cursos, 'cantidadCursos': len(cursos)})


@app.route('/api/classroom/desconectar', methods=['POST'])
@requiere_sesion
def classroom_desconectar():
    with db() as con:
        con.execute(
            'DELETE FROM tokens_classroom WHERE usuario_id=?',
            (session['usuario_id'],)
        )
    return jsonify({'ok': True})


if __name__ == '__main__':
    preparar_base_datos()
    print('Zona de Estudio está iniciando...')
    print('Abre http://localhost:5000 en tu navegador.')
    app.run(host='127.0.0.1', port=5000, debug=False)
