let materias = [];
let tareas = [];
let evaluaciones = [];
let miniNotas = [];
let historial = [];
function agregarMateria() {
    let nombre = document.getElementById("nombreMateria").value; let profesor = document.getElementById("profesorMateria").value;
    if (nombre === "") {
        alert("Escribe el nombre de la materia."); return;
    }
    materias.push({
        id: Date.now(),
        nombre: nombre,
        profesor: profesor
    });
    guardarDatos(); document.getElementById("nombreMateria").value = ""; document.getElementById("profesorMateria").value = ""; mostrarMaterias(); actualizarSelectorMaterias(); actualizarResumen(); }
function mostrarMaterias() {
    let lista = document.getElementById("listaMaterias"); lista.innerHTML = "";
    if (materias.length === 0) {
        lista.innerHTML = "<p>No tienes materias registradas todavía.</p>"; return;
    }
    materias.forEach(function(materia) {
        lista.innerHTML += `
            <div class="elemento">
                <div class="elemento-info">
                    <h3>${materia.nombre}</h3>
                    <p>Profesor: ${materia.profesor || "No registrado"}</p>
                </div>
                <button onclick="eliminarMateria(${materia.id})">
                    Eliminar
                </button>
            </div>
        `;
    });
}
function eliminarMateria(id) {
    if (!confirm("¿Quieres eliminar esta materia?")) {
        return;
    }
    materias = materias.filter(function(materia) {
        return materia.id !== id;
    });
    guardarDatos(); mostrarMaterias(); actualizarSelectorMaterias(); mostrarEvaluaciones(); mostrarTareas(); actualizarResumen(); }
function actualizarSelectorMaterias() {
    let selector = document.getElementById("materiaTarea");
    selector.innerHTML =
        '<option value="">Seleccionar materia</option>';
    materias.forEach(function(materia) {
        selector.innerHTML += `
            <option value="${materia.id}">
                ${materia.nombre}
            </option>
        `;
    });
    let selectorEvaluacion = document.getElementById("materiaEvaluacion");
    if (selectorEvaluacion) {
        selectorEvaluacion.innerHTML = '<option value="">Seleccionar materia</option>';
        materias.forEach(function(materia) {
            selectorEvaluacion.innerHTML += `<option value="${materia.id}">${materia.nombre}</option>`;
        });
    }
}
function agregarTarea() {
    let nombre = document.getElementById("nombreTarea").value; let materiaId = document.getElementById("materiaTarea").value; let fecha = document.getElementById("fechaTarea").value;
    if (nombre === "") {
        alert("Escribe el nombre de la tarea."); return;
    }
    if (materiaId === "") {
        alert("Selecciona una materia."); return;
    }
    if (fecha === "") {
        alert("Selecciona una fecha de entrega."); return;
    }
    tareas.push({
        id: Date.now(),
        nombre: nombre,
        materiaId: Number(materiaId),
        fecha: fecha,
        completada: false
    });
    guardarDatos(); document.getElementById("nombreTarea").value = "";
    document.getElementById("materiaTarea").value = ""; document.getElementById("fechaTarea").value = ""; mostrarTareas(); actualizarResumen(); actualizarMensajeZix();
}
function mostrarTareas() {
    let lista = document.getElementById("listaTareas"); lista.innerHTML = "";
    if (tareas.length === 0) {
        lista.innerHTML = "<p>No tienes tareas registradas todavía.</p>"; return;
    }
    tareas.forEach(function(tarea) {
        let materia = materias.find(function(materia) {
            return materia.id === tarea.materiaId;
        });
        let nombreMateria = materia
            ? materia.nombre
            : "Materia eliminada";
        let clase = tarea.completada
            ? "elemento completada"
            : "elemento";
        let textoBoton = tarea.completada
            ? "Desmarcar"
            : "Completar";
        lista.innerHTML += `
            <div class="${clase}">
                <div class="elemento-info">
                    <h3>${tarea.nombre}</h3>
                    <p>Materia: ${nombreMateria}</p>
                    <p>Fecha de entrega: ${tarea.fecha}</p>
                </div>
                <div>
                    <button
                        class="boton-completar"
                        onclick="cambiarEstadoTarea(${tarea.id})">
                        ${textoBoton}
                    </button>
                    <button onclick="eliminarTarea(${tarea.id})">
                        Eliminar
                    </button>
                </div>
            </div>
        `;
    });
}
function cambiarEstadoTarea(id) {
    let tarea = tareas.find(function(tarea) {
        return tarea.id === id;
    });
    if (tarea) {
        tarea.completada = !tarea.completada;
    }
    guardarDatos(); mostrarTareas(); actualizarResumen(); actualizarMensajeZix();
    let mensajeZix =
        document.getElementById("mensajeZix");
    if (mensajeZix && tarea) {
        if (tarea.completada) {
            mensajeZix.textContent =
                "¡Muy bien! Completaste una tarea.";
        } else {
            mensajeZix.textContent =
                "La tarea volvió a estar pendiente. ¡Vamos con ella!";
        }
    }
}
function eliminarTarea(id) {
    if (!confirm("¿Quieres eliminar esta tarea?")) {
        return;
    }
    tareas = tareas.filter(function(tarea) {
        return tarea.id !== id;
    });
    guardarDatos(); mostrarTareas(); actualizarResumen(); }
