/* Botón Instalar y registro del service worker. No se registra en file://. */
(function () {
  const enArchivo = location.protocol === "file:";
  const btn = document.getElementById("btn-instalar");
  const ayuda = document.getElementById("ayuda-instalar");

  function yaInstalada() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: window-controls-overlay)").matches ||
      window.navigator.standalone === true
    );
  }

  function esIOS() {
    const ua = navigator.userAgent || "";
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  if (!enArchivo && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  }

  if (!btn) return;
  if (enArchivo || yaInstalada()) {
    btn.hidden = true;
    if (ayuda) ayuda.hidden = true;
    return;
  }

  let deferred = null;
  const ios = esIOS();

  function textoAyuda() {
    if (ios) {
      return "En el iPhone o iPad: pulsa Compartir y luego Añadir a pantalla de inicio.";
    }
    return "En Chrome o Edge, abre el menú del navegador y elige Instalar aplicación.";
  }

  function mostrarBoton() {
    btn.hidden = false;
  }

  if (ios) mostrarBoton();

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    mostrarBoton();
    if (ayuda) ayuda.hidden = true;
  });

  window.addEventListener("appinstalled", function () {
    btn.hidden = true;
    if (ayuda) ayuda.hidden = true;
    deferred = null;
  });

  btn.addEventListener("click", async function () {
    if (deferred) {
      deferred.prompt();
      try {
        const eleccion = await deferred.userChoice;
        if (eleccion && eleccion.outcome === "accepted") btn.hidden = true;
      } catch (e) {}
      deferred = null;
      return;
    }
    if (ayuda) {
      ayuda.textContent = textoAyuda();
      ayuda.hidden = !ayuda.hidden;
    }
  });
})();
