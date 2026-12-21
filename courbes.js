/* Ebola Outbreak Analytics Hub — menu « Courbes épidémiologiques » (2026-12-21).
   Registre des 30 graphiques (E01–E22 obligatoires, E23–E30 complémentaires), huit pages, bandeau de filtres communs
   synchronisé dans l'URL, bandeau KPI, favoris, recherche, plein écran, fiche méthodologique et interprétation déterministe
   par graphique, exports CSV / PNG via les outils de panneau du tableau de bord. S'appuie sur courbes-core.js (données,
   statistiques) et courbes-svg.js (tracés spécialisés) ; les autres tracés utilisent charts.js (HubCharts). */
(function () {
  const C = window.HubCourbesCore, G = window.HubCourbesSVG;
  let H = null, D = null, Ch = null;
  const T = s => H.T(s), nf = (v, d) => H.nf(v, d), pc = (v, d) => H.pc(v, d), esc = s => H.esc(s), col = c => H.col(c), $ = s => H.$(s);
  const F = C.F;
  const NAVY = "#193453", BLUE = "#356B9E", RED = "#C0392B", GREEN = "#16866C", AMBER = "#D97706", GREY = "#8a94a6";
  const ICO = "M3 17 9 11l4 4 8-8v4h2V3h-8v2h4l-6 6-4-4-8 8z";
  const GROUP = "Courbes épidémiologiques";
  const TABS = [
    { id: "crb-syn", t: "Vue synthétique", g: GROUP, i: ICO },
    ...(window.HubCourbesMulti ? [Object.assign({ g: GROUP }, window.HubCourbesMulti.TAB)] : []),
    { id: "crb-trans", t: "Transmission", g: GROUP, i: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 13c-3.3 0-7 1.7-7 4.5V20h14v-2.5C16 14.7 12.3 13 9 13zm7 0c-.5 0-1 0-1.5.1 1.5 1 2.5 2.5 2.5 4.4V20h5v-2.5c0-2.8-3.7-4.5-6-4.5z" },
    { id: "crb-surv", t: "Surveillance", g: GROUP, i: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm-1 2h2v4.6l3 1.8-1 1.7-4-2.4z" },
    { id: "crb-spat", t: "Analyse spatio-temporelle", g: GROUP, i: "M3 5 9 3l6 2 6-2v16l-6 2-6-2-6 2zm6 0v14m6-12v14" },
    { id: "crb-grav", t: "Gravité et prise en charge", g: GROUP, i: "M10 2h4v6h6v4h-6v10h-4V12H4V8h6z" },
    { id: "crb-prev", t: "Prévisions", g: GROUP, i: "M3 12h4l2-6 4 12 2-6h6v2h-4.8l-3.2 8L9 10l-1 4H3z" },
    { id: "crb-interv", t: "Évaluation des interventions", g: GROUP, i: "M4 4h16v2H4zm0 5h10v2H4zm0 5h16v2H4zm0 5h10v2H4zm12-5 2 2 4-4-1.4-1.4L18 14.2l-.6-.6z" },
    { id: "crb-adv", t: "Analyses avancées", g: GROUP, i: "M12 2 3 6v6c0 5 3.8 9.3 9 10 5.2-.7 9-5 9-10V6zm-1 14-4-4 1.4-1.4 2.6 2.6 5.6-5.6L18 9z" },
  ];
  const PAGES = {
    "crb-syn": ["E01", "E02", "E03", "E10", "E08", "E13"],
    "crb-multi": [],
    "crb-trans": ["E02", "E06", "E17", "E25", "E26", "E19"],
    "crb-surv": ["E01", "E05", "E07", "E20", "E24", "E27"],
    "crb-spat": ["E04", "E09", "E11", "E28", "E21", "E30"],
    "crb-grav": ["E08", "E13", "E12", "E15", "E23"],
    "crb-prev": ["E14", "E20", "E26"],
    "crb-interv": ["E16"],
    "crb-adv": ["E18", "E29", "E22", "E19", "E21"],
  };
  const FAMILLE = { E01: "Surveillance", E02: "Transmission", E03: "Transmission", E04: "Spatio-temporel", E05: "Surveillance", E06: "Transmission", E07: "Surveillance", E08: "Gravité", E09: "Spatio-temporel", E10: "Spatio-temporel", E11: "Spatio-temporel", E12: "Gravité", E13: "Gravité", E14: "Prévisions", E15: "Prise en charge", E16: "Interventions", E17: "Transmission", E18: "Avancé", E19: "Transmission", E20: "Surveillance", E21: "Spatio-temporel", E22: "Parcours", E23: "Gravité", E24: "Suivi des contacts", E25: "Transmission", E26: "Transmission", E27: "Qualité", E28: "Spatio-temporel", E29: "Avancé", E30: "Spatio-temporel" };
  const REG = new Map();
  const reg = o => REG.set(o.id, o);
  /* options propres aux graphiques (mémorisées dans le navigateur) */
  const OPT = Object.assign({ delai: "lab", e08pct: "0", e09mode: "n", e12strat: "none", e13mode: "periode", e14src: "jour", e16date: "", e16id: "", e28i: "", e29m: "rt", e04top: "6", e07lab: "" }, (() => { try { return JSON.parse(localStorage.getItem("hub-courbes-opt") || "{}"); } catch (e) { return {}; } })());
  const optSave = () => { try { localStorage.setItem("hub-courbes-opt", JSON.stringify(OPT)); } catch (e) { /* ignore */ } };
  let FAV = (() => { try { return JSON.parse(localStorage.getItem("hub-courbes-fav") || "[]"); } catch (e) { return []; } })();
  const favSave = () => { try { localStorage.setItem("hub-courbes-fav", JSON.stringify(FAV)); } catch (e) { /* ignore */ } };
  let QUERY = "";

  /* ================= aides de présentation ================= */
  const seg = (key, opts) => `<div class="seg" data-crbs="${key}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" class="${String(F[key]) === String(v) ? "on" : ""}">${T(t)}</button>`).join("")}</div>`;
  const segO = (key, opts) => `<div class="seg" data-crbo="${key}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" class="${String(OPT[key]) === String(v) ? "on" : ""}">${T(t)}</button>`).join("")}</div>`;
  const sel = (key, opts, cur, o = {}) => `<select data-crbf="${key}" ${o.disabled ? "disabled" : ""}>${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
  const selO = (key, opts) => `<select data-crbo="${key}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(OPT[key]) === String(v) ? "selected" : ""}>${esc(T(t))}</option>`).join("")}</select>`;
  const lect = items => items.filter(Boolean).map(x => `<li>${x}</li>`).join("");
  const sign = v => (v > 0 ? "+" : "") + nf(v, 1);
  const prow = (P, i, extra) => Object.assign({ k: P[i].k, label: P[i].label, long: P[i].long, incomplet: P[i].incomplet }, extra);
  const xlab = (v, r, long) => long ? r.long : r.label;
  const shadeOf = P => { const i = P.findIndex(p => p.incomplet); return i < 0 ? null : { from: i, to: P.length - 1, label: T("incomplet"), color: "--line" }; };
  const incompleteNote = P => P.some(p => p.incomplet) ? T("La dernière période est incomplète (grisée) : elle est exclue des calculs de tendance.") : "";
  const nSel = () => C.sel().length;
  const scopeTxt = () => `${esc(C.scopePath())} · ${T(F.cl === "cp" ? "cas confirmés et probables" : "cas confirmés")}`;
  const perTxt = () => `${H.dfmt(C.d0())} → ${H.dfmt(C.d1())}`;
  const small = (status, msg) => `<div class="crb-status ${status}">${msg}</div>`;
  const ins = (reason) => ({ status: "insuffisant", reason });

  /* ================= bandeau de filtres ================= */
  function filterBar() {
    const [dmin, dmax] = C.dataRange();
    const provs = [["", T("Toutes les provinces")]].concat(C.provinces().map(p => [p, p]));
    const zones = [["", F.prov ? T("Toutes les zones de santé") : T("Choisir d’abord une province")]].concat(C.zones().map(z => [z, z]));
    const aires = [["", F.zs ? T("Toutes les aires de santé") : T("Choisir d’abord une zone")]].concat(C.aires().map(a => [a, a]));
    const ages = [["", T("Tous âges")]].concat(C.AGES.map(a => [a, a + " " + T("ans")]));
    const sx = [["", T("Deux sexes")], ["F", T("Femmes")], ["M", T("Hommes")]];
    const n = nSel(), excl = C.sansDate(), pop = C.scopePop();
    return `<section class="panel crb-bar" id="crb-bar"><div class="crb-row">
      <label class="field"><span>${T("Province")}</span>${sel("prov", provs, F.prov)}</label>
      <label class="field"><span>${T("Zone de santé")}</span>${sel("zs", zones, F.zs, { disabled: !F.prov })}</label>
      <label class="field"><span>${T("Aire de santé")}</span>${sel("as", aires, F.as, { disabled: !F.zs })}</label>
      <label class="field"><span>${T("Du")}</span><input type="date" data-crbf="d0" min="${dmin}" max="${dmax}" value="${C.d0()}"></label>
      <label class="field"><span>${T("Au")}</span><input type="date" data-crbf="d1" min="${dmin}" max="${dmax}" value="${C.d1()}"></label>
      <div class="field"><span>${T("Pas")}</span>${seg("g", [["d", "Jour"], ["w", "Semaine"], ["m", "Mois"]])}</div>
      <div class="field"><span>${T("Date de référence")}</span>${seg("b", [["on", "Symptômes"], ["lab", "Confirmation"], ["notif", "Notification"]])}</div>
      <div class="field"><span>${T("Classification")}</span>${seg("cl", [["c", "Confirmés"], ["cp", "Confirmés + probables"]])}</div>
      <label class="field"><span>${T("Âge")}</span>${sel("age", ages, F.age)}</label>
      <label class="field"><span>${T("Sexe")}</span>${sel("sx", sx, F.sx)}</label>
      <div class="field"><span>&nbsp;</span><div class="crb-btns"><button class="btn sm" type="button" data-crbreset>${T("Réinitialiser")}</button><button class="btn sm" type="button" data-crblink title="${T("Copier l’adresse de cette vue avec ses filtres")}">🔗 ${T("Lien")}</button></div></div>
      <label class="field crb-search"><span>${T("Rechercher un graphique")}</span><input type="search" id="crb-search" placeholder="E01, Rt, délais, létalité…" value="${esc(QUERY)}"></label>
    </div>
    <div class="crb-scope"><b>${T("Périmètre")}</b> : ${esc(C.scopePath())} (${T(C.levelLabel())}) · <b>${T("Période")}</b> : ${perTxt()} · <b>${T("Base")}</b> : ${T(C.baseLabel())} · <b>${T("Pas")}</b> : ${T({ d: "jour", w: "semaine (lundi–dimanche)", m: "mois" }[F.g])} (${T("incomplète après le")} ${H.dfmt(C.completeLimit())})
      · <b>n</b> = ${nf(n)} ${T(F.cl === "cp" ? "cas confirmés et probables" : "cas confirmés")}${excl ? ` · <span class="muted">${nf(excl)} ${T("cas du périmètre sans")} ${T(C.baseLabel())} (${T("exclus des séries")})</span>` : ""}${pop ? ` · ${T("population")} ${nf(pop)}` : ""}
      · <b>${T("Données")}</b> : ${T("Linelist DHIS2 jusqu’au")} ${H.dfmt(C.cutoff())}, ${T("recalcul")} ${esc(D.meta.generated_at || "")}${D.meta.cumuls_source ? ` · ${esc(D.meta.cumuls_source)}` : ""}</div></section>`;
  }

  /* ================= bandeau KPI ================= */
  function kpiStrip() {
    const cut = C.cutoff(), dn = C.daily("notif"), last7 = dn.slice(-7).reduce((s, r) => s + r.n, 0), prev7 = dn.slice(-14, -7).reduce((s, r) => s + r.n, 0);
    const rt = rtRef();
    const gr = growthRef();
    const dl = delaiRef();
    const cp = completRef();
    const d7 = prev7 ? 100 * (last7 - prev7) / prev7 : null;
    return `<div class="grid g5 crb-kpis">
      ${H.kpig("Cas 7 jours", nf(last7), `${T("notifiés du")} ${H.dshort(H.addDays(cut, -6))} ${T("au")} ${H.dshort(cut)}${d7 === null ? "" : ` · ${sign(d7)} % ${T("vs 7 j précédents")}`}`, d7 > 10 ? "red" : d7 < -10 ? "green" : "blue", "pulse")}
      ${H.kpig("Rt (ICr 95 %)", rt && rt.med !== null ? nf(rt.med, 2) : "—", rt && rt.med !== null ? `${nf(rt.lo, 2)} – ${nf(rt.hi, 2)} · ${T("au")} ${H.dshort(rt.date)} · P(Rt>1) ${nf(100 * rt.p1)} %` : T("non estimable (trop peu de cas)"), !rt || rt.med === null ? "slate" : rt.lo > 1 ? "red" : rt.hi < 1 ? "green" : "orange", "flame")}
      ${H.kpig("Croissance", gr ? `${sign(gr.pct)} %` : "—", gr ? `${T("dernière semaine complète")} (${nf(gr.cur)} ${T("vs")} ${nf(gr.prev)} ${T("cas")})` : T("deux semaines complètes requises"), !gr ? "slate" : gr.pct > 10 ? "red" : gr.pct < -10 ? "green" : "orange", "chart")}
      ${H.kpig("Délai médian", dl ? `${nf(dl.med, 1)} j` : "—", dl ? `${T("symptômes → confirmation")} · IQR ${nf(dl.q1, 1)}–${nf(dl.q3, 1)} · n = ${nf(dl.n)} (28 j)` : T("aucun délai mesurable"), !dl ? "slate" : dl.med > 7 ? "red" : dl.med > 4 ? "orange" : "green", "cross")}
      ${H.kpig("Complétude", cp ? pc(cp.pct, 0) : "—", cp ? `${T("cas des 28 derniers jours avec âge, sexe, aire de santé et date de symptômes saisis")} (n = ${nf(cp.n)})` : T("aucun cas récent"), !cp ? "slate" : cp.pct >= 80 ? "green" : cp.pct >= 60 ? "orange" : "red", "grid")}
    </div>`;
  }
  const rtAll = () => C.memo("rtAll", () => C.stat.cori(C.daily()));
  function rtRef() { const r = rtAll().rows, cut = C.cutoff(), ref = H.addDays(cut, -7); const cand = r.filter(x => x.med !== null && x.date <= ref); return cand.length ? cand[cand.length - 1] : null; }
  function growthRef() { const P = C.periods("w"), n = C.countBy(C.selCases(), x => C.refDate(x), "w"); const comp = P.map((p, i) => ({ p, n: n[i] })).filter(x => !x.p.incomplet); if (comp.length < 2) return null; const cur = comp[comp.length - 1].n, prev = comp[comp.length - 2].n; return prev ? { pct: 100 * (cur - prev) / prev, cur, prev, week: comp[comp.length - 1].p } : null; }
  function delaiRef() { const cut = C.cutoff(), d0 = H.addDays(cut, -27); const v = C.base().filter(x => x.on && !x.oi && x.lab && x.lab >= d0 && x.lab <= cut).map(x => H.days(x.on, x.lab)).filter(d => d >= 0 && d <= 60); if (v.length < 5) return null; return { med: C.stat.median(v), q1: C.stat.quantile(v, .25), q3: C.stat.quantile(v, .75), n: v.length }; }
  function completRef() { const cut = C.cutoff(), d0 = H.addDays(cut, -27); const r = C.base().filter(x => (x.notif || x.on) >= d0); if (!r.length) return null; const ok = r.filter(x => x.ageG !== "Inconnu" && x.sx && x.c.as && x.on && !x.oi).length; return { pct: 100 * ok / r.length, n: r.length }; }

  /* ================= registre des graphiques ================= */
  /* E01 — courbe épidémique : histogramme + moyenne mobile (jamais de jour manquant compté comme zéro : la grille est complète) */
  reg({ id: "E01", titre: "Courbe épidémique (incidence par période)", question: "Combien de nouveaux cas par période, et la tendance lissée ?",
    calc() {
      const P = C.periods(), n = C.countBy(C.selCases(), x => C.refDate(x));
      if (!nSel()) return ins(T("Aucun cas dans le périmètre et la période choisis."));
      const w = F.g === "d" ? 7 : 3, ma = C.movingAvg(n, w);
      const rows = P.map((p, i) => prow(P, i, { n: n[i], ma: p.incomplet ? null : (ma[i] === null ? null : +ma[i].toFixed(2)) }));
      const comp = rows.filter(r => !r.incomplet), peak = comp.reduce((a, r) => (!a || r.n > a.n) ? r : a, null);
      return { status: "ok", rows, w, peak, total: n.reduce((a, b) => a + b, 0), last: comp[comp.length - 1], prev: comp[comp.length - 2], P };
    },
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, series: [{ key: "n", label: T("Cas"), color: NAVY }, { key: "ma", label: `${T("Moyenne mobile")} (${r.w} ${T(F.g === "d" ? "jours" : "périodes")})`, color: RED, type: "line", markers: false }], shade: shadeOf(r.P), height: 280, tipSkipNull: true, xTitle: T("Période") }); },
    lect(r) { return [`${nf(r.total)} ${T("cas sur la période")} ; ${T("pic")} : ${esc(r.peak.long)} (${nf(r.peak.n)} ${T("cas")}).`, r.last && r.prev ? `${T("Dernière période complète")} : ${nf(r.last.n)} ${T("cas")} ${T("contre")} ${nf(r.prev.n)} ${T("la précédente")} (${r.prev.n ? sign(100 * (r.last.n - r.prev.n) / r.prev.n) + " %" : "—"}).` : "", incompleteNote(r.P), F.b === "on" ? T("Les derniers jours sont sous-estimés par la date de début des symptômes (délai de notification) : voir le nowcasting E20.") : ""]; },
    meth: { fr: "Nombre de cas par période selon la date de référence choisie (date de début des symptômes, de confirmation ou de notification). La grille des périodes est complète : une période sans cas vaut zéro observé, un cas sans date de référence est exclu et compté dans le bandeau de périmètre. Moyenne mobile centrée à droite sur 7 jours (pas quotidien) ou 3 périodes. La dernière période, incomplète, est grisée et exclue des tendances.", refs: ["WHO, Ebola outbreak surveillance guidance (2016)"] } });

  /* E02 — Rt (Cori) */
  reg({ id: "E02", titre: "Nombre de reproduction instantané Rt", question: "Chaque cas infecte-t-il plus ou moins d’une personne actuellement ?",
    calc() {
      if (nSel() < 20) return ins(T("Au moins 20 cas datés sont nécessaires pour estimer Rt."));
      const R = rtAll(), rows = R.rows.filter(x => x.med !== null);
      if (rows.length < 7) return ins(T("Série trop courte pour une fenêtre de 7 jours."));
      const cut = C.cutoff(), prov = H.addDays(cut, -7), ref = rtRef();
      const data = R.rows.map(x => ({ date: x.date, med: x.med === null ? null : +x.med.toFixed(3), lo: x.lo === null ? null : +x.lo.toFixed(3), hi: x.hi === null ? null : +x.hi.toFixed(3), p1: x.p1 === null ? null : +(100 * x.p1).toFixed(1), n: x.n }));
      const iProv = data.findIndex(x => x.date > prov);
      const ref14 = R.rows.filter(x => x.med !== null && x.date <= prov).slice(-14);
      const above = ref14.filter(x => x.lo > 1).length, below = ref14.filter(x => x.hi < 1).length;
      return { status: "ok", data, ref, si: R.si, tau: R.tau, iProv, above, below, n14: ref14.length, last: data[data.length - 1] };
    },
    draw(el, r) { Ch.xy(el, { data: r.data, x: "date", xLabel: (v, row, long) => long ? H.dfmt(v) : H.dshort(v), series: [{ key: "med", label: T("Rt médian"), color: NAVY, type: "line", markers: false }], band: { lo: "lo", hi: "hi", label: T("ICr 95 %"), color: BLUE }, hlines: [{ y: 1, label: "Rt = 1", color: RED }], shade: r.iProv >= 0 ? { from: r.iProv, label: T("provisoire"), color: "--line" } : null, yMax: Math.min(6, Math.max(2, ...r.data.map(x => x.hi || 0)) * 1.05), height: 280, digits: 2, tipSkipNull: true, xTitle: T("Date") }); },
    lect(r) { const w = C.rtWord(r.ref); return [r.ref ? `${T("Au")} ${H.dfmt(r.ref.date)} : Rt = ${nf(r.ref.med, 2)} (${T("ICr 95 %")} ${nf(r.ref.lo, 2)}–${nf(r.ref.hi, 2)}), P(Rt > 1) = ${nf(100 * r.ref.p1)} %.` : "", w === "sup" ? `<b>${T("Transmission en croissance")}</b> : ${T("l’intervalle crédible est entièrement au-dessus de 1.")}` : w === "inf" ? `<b>${T("Transmission en décroissance")}</b> : ${T("l’intervalle crédible est entièrement au-dessous de 1.")}` : `<b>${T("Tendance indéterminée")}</b> : ${T("l’intervalle crédible contient 1.")}`, `${T("Sur les 14 derniers jours estimables")} : ${nf(r.above)} ${T("jours avec ICr > 1")}, ${nf(r.below)} ${T("jours avec ICr < 1")} (${T("sur")} ${nf(r.n14)}).`, `${T("Les 7 derniers jours (grisés) sont provisoires : les cas récents ne sont pas tous notifiés.")}`]; },
    meth: { fr: "Rt estimé par l’équation de renouvellement (Cori et al. 2013, EpiEstim) sur l’incidence quotidienne de la date de référence choisie : fenêtre glissante de 7 jours, a priori gamma(1, 5), intervalle sériel gamma discrétisé (moyenne et écart-type ajustés localement sur les paires cas source → cas secondaire du jeu de données, sinon référence OMS 2014). ICr 95 % = quantiles 2,5 % et 97,5 % de la loi a posteriori gamma ; P(Rt > 1) = probabilité a posteriori. Les 7 derniers jours sont marqués provisoires (sous-notification). Les estimations par méthode (EpiEstim, Wallinga–Teunis, croissance exponentielle…) calculées côté serveur sont dans le menu Analyses › Rt.", refs: ["Cori A. et al., AJE 2013;178:1505–12", "Gostic K. et al., PLoS Comput Biol 2020;16:e1008409", "WHO Ebola Response Team, NEJM 2014;371:1481–95"] } });

  /* E03 — croissance par période (barres divergentes) */
  reg({ id: "E03", titre: "Taux de croissance par période", question: "L’incidence augmente-t-elle ou diminue-t-elle d’une période à l’autre ?",
    calc() {
      const P = C.periods(), n = C.countBy(C.selCases(), x => C.refDate(x));
      if (nSel() < 5) return ins(T("Trop peu de cas pour mesurer une croissance."));
      const rows = P.map((p, i) => prow(P, i, { n: n[i], prev: i ? n[i - 1] : null, g: p.incomplet || !i || !n[i - 1] ? null : +(100 * (n[i] / n[i - 1] - 1)).toFixed(1) }));
      const comp = rows.filter(r => r.g !== null), last = comp[comp.length - 1], up = comp.slice(-3).filter(r => r.g > 0).length;
      return { status: "ok", rows, last, up, P };
    },
    draw(el, r) { G.diverging(el, { data: r.rows, x: "k", y: "g", xLabel: xlab, unit: " %", yLabel: T("Croissance"), digits: 1, xTitle: T("Période"), tip: row => `<div class="row"><span>${T("Cas")}</span><b>${nf(row.n)}</b></div><div class="row"><span>${T("Période précédente")}</span><b>${nf(row.prev)}</b></div><div class="row"><span>${T("Croissance")}</span><b>${row.g === null ? "—" : sign(row.g) + " %"}</b></div>`, extraCols: [[T("Cas"), "n"], [T("Période précédente"), "prev"]] }); },
    lect(r) { return [r.last ? `${T("Dernière période complète")} (${esc(r.last.long)}) : ${sign(r.last.g)} % (${nf(r.last.n)} ${T("vs")} ${nf(r.last.prev)} ${T("cas")}).` : T("Aucune période complète avec une période précédente non nulle."), `${nf(r.up)} ${T("des 3 dernières périodes complètes en hausse")}.`, T("Les périodes incomplètes et celles qui suivent une période sans cas ne sont pas évaluées (division par zéro)."), T("Un taux calculé sur de petits effectifs varie fortement : lire avec le Rt (E02).")]; },
    meth: { fr: "100 × (I_t / I_{t−1} − 1) sur les périodes complètes seulement ; non calculé quand I_{t−1} = 0. Barres rouges = hausse, vertes = baisse ; hachures = période incomplète.", refs: [] } });

  /* E04 — cumuls par territoire */
  reg({ id: "E04", titre: "Cas cumulés par territoire", question: "Comment les territoires se comparent-ils dans le temps ?",
    calc() {
      const kids = C.children(); if (!kids.length) return ins(T("Pas de territoire enfant à comparer au niveau de l’aire de santé."));
      const P = C.periods(), sel = C.sel(), top = +OPT.e04top || 6;
      const tot = kids.map(k => ({ k, n: sel.filter(r => k.test(r.x.c)).length })).sort((a, b) => b.n - a.n).slice(0, top);
      if (!tot.length || !tot[0].n) return ins(T("Aucun cas à répartir."));
      const rows = P.map((p, i) => prow(P, i, {}));
      tot.forEach(t => { const c = C.countBy(sel.filter(r => t.k.test(r.x.c)), r => r.d); let s = 0; rows.forEach((row, i) => { s += c[i]; row[t.k.key] = s; }); });
      return { status: "ok", rows, tot, P, kids: kids.length };
    },
    draw(el, r) { const pal = [NAVY, RED, GREEN, AMBER, BLUE, "#7b4fa0", "#a0522d", "#3c8dbc"]; Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, series: r.tot.map((t, i) => ({ key: t.k.key, label: t.k.label, color: pal[i % pal.length], type: "line", markers: false })), shade: shadeOf(r.P), height: 300, xTitle: T("Période"), tipSkipNull: true }); },
    extra: () => `<div class="crb-opts"><span>${T("Territoires affichés")}</span>${segO("e04top", [["4", "4"], ["6", "6"], ["10", "10"]])}</div>`,
    lect(r) { const a = r.tot[0], b = r.tot[1]; return [`${nf(r.kids)} ${T("territoires")} ; ${T("affichés")} : ${nf(r.tot.length)} ${T("les plus touchés")}.`, `${esc(a.k.label)} : ${nf(a.n)} ${T("cas")}${b ? ` ; ${esc(b.k.label)} : ${nf(b.n)}` : ""} (${T("part")} ${pc(100 * a.n / nSel(), 0)}).`, T("Une courbe qui s’aplatit indique l’arrêt des nouveaux cas dans ce territoire.")]; },
    meth: { fr: "Somme cumulée des cas par période et par territoire enfant du périmètre (provinces au niveau national, zones de santé au niveau provincial, aires de santé au niveau de la zone). Seuls les territoires les plus touchés sont tracés ; le tableau CSV donne toutes les séries affichées.", refs: [] } });

  /* E05 — délais */
  reg({ id: "E05", titre: "Délais de prise en charge (médiane et IQR)", question: "Le système détecte-t-il, confirme-t-il et isole-t-il plus vite ?",
    calc() {
      const P = C.periods(), sel = C.sel();
      const def = { lab: ["Symptômes → confirmation", x => x.on && !x.oi && x.lab ? H.days(x.on, x.lab) : null], adm: ["Symptômes → admission (isolement)", x => x.on && !x.oi && x.adm ? H.days(x.on, x.adm) : null], res: ["Prélèvement → résultat", x => x.prel && x.lab ? H.days(x.prel, x.lab) : null] };
      const d = def[OPT.delai] || def.lab;
      const per = P.map(() => []);
      const idx = C.periodIndex();
      sel.forEach(r => { const v = d[1](r.x); if (v === null || v < 0 || v > 60) return; const i = idx.get(C.periodKey(r.d)); if (i !== undefined) per[i].push(v); });
      const rows = P.map((p, i) => prow(P, i, { n: per[i].length, med: per[i].length >= 3 ? +C.stat.median(per[i]).toFixed(1) : null, q1: per[i].length >= 3 ? +C.stat.quantile(per[i], .25).toFixed(1) : null, q3: per[i].length >= 3 ? +C.stat.quantile(per[i], .75).toFixed(1) : null }));
      const all = per.flat(); if (all.length < 10) return ins(`${T("Moins de 10 délais mesurables pour")} « ${T(d[0])} ».`);
      const recent = rows.filter(r => r.med !== null && !r.incomplet).slice(-4), early = rows.filter(r => r.med !== null && !r.incomplet).slice(0, 4);
      return { status: "ok", rows, label: d[0], all: { med: C.stat.median(all), q1: C.stat.quantile(all, .25), q3: C.stat.quantile(all, .75), n: all.length }, recent: recent.length ? C.stat.median(recent.map(r => r.med)) : null, early: early.length ? C.stat.median(early.map(r => r.med)) : null, P };
    },
    extra: () => `<div class="crb-opts"><span>${T("Délai")}</span>${segO("delai", [["lab", "Symptômes → confirmation"], ["adm", "Symptômes → admission"], ["res", "Prélèvement → résultat"]])}</div>`,
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, series: [{ key: "med", label: `${T("Médiane")} (${T("jours")})`, color: NAVY, type: "line" }, { key: "n", label: T("n"), color: GREY, hidden: true }], band: { lo: "q1", hi: "q3", label: T("Intervalle interquartile"), color: BLUE }, shade: shadeOf(r.P), height: 260, digits: 1, tipSkipNull: true, xTitle: T("Période"), tipExtra: row => `<div class="row"><span>n</span><b>${nf(row.n)}</b></div>` }); },
    lect(r) { return [`${T(r.label)} : ${T("médiane")} ${nf(r.all.med, 1)} j (IQR ${nf(r.all.q1, 1)}–${nf(r.all.q3, 1)}, n = ${nf(r.all.n)}).`, r.recent !== null && r.early !== null ? `${T("Médiane des 4 premières périodes")} ${nf(r.early, 1)} j → ${T("4 dernières périodes complètes")} ${nf(r.recent, 1)} j : ${r.recent < r.early ? T("raccourcissement") : r.recent > r.early ? T("allongement") : T("stable")}.` : "", T("Les délais négatifs ou supérieurs à 60 jours (erreurs de saisie probables) sont exclus ; les dates de symptômes imputées ne sont pas utilisées.")]; },
    meth: { fr: "Délais en jours entre dates saisies dans la Linelist (et la base de prise en charge pour l’admission) ; médiane et quartiles par période de la date de référence, calculés dès 3 délais. Symptômes → confirmation = date de début des symptômes → date d’analyse du laboratoire ; symptômes → admission = → date d’admission en CTE ; prélèvement → résultat = date de prélèvement → date d’analyse.", refs: [] } });

  /* E06 — cas parmi les contacts connus */
  reg({ id: "E06", titre: "Cas issus des contacts suivis", question: "Les nouveaux cas étaient-ils déjà connus comme contacts ?",
    calc() {
      const P = C.periods(), sel = C.sel(); if (!sel.length) return ins(T("Aucun cas."));
      const cat = x => x.c.kc ? "kc" : (x.c.src || []).some(s => s.t === "declare") ? "decl" : "non";
      const rows = P.map((p, i) => prow(P, i, { kc: 0, decl: 0, non: 0 }));
      const idx = C.periodIndex(); sel.forEach(r => { const i = idx.get(C.periodKey(r.d)); if (i !== undefined) rows[i][cat(r.x)]++; });
      rows.forEach(r => { r.n = r.kc + r.decl + r.non; r.pkc = r.n ? +(100 * r.kc / r.n).toFixed(1) : null; r.pdecl = r.n ? +(100 * r.decl / r.n).toFixed(1) : null; r.pnon = r.n ? +(100 * r.non / r.n).toFixed(1) : null; });
      const tot = rows.reduce((a, r) => ({ kc: a.kc + r.kc, decl: a.decl + r.decl, non: a.non + r.non }), { kc: 0, decl: 0, non: 0 }), n = tot.kc + tot.decl + tot.non;
      const recent = rows.filter(r => !r.incomplet && r.n).slice(-4), rn = recent.reduce((s, r) => s + r.n, 0), rk = recent.reduce((s, r) => s + r.kc, 0);
      return { status: "ok", rows, tot, n, recent: rn ? 100 * rk / rn : null, P };
    },
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, stacked: true, percent: true, series: [{ key: "pkc", label: T("Contact listé et suivi"), color: GREEN }, { key: "pdecl", label: T("Lien déclaré à l’investigation seulement"), color: AMBER }, { key: "pnon", label: T("Aucun lien connu"), color: RED }], shade: shadeOf(r.P), height: 260, xTitle: T("Période"), tipExtra: row => `<div class="row"><span>n</span><b>${nf(row.n)}</b></div><div class="row"><span>${T("Contact listé et suivi")}</span><b>${nf(row.kc)}</b></div><div class="row"><span>${T("Lien déclaré à l’investigation seulement")}</span><b>${nf(row.decl)}</b></div><div class="row"><span>${T("Aucun lien connu")}</span><b>${nf(row.non)}</b></div>` }); },
    lect(r) { return [`${T("Sur la période")} : ${pc(100 * r.tot.kc / r.n, 0)} ${T("des cas étaient des contacts listés")}, ${pc(100 * r.tot.decl / r.n, 0)} ${T("avaient seulement une source déclarée")}, ${pc(100 * r.tot.non / r.n, 0)} ${T("sans lien connu")} (n = ${nf(r.n)}).`, r.recent !== null ? `${T("4 dernières périodes complètes")} : ${pc(r.recent, 0)} ${T("de cas parmi les contacts listés")} (${T("cible opérationnelle : ≥ 80 %")}).` : "", T("Une part faible de cas parmi les contacts signale des chaînes non détectées : renforcer l’investigation et le listage.")]; },
    meth: { fr: "Chaque cas est classé : contact listé dans la base de suivi avant ou autour de sa notification (appariement cas ↔ contacts du pipeline), lien déclaré à l’investigation seulement (source citée dans la Linelist sans fiche de contact), ou aucun lien connu. Barres 100 % par période ; les effectifs sont dans l’infobulle et le CSV.", refs: ["WHO, Contact tracing during an outbreak of Ebola virus disease (2015)"] } });

  /* E07 — positivité et volume de tests (données laboratoire nationales) */
  reg({ id: "E07", titre: "Positivité et volume des tests", question: "La positivité des tests évolue-t-elle, et avec quel volume ?",
    calc() {
      const L = D.lab_daily || []; if (!L.length) return ins(T("Aucune donnée de laboratoire dans le jeu de données."));
      const labs = [...new Set(L.map(r => r.laboratoire).filter(Boolean))].sort();
      const d0 = C.d0(), d1 = C.d1(), rows0 = L.filter(r => r.date >= d0 && r.date <= d1 && (!OPT.e07lab || r.laboratoire === OPT.e07lab));
      if (!rows0.length) return ins(T("Aucun test sur la période."));
      const P = C.periods(), idx = C.periodIndex(), rows = P.map((p, i) => prow(P, i, { tests: 0, pos: 0 }));
      rows0.forEach(r => { const i = idx.get(C.periodKey(r.date)); if (i !== undefined) { rows[i].tests += r.tests || 0; rows[i].pos += r.positifs || 0; } });
      rows.forEach(r => { const w = C.stat.wilson(r.pos, r.tests); r.pct = r.tests >= 10 ? +(100 * w.p).toFixed(1) : null; r.lo = r.tests >= 10 ? +(100 * w.lo).toFixed(1) : null; r.hi = r.tests >= 10 ? +(100 * w.hi).toFixed(1) : null; });
      const tt = rows.reduce((s, r) => s + r.tests, 0), tp = rows.reduce((s, r) => s + r.pos, 0), rec = rows.filter(r => !r.incomplet && r.pct !== null).slice(-4);
      return { status: "ok", rows, labs, tt, tp, rec: rec.length ? rec.reduce((s, r) => s + r.pos, 0) / Math.max(1, rec.reduce((s, r) => s + r.tests, 0)) * 100 : null, P };
    },
    extra(r) { const labs = r && r.labs ? r.labs : [...new Set((D.lab_daily || []).map(x => x.laboratoire).filter(Boolean))].sort(); return `<div class="crb-opts"><span>${T("Laboratoire")}</span>${selO("e07lab", [["", "Tous les laboratoires"]].concat(labs.map(l => [l, l])))}<span class="muted">${T("Données laboratoire nationales : le filtre territorial ne s’applique pas.")}</span></div>`; },
    draw(el, r) { el.innerHTML = `<div class="crb-two"><div id="${el.id}-a"></div><div id="${el.id}-b"></div></div>`; Ch.xy($(`#${el.id}-a`), { data: r.rows, x: "k", xLabel: xlab, series: [{ key: "pct", label: T("Positivité (%)"), color: RED, type: "line" }], band: { lo: "lo", hi: "hi", label: T("IC 95 %"), color: RED }, percent: true, shade: shadeOf(r.P), height: 200, digits: 1, tipSkipNull: true, xTitle: T("Période") }); Ch.xy($(`#${el.id}-b`), { data: r.rows, x: "k", xLabel: xlab, series: [{ key: "tests", label: T("Tests"), color: BLUE }, { key: "pos", label: T("Positifs"), color: RED }], shade: shadeOf(r.P), height: 180, xTitle: T("Période") }); },
    lect(r) { return [`${nf(r.tt)} ${T("tests")}, ${nf(r.tp)} ${T("positifs")} (${pc(100 * r.tp / Math.max(1, r.tt), 1)}) ${T("sur la période")}${OPT.e07lab ? ` · ${esc(OPT.e07lab)}` : ""}.`, r.rec !== null ? `${T("Positivité des 4 dernières périodes complètes")} : ${pc(r.rec, 1)}.` : "", T("Une positivité qui monte avec un volume de tests qui baisse suggère une détection insuffisante (tests ciblés sur les cas évidents)."), T("Positivité non affichée quand moins de 10 tests dans la période.")]; },
    meth: { fr: "Tests valides et résultats positifs par jour et par laboratoire (export laboratoire DHIS2), agrégés par période ; positivité = positifs / tests, IC 95 % de Wilson. Deux graphiques superposés plutôt qu’un double axe.", refs: [] } });

  /* E08 — décès communautaires vs institutionnels, par date de décès */
  reg({ id: "E08", titre: "Décès par lieu : communauté vs structure de soins", question: "Où meurent les patients, et la part des décès communautaires baisse-t-elle ?",
    calc() {
      const d0 = C.d0(), d1 = C.d1(), dead = C.base().filter(x => x.dead);
      if (!dead.some(x => x.dd)) return ins(T("Aucune date de décès disponible : relancer l’analyse après mise à jour de la base de prise en charge / lln."));
      const P = C.periods(), idx = C.periodIndex(), rows = P.map((p, i) => prow(P, i, { com: 0, inst: 0, cte: 0, inc: 0 }));
      let sansDate = 0;
      dead.forEach(x => { if (!x.dd) { sansDate++; return; } if (x.dd < d0 || x.dd > d1) return; const i = idx.get(C.periodKey(x.dd)); if (i === undefined) return; if (x.pl === 1) rows[i].cte++; else if (x.pl === 3) rows[i].inst++; else if (x.pl === 2) rows[i].com++; else rows[i].inc++; });
      rows.forEach(r => { r.n = r.com + r.inst + r.cte + r.inc; r.pcom = r.n ? +(100 * r.com / r.n).toFixed(1) : null; });
      const tot = rows.reduce((a, r) => ({ com: a.com + r.com, inst: a.inst + r.inst, cte: a.cte + r.cte, inc: a.inc + r.inc }), { com: 0, inst: 0, cte: 0, inc: 0 }), n = tot.com + tot.inst + tot.cte + tot.inc;
      if (!n) return ins(T("Aucun décès daté sur la période."));
      const rec = rows.filter(r => !r.incomplet && r.n).slice(-4), rn = rec.reduce((s, r) => s + r.n, 0), rc = rec.reduce((s, r) => s + r.com, 0);
      const lastInst = dead.filter(x => x.dd && (x.pl === 1 || x.pl === 3)).map(x => x.dd).sort().pop() || null, lag = lastInst && lastInst < H.addDays(C.completeLimit(), -7);
      return { status: lag ? "partiel" : "ok", rows, tot, n, sansDate, recent: rn ? 100 * rc / rn : null, P, lastInst, lag };
    },
    extra: () => `<div class="crb-opts"><span>${T("Affichage")}</span>${segO("e08pct", [["0", "Effectifs"], ["1", "Proportions"]])}</div>`,
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, stacked: true, percent: OPT.e08pct === "1", series: [{ key: "com", label: T("Communauté (domicile)"), color: RED }, { key: "cte", label: T("CTE"), color: BLUE }, { key: "inst", label: T("Autre structure de santé"), color: NAVY }, { key: "inc", label: T("Lieu non précisé"), color: GREY }], shade: shadeOf(r.P), height: 270, xTitle: T("Période (date du décès)"), tipExtra: row => `<div class="row"><span>n</span><b>${nf(row.n)}</b></div>` }); },
    lect(r) { return [`${nf(r.n)} ${T("décès datés sur la période")} : ${pc(100 * r.tot.com / r.n, 0)} ${T("en communauté")}, ${pc(100 * (r.tot.cte + r.tot.inst) / r.n, 0)} ${T("en structure de soins")} (${nf(r.tot.cte)} CTE, ${nf(r.tot.inst)} ${T("autre structure")}), ${pc(100 * r.tot.inc / r.n, 0)} ${T("lieu non précisé")}.`, r.recent !== null ? `${T("4 dernières périodes complètes")} : ${pc(r.recent, 0)} ${T("de décès communautaires")}.` : "", r.sansDate ? `${nf(r.sansDate)} ${T("décès sans date connue ne sont pas tracés.")}` : "", r.lag ? `<b>${T("Résultat partiel")}</b> : ${T("dernier décès en structure de soins daté du")} ${H.dfmt(r.lastInst)} ; ${T("les décès au CTE plus récents ne sont pas encore saisis (statut de sortie non renseigné dans la base de prise en charge) : la part communautaire récente est surestimée.")}` : "", T("Chaque décès communautaire est une occasion de transmission (funérailles) et un signe de détection tardive.")]; },
    meth: { fr: "Décès des cas du périmètre par date du décès (lln / base de prise en charge, sinon date de prélèvement post-mortem ou de notification) et lieu normalisé : CTE (admis, décédé au CTE), autre structure de santé, communauté (alerte décès, décès à domicile), lieu non précisé. Même classification que le menu Surveillance › Décès communautaires ; le SitRep fait foi pour les cumuls officiels.", refs: [] } });

  /* E09 — carte de chaleur territoire × temps */
  reg({ id: "E09", titre: "Carte de chaleur territoire × temps", question: "Quels territoires concentrent les cas, et quand ?",
    calc() {
      const kids = C.children(); if (!kids.length) return ins(T("Pas de territoire enfant au niveau de l’aire de santé."));
      const sel = C.sel(), P = C.periods();
      const per100k = OPT.e09mode === "p" && kids[0].level !== "aire";
      const rws = kids.map(k => { const items = sel.filter(r => k.test(r.x.c)); const v = C.countBy(items, r => r.d); const pop = per100k ? C.population(k.level, k.key) : null; return { label: k.label, key: k.key, n: items.length, pop, v: per100k ? v.map(x => pop ? +(1e5 * x / pop).toFixed(2) : null) : v }; }).filter(r => r.n > 0).sort((a, b) => b.n - a.n).slice(0, 30);
      if (!rws.length) return ins(T("Aucun cas à répartir."));
      return { status: "ok", rows: rws, cols: P, per100k, kids: kids.length, total: kids.length - rws.length };
    },
    extra: () => C.level() === "zone" ? "" : `<div class="crb-opts"><span>${T("Valeur")}</span>${segO("e09mode", [["n", "Cas"], ["p", "Cas pour 100 000"]])}</div>`,
    draw(el, r) { G.heatmap(el, { rows: r.rows, cols: r.cols, unit: r.per100k ? T("pour 100 000") : T("cas"), digits: r.per100k ? 1 : 0, legend: r.per100k ? T("incidence pour 100 000 habitants") : T("cas par période"), log: !r.per100k, onClick: row => clickTerritory(row.key) }); },
    lect(r) { const a = r.rows[0]; return [`${nf(r.rows.length)} ${T("territoires avec au moins un cas")}${r.total > 0 ? ` (${nf(r.total)} ${T("autres sans cas ou non affichés")})` : ""} ; ${T("le plus touché")} : ${esc(a.label)} (${nf(a.n)} ${T("cas")}).`, r.per100k ? T("Incidence pour 100 000 habitants (population GRID3 par zone de santé) ; territoires sans population connue en gris.") : T("Échelle de couleur logarithmique pour rendre visibles les faibles effectifs ; cliquer une ligne pour descendre dans ce territoire."), incompleteNote(r.cols)]; },
    meth: { fr: "Nombre de cas (ou incidence pour 100 000 habitants quand la population est connue) par territoire enfant et par période ; lignes triées par total décroissant, 30 territoires au plus. Hachures = période incomplète.", refs: [] } });

  /* E10 — récence */
  reg({ id: "E10", titre: "Récence du dernier cas par territoire", question: "Quels territoires sont encore actifs (21 j), en surveillance (42 j) ou silencieux ?",
    calc() {
      const kids = C.children(); if (!kids.length) return ins(T("Pas de territoire enfant au niveau de l’aire de santé."));
      const cut = C.cutoff(), base = C.base();
      const rows = kids.map(k => { const items = base.filter(x => k.test(x.c)).map(x => C.refDate(x)).filter(Boolean); if (!items.length) return null; const last = items.reduce((a, b) => a > b ? a : b); return { label: k.label, key: k.key, last, j: H.days(last, cut), n: items.length }; }).filter(Boolean).sort((a, b) => a.j - b.j || b.n - a.n);
      if (!rows.length) return ins(T("Aucun cas daté."));
      const act = rows.filter(r => r.j <= 21).length, surv = rows.filter(r => r.j > 21 && r.j <= 42).length, sil = rows.length - act - surv;
      return { status: "ok", rows: rows.slice(0, 40), act, surv, sil, total: rows.length };
    },
    draw(el, r) { G.hbarsSeuils(el, { data: r.rows, label: "label", v: "j", max: 120, xTitle: T("Jours depuis le dernier cas (au") + " " + H.dfmt(C.cutoff()) + ")", vTitle: T("Jours"), seuils: [{ v: 21, label: "21 j", color: RED }, { v: 42, label: "42 j", color: AMBER }], color: row => row.j <= 21 ? RED : row.j <= 42 ? AMBER : GREEN, fmt: row => `${nf(row.j)} j`, tip: row => `<div class="row"><span>${T("Dernier cas")}</span><b>${H.dfmt(row.last)}</b></div><div class="row"><span>${T("Cas cumulés")}</span><b>${nf(row.n)}</b></div>`, extraCols: [[T("Dernier cas"), "last"], [T("Cas cumulés"), "n"]], onClick: row => clickTerritory(row.key) }); },
    lect(r) { return [`${nf(r.act)} ${T("territoires actifs (≤ 21 j)")}, ${nf(r.surv)} ${T("en surveillance renforcée (22–42 j)")}, ${nf(r.sil)} ${T("sans cas depuis plus de 42 j")} (${T("sur")} ${nf(r.total)}).`, T("42 jours = deux périodes maximales d’incubation : seuil de fin de transmission locale (OMS)."), T("La récence dépend de la date de référence choisie : avec la date des symptômes, un cas récent peut encore être notifié.")]; },
    meth: { fr: "Jours entre la dernière date de référence observée dans chaque territoire enfant (tout le périmètre temporel du jeu de données, indépendamment de la période affichée) et la date des données. Seuils 21 et 42 jours (OMS). Barres plafonnées à 120 jours.", refs: ["WHO, Criteria for declaring the end of the Ebola outbreak (2015)"] } });

  /* E11 — incidence pour 100 000 */
  reg({ id: "E11", titre: "Incidence pour 100 000 habitants", question: "Quelle est la pression de l’épidémie rapportée à la population ?",
    calc() {
      const lvl = C.level(); if (lvl === "aire") return ins(T("Population des aires de santé non disponible : incidence calculable aux niveaux national, provincial et zone de santé."));
      const pop = C.scopePop(); if (!pop) return ins(T("Population GRID3 introuvable pour ce territoire."));
      const P = C.periods(), n = C.countBy(C.selCases(), x => C.refDate(x));
      const rows = P.map((p, i) => prow(P, i, { n: n[i], inc: +(1e5 * n[i] / pop).toFixed(3) }));
      const kids = C.children().filter(k => k.level !== "aire").map(k => ({ k, pop: C.population(k.level, k.key), items: C.sel().filter(r => k.test(r.x.c)) })).filter(k => k.pop && k.items.length).sort((a, b) => b.items.length - a.items.length).slice(0, 5);
      kids.forEach(k => { const c = C.countBy(k.items, r => r.d); rows.forEach((row, i) => row[k.k.key] = +(1e5 * c[i] / k.pop).toFixed(3)); });
      const comp = rows.filter(r => !r.incomplet), last = comp[comp.length - 1], cum = 1e5 * n.reduce((a, b) => a + b, 0) / pop;
      return { status: "ok", rows, pop, kids, last, cum, P };
    },
    draw(el, r) { const pal = [RED, GREEN, AMBER, BLUE, "#7b4fa0"]; Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, series: [{ key: "inc", label: `${esc(C.scopeName())} (${T("pour 100 000")})`, color: NAVY, type: "line", width: 2.6 }].concat(r.kids.map((k, i) => ({ key: k.k.key, label: k.k.label, color: pal[i % pal.length], type: "line", markers: false, opacity: .9 }))), shade: shadeOf(r.P), height: 280, digits: 2, xTitle: T("Période"), tipSkipNull: true }); },
    lect(r) { return [`${T("Population")} ${nf(r.pop)} ; ${T("incidence cumulée sur la période")} ${nf(r.cum, 1)} ${T("pour 100 000")}.`, r.last ? `${T("Dernière période complète")} : ${nf(r.last.inc, 2)} ${T("pour 100 000")} (${nf(r.last.n)} ${T("cas")}).` : "", r.kids.length ? `${T("Comparaison avec les")} ${nf(r.kids.length)} ${T("territoires enfants les plus touchés (population connue).")}` : "", T("Une incidence élevée dans une petite population signale un risque de saturation locale même avec peu de cas absolus.")]; },
    meth: { fr: "Cas par période ÷ population × 100 000. Population : GRID3 2025 par zone de santé (config/map_zones.json), sommée par province et pour le pays. Numérateurs et dénominateurs restent entiers : aucune moyenne de taux.", refs: ["GRID3 COD health zones 2025"] } });

  /* E12 — survie / incidence cumulée des décès */
  reg({ id: "E12", titre: "Survie depuis le début des symptômes (Aalen–Johansen)", question: "Quelle est la probabilité de décéder au fil des jours, et varie-t-elle selon les groupes ?",
    calc() {
      const cut = C.cutoff();
      const obs = C.selCases().filter(x => x.on).map(x => {
        const t0 = x.on; let t, e;
        if (x.dead && x.dd && x.dd >= t0) { t = H.days(t0, x.dd); e = 1; }
        else if (x.dead && x.dd && x.dd < t0) { t = 0; e = 1; }
        else if (x.dead) { return null; }
        else if (x.sor && ["G", "E", "T", "A", "S"].includes(x.iss) && x.sor >= t0) { t = H.days(t0, x.sor); e = 2; }
        else { t = H.days(t0, cut); e = 0; }
        return { t, e, x };
      }).filter(Boolean);
      if (obs.length < 30 || obs.filter(o => o.e === 1).length < 5) return ins(T("Au moins 30 cas datés et 5 décès datés sont nécessaires."));
      const strat = OPT.e12strat, groups = strat === "sexe" ? [["F", T("Femmes")], ["M", T("Hommes")]] : strat === "age" ? [["0-4", "0–4"], ["5-14", "5–14"], ["15-24", "15–24"], ["25-44", "25–44"], ["45-64", "45–64"], ["65+", "65+"]] : strat === "adm" ? [["1", T("Admis en CTE")], ["0", T("Non admis")]] : [["all", esc(C.scopeName())]];
      const gf = o => strat === "sexe" ? o.x.sx : strat === "age" ? o.x.ageG : strat === "adm" ? (o.x.adm ? "1" : "0") : "all";
      const pal = [NAVY, RED, GREEN, AMBER, BLUE, "#7b4fa0"];
      const curves = groups.map(([k, label], i) => { const o = obs.filter(x => gf(x) === k); if (o.length < 15) return null; const aj = C.stat.aalenJohansen(o.map(x => ({ t: x.t, e: x.e })), 60); if (!aj) return null; return { k, label, color: pal[i % pal.length], aj, n: o.length }; }).filter(Boolean);
      if (!curves.length) return ins(T("Effectifs insuffisants dans chaque strate (≥ 15 cas)."));
      const excl = C.selCases().filter(x => !x.on).length, deadNoDate = C.selCases().filter(x => x.dead && !x.dd).length;
      return { status: "ok", curves, n: obs.length, excl, deadNoDate, strat };
    },
    extra: () => `<div class="crb-opts"><span>${T("Stratifier")}</span>${segO("e12strat", [["none", "Ensemble"], ["sexe", "Sexe"], ["age", "Âge"], ["adm", "Admission"]])}</div>`,
    draw(el, r) { G.stepCurves(el, { curves: r.curves.map(c => ({ label: c.label, color: c.color, pts: c.aj.cif1, n: c.n, atRisk: c.aj.atRisk, censor: c.aj.censorTimes.filter((t, i) => i % Math.max(1, Math.floor(c.aj.censorTimes.length / 60)) === 0) })), tmax: 60, xTitle: T("Jours depuis le début des symptômes"), vTitle: T("Incidence cumulée des décès (%)"), riskTable: { times: [0, 7, 14, 21, 28, 42, 60] }, height: 300 }); },
    lect(r) { const at = (c, t) => { const p = c.aj.cif1.filter(x => x.t <= t).pop(); return p ? `${nf(100 * p.v, 1)} % (${nf(100 * p.lo, 1)}–${nf(100 * p.hi, 1)})` : "—"; }; return r.curves.map(c => `${esc(c.label)} : ${T("décès cumulés à 14 j")} ${at(c, 14)}, ${T("à 28 j")} ${at(c, 28)} ; n = ${nf(c.n)}, ${nf(c.aj.events1)} ${T("décès")}, ${nf(c.aj.events2)} ${T("sorties vivantes")}, ${nf(c.aj.censored)} ${T("censurés")}.`).concat([r.excl ? `${nf(r.excl)} ${T("cas sans date de symptômes exclus")}${r.deadNoDate ? ` ; ${nf(r.deadNoDate)} ${T("décès sans date de décès exclus")}` : ""}.` : "", T("La sortie vivante est traitée comme risque concurrent (Aalen–Johansen) : la courbe lit « part des cas décédés à J », pas une létalité conditionnelle.")]); },
    meth: { fr: "Temps depuis la date de début des symptômes (non imputée ou imputée, telle que retenue par le pipeline) jusqu’au décès (événement d’intérêt), à la sortie vivante du CTE (événement concurrent) ou à la date des données (censure). Estimateur d’Aalen–Johansen de l’incidence cumulée des décès avec IC 95 % (variance de Marubini–Valsecchi) ; tableau des sujets à risque à 0, 7, 14, 21, 28, 42 et 60 jours ; traits verticaux = censures. Les décès sans date et les cas sans date de symptômes sont exclus et comptés.", refs: ["Aalen OO, Johansen S., Scand J Stat 1978;5:141–50", "Marubini E, Valsecchi MG, Analysing survival data (1995)"] } });

  /* E13 — létalité brute et ajustée */
  reg({ id: "E13", titre: "Létalité brute et ajustée (IC 95 %)", question: "Quelle part des cas décède, une fois les issues inconnues écartées ?",
    calc() {
      const sel = C.selCases(); if (sel.length < 10) return ins(T("Au moins 10 cas requis."));
      const cfr = items => { const n = items.length, d = items.filter(x => x.dead).length, g = items.filter(x => !x.dead && ["G", "E", "T", "A", "S"].includes(x.iss)).length; const b = C.stat.wilson(d, n), a = C.stat.wilson(d, d + g); return { n, d, g, inc: n - d - g, brute: b, ajustee: d + g ? a : { p: null, lo: null, hi: null } }; };
      const all = cfr(sel);
      const P = C.periods(), idx = C.periodIndex(), per = P.map(() => []);
      C.sel().forEach(r => { const i = idx.get(C.periodKey(r.d)); if (i !== undefined) per[i].push(r.x); });
      const rows = P.map((p, i) => { const c = per[i].length >= 10 ? cfr(per[i]) : null; return prow(P, i, { n: per[i].length, d: c ? c.d : per[i].filter(x => x.dead).length, brute: c ? +(100 * c.brute.p).toFixed(1) : null, blo: c ? +(100 * c.brute.lo).toFixed(1) : null, bhi: c ? +(100 * c.brute.hi).toFixed(1) : null, aj: c && c.ajustee.p !== null ? +(100 * c.ajustee.p).toFixed(1) : null, alo: c && c.ajustee.p !== null ? +(100 * c.ajustee.lo).toFixed(1) : null, ahi: c && c.ajustee.p !== null ? +(100 * c.ajustee.hi).toFixed(1) : null }); });
      const strates = [["Femmes", x => x.sx === "F"], ["Hommes", x => x.sx === "M"]].concat(C.AGES.map(a => [a + " " + T("ans"), x => x.ageG === a])).concat([["Admis en CTE", x => !!x.adm], ["Non admis", x => !x.adm], ["Agents de santé", x => !!x.c.hcw]]).map(([lab, f]) => Object.assign({ label: lab }, cfr(sel.filter(f)))).filter(s => s.n >= 10);
      const sansMod = sel.filter(x => x.iss === "S").length;
      return { status: "ok", all, rows, strates, P, sansMod };
    },
    extra: () => `<div class="crb-opts"><span>${T("Vue")}</span>${segO("e13mode", [["periode", "Par période"], ["strates", "Par groupe"]])}</div>`,
    draw(el, r) {
      if (OPT.e13mode === "strates") { G.forest(el, { data: [{ label: T("Ensemble") + ` (n = ${nf(r.all.n)})`, v: r.all.ajustee.p === null ? null : 100 * r.all.ajustee.p, lo: r.all.ajustee.lo === null ? undefined : 100 * r.all.ajustee.lo, hi: r.all.ajustee.hi === null ? undefined : 100 * r.all.ajustee.hi, n: r.all.d + r.all.g, bold: true, color: NAVY }].concat(r.strates.map(s => ({ label: `${T(s.label)} (n = ${nf(s.n)})`, v: s.ajustee.p === null ? null : 100 * s.ajustee.p, lo: s.ajustee.lo === null ? undefined : 100 * s.ajustee.lo, hi: s.ajustee.hi === null ? undefined : 100 * s.ajustee.hi, n: s.d + s.g, color: BLUE }))), xmin: 0, xmax: 100, unit: " %", digits: 1, ref: r.all.ajustee.p === null ? null : 100 * r.all.ajustee.p, refLabel: T("ensemble"), vLabel: T("Létalité ajustée (%)"), xTitle: T("Létalité ajustée aux issues connues (%)") }); return; }
      Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, series: [{ key: "brute", label: T("Létalité brute (%)"), color: NAVY, type: "line" }, { key: "aj", label: T("Létalité ajustée (%)"), color: RED, type: "line" }], bands: [{ lo: "blo", hi: "bhi", label: T("IC 95 % brute"), color: NAVY, opacity: .1 }, { lo: "alo", hi: "ahi", label: T("IC 95 % ajustée"), color: RED, opacity: .1 }], percent: true, shade: shadeOf(r.P), height: 280, digits: 1, tipSkipNull: true, xTitle: T("Période"), tipExtra: row => `<div class="row"><span>${T("cas / décès")}</span><b>${nf(row.n)} / ${nf(row.d)}</b></div>` });
    },
    lect(r) { const a = r.all; return [`${T("Létalité brute")} : ${pc(100 * a.brute.p, 1)} (${T("IC 95 %")} ${nf(100 * a.brute.lo, 1)}–${nf(100 * a.brute.hi, 1)}) = ${nf(a.d)} ${T("décès")} / ${nf(a.n)} ${T("cas")}.`, a.ajustee.p !== null ? `${T("Létalité ajustée aux issues connues")} : ${pc(100 * a.ajustee.p, 1)} (${T("IC 95 %")} ${nf(100 * a.ajustee.lo, 1)}–${nf(100 * a.ajustee.hi, 1)}) = ${nf(a.d)} / (${nf(a.d)} + ${nf(a.g)} ${T("sortis vivants")}) ; ${nf(a.inc)} ${T("issues inconnues ou en cours")}.` : "", a.inc > a.n * .3 ? `<b>${T("Prudence")}</b> : ${T("plus de 30 % d’issues inconnues ; la létalité brute sous-estime, l’ajustée peut surestimer (sorties vivantes moins bien saisies).")}` : "", r.sansMod ? `${nf(r.sansMod)} ${T("sorties de CTE sans modalité décodée (comptées comme sorties vivantes) : vérifier le statut de sortie dans la base de prise en charge.")}` : "", T("Par période, la létalité n’est calculée qu’avec ≥ 10 cas.")]; },
    meth: { fr: "Brute = décès / cas (toutes sources de décès : alerte décès, lln, base de prise en charge). Ajustée = décès / (décès + sorties vivantes documentées), estimateur simple de Ghani et al. 2005 pour un suivi incomplet. IC 95 % de Wilson. Les issues en cours ou inconnues sont comptées et affichées.", refs: ["Ghani AC et al., AJE 2005;162:479–86"] } });

  /* E14 — prévisions en éventail */
  reg({ id: "E14", titre: "Prévision à court terme (éventail de quantiles)", question: "Combien de cas attendre dans les prochaines semaines, avec quelle incertitude ?",
    calc() {
      const gid = C.level() === "national" ? "National" : C.level() === "province" ? "P:" + F.prov : C.level() === "zone" ? "Z:" + F.zs : null;
      const PJ = (D.dynamique || {}).projections || {}, P = gid && PJ[gid];
      if (!P) return ins(`${T("Prévision calculée côté serveur pour")} : National, ${Object.keys(PJ).filter(k => k !== "National").map(k => k.replace(/^P:/, "").replace(/^Z:/, "")).join(", ")}. ${T("Choisir l’un de ces territoires (sans filtre d’âge ou de sexe).")}`);
      if (F.age || F.sx) return ins(T("La prévision n’est pas stratifiée par âge ou sexe."));
      const ci = {}; P.cols.forEach((c, i) => ci[c] = i);
      const fc = P.lignes.map(l => ({ date: l[ci.date], q025: l[ci.q025], q25: l[ci.q25], med: l[ci.mediane], q75: l[ci.q75], q975: l[ci.q975], p1: l[ci.p_au_moins_1] }));
      const obs = C.daily("on"), start = H.addDays(fc[0].date, -42), cut = C.cutoff();
      const rows = obs.filter(r => r.date >= start).map(r => ({ date: r.date, obs: r.n }));
      const byD = new Map(rows.map(r => [r.date, r])); fc.forEach(f => { let r = byD.get(f.date); if (!r) { r = { date: f.date, obs: null }; rows.push(r); } Object.assign(r, { q025: f.q025, q25: f.q25, med: f.med, q75: f.q75, q975: f.q975 }); });
      rows.sort((a, b) => a.date < b.date ? -1 : 1);
      const h7 = fc.filter(f => f.date > cut).slice(0, 7), h14 = fc.filter(f => f.date > cut).slice(0, 14), h28 = fc.filter(f => f.date > cut).slice(0, 28);
      const sum = (a, k) => a.reduce((s, f) => s + (f[k] || 0), 0);
      const pcz = ((D.prevision_courte || {}).niveaux || {})[gid === "National" ? "National" : null] || null;
      const val = D.forecast_validation || null;
      return { status: "ok", rows, iCut: rows.findIndex(r => r.date > cut), h: [["7 j", h7], ["14 j", h14], ["28 j", h28]].map(([l, a]) => ({ l, med: sum(a, "med"), lo: sum(a, "q025"), hi: sum(a, "q975"), n: a.length })), pcz, val, gid, last: fc[fc.length - 1].date };
    },
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "date", xLabel: (v, row, long) => long ? H.dfmt(v) : H.dshort(v), series: [{ key: "obs", label: T("Cas observés (date des symptômes)"), color: NAVY }, { key: "med", label: T("Médiane prévue"), color: RED, type: "line", markers: false }], bands: [{ lo: "q025", hi: "q975", label: T("IC 95 %"), color: RED, opacity: .12 }, { lo: "q25", hi: "q75", label: "IC 50 %", color: RED, opacity: .22 }], vlines: r.iCut >= 0 ? [{ i: r.iCut, label: T("aujourd’hui"), edge: true }] : [], height: 300, tipSkipNull: true, xTitle: T("Date") }); },
    extra(r) { if (!r || r.status !== "ok") return ""; return `<div class="crb-opts crb-fc">${r.h.map(h => `<span class="crb-chip"><b>${h.l}</b> ${nf(h.med)} ${T("cas")} <small>(${nf(h.lo)}–${nf(h.hi)})</small></span>`).join("")}</div>`; },
    lect(r) { const v = Array.isArray(r.val) ? r.val.filter(x => x.target === "confirmes" || x.target === "cas") : []; return [`${T("Horizon")} ${H.dfmt(r.last)} : ${r.h.map(h => `${h.l} = ${nf(h.med)} (${nf(h.lo)}–${nf(h.hi)})`).join(" ; ")}.`, T("Les 14 derniers jours observés sont incomplets (délai symptômes → notification) : l’éventail les corrige, d’où une médiane au-dessus des barres récentes."), v.length ? `${T("Rétro-validation du modèle (menu Prévisions)")} : ${v.slice(0, 3).map(x => `${esc(x.modele)} MAE ${nf(x.MAE, 1)}, couverture 95 % ${nf(x.couverture_95_pct, 0)} %`).join(" ; ")}.` : T("La rétro-validation détaillée (MAE, WIS, couverture) est dans le menu Analyses › Prévisions."), T("Toute prévision au-delà de 2–4 semaines est indicative : elle suppose des conditions de transmission inchangées.")]; },
    meth: { fr: "Éventail issu des projections calculées par le pipeline (menu Dynamique : simulation du processus de renouvellement avec Rt a posteriori et imputation des cas non encore notifiés) : quantiles 2,5 / 25 / 50 / 75 / 97,5 % par jour, horizon 30 jours, par territoire calculé (national, provinces et zones les plus touchées). Les cas observés sont par date de début des symptômes. Validation rétrospective glissante dans le menu Prévisions.", refs: ["Funk S. et al., Epidemics 2019;29:100356", "Bracher J. et al., PLoS Comput Biol 2021;17:e1008618 (WIS)"] } });

  /* E15 — besoins en lits */
  reg({ id: "E15", titre: "Occupation estimée des lits de CTE", question: "Combien de lits sont nécessaires, et la capacité suit-elle ?",
    calc() {
      const cut = C.cutoff(), d0 = C.d0(), d1 = C.d1();
      const adm = C.base().filter(x => x.adm && x.adm >= H.addDays(d0, -90) && x.adm <= d1);
      if (adm.length < 20) return ins(T("Moins de 20 admissions datées dans le périmètre."));
      const los = adm.map(x => { const end = x.sor || (x.dead ? x.dd : null); if (end && end >= x.adm) return { t: H.days(x.adm, end), e: 1 }; if (!end && !x.dead) return { t: Math.max(0, H.days(x.adm, cut)), e: 0 }; return null; }).filter(Boolean);
      const Sl = C.stat.kmSurvival(los, 60); if (!Sl) return ins(T("Durées de séjour non calculables."));
      const A = new Map(); adm.forEach(x => A.set(x.adm, (A.get(x.adm) || 0) + 1));
      const rows = []; let d = d0, g = 0;
      while (d <= d1 && g++ < 5000) { let b = 0; for (let s = 0; s <= 60; s++) { const a = A.get(H.addDays(d, -s)); if (a) b += a * Sl[s]; } rows.push({ date: d, adm: A.get(d) || 0, lits: +b.toFixed(1) }); d = H.addDays(d, 1); }
      const medLos = C.stat.median(los.filter(l => l.e).map(l => l.t));
      const H28 = H.addDays(cut, -27), cas28 = C.base().filter(x => (x.notif || x.on) >= H28).length, adm28 = adm.filter(x => x.adm >= H28).length;
      // projection 14 j : admissions futures = médiane prévue des cas × part admise (28 j), si prévision disponible
      const gid = C.level() === "national" ? "National" : C.level() === "province" ? "P:" + F.prov : C.level() === "zone" ? "Z:" + F.zs : null;
      const PJ = gid && ((D.dynamique || {}).projections || {})[gid]; let proj = [];
      if (PJ && cas28) { const ci = {}; PJ.cols.forEach((c, i) => ci[c] = i); const share = adm28 / cas28; const fut = PJ.lignes.filter(l => l[ci.date] > cut).slice(0, 14).map(l => [l[ci.date], l[ci.mediane] * share]); const A2 = new Map(A); fut.forEach(([dt, a]) => A2.set(dt, a)); proj = fut.map(([dt]) => { let b = 0; for (let s = 0; s <= 60; s++) { const a = A2.get(H.addDays(dt, -s)); if (a) b += a * Sl[s]; } return { date: dt, adm: null, lits: null, proj: +b.toFixed(1) }; }); if (rows.length) rows[rows.length - 1].proj = rows[rows.length - 1].lits; }
      const lits = C.level() === "national" ? ((D.sources || {}).sitrep || {}).historique || [] : [];
      const cap = lits.filter(h => h.lits && h.lits > 20).slice(-1)[0] || null;
      const cur = rows[rows.length - 1];
      return { status: "ok", rows: rows.concat(proj), medLos, n: adm.length, cur, cap, share: cas28 ? 100 * adm28 / cas28 : null, iCut: rows.length - 1, hasProj: proj.length > 0 };
    },
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "date", xLabel: (v, row, long) => long ? H.dfmt(v) : H.dshort(v), series: [{ key: "adm", label: T("Admissions par jour"), color: BLUE }, { key: "lits", label: T("Lits occupés (estimation)"), color: NAVY, type: "line", markers: false }].concat(r.hasProj ? [{ key: "proj", label: T("Projection 14 j"), color: RED, type: "line", dash: "5 4", markers: false }] : []), hlines: r.cap ? [{ y: r.cap.lits, label: `${T("Capacité SitRep")} (${nf(r.cap.lits)} ${T("lits")}, ${H.dshort(r.cap.date_rapport)})`, color: AMBER }] : [], vlines: r.hasProj ? [{ i: r.iCut, label: T("aujourd’hui") }] : [], height: 280, tipSkipNull: true, digits: 1, xTitle: T("Date") }); },
    lect(r) { return [`${T("Occupation estimée au")} ${H.dfmt(r.cur.date)} : ${nf(r.cur.lits)} ${T("lits")} ; ${T("durée médiane de séjour")} ${nf(r.medLos, 1)} j (n = ${nf(r.n)} ${T("admissions")}).`, r.share !== null ? `${T("Part des cas admis (28 j)")} : ${pc(r.share, 0)}.` : "", r.cap ? `${T("Capacité déclarée (SitRep)")} : ${nf(r.cap.lits)} ${T("lits")} → ${T("taux d’occupation estimé")} ${pc(100 * r.cur.lits / r.cap.lits, 0)}.` : T("Capacité en lits non disponible pour ce territoire (le SitRep ne la donne qu’au niveau national) : ajouter la capacité locale pour obtenir le taux d’occupation."), T("Les admissions des derniers jours sont incomplètes ; l’estimation récente est donc une borne basse.")]; },
    meth: { fr: "B_t = Σ_s A_{t−s} · P(DMS > s) : admissions quotidiennes A (base de prise en charge, sinon Linelist / lln) convoluées avec la survie empirique de la durée de séjour (Kaplan–Meier, séjours en cours censurés). Projection : médiane des cas prévus (E14) × part des cas admis sur 28 jours. Capacité = dernier nombre de lits lu dans le SitRep (national).", refs: ["WHO, Ebola treatment centre bed needs planning (2014)"] } });

  /* E16 — séries temporelles interrompues */
  reg({ id: "E16", titre: "Série temporelle interrompue (régression segmentée)", question: "L’incidence a-t-elle changé de niveau ou de pente après une intervention ?",
    calc() {
      const ints = (D.interventions || []).filter(it => !it.niveau || it.niveau === "National" || (it.niveau === "Province" && it.territoire === F.prov) || (it.niveau === "Zone" && it.territoire === F.zs));
      const chosen = OPT.e16id && ints.find(i => (i.id || i.libelle) === OPT.e16id);
      const date = chosen ? chosen.date : OPT.e16date;
      if (!date) return { status: "insuffisant", reason: ints.length ? T("Choisir une intervention ci-dessus.") : T("Aucune intervention datée dans config/interventions.json pour ce périmètre : saisir une date d’intervention ci-dessus (voir config/interventions.exemple.json)."), ints };
      const P = C.periods("w"), n = C.countBy(C.selCases(), x => C.refDate(x), "w");
      const rows = P.map((p, i) => ({ k: p.k, label: p.label, long: p.long, incomplet: p.incomplet, n: n[i], t: i, post: p.k >= C.periodKey(date, "w") ? 1 : 0 }));
      const comp = rows.filter(r => !r.incomplet), pre = comp.filter(r => !r.post), post = comp.filter(r => r.post);
      if (pre.length < 6 || post.length < 4) return { status: "insuffisant", reason: `${T("Au moins 6 semaines complètes avant et 4 après l’intervention sont nécessaires")} (${nf(pre.length)} / ${nf(post.length)}).`, ints, date };
      const t0 = post[0].t, X = comp.map(r => [1, r.t, r.post, r.post ? r.t - t0 : 0]), y = comp.map(r => Math.log(r.n + 1));
      const m = C.stat.ols(X, y); if (!m) return { status: "insuffisant", reason: T("Régression non estimable."), ints, date };
      rows.forEach(r => { const f = m.beta[0] + m.beta[1] * r.t + m.beta[2] * r.post + m.beta[3] * (r.post ? r.t - t0 : 0); r.fit = r.incomplet ? null : +(Math.exp(f) - 1).toFixed(2); r.cf = r.post && !r.incomplet ? +(Math.exp(m.beta[0] + m.beta[1] * r.t) - 1).toFixed(2) : null; });
      const ci = j => [Math.exp(m.beta[j] - 1.96 * m.se[j]), Math.exp(m.beta[j] + 1.96 * m.se[j])];
      return { status: "ok", rows, m, level: { v: Math.exp(m.beta[2]), ci: ci(2) }, slope: { v: Math.exp(m.beta[3]), ci: ci(3) }, pre: pre.length, post: post.length, date, ints, chosen, i0: rows.findIndex(r => r.post) };
    },
    extra(r) { const ints = (r && r.ints) || []; return `<div class="crb-opts"><span>${T("Intervention")}</span>${ints.length ? selO("e16id", [["", T("— choisir —")]].concat(ints.map(i => [i.id || i.libelle, `${i.libelle} (${H.dfmt(i.date)}${i.territoire ? ", " + i.territoire : ""})`]))) : ""}<span>${T("ou date")}</span><input type="date" data-crbo="e16date" value="${esc(OPT.e16date)}"><span class="muted">${T("Semaines complètes, date de référence choisie.")}</span></div>`; },
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, series: [{ key: "n", label: T("Cas par semaine"), color: NAVY }, { key: "fit", label: T("Modèle segmenté"), color: RED, type: "line", markers: false }, { key: "cf", label: T("Contrefactuel (tendance pré-intervention)"), color: GREY, type: "line", dash: "5 4", markers: false }], vlines: r.i0 >= 0 ? [{ i: r.i0, label: `${T("Intervention")} ${H.dshort(r.date)}`, edge: true, color: AMBER }] : [], height: 290, tipSkipNull: true, digits: 1, xTitle: T("Semaine") }); },
    lect(r) { const fmt = o => `×${nf(o.v, 2)} (${T("IC 95 %")} ${nf(o.ci[0], 2)}–${nf(o.ci[1], 2)})`; const sig = o => o.ci[0] > 1 ? T("hausse significative") : o.ci[1] < 1 ? T("baisse significative") : T("non significatif"); return [`${r.chosen ? esc(r.chosen.libelle) + " · " : ""}${T("intervention le")} ${H.dfmt(r.date)} ; ${nf(r.pre)} ${T("semaines avant")}, ${nf(r.post)} ${T("après")}.`, `${T("Changement de niveau immédiat")} : ${fmt(r.level)} → ${sig(r.level)}.`, `${T("Changement de pente hebdomadaire")} : ${fmt(r.slope)} → ${sig(r.slope)}.`, `<b>${T("Association, pas causalité")}</b> : ${T("d’autres événements concomitants (saison, autres mesures, changements de surveillance) peuvent expliquer la rupture.")}`]; },
    meth: { fr: "Régression segmentée (Bernal, Cummins & Gasparrini 2017) sur log(cas hebdomadaires + 1) : log(y) = β0 + β1·t + β2·post + β3·(t − t0)·post, moindres carrés ordinaires, IC 95 % normaux. exp(β2) = rapport de niveau immédiat, exp(β3) = rapport de pente hebdomadaire. Contrefactuel = prolongement de la tendance pré-intervention. Pas de correction d’autocorrélation : les IC sont indicatifs.", refs: ["Bernal JL, Cummins S, Gasparrini A., IJE 2017;46:348–55"] } });

  /* E17 — chaînes de transmission */
  reg({ id: "E17", titre: "Chaînes de transmission : actives, nouvelles, cas isolés", question: "La transmission se concentre-t-elle dans des chaînes connues ?",
    calc() {
      const sel = C.sel(); if (!sel.length) return ins(T("Aucun cas."));
      const P = C.periods(), rows = P.map((p, i) => prow(P, i, { lie: 0, isole: 0, actives: 0, nouvelles: 0 }));
      const idx = C.periodIndex(), first = new Map(), dates = new Map();
      C.base().forEach(x => { const d = C.refDate(x); if (!d || !x.c.ch) return; if (!first.has(x.c.ch) || d < first.get(x.c.ch)) first.set(x.c.ch, d); if (!dates.has(x.c.ch)) dates.set(x.c.ch, []); dates.get(x.c.ch).push(d); });
      sel.forEach(r => { const i = idx.get(C.periodKey(r.d)); if (i === undefined) return; if (r.x.c.ch) rows[i].lie++; else rows[i].isole++; });
      P.forEach((p, i) => { const w0 = H.addDays(p.end, -20); dates.forEach((ds, ch) => { if (ds.some(d => d >= w0 && d <= p.end)) rows[i].actives++; const f = first.get(ch); if (f >= p.start && f <= p.end) rows[i].nouvelles++; }); });
      const tot = rows.reduce((a, r) => ({ lie: a.lie + r.lie, isole: a.isole + r.isole }), { lie: 0, isole: 0 }), last = rows.filter(r => !r.incomplet).slice(-1)[0];
      return { status: "ok", rows, tot, last, chains: first.size, P };
    },
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, stacked: true, series: [{ key: "lie", label: T("Cas reliés à une chaîne"), color: NAVY }, { key: "isole", label: T("Cas sans lien documenté"), color: RED }, { key: "actives", label: T("Chaînes actives (21 j)"), color: AMBER, type: "line" }, { key: "nouvelles", label: T("Nouvelles chaînes"), color: GREEN, type: "line" }], shade: shadeOf(r.P), height: 280, xTitle: T("Période") }); },
    lect(r) { const n = r.tot.lie + r.tot.isole; return [`${nf(r.chains)} ${T("chaînes documentées dans le périmètre")} ; ${pc(100 * r.tot.lie / Math.max(1, n), 0)} ${T("des cas de la période sont reliés à une chaîne")}, ${pc(100 * r.tot.isole / Math.max(1, n), 0)} ${T("sans lien")}.`, r.last ? `${esc(r.last.long)} : ${nf(r.last.actives)} ${T("chaînes actives")}, ${nf(r.last.nouvelles)} ${T("nouvelles")}, ${nf(r.last.isole)} ${T("cas isolés")}.` : "", T("Une part croissante de cas sans lien traduit une transmission communautaire non maîtrisée ou un défaut d’investigation."), T("Chaînes reconstruites par le pipeline (contacts devenus cas + sources déclarées) : voir le menu Transmission › Chaînes.")]; },
    meth: { fr: "Chaînes = composantes connexes des liens cas source → cas secondaire (contacts suivis devenus cas et sources déclarées à l’investigation) calculées par le pipeline. Active dans une période : au moins un cas dans les 21 jours précédant sa fin ; nouvelle : premier cas de la chaîne dans la période ; cas sans lien = aucune chaîne attribuée.", refs: [] } });

  /* E18 — portrait de phase */
  reg({ id: "E18", titre: "Portrait de phase : incidence × croissance", question: "Dans quel régime se trouve l’épidémie, et dans quel sens évolue-t-elle ?",
    calc() {
      const P = C.periods("w"), n = C.countBy(C.selCases(), x => C.refDate(x), "w");
      const comp = P.map((p, i) => ({ p, n: n[i] })).filter(x => !x.p.incomplet).slice(-20);
      if (comp.length < 4) return ins(T("Au moins 4 semaines complètes nécessaires."));
      const pts = []; for (let i = 1; i < comp.length; i++) { const a = comp[i - 1].n, b = comp[i].n; if (!a) continue; pts.push({ label: comp[i].p.label, long: comp[i].p.long, x: b, y: 100 * (b / a - 1) }); }
      if (pts.length < 3) return ins(T("Trop de semaines sans cas pour une trajectoire."));
      const xs = C.stat.median(pts.map(p => p.x)), last = pts[pts.length - 1];
      const regime = last.x >= xs ? (last.y > 0 ? "Forte incidence, en hausse : critique" : "Forte incidence, en baisse : recul") : (last.y > 0 ? "Faible incidence, en hausse : émergence" : "Faible incidence, en baisse : contrôle");
      return { status: "ok", pts, xs, last, regime };
    },
    draw(el, r) { G.phase(el, { points: r.pts, xSeuil: r.xs, xTitle: T("Cas par semaine"), yTitle: T("Croissance hebdomadaire (%)") }); },
    lect(r) { return [`${T("Dernière semaine complète")} (${esc(r.last.long)}) : ${nf(r.last.x)} ${T("cas")}, ${sign(r.last.y)} % → <b>${T(r.regime)}</b>.`, `${T("Seuil d’incidence (médiane des semaines affichées)")} : ${nf(r.xs, 1)} ${T("cas/semaine")}.`, T("Lire la trajectoire : une boucle qui descend vers la gauche signe une épidémie qui se résorbe ; une remontée à droite, une reprise.")]; },
    meth: { fr: "Chaque point est une semaine complète : abscisse = cas de la semaine, ordonnée = croissance par rapport à la semaine précédente (E03). Les flèches relient les semaines successives (20 dernières). Quatre régimes délimités par la croissance nulle et la médiane de l’incidence affichée.", refs: [] } });

  /* E19 — réseau de transmission */
  reg({ id: "E19", titre: "Graphe de transmission (cas source → cas secondaire)", question: "Comment les cas sont-ils reliés entre eux ?",
    calc() {
      if (H.isPublic && !D.meta.public_parcours) return ins(T("Graphe individuel non publié dans la version publique."));
      const sel = C.sel().filter(r => r.x.c.ch); if (!sel.length) return ins(T("Aucun cas relié à une chaîne dans le périmètre et la période."));
      const byCh = new Map(); sel.forEach(r => { if (!byCh.has(r.x.c.ch)) byCh.set(r.x.c.ch, []); byCh.get(r.x.c.ch).push(r.x); });
      const top = [...byCh.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 25);
      const keep = new Set(), all = new Map(C.cases().map(x => [x.c.k, x]));
      top.forEach(([, xs]) => xs.forEach(x => keep.add(x.c.k)));
      let nodes = [], links = []; const seen = new Set();
      keep.forEach(k => { const x = all.get(k); if (!x) return; (x.c.src || []).forEach(s => { if (keep.has(s.k) || all.has(s.k)) { if (!keep.has(s.k)) { keep.add(s.k); } links.push({ source: s.k, target: k, strong: s.t === "contact" }); } }); });
      if (keep.size > 600) return ins(`${T("Trop de cas à tracer")} (${nf(keep.size)}) : ${T("restreindre la période ou le territoire.")}`);
      const pal = { "Confirmé": RED, "Probable": AMBER }; keep.forEach(k => { const x = all.get(k); if (!x || seen.has(k)) return; seen.add(k); nodes.push({ id: k, label: x.c.ini, sub: x.c.id, color: pal[x.c.cls] || GREY, sex: x.c.sexe, title: `<b>${esc(x.c.id)}</b><div>${esc(T(x.c.cls))} · ${esc([x.c.zs, x.c.as].filter(Boolean).join(" / "))}</div><div>${esc(C.baseLabel())} : ${H.dfmt(C.refDate(x) || "")}</div>${x.c.ch ? `<div>${T("Chaîne")} ${esc(x.c.ch)} · ${T("génération")} ${nf(x.c.gen)}</div>` : ""}`, ref: { type: "case", k } }); });
      return { status: "ok", nodes, links, chains: top.length, allChains: byCh.size };
    },
    draw(el, r) { Ch.forceNet(el, { nodes: r.nodes, links: r.links, height: 520, maxHeight: 760, uid: "crb19", info: `${nf(r.nodes.length)} ${T("cas")} · ${nf(r.links.length)} ${T("liens")} · ${nf(r.chains)} ${T("chaînes")} · ${T("cliquer un cas pour ouvrir son parcours")}`, onSelect: n => H.go("journey", n.id), empty: T("Aucune donnée") }); },
    lect(r) { return [`${nf(r.chains)} ${T("chaînes affichées (les plus grandes)")} ${T("sur")} ${nf(r.allChains)} ; ${nf(r.nodes.length)} ${T("cas")}, ${nf(r.links.length)} ${T("liens")} (${T("trait plein : contact suivi devenu cas ; pointillé : source déclarée")}).`, T("Les cas sources hors périmètre sont inclus pour ne pas couper les chaînes.")]; },
    meth: { fr: "Nœuds = cas confirmés / probables des chaînes du périmètre (25 plus grandes), arêtes = liens source → secondaire du pipeline (contact listé devenu cas, en trait fort ; source déclarée à l’investigation, en trait fin). Disposition par composantes connexes (charts.js). Identifiants pseudonymisés.", refs: [] } });

  /* E20 — nowcasting */
  reg({ id: "E20", titre: "Nowcasting : cas observés vs cas attendus après notification complète", question: "Combien de cas récents manquent encore à l’appel ?",
    calc() {
      const cut = C.cutoff();
      if (C.level() === "national" && !F.age && !F.sx && D.nowcast && D.nowcast.series && D.nowcast.series.length) {
        const s = D.nowcast.series.filter(r => r.date >= H.addDays(cut, -44)).map(r => ({ date: r.date, obs: r.observes, att: +r.attendus_corriges.toFixed(1), lo: r.borne_inf_95, hi: r.borne_sup_95, comp: r.completude_estimee_pct }));
        const l7 = s.slice(-7), obs7 = l7.reduce((a, r) => a + r.obs, 0), att7 = l7.reduce((a, r) => a + r.att, 0);
        return { status: "ok", rows: s, src: "serveur", obs7, att7, med: D.nowcast.delai_median_jours, p90: D.nowcast.delai_p90_jours, pcr: D.nowcast.probabilite_croissance_pct, methode: D.nowcast.methode };
      }
      const F0 = (D.dynamique || {}).completude; if (!Array.isArray(F0) || F0.length < 5) return ins(T("Courbe de complétude du délai indisponible."));
      if (F.b !== "on") return ins(T("Le nowcasting corrige la date de début des symptômes : choisir la base « Symptômes »."));
      const dl = C.daily("on").filter(r => r.date >= H.addDays(cut, -44));
      if (dl.reduce((a, r) => a + r.n, 0) < 10) return ins(T("Moins de 10 cas récents : correction non calculable."));
      const rows = dl.map(r => { const d = H.days(r.date, cut); const f = d < F0.length ? Math.max(0.02, F0[d]) : 1; const lam = r.n * (1 - f) / f; return { date: r.date, obs: r.n, att: +(r.n + lam).toFixed(1), lo: r.n + C.stat.poissonQ(.025, lam), hi: r.n + C.stat.poissonQ(.975, lam), comp: +(100 * f).toFixed(0) }; });
      const l7 = rows.slice(-7), obs7 = l7.reduce((a, r) => a + r.obs, 0), att7 = l7.reduce((a, r) => a + r.att, 0);
      return { status: "ok", rows, src: "local", obs7, att7, med: (D.dynamique.imputation || {}).delai_median_notification };
    },
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "date", xLabel: (v, row, long) => long ? H.dfmt(v) : H.dshort(v), series: [{ key: "obs", label: T("Cas observés (symptômes)"), color: NAVY }, { key: "att", label: T("Cas attendus après notification complète"), color: RED, type: "line", markers: false }], band: { lo: "lo", hi: "hi", label: T("IC 95 %"), color: RED }, height: 280, tipSkipNull: true, digits: 1, xTitle: T("Date de début des symptômes"), tipExtra: row => `<div class="row"><span>${T("complétude estimée")}</span><b>${nf(row.comp)} %</b></div>` }); },
    lect(r) { return [`${T("7 derniers jours")} : ${nf(r.obs7)} ${T("cas observés")} → ${nf(r.att7)} ${T("attendus")} (${T("soit")} ${nf(Math.max(0, r.att7 - r.obs7))} ${T("cas encore non notifiés")}).`, r.med !== undefined && r.med !== null ? `${T("Délai médian symptômes → notification")} : ${nf(r.med)} j${r.p90 ? ` (P90 ${nf(r.p90)} j)` : ""}.` : "", r.pcr !== undefined && r.pcr !== null ? `${T("Probabilité de croissance (modèle serveur)")} : ${nf(r.pcr)} %.` : "", r.src === "local" ? T("Correction par la courbe nationale de complétude du délai appliquée à ce territoire : à lire comme un ordre de grandeur.") : T("Modèle gamma–Poisson calculé par le pipeline (menu Dynamique › Nowcasting).")]; },
    meth: { fr: "Au niveau national : nowcasting gamma–Poisson du pipeline (délai empirique début des symptômes → notification, niveau récent en a priori). Aux autres niveaux : N̂_t = N_t / F(j) où F(j) est la part des cas notifiés j jours après le début des symptômes (courbe nationale de complétude), IC 95 % = quantiles de Poisson de la part manquante.", refs: ["Höhle M, an der Heiden M., Biometrics 2014;70:993–1002", "Günther F. et al., Biom J 2021;63:490–502"] } });

  /* E21 — cube espace-temps */
  reg({ id: "E21", titre: "Cube espace-temps", question: "Où et quand les vagues se sont-elles succédé ?",
    calc() {
      const kids = C.children(); if (!kids.length) return ins(T("Pas de territoire enfant au niveau de l’aire de santé."));
      const P = C.periods("w").slice(-30), sel = C.sel(), idx = new Map(P.map((p, i) => [p.k, i]));
      const rws = kids.map(k => { const items = sel.filter(r => k.test(r.x.c)); const v = new Array(P.length).fill(0); items.forEach(r => { const i = idx.get(C.periodKey(r.d, "w")); if (i !== undefined) v[i]++; }); return { label: k.label, key: k.key, n: v.reduce((a, b) => a + b, 0), v }; }).filter(r => r.n > 0).sort((a, b) => b.n - a.n).slice(0, 18);
      if (!rws.length) return ins(T("Aucun cas à répartir."));
      return { status: "ok", rows: rws, cols: P };
    },
    draw(el, r) { G.cube(el, { rows: r.rows, cols: r.cols, unit: T("cas") }); },
    lect(r) { return [`${nf(r.rows.length)} ${T("territoires × ")} ${nf(r.cols.length)} ${T("semaines (30 dernières de la période)")}.`, T("Lecture 2D équivalente, plus précise : la carte de chaleur E09 (même découpage)."), incompleteNote(r.cols)]; },
    meth: { fr: "Représentation isométrique : largeur = semaines, profondeur = territoires enfants (18 plus touchés, du plus proche au plus lointain), hauteur et couleur = cas de la semaine. Alternative 2D : E09.", refs: ["Hägerstrand T., Papers Reg Sci 1970;24:7–21"] } });

  /* E22 — Sankey du parcours patient */
  reg({ id: "E22", titre: "Parcours du patient : de l’alerte à l’issue", question: "Où le parcours se rompt-il : investigation, test, admission, issue ?",
    calc() {
      const d0 = C.d0(), d1 = C.d1();
      const all = C.cases().filter(x => C.inScope(x.c) && (!F.age || x.ageG === F.age) && (!F.sx || x.sx === F.sx) && !x.c.ext).map(x => ({ x, d: x.notif || x.on || x.c.date })).filter(r => r.d && r.d >= d0 && r.d <= d1);
      if (all.length < 10) return ins(T("Moins de 10 fiches dans le périmètre et la période."));
      const cnt = new Map(), add = (a, b) => cnt.set(a + "→" + b, (cnt.get(a + "→" + b) || 0) + 1);
      all.forEach(({ x }) => {
        const c = x.c, inv = x.inv ? "inv1" : "inv0", pr = x.prel ? "pr1" : "pr0";
        const res = c.cls === "Confirmé" ? "rConf" : c.cls === "Probable" ? "rProb" : c.cls === "Non cas" ? "rNon" : c.cls === "Suspect" ? "rSusp" : "rAtt";
        add("alerte", inv); add(inv, pr); add(pr, res);
        if (res === "rConf" || res === "rProb") {
          const pec = x.adm ? "pAdm" : (x.dead && (x.pl === 2 || x.pl === 4 || !x.pl) ? "pDcd" : "pNon");
          add(res, pec);
          const iss = x.dead ? "iD" : ["G", "E", "T", "A", "S"].includes(x.iss) ? "iG" : x.iss === "C" ? "iC" : "iInc";
          add(pec, iss);
        } else add(res, "fin");
      });
      const flows = [...cnt.entries()].map(([k, v]) => { const [from, to] = k.split("→"); return { from, to, v }; });
      const stages = [
        { label: T("Fiches"), nodes: [{ id: "alerte", label: T("Alertes / fiches"), color: NAVY }] },
        { label: T("Investigation"), nodes: [{ id: "inv1", label: T("Investiguée"), color: BLUE }, { id: "inv0", label: T("Non investiguée"), color: GREY }] },
        { label: T("Prélèvement"), nodes: [{ id: "pr1", label: T("Prélevée"), color: BLUE }, { id: "pr0", label: T("Non prélevée"), color: GREY }] },
        { label: T("Résultat"), nodes: [{ id: "rConf", label: T("Confirmé"), color: RED }, { id: "rProb", label: T("Probable"), color: AMBER }, { id: "rSusp", label: T("Suspect"), color: "#b58900" }, { id: "rAtt", label: T("En attente / non classé"), color: GREY }, { id: "rNon", label: T("Non cas"), color: GREEN }] },
        { label: T("Prise en charge"), nodes: [{ id: "pAdm", label: T("Admis en CTE"), color: BLUE }, { id: "pDcd", label: T("Décédé avant admission"), color: RED }, { id: "pNon", label: T("Non admis / inconnu"), color: GREY }, { id: "fin", label: T("Fin de parcours (non cas, attente)"), color: "#c9d1dc" }] },
        { label: T("Issue"), nodes: [{ id: "iG", label: T("Sorti vivant"), color: GREEN }, { id: "iD", label: T("Décédé"), color: RED }, { id: "iC", label: T("En cours"), color: AMBER }, { id: "iInc", label: T("Issue inconnue"), color: GREY }] },
      ];
      const n = all.length, conf = all.filter(r => r.x.conf).length, inv = all.filter(r => r.x.inv).length, prel = all.filter(r => r.x.prel).length, adm = all.filter(r => (r.x.conf || r.x.prob) && r.x.adm).length, cp = all.filter(r => r.x.conf || r.x.prob).length;
      return { status: "ok", stages, flows, n, conf, inv, prel, adm, cp };
    },
    draw(el, r) { G.sankey(el, { stages: r.stages, flows: r.flows, height: 400 }); },
    lect(r) { return [`${nf(r.n)} ${T("fiches (toutes classifications) notifiées sur la période")} : ${pc(100 * r.inv / r.n, 0)} ${T("investiguées")}, ${pc(100 * r.prel / r.n, 0)} ${T("prélevées")}, ${nf(r.conf)} ${T("confirmées")}.`, r.cp ? `${T("Parmi les cas confirmés et probables")} : ${pc(100 * r.adm / r.cp, 0)} ${T("admis en CTE")}.` : "", T("Les filtres de classification et de date de référence ne s’appliquent pas ici : le parcours part de toutes les fiches (date de notification)."), T("Un flux épais vers « décédé avant admission » ou « issue inconnue » indique une détection tardive ou un défaut de saisie des issues.")]; },
    meth: { fr: "Chaque fiche de la Linelist suit : alerte → investigation (date d’investigation) → prélèvement (date de prélèvement) → résultat (classification standardisée) → prise en charge (admission, décès avant admission, non admis) → issue (sorti vivant, décédé, en cours, inconnue). Les flux sont des effectifs exacts de fiches ; aucune fiche n’est comptée deux fois.", refs: [] } });

  /* E23 — pyramide des âges */
  reg({ id: "E23", titre: "Pyramide des âges : cas et décès par sexe", question: "Quels groupes d’âge et de sexe paient le plus lourd tribut ?",
    calc() {
      const sel = C.selCases(); if (!sel.length) return ins(T("Aucun cas."));
      const rows = C.AGES.slice().reverse().concat(["Inconnu"]).map(a => { const g = sel.filter(x => x.ageG === a); return { label: a === "Inconnu" ? T("Âge inconnu") : a + " " + T("ans"), fCas: g.filter(x => x.sx === "F").length, fDec: g.filter(x => x.sx === "F" && x.dead).length, mCas: g.filter(x => x.sx === "M").length, mDec: g.filter(x => x.sx === "M" && x.dead).length }; });
      const nf0 = sel.filter(x => x.sx === "F").length, nm = sel.filter(x => x.sx === "M").length, inc = sel.length - nf0 - nm, kids = sel.filter(x => ["0-4", "5-14"].includes(x.ageG)).length;
      const cfr = s => { const g = sel.filter(x => x.sx === s); const d = g.filter(x => x.dead).length; return g.length ? 100 * d / g.length : null; };
      return { status: "ok", rows, nf0, nm, inc, kids, cfrF: cfr("F"), cfrM: cfr("M") };
    },
    draw(el, r) { G.pyramid(el, { rows: r.rows }); },
    lect(r) { return [`${nf(r.nf0)} ${T("femmes")} (${pc(100 * r.nf0 / (r.nf0 + r.nm || 1), 0)}), ${nf(r.nm)} ${T("hommes")}${r.inc ? `, ${nf(r.inc)} ${T("sexe inconnu")}` : ""} ; ${T("enfants < 15 ans")} : ${pc(100 * r.kids / nSel(), 0)}.`, `${T("Létalité")} : ${T("femmes")} ${pc(r.cfrF, 0)}, ${T("hommes")} ${pc(r.cfrM, 0)}.`, T("Les barres foncées (décès) rapportées aux barres claires (cas) donnent la létalité par classe.")]; },
    meth: { fr: "Cas du périmètre et de la période par classe d’âge (0–4, 5–14, 15–24, 25–44, 45–64, 65 +, inconnu) et sexe ; décès (toutes sources) superposés. Âge en années révolues de la Linelist.", refs: [] } });

  /* E24 — complétude du suivi des contacts */
  reg({ id: "E24", titre: "Suivi des contacts : taux de contacts vus", question: "Les contacts sont-ils vus chaque jour, et le suivi s’améliore-t-il ?",
    calc() {
      const ft = D.followup_trend || [], prov = F.prov || "Toutes", rows0 = ft.filter(r => r.province === prov && r.date >= C.d0() && r.date <= C.d1());
      const K = C.contacts(), comp = K.map(k => Number(k.comp)).filter(v => Number.isFinite(v));
      if (!rows0.length && comp.length < 10) return ins(T("Aucune donnée de suivi des contacts pour ce périmètre."));
      const rows = rows0.map(r => ({ date: r.date, pct: r.taux_vus_pct, vus: r.contacts_vus, suivre: r.contacts_a_suivre, nouveaux: r.nouveaux_contacts }));
      const bins = [0, 25, 50, 75, 100].map((lo, i, a) => ({ label: i < a.length - 1 ? `${lo}–${a[i + 1]} %` : "100 %", n: comp.filter(v => i < a.length - 1 ? v >= lo && v < a[i + 1] : v >= 100).length }));
      const last = rows[rows.length - 1], l7 = rows.slice(-7), m7 = l7.length ? l7.reduce((s, r) => s + (r.pct || 0), 0) / l7.length : null;
      return { status: "ok", rows, bins, last, m7, prov, nK: K.length, full: comp.filter(v => v >= 100).length, nComp: comp.length };
    },
    draw(el, r) { el.innerHTML = `<div class="crb-two"><div id="${el.id}-a"></div><div id="${el.id}-b"></div></div>`; if (r.rows.length) Ch.xy($(`#${el.id}-a`), { data: r.rows, x: "date", xLabel: (v, row, long) => long ? H.dfmt(v) : H.dshort(v), series: [{ key: "pct", label: `${T("Contacts vus (%)")} · ${esc(r.prov === "Toutes" ? T("toutes provinces") : r.prov)}`, color: GREEN, type: "line" }], hlines: [{ y: 80, label: T("cible 80 %"), color: AMBER }, { y: 100, label: "", color: "--line" }], percent: true, height: 200, tipSkipNull: true, xTitle: T("Date"), tipExtra: row => `<div class="row"><span>${T("vus / à suivre")}</span><b>${nf(row.vus)} / ${nf(row.suivre)}</b></div>` }); else $(`#${el.id}-a`).innerHTML = `<div class="empty">${T("Série quotidienne disponible au niveau national et provincial seulement.")}</div>`; Ch.xy($(`#${el.id}-b`), { data: r.bins, x: "label", series: [{ key: "n", label: T("Contacts par complétude du suivi (21 j)"), color: BLUE }], height: 170, xTitle: T("Part des visites réalisées") }); },
    lect(r) { return [r.last ? `${T("Dernier jour")} (${H.dfmt(r.last.date)}) : ${pc(r.last.pct, 0)} ${T("des contacts vus")} (${nf(r.last.vus)} / ${nf(r.last.suivre)}) ; ${T("moyenne 7 j")} ${pc(r.m7, 0)}.` : "", r.nComp ? `${nf(r.nK)} ${T("contacts du périmètre")} ; ${pc(100 * r.full / r.nComp, 0)} ${T("avec un suivi complet (21 visites)")}.` : "", T("Cible opérationnelle : ≥ 80 % de contacts vus chaque jour ; les contacts non vus 3 jours de suite sont perdus de vue.")]; },
    meth: { fr: "Série quotidienne : contacts vus / contacts à suivre par province (base de suivi DHIS2, calcul du pipeline). Distribution : complétude individuelle du suivi (part des 21 visites réalisées) des contacts du périmètre.", refs: [] } });

  /* E25 — intervalle sériel */
  reg({ id: "E25", titre: "Distribution de l’intervalle sériel", question: "Combien de jours séparent les symptômes d’un cas de ceux de son cas source ?",
    calc() {
      const L = ((D.chains || {}).liens || []).filter(l => l.plausible !== false && Number.isFinite(l.intervalle_seriel_j));
      const keys = new Set(C.base().map(x => x.c.k)), loc = L.filter(l => keys.has(l.target) || keys.has(l.source));
      const use = loc.length >= 20 ? loc : L, local = loc.length >= 20;
      if (use.length < 20) return ins(T("Moins de 20 paires source → secondaire documentées."));
      const v = use.map(l => l.intervalle_seriel_j).filter(x => x >= 0 && x <= 60), hist = []; for (let t = 0; t <= 45; t++) hist.push({ j: t, n: v.filter(x => x === t).length });
      const si = C.stat.siParams(), pmf = C.stat.siPmf(si.mean, si.sd, 60); hist.forEach(h => h.fit = +(pmf[h.j] * v.length).toFixed(2));
      const mean = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, v.length - 1));
      return { status: "ok", hist, n: v.length, mean, sd, med: C.stat.median(v), q1: C.stat.quantile(v, .25), q3: C.stat.quantile(v, .75), si, local };
    },
    draw(el, r) { Ch.xy(el, { data: r.hist, x: "j", xLabel: v => String(v), series: [{ key: "n", label: T("Paires observées"), color: NAVY }, { key: "fit", label: `${T("Gamma ajustée")} (μ ${nf(r.si.mean, 1)}, σ ${nf(r.si.sd, 1)})`, color: RED, type: "line", markers: false }], height: 260, digits: 1, xTitle: T("Jours entre les débuts des symptômes") }); },
    lect(r) { return [`${nf(r.n)} ${T("paires")}${r.local ? ` (${T("périmètre")})` : ` (${T("national : trop peu de paires locales")})`} : ${T("moyenne")} ${nf(r.mean, 1)} j, ${T("écart-type")} ${nf(r.sd, 1)}, ${T("médiane")} ${nf(r.med)} (IQR ${nf(r.q1)}–${nf(r.q3)}).`, `${T("Loi utilisée pour Rt (E02)")} : gamma μ ${nf(r.si.mean, 1)} j, σ ${nf(r.si.sd, 1)} j — ${esc(r.si.source)}.`, T("Un intervalle sériel court accélère l’épidémie à Rt égal ; les paires avec intervalle négatif ou > 60 j sont exclues.")]; },
    meth: { fr: "Différence entre les dates de début des symptômes du cas secondaire et de son cas source pour les liens plausibles reconstruits par le pipeline ; histogramme et loi gamma ajustée (celle employée pour Rt).", refs: ["WHO Ebola Response Team, NEJM 2014;371:1481–95"] } });

  /* E26 — temps de doublement */
  reg({ id: "E26", titre: "Temps de doublement / de division par deux", question: "À quelle vitesse l’épidémie double-t-elle, ou se réduit-elle de moitié ?",
    calc() {
      const dl = C.daily(); if (dl.length < 28) return ins(T("Au moins 28 jours nécessaires."));
      const ma = C.movingAvg(dl.map(r => r.n), 7), cut = C.cutoff(), prov = H.addDays(cut, -7), rows = [];
      for (let i = 20; i < dl.length; i += (F.g === "d" ? 1 : 7)) { const win = ma.slice(i - 13, i + 1).filter(v => v !== null); const g = C.stat.growthRate(win); const r = g ? g.r : null; rows.push({ date: dl[i].date, r: r === null ? null : +(100 * r).toFixed(2), td: r !== null && r > 0.005 ? +Math.min(60, Math.LN2 / r).toFixed(1) : null, th: r !== null && r < -0.005 ? +Math.min(60, Math.LN2 / -r).toFixed(1) : null, prov: dl[i].date > prov }); }
      const comp = rows.filter(r => !r.prov && r.r !== null), last = comp[comp.length - 1];
      if (!last) return ins(T("Trop de jours sans cas pour ajuster une croissance."));
      return { status: "ok", rows, last };
    },
    draw(el, r) { Ch.xy(el, { data: r.rows, x: "date", xLabel: (v, row, long) => long ? H.dfmt(v) : H.dshort(v), series: [{ key: "td", label: T("Temps de doublement (j)"), color: RED, type: "points" }, { key: "th", label: T("Temps de division par deux (j)"), color: GREEN, type: "points" }], yMax: 60, height: 260, tipSkipNull: true, digits: 1, xTitle: T("Date (fenêtre de 14 jours)"), tipExtra: row => `<div class="row"><span>${T("taux de croissance / jour")}</span><b>${row.r === null ? "—" : sign(row.r) + " %"}</b></div>` }); },
    lect(r) { const l = r.last; return [l.td ? `${T("Au")} ${H.dfmt(l.date)} : ${T("doublement en")} ${nf(l.td, 1)} j (${sign(l.r)} %/j).` : l.th ? `${T("Au")} ${H.dfmt(l.date)} : ${T("division par deux en")} ${nf(l.th, 1)} j (${sign(l.r)} %/j).` : `${T("Au")} ${H.dfmt(l.date)} : ${T("plateau")} (${sign(l.r)} %/j).`, T("Valeurs plafonnées à 60 jours ; au-delà, la croissance est pratiquement nulle."), T("Les 7 derniers jours ne sont pas évalués (notification incomplète).")]; },
    meth: { fr: "Taux de croissance r par régression log-linéaire de la moyenne mobile 7 jours sur une fenêtre glissante de 14 jours (points à zéro exclus, ≥ 4 points) ; temps de doublement = ln 2 / r si r > 0,5 %/j, temps de division par deux = ln 2 / |r| si r < −0,5 %/j.", refs: [] } });

  /* E27 — complétude des données */
  reg({ id: "E27", titre: "Complétude des variables clés par période", question: "La qualité de saisie se maintient-elle ?",
    calc() {
      const P = C.periods(), sel = C.sel(); if (!sel.length) return ins(T("Aucun cas."));
      const vars = [["age", T("Âge"), x => x.ageG !== "Inconnu"], ["sexe", T("Sexe"), x => !!x.sx], ["aire", T("Aire de santé"), x => !!x.c.as], ["dds", T("Date de symptômes (non imputée)"), x => !!x.on && !x.oi], ["lab", T("Date de résultat labo"), x => !!x.lab], ["iss", T("Issue renseignée"), x => !!x.iss || x.dead]];
      const idx = C.periodIndex(), per = P.map(() => []); sel.forEach(r => { const i = idx.get(C.periodKey(r.d)); if (i !== undefined) per[i].push(r.x); });
      const rows = P.map((p, i) => { const o = prow(P, i, { n: per[i].length }); vars.forEach(([k, , f]) => o[k] = per[i].length >= 5 ? +(100 * per[i].filter(f).length / per[i].length).toFixed(1) : null); return o; });
      const tot = vars.map(([k, lab, f]) => ({ k, lab, pct: 100 * sel.filter(r => f(r.x)).length / sel.length }));
      return { status: "ok", rows, vars, tot, P };
    },
    draw(el, r) { const pal = [NAVY, BLUE, GREEN, AMBER, RED, "#7b4fa0"]; Ch.xy(el, { data: r.rows, x: "k", xLabel: xlab, series: r.vars.map((v, i) => ({ key: v[0], label: v[1], color: pal[i], type: "line", markers: false })), percent: true, shade: shadeOf(r.P), height: 270, tipSkipNull: true, digits: 1, xTitle: T("Période"), tipExtra: row => `<div class="row"><span>n</span><b>${nf(row.n)}</b></div>` }); },
    lect(r) { const worst = r.tot.slice().sort((a, b) => a.pct - b.pct)[0]; return [`${T("Sur la période")} : ${r.tot.map(t => `${t.lab} ${pc(t.pct, 0)}`).join(" · ")}.`, `${T("Variable la moins complète")} : ${worst.lab} (${pc(worst.pct, 0)}).`, T("Une complétude < 80 % fragilise les indicateurs qui en dépendent (létalité ajustée, délais, pyramide).")]; },
    meth: { fr: "Part des cas de chaque période dont la variable est renseignée (calculée dès 5 cas). Date de symptômes : seules les dates saisies comptent, pas celles imputées par le pipeline. Issue : statut de sortie connu ou décès.", refs: [] } });

  /* E28 — carte animée */
  reg({ id: "E28", titre: "Carte animée de l’incidence par zone de santé", question: "Comment la géographie de l’épidémie s’est-elle déplacée ?",
    calc() {
      if (!(D.map_zones || []).length) return ins(T("Contours des zones de santé indisponibles."));
      const P = C.periods("w"); if (!P.length) return ins(T("Aucune période."));
      let i = P.findIndex(p => p.k === OPT.e28i); if (i < 0) i = P.length - 1;
      const p = P[i], sel = C.sel();
      const byZ = new Map(); sel.forEach(r => { const k = C.periodKey(r.d, "w"); if (k === p.k) { const z = H.norm(r.x.c.zs); byZ.set(z, (byZ.get(z) || 0) + 1); } });
      const cum = new Map(); sel.forEach(r => { if (r.d <= p.end) { const z = H.norm(r.x.c.zs); cum.set(z, (cum.get(z) || 0) + 1); } });
      const feats = (D.map_zones || []).filter(f => !F.prov || H.norm(f.province) === H.norm(F.prov) || H.norm(f.province).replace(/-/g, "") === H.norm(F.prov));
      const touched = feats.filter(f => cum.has(H.norm(f.data_zone)));
      return { status: "ok", P, i, p, byZ, cum, feats: touched.length ? feats : D.map_zones, touched: new Set(touched.map(f => f.data_zone)), max: Math.max(1, ...byZ.values()) };
    },
    extra(r) { if (!r || r.status !== "ok") return ""; return `<div class="crb-opts crb-anim"><button class="btn sm" type="button" data-crbplay title="${T("Lecture")}">▶</button><input type="range" min="0" max="${r.P.length - 1}" value="${r.i}" data-crbo="e28i" data-crbrange="1"><b>${esc(r.p.long)}</b></div>`; },
    draw(el, r) { const ramp = v => v === null || v === undefined ? "#eef1f4" : v <= 0 ? "#f7f7f5" : G.ramp(Math.min(1, Math.log1p(v) / Math.log1p(r.max)), ["#fde9e7", "#f4a582", "#d6604d", "#b2182b", "#67001f"]); Ch.choropleth(el, { features: r.feats, allFeatures: D.map_zones, focus: "1", focusIf: f => r.touched.has(f.data_zone), value: f => r.byZ.get(H.norm(f.data_zone)) || 0, colorFn: ramp, digits: 0, selected: F.zs || null, labelIf: f => (r.byZ.get(H.norm(f.data_zone)) || 0) > 0, tip: (f, v) => `<b>${esc(f.data_zone)}</b><div class="row"><span>${esc(r.p.long)}</span><b>${nf(v)} ${T("cas")}</b></div><div class="row"><span>${T("cumul à cette date")}</span><b>${nf(r.cum.get(H.norm(f.data_zone)) || 0)}</b></div>`, onClick: f => { const prov = (C.provinces().find(p => H.norm(p) === H.norm(f.province).replace(/-/g, "")) || F.prov); C.set({ prov, zs: f.data_zone }); H.render(); } }); },
    lect(r) { const act = [...r.byZ.values()].filter(v => v > 0).length; return [`${esc(r.p.long)} : ${nf(act)} ${T("zones avec au moins un cas")}, ${nf([...r.byZ.values()].reduce((a, b) => a + b, 0))} ${T("cas")} ; ${nf(r.cum.size)} ${T("zones touchées à cette date")}.`, T("Faire glisser le curseur ou lancer la lecture ▶ pour suivre la propagation semaine par semaine ; cliquer une zone pour la sélectionner."), T("Couleur : cas de la semaine (échelle logarithmique) ; contour : zones déjà touchées.")]; },
    meth: { fr: "Choroplèthe des zones de santé (contours GRID3) pour une semaine choisie ; valeur = cas de la semaine selon la date de référence ; l’animation parcourt les semaines de la période.", refs: [] } });

  /* E29 — forêt par territoire */
  reg({ id: "E29", titre: "Comparaison des territoires (forêt)", question: "Quels territoires ont le Rt, la létalité ou la croissance les plus défavorables ?",
    calc() {
      const kids = C.children(); if (!kids.length) return ins(T("Pas de territoire enfant au niveau de l’aire de santé."));
      const m = OPT.e29m, cut = C.cutoff(), prov = H.addDays(cut, -7), base = C.base(), d0 = C.d0(), d1 = C.d1();
      const top = kids.map(k => ({ k, items: base.filter(x => k.test(x.c)) })).filter(k => k.items.length >= 10).sort((a, b) => b.items.length - a.items.length).slice(0, 25);
      if (!top.length) return ins(T("Aucun territoire enfant avec ≥ 10 cas."));
      const data = top.map(({ k, items }) => {
        if (m === "cfr") { const d = items.filter(x => x.dead).length, g = items.filter(x => !x.dead && ["G", "E", "T", "A", "S"].includes(x.iss)).length; const w = C.stat.wilson(d, d + g); return { label: k.label, key: k.key, v: w.p === null ? null : 100 * w.p, lo: w.lo === null ? undefined : 100 * w.lo, hi: w.hi === null ? undefined : 100 * w.hi, n: d + g, color: w.p !== null && w.lo > 50 ? RED : BLUE }; }
        if (m === "gr") { const P = C.periods("w"), n = C.countBy(items.map(x => ({ x, d: C.refDate(x) })).filter(r => r.d && r.d >= d0 && r.d <= d1), r => r.d, "w"); const comp = P.map((p, i) => ({ p, n: n[i] })).filter(x => !x.p.incomplet); const a = comp[comp.length - 2], b = comp[comp.length - 1]; if (!a || !b || !a.n) return { label: k.label, key: k.key, v: null }; const w1 = C.stat.wilson(b.n, a.n + b.n); const g = 100 * (b.n / a.n - 1); return { label: k.label, key: k.key, v: g, lo: 100 * (w1.lo / (1 - w1.lo) - 1), hi: 100 * (w1.hi / (1 - w1.hi) - 1), n: a.n + b.n, color: g > 0 ? RED : GREEN }; }
        const daily = (() => { const mm = new Map(); items.forEach(x => { const d = C.refDate(x); if (d && d >= d0 && d <= d1) mm.set(d, (mm.get(d) || 0) + 1); }); const out = []; let d = d0, g = 0; while (d <= d1 && g++ < 5000) { out.push({ date: d, n: mm.get(d) || 0 }); d = H.addDays(d, 1); } return out; })();
        const rt = C.stat.cori(daily).rows.filter(x => x.med !== null && x.date <= prov).slice(-1)[0];
        return rt ? { label: k.label, key: k.key, v: rt.med, lo: rt.lo, hi: rt.hi, n: rt.n, color: rt.lo > 1 ? RED : rt.hi < 1 ? GREEN : AMBER, note: `${T("au")} ${H.dfmt(rt.date)}` } : { label: k.label, key: k.key, v: null };
      });
      const ord = data.filter(x => x.v !== null).sort((a, b) => b.v - a.v).concat(data.filter(x => x.v === null));
      return { status: "ok", data: ord, m, worst: ord[0] };
    },
    extra: () => `<div class="crb-opts"><span>${T("Mesure")}</span>${segO("e29m", [["rt", "Rt (7 j)"], ["cfr", "Létalité ajustée"], ["gr", "Croissance hebdomadaire"]])}</div>`,
    draw(el, r) { const o = r.m === "cfr" ? { xmin: 0, xmax: 100, unit: " %", digits: 1, ref: null, vLabel: T("Létalité ajustée (%)"), xTitle: T("Létalité ajustée aux issues connues (%)") } : r.m === "gr" ? { xmin: -100, xmax: 200, unit: " %", digits: 0, ref: 0, refLabel: "0", vLabel: T("Croissance (%)"), xTitle: T("Croissance de la dernière semaine complète (%)") } : { xmin: 0, xmax: 4, digits: 2, ref: 1, refLabel: "Rt = 1", vLabel: "Rt", xTitle: T("Rt (fenêtre 7 j, au dernier jour fiable)") }; G.forest(el, Object.assign({ data: r.data, vHeader: T("Estimation (IC 95 %)") }, o)); },
    lect(r) { const w = r.worst; return [w && w.v !== null ? `${T("Territoire le plus défavorable")} : ${esc(w.label)} (${nf(w.v, r.m === "rt" ? 2 : 0)}${r.m === "rt" ? "" : " %"}${w.lo !== undefined ? `, IC ${nf(w.lo, r.m === "rt" ? 2 : 0)}–${nf(w.hi, r.m === "rt" ? 2 : 0)}` : ""}).` : "", r.m === "rt" ? `${nf(r.data.filter(x => x.v !== null && x.lo > 1).length)} ${T("territoires avec ICr entièrement > 1")}, ${nf(r.data.filter(x => x.v !== null && x.hi < 1).length)} ${T("entièrement < 1")}.` : "", T("Les intervalles larges (petits effectifs) ne permettent pas de classer finement : ne pas sur-interpréter l’ordre.")]; },
    meth: { fr: "Un intervalle par territoire enfant (≥ 10 cas, 25 au plus). Rt : méthode de Cori (E02) sur la série du territoire, au dernier jour fiable. Létalité ajustée : Wilson sur décès / (décès + sortis vivants). Croissance : dernière semaine complète vs précédente, IC dérivé de l’IC de Wilson de la part de la dernière semaine.", refs: ["Cori A. et al., AJE 2013"] } });

  /* E30 — risque d'apparition dans les territoires indemnes */
  reg({ id: "E30", titre: "Zones sans cas récent : score de risque d’apparition", question: "Quelles zones indemnes ou silencieuses sont les plus exposées ?",
    calc() {
      const Z = (D.zones_risque || {}).zones || []; if (!Z.length) return ins(T("Score de risque par zone indisponible (menu Risque › Zones à risque non calculé)."));
      const rows = Z.filter(z => (!F.prov || H.norm(z.province) === H.norm(F.prov)) && (z.jours_depuis_dernier_cas === null || z.jours_depuis_dernier_cas === undefined || z.jours_depuis_dernier_cas > 42)).map(z => ({ label: z.zone_sante, prov: z.province, score: z.score_risque || 0, cat: z.categorie, j: z.jours_depuis_dernier_cas, fact: (z.facteurs_principaux || z.explication || "").toString().slice(0, 160) })).sort((a, b) => b.score - a.score).slice(0, 25);
      if (!rows.length) return ins(T("Aucune zone sans cas récent dans ce périmètre."));
      if (F.zs) return ins(T("Analyse au niveau des zones : retirer le filtre de zone."));
      return { status: "partiel", rows, date: (D.zones_risque || {}).date };
    },
    draw(el, r) { const cc = { Rouge: RED, Orange: AMBER, Jaune: "#e0b000", Verte: GREEN, "Non touchée": GREY }; G.hbarsSeuils(el, { data: r.rows, label: "label", v: "score", max: 100, xTitle: T("Score de risque (0–100)"), vTitle: T("Score"), color: row => cc[row.cat] || BLUE, fmt: row => `${nf(row.score, 0)} · ${T(row.cat)}`, tip: row => `<div class="row"><span>${T("Province")}</span><b>${esc(row.prov)}</b></div><div class="row"><span>${T("Jours depuis le dernier cas")}</span><b>${row.j === null || row.j === undefined ? T("jamais touchée") : nf(row.j)}</b></div><div>${esc(row.fact)}</div>`, extraCols: [[T("Province"), "prov"], [T("Catégorie"), "cat"], [T("Jours depuis le dernier cas"), "j"]] }); },
    lect(r) { return [`<b>${T("Résultat partiel")}</b> : ${T("il n’existe pas de modèle spatial prédictif validé dans l’outil ; le classement repose sur le score multicritère des zones à risque (proximité de zones à forte incidence, frontières, mines, suivi des contacts, résurgence…), calculé le")} ${H.dfmt(r.date || C.cutoff())}.`, `${T("Zone la plus exposée")} : ${esc(r.rows[0].label)} (${nf(r.rows[0].score, 0)}/100, ${T(r.rows[0].cat)}).`, T("À utiliser pour prioriser la préparation (E-Vigilis, pré-positionnement), pas comme une probabilité d’apparition.")]; },
    meth: { fr: "Zones de santé du périmètre sans cas depuis plus de 42 jours ou jamais touchées, classées par le score de risque du menu Risque › Zones à risque (critères dynamiques et de contexte, pondérés). Marqué « partiel » faute de modèle prédictif validé (le cahier des charges demande dans ce cas d’afficher l’indisponibilité plutôt qu’un résultat simulé).", refs: [] } });

  /* ================= pages ================= */
  function clickTerritory(key) { const lvl = C.level(); if (lvl === "national") C.set({ prov: key }); else if (lvl === "province") C.set({ zs: key }); else C.set({ as: key }); H.render(); }
  const RES = new Map();
  const WIDE = new Set(["E19", "E21", "E22", "E28", "E09"]);   // panneaux sur toute la largeur
  function chartPanel(id) {
    const g = REG.get(id); if (!g) return "";
    const fav = FAV.includes(id);
    const tools = `<button class="btn sm crb-fav ${fav ? "on" : ""}" type="button" data-crbfav="${id}" title="${T(fav ? "Retirer des favoris" : "Ajouter aux favoris")}">${fav ? "★" : "☆"}</button><button class="btn sm" type="button" data-crbmeth="${id}" title="${T("Fiche méthodologique de ce graphique")}">${T("Méthode")}</button><button class="btn sm" type="button" data-crbfull="${id}" title="${T("Plein écran")}">⛶</button>`;
    const body = `<div class="crb-extra" id="crb-${id}-x"></div><div class="crb-status" id="crb-${id}-s"></div><div class="chart crb-chart" id="crb-${id}-c"></div><div class="interp crb-lect no-clamp" id="crb-${id}-l" hidden></div><div class="crb-meth" id="crb-${id}-m" hidden></div>`;
    return `<div class="crb-item ${WIDE.has(id) ? "crb-wide" : ""}" data-crbid="${id}" data-crbtxt="${esc(H.norm(id + " " + g.titre + " " + (g.question || "") + " " + (FAMILLE[id] || "")))}">${H.panel(g.titre, g.question, body, { tools, eyebrow: `${id} · ${FAMILLE[id] || ""}`, id: "crb-" + id, cls: "crb-panel", fold: false })}</div>`;
  }
  function pageHTML(tab) {
    C.syncFromGlobal();   // le sélecteur « Province » de l’en-tête pilote aussi les courbes
    if (!C.hasCases()) return `<div class="empty">${T("Les enregistrements des cas (partie « parcours ») ne sont pas chargés : relancer l’analyse complète.")}</div>`;
    if (tab === "crb-multi" && window.HubCourbesMulti) return window.HubCourbesMulti.html();
    let ids = PAGES[tab] || [];
    let favHtml = "";
    if (tab === "crb-syn" && FAV.length) { const favs = FAV.filter(id => REG.has(id)); if (favs.length) { favHtml = `<h2 class="crb-h">★ ${T("Favoris")}</h2><div class="grid g2 crb-grid">${favs.map(chartPanel).join("")}</div><h2 class="crb-h">${T("Vue synthétique")}</h2>`; ids = ids.filter(id => !favs.includes(id)); } }
    const sq = QUERY ? H.norm(QUERY) : "";
    if (sq) { const all = [...REG.keys()].filter(id => H.norm(id + " " + REG.get(id).titre + " " + (REG.get(id).question || "") + " " + (FAMILLE[id] || "")).includes(sq)); return filterBar() + kpiStrip() + `<h2 class="crb-h">${T("Résultats de la recherche")} « ${esc(QUERY)} » · ${nf(all.length)}</h2><div class="grid g2 crb-grid">${all.map(chartPanel).join("")}${all.length ? "" : `<div class="empty">${T("Aucun graphique ne correspond.")}</div>`}</div>`; }
    return filterBar() + kpiStrip() + favHtml + `<div class="grid g2 crb-grid">${ids.map(chartPanel).join("")}</div>` + (tab === "crb-syn" ? catalogue() : "");
  }
  function catalogue() {
    const rows = [...REG.values()].map(g => { const r = RES.get(g.id); return { id: g.id, titre: g.titre, fam: FAMILLE[g.id], etat: r ? r.status : "", tabs: TABS.filter(t => (PAGES[t.id] || []).includes(g.id)).map(t => T(t.t)).join(", ") }; });
    return H.panel("Catalogue des 30 graphiques", T("État de chaque graphique pour le périmètre courant : prêt, partiel ou données insuffisantes (la raison est affichée dans le panneau)."), `<div class="table-wrap"><table><thead><tr><th>ID</th><th>${T("Titre")}</th><th>${T("Famille")}</th><th>${T("Pages")}</th><th>${T("État")}</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${r.id}</b></td><td>${esc(T(r.titre))}</td><td>${esc(T(r.fam || ""))}</td><td class="muted">${esc(r.tabs)}</td><td><span class="crb-etat ${r.etat}">${T(r.etat === "ok" ? "prêt" : r.etat === "partiel" ? "partiel" : r.etat === "insuffisant" ? "données insuffisantes" : "non évalué")}</span></td></tr>`).join("")}</tbody></table></div>`, { fold: true, id: "crb-catalogue" });
  }
  function pageCharts() {
    if (H.S.tab === "crb-multi" && window.HubCourbesMulti) { if (window.__crbTimer) { clearInterval(window.__crbTimer); window.__crbTimer = null; } try { window.HubCourbesMulti.draw(); } catch (e) { console.error("courbes multi", e); } return; }
    document.querySelectorAll(".crb-item").forEach(it => {
      const id = it.dataset.crbid, g = REG.get(id); if (!g) return;
      const cont = $(`#crb-${id}-c`), st = $(`#crb-${id}-s`), lc = $(`#crb-${id}-l`), mt = $(`#crb-${id}-m`), ex = $(`#crb-${id}-x`);
      let r; try { r = g.calc(); } catch (e) { console.error("courbes", id, e); r = { status: "erreur", reason: String(e && e.message || e) }; }
      RES.set(id, r);
      if (g.extra) { try { ex.innerHTML = g.extra(r) || ""; } catch (e) { ex.innerHTML = ""; } }
      if (r.status === "ok" || r.status === "partiel") {
        st.innerHTML = r.status === "partiel" ? small("partiel", `⚠ ${T("Résultat partiel : voir la lecture ci-dessous.")}`) : "";
        try { g.draw(cont, r); } catch (e) { console.error("courbes draw", id, e); cont.innerHTML = `<div class="empty">${T("Erreur de tracé")} : ${esc(e.message)}</div>`; }
        try { lc.innerHTML = `<b>${T("Lecture")}</b><ul>${lect(g.lect(r))}</ul>`; lc.hidden = false; } catch (e) { lc.hidden = true; }
      } else {
        cont.innerHTML = `<div class="empty crb-ins"><b>${T(r.status === "erreur" ? "Erreur" : "Données insuffisantes")}</b><br>${r.reason || ""}</div>`;
        st.innerHTML = ""; lc.hidden = true;
      }
      mt.innerHTML = `<b>${T("Méthode")} · ${id}</b><p>${esc(H.lang() === "en" ? (g.meth.en || (window.HUB_EN_METH && window.HUB_EN_METH[id]) || g.meth.fr) : g.meth.fr)}</p>${g.meth.refs && g.meth.refs.length ? `<p class="muted">${T("Références")} : ${g.meth.refs.map(esc).join(" ; ")}</p>` : ""}<p class="muted">${T("Périmètre")} : ${scopeTxt()} · ${perTxt()} · ${T("base")} : ${T(C.baseLabel())}.</p>`;
    });
    if (window.__crbTimer) { clearInterval(window.__crbTimer); window.__crbTimer = null; }
  }

  /* ================= événements ================= */
  function rerender() { H.render(); }
  document.addEventListener("change", e => {
    const f = e.target.closest("[data-crbf]"); if (f) { C.set({ [f.dataset.crbf]: f.value }); rerender(); return; }
    const o = e.target.closest("[data-crbo]"); if (o) { if (o.dataset.crbrange) { const P = C.periods("w"); OPT.e28i = (P[+o.value] || {}).k || ""; } else { OPT[o.dataset.crbo] = o.value; if (o.dataset.crbo === "e16id") OPT.e16date = ""; if (o.dataset.crbo === "e16date") OPT.e16id = ""; } optSave(); rerender(); }
  });
  document.addEventListener("input", e => {
    if (e.target.id === "crb-search") { QUERY = e.target.value; clearTimeout(window.__crbQ); window.__crbQ = setTimeout(() => { const el = $("#crb-search"); const pos = el ? el.selectionStart : 0; rerender(); const el2 = $("#crb-search"); if (el2) { el2.focus(); el2.setSelectionRange(pos, pos); } }, 350); return; }
    const o = e.target.closest("[data-crbrange]"); if (o) { const P = C.periods("w"); const p = P[+o.value]; if (p) { OPT.e28i = p.k; optSave(); const b = o.parentElement.querySelector("b"); if (b) b.textContent = p.long; clearTimeout(window.__crbR); window.__crbR = setTimeout(() => { const g = REG.get("E28"); const r = g.calc(); RES.set("E28", r); if (r.status === "ok") { g.draw($("#crb-E28-c"), r); $("#crb-E28-l").innerHTML = `<b>${T("Lecture")}</b><ul>${lect(g.lect(r))}</ul>`; } }, 120); } }
  });
  document.addEventListener("click", e => {
    const t = e.target;
    const sb = t.closest(".seg[data-crbs] button"); if (sb) { C.set({ [sb.closest("[data-crbs]").dataset.crbs]: sb.dataset.v }); rerender(); return; }
    const ob = t.closest(".seg[data-crbo] button"); if (ob) { OPT[ob.closest("[data-crbo]").dataset.crbo] = ob.dataset.v; optSave(); rerender(); return; }
    if (t.closest("[data-crbreset]")) { C.reset(); QUERY = ""; rerender(); return; }
    if (t.closest("[data-crblink]")) { const url = location.origin + location.pathname + location.search + "#/" + H.S.tab + C.query(); (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => { t.closest("[data-crblink]").textContent = "✓ " + T("Lien copié"); }, () => { prompt(T("Adresse de cette vue"), url); }); return; }
    const fv = t.closest("[data-crbfav]"); if (fv) { const id = fv.dataset.crbfav; FAV = FAV.includes(id) ? FAV.filter(x => x !== id) : FAV.concat(id); favSave(); rerender(); return; }
    const mb = t.closest("[data-crbmeth]"); if (mb) { const m = $(`#crb-${mb.dataset.crbmeth}-m`); if (m) m.hidden = !m.hidden; return; }
    const fb = t.closest("[data-crbfull]"); if (fb) { const p = $(`#crb-${fb.dataset.crbfull}`); if (!p) return; const on = !p.classList.contains("crb-full"); document.querySelectorAll(".crb-full").forEach(x => x.classList.remove("crb-full")); document.body.classList.toggle("crb-fullscreen", on); if (on) p.classList.add("crb-full"); setTimeout(() => { Ch.rerenderAll(); p.querySelectorAll(".crb-svg").forEach(c => c.__crbDraw && c.__crbDraw()); }, 30); return; }
    if (t.closest("[data-crbplay]")) { const btn = t.closest("[data-crbplay]"); if (window.__crbTimer) { clearInterval(window.__crbTimer); window.__crbTimer = null; btn.textContent = "▶"; return; } btn.textContent = "❚❚"; window.__crbTimer = setInterval(() => { const rg = $("[data-crbrange]"); if (!rg) { clearInterval(window.__crbTimer); window.__crbTimer = null; return; } let v = +rg.value + 1; if (v > +rg.max) v = 0; rg.value = v; rg.dispatchEvent(new Event("input", { bubbles: true })); }, 900); return; }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("crb-fullscreen")) { document.querySelectorAll(".crb-full").forEach(x => x.classList.remove("crb-full")); document.body.classList.remove("crb-fullscreen"); Ch.rerenderAll(); } });

  /* ================= installation ================= */
  window.HubCourbes = {
    TABS, GROUP, PAGES, REG,
    install(h) { H = h; D = h.D; Ch = h.Ch; C.init(h); if (window.HubCourbesMulti) window.HubCourbesMulti.install({ H, C, Ch, T, OPT, optSave, segO, selO, filterBar, clickTerritory }); },
    views() { const v = {}; TABS.forEach(t => v[t.id] = [() => pageHTML(t.id), pageCharts]); return v; },
    query: () => C.query(), fromQuery: qs => C.fromQuery(qs), core: C,
    /* auto-tests (console) : vérifie le registre, les statistiques de base et le calcul de chaque graphique */
    test() {
      const out = []; const ok = (n, c, d) => out.push({ test: n, ok: !!c, detail: d || "" });
      ok("30 graphiques enregistrés", REG.size === 30, REG.size);
      ok("22 graphiques principaux E01–E22", [...Array(22).keys()].every(i => REG.has("E" + String(i + 1).padStart(2, "0"))));
      ok("9 pages", TABS.length === 9);
      const w = C.stat.wilson(5, 20); ok("Wilson 5/20", Math.abs(w.lo - 0.1118) < .002 && Math.abs(w.hi - 0.4687) < .002, `${w.lo.toFixed(4)}–${w.hi.toFixed(4)}`);
      ok("gammaP(1,1)=1−e⁻¹", Math.abs(C.stat.gammaP(1, 1) - (1 - Math.exp(-1))) < 1e-9);
      const q = C.stat.gammaQ(.5, 2, 3); ok("quantile gamma(2,3) médiane ≈ 5.03", Math.abs(q - 5.0348) < .01, q);
      const pmf = C.stat.siPmf(15.3, 9.3); ok("IS discrétisé somme à 1", Math.abs(pmf.reduce((a, b) => a + b, 0) - 1) < 1e-9);
      const flat = Array.from({ length: 60 }, (_, i) => ({ date: H.addDays("2026-06-01", i), n: 20 })); const rt = C.stat.cori(flat).rows.filter(r => r.med !== null).slice(-1)[0]; ok("Rt ≈ 1 sur incidence constante", rt && Math.abs(rt.med - 1) < .08 && rt.lo < 1 && rt.hi > 1, rt && rt.med.toFixed(3));
      const aj = C.stat.aalenJohansen([{ t: 1, e: 1 }, { t: 2, e: 0 }, { t: 3, e: 2 }, { t: 4, e: 1 }], 10); ok("Aalen–Johansen CIF décès finale = 1/4 + (3/4·1/3·... )", aj && Math.abs(aj.cif1[aj.cif1.length - 1].v - (0.25 + 0.75 * 0.5)) < 1e-9, aj && aj.cif1[aj.cif1.length - 1].v);
      const ols = C.stat.ols([[1, 0], [1, 1], [1, 2], [1, 3]], [1, 3, 5, 7]); ok("MCO pente 2", ols && Math.abs(ols.beta[1] - 2) < 1e-9);
      const levels = [{}, { prov: C.provinces()[0] }, { prov: C.provinces()[0], zs: "" }];
      const keep = Object.assign({}, F);
      levels.forEach(l => { C.reset(); C.set(l); if (l.prov && !l.zs) { const z = C.zones()[0]; if (z) C.set({ zs: z }); } REG.forEach(g => { try { const r = g.calc(); ok(`${g.id} @ ${C.scopePath()}`, ["ok", "partiel", "insuffisant"].includes(r.status), r.status + (r.reason ? " : " + r.reason : "")); } catch (e) { ok(`${g.id} @ ${C.scopePath()}`, false, String(e)); } }); });
      C.reset(); C.set(keep);
      console.table(out); const fails = out.filter(o => !o.ok); console.log(`Courbes épidémiologiques : ${out.length - fails.length}/${out.length} tests réussis`); return { total: out.length, echecs: fails };
    }
  };
})();