function actualizarResumen() {
    document.getElementById("cantidadMaterias").textContent =
        materias.length;
    document.getElementById("cantidadTareas").textContent =
        tareas.filter(function(tarea) {
            return !tarea.completada;
        }).length;
    document.getElementById("cantidadCompletadas").textContent =
        tareas.filter(function(tarea) {
            return tarea.completada;
        }).length;
    actualizarPromedios();
}
async function guardarDatos() {
    try {
        const respuesta = await fetch("/api/datos", {
            method: "PUT",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({materias, tareas, evaluaciones, miniNotas, historial})
        });
        if (!respuesta.ok) throw new Error("No se pudieron guardar los datos.");
    } catch (error) {
        alert(error.message);
    }
}

function agregarEvaluacion() {
    let nombre = document.getElementById("nombreEvaluacion").value.trim(); let materiaId = document.getElementById("materiaEvaluacion").value;
    let nota = Number(document.getElementById("notaEvaluacion").value); let porcentaje = Number(document.getElementById("porcentajeEvaluacion").value);
    if (nombre === "" || materiaId === "" || document.getElementById("notaEvaluacion").value === "" || document.getElementById("porcentajeEvaluacion").value === "") {
        alert("Completa todos los campos de la evaluación."); return;
    }
    if (nota < 0 || nota > 5) {
        alert("La nota debe estar entre 0 y 5."); return;
    }
    if (porcentaje < 1 || porcentaje > 100) {
        alert("El porcentaje debe estar entre 1 y 100."); return;
    }
    let porcentajeMateria = evaluaciones
        .filter(function(item) { return item.materiaId === Number(materiaId); })
        .reduce(function(total, item) { return total + item.porcentaje; }, 0);
    if (porcentajeMateria + porcentaje > 100) {
        alert("Las evaluaciones de una materia no pueden superar el 100%."); return;
    }
    evaluaciones.push({
        id: Date.now(),
        nombre: nombre,
        materiaId: Number(materiaId),
        nota: nota,
        porcentaje: porcentaje
    });
    guardarDatos(); document.getElementById("nombreEvaluacion").value = ""; document.getElementById("materiaEvaluacion").value = ""; document.getElementById("notaEvaluacion").value = "";
    document.getElementById("porcentajeEvaluacion").value = ""; mostrarEvaluaciones(); actualizarPromedios(); }
function mostrarEvaluaciones() {
    let lista = document.getElementById("listaEvaluaciones");
    if (!lista) return;
    lista.innerHTML = "";
    if (evaluaciones.length === 0) {
        lista.innerHTML = '<p class="mensaje-vacio">Todavía no has registrado evaluaciones.</p>';
        actualizarPromedios(); return;
    }
    materias.forEach(function(materia) {
        let notas = evaluaciones.filter(function(item) { return Number(item.materiaId) === Number(materia.id); });
        if (notas.length === 0) return;
        let promedio = calcularPromedio(notas);
        let porcentaje = notas.reduce(function(total, item) { return total + Number(item.porcentaje); }, 0);
        let restante = 100 - porcentaje;
        let puntos = notas.reduce(function(total, item) { return total + Number(item.nota) * Number(item.porcentaje); }, 0);
        let necesaria = restante > 0 ? (300 - puntos) / restante : null;
        let meta = necesaria === null ? "Porcentaje completo" : necesaria > 5 ? "No se alcanza 3.0 con el porcentaje restante" : necesaria <= 0 ? "Meta de 3.0 alcanzada" : "Necesitas " + necesaria.toFixed(2) + " en lo que falta para llegar a 3.0";
        lista.innerHTML += `<div class="elemento"><div class="elemento-info"><h3>${materia.nombre} · Promedio ${promedio.toFixed(2)} / 5.0</h3><p>Registrado: ${porcentaje}% · Pendiente: ${restante}% · ${meta}</p></div></div>`;
        notas.forEach(function(evaluacion) {
            lista.innerHTML += `<div class="elemento"><div class="elemento-info"><h3>${evaluacion.nombre}</h3><p>Nota: <strong>${Number(evaluacion.nota).toFixed(1)} / 5.0</strong> · Valor: ${evaluacion.porcentaje}%</p></div><button onclick="eliminarEvaluacion(${evaluacion.id})">Eliminar</button></div>`;
        });
    });
    actualizarPromedios();
}
function eliminarEvaluacion(id) {
    if (!confirm("¿Quieres eliminar esta evaluación?")) return;
    evaluaciones = evaluaciones.filter(function(item) { return item.id !== id; });
    guardarDatos(); mostrarEvaluaciones(); actualizarResumen(); }
