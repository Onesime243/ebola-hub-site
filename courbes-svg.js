/* Ebola Outbreak Analytics Hub — menu « Courbes épidémiologiques » : tracés SVG spécialisés (2026-12-21).
   Rendus que charts.js n'offre pas : barres divergentes, carte de chaleur, barres horizontales à seuils, forêt (estimation + IC),
   portrait de phase, courbes de survie / incidence cumulée, pyramide, diagramme de Sankey, cube espace-temps (isométrique).
   Tous les tracés sont déterministes, sans axe tronqué ni double axe ; chaque conteneur reçoit __tbl (données du graphique) pour
   l'export CSV et le bouton « Tableau » du panneau. */
(function () {
  const Ch = () => window.HubCharts;
  const T = s => (window.HubT ? window.HubT(s) : s);
  const col = c => Ch().col(c);
  const esc = s => Ch().esc(s);
  const nf = (v, d = 0) => Ch().nf(v, d);
  const NS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v !== null && v !== undefined) e.setAttribute(k, v); });
    if (parent) parent.appendChild(e);
    return e;
  }
  const txt = (parent, x, y, s, attrs) => { const t = el("text", Object.assign({ x, y, fill: col("--ink-2"), "font-size": 11 }, attrs || {}), parent); t.textContent = s; return t; };
  const niceMax = v => { if (!(v > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
  const ticks = (max, n = 5) => { const step = niceMax(max / n); const out = []; for (let v = 0; v <= max + 1e-9; v += step) out.push(+v.toFixed(6)); return out; };
  const register = (c, fn) => { const C = Ch(); if (C && C.redraw) { /* même registre que charts.js : redessin au redimensionnement */ } c.__crbDraw = fn; fn(); };
  const empty = (c, msg) => { c.innerHTML = `<div class="empty">${esc(msg || T("Aucune donnée"))}</div>`; c.__tbl = null; };
  const width = c => Math.max(280, c.clientWidth || 700);
  const tip = (html, ev) => Ch().showTip(html, ev), untip = () => Ch().hideTip();
  function frame(c, H) {
    c.innerHTML = ""; c.classList.add("chart", "crb-svg");
    const W = width(c);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", height: H, role: "img" }, c);
    return { svg, W, H };
  }
  function hatch(svg, id) {
    const defs = el("defs", {}, svg), p = el("pattern", { id, width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 6, height: 6, fill: "transparent" }, p); el("line", { x1: 0, y1: 0, x2: 0, y2: 6, stroke: col("--ink-2"), "stroke-width": 2, "stroke-opacity": .35 }, p);
    return `url(#${id})`;
  }
  const uid = (() => { let n = 0; return p => `${p}${++n}`; })();

  /* ---------- barres divergentes (E03) : valeurs positives et négatives, zéro au milieu ---------- */
  function diverging(c, o) {
    const data = o.data || [];
    if (!data.length) return empty(c, o.empty);
    const draw = () => {
      const { svg, W, H } = frame(c, o.height || 260);
      const m = { t: 16, r: 14, b: 34, l: 52 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
      const vals = data.map(r => Number(r[o.y])).filter(Number.isFinite);
      const amax = niceMax(Math.max(1, ...vals.map(Math.abs)) * 1.05);
      const Y = v => m.t + ph / 2 - (v / amax) * (ph / 2), bw = pw / data.length, X = i => m.l + i * bw + bw / 2;
      ticks(amax, 3).forEach(v => [v, -v].forEach(t => { if (t === 0 && v !== 0) return; const y = Y(t); el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: col("--line"), "stroke-dasharray": t === 0 ? null : "2 3" }, svg); txt(svg, m.l - 6, y + 4, (t > 0 ? "+" : "") + nf(t, o.digits ?? 0) + (o.unit || ""), { "text-anchor": "end", "font-size": 10 }); }));
      el("line", { x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0), stroke: col("--ink-2"), "stroke-width": 1.2 }, svg);
      const hp = hatch(svg, uid("crbh"));
      data.forEach((r, i) => {
        const v = Number(r[o.y]);
        if (!Number.isFinite(v)) { txt(svg, X(i), Y(0) - 4, "·", { "text-anchor": "middle", "font-size": 10 }); return; }
        const up = v >= 0, y0 = Y(0), y1 = Y(v), w = Math.max(1, bw * .72);
        el("rect", { x: X(i) - w / 2, y: Math.min(y0, y1), width: w, height: Math.max(.5, Math.abs(y0 - y1)), fill: r.incomplet ? hp : col(up ? (o.colUp || "#C0392B") : (o.colDown || "#16866C")), stroke: r.incomplet ? col("--ink-2") : null, "stroke-opacity": .4, rx: 1.5 }, svg);
      });
      const step = Math.max(1, Math.ceil(data.length / Math.max(3, Math.floor(pw / 64))));
      data.forEach((r, i) => { if (i % step === 0 || i === data.length - 1) txt(svg, X(i), H - m.b + 14, o.xLabel ? o.xLabel(r[o.x], r) : r[o.x], { "text-anchor": "middle", "font-size": 10 }); });
      if (o.xTitle) txt(svg, m.l + pw / 2, H - 4, o.xTitle, { "text-anchor": "middle", "font-size": 10, fill: col("--muted") });
      const ov = el("rect", { x: m.l, y: m.t, width: pw, height: ph, fill: "transparent" }, svg);
      ov.addEventListener("mousemove", ev => { const b = svg.getBoundingClientRect(); const i = Math.max(0, Math.min(data.length - 1, Math.floor(((ev.clientX - b.left) * W / b.width - m.l) / bw))); const r = data[i]; tip(`<b>${esc(o.xLabel ? o.xLabel(r[o.x], r, true) : r[o.x])}</b>${o.tip ? o.tip(r) : `<div class="row"><span>${esc(o.yLabel || "")}</span><b>${Number.isFinite(Number(r[o.y])) ? (r[o.y] > 0 ? "+" : "") + nf(r[o.y], o.digits ?? 1) + (o.unit || "") : "—"}</b></div>`}${r.incomplet ? `<div class="row"><span>${esc(T("période incomplète"))}</span></div>` : ""}`, ev); });
      ov.addEventListener("mouseleave", untip);
      c.__tbl = { cols: [o.xTitle || "x", o.yLabel || o.y].concat(o.extraCols ? o.extraCols.map(x => x[0]) : []), rows: data.map(r => [o.xLabel ? o.xLabel(r[o.x], r, true) : r[o.x], r[o.y]].concat(o.extraCols ? o.extraCols.map(x => r[x[1]]) : [])) };
    };
    register(c, draw);
  }

  /* ---------- carte de chaleur territoire × temps (E09) ---------- */
  function heatmap(c, o) {
    const rows = o.rows || [], cols = o.cols || [];
    if (!rows.length || !cols.length) return empty(c, o.empty);
    const draw = () => {
      const W = width(c), lw = Math.min(170, Math.max(90, W * .22)), cw = Math.max(8, (W - lw - 60) / cols.length), rh = o.rowHeight || 18;
      const H = 34 + rows.length * rh + 46;
      const { svg } = frame(c, H);
      const vmax = o.max || Math.max(1, ...rows.flatMap(r => r.v.filter(v => v !== null && v !== undefined)));
      const scale = v => { if (v === null || v === undefined) return col("--surface-2"); if (v <= 0) return "#f4f6f8"; const t = Math.min(1, (o.log ? Math.log1p(v) / Math.log1p(vmax) : v / vmax)); return ramp(t, o.ramp || ["#fde9e7", "#f4a582", "#d6604d", "#b2182b", "#67001f"]); };
      const hp = hatch(svg, uid("crbh"));
      rows.forEach((r, i) => {
        const y = 30 + i * rh;
        txt(svg, lw - 6, y + rh * .7, r.label.length > 24 ? r.label.slice(0, 23) + "…" : r.label, { "text-anchor": "end", "font-size": 10.5, fill: col("--ink") });
        r.v.forEach((v, j) => {
          const x = lw + j * cw;
          const rc = el("rect", { x, y, width: Math.max(1, cw - 1), height: rh - 1, fill: scale(v), rx: 1 }, svg);
          if (cols[j].incomplet) el("rect", { x, y, width: Math.max(1, cw - 1), height: rh - 1, fill: hp }, svg);
          rc.addEventListener("mousemove", ev => tip(`<b>${esc(r.label)}</b> · ${esc(cols[j].label)}<div class="row"><span>${esc(o.unit || T("cas"))}</span><b>${v === null || v === undefined ? T("non disponible") : nf(v, o.digits ?? 0)}</b></div>${cols[j].incomplet ? `<div class="row"><span>${esc(T("période incomplète"))}</span></div>` : ""}`, ev));
          rc.addEventListener("mouseleave", untip);
          if (o.onClick) { rc.style.cursor = "pointer"; rc.addEventListener("click", () => o.onClick(r, cols[j])); }
        });
      });
      const step = Math.max(1, Math.ceil(cols.length / Math.max(3, Math.floor((W - lw) / 56))));
      cols.forEach((cl, j) => { if (j % step === 0 || j === cols.length - 1) txt(svg, lw + j * cw + cw / 2, 30 + rows.length * rh + 14, cl.label, { "text-anchor": "middle", "font-size": 10 }); });
      // légende
      const ly = H - 14, lx = lw, lwid = Math.min(220, W - lw - 20);
      for (let k = 0; k < 40; k++) el("rect", { x: lx + k * lwid / 40, y: ly - 8, width: lwid / 40 + .5, height: 8, fill: ramp(k / 39, o.ramp || ["#fde9e7", "#f4a582", "#d6604d", "#b2182b", "#67001f"]) }, svg);
      txt(svg, lx, ly + 10, "0", { "font-size": 9 }); txt(svg, lx + lwid, ly + 10, nf(vmax, o.digits ?? 0) + (o.unit ? " " + o.unit : ""), { "font-size": 9, "text-anchor": "end" });
      txt(svg, lx + lwid + 10, ly, o.legend || "", { "font-size": 9.5, fill: col("--muted") });
      c.__tbl = { cols: [o.rowTitle || T("Territoire")].concat(cols.map(x => x.label)), rows: rows.map(r => [r.label].concat(r.v)) };
    };
    register(c, draw);
  }
  function ramp(t, stops) {
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const n = stops.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, a = hex(stops[i]), b = hex(stops[i + 1]);
    return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(",")})`;
  }

  /* ---------- barres horizontales à seuils (E10 récence ; aussi tout classement) ---------- */
  function hbarsSeuils(c, o) {
    const data = o.data || [];
    if (!data.length) return empty(c, o.empty);
    const draw = () => {
      const W = width(c), rh = o.rowHeight || 20, lw = Math.min(190, Math.max(100, W * .26));
      const H = 18 + data.length * rh + 30;
      const { svg } = frame(c, H);
      const vmax = niceMax(Math.max(1, o.max || Math.max(...data.map(r => Number(r[o.v]) || 0))) * 1.05);
      const pw = W - lw - 60, X = v => lw + (Math.min(v, vmax) / vmax) * pw;
      ticks(vmax, 4).forEach(t => { el("line", { x1: X(t), x2: X(t), y1: 12, y2: H - 26, stroke: col("--line"), "stroke-dasharray": "2 3" }, svg); txt(svg, X(t), H - 12, nf(t), { "text-anchor": "middle", "font-size": 10 }); });
      (o.seuils || []).forEach(s => { el("line", { x1: X(s.v), x2: X(s.v), y1: 8, y2: H - 26, stroke: s.color || col("--ink-2"), "stroke-width": 1.4, "stroke-dasharray": "5 3" }, svg); txt(svg, X(s.v) + 3, 10, s.label, { "font-size": 9.5, fill: s.color || col("--ink-2"), "font-weight": 600 }); });
      data.forEach((r, i) => {
        const y = 16 + i * rh, v = Number(r[o.v]) || 0;
        txt(svg, lw - 6, y + rh * .68, String(r[o.label]).length > 28 ? String(r[o.label]).slice(0, 27) + "…" : r[o.label], { "text-anchor": "end", "font-size": 10.5, fill: col("--ink") });
        const rc = el("rect", { x: lw, y: y + 2, width: Math.max(1.5, X(v) - lw), height: rh - 5, fill: o.color ? o.color(r) : col("--s1"), rx: 2 }, svg);
        txt(svg, Math.min(X(v) + 4, W - 40), y + rh * .68, (o.fmt ? o.fmt(r) : nf(v)) + (v > vmax ? " ›" : ""), { "font-size": 10, fill: col("--ink-2") });
        rc.addEventListener("mousemove", ev => tip(`<b>${esc(r[o.label])}</b>${o.tip ? o.tip(r) : ""}`, ev)); rc.addEventListener("mouseleave", untip);
        if (o.onClick) { rc.style.cursor = "pointer"; rc.addEventListener("click", () => o.onClick(r)); }
      });
      if (o.xTitle) txt(svg, lw + pw / 2, H - 1, o.xTitle, { "text-anchor": "middle", "font-size": 10, fill: col("--muted") });
      c.__tbl = { cols: [o.labelTitle || T("Territoire"), o.vTitle || o.v].concat((o.extraCols || []).map(x => x[0])), rows: data.map(r => [r[o.label], r[o.v]].concat((o.extraCols || []).map(x => r[x[1]]))) };
    };
    register(c, draw);
  }

  /* ---------- forêt : estimation ponctuelle + intervalle par territoire (E29) ---------- */
  function forest(c, o) {
    const data = o.data || [];
    if (!data.length) return empty(c, o.empty);
    const draw = () => {
      const W = width(c), rh = 22, lw = Math.min(190, Math.max(100, W * .26)), vw = 118;
      const H = 30 + data.length * rh + 34;
      const { svg } = frame(c, H);
      const lo = Math.min(o.min ?? Infinity, ...data.map(r => r.lo ?? r.v)), hi = Math.max(o.max ?? -Infinity, ...data.map(r => r.hi ?? r.v));
      const xmin = o.xmin ?? Math.min(0, lo), xmax = o.xmax ?? niceMax(hi * 1.05);
      const pw = W - lw - vw - 30, X = v => lw + ((Math.max(xmin, Math.min(xmax, v)) - xmin) / (xmax - xmin)) * pw;
      ticks(xmax - xmin, 4).forEach(t => { const v = xmin + t; el("line", { x1: X(v), x2: X(v), y1: 20, y2: H - 30, stroke: col("--line"), "stroke-dasharray": "2 3" }, svg); txt(svg, X(v), H - 16, nf(v, o.digits ?? 1) + (o.unit || ""), { "text-anchor": "middle", "font-size": 10 }); });
      if (o.ref !== undefined && o.ref !== null) { el("line", { x1: X(o.ref), x2: X(o.ref), y1: 14, y2: H - 30, stroke: col("--ink-2"), "stroke-width": 1.4, "stroke-dasharray": "5 3" }, svg); txt(svg, X(o.ref) + 3, 12, o.refLabel || String(o.ref), { "font-size": 9.5, "font-weight": 600 }); }
      txt(svg, W - vw + 4, 12, o.vHeader || T("Estimation (IC 95 %)"), { "font-size": 9.5, fill: col("--muted") });
      data.forEach((r, i) => {
        const y = 24 + i * rh + rh / 2;
        txt(svg, lw - 6, y + 4, String(r.label).length > 28 ? String(r.label).slice(0, 27) + "…" : r.label, { "text-anchor": "end", "font-size": 10.5, fill: col("--ink"), "font-weight": r.bold ? 700 : 400 });
        if (r.v === null || r.v === undefined) { txt(svg, lw + 4, y + 4, T("non estimable"), { "font-size": 9.5, fill: col("--muted") }); txt(svg, W - vw + 4, y + 4, "—", { "font-size": 10 }); return; }
        const cc = r.color || (o.color ? o.color(r) : col("--s1"));
        if (r.lo !== undefined && r.hi !== undefined) el("line", { x1: X(r.lo), x2: X(r.hi), y1: y, y2: y, stroke: cc, "stroke-width": 2 }, svg);
        if (r.lo !== undefined && r.lo < xmin) txt(svg, lw - 2, y + 4, "‹", { "font-size": 11, fill: cc });
        if (r.hi !== undefined && r.hi > xmax) txt(svg, lw + pw + 1, y + 4, "›", { "font-size": 11, fill: cc });
        const sz = Math.max(4, Math.min(9, 3 + Math.sqrt(r.n || 1) / 3));
        const g = el("rect", { x: X(r.v) - sz / 2, y: y - sz / 2, width: sz, height: sz, fill: cc, stroke: col("--surface"), "stroke-width": 1 }, svg);
        txt(svg, W - vw + 4, y + 4, `${nf(r.v, o.digits ?? 2)}${r.lo !== undefined ? ` (${nf(r.lo, o.digits ?? 2)}–${nf(r.hi, o.digits ?? 2)})` : ""}${o.unit || ""}`, { "font-size": 10, fill: col("--ink") });
        g.addEventListener("mousemove", ev => tip(`<b>${esc(r.label)}</b><div class="row"><span>${esc(o.vLabel || "")}</span><b>${nf(r.v, o.digits ?? 2)}</b></div>${r.lo !== undefined ? `<div class="row"><span>IC 95 %</span><b>${nf(r.lo, o.digits ?? 2)} – ${nf(r.hi, o.digits ?? 2)}</b></div>` : ""}${r.n !== undefined ? `<div class="row"><span>n</span><b>${nf(r.n)}</b></div>` : ""}${r.note ? `<div>${esc(r.note)}</div>` : ""}`, ev)); g.addEventListener("mouseleave", untip);
      });
      if (o.xTitle) txt(svg, lw + pw / 2, H - 2, o.xTitle, { "text-anchor": "middle", "font-size": 10, fill: col("--muted") });
      c.__tbl = { cols: [T("Territoire"), o.vLabel || "v", "IC 95 % bas", "IC 95 % haut", "n"], rows: data.map(r => [r.label, r.v, r.lo, r.hi, r.n]) };
    };
    register(c, draw);
  }

  /* ---------- portrait de phase : incidence (x) × croissance (y), trajectoire fléchée (E18) ---------- */
  function phase(c, o) {
    const pts = (o.points || []).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length < 2) return empty(c, o.empty || T("Trop peu de périodes complètes pour tracer la trajectoire"));
    const draw = () => {
      const { svg, W, H } = frame(c, o.height || 340);
      const m = { t: 18, r: 18, b: 40, l: 56 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
      const xmax = niceMax(Math.max(1, ...pts.map(p => p.x)) * 1.08), ymax = niceMax(Math.max(10, ...pts.map(p => Math.abs(p.y))) * 1.1);
      const X = v => m.l + (v / xmax) * pw, Y = v => m.t + ph / 2 - (v / ymax) * (ph / 2);
      const xs = o.xSeuil ?? xmax / 2;
      // quadrants
      const q = [[0, X(xs) - m.l, m.t, ph / 2, "#16866C", T("Faible incidence, en hausse : émergence")], [X(xs), W - m.r - X(xs), m.t, ph / 2, "#C0392B", T("Forte incidence, en hausse : critique")],
                 [0, X(xs) - m.l, m.t + ph / 2, ph / 2, "#356B9E", T("Faible incidence, en baisse : contrôle")], [X(xs), W - m.r - X(xs), m.t + ph / 2, ph / 2, "#D97706", T("Forte incidence, en baisse : recul")]];
      q.forEach(([x, w, y, h, cc, lab], i) => { el("rect", { x: i % 2 ? x : m.l, y, width: w, height: h, fill: cc, "fill-opacity": .07 }, svg); txt(svg, i % 2 ? W - m.r - 6 : m.l + 6, y + (i < 2 ? 12 : h - 6), lab, { "font-size": 9.5, fill: cc, "font-weight": 600, "text-anchor": i % 2 ? "end" : "start" }); });
      ticks(xmax, 5).forEach(t => { el("line", { x1: X(t), x2: X(t), y1: m.t, y2: m.t + ph, stroke: col("--line"), "stroke-dasharray": "2 3" }, svg); txt(svg, X(t), H - m.b + 14, nf(t), { "text-anchor": "middle", "font-size": 10 }); });
      ticks(ymax, 3).forEach(t => [t, -t].forEach(v => { if (v === 0 && t !== 0) return; el("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: col("--line"), "stroke-dasharray": "2 3" }, svg); txt(svg, m.l - 6, Y(v) + 4, (v > 0 ? "+" : "") + nf(v) + " %", { "text-anchor": "end", "font-size": 10 }); }));
      el("line", { x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0), stroke: col("--ink-2"), "stroke-width": 1.2 }, svg);
      el("line", { x1: X(xs), x2: X(xs), y1: m.t, y2: m.t + ph, stroke: col("--ink-2"), "stroke-width": 1, "stroke-dasharray": "5 3" }, svg);
      txt(svg, m.l + pw / 2, H - 6, o.xTitle || T("Incidence (cas par période)"), { "text-anchor": "middle", "font-size": 10, fill: col("--muted") });
      txt(svg, 12, m.t + ph / 2, o.yTitle || T("Croissance (%)"), { "text-anchor": "middle", "font-size": 10, fill: col("--muted"), transform: `rotate(-90 12 ${m.t + ph / 2})` });
      const defs = el("defs", {}, svg), mid = uid("crbarr"), mk = el("marker", { id: mid, viewBox: "0 -4 8 8", refX: 7, refY: 0, markerWidth: 6, markerHeight: 6, orient: "auto" }, defs);
      el("path", { d: "M0,-4L8,0L0,4", fill: "#193453" }, mk);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], t = i / (pts.length - 1);
        el("line", { x1: X(a.x), y1: Y(a.y), x2: X(b.x), y2: Y(b.y), stroke: "#193453", "stroke-opacity": .25 + .7 * t, "stroke-width": 1.2 + 1.3 * t, "marker-end": `url(#${mid})` }, svg);
      }
      pts.forEach((p, i) => {
        const last = i === pts.length - 1, cc = last ? "#C0392B" : "#356B9E";
        const dot = el("circle", { cx: X(p.x), cy: Y(p.y), r: last ? 6 : 3.5, fill: cc, stroke: col("--surface"), "stroke-width": 1.2, "fill-opacity": .35 + .65 * (i / (pts.length - 1)) }, svg);
        if (last || i === 0) txt(svg, X(p.x) + 8, Y(p.y) - 6, p.label, { "font-size": 10, "font-weight": 600, fill: cc });
        dot.addEventListener("mousemove", ev => tip(`<b>${esc(p.label)}</b><div class="row"><span>${esc(o.xTitle || T("Incidence"))}</span><b>${nf(p.x, 1)}</b></div><div class="row"><span>${esc(o.yTitle || T("Croissance"))}</span><b>${(p.y > 0 ? "+" : "") + nf(p.y, 1)} %</b></div>`, ev)); dot.addEventListener("mouseleave", untip);
      });
      c.__tbl = { cols: [T("Période"), o.xTitle || T("Incidence"), o.yTitle || T("Croissance (%)")], rows: pts.map(p => [p.label, p.x, p.y]) };
    };
    register(c, draw);
  }

  /* ---------- courbes en escalier avec bande (survie Kaplan–Meier / incidence cumulée Aalen–Johansen, E12) ---------- */
  function stepCurves(c, o) {
    const curves = (o.curves || []).filter(cv => cv.pts && cv.pts.length);
    if (!curves.length) return empty(c, o.empty);
    const draw = () => {
      const { svg, W, H } = frame(c, o.height || 300);
      const m = { t: 14, r: 14, b: 34, l: 46 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
      const tmax = o.tmax || Math.max(...curves.flatMap(cv => cv.pts.map(p => p.t)));
      const X = t => m.l + (Math.min(t, tmax) / tmax) * pw, Y = v => m.t + ph - v * ph;
      [0, .25, .5, .75, 1].forEach(v => { el("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: col("--line"), "stroke-dasharray": v ? "2 3" : null }, svg); txt(svg, m.l - 6, Y(v) + 4, nf(v * 100) + " %", { "text-anchor": "end", "font-size": 10 }); });
      ticks(tmax, 6).forEach(t => { el("line", { x1: X(t), x2: X(t), y1: m.t, y2: m.t + ph, stroke: col("--line"), "stroke-dasharray": "2 3" }, svg); txt(svg, X(t), H - m.b + 14, nf(t), { "text-anchor": "middle", "font-size": 10 }); });
      txt(svg, m.l + pw / 2, H - 4, o.xTitle || T("Jours depuis le début des symptômes"), { "text-anchor": "middle", "font-size": 10, fill: col("--muted") });
      curves.forEach(cv => {
        const path = pts => { let d = ""; pts.forEach((p, i) => { const x = X(p.t), y = Y(p.v); d += i === 0 ? `M${x},${y}` : `H${x}V${y}`; }); return d; };
        if (cv.pts[0].lo !== undefined) {
          const up = cv.pts.map(p => ({ t: p.t, v: Math.min(1, p.hi) })), lo = cv.pts.map(p => ({ t: p.t, v: Math.max(0, p.lo) }));
          let d = path(up); const rl = lo.slice().reverse(); rl.forEach((p, i) => { d += (i === 0 ? `V${Y(p.v)}` : `H${X(p.t)}V${Y(p.v)}`); }); d += "Z";
          el("path", { d, fill: col(cv.color), "fill-opacity": .14 }, svg);
        }
        el("path", { d: path(cv.pts), fill: "none", stroke: col(cv.color), "stroke-width": 2, "stroke-linejoin": "round" }, svg);
        (cv.censor || []).forEach(t => { const p = cv.pts.filter(x => x.t <= t).pop(); if (p) el("line", { x1: X(t), x2: X(t), y1: Y(p.v) - 4, y2: Y(p.v) + 4, stroke: col(cv.color), "stroke-width": 1.2 }, svg); });
      });
      if (o.hline !== undefined) { el("line", { x1: m.l, x2: W - m.r, y1: Y(o.hline), y2: Y(o.hline), stroke: col("--ink-2"), "stroke-dasharray": "5 4" }, svg); }
      const ov = el("rect", { x: m.l, y: m.t, width: pw, height: ph, fill: "transparent" }, svg);
      ov.addEventListener("mousemove", ev => { const b = svg.getBoundingClientRect(); const t = ((ev.clientX - b.left) * W / b.width - m.l) / pw * tmax; const rows = curves.map(cv => { const p = cv.pts.filter(x => x.t <= t).pop() || cv.pts[0]; return `<div class="row"><span><i style="background:${col(cv.color)}"></i>${esc(cv.label)}</span><b>${nf(p.v * 100, 1)} %${p.lo !== undefined ? ` (${nf(p.lo * 100, 1)}–${nf(p.hi * 100, 1)})` : ""}</b></div>`; }).join(""); tip(`<b>${T("Jour")} ${nf(t)}</b>${rows}`, ev); });
      ov.addEventListener("mouseleave", untip);
      c.appendChild(Object.assign(document.createElement("div"), { className: "legend", innerHTML: curves.map(cv => `<span><i class="line" style="background:${col(cv.color)}"></i>${esc(cv.label)}${cv.n !== undefined ? ` <b>${nf(cv.n)}</b>` : ""}</span>`).join("") }));
      if (o.riskTable) {
        const times = o.riskTable.times, tb = document.createElement("table"); tb.className = "crb-risk";
        tb.innerHTML = `<thead><tr><th>${esc(T("À risque, jour"))}</th>${times.map(t => `<th>${nf(t)}</th>`).join("")}</tr></thead><tbody>${curves.map(cv => `<tr><td><i style="background:${col(cv.color)}"></i>${esc(cv.label)}</td>${times.map(t => `<td>${nf((cv.atRisk || {})[t])}</td>`).join("")}</tr>`).join("")}</tbody>`;
        c.appendChild(tb);
      }
      c.__tbl = { cols: [T("Courbe"), T("Jour"), o.vTitle || T("Valeur"), "IC 95 % bas", "IC 95 % haut"], rows: curves.flatMap(cv => cv.pts.map(p => [cv.label, p.t, +(p.v * 100).toFixed(2), p.lo === undefined ? "" : +(p.lo * 100).toFixed(2), p.hi === undefined ? "" : +(p.hi * 100).toFixed(2)])) };
    };
    register(c, draw);
  }

  /* ---------- pyramide des âges, cas et décès (E23) ---------- */
  function pyramid(c, o) {
    const rows = o.rows || [];
    if (!rows.length || !rows.some(r => r.fCas || r.mCas)) return empty(c, o.empty);
    const draw = () => {
      const W = width(c), rh = 24, H = 30 + rows.length * rh + 40, { svg } = frame(c, H);
      const cw = 64, half = (W - cw - 40) / 2, vmax = niceMax(Math.max(1, ...rows.flatMap(r => [r.fCas, r.mCas])) * 1.05);
      const L = v => W / 2 - cw / 2 - (v / vmax) * half, R = v => W / 2 + cw / 2 + (v / vmax) * half;
      ticks(vmax, 3).forEach(t => { [L(t), R(t)].forEach(x => { el("line", { x1: x, x2: x, y1: 24, y2: H - 36, stroke: col("--line"), "stroke-dasharray": "2 3" }, svg); txt(svg, x, H - 22, nf(t), { "text-anchor": "middle", "font-size": 10 }); }); });
      txt(svg, W / 2 - cw / 2 - half / 2, 14, o.leftLabel || T("Femmes"), { "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "#C2185B" });
      txt(svg, W / 2 + cw / 2 + half / 2, 14, o.rightLabel || T("Hommes"), { "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "#356B9E" });
      rows.forEach((r, i) => {
        const y = 28 + i * rh;
        txt(svg, W / 2, y + rh * .66, r.label, { "text-anchor": "middle", "font-size": 10.5, fill: col("--ink") });
        const bars = [["F", r.fCas, r.fDec, "#F48FB1", "#C2185B", L], ["M", r.mCas, r.mDec, "#90CAF9", "#356B9E", R]];
        bars.forEach(([s, cas, dec, c1, c2, F]) => {
          const x0 = F(0), x1 = F(cas || 0), x2 = F(dec || 0);
          const rc = el("rect", { x: Math.min(x0, x1), y: y + 3, width: Math.abs(x1 - x0), height: rh - 7, fill: c1, rx: 2 }, svg);
          el("rect", { x: Math.min(x0, x2), y: y + 3, width: Math.abs(x2 - x0), height: rh - 7, fill: c2, rx: 2 }, svg);
          rc.addEventListener("mousemove", ev => tip(`<b>${esc(r.label)} · ${s === "F" ? T("Femmes") : T("Hommes")}</b><div class="row"><span>${T("Cas")}</span><b>${nf(cas)}</b></div><div class="row"><span>${T("Décès")}</span><b>${nf(dec)}</b></div><div class="row"><span>${T("Létalité")}</span><b>${cas ? nf(100 * (dec || 0) / cas, 1) + " %" : "—"}</b></div>`, ev)); rc.addEventListener("mouseleave", untip);
        });
      });
      txt(svg, W / 2, H - 6, o.xTitle || T("Nombre de cas (clair) et de décès (foncé)"), { "text-anchor": "middle", "font-size": 10, fill: col("--muted") });
      c.__tbl = { cols: [T("Classe d’âge"), T("Femmes, cas"), T("Femmes, décès"), T("Hommes, cas"), T("Hommes, décès")], rows: rows.map(r => [r.label, r.fCas, r.fDec, r.mCas, r.mDec]) };
    };
    register(c, draw);
  }

  /* ---------- diagramme de Sankey : parcours du patient (E22) ---------- */
  function sankey(c, o) {
    const stages = o.stages || [], flows = (o.flows || []).filter(f => f.v > 0);
    if (!stages.length || !flows.length) return empty(c, o.empty);
    const draw = () => {
      const { svg, W, H } = frame(c, o.height || 380);
      const m = { t: 26, r: 10, b: 10, l: 10 }, nw = 14, gap = 8;
      const nodes = new Map();
      stages.forEach((st, si) => st.nodes.forEach(n => nodes.set(n.id, Object.assign({ stage: si, in: 0, out: 0 }, n))));
      flows.forEach(f => { const a = nodes.get(f.from), b = nodes.get(f.to); if (!a || !b) return; a.out += f.v; b.in += f.v; });
      const tot = Math.max(...stages.map(st => st.nodes.reduce((s, n) => s + Math.max(nodes.get(n.id).in, nodes.get(n.id).out), 0)));
      const ph = H - m.t - m.b, maxNodes = Math.max(...stages.map(st => st.nodes.length));
      const scale = (ph - gap * (maxNodes - 1)) / tot, sw = (W - m.l - m.r - nw) / (stages.length - 1);
      stages.forEach((st, si) => {
        const ns = st.nodes.map(n => nodes.get(n.id)).filter(n => Math.max(n.in, n.out) > 0);
        const hsum = ns.reduce((s, n) => s + Math.max(n.in, n.out) * scale, 0) + gap * (ns.length - 1);
        let y = m.t + (ph - hsum) / 2;
        ns.forEach(n => { n.x = m.l + si * sw; n.h = Math.max(n.in, n.out) * scale; n.y = y; y += n.h + gap; n.yi = n.y; n.yo = n.y; });
        txt(svg, m.l + si * sw + nw / 2, 14, st.label, { "text-anchor": si === 0 ? "start" : si === stages.length - 1 ? "end" : "middle", "font-size": 10.5, "font-weight": 700, fill: col("--ink") });
      });
      flows.slice().sort((a, b) => nodes.get(a.from).y - nodes.get(b.from).y || nodes.get(a.to).y - nodes.get(b.to).y).forEach(f => {
        const a = nodes.get(f.from), b = nodes.get(f.to); if (!a || !b || a.x === undefined || b.x === undefined) return;
        const h = f.v * scale, x0 = a.x + nw, x1 = b.x, y0 = a.yo + h / 2, y1 = b.yi + h / 2, cx = (x0 + x1) / 2;
        a.yo += h; b.yi += h;
        const p = el("path", { d: `M${x0},${y0}C${cx},${y0} ${cx},${y1} ${x1},${y1}`, fill: "none", stroke: f.color || b.color || "#9aa4b1", "stroke-width": Math.max(1, h), "stroke-opacity": .42 }, svg);
        p.addEventListener("mousemove", ev => { p.setAttribute("stroke-opacity", .75); tip(`<b>${esc(a.label)} → ${esc(b.label)}</b><div class="row"><span>${T("Patients")}</span><b>${nf(f.v)}</b></div><div class="row"><span>${T("part du nœud de départ")}</span><b>${nf(100 * f.v / Math.max(a.out, 1), 1)} %</b></div>`, ev); });
        p.addEventListener("mouseleave", () => { p.setAttribute("stroke-opacity", .42); untip(); });
      });
      nodes.forEach(n => {
        if (n.x === undefined || !(n.h > 0)) return;
        const rc = el("rect", { x: n.x, y: n.y, width: nw, height: n.h, fill: n.color || "#356B9E", rx: 2 }, svg);
        const right = n.stage < stages.length - 1, lx = right ? n.x + nw + 5 : n.x - 5;
        if (n.h >= 9 || n.always) txt(svg, lx, n.y + Math.max(10, n.h / 2 + 4), `${n.label} · ${nf(Math.max(n.in, n.out))}`, { "text-anchor": right ? "start" : "end", "font-size": 10, fill: col("--ink") });
        rc.addEventListener("mousemove", ev => tip(`<b>${esc(n.label)}</b><div class="row"><span>${T("Patients")}</span><b>${nf(Math.max(n.in, n.out))}</b></div>${n.note ? `<div>${esc(n.note)}</div>` : ""}`, ev)); rc.addEventListener("mouseleave", untip);
      });
      c.__tbl = { cols: [T("De"), T("Vers"), T("Patients")], rows: flows.map(f => [nodes.get(f.from)?.label || f.from, nodes.get(f.to)?.label || f.to, f.v]) };
    };
    register(c, draw);
  }

  /* ---------- cube espace-temps isométrique (E21) : territoires (profondeur) × périodes (largeur) × cas (hauteur) ---------- */
  function cube(c, o) {
    const rows = o.rows || [], cols = o.cols || [];
    if (!rows.length || !cols.length) return empty(c, o.empty);
    const draw = () => {
      const W = width(c), H = o.height || Math.min(520, 260 + rows.length * 14), { svg } = frame(c, H);
      const vmax = Math.max(1, ...rows.flatMap(r => r.v.map(v => v || 0)));
      const dx = Math.min(22, (W - 200) / (cols.length + rows.length * .55)), dy = dx * .5, dz = dx * .6;   // pas isométrique
      const zmax = Math.min(150, H * .42), ox = 120 + rows.length * dz * .0, oy = H - 60;
      const P = (i, j, h) => [ox + i * dx + j * dz, oy - i * dy * 0 - j * dz * .55 - h];   // i : période (x), j : territoire (profondeur), h : hauteur
      const hgt = v => (v || 0) / vmax * zmax;
      // sol : grille
      for (let j = 0; j <= rows.length; j++) { const a = P(0, j, 0), b = P(cols.length, j, 0); el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: col("--line") }, svg); }
      for (let i = 0; i <= cols.length; i++) { const a = P(i, 0, 0), b = P(i, rows.length, 0); el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: col("--line"), "stroke-opacity": .6 }, svg); }
      const hp = hatch(svg, uid("crbh"));
      // dessin de l'arrière vers l'avant (territoires lointains d'abord), puis par période
      for (let j = rows.length - 1; j >= 0; j--) {
        const r = rows[j];
        const lab = P(cols.length, j, 0); txt(svg, lab[0] + dx * .4, lab[1] + 4, r.label.length > 22 ? r.label.slice(0, 21) + "…" : r.label, { "font-size": 9.5, fill: col("--ink") });
        for (let i = 0; i < cols.length; i++) {
          const v = r.v[i]; if (!(v > 0)) continue;
          const h = hgt(v), w = dx * .78, d = dz * .7;
          const [x0, y0] = P(i, j, 0), fx = x0 + (dx - w) / 2, cc = ramp(Math.min(1, v / vmax), ["#f4a582", "#d6604d", "#b2182b", "#67001f"]);
          const top = `M${fx},${y0 - h}l${w},0l${d},${-d * .55}l${-w},0Z`, front = `M${fx},${y0}v${-h}h${w}v${h}Z`, side = `M${fx + w},${y0}v${-h}l${d},${-d * .55}v${h}Z`;
          el("path", { d: front, fill: cc, stroke: "#4a1010", "stroke-width": .4 }, svg);
          el("path", { d: side, fill: cc, "fill-opacity": .72, stroke: "#4a1010", "stroke-width": .4 }, svg);
          const tp = el("path", { d: top, fill: cc, "fill-opacity": .9, stroke: "#4a1010", "stroke-width": .4 }, svg);
          if (cols[i].incomplet) el("path", { d: front, fill: hp }, svg);
          tp.addEventListener("mousemove", ev => tip(`<b>${esc(r.label)}</b> · ${esc(cols[i].label)}<div class="row"><span>${esc(o.unit || T("cas"))}</span><b>${nf(v)}</b></div>`, ev)); tp.addEventListener("mouseleave", untip);
        }
      }
      const step = Math.max(1, Math.ceil(cols.length / Math.max(3, Math.floor((cols.length * dx) / 58))));
      cols.forEach((cl, i) => { if (i % step === 0 || i === cols.length - 1) { const p = P(i, 0, 0); txt(svg, p[0] + dx / 2, p[1] + 16, cl.label, { "text-anchor": "middle", "font-size": 9.5 }); } });
      txt(svg, ox, 16, o.title || T("Hauteur : cas par période · profondeur : territoires (du plus touché au moins touché)"), { "font-size": 10, fill: col("--muted") });
      txt(svg, ox, 30, `${T("Maximum")} : ${nf(vmax)} ${esc(o.unit || T("cas"))}`, { "font-size": 10, fill: col("--muted") });
      c.__tbl = { cols: [T("Territoire")].concat(cols.map(x => x.label)), rows: rows.map(r => [r.label].concat(r.v)) };
    };
    register(c, draw);
  }

  /* ---------- redessin au redimensionnement (tous les tracés de ce fichier) ---------- */
  let rt = null;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => document.querySelectorAll(".crb-svg").forEach(c => { if (c.__crbDraw && document.body.contains(c)) c.__crbDraw(); }), 150); });

  window.HubCourbesSVG = { diverging, heatmap, hbarsSeuils, forest, phase, stepCurves, pyramid, sankey, cube, ramp, niceMax };
})();
