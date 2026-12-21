/* Ebola Outbreak Analytics Hub — menu « Courbes épidémiologiques » : cœur (2026-12-21).
   Filtres communs (territoire pays → province → zone → aire, période, pas, date de référence, classification, âge, sexe),
   contrat de données (entités canoniques tirées du jeu de données du tableau de bord), séries par période et statistiques
   déterministes : Rt par équation de renouvellement (Cori 2013), IC de Wilson, Kaplan–Meier / Aalen–Johansen, régression
   segmentée (séries temporelles interrompues), temps de doublement, nowcasting par complétude empirique.
   Aucun résultat simulé : quand une donnée manque, l'état « insuffisant » est renvoyé avec la raison. */
(function () {
  const C = {};
  let H = null;          // aides du tableau de bord (passées par app.js : D, S, T, nf, dfmt, panel, table…)
  const KEY = "hub-courbes";
  const DEF = { prov: "", zs: "", as: "", d0: "", d1: "", g: "w", b: "on", cl: "c", age: "", sx: "" };
  const F = Object.assign({}, DEF);
  C.F = F; C.DEF = DEF;
  const memo = new Map();
  C.sig = () => JSON.stringify(F) + "|" + (H && H.lang ? H.lang() : "");
  C.memo = (k, fn) => { const key = k + "|" + C.sig(); if (memo.has(key)) return memo.get(key); const v = fn(); memo.set(key, v); if (memo.size > 400) memo.delete(memo.keys().next().value); return v; };
  C.clearMemo = () => memo.clear();

  /* ---------------- initialisation, persistance et URL ---------------- */
  C.init = h => {
    H = h;
    try { Object.assign(F, DEF, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* stockage indisponible */ }
    Object.keys(F).forEach(k => { if (!(k in DEF)) delete F[k]; });
    // synchronisation avec le sélecteur « Province » de l'en-tête : il fait foi s'il est renseigné, sinon la page le met à jour
    const g = C.globalProv();
    if (g) { F.prov = g; F.zs = ""; F.as = ""; } else if (F.prov) C.pushToGlobal();
    C._lastGlobal = C.globalProv();
    C.normalise();
  };
  const pkey = s => H.norm(String(s || "").replace(/[-_]/g, " "));
  /* province du sélecteur de l'en-tête, ramenée au libellé des cas ("" si « Toutes ») */
  C.globalProv = () => { const g = H && H.S && H.S.province && H.S.province !== "Toutes" ? H.S.province : ""; if (!g) return ""; return C.provinces().find(p => pkey(p) === pkey(g)) || g; };
  /* l'en-tête a changé depuis le dernier rendu → le filtre de la page suit (zone et aire remises à zéro) */
  C.syncFromGlobal = () => { const g = C.globalProv(); if (g === C._lastGlobal) return false; C._lastGlobal = g; if (g !== F.prov) { F.prov = g; F.zs = ""; F.as = ""; C.normalise(); C.save(); memo.clear(); } return true; };
  /* le filtre de la page a changé → l'en-tête suit */
  C.pushToGlobal = () => { if (!H || !H.S) return; const want = F.prov || "Toutes"; const list = ["Toutes", ...((H.D && H.D.provinces) || []).map(x => x.province).filter(Boolean)]; const match = list.find(p => pkey(p) === pkey(want)) || "Toutes"; H.S.province = match; const ps = document.getElementById("province-filter"); if (ps && ps.value !== match) ps.value = match; C._lastGlobal = C.globalProv(); };
  C.save = () => { try { localStorage.setItem(KEY, JSON.stringify(F)); } catch (e) { /* ignore */ } };
  C.query = () => { const q = Object.entries(F).filter(([k, v]) => v && v !== DEF[k]).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&"); return q ? "?" + q : ""; };
  C.fromQuery = qs => {
    if (!qs) return;
    const p = new URLSearchParams(qs); let any = false;
    Object.keys(DEF).forEach(k => { if (p.has(k)) { F[k] = p.get(k); any = true; } });
    if (any) { C.normalise(); C.save(); if ("prov" in Object.fromEntries(p)) C.pushToGlobal(); }
  };
  C.set = patch => {
    Object.assign(F, patch);
    if ("prov" in patch) { F.zs = ""; F.as = ""; }
    if ("zs" in patch) F.as = "";
    C.normalise(); C.save(); memo.clear();
    if ("prov" in patch) C.pushToGlobal();
    if (H && H.S && H.S.tab && H.S.tab.startsWith("crb-")) history.replaceState(null, "", "#/" + H.S.tab + C.query());
  };
  C.reset = () => { Object.keys(DEF).forEach(k => F[k] = DEF[k]); C.save(); memo.clear(); C.pushToGlobal(); if (H && H.S && H.S.tab) history.replaceState(null, "", "#/" + H.S.tab); };
  C.normalise = () => {
    const D = H.D;
    if (!["d", "w", "m"].includes(F.g)) F.g = "w";
    if (!["on", "lab", "notif"].includes(F.b)) F.b = "on";
    if (!["c", "cp"].includes(F.cl)) F.cl = "c";
    const [dmin, dmax] = C.dataRange();
    if (F.d0 && !/^\d{4}-\d{2}-\d{2}$/.test(F.d0)) F.d0 = "";
    if (F.d1 && !/^\d{4}-\d{2}-\d{2}$/.test(F.d1)) F.d1 = "";
    if (F.d0 && F.d1 && F.d0 > F.d1) { const t = F.d0; F.d0 = F.d1; F.d1 = t; }
    if (F.d0 && F.d0 < dmin) F.d0 = "";
    if (F.d1 && F.d1 >= dmax) F.d1 = "";
    if (F.prov && !C.provinces().includes(F.prov)) F.prov = "";
    if (F.zs && !C.zones().includes(F.zs)) F.zs = "";
    if (F.as && !C.aires().includes(F.as)) F.as = "";
    if (F.age && !C.AGES.includes(F.age)) F.age = "";
    if (F.sx && !["F", "M"].includes(F.sx)) F.sx = "";
    void D;
  };

  /* ---------------- référentiel ---------------- */
  C.AGES = ["0-4", "5-14", "15-24", "25-44", "45-64", "65+"];
  C.ageG = a => { if (a === null || a === undefined || a === "" || !Number.isFinite(Number(a))) return "Inconnu"; const v = Number(a); return v < 5 ? "0-4" : v < 15 ? "5-14" : v < 25 ? "15-24" : v < 45 ? "25-44" : v < 65 ? "45-64" : "65+"; };
  C.sexK = s => { const v = String(s || "").toUpperCase(); return v.startsWith("F") ? "F" : v.startsWith("M") ? "M" : ""; };
  C.cutoff = () => H.D.meta.donnees_jusqu_au || H.D.meta.cutoff;
  C.dataRange = () => { const D = H.D; const r = D.meta.plage_donnees || []; const dmin = r[0] || (D.daily && D.daily.length ? D.daily[0].date : "2026-04-01"); return [dmin, C.cutoff()]; };
  C.d0 = () => F.d0 || C.dataRange()[0];
  C.d1 = () => F.d1 || C.dataRange()[1];
  const allCases = () => H.D.cases || [];
  C.hasCases = () => !!(H.D.cases && H.D.cases.length);
  C.provinces = () => C.memo("provinces", () => [...new Set(allCases().filter(c => c.prov).map(c => c.prov))].sort());
  C.zones = () => C.memo("zones", () => [...new Set(allCases().filter(c => c.zs && (!F.prov || c.prov === F.prov)).map(c => c.zs))].sort());
  C.aires = () => C.memo("aires", () => F.zs ? [...new Set(allCases().filter(c => c.as && c.zs === F.zs && (!F.prov || c.prov === F.prov)).map(c => c.as))].sort() : []);
  C.level = () => F.as ? "aire" : F.zs ? "zone" : F.prov ? "province" : "national";
  C.levelLabel = () => ({ national: "national", province: "province", zone: "zone de santé", aire: "aire de santé" })[C.level()];
  C.scopeName = () => F.as || F.zs || F.prov || "RDC";
  C.scopePath = () => ["RDC", F.prov, F.zs, F.as].filter(Boolean).join(" › ");
  C.inScope = c => (!F.prov || c.prov === F.prov) && (!F.zs || c.zs === F.zs) && (!F.as || c.as === F.as);
  /* territoires enfants (comparaisons, cartes de chaleur, forêts) : {key, label, test(c)} */
  C.children = () => C.memo("children", () => {
    const lvl = C.level();
    if (lvl === "aire") return [];
    const field = lvl === "national" ? "prov" : lvl === "province" ? "zs" : "as";
    const names = [...new Set(C.base().map(x => x.c[field]).filter(Boolean))].sort();
    return names.map(n => ({ key: n, label: n, field, test: c => c[field] === n, level: lvl === "national" ? "province" : lvl === "province" ? "zone" : "aire" }));
  });
  /* population (GRID3 par zone ; province et national par somme ; aire : inconnue) */
  const pk = s => H.norm(String(s || "").replace(/[-_]/g, " "));
  C.popZones = () => C.memo("popz", () => { const m = new Map(); (H.D.map_zones || []).forEach(f => { if (f.population) m.set(pk(f.data_zone || f.name), { pop: Number(f.population), prov: f.province }); }); return m; });
  C.population = (level, name, prov) => {
    const Z = C.popZones();
    if (level === "zone") { const z = Z.get(pk(name)); return z ? z.pop : null; }
    if (level === "province") { let s = 0, n = 0; Z.forEach(z => { if (pk(z.prov) === pk(name)) { s += z.pop; n++; } }); return n ? s : null; }
    if (level === "national") { let s = 0; Z.forEach(z => s += z.pop); return s || null; }
    void prov; return null;
  };
  C.scopePop = () => C.population(C.level(), C.scopeName());

  /* ---------------- entités canoniques : cas ---------------- */
  const evDate = (c, t) => { const e = (c.ev || []).find(x => x[0] === t); return e ? e[1] : null; };
  C.evDate = evDate;
  /* enrichissement calculé une fois par jeu de données */
  C.cases = () => C.memo("casesAll", () => allCases().map(c => {
    const lab = evDate(c, "laboratoire"), notif = evDate(c, "notification") || c.date || null, prel = evDate(c, "prelevement"), inv = evDate(c, "investigation");
    const adm = c.ad || evDate(c, "admission"), sor = c.so || evDate(c, "sortie");
    const dead = !!(c.dc || c.iss === "D" || c.dd);
    const dd = c.dd || (dead ? (c.iss === "D" && sor ? sor : null) : null);
    return { c, on: c.on || null, oi: !!c.oi, lab, notif, prel, inv, adm, sor, dead, dd, pl: c.pl || 0, iss: c.iss || "", ageG: C.ageG(c.age), sx: C.sexK(c.sexe), conf: c.cls === "Confirmé", prob: c.cls === "Probable" };
  }));
  C.isCase = x => x.conf || (F.cl === "cp" && x.prob);
  /* date de référence selon la base choisie (null si absente : le cas est exclu des séries, et compté comme tel) */
  C.refDate = (x, b = F.b) => b === "on" ? x.on : b === "lab" ? x.lab : (x.notif || x.on);
  C.baseLabel = (b = F.b) => ({ on: "date de début des symptômes", lab: "date de confirmation (laboratoire)", notif: "date de notification" })[b];
  /* cas (confirmés, ou confirmés + probables) du périmètre, hors filtre de période */
  C.base = () => C.memo("base", () => C.cases().filter(x => C.isCase(x) && C.inScope(x.c) && (!F.age || x.ageG === F.age) && (!F.sx || x.sx === F.sx)));
  /* cas du périmètre ET de la période, par date de référence */
  C.sel = () => C.memo("sel", () => { const d0 = C.d0(), d1 = C.d1(); return C.base().map(x => ({ x, d: C.refDate(x) })).filter(r => r.d && r.d >= d0 && r.d <= d1); });
  C.selCases = () => C.sel().map(r => r.x);
  C.sansDate = () => C.memo("sansDate", () => C.base().filter(x => !C.refDate(x)).length);
  /* contacts du périmètre */
  C.contacts = () => C.memo("contacts", () => (H.D.contacts || []).filter(k => (!F.prov || k.prov === F.prov) && (!F.zs || k.zs === F.zs) && (!F.as || k.as === F.as)));

  /* ---------------- périodes ---------------- */
  C.periodKey = (d, g = F.g) => g === "d" ? d : g === "w" ? H.weekStart(d) : d.slice(0, 7) + "-01";
  C.periodEnd = (k, g = F.g) => g === "d" ? k : g === "w" ? H.addDays(k, 6) : (() => { const y = +k.slice(0, 4), m = +k.slice(5, 7); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); })();
  C.periodLabel = (k, g = F.g, long = false) => {
    if (g === "d") return long ? H.dfmt(k) : H.dshort(k);
    if (g === "w") return long ? `${H.T("Semaine du")} ${H.dfmt(k)} ${H.T("au")} ${H.dfmt(H.addDays(k, 6))}` : H.dshort(k);
    const d = new Date(k + "T00:00:00"); return d.toLocaleDateString(H.lang() === "en" ? "en-GB" : "fr-FR", { month: "short", year: long ? "numeric" : "2-digit" });
  };
  C.periods = (g = F.g) => C.memo("periods" + g, () => {
    const d0 = C.d0(), d1 = C.d1(), lim = C.completeLimit(), out = [];
    let k = C.periodKey(d0, g), guard = 0;
    while (k <= d1 && guard++ < 2000) {
      const end = C.periodEnd(k, g);
      out.push({ k, start: k, end, label: C.periodLabel(k, g), long: C.periodLabel(k, g, true), incomplet: end > lim || end > d1 });
      k = g === "d" ? H.addDays(k, 1) : g === "w" ? H.addDays(k, 7) : (() => { const y = +k.slice(0, 4), m = +k.slice(5, 7); return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`; })();
    }
    return out;
  });
  /* dernier jour considéré comme complet : date des données moins le délai médian symptômes → notification (base symptômes),
     moins 2 jours (base confirmation : délai de saisie du résultat), sans retrait (base notification) */
  C.lag = (b = F.b) => b === "on" ? Math.max(3, Math.round(((H.D.dynamique || {}).imputation || {}).delai_median_notification || 5)) : b === "lab" ? 2 : 0;
  C.completeLimit = (b = F.b) => H.addDays(C.cutoff(), -C.lag(b));
  C.periodIndex = (g = F.g) => C.memo("pidx" + g, () => { const m = new Map(); C.periods(g).forEach((p, i) => m.set(p.k, i)); return m; });
  /* compte par période : items avec une date (getter) → tableau aligné sur periods() */
  C.countBy = (items, getDate, g = F.g) => {
    const P = C.periods(g), idx = C.periodIndex(g), out = new Array(P.length).fill(0);
    items.forEach(it => { const d = getDate(it); if (!d) return; const i = idx.get(C.periodKey(d, g)); if (i !== undefined) out[i]++; });
    return out;
  };
  C.complete = (g = F.g) => C.periods(g).filter(p => !p.incomplet);
  /* série quotidienne de la sélection (toujours au jour, pour Rt, croissance, nowcasting) */
  C.daily = (b = F.b) => C.memo("daily" + b, () => {
    const d0 = C.d0(), d1 = C.d1(), m = new Map();
    C.base().forEach(x => { const d = C.refDate(x, b); if (d && d >= d0 && d <= d1) m.set(d, (m.get(d) || 0) + 1); });
    const out = []; let d = d0, guard = 0;
    while (d <= d1 && guard++ < 5000) { out.push({ date: d, n: m.get(d) || 0 }); d = H.addDays(d, 1); }
    return out;
  });
  C.movingAvg = (arr, w = 7) => arr.map((v, i) => { if (i < w - 1) return null; let s = 0; for (let j = i - w + 1; j <= i; j++) s += arr[j]; return s / w; });

  /* ---------------- statistiques ---------------- */
  const S = {};
  C.stat = S;
  S.quantile = (arr, q) => { const a = arr.filter(v => Number.isFinite(v)).slice().sort((x, y) => x - y); if (!a.length) return null; const pos = (a.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos); return lo === hi ? a[lo] : a[lo] + (a[hi] - a[lo]) * (pos - lo); };
  S.median = a => S.quantile(a, .5);
  S.wilson = (k, n, z = 1.96) => { if (!n) return { p: null, lo: null, hi: null }; const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), s = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return { p, lo: Math.max(0, (c - s) / d), hi: Math.min(1, (c + s) / d) }; };
  // fonction gamma : log-gamma (Lanczos), P régularisée (série / fraction continue), inverse par bissection
  S.lgamma = x => { const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - S.lgamma(1 - x); x -= 1; let a = c[0]; const t = x + g + 0.5; for (let i = 1; i < g + 2; i++) a += c[i] / (x + i); return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a); };
  S.gammaP = (a, x) => {
    if (x <= 0) return 0; if (a <= 0) return 1;
    if (x < a + 1) { let sum = 1 / a, term = sum, n = 1; while (n < 10000) { term *= x / (a + n); sum += term; if (Math.abs(term) < Math.abs(sum) * 1e-14) break; n++; } return Math.min(1, sum * Math.exp(-x + a * Math.log(x) - S.lgamma(a))); }
    let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
    for (let i = 1; i < 10000; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-14) break; }
    return Math.max(0, 1 - Math.exp(-x + a * Math.log(x) - S.lgamma(a)) * h);
  };
  S.gammaQ = (p, shape, scale) => {   // quantile de la loi gamma(shape, scale)
    if (!(shape > 0) || !(scale > 0)) return null;
    const mean = shape * scale, sd = Math.sqrt(shape) * scale;
    let lo = 0, hi = Math.max(mean + 12 * sd, 1e-6);
    for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (S.gammaP(shape, mid / scale) < p) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };
  S.normQ = p => { // quantile normale (Acklam)
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00], b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01], c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00], d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const pl = 0.02425, ph = 1 - pl; let q, r;
    if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p <= ph) { q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
    q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  };
  S.poissonQ = (p, lam) => { if (lam <= 0) return 0; if (lam > 400) return Math.max(0, Math.round(lam + S.normQ(p) * Math.sqrt(lam))); let k = 0, cum = Math.exp(-lam), term = cum; while (cum < p && k < 5000) { k++; term *= lam / k; cum += term; } return k; };
  /* intervalle sériel discrétisé (gamma ; moyenne et écart-type du jeu de données, sinon référence OMS 2014) */
  S.siParams = () => { const u = (H.D.dynamique || {}).intervalle_seriel_utilise || {}; const m = u.moyenne || 15.3, s = u.ecart_type || 9.3; return { mean: m, sd: s, source: u.source || "WHO Ebola Response Team, NEJM 2014 (Afrique de l’Ouest)" }; };
  S.siPmf = (mean, sd, maxT = 60) => { const k = mean * mean / (sd * sd), th = sd * sd / mean; const w = []; let prev = S.gammaP(k, 0.5 / th); for (let t = 1; t <= maxT; t++) { const cur = S.gammaP(k, (t + 0.5) / th); w[t] = Math.max(0, cur - prev); prev = cur; } const s = w.reduce((a, b) => a + (b || 0), 0); return w.map(v => (v || 0) / s); };
  /* Rt de Cori et al. (2013) : fenêtre glissante tau, a priori gamma(1, 5) ; renvoie une ligne par jour */
  S.cori = (daily, opt = {}) => {
    const tau = opt.tau || 7, a0 = 1, b0 = 5, si = S.siParams(), w = S.siPmf(si.mean, si.sd), I = daily.map(r => r.n), out = [];
    const lam = I.map((_, t) => { let s = 0; for (let k = 1; k < w.length && k <= t; k++) s += I[t - k] * w[k]; return s; });
    for (let t = tau - 1; t < I.length; t++) {
      let sumI = 0, sumL = 0; for (let k = t - tau + 1; k <= t; k++) { sumI += I[k]; sumL += lam[k]; }
      if (t < 14 || sumL <= 0) { out.push({ date: daily[t].date, med: null, lo: null, hi: null, p1: null, n: sumI }); continue; }
      const shape = a0 + sumI, scale = 1 / (1 / b0 + sumL);
      const med = S.gammaQ(.5, shape, scale), lo = S.gammaQ(.025, shape, scale), hi = S.gammaQ(.975, shape, scale), p1 = 1 - S.gammaP(shape, 1 / scale);
      out.push({ date: daily[t].date, med, lo, hi, p1, n: sumI, mean: shape * scale });
    }
    return { rows: out, si, tau, prior: [a0, b0] };
  };
  /* régression linéaire simple et segmentée (MCO) */
  S.ols = (X, y) => { // X : lignes [1, x1, x2…] ; renvoie beta, se, sigma2, n, p
    const n = y.length, p = X[0].length;
    const XtX = Array.from({ length: p }, () => new Array(p).fill(0)), Xty = new Array(p).fill(0);
    for (let i = 0; i < n; i++) for (let a = 0; a < p; a++) { Xty[a] += X[i][a] * y[i]; for (let b = 0; b < p; b++) XtX[a][b] += X[i][a] * X[i][b]; }
    const inv = S.inv(XtX); if (!inv) return null;
    const beta = inv.map(row => row.reduce((s, v, j) => s + v * Xty[j], 0));
    let rss = 0; for (let i = 0; i < n; i++) { const f = X[i].reduce((s, v, j) => s + v * beta[j], 0); rss += (y[i] - f) ** 2; }
    const sigma2 = n > p ? rss / (n - p) : NaN, se = beta.map((_, j) => Math.sqrt(sigma2 * inv[j][j]));
    return { beta, se, sigma2, n, p, inv, rss };
  };
  S.inv = M => { const n = M.length, A = M.map((r, i) => r.concat(Array.from({ length: n }, (_, j) => i === j ? 1 : 0))); for (let i = 0; i < n; i++) { let piv = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r; if (Math.abs(A[piv][i]) < 1e-12) return null; [A[i], A[piv]] = [A[piv], A[i]]; const d = A[i][i]; for (let j = 0; j < 2 * n; j++) A[i][j] /= d; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i]; for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[i][j]; } } return A.map(r => r.slice(n)); };
  /* taux de croissance log-linéaire sur une fenêtre de valeurs (y > 0 requis sur au moins 4 points) */
  S.growthRate = ys => { const pts = ys.map((v, i) => [i, v]).filter(p => p[1] > 0); if (pts.length < 4) return null; const r = S.ols(pts.map(p => [1, p[0]]), pts.map(p => Math.log(p[1]))); if (!r) return null; return { r: r.beta[1], se: r.se[1], n: pts.length }; };
  /* Kaplan–Meier (événement unique) et Aalen–Johansen (risques concurrents) ; obs : {t, e} e = 0 censure, 1 événement d'intérêt, 2 concurrent */
  S.aalenJohansen = (obs, tmax = 60) => {
    const o = obs.filter(x => Number.isFinite(x.t) && x.t >= 0).map(x => ({ t: Math.min(x.t, tmax), e: x.t > tmax ? 0 : x.e })).sort((a, b) => a.t - b.t);
    const n0 = o.length; if (!n0) return null;
    const times = [...new Set(o.filter(x => x.e > 0).map(x => x.t))].sort((a, b) => a - b);
    let Sm = 1, cif1 = 0, cif2 = 0; const pts1 = [{ t: 0, v: 0, lo: 0, hi: 0 }], pts2 = [{ t: 0, v: 0 }], surv = [{ t: 0, v: 1, lo: 1, hi: 1 }];
    let gw = 0, ev1 = [], atRiskAt = {};
    const nAt = t => o.filter(x => x.t >= t).length;
    times.forEach(t => {
      const n = nAt(t), d1 = o.filter(x => x.t === t && x.e === 1).length, d2 = o.filter(x => x.t === t && x.e === 2).length, d = d1 + d2;
      if (!n) return;
      const Sprev = Sm;
      cif1 += Sprev * d1 / n; cif2 += Sprev * d2 / n; Sm *= (1 - d / n);
      ev1.push({ t, n, d1, d, Sprev, cif1 });
      // variance Aalen–Johansen (Marubini & Valsecchi 1995)
      let v = 0; ev1.forEach(e => { v += (cif1 - e.cif1) ** 2 * e.d / (e.n * Math.max(1, e.n - e.d)) + e.Sprev ** 2 * e.d1 * (e.n - e.d1) / e.n ** 3 - 2 * (cif1 - e.cif1) * e.Sprev * e.d1 / e.n ** 2; });
      const se = Math.sqrt(Math.max(0, v));
      pts1.push({ t, v: cif1, lo: Math.max(0, cif1 - 1.96 * se), hi: Math.min(1, cif1 + 1.96 * se) });
      pts2.push({ t, v: cif2 });
      if (d > 0 && n > d) gw += d / (n * (n - d));
      const seS = Sm * Math.sqrt(gw);
      surv.push({ t, v: Sm, lo: Math.max(0, Sm - 1.96 * seS), hi: Math.min(1, Sm + 1.96 * seS) });
    });
    [0, 7, 14, 21, 28, 42, 60].filter(t => t <= tmax).forEach(t => atRiskAt[t] = nAt(t));
    const last = Math.min(tmax, Math.max(...o.map(x => x.t)));
    [pts1, pts2, surv].forEach(p => { const l = p[p.length - 1]; if (l.t < last) p.push(Object.assign({}, l, { t: last })); });
    return { cif1: pts1, cif2: pts2, surv, n: n0, events1: o.filter(x => x.e === 1).length, events2: o.filter(x => x.e === 2).length, censored: o.filter(x => x.e === 0).length, atRisk: atRiskAt, censorTimes: o.filter(x => x.e === 0).map(x => x.t) };
  };
  /* survie empirique d'une durée (Kaplan–Meier) utilisée pour P(DMS > s) */
  S.kmSurvival = (obs, smax = 90) => { const r = S.aalenJohansen(obs.map(x => ({ t: x.t, e: x.e ? 1 : 0 })), smax); if (!r) return null; const out = new Array(smax + 1).fill(1); let j = 0; for (let s = 0; s <= smax; s++) { while (j + 1 < r.surv.length && r.surv[j + 1].t <= s) j++; out[s] = r.surv[j].v; } return out; };

  /* ---------------- interprétations déterministes (règles du cahier des charges) ---------------- */
  C.rtWord = r => { if (!r || r.med === null) return null; if (r.lo > 1) return "sup"; if (r.hi < 1) return "inf"; return "ind"; };

  window.HubCourbesCore = C;
})();