function calcularPromedio(lista) {
    let peso = lista.reduce(function(total, item) { return total + item.porcentaje; }, 0);
    if (peso === 0) return null;
    let suma = lista.reduce(function(total, item) { return total + item.nota * item.porcentaje; }, 0);
    return suma / peso;
}
function actualizarPromedios() {
    let promediosMaterias = materias.map(function(materia) {
        return calcularPromedio(evaluaciones.filter(function(item) {
            return Number(item.materiaId) === Number(materia.id);
        }));
    }).filter(function(valor) { return valor !== null; });
    let promedioGeneral = promediosMaterias.length
        ? promediosMaterias.reduce(function(total, valor) { return total + valor; }, 0) / promediosMaterias.length
        : null;
    document.getElementById("promedioNotas").textContent = promedioGeneral === null ? "—" : promedioGeneral.toFixed(2);
    document.getElementById("porcentajeRegistrado").textContent = evaluaciones.length;
    document.getElementById("promedioGeneral").textContent = promedioGeneral === null ? "—" : promedioGeneral.toFixed(2);
}

function agregarMiniNota() {
    let titulo = document.getElementById("tituloMiniNota").value.trim(); let contenido = document.getElementById("contenidoMiniNota").value.trim();
    if (titulo === "" || contenido === "") {
        alert("Escribe un título y el contenido de la nota."); return;
    }
    miniNotas.unshift({
        id: Date.now(),
        titulo: titulo,
        contenido: contenido,
        fecha: new Date().toLocaleDateString("es-CO")
    });
    guardarDatos(); document.getElementById("tituloMiniNota").value = ""; document.getElementById("contenidoMiniNota").value = ""; mostrarMiniNotas(); }
function mostrarMiniNotas() {
    let lista = document.getElementById("listaMiniNotas");
    if (!lista) return;
    lista.innerHTML = "";
    if (miniNotas.length === 0) {
        lista.innerHTML = '<p class="mensaje-vacio-notas">Todavía no tienes mini notas. Escribe tu primer apunte.</p>'; return;
    }
    miniNotas.forEach(function(nota) {
        let tarjeta = document.createElement("article"); tarjeta.className = "tarjeta-mini-nota"; let titulo = document.createElement("h3"); titulo.textContent = nota.titulo;
        let contenido = document.createElement("p"); contenido.textContent = nota.contenido;
        let fecha = document.createElement("span"); fecha.className = "fecha-nota"; fecha.textContent = "Guardada el " + nota.fecha;
        let boton = document.createElement("button"); boton.type = "button"; boton.textContent = "Eliminar nota";
        boton.addEventListener("click", function() { eliminarMiniNota(nota.id); });
        tarjeta.appendChild(titulo); tarjeta.appendChild(contenido); tarjeta.appendChild(fecha); tarjeta.appendChild(boton); lista.appendChild(tarjeta);
    });
}
function eliminarMiniNota(id) {
    if (!confirm("¿Quieres eliminar esta nota?")) return;
    miniNotas = miniNotas.filter(function(nota) { return nota.id !== id; });
    guardarDatos(); mostrarMiniNotas(); }
