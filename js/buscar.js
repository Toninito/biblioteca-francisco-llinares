/* Búsqueda híbrida: palabras exactas + variantes (stemmer ligero tipo Snowball
   en español) + sentido (promedio de vectores de palabra).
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
  const s = normalizar(texto);
  const out = [];
  const re = /[a-z0-9]+/g;
  let m;
  while ((m = re.exec(s))) {
    if (m[0].length >= 2) out.push(m[0]);
  }
  return out;
}

function esVocal(c) {
  return c === "a" || c === "e" || c === "i" || c === "o" || c === "u";
}

function regiones(w) {
  const n = w.length;
  let r1 = n, r2 = n, rv = n;
  for (let i = 1; i < n; i++) {
    if (!esVocal(w[i]) && esVocal(w[i - 1])) { r1 = i + 1; break; }
  }
  for (let i = r1 + 1; i < n; i++) {
    if (!esVocal(w[i]) && esVocal(w[i - 1])) { r2 = i + 1; break; }
  }
  if (n >= 3) {
    if (!esVocal(w[1])) {
      for (let i = 2; i < n; i++) if (esVocal(w[i])) { rv = i + 1; break; }
    } else if (esVocal(w[0]) && esVocal(w[1])) {
      for (let i = 2; i < n; i++) if (!esVocal(w[i])) { rv = i + 1; break; }
    } else rv = 3;
  }
  return { r1, r2, rv };
}

function sufijoEn(w, desde, lista) {
  for (const s of lista) {
    if (s && w.endsWith(s) && w.length - s.length >= desde && w.length > s.length) return s;
  }
  return "";
}

function unicosLargos(arr) {
  const v = new Set();
  const out = [];
  for (const s of arr) {
    if (s && !v.has(s)) { v.add(s); out.push(s); }
  }
  out.sort((a, b) => b.length - a.length);
  return out;
}

const PRON = unicosLargos(["selas","selos","sela","selo","las","les","los","nos","la","le","lo","me","se"]);
const PRE_PRON = ["yendo","ando","iendo","ar","er","ir"];
const S1 = unicosLargos([
  "amientos","imientos","amiento","imiento","aciones","adoras","adores","ancias","antes",
  "anzas","ismos","ables","ibles","istas","osos","osas","icas","icos",
  "adora","acion","ancia","ante","anza","ismo","able","ible","ista","oso","osa","ico","ica","ador",
]);
const S2A = unicosLargos(["yeron","yendo","yamos","yais","yan","yen","yas","yes","ya","ye","yo"]);
const S2B = unicosLargos([
  "ariamos","ariais","eriamos","eriais","iriamos","iriais",
  "arian","arias","aria","erian","erias","eria","irian","irias","iria",
  "aremos","arais","ereis","iremos","ireis",
  "aran","aras","aren","ares","ara","are",
  "eran","eras","eren","eres","era","ere",
  "iran","iras","iren","ires","ira","ire",
  "abamos","abais","aramos","asemos","aseis","asteis",
  "ieramos","ierais","iesemos","ieseis","isteis",
  "aban","abas","adas","ados","aron","asen","ases","aste",
  "ando","iendo","ieron","iera","ieras","ieran","iese","ieses","iesen","iste",
  "idas","idos","ida","ido","ada","ado",
  "iais","iamos","ian","ias","ia","io","eis","ais",
  "amos","emos","imos",
  "aba","ad","ed","id",
  "an","en","ar","er","ir","as","es","is",
]);
const S3 = ["os","a","o","e","i"];

function stem(raw) {
  let w = raw || "";
  if (w.length < 3) return w;
  let { r1, r2, rv } = regiones(w);

  const pr = sufijoEn(w, rv, PRON);
  if (pr) {
    const base = w.slice(0, w.length - pr.length);
    if (PRE_PRON.some((p) => base.endsWith(p))) w = base;
  }
  ({ r1, r2, rv } = regiones(w));

  const antes = w;
  let s = sufijoEn(w, r2, ["logias","logia"]);
  if (s) w = w.slice(0, w.length - s.length) + "log";
  else if ((s = sufijoEn(w, r2, ["uciones","ucion"]))) w = w.slice(0, w.length - s.length) + "u";
  else if ((s = sufijoEn(w, r2, ["encias","encia"]))) w = w.slice(0, w.length - s.length) + "ente";
  else if ((s = sufijoEn(w, r1, ["amente"]))) {
    w = w.slice(0, w.length - 6);
    if (w.endsWith("iv") && w.length - 2 >= r2) {
      w = w.slice(0, w.length - 2);
      if (w.endsWith("at") && w.length - 2 >= r2) w = w.slice(0, w.length - 2);
    } else if ((w.endsWith("os") || w.endsWith("ic") || w.endsWith("ad")) && w.length - 2 >= r2) {
      w = w.slice(0, w.length - 2);
    }
  } else if ((s = sufijoEn(w, r2, ["mente"]))) {
    w = w.slice(0, w.length - 5);
  } else if ((s = sufijoEn(w, r2, ["idades","edades","idad","edad"]))) {
    w = w.slice(0, w.length - s.length);
    if (w.endsWith("abil") && w.length - 4 >= r2) w = w.slice(0, w.length - 4);
    else if ((w.endsWith("ic") || w.endsWith("iv")) && w.length - 2 >= r2) w = w.slice(0, w.length - 2);
  } else if ((s = sufijoEn(w, r2, ["ivas","ivos","iva","ivo"]))) {
    w = w.slice(0, w.length - s.length);
    if (w.endsWith("at") && w.length - 2 >= r2) w = w.slice(0, w.length - 2);
  } else if ((s = sufijoEn(w, r2, S1))) {
    w = w.slice(0, w.length - s.length);
  }
  ({ r1, r2, rv } = regiones(w));

  if (w === antes) {
    s = sufijoEn(w, rv, S2A);
    if (s && w.slice(0, w.length - s.length).endsWith("u")) {
      w = w.slice(0, w.length - s.length);
    } else {
      s = sufijoEn(w, rv, S2B);
      if (s) {
        w = w.slice(0, w.length - s.length);
        if ((s === "en" || s === "es" || s === "eis") && w.endsWith("gu")) w = w.slice(0, w.length - 1);
      }
    }
  }
  ({ r1, r2, rv } = regiones(w));
  s = sufijoEn(w, rv, S3);
  if (s) {
    const prev = w;
    w = w.slice(0, w.length - s.length);
    if (s === "e" && w.endsWith("gu") && prev.length - 1 >= rv) w = w.slice(0, w.length - 1);
  }
  return w || raw;
}

const STEM_CACHE = new Map();
function stemUtil(t) {
  let s = STEM_CACHE.get(t);
  if (s !== undefined) return s;
  s = stem(t);
  if (s.length < 3) s = t;
  STEM_CACHE.set(t, s);
  return s;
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

function prepararCampo(texto) {
  const toks = tokensDe(texto);
  const exact = new Set(toks);
  const stems = new Set();
  for (const t of toks) stems.add(stemUtil(t));
  return { exact, stems, norm: normalizar(texto || "") };
}

function docsDe(indice, clips) {
  if (indice._docs && indice._docs.length === clips.length) return indice._docs;
  const docs = new Array(clips.length);
  for (let i = 0; i < clips.length; i++) {
    const c = clips[i];
    const tr = indice.trans[String(c.id)] || "";
    docs[i] = {
      tit: prepararCampo(c.titulo),
      tags: prepararCampo((c.tags || []).join(" ")),
      col: prepararCampo(c.coloquio || ""),
      pie: prepararCampo(c.pie || ""),
      tr: prepararCampo(tr),
    };
  }
  indice._docs = docs;
  return docs;
}

function puntuarPalabras(campos, qNorm, toks, qStems) {
  let score = 0;
  let bits = 0;
  let aciertos = 0;
  let exactos = 0;
  const pesos = [
    [campos.tit, 5, 2.8, 1],
    [campos.tags, 4, 2, 2],
    [campos.col, 1.5, 0.8, 0],
    [campos.pie, 2.2, 1.2, 4],
    [campos.tr, 1.2, 0.7, 8],
  ];
  if (toks.length >= 2 && qNorm && campos.tit.norm.includes(qNorm)) {
    score += 12;
    bits |= 1;
  }
  for (const t of toks) {
    const st = stemUtil(t);
    let hit = false;
    let hitExact = false;
    for (const [campo, wEx, wSt, bit] of pesos) {
      const ex = campo.exact.has(t);
      const sm = !ex && campo.stems.has(st);
      if (ex) {
        score += wEx;
        hit = true;
        hitExact = true;
        if (bit) bits |= bit;
      } else if (sm) {
        score += wSt;
        hit = true;
        if (bit) bits |= bit;
      }
    }
    if (hit) aciertos += 1;
    if (hitExact) exactos += 1;
  }
  if (!toks.length) return { score: 0, aciertos: 0, exactos: 0, campos: 0 };
  if (aciertos === 0) return { score: 0, aciertos: 0, exactos: 0, campos: 0 };
  if (exactos === toks.length) score += 6;
  else if (aciertos === toks.length) score += 2;
  score += exactos * 4;
  return { score, aciertos, exactos, campos: bits };
}

function tokenCoincide(normTok, toks, qStems) {
  if (normTok.length < 2) return false;
  if (toks.includes(normTok)) return true;
  return qStems.has(stemUtil(normTok));
}

function primerHit(original, toks, qStems) {
  const re = new RegExp(RE_TOK.source, "gu");
  let m;
  while ((m = re.exec(original))) {
    const raw = m[0];
    const norm = normalizar(raw.replace(/^#/, ""));
    if (tokenCoincide(norm, toks, qStems)) {
      return { pos: m.index, len: raw.length };
    }
  }
  return null;
}

function recorteConMarca(texto, toks, qNorm, radio) {
  const original = texto || "";
  if (!original) return "";
  radio = radio || 140;
  const qStems = new Set(toks.map(stemUtil));
  const hit = primerHit(original, toks, qStems);
  if (!hit) {
    const corto = original.length > 220 ? original.slice(0, 220) + "…" : original;
    return escapar(corto);
  }
  let a = hit.pos - radio;
  let b = hit.pos + hit.len + radio;
  if (a < 0) a = 0;
  if (b > original.length) b = original.length;
  const pref = a > 0 ? "…" : "";
  const suf = b < original.length ? "…" : "";
  return pref + resaltar(original.slice(a, b), toks, qNorm) + suf;
}

function escapar(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function resaltar(texto, toks, qNorm) {
  const orig = texto || "";
  if (!orig) return "";
  const qStems = new Set((toks || []).map(stemUtil));
  const re = new RegExp(RE_TOK.source, "gu");
  let last = 0;
  let html = "";
  let m;
  while ((m = re.exec(orig))) {
    const raw = m[0];
    const norm = normalizar(raw.replace(/^#/, ""));
    html += escapar(orig.slice(last, m.index));
    if (tokenCoincide(norm, toks, qStems)) html += "<mark>" + escapar(raw) + "</mark>";
    else html += escapar(raw);
    last = m.index + raw.length;
  }
  html += escapar(orig.slice(last));
  return html;
}

function dondeCoincide(clip, trans, q) {
  const toks = tokensDe(q);
  const qStems = new Set(toks.map(stemUtil));
  function campo(texto) {
    if (!texto) return { exact: false, stem: false };
    const toksC = tokensDe(texto);
    let exact = false, sm = false;
    for (const t of toksC) {
      if (toks.includes(t)) exact = true;
      else if (qStems.has(stemUtil(t))) sm = true;
    }
    return { exact, stem: sm, hit: exact || sm };
  }
  const titulo = campo(clip.titulo);
  const pie = campo(clip.pie);
  const tags = campo((clip.tags || []).join(" "));
  const coloquio = campo(clip.coloquio);
  const tr = campo(trans);
  return {
    titulo: titulo.hit,
    pie: pie.hit,
    tags: tags.hit,
    coloquio: coloquio.hit,
    trans: tr.hit,
    soloTrans: tr.hit && !titulo.hit && !pie.hit && !tags.hit && !coloquio.hit,
    exact: titulo.exact || pie.exact || tags.exact || coloquio.exact || tr.exact,
  };
}

function buscar(clips, indice, opts) {
  const q = (opts.q || "").trim();
  const qNorm = normalizar(q);
  const toks = tokensDe(q);
  const qStems = new Set(toks.map(stemUtil));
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
    if (opts.hilo && c.hilo !== opts.hilo) continue;
    if (tag && !(c.tags || []).includes(tag)) continue;
    if (anio && String(c.anio || (c.fecha || "").slice(0, 4)) !== String(anio)) continue;
    if (mes) {
      const m = (c.fecha || "").slice(5, 7);
      if (m !== String(mes).padStart(2, "0")) continue;
    }
    lista.push(i);
  }

  if (!q) {
    return lista.map((i) => ({ i, score: 0, kw: 0, sem: 0, campos: 0, exactos: 0 }));
  }

  const docs = docsDe(indice, clips);
  const qVec = vectorConsulta(q, indice);
  const brutos = [];
  for (const i of lista) {
    const kw = puntuarPalabras(docs[i], qNorm, toks, qStems);
    let sem = 0;
    if (qVec) {
      const dvec = deCuantizar(indice.docI8, indice.docEsc, indice.dim, i);
      sem = coseno(qVec, normalizarVec(dvec));
    }
    brutos.push({ i, kw: kw.score, aciertos: kw.aciertos, exactos: kw.exactos, campos: kw.campos, sem });
  }
  const conKw = brutos.filter((r) => r.aciertos > 0);
  const soloSem = brutos.filter((r) => {
    if (r.aciertos !== 0 || r.sem <= 0) return false;
    const c = clips[r.i];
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
    return { i: r.i, score, kw: r.kw, sem: r.sem, campos: r.campos, exactos: r.exactos || 0 };
  });
  out.sort((a, b) => (b.exactos - a.exactos) || (b.score - a.score) || (b.kw - a.kw) || (b.sem - a.sem));
  return out;
}

if (typeof window !== "undefined") {
  window.IndiceBuscar = {
    normalizar,
    tokensDe,
    stem,
    buscar,
    recorteConMarca,
    resaltar,
    escapar,
    vectorConsulta,
    dondeCoincide,
  };
}
