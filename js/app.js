(function () {
  const estado = { tipo: "trozo", seccion: null, tema: null, tag: null, q: "", anio: null, mes: null, shown: 20, abiertos: {} };
  let clips = [];
  let meta = {};
  let vecinos = [];
  let indice = { trans: {}, dim: 384, palMap: new Map() };

  const $ = (id) => document.getElementById(id);
  const elQ = $("q");
  const elTipos = $("tipos");
  const elSecciones = $("secciones");
  const elTitTemas = $("tit-temas");
  const elTemas = $("temas");
  const elTags = $("tags");
  const elAnios = $("anios");
  const elMeses = $("meses");
  const elRes = $("results");
  const elMeta = $("meta");
  const elMore = $("more");
  const elClear = $("clear");
  const elEstado = $("estado");

  const MESES = [
    [1, "ene"], [2, "feb"], [3, "mar"], [4, "abr"], [5, "may"], [6, "jun"],
    [7, "jul"], [8, "ago"], [9, "sep"], [10, "oct"], [11, "nov"], [12, "dic"],
  ];

  const NOMBRE_FILTRO = {
    trozo: "Trozos",
    coloquio: "Coloquios completos",
    dialogo: "Diálogos iconoclastas",
    video: "Vídeos",
    libro: "Libros",
    blog: "Blog",
    entrevista: "Entrevistas y monográficos",
    revision: "Revisión",
    aviso: "Avisos",
    otro: "Otros",
  };

  function leerF32(buf) {
    return new Float32Array(buf);
  }
  function leerI8(buf) {
    return new Int8Array(buf);
  }

  function b64ABuffer(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  async function cargar() {
    try {
      let clipsJ, metaJ, vecJ, transJ, docI8b, docEscb, palJ, palI8b, palEscb, palIdfb;
      if (window.INDICE_CLIPS && window.INDICE_META) {
        clipsJ = window.INDICE_CLIPS;
        metaJ = window.INDICE_META;
        vecJ = window.INDICE_VECINOS;
        transJ = window.INDICE_TRANS;
        palJ = window.INDICE_PALABRAS;
        docI8b = b64ABuffer(window.INDICE_DOC_I8_B64);
        docEscb = b64ABuffer(window.INDICE_DOC_ESC_B64);
        palI8b = b64ABuffer(window.INDICE_PAL_I8_B64);
        palEscb = b64ABuffer(window.INDICE_PAL_ESC_B64);
        palIdfb = b64ABuffer(window.INDICE_PAL_IDF_B64);
      } else {
        const base = "datos/";
        [clipsJ, metaJ, vecJ, transJ, docI8b, docEscb, palJ, palI8b, palEscb, palIdfb] =
          await Promise.all([
            fetch(base + "clips.json").then((r) => r.json()),
            fetch(base + "meta.json").then((r) => r.json()),
            fetch(base + "vecinos.json").then((r) => r.json()),
            fetch(base + "transcripciones.json").then((r) => r.json()),
            fetch(base + "embeddings.i8").then((r) => r.arrayBuffer()),
            fetch(base + "embeddings_escalas.f32").then((r) => r.arrayBuffer()),
            fetch(base + "palabras.json").then((r) => r.json()),
            fetch(base + "palabras_embeddings.i8").then((r) => r.arrayBuffer()),
            fetch(base + "palabras_escalas.f32").then((r) => r.arrayBuffer()),
            fetch(base + "palabras_idf.f32").then((r) => r.arrayBuffer()),
          ]);
      }
      clips = clipsJ;
      meta = metaJ;
      vecinos = vecJ;
      indice.trans = transJ;
      indice.dim = meta.dim || 384;
      indice.docI8 = leerI8(docI8b);
      indice.docEsc = leerF32(docEscb);
      indice.palabras = palJ;
      indice.palI8 = leerI8(palI8b);
      indice.palEsc = leerF32(palEscb);
      indice.palIdf = leerF32(palIdfb);
      indice.palMap = new Map(palJ.map((p, i) => [p, i]));
      elEstado.hidden = true;
      pintarFiltros();
      leerURL();
      render();
    } catch (err) {
      elEstado.textContent =
        "No se han podido cargar los datos. Abre la web con un servidor local (ver el README) o revisa que existan los archivos de datos/.";
      console.error(err);
    }
  }

  function pintarFiltros() {
    const tipos = (meta.tipos || []).filter((t) =>
      clips.some((c) => (c.filtro || c.tipo) === t.id)
    );
    if (elTipos) {
      elTipos.innerHTML = "";
      tipos.forEach((t) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "tipo-btn";
        b.textContent = t.nombre;
        b.dataset.tipo = t.id;
        b.addEventListener("click", () => {
          estado.tipo = estado.tipo === t.id ? "trozo" : t.id;
          estado.seccion = null;
          if (estado.tipo !== "trozo") estado.tema = null;
          estado.tag = null;
          estado.shown = 20;
          render();
        });
        elTipos.appendChild(b);
      });
    }

    if (elSecciones) {
      elSecciones.innerHTML = "";
      (meta.secciones_video || []).forEach((s) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "sec-btn";
        b.textContent = s.nombre;
        b.dataset.seccion = s.id;
        b.addEventListener("click", () => {
          estado.seccion = estado.seccion === s.id ? null : s.id;
          estado.shown = 20;
          render();
        });
        elSecciones.appendChild(b);
      });
    }

    const temas = (meta.temas || []).map((t) => t);
    elTemas.innerHTML = "";
    temas.forEach((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tema-btn";
      b.textContent = t.emoji + " " + (t.corto || t.nombre);
      b.title = t.nombre;
      b.dataset.nombre = t.nombre;
      b.addEventListener("click", () => {
        estado.tema = estado.tema === t.nombre ? null : t.nombre;
        estado.tag = null;
        estado.shown = 20;
        render();
      });
      elTemas.appendChild(b);
    });

    const anios = new Set();
    clips.forEach((c) => {
      const a = c.anio || (c.fecha ? Number(c.fecha.slice(0, 4)) : null);
      if (a) anios.add(Number(a));
    });
    const listaAnios = [...anios].sort((a, b) => b - a);
    elAnios.innerHTML = "";
    listaAnios.forEach((a) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "anio-btn";
      b.textContent = String(a);
      b.dataset.anio = String(a);
      b.addEventListener("click", () => {
        estado.anio = estado.anio === a ? null : a;
        if (!estado.anio) estado.mes = null;
        estado.shown = 20;
        render();
      });
      elAnios.appendChild(b);
    });

    elMeses.innerHTML = "";
    MESES.forEach(([n, nom]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mes-btn";
      b.textContent = nom;
      b.dataset.mes = String(n);
      b.addEventListener("click", () => {
        estado.mes = estado.mes === n ? null : n;
        estado.shown = 20;
        render();
      });
      elMeses.appendChild(b);
    });
  }

  function pintarTags() {
    elTags.innerHTML = "";
    if (!estado.tema) return;
    const cuenta = new Map();
    clips.forEach((c) => {
      if (c.tema !== estado.tema) return;
      (c.tags || []).forEach((h) => cuenta.set(h, (cuenta.get(h) || 0) + 1));
    });
    const top = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24);
    top.forEach(([h]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tag-btn" + (estado.tag === h ? " active" : "");
      b.textContent = h;
      b.addEventListener("click", () => {
        estado.tag = estado.tag === h ? null : h;
        estado.shown = 20;
        render();
      });
      elTags.appendChild(b);
    });
  }

  function etiquetaUnidad(n, soloTrozos) {
    if (soloTrozos) return n === 1 ? " trozo" : " trozos";
    return n === 1 ? " entrada" : " entradas";
  }

  let tBuscar = null;
  elQ.addEventListener("input", () => {
    clearTimeout(tBuscar);
    tBuscar = setTimeout(() => {
      estado.q = elQ.value;
      estado.shown = 20;
      render();
    }, 140);
  });
  elQ.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      clearTimeout(tBuscar);
      estado.q = elQ.value;
      estado.shown = 20;
      render();
    }
  });
  elClear.addEventListener("click", () => {
    estado.tipo = "trozo";
    estado.seccion = null;
    estado.tema = null;
    estado.tag = null;
    estado.q = "";
    estado.anio = null;
    estado.mes = null;
    estado.shown = 20;
    elQ.value = "";
    render();
  });
  elMore.addEventListener("click", () => {
    estado.shown += 20;
    render();
  });

  function syncURL() {
    const p = new URLSearchParams();
    if (estado.q) p.set("q", estado.q);
    if (estado.tipo && estado.tipo !== "trozo") p.set("tipo", estado.tipo);
    if (estado.seccion) p.set("seccion", estado.seccion);
    if (estado.tema) p.set("tema", estado.tema);
    if (estado.tag) p.set("tag", estado.tag);
    if (estado.anio) p.set("anio", String(estado.anio));
    if (estado.mes) p.set("mes", String(estado.mes));
    const qs = p.toString();
    const url = qs ? "?" + qs : location.pathname;
    history.replaceState(null, "", url);
  }

  function leerURL() {
    const p = new URLSearchParams(location.search);
    if (p.get("q")) {
      estado.q = p.get("q");
      elQ.value = estado.q;
    }
    estado.tipo = p.get("tipo") || "trozo";
    if (p.get("seccion")) estado.seccion = p.get("seccion");
    if (p.get("tema")) estado.tema = p.get("tema");
    if (p.get("tag")) estado.tag = p.get("tag");
    if (p.get("anio")) estado.anio = Number(p.get("anio"));
    if (p.get("mes")) estado.mes = Number(p.get("mes"));
  }

  function hayFiltro() {
    return !!((estado.tipo && estado.tipo !== "trozo") || estado.seccion || estado.tema || estado.tag || estado.q || estado.anio || estado.mes);
  }

  function render() {
    if (elTipos) {
      [...elTipos.children].forEach((b) => {
        b.classList.toggle("active", b.dataset.tipo === estado.tipo);
      });
    }
    const verSec = estado.tipo === "video";
    if (elSecciones) {
      elSecciones.hidden = !verSec;
      [...elSecciones.children].forEach((b) => {
        b.classList.toggle("active", b.dataset.seccion === estado.seccion);
      });
    }
    const verTemas = !estado.tipo || estado.tipo === "trozo";
    if (elTitTemas) elTitTemas.hidden = !verTemas;
    elTemas.hidden = !verTemas;
    [...elTemas.children].forEach((b) => {
      b.classList.toggle("active", b.dataset.nombre === estado.tema);
    });
    [...elAnios.children].forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.anio) === estado.anio);
    });
    elMeses.hidden = !estado.anio;
    [...elMeses.children].forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.mes) === estado.mes);
    });
    pintarTags();

    const res = IndiceBuscar.buscar(clips, indice, estado);
    const slice = res.slice(0, estado.shown);
    const hayQ = !!(estado.q && estado.q.trim());
    const soloTrozos = res.length > 0 && res.every((r) => (clips[r.i].filtro || clips[r.i].tipo) === "trozo");
    let txt = res.length + etiquetaUnidad(res.length, soloTrozos);
    if (estado.tipo && estado.tipo !== "trozo") txt += " · " + (NOMBRE_FILTRO[estado.tipo] || estado.tipo);
    if (estado.seccion) txt += " · " + estado.seccion;
    if (estado.tema) txt += " · " + estado.tema;
    if (estado.tag) txt += " · " + estado.tag;
    if (estado.anio) txt += " · " + estado.anio;
    if (estado.mes) txt += " · " + String(estado.mes).padStart(2, "0");
    if (hayQ) txt += " · «" + estado.q.trim() + "»";
    elMeta.textContent = txt;
    elClear.hidden = !hayFiltro();

    elRes.innerHTML = "";
    if (!slice.length) {
      elRes.innerHTML = '<div class="empty">No hay entradas con eso. Prueba otra palabra, un tipo, un tema o una fecha.</div>';
    }
    slice.forEach((r) => elRes.appendChild(tarjeta(r, hayQ)));
    elMore.hidden = res.length <= estado.shown;
    syncURL();
  }

  function etiquetaTipo(c) {
    const f = c.filtro || c.tipo;
    if (f === "trozo" && c.tema) return c.tema;
    if (f === "video" && c.seccion) return c.seccion;
    return NOMBRE_FILTRO[f] || c.seccion || c.tipo || "";
  }

  function tarjeta(r, hayQ) {
    const c = clips[r.i];
    const art = document.createElement("article");
    art.className = "card";
    art.id = "c" + c.id;
    const B = IndiceBuscar;
    const trans = indice.trans[String(c.id)] || "";
    const toks = B.tokensDe(estado.q);
    const qNorm = B.normalizar(estado.q.trim());

    const titHtml = hayQ ? B.resaltar(c.titulo, toks, qNorm) : B.escapar(c.titulo);
    const fechaLinea = [c.coloquio || c.fechaTxt || "", c.duracion, (c.ini && c.fin) ? ("en el coloquio " + c.ini + " – " + c.fin) : ""]
      .filter(Boolean)
      .join(" · ");

    let snip = "";
    if (hayQ) {
      const donde = B.dondeCoincide(c, trans, estado.q);
      if (donde.pie) {
        snip = B.recorteConMarca(c.pie, toks, qNorm, 160);
      } else if (donde.trans) {
        snip = '<span class="origen-audio">🔊 Dicho en el audio</span> ' + B.recorteConMarca(trans, toks, qNorm, 160);
      } else if (c.pie) {
        const corto = c.pie.length > 240 ? c.pie.slice(0, 240) + "…" : c.pie;
        snip = B.escapar(corto);
      }
    } else if (c.pie) {
      const corto = c.pie.length > 240 ? c.pie.slice(0, 240) + "…" : c.pie;
      snip = B.escapar(corto);
    }

    const tg = B.escapar(c.tg);
    const ru = c.ru ? B.escapar(c.ru) : "";
    const tags = (c.tags || []).map(B.escapar).join(" ");
    const badge = B.escapar(etiquetaTipo(c));

    art.innerHTML =
      (badge ? '<span class="badge">' + badge + "</span>" : "") +
      "<h3>" + (c.emoji ? c.emoji + " " : "") + titHtml + "</h3>" +
      (fechaLinea ? '<div class="info">' + B.escapar(fechaLinea) + "</div>" : "") +
      (tags ? '<div class="htags">' + tags + "</div>" : "") +
      (snip ? '<div class="snippet">' + snip + "</div>" : "") +
      '<div class="actions">' +
        '<a class="btn btn-tg" href="' + tg + '" target="_blank" rel="noopener">Abrir en Telegram</a>' +
        (ru ? ' <a class="btn btn-rumble" href="' + ru + '" target="_blank" rel="noopener">Ver en Rumble</a>' : "") +
      "</div>";

    const relIdx = (vecinos[r.i] || []).slice(0, 5);
    if (relIdx.length) {
      const div = document.createElement("div");
      div.className = "relacionados";
      div.innerHTML = "<h4>Entradas próximas</h4>";
      relIdx.forEach((j) => {
        const o = clips[j];
        if (!o) return;
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = (o.emoji ? o.emoji + " " : "") + o.titulo + (o.fechaTxt ? " · " + o.fechaTxt : "");
        b.addEventListener("click", () => abrirRelacionado(j));
        div.appendChild(b);
      });
      art.appendChild(div);
    }
    return art;
  }

  function abrirRelacionado(j) {
    estado.q = "";
    estado.tipo = "trozo";
    estado.seccion = null;
    estado.tema = null;
    estado.tag = null;
    estado.anio = null;
    estado.mes = null;
    elQ.value = "";
    const c = clips[j];
    if (c && c.fecha) {
      estado.anio = Number(c.fecha.slice(0, 4));
    }
    if (c && c.filtro && c.filtro !== "trozo") {
      estado.tipo = c.filtro;
      if (c.filtro === "video") estado.seccion = c.seccion;
    } else if (c) {
      estado.tipo = "trozo";
      estado.tema = c.tema;
    }
    estado.shown = 40;
    render();
    const el = document.getElementById("c" + c.id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      elRes.innerHTML = "";
      elRes.appendChild(tarjeta({ i: j, score: 1 }, false));
      elMore.hidden = true;
      elMeta.textContent = "1 entrada relacionada";
      const el2 = document.getElementById("c" + c.id);
      if (el2) el2.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  cargar();
})();