function calificarAutoevaluacion() {
    let total = 0;
    for (let i = 1; i <= 3; i++) {
        let respuesta = document.getElementById("respuesta" + i).value;
        if (respuesta === "") {
            alert("Responde las tres preguntas para calcular tu resultado."); return;
        }
        total += Number(respuesta);
    }
    let promedio = total / 3; let mensaje = "";
    if (promedio >= 4.5) mensaje = "¡Excelente trabajo! Se nota que aprovechaste tu sesión.";
    else if (promedio >= 3.5) mensaje = "¡Vas bien! Revisa los puntos que todavía te generan dudas.";
    else if (promedio >= 2.5) mensaje = "Tu sesión tuvo avances. Intenta repasar el tema y practicar un poco más.";
    else mensaje = "No te desanimes. Organiza otra sesión corta y vuelve a intentarlo.";
    document.getElementById("resultadoAutoevaluacion").textContent = "Resultado: " + promedio.toFixed(1) + " de 5. " + mensaje;
}
let tiempo = 25 * 60;
let intervalo = null;
function mostrarTiempo() {
    let minutos = Math.floor(tiempo / 60); let segundos = tiempo % 60;
    document.getElementById("reloj").textContent =
        minutos.toString().padStart(2, "0") +
        ":" +
        segundos.toString().padStart(2, "0");
}
function iniciarTemporizador() {
    if (intervalo !== null) {
        return;
    }
    intervalo = setInterval(function() {
        if (tiempo > 0) {
            tiempo--; mostrarTiempo(); } else {
            clearInterval(intervalo); intervalo = null; alert("Terminaste tu sesión de estudio.");
        }
    }, 1000);
}
function pausarTemporizador() {
    clearInterval(intervalo); intervalo = null;
}
function reiniciarTemporizador() {
    clearInterval(intervalo); intervalo = null; tiempo = 25 * 60; mostrarTiempo(); }
function cambiarTema() {
    document.body.classList.toggle("modo-oscuro");
    let modoOscuro =
        document.body.classList.contains("modo-oscuro");
    localStorage.setItem(
        "modoOscuro",
        modoOscuro
    ); actualizarTextoTema(); actualizarLogo();
}
function actualizarTextoTema() {
    let texto = document.getElementById("textoTema");
    let modoOscuro =
        document.body.classList.contains("modo-oscuro");
    texto.textContent =
        modoOscuro
            ? "Modo claro"
            : "Modo oscuro";
}
function actualizarLogo() {
    let logo = document.getElementById("logoZonaEstudio");
    if (!logo) {
        return;
    }
    let modoOscuro =
        document.body.classList.contains("modo-oscuro");
    if (modoOscuro) {
        logo.src = "imagenes/logo-zona-estudio-oscuro.png";
    } else {
        logo.src = "imagenes/logo-zona-estudio-claro.png";
    }
}
let temaGuardado = localStorage.getItem("modoOscuro");
if (temaGuardado === "true") {
    document.body.classList.add("modo-oscuro");
} else {
    document.body.classList.remove("modo-oscuro");
}
actualizarTextoTema();
actualizarLogo();
let mensajesZix = [
    "¡Hola! Soy Zix. ¿Listo para estudiar?",
    "Recuerda que avanzar poco a poco también es avanzar.",
    "¡Tú puedes! Vamos a terminar esas tareas.",
    "Una buena sesión de estudio empieza con concentración.",
    "¿Qué vamos a aprender hoy?",
    "Haz una pausa corta, toma agua y vuelve con energía.",
    "Divide una tarea grande en pasos pequeños.",
    "No necesitas hacerlo perfecto, solo seguir avanzando."
];
function interactuarZix() {
    let mensaje =
        mensajesZix[Math.floor(Math.random() * mensajesZix.length)];
    let mensajeZix =
        document.getElementById("mensajeZix");
    let botonZix =
        document.getElementById("botonZix");
    if (!mensajeZix || !botonZix) {
        return;
    }
    mensajeZix.textContent = mensaje; botonZix.classList.remove("zixHabla"); void botonZix.offsetWidth; botonZix.classList.add("zixHabla");
}
function actualizarMensajeZix() {
    let mensajeZix =
        document.getElementById("mensajeZix");
    if (!mensajeZix) {
        return;
    }
    let tareasPendientes = tareas.filter(function(tarea) {
        return !tarea.completada;
    }).length;
    if (tareasPendientes === 0) {
        mensajeZix.textContent =
            "¡Excelente! No tienes tareas pendientes.";
    } else if (tareasPendientes === 1) {
        mensajeZix.textContent =
            "Solo queda una tarea. ¡Vamos a terminarla!";
    } else if (tareasPendientes <= 3) {
        mensajeZix.textContent =
            "Tienes algunas tareas pendientes. ¡Tú puedes!";
    } else {
        mensajeZix.textContent =
            "Tienes varias tareas pendientes. Vamos una por una.";
    }
}
let preguntasActuales = [];
async function generarEvaluacion() {
    let tema = document.getElementById("temaQuiz").value.trim();
    let dificultad = document.getElementById("dificultadQuiz").value;
    let cantidad = Number(document.getElementById("cantidadQuiz").value);
    let zona = document.getElementById("zonaQuiz");
    if (!tema || cantidad < 3 || cantidad > 8) {
        alert("Escribe un tema y selecciona entre 3 y 8 preguntas.");
        return;
    }
    zona.textContent = "Preparando tu evaluación...";
    try {
        let respuesta = await fetch("/api/ia/evaluacion", {
            method: "POST", headers: {"Content-Type": "application/json"},
            body: JSON.stringify({tema: tema, dificultad: dificultad, cantidad: cantidad})
        });
        let datos = await respuesta.json();
        if (!respuesta.ok) throw new Error(datos.error || "No se pudo crear la evaluación.");
        preguntasActuales = datos.preguntas;
        zona.innerHTML = `<div class="encabezado-quiz"><div><span class="etiqueta">EVALUACIÓN DE PRÁCTICA</span><h3>${escaparTexto(tema)}</h3><p>${dificultad} · ${cantidad} preguntas</p></div><button type="button" class="boton-secundario" onclick="imprimirEvaluacion()">Imprimir</button></div><form id="formularioQuiz" onsubmit="finalizarEvaluacion(event)"></form><div id="resultadoQuiz" class="resultado-quiz"></div>`;
        let formulario = document.getElementById("formularioQuiz");
        preguntasActuales.forEach(function(pregunta, indice) {
            let bloque = document.createElement("div"); bloque.className = "pregunta-quiz";
            let titulo = document.createElement("label"); titulo.textContent = (indice + 1) + ". " + pregunta.pregunta;
            bloque.appendChild(titulo);
            pregunta.opciones.forEach(function(opcion, numero) {
                let etiqueta = document.createElement("label");
                let radio = document.createElement("input"); radio.type = "radio";
                radio.name = "pregunta" + indice; radio.value = numero; radio.required = true;
                etiqueta.append(radio, document.createTextNode(" " + opcion)); bloque.appendChild(etiqueta);
            });
            formulario.appendChild(bloque);
        });
        let boton = document.createElement("button"); boton.type = "submit"; boton.textContent = "Calificar evaluación";
        formulario.appendChild(boton);
    } catch (error) {
        zona.textContent = error.message;
    }
}

