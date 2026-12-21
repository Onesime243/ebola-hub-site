/* Courbes épidémiologiques › Courbes par territoire (petits multiples)
   Une courbe par territoire enfant du périmètre courant : provinces au niveau national, zones de santé dans une
   province, aires de santé dans une zone. Chaque courbe est un SVG autonome (titre, sous-titres, barres empilées
   vivants / décès par période, létalité en pointillé sur l'axe de droite, encadré « Résultats ») exportable en PNG,
   seul ou en planche. Installé par courbes.js (HubCourbes.install). */
(function () {
  "use strict";
  let H = null, C = null, Ch = null, T = s => s, OPT = null, optSave = () => {}, segO = null, selO = null, filterBar = () => "", clickTerritory = () => {};
  const NAVY = "#193453", RED = "#C0392B", INK = "#1f2937", MUTED = "#6b7280", GRID = "#e5e7eb";
  const PAL = ["#193453", "#C0392B", "#16866C", "#D97706", "#356B9E", "#7c3aed", "#0f766e", "#b45309", "#be185d", "#4b5563", "#2563eb", "#65a30d"];
  const DEF = { mcols: "2", msort: "n", mmin: "0", mcfr: "1", mstack: "dc", maxis: "commun", mnorm: "n", msel: [], mselScope: "" };
  const W = 760, HT = 456, M = { t: 96, r: 64, b: 94, l: 62 };
  const esc = s => H.esc(s), nf = (v, d) => H.nf(v, d), $ = s => H.$(s);
  const dmy = d => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "";
  const pct = v => v === null || v === undefined || !Number.isFinite(v) ? "—" : nf(v, v < 10 ? 1 : 0) + " %";
  function isoWeek(d) { const dt = new Date(d + "T00:00:00Z"); const day = (dt.getUTCDay() + 6) % 7; dt.setUTCDate(dt.getUTCDate() - day + 3); const fy = new Date(Date.UTC(dt.getUTCFullYear(), 0, 4)); const w = 1 + Math.round(((dt - fy) / 86400000 - 3 + ((fy.getUTCDay() + 6) % 7)) / 7); return { w, y: dt.getUTCFullYear() }; }
  const niceMax = v => { if (!(v > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v * 1.04) return m * p; return 10 * p; };
  const lvlShort = l => ({ national: "RDC", province: T("Province"), zone: "ZS", aire: "AS" })[l] || "";
  const lvlLong = l => ({ national: T("national"), province: T("province"), zone: T("zone de santé"), aire: T("aire de santé") })[l] || "";
  const clsTxt = () => T(C.F.cl === "cp" ? "cas confirmés et probables" : "cas confirmés");
  const periodWord = () => T({ d: "Jour", w: "Semaine", m: "Mois" }[C.F.g]);
  const basisWord = () => T({ on: "de début des symptômes", lab: "de confirmation", notif: "de notification" }[C.F.b]);
  const xTitle = () => `${periodWord()} ${basisWord()}`;
  const uid = () => "m" + Math.random().toString(36).slice(2, 8);

  /* ---------------- données ---------------- */
  function compute() {
    const lvl = C.level(), kids = C.children(), P = C.periods(), idx = C.periodIndex(), sel = C.sel();
    const units = kids.length ? kids : [{ key: C.scopeName(), label: C.scopeName(), field: null, level: lvl }];
    const field = kids.length ? kids[0].field : null;
    const by = new Map(units.map(u => [u.key, { u, rows: P.map(p => ({ k: p.k, label: p.label, long: p.long, start: p.start, end: p.end, incomplet: p.incomplet, n: 0, d: 0, v: 0, cfr: null })), n: 0, d: 0, last: null, first: null }]));
    sel.forEach(r => {
      const key = field ? r.x.c[field] : units[0].key; const b = by.get(key); if (!b) return;
      const i = idx.get(C.periodKey(r.d)); if (i === undefined) return;
      const row = b.rows[i]; row.n++; b.n++; if (r.x.dead) { row.d++; b.d++; }
      if (!b.last || r.d > b.last) b.last = r.d; if (!b.first || r.d < b.first) b.first = r.d;
    });
    const list = [...by.values()].map(b => {
      b.rows.forEach(r => { r.v = r.n - r.d; r.cfr = r.n ? +(100 * r.d / r.n).toFixed(1) : null; });
      b.cfr = b.n ? 100 * b.d / b.n : null; b.peak = b.rows.reduce((a, r) => r.n > (a ? a.n : 0) ? r : a, null);
      b.pop = C.population(b.u.level, b.u.key); b.firstIdx = b.rows.findIndex(r => r.n > 0);
      return b;
    });
    const min = +OPT.mmin || 0;
    const out = list.filter(b => (b.n >= min && b.n > 0) || !kids.length);
    const s = OPT.msort;
    out.sort(s === "az" ? (a, b) => a.u.label.localeCompare(b.u.label) : s === "recent" ? (a, b) => (b.last || "").localeCompare(a.last || "") || b.n - a.n : s === "cfr" ? (a, b) => (b.cfr || 0) - (a.cfr || 0) || b.n - a.n : (a, b) => b.n - a.n);
    return { lvl, kids, P, list: out, total: list.filter(b => b.n > 0).length, hidden: list.filter(b => b.n > 0).length - out.length, childLevel: kids.length ? kids[0].level : lvl, field };
  }
  const scopeKey = () => C.scopePath() + "|" + C.level();
  function selected() { if (OPT.mselScope !== scopeKey()) { OPT.msel = []; OPT.mselScope = scopeKey(); optSave(); } return Array.isArray(OPT.msel) ? OPT.msel : []; }

  /* ---------------- SVG autonome d'un territoire ---------------- */
  function miniSVG(b, ctx) {
    const own = OPT.maxis === "propre" && b.firstIdx > 0;
    const rows = own ? b.rows.slice(b.firstIdx) : b.rows;
    const n = rows.length, pw = W - M.l - M.r, ph = HT - M.t - M.b, bw = pw / Math.max(1, n);
    const X = i => M.l + i * bw, Y0 = M.t + ph;
    const ymax = niceMax(Math.max(1, ...rows.map(r => r.n)));
    const Y = v => Y0 - (v / ymax) * ph, YR = v => Y0 - (v / 100) * ph;
    const id = uid(), stack = OPT.mstack === "dc", showCfr = OPT.mcfr === "1";
    const title = `${T("Tendances cas confirmés et décès")} ${lvlShort(b.u.level)} ${b.u.label} MVE 17, RDC`;
    const lastP = b.last ? (C.F.g === "w" ? `S${isoWeek(b.last).w} ${isoWeek(b.last).y}` : C.F.g === "m" ? C.periodLabel(C.periodKey(b.last), "m", true) : dmy(b.last)) : "";
    const sub1 = b.n ? `${lvlShort(b.u.level)} ${b.u.label} : ${nf(b.n)} ${clsTxt()} ${T("dont")} ${nf(b.d)} ${T("décès")} (${pct(b.cfr)}) · ${T("dernier cas")} : ${C.F.g === "w" ? T("semaine") + " " + lastP : lastP} (${T("jusqu’au")} ${dmy(b.last)})` : `${lvlShort(b.u.level)} ${b.u.label} : ${T("aucun cas sur la période")}`;
    const sub2 = `${T("Liste linéaire des cas disponible au")} ${dmy(C.cutoff())} · ${T("période")} ${dmy(C.d0())} – ${dmy(C.d1())}${b.pop ? ` · ${T("population")} ${nf(b.pop)}` : ""}`;
    const resParts = b.n ? [`${T("Résultats")} : ${nf(b.n)} ${clsTxt()} ${T("dont")} ${nf(b.d)} ${T("décès")} (${T("létalité")} ${pct(b.cfr)})`, `${T("pic")} : ${b.peak ? `${nf(b.peak.n)} ${T("cas")} (${b.peak.long})` : "—"}`, `${T("dernier cas")} : ${dmy(b.last)}`, `${xTitle()}${rows.some(r => r.incomplet) ? ` (${T("période incomplète hachurée")})` : ""}`] : [`${T("Résultats")} : ${T("aucun cas sur la période")}.`];
    const f = "Helvetica Neue, Helvetica, Arial, sans-serif";
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${HT}" width="${W}" height="${HT}" font-family="${f}" class="crb-mini-chart" role="img" aria-label="${esc(title)}">`;
    s += `<defs><pattern id="h${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#9ca3af" stroke-width="1.2"/></pattern></defs>`;
    s += `<rect x="0" y="0" width="${W}" height="${HT}" fill="#ffffff"/>`;
    s += `<text x="${M.l}" y="24" font-size="15" font-weight="700" fill="${NAVY}">${esc(title)}</text>`;
    s += `<text x="${M.l}" y="41" font-size="10.5" fill="${MUTED}">${esc(sub1)}</text><text x="${M.l}" y="55" font-size="10.5" fill="${MUTED}">${esc(sub2)}</text>`;
    // légende
    const lg = []; if (stack) { lg.push([NAVY, T("Vivant")]); lg.push([RED, T("Décédé")]); } else lg.push([NAVY, clsTxt()]);
    let lx = M.l + pw / 2 - (lg.length * 78 + (showCfr && stack ? 90 : 0)) / 2;
    lg.forEach(([c, t]) => { s += `<rect x="${lx}" y="${M.t - 22}" width="12" height="9" fill="${c}"/><text x="${lx + 16}" y="${M.t - 14}" font-size="10.5" fill="${INK}">${esc(t)}</text>`; lx += 78; });
    if (showCfr && stack) s += `<line x1="${lx}" y1="${M.t - 17}" x2="${lx + 18}" y2="${M.t - 17}" stroke="#111" stroke-width="1.5" stroke-dasharray="4 3"/><text x="${lx + 22}" y="${M.t - 14}" font-size="10.5" fill="${INK}">${esc(T("Létalité (%)"))}</text>`;
    // grille et axe gauche
    const ticks = [4, 5, 2, 3].find(k => Number.isInteger(ymax / k)) || 4;
    for (let i = 0; i <= ticks; i++) { const v = ymax * i / ticks, y = Y(v); s += `<line x1="${M.l}" y1="${y}" x2="${M.l + pw}" y2="${y}" stroke="${GRID}" stroke-width="1"/><text x="${M.l - 6}" y="${y + 3.5}" font-size="10" text-anchor="end" fill="${MUTED}">${nf(v, Number.isInteger(v) ? 0 : 1)}</text>`; }
    s += `<text transform="translate(14 ${M.t + ph / 2}) rotate(-90)" font-size="10.5" text-anchor="middle" fill="${INK}">${esc(T("Nombre de cas confirmés et décès"))}</text>`;
    // axe droit (létalité)
    if (showCfr && stack) { for (let i = 0; i <= 4; i++) { const v = 25 * i, y = YR(v); s += `<text x="${M.l + pw + 6}" y="${y + 3.5}" font-size="10" fill="${MUTED}">${v} %</text>`; } s += `<text transform="translate(${W - 14} ${M.t + ph / 2}) rotate(90)" font-size="10.5" text-anchor="middle" fill="${INK}">${esc(T("Létalité (%)"))}</text>`; }
    // périodes incomplètes
    rows.forEach((r, i) => { if (r.incomplet) s += `<rect x="${X(i)}" y="${M.t}" width="${bw}" height="${ph}" fill="url(#h${id})" opacity=".55"/>`; });
    // barres
    const gap = Math.min(3, bw * 0.14), bwi = Math.max(1, bw - gap);
    rows.forEach((r, i) => {
      if (!r.n) return; const x = X(i) + gap / 2, tip = `${r.long} : ${nf(r.n)} ${T("cas")}, ${nf(r.d)} ${T("décès")}${r.cfr !== null ? ` (${pct(r.cfr)})` : ""}`;
      if (stack) { if (r.d) s += `<rect x="${x}" y="${Y(r.d)}" width="${bwi}" height="${Y0 - Y(r.d)}" fill="${RED}"><title>${esc(tip)}</title></rect>`; if (r.v) s += `<rect x="${x}" y="${Y(r.n)}" width="${bwi}" height="${Y(r.d) - Y(r.n)}" fill="${NAVY}"><title>${esc(tip)}</title></rect>`; }
      else s += `<rect x="${x}" y="${Y(r.n)}" width="${bwi}" height="${Y0 - Y(r.n)}" fill="${NAVY}"><title>${esc(tip)}</title></rect>`;
    });
    // létalité (pointillé) sur l'axe de droite
    if (showCfr && stack) { const pts = rows.map((r, i) => r.cfr === null ? null : [X(i) + bw / 2, YR(r.cfr)]).filter(Boolean); if (pts.length) { s += `<polyline points="${pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="#111" stroke-width="1.5" stroke-dasharray="4 3"/>`; pts.forEach(p => s += `<circle cx="${p[0]}" cy="${p[1]}" r="2" fill="#111"/>`); } }
    // axe X
    s += `<line x1="${M.l}" y1="${Y0}" x2="${M.l + pw}" y2="${Y0}" stroke="#374151" stroke-width="1"/>`;
    const every = Math.max(1, Math.ceil(n / 14));
    rows.forEach((r, i) => { if (i % every && i !== n - 1) return; const x = X(i) + bw / 2; s += `<line x1="${x}" y1="${Y0}" x2="${x}" y2="${Y0 + 4}" stroke="#374151"/>`; if (C.F.g === "w") { const w = isoWeek(r.k); s += `<text x="${x}" y="${Y0 + 16}" font-size="9.5" text-anchor="middle" fill="${INK}">S${w.w}</text><text x="${x}" y="${Y0 + 27}" font-size="9" text-anchor="middle" fill="${MUTED}">${w.y}</text>`; } else s += `<text x="${x}" y="${Y0 + 16}" font-size="9.5" text-anchor="middle" fill="${INK}">${esc(r.label)}</text>`; });
    s += `<text x="${M.l + pw / 2}" y="${Y0 + 42}" font-size="10.5" text-anchor="middle" fill="${INK}">${esc(xTitle())}</text>`;
    // encadré résultats
    // encadré « Résultats » sur deux lignes au plus (remplissage glouton, ≈ 5 px par caractère à 9,6 px)
    const maxCh = Math.floor((W - M.l - 4) / 5.1); const lines = [""]; resParts.forEach(pt => { const cur = lines[lines.length - 1]; const cand = cur ? cur + " ; " + pt : pt; if (cand.length <= maxCh || !cur) lines[lines.length - 1] = cand; else lines.push(pt); });
    const line1 = lines[0], line2 = lines.slice(1).join(" ; ");
    s += `<rect x="${M.l - 8}" y="${HT - 42}" width="${W - M.l - 8}" height="36" fill="#f8fafc" stroke="#cbd5e1" rx="3"/>`;
    s += `<text x="${M.l - 2}" y="${HT - 28}" font-size="9.6" fill="${INK}">${esc(line1)}</text>`;
    if (line2) s += `<text x="${M.l - 2}" y="${HT - 14}" font-size="9.6" fill="${INK}">${esc(line2.length > 125 ? line2.slice(0, 122) + "…" : line2)}</text>`;
    s += `<text x="${W - 6}" y="${HT - 46}" font-size="8.5" text-anchor="end" fill="${MUTED}">${esc(ctx.src)}</text>`;
    return s + "</svg>";
  }

  /* ---------------- page ---------------- */
  function headPanel(R) {
    const path = [["RDC", {}], [C.F.prov, { prov: C.F.prov }], [C.F.zs, { prov: C.F.prov, zs: C.F.zs }], [C.F.as, { prov: C.F.prov, zs: C.F.zs, as: C.F.as }]].filter(x => x[0]);
    const crumbs = path.map((p, i) => i === path.length - 1 ? `<b>${esc(p[0])}</b>` : `<button class="btn sm" type="button" data-mup="${i}">${esc(p[0])}</button>`).join(" › ");
    const nsel = selected().filter(k => R.list.some(b => b.u.key === k)).length;
    const body = `<div class="crb-mini-crumbs">${crumbs} <span class="muted">· ${nf(R.list.length)} ${T(R.list.length > 1 ? "territoires affichés" : "territoire affiché")} (${lvlLong(R.childLevel)})${R.hidden ? ` · ${nf(R.hidden)} ${T("masqués par le minimum de cas")}` : ""}</span></div>
      <div class="crb-opts crb-mini-opts">
        <div class="field"><span>${T("Colonnes")}</span>${segO("mcols", [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]])}</div>
        <label class="field"><span>${T("Tri")}</span>${selO("msort", [["n", "Cas (décroissant)"], ["az", "Alphabétique"], ["recent", "Dernier cas le plus récent"], ["cfr", "Létalité (décroissante)"]])}</label>
        <label class="field"><span>${T("Minimum de cas")}</span>${selO("mmin", [["0", "0"], ["5", "5"], ["10", "10"], ["20", "20"], ["50", "50"]])}</label>
        <div class="field"><span>${T("Barres")}</span>${segO("mstack", [["dc", "Vivants / Décès"], ["n", "Cas seuls"]])}</div>
        <div class="field"><span>${T("Létalité")}</span>${segO("mcfr", [["1", "Afficher"], ["0", "Masquer"]])}</div>
        <div class="field"><span>${T("Axe des temps")}</span>${segO("maxis", [["commun", "Commun"], ["propre", "Propre"]])}</div>
        <div class="field"><span>&nbsp;</span><div class="crb-btns"><button class="btn sm" type="button" data-mplanche>⤓ ${T("Planche PNG")}</button><button class="btn sm" type="button" data-mall>⤓ ${T("Chaque PNG")}</button><button class="btn sm" type="button" data-mselall>${T("Tout sélectionner")}</button><button class="btn sm" type="button" data-mselnone ${nsel ? "" : "disabled"}>${T("Vider la sélection")} (${nsel})</button></div></div>
      </div>
      <p class="muted crb-mini-help">${T("Au niveau national : une courbe par province ; dans une province : une par zone de santé ; dans une zone : une par aire de santé. « Ouvrir » descend d’un niveau ; cocher « Comparer » sur plusieurs territoires superpose leurs courbes.")}${R.childLevel === "aire" && !R.kids.length ? ` <b>${T("Niveau le plus fin : l’aire de santé n’a pas de sous-territoire.")}</b>` : ""}</p>`;
    return H.panel("Courbes par territoire", `${T("Une courbe par")} ${lvlLong(R.childLevel)} · ${esc(C.scopePath())} · ${clsTxt()} · ${xTitle().toLowerCase()}`, body, { fold: false, id: "crb-multi-head", cls: "crb-panel" });
  }
  function comparePanel(R) {
    const keys = selected().filter(k => R.list.some(b => b.u.key === k)); if (keys.length < 2) return "";
    const popOk = keys.every(k => R.list.find(b => b.u.key === k).pop);
    const body = `<div class="crb-opts"><div class="field"><span>${T("Mesure")}</span>${segO("mnorm", popOk ? [["n", "Cas par période"], ["100k", "Cas pour 100 000"]] : [["n", "Cas par période"]])}</div></div><div class="chart crb-chart" id="crb-multi-cmp"></div><div class="table-wrap" id="crb-multi-cmpt"></div>`;
    return H.panel("Comparaison des territoires sélectionnés", `${nf(keys.length)} ${T("territoires")} · ${xTitle().toLowerCase()}`, body, { fold: false, id: "crb-multi-cmp-p", cls: "crb-panel" });
  }
  function html() {
    const R = compute(); const sel = selected();
    const cols = Math.min(4, Math.max(1, +OPT.mcols || 2));
    const cards = R.list.map((b, i) => `<div class="crb-mini" data-mkey="${esc(b.u.key)}" data-mi="${i}">
        <div class="crb-mini-head"><label class="crb-mini-sel"><input type="checkbox" data-msel="${esc(b.u.key)}" ${sel.includes(b.u.key) ? "checked" : ""}> ${T("Comparer")}</label><div class="crb-btns"><button class="btn sm" type="button" data-mpng="${i}">⤓ PNG</button>${R.kids.length ? `<button class="btn sm" type="button" data-mopen="${esc(b.u.key)}">${T("Ouvrir")} ▸</button>` : ""}</div></div>
        <div class="crb-mini-svg" id="crb-mini-${i}"></div></div>`).join("");
    return filterBar() + headPanel(R) + comparePanel(R) + `<div class="crb-mini-grid cols${cols}">${cards || `<div class="empty">${T("Aucun cas dans le périmètre et la période choisis.")}</div>`}</div>`;
  }
  let LAST = null;
  function draw() {
    const R = compute(); LAST = R;
    const ctx = { src: `SGI MVE 17 · Linelist DHIS2 ${dmy(C.cutoff())}` };
    R.list.forEach((b, i) => { const el = $(`#crb-mini-${i}`); if (el) { b.svg = miniSVG(b, ctx); el.innerHTML = b.svg; } });
    drawCompare(R);
  }
  function drawCompare(R) {
    const el = $("#crb-multi-cmp"); if (!el) return;
    const keys = selected().filter(k => R.list.some(b => b.u.key === k)); const bs = keys.map(k => R.list.find(b => b.u.key === k));
    const per100k = OPT.mnorm === "100k" && bs.every(b => b.pop);
    const data = R.P.map((p, i) => { const r = { k: p.k, label: p.label, long: p.long, incomplet: p.incomplet }; bs.forEach((b, j) => { const n = b.rows[i].n; r["t" + j] = per100k ? +(1e5 * n / b.pop).toFixed(2) : n; }); return r; });
    const inc = R.P.findIndex(p => p.incomplet);
    Ch.xy(el, { data, x: "k", xLabel: (v, r, long) => long ? r.long : r.label, series: bs.map((b, j) => ({ key: "t" + j, label: b.u.label, color: PAL[j % PAL.length], type: "line", markers: false, width: 2 })), shade: inc >= 0 ? { from: inc, label: T("incomplet") } : null, height: 320, digits: per100k ? 2 : 0, xTitle: xTitle(), yFmt: per100k ? (v => nf(v, 1)) : undefined });
    const tb = $("#crb-multi-cmpt"); if (tb) tb.innerHTML = `<table><thead><tr><th>${T("Territoire")}</th><th>${T("Cas")}</th><th>${T("Décès")}</th><th>${T("Létalité")}</th><th>${T("Pic")}</th><th>${T("Dernier cas")}</th>${per100k ? `<th>${T("Incidence cumulée /100 000")}</th>` : ""}</tr></thead><tbody>${bs.map((b, j) => `<tr><td><i class="dot" style="background:${PAL[j % PAL.length]}"></i> ${esc(b.u.label)}</td><td>${nf(b.n)}</td><td>${nf(b.d)}</td><td>${pct(b.cfr)}</td><td>${b.peak ? `${nf(b.peak.n)} · ${esc(b.peak.label)}` : "—"}</td><td>${dmy(b.last)}</td>${per100k ? `<td>${nf(1e5 * b.n / b.pop, 1)}</td>` : ""}</tr>`).join("")}</tbody></table>`;
  }

  /* ---------------- exports PNG ---------------- */
  const fileSafe = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  function svgImage(svgText) { return new Promise((ok, ko) => { const img = new Image(); img.onload = () => ok(img); img.onerror = ko; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText); }); }
  function save(canvas, name) { const a = document.createElement("a"); a.download = name; a.href = canvas.toDataURL("image/png"); document.body.appendChild(a); a.click(); a.remove(); }
  async function pngOne(b, sc = 2) {
    const img = await svgImage(b.svg); const c = document.createElement("canvas"); c.width = W * sc; c.height = HT * sc;
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    save(c, `courbe_${fileSafe(lvlShort(b.u.level))}_${fileSafe(b.u.label)}_${C.cutoff()}.png`);
  }
  async function planche(R) {
    const list = R.list.slice(0, 60); if (!list.length) return;
    const cols = Math.min(3, Math.max(1, +OPT.mcols || 2)), rows = Math.ceil(list.length / cols), sc = 1.5, head = 64, pad = 18;
    const c = document.createElement("canvas"); c.width = (cols * W + (cols + 1) * pad) * sc; c.height = (head + rows * (HT + pad) + pad) * sc;
    const x = c.getContext("2d"); x.scale(sc, sc); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = NAVY; x.font = "700 20px Helvetica Neue, Helvetica, Arial, sans-serif"; x.fillText(`${T("Courbes par territoire")} — ${C.scopePath()} (${lvlLong(R.childLevel)})`, pad, 30);
    x.fillStyle = MUTED; x.font = "12px Helvetica Neue, Helvetica, Arial, sans-serif"; x.fillText(`${clsTxt()} · ${xTitle()} · ${T("période")} ${dmy(C.d0())} – ${dmy(C.d1())} · ${nf(list.length)} ${T("territoires")}${R.list.length > 60 ? ` (${T("60 premiers")})` : ""} · SGI MVE 17, Linelist DHIS2 ${dmy(C.cutoff())}`, pad, 50);
    for (let i = 0; i < list.length; i++) { const img = await svgImage(list[i].svg); const cx = pad + (i % cols) * (W + pad), cy = head + Math.floor(i / cols) * (HT + pad); x.drawImage(img, cx, cy, W, HT); x.strokeStyle = "#e5e7eb"; x.strokeRect(cx + .5, cy + .5, W - 1, HT - 1); }
    save(c, `planche_courbes_${fileSafe(C.scopePath())}_${C.cutoff()}.png`);
  }
  async function pngAll(R) { for (const b of R.list) { await pngOne(b); await new Promise(r => setTimeout(r, 350)); } }

  /* ---------------- événements ---------------- */
  document.addEventListener("click", e => {
    const t = e.target;
    const up = t.closest("[data-mup]"); if (up) { const i = +up.dataset.mup; C.set(i === 0 ? { prov: "" } : i === 1 ? { zs: "" } : { as: "" }); H.render(); return; }
    const op = t.closest("[data-mopen]"); if (op) { clickTerritory(op.dataset.mopen); return; }
    const pg = t.closest("[data-mpng]"); if (pg && LAST) { const b = LAST.list[+pg.dataset.mpng]; if (b) pngOne(b); return; }
    if (t.closest("[data-mplanche]") && LAST) { const btn = t.closest("[data-mplanche]"); btn.disabled = true; planche(LAST).finally(() => { btn.disabled = false; }); return; }
    if (t.closest("[data-mall]") && LAST) { const btn = t.closest("[data-mall]"); btn.disabled = true; pngAll(LAST).finally(() => { btn.disabled = false; }); return; }
    if (t.closest("[data-mselall]") && LAST) { OPT.msel = LAST.list.slice(0, 12).map(b => b.u.key); OPT.mselScope = scopeKey(); optSave(); H.render(); return; }
    if (t.closest("[data-mselnone]")) { OPT.msel = []; OPT.mselScope = scopeKey(); optSave(); H.render(); return; }
  });
  document.addEventListener("change", e => {
    const cb = e.target.closest("[data-msel]"); if (!cb) return;
    const k = cb.dataset.msel; let s = selected().filter(x => x !== k); if (cb.checked) s = s.concat(k); if (s.length > 12) { s = s.slice(-12); }
    OPT.msel = s; OPT.mselScope = scopeKey(); optSave(); H.render();
  });

  window.HubCourbesMulti = {
    TAB: { id: "crb-multi", t: "Courbes par territoire", i: "M3 3h18v18H3zm2 2v6h6V5zm8 0v6h6V5zM5 13v6h6v-6zm8 0v6h6v-6z" },
    install(o) { H = o.H; C = o.C; Ch = o.Ch; T = o.T; OPT = o.OPT; optSave = o.optSave; segO = o.segO; selO = o.selO; filterBar = o.filterBar; clickTerritory = o.clickTerritory; Object.keys(DEF).forEach(k => { if (OPT[k] === undefined) OPT[k] = Array.isArray(DEF[k]) ? [] : DEF[k]; }); },
    html, draw, compute, isoWeek, svgImage, last: () => LAST
  };
})();
