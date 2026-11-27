/* Búsqueda híbrida: palabras exactas + sentido (promedio de vectores de palabra).
   Los vectores se calcularon al construir el sitio, con el mismo modelo.
   GANCHO (sin uso aún): el minuto exacto del coloquio completo queda en
   clip.ini / clip.fin y clip.ru; se decide más adelante si hay reproductor. */

function normalizar(s) {
  return (s || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const RE_TOK = /#?[\p{L}\p{N}]+/gu;

function tokensDe(texto) {
  const out = [];
  const s = texto || "";
  let m;
  const re = new RegExp(RE_TOK.source, "gu");
  while ((m = re.exec(s))) {
    const t = normalizar(m[0].replace(/^#/, ""));
    if (t.length >= 2) out.push(t);
  }
  return out;
}

function deCuantizar(i8, escalas, dim, fila) {
  const out = new Float32Array(dim);
  const esc = escalas[fila] / 127;
  const base = fila * dim;
  for (let j = 0; j < dim; j++) out[j] = i8[base + j] * esc;
  return out;
}

function normalizarVec(v) {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n);
  if (n < 1e-8) return v;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}

function coseno(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function vectorConsulta(q, indice) {
  const toks = tokensDe(q);
  if (!toks.length || !indice.palMap) return null;
  const acc = new Float32Array(indice.dim);
  let peso = 0;
  const vistos = new Set();
  for (const t of toks) {
    if (vistos.has(t)) continue;
    vistos.add(t);
    const i = indice.palMap.get(t);
    if (i === undefined) continue;
    const vec = deCuantizar(indice.palI8, indice.palEsc, indice.dim, i);
    const w = indice.palIdf[i] || 1;
    for (let j = 0; j < indice.dim; j++) acc[j] += vec[j] * w;
    peso += w;
  }
  if (peso < 1e-8) return null;
  return normalizarVec(acc);
}

function puntuarPalabras(clip, qNorm, toks, trans) {
  const titulo = normalizar(clip.titulo);
  const tags = normalizar((clip.tags || []).join(" "));
  const pie = normalizar(clip.pie || "");
  const col = normalizar(clip.coloquio || "");
  const tr = normalizar(trans || "");
  let score = 0;
  let campos = 0;
  if (qNorm && titulo.includes(qNorm)) {
    score += 12;
    campos |= 1;
  }
  const camposTxt = [
    [titulo, 5],
    [tags, 4],
    [col, 1.5],
    [pie, 2.2],
    [tr, 1.2],
  ];
  let aciertos = 0;
  for (const t of toks) {
    let hit = false;
    for (const [txt, w] of camposTxt) {
      if (txt.includes(t)) {
        score += w;
        hit = true;
        if (txt === titulo) campos |= 1;
        else if (txt === tags) campos |= 2;
        else if (txt === pie) campos |= 4;
        else if (txt === tr) campos |= 8;
      }
    }
    if (hit) aciertos += 1;
  }
  if (!toks.length) return { score: 0, aciertos: 0, campos: 0 };
  if (aciertos === 0) return { score: 0, aciertos: 0, campos: 0 };
  if (aciertos === toks.length) score += 4;
  return { score, aciertos, campos };
}

function recorteConMarca(texto, toks, qNorm, radio) {
  const original = texto || "";
  if (!original) return "";
  const norm = normalizar(original);
  radio = radio || 140;
  let pos = -1;
  let len = 0;
  if (qNorm && qNorm.length >= 2) {
    pos = norm.indexOf(qNorm);
    len = qNorm.length;
  }
  if (pos < 0) {
    for (const t of toks) {
      const p = norm.indexOf(t);
      if (p >= 0 && (pos < 0 || p < pos)) {
        pos = p;
        len = t.length;
      }
    }
  }
  if (pos < 0) {
    const corto = original.length > 220 ? original.slice(0, 220) + "…" : original;
    return escapar(corto);
  }
  let a = pos - radio;
  let b = pos + len + radio;
  if (a < 0) a = 0;
  if (b > original.length) b = original.length;
  // ajustar a límites de carácter (norm y original tienen la misma longitud
  // solo si no había diacríticos compuestos; por eso buscamos en una copia
  // paralela carácter a carácter ya normalizada de forma 1:1).
  const pref = a > 0 ? "…" : "";
  const suf = b < original.length ? "…" : "";
  const frag = original.slice(a, b);
  return pref + resaltar(frag, toks, qNorm) + suf;
}

function escapar(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function resaltar(texto, toks, qNorm) {
  const parts = [];
  const orig = texto;
  const norm = normalizar(orig);
  // marcas a aplicar sobre índices del string normalizado, que para NFD
  // puede desalinear. Estrategia segura: regex sobre el texto original
  // con una clase que ignore tildes a nivel de patrón por token.
  const unicos = [];
  const visto = new Set();
  if (qNorm && qNorm.length >= 3) {
    unicos.push(qNorm);
    visto.add(qNorm);
  }
  for (const t of toks) {
    if (!visto.has(t) && t.length >= 2) {
      unicos.push(t);
      visto.add(t);
    }
  }
  if (!unicos.length) return escapar(orig);
  const clases = unicos
    .sort((a, b) => b.length - a.length)
    .map(tokenAClase)
    .join("|");
  const re = new RegExp("(" + clases + ")", "gi");
  let last = 0;
  let m;
  const s = orig;
  // search on NFD-stripped is hard; apply regex on a folded copy with map
  const { folded, map } = plegarConMapa(s);
  const re2 = new RegExp(clases, "gi");
  const ranges = [];
  while ((m = re2.exec(folded))) {
    const i0 = map[m.index];
    const i1 = map[m.index + m[0].length - 1] + 1;
    if (i0 != null && i1 != null) ranges.push([i0, i1]);
  }
  if (!ranges.length) return escapar(orig);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    if (!merged.length || r[0] > merged[merged.length - 1][1]) merged.push(r);
    else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], r[1]);
  }
  let html = "";
  let p = 0;
  for (const [a, b] of merged) {
    html += escapar(s.slice(p, a)) + "<mark>" + escapar(s.slice(a, b)) + "</mark>";
    p = b;
  }
  html += escapar(s.slice(p));
  return html;
}

function plegarConMapa(s) {
  let folded = "";
  const map = [];
  for (let i = 0; i < s.length; i++) {
    const n = s[i].normalize("NFD");
    for (const ch of n) {
      if (/[\u0300-\u036f]/.test(ch)) continue;
      folded += ch.toLowerCase();
      map.push(i);
    }
  }
  return { folded, map };
}

function tokenAClase(t) {
  return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buscar(clips, indice, opts) {
  const q = (opts.q || "").trim();
  const qNorm = normalizar(q);
  const toks = tokensDe(q);
  const tema = opts.tema || null;
  const tag = opts.tag || null;
  const anio = opts.anio || null;
  const mes = opts.mes || null;
  const tipo = opts.tipo || null;
  const seccion = opts.seccion || null;

  let lista = [];
  for (let i = 0; i < clips.length; i++) {
    const c = clips[i];
    if (tipo && (c.filtro || c.tipo) !== tipo) continue;
    if (seccion && c.seccion !== seccion) continue;
    if (tema && c.tema !== tema) continue;
    if (tag && !(c.tags || []).includes(tag)) continue;
    if (anio && String(c.anio || (c.fecha || "").slice(0, 4)) !== String(anio)) continue;
    if (mes) {
      const m = (c.fecha || "").slice(5, 7);
      if (m !== String(mes).padStart(2, "0")) continue;
    }
    lista.push(i);
  }

  if (!q) {
    return lista.map((i) => ({ i, score: 0, kw: 0, sem: 0, campos: 0 }));
  }

  const qVec = vectorConsulta(q, indice);
  const brutos = [];
  for (const i of lista) {
    const c = clips[i];
    const trans = indice.trans[String(c.id)] || "";
    const kw = puntuarPalabras(c, qNorm, toks, trans);
    let sem = 0;
    if (qVec) {
      const dvec = deCuantizar(indice.docI8, indice.docEsc, indice.dim, i);
      sem = coseno(qVec, normalizarVec(dvec));
    }
    brutos.push({ i, kw: kw.score, aciertos: kw.aciertos, campos: kw.campos, sem });
  }
  const conKw = brutos.filter((r) => r.aciertos > 0);
  const soloSem = brutos.filter((r) => {
    if (r.aciertos !== 0 || r.sem <= 0) return false;
    const c = clips[r.i];
    // Los avisos cortos (en revisión, etc.) no entran como extra por sentido.
    if ((c.filtro || c.tipo) === "aviso") return false;
    return true;
  });
  let elegidos;
  if (conKw.length) {
    soloSem.sort((a, b) => b.sem - a.sem);
    const extras = soloSem.filter((r) => r.sem >= 0.62).slice(0, 12);
    elegidos = conKw.concat(extras);
  } else {
    soloSem.sort((a, b) => b.sem - a.sem);
    elegidos = soloSem.filter((r) => r.sem >= 0.52).slice(0, 40);
  }

  let maxKw = 0;
  let maxSem = 0;
  for (const r of elegidos) {
    if (r.kw > maxKw) maxKw = r.kw;
    if (r.sem > maxSem) maxSem = r.sem;
  }
  const out = elegidos.map((r) => {
    const kwN = maxKw ? r.kw / maxKw : 0;
    const semN = maxSem ? Math.max(0, r.sem) / (maxSem || 1) : 0;
    const score = 0.62 * kwN + 0.38 * semN;
    return { i: r.i, score, kw: r.kw, sem: r.sem, campos: r.campos };
  });
  out.sort((a, b) => b.score - a.score || b.kw - a.kw || b.sem - a.sem);
  return out;
}

if (typeof window !== "undefined") {
  window.IndiceBuscar = {
    normalizar,
    tokensDe,
    buscar,
    recorteConMarca,
    resaltar,
    escapar,
    vectorConsulta,
  };
}