function escaparTexto(texto) {
    return String(texto).replace(/[&<>"']/g, function(caracter) {
        return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[caracter];
    });
}
function finalizarEvaluacion(evento) {
    evento.preventDefault();
    let aciertos = 0;
    let detalle = "";
    preguntasActuales.forEach(function(pregunta, indice) {
        let seleccion = document.querySelector('input[name="pregunta' + indice + '"]:checked');
        let correcta = seleccion && Number(seleccion.value) === Number(pregunta.correcta);
        if (correcta) aciertos++;
        detalle += `<p>${indice + 1}. ${correcta ? "Correcta" : "Para repasar"} — ${escaparTexto(pregunta.explicacion)}</p>`;
    });
    let nota = aciertos / preguntasActuales.length * 5;
    document.getElementById("resultadoQuiz").innerHTML = `<h3>Resultado: ${nota.toFixed(1)} / 5.0</h3><p>Respuestas correctas: ${aciertos} de ${preguntasActuales.length}</p>${detalle}`;
    historial.unshift({tema: document.getElementById("temaQuiz").value, nota: nota, fecha: new Date().toLocaleString("es-CO")});
    guardarDatos();
}

function imprimirEvaluacion() { window.print(); }

async function iniciarPlataforma() {
    try {
        let sesion = await fetch("/api/sesion").then(r => r.json());
        if (!sesion.activa) { window.location.href = "login.html"; return; }
        let respuesta = await fetch("/api/datos");
        if (!respuesta.ok) throw new Error("No se pudieron cargar tus datos.");
        let datos = await respuesta.json();
        materias = datos.materias || []; tareas = datos.tareas || [];
        evaluaciones = datos.evaluaciones || []; miniNotas = datos.miniNotas || [];
        historial = datos.historial || [];
        mostrarMaterias(); actualizarSelectorMaterias(); mostrarTareas();
        mostrarEvaluaciones(); mostrarMiniNotas(); actualizarResumen(); mostrarTiempo();
        consultarEstadoClassroom();
    } catch (error) { alert(error.message); }
}
async function cerrarSesion() {
    await fetch("/api/salir", {method: "POST"});
    window.location.href = "login.html";
}
async function consultarEstadoClassroom() {
    let campo = document.getElementById("estadoClassroom");
    let estadoIA = document.getElementById("estadoIA");
    try {
        let respuestas = await Promise.all([
            fetch("/api/classroom/estado"),
            fetch("/api/ia/estado")
        ]);
        let classroom = await respuestas[0].json();
        let ia = await respuestas[1].json();
        if (campo) campo.textContent = "Función no disponible actualmente.";
        if (estadoIA) estadoIA.textContent = ia.mensaje;
    } catch (error) {
        if (campo) campo.textContent = "No se pudo consultar el estado de Google Classroom.";
        if (estadoIA) estadoIA.textContent = "No se pudo consultar el servicio de evaluaciones.";
    }
}

