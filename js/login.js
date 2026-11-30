const formularioLogin = document.getElementById("formularioLogin");
const correo = document.getElementById("correo");
const contrasena = document.getElementById("contrasena");
const mensajeLogin = document.getElementById("mensajeLogin");
let modoRegistro = false;
document.getElementById("mostrarContrasena").addEventListener("click", function() {
    contrasena.type = contrasena.type === "password" ? "text" : "password";
});
document.getElementById("crearCuenta").addEventListener("click", function(evento) {
    evento.preventDefault(); modoRegistro = !modoRegistro;
    document.getElementById("campoNombre").hidden = !modoRegistro;
    document.querySelector(".encabezado-login h2").textContent = modoRegistro ? "Crear cuenta" : "Iniciar sesión";
    formularioLogin.querySelector("button[type=submit]").textContent = modoRegistro ? "Registrarme" : "Iniciar sesión";
    this.textContent = modoRegistro ? "Iniciar sesión" : "Crear cuenta";
    mensajeLogin.textContent = "";
});
formularioLogin.addEventListener("submit", async function(evento) {
    evento.preventDefault();
    let datos = {correo: correo.value.trim(), contrasena: contrasena.value};
    if (modoRegistro) datos.nombre = document.getElementById("nombre").value.trim();
    mensajeLogin.textContent = "Procesando...";
    try {
        let respuesta = await fetch(modoRegistro ? "/api/registro" : "/api/login", {
            method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(datos)
        });
        let resultado = await respuesta.json();
        if (!respuesta.ok) throw new Error(resultado.error);
        window.location.href = "/index.html";
    } catch (error) { mensajeLogin.textContent = error.message; }
});
document.getElementById("modoDemo").addEventListener("click", function() {
    if (!modoRegistro) document.getElementById("crearCuenta").click();
});