async function conectarClassroom() {
    try {
        let respuesta = await fetch("/api/classroom/estado");
        let estado = await respuesta.json();
        if (!estado.configurado) {
            alert(estado.mensaje);
            return;
        }
        window.location.href = "/api/classroom/conectar";
    } catch (error) {
        alert("No fue posible comprobar la conexión con Google Classroom.");
    }
}

async function sincronizarClassroom() {
    let lista = document.getElementById("listaClassroom");
    lista.textContent = "Consultando cursos y actividades...";
    try {
        let respuesta = await fetch("/api/classroom/sincronizar");
        let datos = await respuesta.json();
        if (!respuesta.ok) throw new Error(datos.error || "No se pudo consultar Google Classroom.");
        lista.innerHTML = "";
        if (!datos.cursos || datos.cursos.length === 0) {
            lista.textContent = "No se encontraron cursos activos en esta cuenta.";
            return;
        }

        datos.cursos.forEach(function(curso) {
            let tarjeta = document.createElement("div");
            tarjeta.className = "elemento classroom-curso";
            let contenido = document.createElement("div");
            contenido.className = "elemento-info";
            let titulo = document.createElement("h3");
            titulo.textContent = curso.curso;
            contenido.appendChild(titulo);
            if (curso.seccion) {
                let seccion = document.createElement("p");
                seccion.textContent = "Sección: " + curso.seccion;
                contenido.appendChild(seccion);
            }
            tarjeta.appendChild(contenido);

            if (!curso.actividades || curso.actividades.length === 0) {
                let vacio = document.createElement("p");
                vacio.textContent = "Este curso no tiene actividades publicadas.";
                tarjeta.appendChild(vacio);
            } else {
                curso.actividades.forEach(function(actividad) {
                    let bloque = document.createElement("div");
                    bloque.className = "actividad-classroom";
                    let nombre = document.createElement("h4");
                    nombre.textContent = actividad.titulo;
                    bloque.appendChild(nombre);
                    if (actividad.fechaEntrega) {
                        let fecha = document.createElement("p");
                        fecha.textContent = "Fecha de entrega: " + actividad.fechaEntrega;
                        bloque.appendChild(fecha);
                    }
                    if (actividad.descripcion) {
                        let descripcion = document.createElement("p");
                        descripcion.textContent = actividad.descripcion;
                        bloque.appendChild(descripcion);
                    }
                    if (actividad.enlace) {
                        let enlace = document.createElement("a");
                        enlace.href = actividad.enlace;
                        enlace.target = "_blank";
                        enlace.rel = "noopener noreferrer";
                        enlace.textContent = "Abrir actividad en Classroom";
                        bloque.appendChild(enlace);
                    }
                    tarjeta.appendChild(bloque);
                });
            }
            lista.appendChild(tarjeta);
        });
    } catch (error) {
        lista.textContent = error.message;
    }
}

async function desconectarClassroom() {
    if (!confirm("¿Quieres desconectar tu cuenta de Google Classroom?")) return;
    try {
        let respuesta = await fetch("/api/classroom/desconectar", {method: "POST"});
        let datos = await respuesta.json();
        if (!respuesta.ok) throw new Error(datos.error || "No se pudo desconectar la cuenta.");
        document.getElementById("listaClassroom").innerHTML = "";
        consultarEstadoClassroom();
    } catch (error) {
        alert(error.message);
    }
}

iniciarPlataforma();
