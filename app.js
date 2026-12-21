/* Ebola Outbreak Analytics Hub, application (v3) */
(function () {
  "use strict";
  const D = window.DASHBOARD_DATA;
  if (window.DASHBOARD_PARTS) Object.values(window.DASHBOARD_PARTS).forEach(p => Object.assign(D, p));
  /* version des fichiers produits : une nouvelle exécution change l'adresse, le navigateur ne montre jamais une ancienne carte */
  const VQ = () => "?v=" + encodeURIComponent((D.meta && D.meta.generated_at) || "");
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const Ch = window.HubCharts, esc = Ch.esc, col = Ch.col;
  const O = window.HubOutil;
  if (!D) {
    if (O && O.SERVED) O.standalone();
    else document.getElementById("content").innerHTML = '<div class="empty">Données indisponibles : chargez les données dans l’outil (00_INTERFACE).</div>';
    return;
  }
  const PER = (D.meta && D.meta.periode) || null;   // mode période : { debut, fin }
  window.HUB_PERIOD = PER;

  /* ================= Langue ================= */
  let lang = localGet("hub-lang") || "fr";
  window.HubLang = lang;
  const T = s => lang !== "en" ? s : (window.HUB_EN && window.HUB_EN[s]) || (window.HubTr ? window.HubTr(s) : s);
  window.HubT = T;
  const nf = (v, d = 0) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v))) ? "—" : new Intl.NumberFormat(lang === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: d }).format(Number(v));
  const pc = (v, d = 1) => v === null || v === undefined ? "—" : nf(v, d) + " %";
  const dfmt = s => { if (!s) return "—"; const d = new Date(s + "T00:00:00"); return isNaN(d) ? s : d.toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", { day: "2-digit", month: "short", year: "numeric" }); };
  const dshort = s => { if (!s) return ""; const d = new Date(s + "T00:00:00"); return isNaN(d) ? s : d.toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", { day: "2-digit", month: "short" }); };
  const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  /* ---- Fenêtre temporelle (3, 7, 14, 21 derniers jours) ---- */
  const REF = () => D.meta.reference_suivi || D.meta.cutoff;
  const weekStart = str => { const d = new Date(str + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };   // lundi de la semaine
  const addDays = (str, n) => { const d = new Date(str + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const winStart = n => addDays(REF(), -(Number(n) - 1));
  const inWin = (dstr, n) => !Number(n) || (!!dstr && dstr >= winStart(n) && dstr <= (D.meta.cutoff > REF() ? D.meta.cutoff : REF()));
  const contactInWin = (x, n) => !Number(n) || [x.exp, x.v1, x.vl, x.ds, x.fin].some(d => inWin(d, n)) || (x.vu || []).some(d => inWin(d, n)) || (x.nv || []).some(d => inWin(d, n)) ||
    (x.exp && x.fin && x.exp < winStart(n) && x.fin >= winStart(n));
  const PERIODS = [["0", "Tout"], ["3", "3 j"], ["7", "7 j"], ["14", "14 j"], ["21", "21 j"]];
  const periodSeg = key => `<div class="seg" data-seg="${key}">${PERIODS.map(([v, t]) => `<button data-v="${v}" class="${S[key] === v ? "on" : ""}">${T(t)}</button>`).join("")}</div>`;
  const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  function localGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function localSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* stockage indisponible */ } }

  /* ================= Référentiels ================= */
  const STATUS = [
    { k: "Devenu confirmé", c: "--st-conf", s: "Devenu cas" }, { k: "Devenu suspect", c: "--st-susp", s: "Suspect" },
    { k: "Non vu >3 j", c: "--st-nv", s: "Non vu >3 j" }, { k: "Vu 1–3 j", c: "--st-v48", s: "Vu 1–3 j" },
    { k: "Vu ≤24 h", c: "--st-v24", s: "Vu ≤24 h" }, { k: "Suivi terminé (21 j)", c: "--st-done", s: "Terminé" },
    { k: "Suivi clôturé incomplet", c: "--st-inc", s: "Incomplet" }, { k: "Doublon", c: "--st-dup", s: "Doublon" }];
  const stColor = s => (STATUS.find(x => x.k === s) || { c: "--st-done" }).c;
  const CLS = { "Confirmé": "--st-conf", "Probable": "--s5", "Suspect": "--st-susp", "Non cas": "--st-done", "En attente / non classé": "--st-inc", "Hors Linelist": "--s7" };
  const clsColor = c => CLS[c] || "--st-inc";
  const RISK = { "Critique": "b-crit", "Élevée": "b-high", "Modérée": "b-mod", "Faible": "b-low" };
  const CONF = { "Élevée": "b-good", "Moyenne": "b-mod", "Faible": "b-high", "Faible, nom discordant": "b-crit", "Non retrouvé": "b-crit" };
  const LINKC = { "Certain": "b-crit", "Probable": "b-high", "À vérifier": "b-mod" };

  const cases = D.cases || [], contacts = D.contacts || [], idxCases = D.index_cases || [];
  const caseBy = new Map(cases.map(c => [c.k, c]));
  const contactBy = new Map(contacts.map(c => [c.k, c]));
  const byIndex = new Map(); contacts.forEach(c => { if (!byIndex.has(c.ix)) byIndex.set(c.ix, []); byIndex.get(c.ix).push(c); });
  const idxBy = new Map(idxCases.map(x => [x.index_key, x]));
  const isPublic = !!(D.meta && D.meta.public_safe);
  const pubParcours = isPublic && !!D.meta.public_parcours;   // site public avec parcours pseudonymisés (ID + initiales)
  const PARCOURS_TABS = new Set(["index", "journey", "recon"]);
  const PUBLIC_HIDDEN_GROUPS = new Set(["Admin", "PEC"]);   // menus réservés à l’outil local : jamais affichés sur le site public (2026-12-21)
  /* ---- Générations du réseau de contact tracing : 1 = cas index + ses contacts ; 2 = au moins un contact devenu cas
         ayant lui-même des contacts listés ; etc. ---- */
  const strongLink = x => x.lk && (x.lkc === "Certain" || x.lkc === "Probable") && x.st !== "Doublon";
  const NET = (() => {
    const memo = new Map();
    const info = (k, stack = new Set()) => {
      if (memo.has(k)) return memo.get(k);
      if (stack.has(k)) return { depth: 1, size: 0, cases: 0 };
      stack.add(k);
      let depth = 1, size = 0, cs = 0;
      (byIndex.get(k) || []).forEach(x => { if (x.st === "Doublon") return; size++; if (x.st === "Devenu confirmé") cs++;
        if (strongLink(x) && x.lk !== k && byIndex.has(x.lk)) { const sub = info(x.lk, stack); depth = Math.max(depth, 1 + sub.depth); size += sub.size; cs += sub.cases; } });
      stack.delete(k);
      const r = { depth, size, cases: cs }; memo.set(k, r); return r;
    };
    return { info: k => info(k), depth: k => info(k).depth };
  })();
  const genOk = (k, g) => !Number(g) || NET.depth(k) === Number(g);
  const GENS = [["0", "Toutes"], ["1", "1 génération"], ["2", "2 générations"], ["3", "3 générations"], ["4", "4 générations"]];

  /* ================= État & routage ================= */
  const S = {
    tab: "briefing", province: "Toutes", zone: "", caseKey: "", nodeSel: "", netLayout: "radial", netDepth: 2,
    curveBy: "notification", mapMetric: "cas", mapPeriod: "14", mapFocus: "1", jrPeriod: "0", dlPeriod: "0", zoneSel: "", follLevel: "zone", follZone: "Toutes",
    idxQuery: "", idxActive: false, idxConf: "Toutes", idxZone: "Toutes", chain: "", chainLayout: "time",
    lab: "Tous", labTab: "act", nowH: 30, fLevel: "National", fTerr: "National", pcT: "National", pcZ: "", fTarget: "confirmes", fH: 30, tables: {},
    ovStack: "aucun", netIcons: true, gen: "0", idxPeriod: "0", ssSet: "", ssPlace: "Tous", ssMin: "2", ssCases: true, dynG: "National", growBase: "dds", growWin: "12s", dyStack: "sexe", dyBase: "o", dyDays: "60", rtDays: "120",
    siCmp: false, rlWin: "28j", projH: "30", distK: "dds_notification", recZone: "", recSup: "0.3", recColor: "issue", recX: "onset", recIcons: true, recDoc: false, epiMin: "3", resZone: "", perfG: "National",
    rtmG: "National", rtmSet: "all", rtmDays: "120", zrCat: "Toutes", rtmMode: "zones", iclG: "National", rtzProv: "Toutes", rtzG: "National", rtzTau: "7", rtzDays: "60", opTab: "deces", opProv: "Toutes", opWin: "cumul", opZone: "Toutes", opCte: "Tous", opD1: "", opD2: "", opCls: "c", opMapK: "dec", opChamp: "Tous", iclTau: "14", pilT: "National", pilZ: "", pilA: "", jlD1: "", jlD2: "", jlBase: "exp", jlZone: "Toutes", jlSt: "Tous", zrColor: "categorie", zrLab: "score", zrSel: "", zrZone: "", zrAire: "", zrLet: false, rgPrio: "P1-P2", rgStat: "actifs", rgSel: "", gsProv: "Toutes", gsSel: "", gsNiv: "Prioritaires", gsLab: "rang", gsDate: "", pplProv: "Toutes", sitNiv: "national", apDate: "", apProv: "National", phGrp: "All", phFig: "hotspot", phFlowProv: "", trNiv: "National", trU: "", trF: "12", seU: "National", seH: "120", sgEtat: "tous", tsNiv: "Zone de santé", tsF: "12", tsZone: "", tcNiv: "Zone de santé", tcF: "12", tcZone: "", dcWin: "7"
  };
  const TABS = [
    { id: "briefing", t: "Briefing du jour", g: "Situation", i: "M4 4h16v2H4zm0 5h10v2H4zm0 5h16v2H4zm0 5h10v2H4zm12-5 2 2 4-4-1.4-1.4L18 14.2l-.6-.6z" },
    { id: "incident", t: "Incident Manager", g: "Situation", priv: true, i: "M12 2a4 4 0 0 1 4 4v1h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3V6a4 4 0 0 1 4-4zm0 2a2 2 0 0 0-2 2v1h4V6a2 2 0 0 0-2-2zm-1 7v3H8v2h3v3h2v-3h3v-2h-3v-3z" },
    { id: "pilotage", t: "Pilotage stratégique", g: "Situation", i: "M3 3h2v16h16v2H3zm4 12 4-5 3 3 5-7 1.6 1.2-6.4 9-3-3-2.6 3.4z" },
    { id: "overview", t: "Vue générale", g: "Situation", i: "M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" },
    { id: "situation", t: "Situation par province", g: "Situation", i: "M4 3h16v18H4zm3 4v2h10V7zm0 4v2h10v-2zm0 4v2h6v-2z" },
    { id: "maps", t: "Cartes pour rapport", g: "Situation", i: "M15 4 9 2 3 4v18l6-2 6 2 6-2V2zM9 4.4l6 2v13.2l-6-2z" },
    { id: "presentation", t: "Présentation", g: "Situation", i: "M3 4h18v2H3zm1 3h16v10H4zm7 11h2v3h-2zm-4 3h10v1H7zM7 14l3-4 2 2 3-4 2 6z", role: "lecteur", pub: true },
    { id: "indicateurs", t: "Indicateurs du pilier surveillance", g: "Situation", i: "M3 3h18v18H3zm2 2v4h4V5zm6 0v4h8V5zm-6 6v4h4v-4zm6 0v4h8v-4zm-6 6v2h4v-2zm6 0v2h8v-2z", role: "lecteur", pub: true },
    { id: "dynamics", t: "Dynamique de transmission", g: "Transmission", i: "M3 19h18v2H3zM4 15l4-6 4 3 5-8 3 2-6.6 10.3-4-3L6.2 16.4z" },
    { id: "chains", t: "Chaînes de transmission", g: "Transmission", i: "M7 7a3 3 0 1 1-2 5.2L10 15a3 3 0 1 1-.8 1.8L4.3 14A3 3 0 0 1 7 7zm10-4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" },
    { id: "tend-synthese", t: "Top 10 et classement", g: "Tendances", i: "M3 20h18v2H3zm2-3 4-5 4 3 6-8 1.6 1.2-7.2 9.6-4-3L6.6 18z" },
    { id: "tend-carte", t: "Carte des tendances", g: "Tendances", i: "M15 4 9 2 3 4v18l6-2 6 2 6-2V2zM9 4.4l6 2v13.2l-6-2z" },
    { id: "tendances", t: "Détail par unité et méthodes", g: "Tendances", i: "M3 20h18v2H3zm1-4 4-6 3 3 4-7 3 4 3-5 1.5 1.3-4.5 7-3-4-4 7-3-3-3.5 5.2z" },
    { id: "sei-param", t: "Paramètres et calibration", g: "Modèle", i: "M3 17h3l3-8 4 12 3-8h5v2h-3.6l-4.4 12-4-12-1.6 4H3z" },
    { id: "sei-proj", t: "Projection et scénarios", g: "Modèle", i: "M3 3h2v16h16v2H3zm4 11 4-5 4 3 6-8 1.6 1.2-7.2 9.6-4-3L8.6 16z" },
    { id: "sei-ctrl", t: "Contrôle optimal et ressources", g: "Modèle", i: "M12 2 3 7v6c0 5 4 9 9 10 5-1 9-5 9-10V7zm-1 13-3-3 1.4-1.4L11 12.2l4.6-4.6L17 9z" },
    { id: "sei-metho", t: "Méthodologie du modèle", g: "Modèle", i: "M4 3h12l4 4v14H4zm2 2v14h12V8h-3V5zm2 6h8v2H8zm0 4h8v2H8z" },
    { id: "followup", t: "Suivi des contacts", g: "Contacts", i: "M12 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm-8 19c0-4.4 3.6-8 8-8s8 3.6 8 8H4zm12.5-7.5 2 2 4-4-1.4-1.4-2.6 2.6-.6-.6z" },
    { id: "index", t: "Cas index", g: "Contacts", i: "M4 6h16v2H4zm0 5h16v2H4zm0 5h10v2H4z", priv: true },
    { id: "journey", t: "Parcours du cas", g: "Contacts", i: "M12 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm-7 18c0-3.9 3.1-7 7-7s7 3.1 7 7H5zM19 3l3 3-3 3", priv: true },
    { id: "rings", t: "Vaccination en anneau", g: "Contacts", i: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm-1 2h2v1.5h1.5v2H13V15h-2v-1.5H9.5v-2H11z" },
    { id: "signaux", t: "Centre de signaux", g: "Risque", i: "M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6V11a6 6 0 0 0-5-5.9V4h-2v1.1A6 6 0 0 0 6 11v5l-2 2v1h16v-1z" },
    { id: "territories", t: "Territoires", g: "Risque", i: "M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z" },
    { id: "riskzones", t: "Zones à risque", g: "Risque", i: "M12 2 1 21h22L12 2zm1 15h-2v2h2zm0-7h-2v5h2z" },
    { id: "spatialrisk", t: "Où l’épidémie peut arriver (risque spatial)", g: "Risque", i: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 0 1 7.7 6h-3.2l-2-3-3 6-2-3H4.3A8 8 0 0 1 12 4zm0 16a8 8 0 0 1-7.7-6h3.2l2 3 3-6 2 3h5.2A8 8 0 0 1 12 20z" },
    { id: "analysepath", t: "Aires de santé prioritaires (PATH)", g: "Risque", i: "M3 4h18v3H3zm0 5h18v2H3zm0 4h18v2H3zm0 4h12v2H3zm14 0h4v2h-4z" },
    { id: "pathcalc", t: "Hotspots PATH (calcul automatique)", g: "Risque", i: "M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-2-6 1-10zM4 20h16v2H4z" },
    { id: "alerts", t: "Surveillance des alertes", g: "Surveillance", i: "M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6V11a6 6 0 0 0-5-5.9V4h-2v1.1A6 6 0 0 0 6 11v5l-2 2v1h16v-1z" },
    { id: "eds", t: "Décès et EDS", g: "Surveillance", i: "M10 2h4v6h6v4h-6v10h-4V12H4V8h6z" },
    { id: "decescom", t: "Décès communautaires", g: "Surveillance", i: "M12 2 3 7v6c0 5 4 9 9 10 5-1 9-5 9-10V7zm-1 5h2v4h4v2h-4v4h-2v-4H7v-2h4z" },
    { id: "clinic", t: "Symptômes et clinique", g: "Surveillance", i: "M12 21l-1.5-1.3C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.5 11.2z" },
    { id: "labs", t: "Laboratoires", g: "Surveillance", alias: ["lab2"], i: "M9 2h6v2h-1v5l5 9a2 2 0 0 1-2 3H7a2 2 0 0 1-2-3l5-9V4H9z" },
    { id: "ppl", t: "Personnel de santé (PPL)", g: "Surveillance", i: "M10 2h4v4h4v4h-4v4h-4v-4H6V6h4zM4 18h16v3H4z" },
    { id: "pec", t: "Prise en charge, vaccination, expositions", g: "PEC", i: "M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-2 10h-4v4h-2v-4H7v-2h4V7h2v4h4z" },
    { id: "ops", t: "Opérations par zone (EDS, CTE, swabs, PPL)", g: "PEC", i: "M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm13 0h2v3h3v2h-3v3h-2v-3h-3v-2h3z" },
    { id: "rtm", t: "Rt par zone de santé", g: "Analyses", i: "M3 19h18v2H3zM3 12h4l3-7 4 14 3-7h4v2h-3l-4 9-4-14-2 5H3z" },
    { id: "recon", t: "Qui a contaminé qui (reconstruction)", g: "Analyses", i: "M4 5h4v4H4zm12 0h4v4h-4zM10 15h4v4h-4zM6 9v2h4v4h2v-4h4V9h-2v2H8V9z", priv: true },
    { id: "children", t: "Enfants (0–18 ans)", g: "Analyses", i: "M12 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm-4 8h8l-1 6h-1v6h-4v-6H9z" },
    { id: "nowcast", t: "Cas non encore notifiés (nowcasting)", g: "Analyses", i: "M3 17l6-6 4 4 8-8v4h2V3h-8v2h4l-6 6-4-4-8 8z" },
    { id: "forecast", t: "Combien de cas demain (prévisions)", g: "Analyses", i: "M3 20h18v2H3zm2-3l4-5 4 3 6-8 1.6 1.2-7.2 9.6-4-3L6.6 18z" },
    { id: "vaccycles", t: "Devenus cas : contacts, vaccinés, récurrents", g: "Analyses", i: "M7 2h10v2h-2v3.1l4.6 4.6-1.4 1.4L17 12l-6 6H8v-3l6-6-1.1-1.2 1.4-1.4L13 7.1V4h-2v3H9V4H7zm-3 18h16v2H4z" },
    { id: "quality", t: "Qualité des données", g: "Admin", i: "M12 2 3 6v6c0 5 4 9 9 10 5-1 9-5 9-10V6zm-1 13-3-3 1.4-1.4L11 12.2l4.6-4.6L17 9z" },
    { id: "upload", t: "Charger les données", g: "Admin", i: "M5 20h14v-2H5zm7-16-5 5h3v6h4V9h3z", priv: true, role: "analyste" },
    { id: "comptes", t: "Admin : comptes et accès", g: "Admin", i: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5z", priv: true, role: "admin" },
    { id: "publication", t: "Publication en ligne", g: "Admin", i: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-3a15 15 0 0 0-1.3-3.9A8 8 0 0 1 18.9 8zM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.5 1.1-2.8 1.9-4zM4.3 14a8 8 0 0 1 0-4h3.4a16 16 0 0 0 0 4zm.8 2h3a15 15 0 0 0 1.3 3.9A8 8 0 0 1 5.1 16zm3-8h-3a8 8 0 0 1 4.3-3.9A15 15 0 0 0 8.1 8zM12 20c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.5-1.1 2.8-1.9 4zm2.3-6H9.7a14 14 0 0 1 0-4h4.6a14 14 0 0 1 0 4zm.3 5.9a15 15 0 0 0 1.3-3.9h3a8 8 0 0 1-4.3 3.9zm1.7-5.9a16 16 0 0 0 0-4h3.4a8 8 0 0 1 0 4z", priv: true, role: "admin" },
    ...((window.HubCourbes && window.HubCourbes.TABS) || []),   // menu « Courbes épidémiologiques » (courbes.js, 2026-12-21)
  ].filter(t => !(isPublic && PUBLIC_HIDDEN_GROUPS.has(t.g))).filter(t => !(isPublic && t.priv && !(pubParcours && PARCOURS_TABS.has(t.id))))
   .filter(t => !t.role || !O || !(window.HUB_USER) || O.can(t.role));

  function readHash() {
    const raw = decodeURIComponent(location.hash.replace(/^#\/?/, "")), qi = raw.indexOf("?");
    const h = (qi < 0 ? raw : raw.slice(0, qi)).split("/");
    if (qi >= 0 && h[0].startsWith("crb-") && window.HubCourbes) window.HubCourbes.fromQuery(raw.slice(qi + 1));   // filtres du menu Courbes
    if (h[0] === "lab2") { S.tab = "labs"; S.labTab = "ct"; return; }   // ancien menu « Laboratoire (Ct, délais) », fusionné dans Laboratoires
    if (h[0] && TABS.some(t => t.id === h[0])) S.tab = h[0];
    if (S.tab === "journey" && h[1]) S.caseKey = h[1];
    if (S.tab === "chains" && h[1]) S.chain = h[1];
  }
  function go(tab, param) {
    if (isPublic && !TABS.some(t => t.id === tab) && tab !== "briefing") tab = "briefing";   // vue absente du site public (menus Admin / PEC) : retour à l’accueil
    S.tab = tab;
    if (tab === "journey" && param !== undefined) { S.caseKey = param; S.nodeSel = ""; }
    if (tab === "chains" && param !== undefined) S.chain = param;
    const h = "#/" + tab + (param ? "/" + encodeURIComponent(param) : "") + (tab.startsWith("crb-") && window.HubCourbes ? window.HubCourbes.query() : "");
    if (location.hash !== h) history.pushState(null, "", h);
    render(); window.scrollTo({ top: 0 });
  }
  addEventListener("popstate", () => { readHash(); render(); });

  /* ================= Filtres ================= */
  const inProv = x => S.province === "Toutes" || (x.province || x.prov) === S.province;
  const zones = () => (D.zones || []).filter(inProv);
  const areas = () => (D.areas || []).filter(inProv);

  /* ================= Petits composants HTML ================= */
  const FOLD_RE = /^(Détail|Validation|Méthode|Règles|Critères|Repères|Paramètres|Pourquoi ce modèle|Fiabilité|Contrôle|Support des liens)/;
  function panel(title, sub, body, opts = {}) {
    const fold = opts.fold === true || (opts.fold !== false && FOLD_RE.test(title));
    const help = (opts.help || (typeof GLOSS !== "undefined" && GLOSS[title])) ? `<button class="btn sm help-btn" type="button" data-help="${esc(title)}" title="${T("Qu’est-ce que c’est ?")}">ⓘ</button>` : "";
    const tools = help + (opts.tools || "") + (opts.png ? `<button class="btn sm" data-png="${esc(opts.png)}" title="${T("Télécharger PNG")}">⤓ PNG</button>` : "") + (opts.csv ? `<button class="btn sm" data-csv="${esc(opts.csv)}" title="${T("Exporter CSV")}">⤓ CSV</button>` : "") + (fold ? `<button class="btn sm fold-btn" type="button" data-fold>${T("Afficher")} ▾</button>` : "");
    return `<section class="panel ${opts.cls || ""} ${fold ? "folded" : ""}" ${opts.id ? `id="${opts.id}"` : ""}><div class="panel-head"><div>${opts.eyebrow ? `<div class="eyebrow">${T(opts.eyebrow)}</div>` : ""}<h2>${T(title)}</h2>${sub ? `<p>${sub}</p>` : ""}</div><div class="panel-tools">${tools}</div></div>${body}</section>`;
  }
  function kpi(label, value, note, o = {}) {
    return `<div class="kpi ${o.cls || ""} ${o.go ? "clickable" : ""}" ${o.go ? `data-go="${o.go}"` : ""}><div class="label">${o.color ? `<i class="dot" style="background:${col(o.color)}"></i>` : ""}${T(label)}</div><div class="value">${value}</div>${note ? `<div class="note">${note}</div>` : ""}${o.meter !== undefined && o.meter !== null ? `<div class="meter"><i style="width:${Math.max(0, Math.min(100, o.meter))}%;background:${col(o.meterColor || "--brand-2")}"></i></div>` : ""}</div>`;
  }
  /* bloc de progression (taux global) : grand pourcentage, barre dégradée avec repère de la cible, encadré d'état (ok / warn / ko) */
  function progression(label, pct, o = {}) {
    const v = pct === null || pct === undefined || !isFinite(pct) ? null : Math.max(0, Math.min(100, pct));
    const etat = v === null || o.cible === undefined ? "" : v >= o.cible ? "ok" : (o.seuil !== undefined && v < o.seuil) ? "ko" : "warn";
    const ICO = { ok: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>', ko: '<path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>', warn: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', nd: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>' };
    const enc = o.encadre || (etat === "ok" ? [T("Cible atteinte"), `${T("Au niveau ou au-dessus de la cible de")} ${nf(o.cible)} %`] : etat === "ko" ? [T("Nettement sous la cible"), `${T("Cible")} : ${nf(o.cible)} % · ${T("à renforcer en priorité")}`] : etat ? [T("Sous la cible"), `${T("Cible")} : ${nf(o.cible)} %`] : [T("Non disponible"), T("Aucune donnée pour ce taux à cette date")]);
    return `<section class="progression ${etat}"><div class="prog-chiffre"><span class="prog-label">${T(label)}</span><b>${v === null ? "—" : pc(v, o.dec === undefined ? 0 : o.dec)}</b>${o.sous ? `<span class="prog-sous">${o.sous}</span>` : ""}</div>
      <div>${o.titre ? `<div class="prog-titre">${o.titre}</div>` : ""}<div class="prog-barre"><i style="width:${v === null ? 0 : v}%"></i>${o.cible !== undefined ? `<span class="cible" style="left:${o.cible}%" title="${T("Cible")} ${nf(o.cible)} %"></span>` : ""}</div>${o.texte ? `<p>${o.texte}</p>` : ""}</div>
      <div class="prog-encadre ${etat}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[etat || "nd"]}</svg><div><b>${enc[0]}</b><span>${enc[1]}</span></div></div></section>`;
  }
  /* menu déroulant « Télécharger le rapport » : une entrée par fichier avec sa vignette de format (PDF, DOCX, XLSX, PPTX) ;
     items : { href, nom (download), fmt, titre, sous, blank (nouvel onglet), go (page de l'outil) } */
  function menuRapport(items, libelle = "Télécharger le rapport", o = {}) {
    const it = (items || []).filter(Boolean);
    if (!it.length) return "";
    return `<details class="menu-rapport ${o.cls || ""}"><summary class="btn ${o.btn === undefined ? "primary" : o.btn}">⤓ ${T(libelle)} <span class="chevron"></span></summary><div class="menu-rapport-liste">${it.map(x =>
      `<a href="${x.href}" ${x.go ? `data-go="${x.go}"` : x.blank ? 'target="_blank" rel="noopener"' : `download="${esc(x.nom || "")}"`}><span class="fmt ${x.fmt}">${x.fmt.toUpperCase()}</span><div><b>${x.titre}</b>${x.sous ? `<small>${x.sous}</small>` : ""}</div></a>`).join("")}</div></details>`;
  }
  const badge = (text, cls = "", dot) => `<span class="badge ${cls}">${dot ? `<i style="background:${col(dot)}"></i>` : ""}${esc(T(text))}</span>`;
  const statusBadge = s => badge(s, "", stColor(s));
  function stackbar(counts, total) {
    total = total || STATUS.reduce((s, x) => s + (counts[x.k] || 0), 0);
    if (!total) return `<div class="stackbar"></div>`;
    return `<div class="stackbar" title="${STATUS.filter(x => counts[x.k]).map(x => `${T(x.k)} : ${counts[x.k]}`).join(" · ")}">${STATUS.filter(x => counts[x.k]).map(x => `<i style="width:${100 * counts[x.k] / total}%;background:${col(x.c)}"></i>`).join("")}</div>`;
  }
  function hbars(rows, label, value, o = {}) {
    const a = [...rows].filter(r => Number(r[value]) > 0).sort((x, y) => Number(y[value]) - Number(x[value])).slice(0, o.limit || 12);
    if (!a.length) return `<div class="empty">${T("Aucune donnée")}</div>`;
    const m = Math.max(...a.map(r => Number(r[value])));
    return `<div class="hbars">${a.map(r => `<div class="hbar ${o.click ? "clickable" : ""}" ${o.click ? `data-${o.click}="${esc(r[label])}"` : ""}><span title="${esc(r[label])}">${esc(T(r[label]))}</span><div class="track"><i style="width:${Math.max(1, 100 * Number(r[value]) / m)}%;background:${col(typeof o.color === "function" ? o.color(r) : (o.color || "--s1"))}"></i></div><b>${o.pct ? pc(r[value], 1) : nf(r[value], o.d || 0)}</b></div>`).join("")}</div>`;
  }
  function legend(items) { return `<div class="legend">${items.map(x => `<span><i class="${x.round ? "round" : ""}" style="background:${col(x.c)}"></i>${esc(T(x.t))}${x.n !== undefined ? ` <b>${nf(x.n)}</b>` : ""}</span>`).join("")}</div>`; }

  /* ---- Table triable ---- */
  const TABLES = {};
  function table(id, rows, cols, o = {}) {
    const st = S.tables[id] || (S.tables[id] = { sort: o.sort || null, dir: o.dir || -1, limit: o.limit || 60, q: "" });
    let r = rows;
    if (st.q) { const q = norm(st.q); r = r.filter(x => cols.some(c => norm(typeof c.v === "function" ? c.txt?.(x) ?? "" : x[c.k]).includes(q)) || norm(o.searchText ? o.searchText(x) : "").includes(q)); }
    if (st.sort) { const c = cols.find(c => c.k === st.sort); if (c) { const f = c.sortv || (x => x[c.k]); r = [...r].sort((a, b) => { const va = f(a), vb = f(b); if (va === vb) return 0; if (va === null || va === undefined || va === "") return 1; if (vb === null || vb === undefined || vb === "") return -1; return (typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb))) * st.dir; }); } }
    TABLES[id] = { rows: r, cols };
    const shown = r.slice(0, st.limit);
    const head = cols.map(c => `<th class="${c.num ? "num" : ""} ${c.wrap ? "wrap" : ""}" data-sort="${id}|${c.k}">${esc(T(c.t))}${st.sort === c.k ? `<span class="arrow">${st.dir > 0 ? "▲" : "▼"}</span>` : ""}</th>`).join("");
    const body = shown.map(x => `<tr class="${o.rowClick ? "clickable" : ""} ${o.selected && o.selected(x) ? "selected" : ""}" ${o.rowClick ? `data-row="${id}|${esc(o.rowKey(x))}"` : ""}>${cols.map(c => `<td class="${c.num ? "num" : ""} ${c.wrap ? "wrap" : ""}">${c.v ? c.v(x) : (c.num ? nf(x[c.k], c.d || 0) : esc(T(x[c.k] ?? "—")))}</td>`).join("")}</tr>`).join("");
    const bar = o.search !== false ? `<div class="table-bar"><input type="search" data-tsearch="${id}" placeholder="${T("Filtrer le tableau…")}" value="${esc(st.q)}"><span class="count">${nf(r.length)} ${T("lignes")}</span></div>` : "";
    return `${bar}<div class="table-wrap" style="${o.maxh ? `max-height:${o.maxh}px` : ""}"><table><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${cols.length}" class="muted">${T("Aucune ligne")}</td></tr>`}</tbody></table></div>${r.length > shown.length ? `<button class="btn sm more" data-more="${id}">${T("Afficher plus")} (${nf(r.length - shown.length)})</button>` : ""}`;
  }
  function toCSV(id) {
    const t = TABLES[id]; if (!t) return;
    const strip = h => String(h ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const lines = [t.cols.map(c => T(c.t)).join(";")].concat(t.rows.map(x => t.cols.map(c => `"${strip(c.csv ? c.csv(x) : c.v ? c.v(x) : x[c.k]).replace(/"/g, '""')}"`).join(";")));
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = id + "_" + (D.meta.cutoff || "") + ".csv"; a.click();
  }

  /* ================= VUE GÉNÉRALE ================= */
  function overview() {
    const k = D.kpis, r = D.riposte || {}, p = D.period14, s = D.sources.sitrep || {};
    const stale = s.perime && !PER ? "alert" : "", srcNote = PER ? `${T("Période")} · ${T("source Linelist")}` : s.perime ? `<b style="color:${col("--critical")}">⚠ ${T("SitRep à mettre à jour")}</b>` : `${T("Cumul · source SitRep")}${s.date_sitrep ? " · " + dfmt(s.date_sitrep) : ""}`;
    const sitRows = Object.entries(s.labels || {}).filter(([kk]) => (s.indicateurs || {})[kk] !== null && (s.indicateurs || {})[kk] !== undefined);
    const alerts = buildAlerts();
    const zs = zones().filter(z => z.confirmes_14j > 0 || z.contacts_actifs > 0).sort((a, b) => b.confirmes_14j - a.confirmes_14j || b.contacts_actifs - a.contacts_actifs);
    /* classification « Zones à risque » (grille de la riposte : Rouge / Orange / Jaune / Verte), la même que la page Zones à risque et les cartes */
    const zrBy = new Map((zrData().zones || []).map(z => [norm(z.zone_sante), z])), zrOf = x => zrBy.get(norm(x.zone_sante));
    const zrBadge = x => { const z = zrOf(x); return z && z.categorie ? `<span class="badge" title="${T("Score")} ${nf(z.score_risque, 0)} · ${esc(T(z.explication || ""))}"><i style="background:${ZCOL[z.categorie]}"></i>${esc(T(z.categorie))}</span>` : "—"; };
    const fromPdf = !PER && s.source_pdf;
    const plus = v => v === null || v === undefined ? "" : ` · <b>+${nf(v)}</b> ${T("en 24 h")}`;
    /* Province choisie : les tuiles et la courbe suivent le filtre (Linelist + suivi des contacts) ; les chiffres SitRep restent nationaux */
    const prov = S.province !== "Toutes" ? (D.provinces || []).find(x => x.province === S.province) : null;
    const ft = prov ? (D.followup_trend || []).filter(x => x.province === prov.province && x.contacts_a_suivre > 0 && x.date <= D.meta.cutoff).slice(-1)[0] : null;   // dernier jour complet (le jour de référence est encore en cours)
    const provTiles = prov ? `
    <div class="notice">${T("Province")} : <b>${esc(prov.province)}</b> · ${T("chiffres de la Linelist et du suivi des contacts ; les chiffres officiels du SitRep ne sont disponibles qu’au niveau national")}</div>
    <div class="grid g6">
      ${kpi("Cas confirmés", nf(prov.confirmes), T("Cumul · source Linelist"), { color: "--st-conf" })}
      ${kpi("Décès confirmés", nf(prov.deces_confirmes), T("Cumul · source Linelist"), { color: "--critical" })}
      ${kpi("Létalité", pc(prov.confirmes ? 100 * prov.deces_confirmes / prov.confirmes : null), T("Décès confirmés / cas confirmés"), { color: "--ink-2" })}
      ${kpi("Confirmés sur 14 jours", nf(prov.confirmes_14j), `${dshort(p.start)} → ${dshort(p.end)}`)}
      ${kpi("Contacts en suivi actif", nf(prov.contacts_actifs), T("Fenêtre de 21 jours ouverte"), {})}
      ${kpi("Contacts non vus >3 j", nf(prov.contacts_non_vus), T("À rechercher en priorité"), { cls: prov.contacts_non_vus > 0 ? "alert" : "good" })}
    </div>` : "";
    const sitTiles = fromPdf ? `
    <div class="sitrep-head"><span class="sitrep-badge">SitRep N° ${esc(String(s.numero || "—"))}</span> ${T("Chiffres officiels nationaux, rapport du")} <b>${dfmt(s.date_sitrep)}</b>${s.date_publication ? `, ${T("publié le")} ${dfmt(s.date_publication)}` : ""} · <span class="muted">${esc(s.source_pdf)}</span>${(s.avertissements || []).length ? ` · <b style="color:${col("--critical")}">⚠ ${esc(s.avertissements.join(" ; "))}</b>` : ""}</div>
    <div class="grid g5">
      ${kpi("Cumul des cas", nf(k.confirmes), `${T("Cas confirmés")}${plus(s.nouveaux_cas_24h)}`, { color: "--st-conf" })}
      ${kpi("Cumul des décès confirmés", nf(k.deces_confirmes), `${T("Décès")}${plus(s.deces_24h)}`, { color: "--critical" })}
      ${kpi("Létalité", pc(k.letalite_pct), T("Décès confirmés / cas confirmés"), { color: "--ink-2" })}
      ${kpi("Patients en isolement / CTE", k.isolement === null || k.isolement === undefined ? "N/C" : nf(k.isolement), T("Fin de journée, toutes provinces"), { color: "--s1" })}
      ${kpi("Cumul des guéris", k.gueris === null ? "N/C" : nf(k.gueris), T("Sorties guéries cumulées"), { color: "--good" })}
    </div>` : `
    <div class="grid g4">
      ${kpi("Cas confirmés", nf(k.confirmes), srcNote, { color: "--st-conf", cls: stale })}
      ${kpi("Décès", nf(k.deces_confirmes), srcNote, { color: "--critical", cls: stale })}
      ${kpi("Guéris", k.gueris === null ? "N/C" : nf(k.gueris), srcNote, { color: "--good", cls: stale })}
      ${kpi("Létalité", pc(k.letalite_pct), stale ? srcNote : T("Décès / confirmés"), { color: "--ink-2", cls: stale })}
    </div>`;
    /* bloc de progression du taux de suivi des contacts (SitRep au national, Linelist pour une province ou une période) */
    const tsv = prov ? (ft ? ft.taux_vus_pct : null) : fromPdf ? k.suivi_contacts_pct : r.pct_contacts_vus_24h;
    const tsCible = prov || fromPdf ? 95 : 80;
    const tsSous = prov ? (ft ? `${nf(ft.contacts_vus)} / ${nf(ft.contacts_a_suivre)} ${T("vus")} · ${dshort(ft.date)}` : "") : fromPdf ? (s.contacts_a_suivre ? `${nf(s.contacts_vus)} / ${nf(s.contacts_a_suivre)} ${T("vus (du jour)")}` : T("Du jour · SitRep")) : `${nf(r.contacts_vus_24h)} / ${nf(r.contacts_actifs)} · ${dshort(r.date_reference_suivi)}`;
    const progSuivi = progression("Taux de suivi des contacts", tsv, { cible: tsCible, seuil: tsCible - 15, dec: 1, sous: tsSous,
      titre: prov ? `${T("Province")} : ${esc(prov.province)} · ${T("contacts vus / contacts à suivre")}` : T(fromPdf ? "Contacts vus / contacts à suivre, chiffres officiels du SitRep" : "Contacts vus ≤ 24 h / contacts en suivi actif (Linelist)"),
      texte: `${T("Cible")} : ${nf(tsCible)} %` });
    return `${sourceLine()}${prov ? provTiles : sitTiles}${progSuivi}
    ${prov ? `<div class="grid g2">
      ${kpi("Nouveaux cas connus comme contacts", pc(r.pct_nouveaux_cas_connus_contacts), `${T("National")} · ${T("Confirmés 14 j déjà listés comme contacts")}`, { cls: r.pct_nouveaux_cas_connus_contacts < 50 ? "alert" : "good", meter: r.pct_nouveaux_cas_connus_contacts, meterColor: r.pct_nouveaux_cas_connus_contacts < 50 ? "--critical" : "--good", go: "chains" })}
      ${kpi("Contacts vus ≤24 h", pc(r.pct_contacts_vus_24h), `${T("National")} · ${nf(r.contacts_vus_24h)} / ${nf(r.contacts_actifs)} · ${dshort(r.date_reference_suivi)}`, { cls: r.pct_contacts_vus_24h < 80 ? "alert" : "good", meter: r.pct_contacts_vus_24h, meterColor: r.pct_contacts_vus_24h < 80 ? "--critical" : "--good" })}
    </div>` : `<div class="grid g5">
      ${kpi("Confirmés sur 14 jours", nf(p.confirmes), `${dshort(p.start)} → ${dshort(p.end)} · ${nf(p.deces_confirmes)} ${T("décès")}`)}
      ${kpi("Nouveaux cas connus comme contacts", pc(r.pct_nouveaux_cas_connus_contacts), T("Confirmés 14 j déjà listés comme contacts"), { cls: r.pct_nouveaux_cas_connus_contacts < 50 ? "alert" : "good", meter: r.pct_nouveaux_cas_connus_contacts, meterColor: r.pct_nouveaux_cas_connus_contacts < 50 ? "--critical" : "--good", go: "chains" })}
      ${kpi("Contacts en suivi actif", nf(r.contacts_actifs), `${T("Fenêtre de 21 jours ouverte")} · ${nf(r.cas_index_suivi_en_cours)} ${T("cas index")}`, {})}
      ${kpi("Contacts vus ≤24 h", pc(r.pct_contacts_vus_24h), `${nf(r.contacts_vus_24h)} / ${nf(r.contacts_actifs)} · ${dshort(r.date_reference_suivi)}`, { cls: r.pct_contacts_vus_24h < 80 ? "alert" : "good", meter: r.pct_contacts_vus_24h, meterColor: r.pct_contacts_vus_24h < 80 ? "--critical" : "--good" })}
      ${kpi("Contacts non vus >3 j", nf(r.contacts_non_vus_48h), T("À rechercher en priorité"), { cls: r.contacts_non_vus_48h > 0 ? "alert" : "good" })}
    </div>`}
    <div class="grid g21">
      ${panel("Courbe épidémique hebdomadaire", T("Cas confirmés par semaine (lundi) et décès confirmés, semaine en cours exclue car incomplète") + (prov ? ` · ${T("Province")} : ${esc(prov.province)} (${T("Linelist")})` : ""), `<div id="c-epi"></div>`, { png: "courbe_epidemique", tools: `<div class="seg" data-seg="curveBy"><button data-v="notification" class="${S.curveBy === "notification" ? "on" : ""}">${T("Notification")}</button><button data-v="dds" class="${S.curveBy === "dds" ? "on" : ""}">${T("Début des symptômes")}</button></div><div class="seg" data-seg="ovStack"><button data-v="aucun" class="${S.ovStack === "aucun" ? "on" : ""}">${T("Total")}</button><button data-v="sexe" class="${S.ovStack === "sexe" ? "on" : ""}">${T("Par sexe")}</button><button data-v="age" class="${S.ovStack === "age" ? "on" : ""}">${T("Par âge")}</button><button data-v="prov" class="${S.ovStack === "prov" ? "on" : ""}">${T("Par province")}</button></div>` })}
      ${panel("Points d’attention", T("Générés automatiquement à partir des données du jour"), `<div class="alerts">${alerts.map(a => `<div class="alert-item ${a.lvl}"><span class="ic">${a.lvl === "crit" ? "!" : a.lvl === "warn" ? "!" : a.lvl === "good" ? "✓" : "i"}</span><div>${a.html}</div></div>`).join("")}</div>`)}
    </div>
    <div class="grid g21">
      ${panel("Zones de santé, 14 derniers jours", `${T("Cliquer une ligne pour ouvrir la zone")} · ${T("Catégorie et score (0-100) de la grille Zones à risque")}`, table("ov-zones", zs, [
        { k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" },
        { k: "confirmes_14j", t: "Confirmés 14 j", num: true }, { k: "deces_14j", t: "Décès 14 j", num: true },
        { k: "pct_nouveaux_cas_connus_contacts", t: "% connus contacts", num: true, v: x => x.pct_nouveaux_cas_connus_contacts === null ? "—" : pc(x.pct_nouveaux_cas_connus_contacts, 0) },
        { k: "contacts_actifs", t: "Contacts actifs", num: true }, { k: "contacts_non_vus", t: "Non vus >3 j", num: true },
        { k: "categorie_zr", t: "Catégorie", v: zrBadge, csv: x => { const z = zrOf(x); return z && z.categorie ? `${z.categorie} (${nf(z.score_risque, 0)})` : ""; }, sortv: x => { const z = zrOf(x); return z && z.categorie ? (ZORD.length - ZORD.indexOf(z.categorie)) * 1000 + (z.score_risque || 0) : null; } }],
        { sort: "confirmes_14j", rowClick: true, rowKey: x => x.zone_sante, limit: 15, maxh: 420 }), { csv: "ov-zones", tools: `<button class="btn sm" data-go="riskzones" title="${T("Ouvrir la page Zones à risque (grille de la riposte)")}">${T("Zones à risque")}</button>` })}
      ${panel("Pyramide des âges", T("Cas confirmés par sexe et groupe d’âge"), pyramid())}
    </div>
    <div class="grid g2">
      ${panel("Délais opérationnels", T("Médiane hebdomadaire en jours, cas confirmés"), `<div class="flex small muted" style="margin-bottom:6px">${[["dds_notification", "DDS → notification"], ["dds_prelevement", "DDS → prélèvement"], ["prelevement_resultat", "Prélèvement → résultat"], ["dds_admission", "DDS → admission"]].map(([k, t]) => `<span class="badge">${T(t)} : <b>&nbsp;${nf(D.delays?.[k], 1)} j</b></span>`).join("")}</div><div id="c-delays"></div>`, { png: "delais" })}
      ${PER ? panel("Source des chiffres clés", "", `<div class="notice">${T("En mode période, les chiffres clés sont calculés à partir de la Linelist (cas notifiés pendant la période). Le SitRep, qui donne des cumuls à la date du jour, est utilisé seulement pour la vue complète.")}</div>`) : fromPdf ? sitrepProvPanel() : panel("Source officielle des chiffres clés", esc(s.methode || ""), `${s.image ? `<img src="${esc(s.image)}" alt="SitRep" style="max-width:100%;max-height:300px;border-radius:8px;display:block;margin:auto">` : `<div class="empty">${T("Image SitRep non disponible")}</div>`}${sitRows.length ? `<table style="margin-top:10px"><tbody>${sitRows.map(([kk, lb]) => `<tr><td>${esc(T(lb))}</td><td class="num"><b>${kk.endsWith("_pct") ? pc(s.indicateurs[kk]) : nf(s.indicateurs[kk])}</b></td></tr>`).join("")}</tbody></table>` : ""}<div class="notice ${s.perime ? "crit" : s.validation_requise ? "warn" : ""}">${s.perime ? `<b>${T("L’image SitRep a changé mais les chiffres n’ont pas été mis à jour.")}</b> ${T("Lancez 05_METTRE_A_JOUR_SITREP (saisie guidée) ou installez Tesseract OCR, puis relancez l’actualisation.")}` : s.validation_requise ? T("Chiffres issus du fichier de validation manuelle : vérifier avant diffusion.") : T("Cohérence arithmétique OCR validée.")} ${T("Toutes les autres analyses proviennent des fichiers Linelist et Contact tracing.")}</div>`)}
    </div>
    ${fromPdf ? sitrepExtraPanels() : ""}
    ${perfPanel()}`;
  }
  /* ---- SitRep PDF : provinces, évolution, concordance avec la Linelist ---- */
  function sitrepProvPanel() {
    const s = D.sources.sitrep || {}, pil = Object.fromEntries((s.provinces_piliers || []).map(x => [x.province, x]));
    const rows = (s.provinces || []).map(p => ({ ...p, ...(pil[p.province] || {}) }));
    return panel("SitRep : situation par province", `${T("Tableau 1 et texte des piliers du SitRep N°")} ${esc(String(s.numero || ""))}, ${T("lus automatiquement")}`, table("sr-prov", rows, [
      { k: "province", t: "Province" }, { k: "nouveaux_24h", t: "Nouv. 24 h", num: true }, { k: "cas", t: "Cas cumulés", num: true }, { k: "deces", t: "Décès", num: true },
      { k: "letalite_pct", t: "Létalité", v: x => pc(x.letalite_pct, 1) }, { k: "zs_touchees", t: "ZS touchées", v: x => `${nf(x.zs_touchees)}/${nf(x.zs_total)}${x.zs_actives !== null && x.zs_actives !== undefined ? ` · ${nf(x.zs_actives)} ${T("actives")}` : ""}`, sortv: x => x.zs_touchees },
      { k: "suivi_contacts_pct", t: "Suivi contacts", v: x => x.suivi_contacts_pct === undefined || x.suivi_contacts_pct === null ? (x.contacts_nd ? "ND" : "—") : `${pc(x.suivi_contacts_pct, 1)} <span class="muted small">(${nf(x.contacts_vus)}/${nf(x.contacts_a_suivre)})</span>`, sortv: x => x.suivi_contacts_pct },
      { k: "isolement", t: "Patients aux lits", num: true, v: x => x.pec_lits !== undefined ? `${nf(x.pec_lits)}${x.pec_confirmes !== undefined ? ` <span class="muted small">(${nf(x.pec_confirmes)} ${T("conf.")})</span>` : ""}` : nf(x.isolement), sortv: x => x.pec_lits ?? x.isolement },
      { k: "eds_non_realises_24h", t: "EDS non réalisés 24 h", num: true }, { k: "corps_swabes_24h", t: "Corps swabés 24 h", num: true }],
      { search: false, sort: "cas" }), { csv: "sr-prov" });
  }
  /* piliers du SitRep par province (prise en charge, EDS, laboratoire, vaccination), lus dans le texte du SitRep */
  function sitrepPiliersPanel() {
    const s = D.sources.sitrep || {}, pil = s.provinces_piliers || [];
    if (!pil.some(x => x.pec_lits !== undefined || x.eds_realises_24h !== undefined || x.lab_echantillons_24h !== undefined || x.vaccines_cumul !== undefined)) return "";
    const ordre = Object.fromEntries((s.provinces || []).map((p, i) => [p.province, i]));
    const rows = pil.slice().sort((a, b) => (ordre[a.province] ?? 99) - (ordre[b.province] ?? 99));
    const n = (v, suf = "") => v === undefined || v === null ? "—" : nf(v) + suf;
    const lab = s.lab_24h, dj = [s.nouveaux_cas_24h !== null && s.nouveaux_cas_24h !== undefined ? `${nf(s.nouveaux_cas_24h)} ${T("nouveaux cas")}` : "", s.deces_24h !== null && s.deces_24h !== undefined ? `${nf(s.deces_24h)} ${T("décès")}${s.deces_communautaires_24h !== undefined && s.deces_communautaires_24h !== null ? ` (${nf(s.deces_communautaires_24h)} ${T("communautaires")}, ${nf(s.deces_cte_24h)} ${T("intra-CTE")})` : ""}` : "", lab ? `${nf(lab.echantillons)} ${T("échantillons analysés")}, ${nf(lab.positifs)} ${T("positifs")} (${pc(lab.positivite_pct, 1)})` : "", s.resume ? `${nf(s.resume.zs_touchees)}/${nf(s.resume.zs_total)} ${T("ZS touchées")}${s.resume.aires_touchees ? `, ${nf(s.resume.aires_touchees)} ${T("aires de santé")}` : ""}` : ""].filter(Boolean).join(" · ");
    return panel("SitRep : piliers par province", `${T("Prise en charge, EDS, laboratoire et vaccination des dernières 24 h, lus dans le texte du SitRep N°")} ${esc(String(s.numero || ""))} ${T("du")} ${dfmt(s.date_sitrep)}${dj ? ` · ${T("situation du jour")} : ${dj}` : ""}`, table("sr-pil", rows, [
      { k: "province", t: "Province" },
      { k: "pec_lits", t: "Patients aux lits", v: x => x.pec_lits === undefined ? "—" : `<b>${nf(x.pec_lits)}</b>${x.pec_confirmes !== undefined ? ` <span class="muted small">${nf(x.pec_confirmes)} ${T("conf.")}${x.pec_suspects !== undefined ? ` · ${nf(x.pec_suspects)} ${T("susp.")}` : ""}</span>` : ""}`, sortv: x => x.pec_lits },
      { k: "pec_occupation_pct", t: "Occupation des lits", v: x => x.pec_occupation_pct === undefined ? "—" : `<b style="color:${col(x.pec_occupation_pct >= 85 ? "--critical" : x.pec_occupation_pct >= 60 ? "--warn" : "--good")}">${pc(x.pec_occupation_pct, 0)}</b>`, sortv: x => x.pec_occupation_pct },
      { k: "pec_admissions_24h", t: "Admissions 24 h", v: x => n(x.pec_admissions_24h), sortv: x => x.pec_admissions_24h }, { k: "pec_critiques", t: "Cas critiques", v: x => n(x.pec_critiques), sortv: x => x.pec_critiques }, { k: "pec_gueris_cumul", t: "Guéris (cumul)", v: x => n(x.pec_gueris_cumul), sortv: x => x.pec_gueris_cumul },
      { k: "eds_realises_24h", t: "EDS 24 h", v: x => x.eds_realises_24h === undefined && x.eds_attendus_24h === undefined ? "—" : `${n(x.eds_realises_24h)}${x.eds_attendus_24h !== undefined ? ` / ${nf(x.eds_attendus_24h)} ${T("alertes")}` : ""}${x.eds_non_realises_24h ? ` <b style="color:${col("--critical")}">(${nf(x.eds_non_realises_24h)} ${T("non réalisés")})</b>` : ""}`, sortv: x => x.eds_non_realises_24h },
      { k: "corps_swabes_24h", t: "Corps swabés", v: x => n(x.corps_swabes_24h), sortv: x => x.corps_swabes_24h },
      { k: "lab_echantillons_24h", t: "Laboratoire 24 h", v: x => x.lab_echantillons_24h === undefined ? "—" : `${nf(x.lab_echantillons_24h)} ${T("éch.")}${x.lab_positifs_24h !== undefined ? ` · <b>${nf(x.lab_positifs_24h)}</b> ${T("positifs")}` : ""}`, sortv: x => x.lab_echantillons_24h },
      { k: "vaccines_cumul", t: "Vaccinés (cumul)", v: x => x.vaccines_cumul === undefined ? "—" : `${nf(x.vaccines_cumul)}${x.couverture_vaccinale_pct !== undefined ? ` <span class="muted small">(${pc(x.couverture_vaccinale_pct, 0)})</span>` : ""}`, sortv: x => x.vaccines_cumul }],
      { search: false, sort: null }), { csv: "sr-pil" });
  }
  function sitrepExtraPanels() {
    const s = D.sources.sitrep || {}, h = s.historique || [], conc = D.sitrep_concordance || [];
    const hist = h.length >= 2 ? panel("Évolution selon les SitRep déposés", `${h.length} ${T("SitRep lus")} (${dfmt(h[0].date_rapport)} → ${dfmt(h[h.length - 1].date_rapport)})`, `<div class="grid g2"><div id="c-sr-cum"></div><div id="c-sr-suivi"></div><div id="c-sr-jour"></div><div id="c-sr-lits"></div></div>`, { png: "evolution_sitrep" })
      : `<div class="notice small">${T("Déposez chaque jour le SitRep PDF (SitRep_MVEBDB_n°_jj_mm_aaaa.pdf) dans data/ : l’outil reconstitue l’évolution des chiffres officiels à partir de tous les SitRep déposés.")}</div>`;
    const big = conc.filter(x => Math.abs(x.ecart_cas) >= 5).length;
    return `${sitrepPiliersPanel()}${hist}${conc.length ? panel("Concordance SitRep / Linelist par zone de santé", `${T("Cas et décès cumulés du tableau 2 du SitRep comparés à la Linelist ; écart = SitRep − Linelist")}, ${nf(big)} ${T("zone(s) avec un écart d’au moins 5 cas")}`, table("sr-conc", conc, [
      { k: "province", t: "Province" }, { k: "zone_sante", t: "Zone de santé" }, { k: "cas_sitrep", t: "Cas SitRep", num: true }, { k: "cas_linelist", t: "Cas Linelist", num: true },
      { k: "ecart_cas", t: "Écart", num: true, v: x => `<b style="color:${Math.abs(x.ecart_cas) >= 5 ? col("--critical") : "inherit"}">${x.ecart_cas > 0 ? "+" : ""}${nf(x.ecart_cas)}</b>`, sortv: x => Math.abs(x.ecart_cas) },
      { k: "deces_sitrep", t: "Décès SitRep", num: true }, { k: "deces_linelist", t: "Décès Linelist", num: true }, { k: "nouveaux_24h", t: "Nouv. 24 h", num: true }],
      { sort: "ecart_cas", maxh: 420 }), { csv: "sr-conc" }) : ""}`;
  }
  function sitrepCharts() {
    const h = (D.sources.sitrep || {}).historique || [];
    if (h.length < 2 || !$("#c-sr-cum")) return;
    const rows = h.map(x => ({ date: x.date_rapport, cas: x.confirmes, deces: x.deces, gueris: x.gueris, suivi: x.suivi_contacts_pct, iso: x.isolement, nouv: x.nouveaux_cas_24h, lits: x.lits, ech: x.lab_echantillons_24h, pos: x.lab_positifs_24h }));
    Ch.xy($("#c-sr-cum"), { data: rows, x: "date", xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), height: 230, title: T("Cumuls officiels"), series: [{ key: "cas", label: T("Cumul des cas"), color: "--s2", type: "line" }, { key: "deces", label: T("Cumul des décès confirmés"), color: "--critical", type: "line" }, { key: "gueris", label: T("Cumul des guéris"), color: "--good", type: "line" }] });
    Ch.xy($("#c-sr-suivi"), { data: rows, x: "date", xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), height: 230, yFmt: v => nf(v, 0) + " %", series: [{ key: "suivi", label: T("Taux de suivi des contacts"), color: "--st-v24", type: "line" }], hlines: [{ y: 95, color: "--good", legend: T("cible 95 %") }] });
    if ($("#c-sr-jour") && rows.some(r => r.nouv !== null && r.nouv !== undefined)) Ch.xy($("#c-sr-jour"), { data: rows, x: "date", xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), height: 230, title: T("Situation du jour selon les SitRep"), series: [{ key: "nouv", label: T("Nouveaux cas confirmés (24 h)"), color: "--s2", type: "bar" }, { key: "pos", label: T("Échantillons positifs (24 h)"), color: "--critical", type: "line" }] });
    if ($("#c-sr-lits") && rows.some(r => r.lits)) Ch.xy($("#c-sr-lits"), { data: rows, x: "date", xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), height: 230, title: T("Patients aux lits et en isolement"), series: [{ key: "lits", label: T("Patients aux lits (somme des provinces)"), color: "--s7", type: "line" }, { key: "iso", label: T("Patients en isolement/CTE (page 1)"), color: "--s1", type: "line" }] });
  }
  function overviewCharts() {
    sitrepCharts();
    perfCharts();
    const cut = D.meta.cutoff, full = x => addDays(x.week, 6) <= cut;
    const key = S.curveBy === "dds" ? "confirmes_par_dds" : "confirmes";
    let w = (D.weekly || []).filter(full).slice(-24);
    if (S.province !== "Toutes" && D.dynamique && D.dynamique.epicourbes) {   // province choisie : courbe de la province (Linelist) au lieu de la courbe nationale
      const base = S.curveBy === "dds" ? "o" : "n", m = new Map(), dz = new Map(); let dMin = null;
      D.dynamique.epicourbes.hebdo.forEach(r => { if (r[0] !== base || r[5] !== 1 || r[2] !== S.province) return; m.set(r[1], (m.get(r[1]) || 0) + r[6]); });
      (D.zone_daily || []).forEach(r => { if (r.province !== S.province) return; const wk = weekStart(r.date); if (!dMin || wk < dMin) dMin = wk; dz.set(wk, (dz.get(wk) || 0) + (r.deces || 0)); });
      w = [...m.keys()].sort().map(wk => ({ week: wk, [key]: m.get(wk), deces: dMin && wk >= dMin ? (dz.get(wk) || 0) : null })).filter(full).slice(-24);
    }
    if (S.ovStack !== "aucun" && D.dynamique && D.dynamique.epicourbes) {
      const base = S.curveBy === "dds" ? "o" : "n", agg = new Map();
      const provs = [...new Set(D.dynamique.epicourbes.hebdo.filter(r => r[5] === 1).map(r => r[2]))];
      const ptot = {}; D.dynamique.epicourbes.hebdo.forEach(r => { if (r[5] === 1) ptot[r[2]] = (ptot[r[2]] || 0) + r[6]; });
      const topP = provs.sort((a, b) => ptot[b] - ptot[a]).slice(0, 5);
      D.dynamique.epicourbes.hebdo.forEach(r => { if (r[0] !== base || r[5] !== 1 || (S.province !== "Toutes" && r[2] !== S.province)) return; const o = agg.get(r[1]) || { week: r[1], M: 0, F: 0, I: 0, a0: 0, a1: 0, a2: 0, a3: 0, a4: 0, a5: 0, pAutres: 0 }; o[r[3]] += r[6]; o["a" + r[4]] += r[6]; const pk = topP.includes(r[2]) ? "p" + topP.indexOf(r[2]) : "pAutres"; o[pk] = (o[pk] || 0) + r[6]; agg.set(r[1], o); });
      const rows = [...agg.values()].filter(full).sort((a, b) => a.week.localeCompare(b.week)).slice(-24);
      const PC = ["--s1", "--s2", "--s3", "--s4", "--s7"];
      const series = S.ovStack === "age" ? (D.dynamique.classes_age || []).map((a, i) => ({ key: "a" + i, label: a === "Inconnu" ? T("Âge inconnu") : a + " " + T("ans"), color: AGEC[i] }))
        : S.ovStack === "prov" ? [...topP.map((p, i) => ({ key: "p" + i, label: p, color: PC[i] })), { key: "pAutres", label: T("Autres provinces"), color: "--st-inc" }]
        : ["M", "F", "I"].map(k => ({ key: k, label: T(SEXL[k]), color: SEXC[k] }));
      Ch.xy($("#c-epi"), { data: rows, x: "week", stacked: true, height: 280, xLabel: (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v), series });
    } else
    Ch.xy($("#c-epi"), { data: w, x: "week", xLabel: (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v), height: 280,
      series: [{ key, label: S.curveBy === "dds" ? T("Confirmés (semaine de début des symptômes)") : T("Confirmés (semaine de notification)"), color: "--st-conf" },
        { key: "deces", label: T("Décès confirmés"), color: "--ink", type: "line" }] });
    Ch.xy($("#c-delays"), { data: (D.delays_weekly || []).filter(full).slice(-16), x: "week", xLabel: (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v), height: 230, digits: 1,
      series: [{ key: "dds_notification", label: T("DDS → notification"), color: "--s1", type: "line" }, { key: "dds_prelevement", label: T("DDS → prélèvement"), color: "--s2", type: "line" },
        { key: "prelevement_resultat", label: T("Prélèvement → résultat"), color: "--s3", type: "line" }, { key: "dds_admission", label: T("DDS → admission"), color: "--s7", type: "line" }] });
  }
  function pyramid() {
    const rows = D.pyramid || []; if (!rows.length) return `<div class="empty">${T("Aucune donnée")}</div>`;
    const F = "Féminin", M = "Masculin", mx = Math.max(1, ...rows.flatMap(r => [r[F] || 0, r[M] || 0]));
    return `<div style="display:grid;grid-template-columns:1fr 54px 1fr;gap:5px 6px;align-items:center;font-size:12px">
      <div class="muted" style="text-align:right">${T("Hommes")} ${Ch.sexIconHTML("M", col("--sex-m"), 18)}</div><div></div><div class="muted">${Ch.sexIconHTML("F", col("--sex-f"), 18)} ${T("Femmes")}</div>
      ${rows.map(r => `<div style="display:flex;justify-content:flex-end;align-items:center;gap:6px"><span class="muted">${nf(r[M] || 0)}</span><i style="display:block;height:14px;border-radius:4px 0 0 4px;width:${100 * (r[M] || 0) / mx}%;background:${col("--sex-m")}"></i></div><div style="text-align:center;font-weight:600">${esc(T(r.groupe_age))}</div><div style="display:flex;align-items:center;gap:6px"><i style="display:block;height:14px;border-radius:0 4px 4px 0;width:${100 * (r[F] || 0) / mx}%;background:${col("--sex-f")}"></i><span class="muted">${nf(r[F] || 0)}</span></div>`).join("")}</div>`;
  }
  function buildAlerts() {
    const r = D.riposte || {}, out = [], zs = zones();
    if (D.sources?.sitrep?.perime) out.push({ lvl: "crit", html: `<b>${T("Chiffres SitRep non mis à jour")}</b>, ${T("l’image SitRep a changé : lancez 05_METTRE_A_JOUR_SITREP.")}` });
    (D.preprocessing?.avertissements || []).filter(w => w.startsWith("ALERTE")).forEach(w => out.push({ lvl: "crit", html: esc(w) }));
    const nv = [...zs].sort((a, b) => b.contacts_non_vus - a.contacts_non_vus).filter(z => z.contacts_non_vus > 0).slice(0, 3);
    if (r.contacts_non_vus_48h > 0) out.push({ lvl: "crit", html: `<b>${nf(r.contacts_non_vus_48h)} ${T("contacts non vus depuis plus de 3 jours (perdus de vue)")}</b>, ${nv.map(z => `${esc(z.zone_sante)} (${nf(z.contacts_non_vus)})`).join(", ")}.` });
    if (r.pct_nouveaux_cas_connus_contacts !== null && r.pct_nouveaux_cas_connus_contacts < 50) out.push({ lvl: "crit", html: `<b>${pc(r.pct_nouveaux_cas_connus_contacts)} ${T("des nouveaux confirmés étaient connus comme contacts")}</b>, ${T("la majorité des chaînes de transmission échappe au suivi ; renforcer l’investigation et le listage.")}` });
    const nc = D.nowcast || {};
    if (nc.probabilite_croissance_pct >= 70) out.push({ lvl: "warn", html: `<b>${T("Croissance probable")}</b> : ${pc(nc.probabilite_croissance_pct)} ${T("après correction des retards de notification.")}` });
    const newz = zs.filter(z => z.confirmes_14j > 0 && z.confirmes - z.confirmes_14j === 0);
    if (newz.length) out.push({ lvl: "warn", html: `<b>${T("Nouvelles zones touchées (14 j)")}</b> : ${newz.map(z => esc(z.zone_sante)).join(", ")}.` });
    if (r.sorties_suivi_3j) out.push({ lvl: "info", html: `${nf(r.sorties_suivi_3j)} ${T("contacts terminent leur suivi dans les 3 prochains jours.")}` });
    if (r.cas_index_hors_linelist) out.push({ lvl: "info", html: `${nf(r.cas_index_hors_linelist)} ${T("cas index du contact tracing sont absents de la Linelist (identifiants à réconcilier).")}` });
    const ch = D.chains?.stats; if (ch && ch.actives_21j) out.push({ lvl: "info", html: `${nf(ch.actives_21j)} ${T("chaînes de transmission actives sur 21 jours")} (${T("jusqu’à")} ${nf(ch.generations_max)} ${T("générations")}).` });
    if (!out.length) out.push({ lvl: "good", html: T("Aucun signal critique détecté.") });
    return out.slice(0, 7);
  }

  /* ================= TERRITOIRES ================= */
  /* ---- Échelles « feu tricolore » épidémiologiques (vert → jaune → orange → rouge) ---- */
  // palette « feu tricolore » atténuée (tons pastel, bordures blanches) : favorable → vigilance → alerte → critique
  const TL = ["#A3C98F", "#EBDD92", "#EEB98A", "#E0927C", "#BD6F68"];
  const TL_NA = "--map-na";
  // type : count (quantiles des valeurs > 0), up (seuils, élevé = défavorable), down (seuils, élevé = favorable)
  const MAPM = [
    { g: "Cas", k: "cas", t: "Cas confirmés + probables", type: "count", per: true },
    { g: "Cas", k: "confirmes", t: "Cas confirmés", type: "count", per: true },
    { g: "Cas", k: "suspects", t: "Cas suspects", type: "count", per: true },
    { g: "Cas", k: "alertes", t: "Alertes notifiées", type: "count", per: true },
    { g: "Cas", k: "deces_confirmes", t: "Décès confirmés", type: "count", per: true },
    { g: "Cas", k: "letalite_pct", t: "Létalité (%)", type: "up", br: [20, 35, 50, 70], unit: "%", d: 1, per: true },
    { g: "Cas", k: "inc_100k", t: "Incidence pour 100 000 habitants", type: "up", br: [2, 10, 30, 80], unit: "", d: 1, per: true },
    { g: "Cas", k: "positivite_pct", t: "Positivité laboratoire (%)", type: "up", br: [5, 10, 20, 40], unit: "%", d: 1, per: true },
    { g: "Cas", k: "variation_pct", t: "Variation vs période précédente (%)", type: "up", br: [-20, 0, 25, 100], unit: "%", d: 0, per: true, noAll: true },
    { g: "Suivi des contacts", k: "nouveaux_contacts", t: "Nouveaux contacts listés", type: "count", per: true, good: true },
    { g: "Suivi des contacts", k: "contacts_devenus_cas", t: "Contacts devenus cas", type: "count", per: true },
    { g: "Suivi des contacts", k: "pct_connus_contacts", t: "% nouveaux confirmés connus comme contacts", type: "down", br: [20, 40, 60, 80], unit: "%", d: 0, per: true },
    { g: "Suivi des contacts", k: "contacts_actifs", t: "Contacts actifs (aujourd’hui)", type: "count" },
    { g: "Suivi des contacts", k: "contacts_non_vus", t: "Contacts perdus de vue > 3 j (aujourd’hui)", type: "count" },
    { g: "Suivi des contacts", k: "pct_vus_24h", t: "% contacts vus ≤ 24 h (aujourd’hui)", type: "down", br: [20, 40, 60, 80], unit: "%", d: 0 },
    { g: "Dynamique et risque", k: "rt", t: "Rt de la zone (dernier consolidé)", type: "up", br: [.8, 1, 1.2, 1.5], d: 2 },
    { g: "Dynamique et risque", k: "risk_score", t: "Score de risque (priorisation)", type: "up", br: [25, 50, 65, 75], d: 1 },
    { g: "Dynamique et risque", k: "resurgence", t: "Score de risque de résurgence", type: "up", br: [20, 35, 50, 65], d: 0 },
    { g: "Dynamique et risque", k: "jours_depuis_dernier_cas", t: "Jours depuis le dernier cas confirmé", type: "down", br: [7, 14, 21, 42], d: 0 }];
  const PERIODS_T = [["7", "7 jours"], ["14", "14 jours"], ["21", "21 jours"], ["tout", "Depuis le début"]];
  function metricDef() { const m = MAPM.find(x => x.k === S.mapMetric) || MAPM[0]; if (m.noAll && S.mapPeriod === "tout") S.mapPeriod = "14"; return m; }
  function zonePeriodRows() {
    const rows = ((D.zones_periodes || {})[S.mapPeriod] || []).filter(inProv);
    const res = new Map(((D.resurgence || {}).zones || []).map(z => [z.zone_sante, z]));
    const pop = popByZone(), cum = new Map((D.zones || []).map(z => [norm(z.zone_sante), z.confirmes]));
    return rows.map(r => { const p = pop.get(norm(r.zone_sante)); return { ...r, population: p || null, inc_100k: per100k(r.confirmes || 0, p), ta_100k: per100k(cum.get(norm(r.zone_sante)) || 0, p), resurgence: res.has(r.zone_sante) ? res.get(r.zone_sante).score : null, categorie_res: res.has(r.zone_sante) ? res.get(r.zone_sante).categorie : null }; });
  }
  function classesFor(m, rows) {
    // renvoie [{lo, hi, color, label}]
    const f = (v) => nf(v, m.d ?? 0);
    if (m.type === "count") {
      const v = rows.map(r => Number(r[m.k]) || 0).filter(x => x > 0).sort((a, b) => a - b);
      const q = p => v.length ? v[Math.min(v.length - 1, Math.floor(p * (v.length - 1)))] : 1;
      let b = [q(.25), q(.5), q(.75)].map(Math.round); b = [...new Set(b.map(x => Math.max(1, x)))];
      const cuts = [0, ...b], out = [{ lo: 0, hi: 0, color: m.good ? TL[4] : TL[0], label: "0" }];
      const pal = m.good ? [TL[3], TL[2], TL[1], TL[0]] : [TL[1], TL[2], TL[3], TL[4]];
      for (let i = 0; i < cuts.length; i++) {
        const lo = cuts[i] + 1, hi = i + 1 < cuts.length ? cuts[i + 1] : Infinity;
        if (hi < lo) continue;
        out.push({ lo, hi, color: pal[Math.min(pal.length - 1, i + (4 - cuts.length))], label: hi === Infinity ? `≥ ${f(lo)}` : lo === hi ? f(lo) : `${f(lo)}–${f(hi)}` });
      }
      return out;
    }
    const br = m.br, pal = m.type === "up" ? [TL[0], TL[1], TL[2], TL[3], TL[4]] : [TL[4], TL[3], TL[2], TL[1], TL[0]];
    const u = m.unit === "%" ? " %" : "";
    return [{ lo: -Infinity, hi: br[0], color: pal[0], label: `< ${f(br[0])}${u}` }, { lo: br[0], hi: br[1], color: pal[1], label: `${f(br[0])}–${f(br[1])}${u}` },
      { lo: br[1], hi: br[2], color: pal[2], label: `${f(br[1])}–${f(br[2])}${u}` }, { lo: br[2], hi: br[3], color: pal[3], label: `${f(br[2])}–${f(br[3])}${u}` }, { lo: br[3], hi: Infinity, color: pal[4], label: `≥ ${f(br[3])}${u}` }];
  }
  const classOf = (cls, m, v) => { if (v === null || v === undefined || Number.isNaN(v)) return null; if (m.type === "count") return cls.find(c => v >= c.lo && v <= c.hi) || cls[cls.length - 1]; return cls.find(c => v >= c.lo && v < c.hi) || cls[cls.length - 1]; };
  function territories() {
    const m = metricDef(), zsP = zonePeriodRows(), zs = zones();
    if (!S.zoneSel || !zs.some(z => z.zone_sante === S.zoneSel)) S.zoneSel = (zs.slice().sort((a, b) => b.confirmes_14j - a.confirmes_14j)[0] || {}).zone_sante || "";
    const z = zs.find(x => x.zone_sante === S.zoneSel) || {}, zp = zsP.find(x => x.zone_sante === S.zoneSel) || {};
    const ar = areas().filter(a => a.zone_sante === z.zone_sante);
    const risk = (D.risk_scores || []).find(x => x.zone_sante === z.zone_sante) || {};
    const res = ((D.resurgence || {}).zones || []).find(x => x.zone_sante === z.zone_sante);
    const perLbl = T((PERIODS_T.find(p => p[0] === S.mapPeriod) || [])[1] || "");
    const groupsOpt = [...new Set(MAPM.map(x => x.g))].map(g => `<optgroup label="${esc(T(g))}">${MAPM.filter(x => x.g === g).map(x => `<option value="${x.k}" ${S.mapMetric === x.k ? "selected" : ""}>${T(x.t)}</option>`).join("")}</optgroup>`).join("");
    const cls = classesFor(m, zsP), cz = classOf(cls, m, zp[m.k]);
    return `${D.meta.cumuls_source && !PER ? `<div class="notice small"><b>${T("Cas et décès cumulés par province et zone de santé")} :</b> ${esc(D.meta.cumuls_source)} ${T("(chiffres officiels) ; les autres indicateurs (périodes de 7 à 21 jours, contacts, Rt) viennent de la Linelist et du suivi des contacts.")}</div>` : ""}
    <div class="flex" style="margin-bottom:12px">
      <span class="small muted">${T("Période")}</span>${segBtns("mapPeriod", PERIODS_T.filter(p => !(m.noAll && p[0] === "tout")))}
      <label class="field">${T("Indicateur de la carte")}<select data-state="mapMetric">${groupsOpt}</select></label>
      ${segBtns("mapFocus", [["1", "Zones touchées"], ["", "Vue complète"]])}
      <span class="small muted">${m.per ? `${T("Indicateur calculé sur")} : <b>${perLbl}</b> (${T("jusqu’au")} ${dshort(D.meta.cutoff)})` : T("Indicateur instantané (situation du jour), indépendant de la période")}</span>
    </div>
    <div class="grid g21">
      ${panel(`${T(m.t)}${m.per ? ", " + perLbl : ""}`, T("Couleurs épidémiologiques : vert = situation favorable, jaune = vigilance, orange = alerte, rouge = situation critique ; gris = aucune donnée"), `<div id="c-map"></div>`, { png: "carte_" + m.k + "_" + S.mapPeriod })}
      <section class="panel">
        <div class="panel-head"><div><div class="eyebrow">${esc(z.province || "")}</div><h2>${esc(z.zone_sante || "—")}</h2></div><div class="panel-tools"><select data-state="zoneSel">${zs.map(x => `<option ${x.zone_sante === z.zone_sante ? "selected" : ""}>${esc(x.zone_sante)}</option>`).join("")}</select></div></div>
        ${cz ? `<div class="notice" style="border-color:${cz.color}"><b>${T(m.t)}</b> : ${zp[m.k] === null || zp[m.k] === undefined ? "—" : nf(zp[m.k], m.d ?? 0) + (m.unit === "%" ? " %" : "")} <span class="badge" style="background:${cz.color};color:#2b2b2b">${cz.label}</span></div>` : ""}
        <div class="grid g2" style="margin-bottom:8px">
          ${kpi(`${T("Confirmés")} · ${perLbl}`, nf(zp.confirmes), `${nf(zp.probables)} ${T("probables")} · ${nf(zp.suspects)} ${T("suspects")}`)}
          ${kpi(`${T("Décès confirmés")} · ${perLbl}`, nf(zp.deces_confirmes), zp.letalite_pct !== null && zp.letalite_pct !== undefined ? `${T("Létalité")} ${pc(zp.letalite_pct, 1)}` : "")}
          ${kpi("Contacts actifs", nf(zp.contacts_actifs), `${pc(zp.pct_vus_24h, 0)} ${T("vus ≤24 h")}`)}
          ${kpi("Perdus de vue > 3 j", nf(zp.contacts_non_vus), `${nf(z.sorties_3j)} ${T("sorties ≤3 j")}`, { cls: zp.contacts_non_vus > 0 ? "alert" : "" })}
        </div>
        <div class="statgrid">${stat("Rt de la zone", zp.rt !== null && zp.rt !== undefined ? fmtR(zp.rt) : "—", zp.rt_p_sup_1 !== null && zp.rt_p_sup_1 !== undefined ? `P(R > 1) = ${pc(100 * zp.rt_p_sup_1, 0)}` : "")}${stat("Variation", zp.variation_pct !== null && zp.variation_pct !== undefined ? pctS(zp.variation_pct) : "—", T("vs période précédente"))}${stat("Dernier cas confirmé", zp.jours_depuis_dernier_cas !== null && zp.jours_depuis_dernier_cas !== undefined ? `${nf(zp.jours_depuis_dernier_cas)} ${T("j")}` : "—", "")}${stat("Résurgence", res ? nf(res.score, 0) + "/100" : "—", res ? T(res.categorie) : "")}</div>
        <div class="flex" style="margin-top:8px"><span class="small muted">${T("Niveau de risque")}</span>${risk.niveau_risque ? badge(risk.niveau_risque, RISK[risk.niveau_risque]) : "—"}<span class="small muted">${esc(T(risk.explication || ""))}</span></div>
        <h3 class="small" style="margin:14px 0 6px">${T("Actions prioritaires 24–48 h")}</h3>${zoneActions(z, risk)}
      </section>
    </div>
    <div class="grid g2">
      ${panel("Tendance quotidienne (90 jours)", esc(z.zone_sante || ""), `<div id="c-zone"></div>`, { png: "tendance_zone" })}
      ${panel("Aires de santé de la zone", T("Cas et suivi des contacts"), table("ter-areas", ar, [{ k: "aire_sante", t: "Aire de santé" }, { k: "confirmes", t: "Confirmés", num: true }, { k: "deces_confirmes", t: "Décès", num: true }, { k: "contacts", t: "Contacts", num: true }, { k: "contacts_actifs", t: "Actifs", num: true }, { k: "contacts_non_vus", t: "Non vus >3 j", num: true }, { k: "taux_vus_24h_pct", t: "% vus ≤24 h", num: true, v: x => tgtCell(x.taux_vus_24h_pct, 95, 80) }], { sort: "confirmes", maxh: 330 }), { csv: "ter-areas" })}
    </div>
    ${panel(`${T("Toutes les zones de santé")}, ${perLbl}`, T("Tri par colonne ; clic pour sélectionner ; la pastille reprend la couleur de la carte"), table("ter-zones", zsP, [
      { k: "province", t: "Province" }, { k: "zone_sante", t: "Zone de santé", v: x => { const c = classOf(cls, m, x[m.k]); return `<span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;background:${c ? c.color : col(TL_NA)}"></span>${esc(x.zone_sante)}`; }, csv: x => x.zone_sante },
      { k: "cas", t: "Conf. + prob.", num: true }, { k: "confirmes", t: "Confirmés", num: true }, { k: "suspects", t: "Suspects", num: true }, { k: "deces_confirmes", t: "Décès", num: true },
      { k: "inc_100k", t: "Incidence / 100 000", num: true, d: 1, v: x => x.inc_100k === null || x.inc_100k === undefined ? "—" : nf(x.inc_100k, 1) }, { k: "ta_100k", t: "Taux d’attaque cumulé / 100 000", num: true, d: 0, v: x => x.ta_100k === null || x.ta_100k === undefined ? "—" : nf(x.ta_100k, 0) },
      { k: "letalite_pct", t: "Létalité %", num: true, d: 1 }, { k: "variation_pct", t: "Variation %", num: true, v: x => x.variation_pct === null || x.variation_pct === undefined ? "—" : pctS(x.variation_pct) },
      { k: "nouveaux_contacts", t: "Nouveaux contacts", num: true }, { k: "contacts_actifs", t: "Actifs", num: true }, { k: "contacts_non_vus", t: "Perdus de vue >3 j", num: true },
      { k: "pct_connus_contacts", t: "% connus contacts", num: true, v: x => tgtCell(x.pct_connus_contacts, 80, 50) },
      { k: "rt", t: "Rt", num: true, d: 2 }, { k: "risk_score", t: "Score de risque", num: true, d: 1 }, { k: "resurgence", t: "Résurgence", num: true, d: 0 }],
      { sort: m.k, rowClick: true, rowKey: x => x.zone_sante, selected: x => x.zone_sante === S.zoneSel }), { csv: "ter-zones" })}`;
  }
  function zoneActions(z, risk) {
    const it = [];
    if (z.contacts_non_vus > 0) it.push(`${T("Rechercher sous 24 h les")} <b>${nf(z.contacts_non_vus)}</b> ${T("contacts non vus depuis plus de 3 jours (perdus de vue).")}`);
    if (z.contacts_actifs > 0) it.push(`${T("Assurer la visite quotidienne des")} <b>${nf(z.contacts_actifs)}</b> ${T("contacts en suivi")} (${pc(z.taux_vus_24h_pct, 0)} ${T("vus ≤24 h")}).`);
    if (z.confirmes_14j > 0 && (z.pct_nouveaux_cas_connus_contacts ?? 0) < 50) it.push(`${T("Seuls")} ${pc(z.pct_nouveaux_cas_connus_contacts ?? 0, 0)} ${T("des nouveaux cas étaient connus comme contacts : investigation approfondie et listage autour des")} <b>${nf(z.confirmes_14j)}</b> ${T("nouveaux cas.")}`);
    if (z.deces_14j > 0) it.push(`${T("Réconcilier les")} ${nf(z.deces_14j)} ${T("décès récents avec les EDS (enterrements dignes et sécurisés) et le laboratoire.")}`);
    if (z.sorties_3j > 0) it.push(`${T("Préparer la clôture du suivi de")} ${nf(z.sorties_3j)} ${T("contacts (fin ≤3 jours).")}`);
    const res = ((D.resurgence || {}).zones || []).find(x => x.zone_sante === z.zone_sante);
    if (res && /Résurgence|Alerte/.test(res.categorie)) it.push(`<b>${T(res.categorie)}</b> : ${T("renforcer la recherche active de cas et la surveillance communautaire ; vérifier la chaîne d’origine des nouveaux cas.")}`);
    if (risk && risk.risk_score >= 50) it.push(`${T("Revue de coordination renforcée (risque")} ${esc(T(risk.niveau_risque))}).`);
    if (!it.length) it.push(T("Maintenir la surveillance active et la recherche active de cas."));
    return `<ol class="small" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:5px">${it.slice(0, 6).map(x => `<li>${x}</li>`).join("")}</ol>`;
  }
  function territoriesCharts() {
    const m = metricDef(), rows = zonePeriodRows(), cls = classesFor(m, rows);
    const byZ = new Map(rows.map(z => [String(z.zone_sante).toUpperCase(), z]));
    const feats = (D.map_zones || []).filter(f => S.province === "Toutes" || norm(f.province) === norm(S.province));
    const val = f => { const r = byZ.get(String(f.data_zone).toUpperCase()); if (!r) return null; const v = r[m.k]; return v === null || v === undefined ? null : Number(v); };
    const touched = f => { const r = byZ.get(String(f.data_zone).toUpperCase()); return !!r && ((((D.zones_periodes || {}).tout || []).find(x => x.zone_sante === r.zone_sante) || {}).cas > 0); };
    const legendHTML = `<span>${T(m.t)}</span>${cls.map(c => `<span class="flex" style="gap:4px"><i style="display:inline-block;width:14px;height:10px;border-radius:2px;background:${c.color}"></i>${c.label}</span>`).join("")}<span class="flex" style="gap:4px"><i style="display:inline-block;width:14px;height:10px;border-radius:2px;background:${col(TL_NA)}"></i>${T("aucune donnée")}</span>`;
    const legend = [...cls.map(c => ({ color: c.color, label: c.label, count: feats.filter(f => classOf(cls, m, val(f)) === c).length })), { color: col(TL_NA), label: T("aucune donnée"), count: feats.filter(f => !classOf(cls, m, val(f))).length }];
    const insetProvinces = S.province !== "Toutes" ? [...new Set(feats.map(f => f.province))] : [...new Set(feats.filter(touched).map(f => f.province))];
    Ch.choropleth($("#c-map"), { features: feats, allFeatures: D.map_zones || feats, focus: S.mapFocus, focusIf: touched, value: val, selected: S.zoneSel, digits: m.d ?? 0,
      colorFn: v => { const c = classOf(cls, m, v); return c ? c.color : col(TL_NA); }, legendHTML, legend, legendTitle: T(m.t), countLabel: T("zones"), inset: true, insetProvinces,
      insetLabel: S.province !== "Toutes" ? `${T("Province sélectionnée")} : ${S.province}` : T("Province(s) concernée(s)"),
      labelIf: f => { const v = val(f); return v !== null && (m.type !== "count" || v > 0) && touched(f); }, labelRank: f => { const r = byZ.get(String(f.data_zone).toUpperCase()); return r ? (r.cas || 0) : 0; },
      tip: (f, v) => { const r = byZ.get(String(f.data_zone).toUpperCase()) || {}; return `<b>${esc(f.data_zone)}</b><div class="row"><span>${T(m.t)}</span><b>${v === null ? "—" : nf(v, m.d ?? 1)}${m.unit === "%" && v !== null ? " %" : ""}</b></div><div class="row"><span>${T("Confirmés")}</span><b>${nf(r.confirmes)}</b></div><div class="row"><span>${T("Décès")}</span><b>${nf(r.deces_confirmes)}</b></div><div class="row"><span>${T("Contacts actifs")}</span><b>${nf(r.contacts_actifs)}</b></div>`; },
      onClick: f => { S.zoneSel = f.data_zone; render(); } });
    const tr = (D.zone_daily || []).filter(r => r.zone_sante === S.zoneSel);
    const g = {}; tr.forEach(r => { const d = r.date; g[d] ??= { date: d, alertes: 0, confirmes: 0, contacts_vus: 0 }; g[d].alertes += r.alertes; g[d].confirmes += r.confirmes; g[d].contacts_vus += r.contacts_vus; });
    const rws = Object.values(g).sort((a, b) => a.date.localeCompare(b.date));
    const per = S.mapPeriod === "tout" ? 0 : Number(S.mapPeriod), i0 = per ? rws.findIndex(r => r.date >= addDays(D.meta.cutoff, -(per - 1))) : -1;
    Ch.xy($("#c-zone"), { data: rws, x: "date", xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), height: 250, shade: i0 >= 0 ? { from: i0, label: T("période") } : null, series: [{ key: "confirmes", label: T("Confirmés"), color: "--s2" }, { key: "alertes", label: T("Alertes"), color: "--s1", type: "line", markers: false }] });
  }

  /* ================= SUIVI DES CONTACTS ================= */
  function followup() {
    const r = D.riposte || {};
    const pz = S.province === "Toutes" ? contacts : contacts.filter(c => c.prov === S.province);
    const pub = !contacts.length;
    const act = pz.filter(c => ["Vu ≤24 h", "Vu 1–3 j", "Non vu >3 j"].includes(c.st));
    const counts = {}; pz.forEach(c => counts[c.st] = (counts[c.st] || 0) + 1);
    if (pub) (D.followup_status || []).forEach(x => counts[x.statut] = x.contacts);
    const nv = act.filter(c => c.st === "Non vu >3 j" && (S.follZone === "Toutes" || c.zs === S.follZone));
    const soon = act.filter(c => days(D.meta.reference_suivi, c.fin) <= 3 && (S.follZone === "Toutes" || c.zs === S.follZone));
    const zlist = ["Toutes", ...new Set(act.map(c => c.zs).filter(Boolean))].sort();
    const lvl = S.follLevel === "zone" ? zones() : areas();
    const idxLbl = c => { const x = caseBy.get(c.ix); return x ? (x.id || c.ix) : c.ix.replace(/^EXT-/, ""); };
    const v24 = pub ? (r.contacts_vus_24h || 0) : act.filter(c => c.st === "Vu ≤24 h").length;
    const nAct = pub ? (r.contacts_actifs || 0) : act.length, nAll = pub ? Object.values(counts).reduce((a, b) => a + b, 0) : pz.length;
    const nSoon = pub ? (r.sorties_suivi_3j || 0) : act.filter(c => days(D.meta.reference_suivi, c.fin) <= 3).length;
    return `
    <div class="notice"><b>${T("Date de référence du suivi")} : ${dfmt(D.meta.reference_suivi)}</b>, ${T("dernière date de visite disponible. Un contact est « actif » tant que sa fenêtre de 21 jours après la dernière exposition est ouverte.")}</div>
    <div class="grid g5">
      ${kpi("Contacts en suivi actif", nf(nAct), `${nf(nAll)} ${T("contacts listés au total")}`, { color: "--s1" })}
      ${kpi("Vus ≤24 h", pc(nAct ? 100 * v24 / nAct : null), `${nf(v24)} ${T("contacts")}`, { color: "--st-v24", meter: nAct ? 100 * v24 / nAct : 0, meterColor: "--good" })}
      ${kpi("Non vus >3 j", nf(counts["Non vu >3 j"] || 0), T("À rechercher en priorité"), { cls: counts["Non vu >3 j"] ? "alert" : "good", color: "--st-nv" })}
      ${kpi("Fin de suivi ≤3 jours", nf(nSoon), T("Préparer la clôture"))}
      ${kpi("Suivi complet sur 21 jours", pc(r.pct_suivi_complet_21j), `${T("Complétude moyenne des visites")} : ${pc(r.completude_moyenne_suivi_pct, 0)}`, { meter: r.pct_suivi_complet_21j })}
    </div>
    ${panel("Statut de suivi de tous les contacts", `${T("Répartition à la date de référence (1 contact = 1 statut)")}, ${T("pourcentages calculés sur")} ${nf(nAll)} ${T("contacts listés (hors doublons pour les taux)")}`, `${stackbar(counts)}<div style="height:10px"></div>${statusTable(counts)}`)}
    ${suspectPanel(pz, pub)}
    ${recoPanel()}
    <div class="grid g2">
      ${panel("Contacts à suivre et contacts vus par jour", T("42 derniers jours"), `<div id="c-fu"></div>`, { png: "suivi_quotidien" })}
      ${panel("Proportion de contacts vus par jour", T("Contacts vus / contacts à suivre"), `<div id="c-fu2"></div>`, { png: "taux_vus" })}
    </div>
    ${panel("Charge de suivi par territoire", T("Tri par colonne"), table("fu-geo", lvl.filter(x => x.contacts > 0), [
      ...(S.follLevel === "zone" ? [{ k: "zone_sante", t: "Zone de santé" }] : [{ k: "zone_sante", t: "Zone de santé" }, { k: "aire_sante", t: "Aire de santé" }]),
      { k: "contacts", t: "Contacts", num: true }, { k: "contacts_actifs", t: "Actifs", num: true }, { k: "contacts_vus_24h", t: "Vus ≤24 h", num: true },
      { k: "taux_vus_24h_pct", t: "% vus ≤24 h", num: true, v: x => tgtCell(x.taux_vus_24h_pct, 95, 80) }, { k: "contacts_non_vus", t: "Non vus >3 j", num: true },
      { k: "sorties_3j", t: "Sorties ≤3 j", num: true }, { k: "contacts_devenus_suspects", t: "Devenus suspects (cumul)", num: true }, { k: "contacts_suspects_en_attente", t: "Suspects issue en attente", num: true }, { k: "contacts_devenus_cas", t: "Devenus cas", num: true },
      { k: "completude_suivi_pct", t: "Complétude %", num: true, v: x => progress(x.completude_suivi_pct), sortv: x => x.completude_suivi_pct }],
      { sort: "contacts_actifs" }), { csv: "fu-geo", tools: `<div class="seg" data-seg="follLevel"><button data-v="zone" class="${S.follLevel === "zone" ? "on" : ""}">${T("Zones")}</button><button data-v="aire" class="${S.follLevel === "aire" ? "on" : ""}">${T("Aires")}</button></div>` })}
    ${isPublic ? "" : panel("Télécharger les listes (Excel)", `${T("Un onglet par province, trié par zone de santé puis aire de santé ; un onglet de synthèse.")} ${S.province === "Toutes" ? T("Toutes les provinces") : `${T("Province")} : ${esc(S.province)}`}`, `
      <div class="flex" style="margin-bottom:12px"><span class="small muted">${T("Période")}</span>${periodSeg("dlPeriod")}<span class="small muted">${Number(S.dlPeriod) ? `${dshort(winStart(S.dlPeriod))} → ${dshort(REF())}` : T("Toute la période")}</span></div>
      <div class="grid g3" style="margin-bottom:0">
        ${[["suspects", "Contacts suspects, issue à documenter", "--st-susp", "Déclarés suspects dans la période, ni confirmés ni redevenus « Non cas »"],
           ["nonvus", "Contacts non vus (>3 j)", "--st-nv", "Dernière visite où le contact a été vu (ou enregistrement s’il n’a jamais été vu) dans la période"],
           ["incomplet", "Suivi clôturé incomplet", "--st-inc", "Fin de la fenêtre de 21 jours dans la période"]].map(([k, t, c2, h]) => { const n = listRows(k).length;
          return `<div class="kpi"><div class="label"><i class="dot" style="background:${col(c2)}"></i>${T(t)}</div><div class="value">${nf(n)}</div><div class="note">${T(h)}</div><button class="btn primary" style="margin-top:10px" data-xlsx="${k}" ${n ? "" : "disabled"}>⤓ ${T("Télécharger Excel")}</button></div>`; }).join("")}
      </div>
      <div class="notice">${T("Listes pseudonymisées (identifiant et initiales). Les mêmes listes avec les noms sont générées à chaque actualisation dans outputs/confidentiel/LISTES_AAAAMMJJ/.")}</div>`)}
    ${isPublic ? "" : `<div class="grid g2">
      ${panel("Contacts à rechercher (non vus >3 j)", T("Liste pseudonymisée, la liste nominative est dans outputs/confidentiel"), table("fu-nv", nv, [
        { k: "id", t: "ID contact" }, { k: "ini", t: "Init." }, { k: "zs", t: "Zone" }, { k: "as", t: "Aire" },
        { k: "vl", t: "Dernier vu", v: x => x.vl ? dshort(x.vl) : T("jamais"), sortv: x => x.vl || "" },
        { k: "jdv", t: "Jours sans visite", num: true, v: x => x.vl ? nf(days(x.vl, D.meta.reference_suivi)) : "—", sortv: x => x.vl ? days(x.vl, D.meta.reference_suivi) : 999 },
        { k: "rnv", t: "Motif" }, { k: "ix", t: "Cas index", v: x => `<a href="#/journey/${encodeURIComponent(x.ix)}">${esc(idxLbl(x))}</a>`, csv: x => idxLbl(x) }],
        { sort: "jdv", dir: -1, maxh: 420 }), { csv: "fu-nv", tools: `<select data-state="follZone">${zlist.map(z => `<option ${z === S.follZone ? "selected" : ""}>${esc(T(z))}</option>`).join("")}</select>` })}
      ${panel("Fin de suivi dans les 3 prochains jours", T("Vérifier la dernière visite puis clôturer"), table("fu-soon", soon, [
        { k: "id", t: "ID contact" }, { k: "ini", t: "Init." }, { k: "zs", t: "Zone" }, { k: "fin", t: "Fin prévue", v: x => dshort(x.fin) },
        { k: "jv", t: "Jours vus", num: true, v: x => `${x.jv}/${x.ja}` }, { k: "st", t: "Statut", v: x => statusBadge(x.st), csv: x => x.st },
        { k: "ix", t: "Cas index", v: x => `<a href="#/journey/${encodeURIComponent(x.ix)}">${esc(idxLbl(x))}</a>`, csv: x => idxLbl(x) }], { sort: "fin", dir: 1, maxh: 420 }), { csv: "fu-soon" })}
    </div>`}${genPanel()}`;
  }


  /* ---- Statut : tableau effectif + % (dénominateur explicite) ---- */
  function statusTable(counts) {
    const tot = Object.entries(counts).filter(([k]) => k !== "Doublon").reduce((a, [, v]) => a + v, 0);
    const rows = STATUS.filter(x => counts[x.k]);
    return `<div class="status-grid">${rows.map(x => `<div class="st-cell"><i style="background:${col(x.c)}"></i><span>${esc(T(x.k))}</span><b>${nf(counts[x.k])}</b><em>${x.k === "Doublon" ? T("exclus") : pc(tot ? 100 * counts[x.k] / tot : null, 1)}</em></div>`).join("")}</div>
      <div class="small muted" style="margin-top:6px">${T("« Devenu suspect » = contact déclaré suspect dont l’issue n’est pas encore documentée ; un suspect redevenu « Non cas » reprend le statut de sa fenêtre de suivi ; un suspect confirmé passe en « Devenu confirmé ».")}</div>`;
  }

  /* ---- Contacts devenus suspects : cumul et issue ---- */
  function suspectPanel(pz, pub) {
    const r = D.riposte || {};
    let n, nAll, conf, inf, wait;
    if (pub || !pz.length) { n = r.contacts_devenus_suspects; nAll = D.reconciliation?.contacts || 0; conf = r.contacts_suspects_devenus_cas; inf = r.contacts_suspects_infirmes; wait = r.contacts_suspects_en_attente; }
    else {
      const nd = pz.filter(c => c.st !== "Doublon"), s = nd.filter(c => c.sc === "S" || c.ds);
      n = s.length; nAll = nd.length; conf = s.filter(c => c.st === "Devenu confirmé").length; inf = s.filter(c => c.si && c.st !== "Devenu confirmé").length; wait = s.filter(c => c.st === "Devenu suspect").length;
    }
    if (!n) return "";
    const allCas = pub || !pz.length ? r.contacts_devenus_cas : pz.filter(c => c.st === "Devenu confirmé").length;
    const k = (lab, v, den, denLab, color, note) => `<div class="kpi"><div class="label"><i class="dot" style="background:${col(color)}"></i>${T(lab)}</div><div class="value">${nf(v)}</div><div class="note"><b>${pc(den ? 100 * v / den : null, 1)}</b> ${T("de")} ${nf(den)} ${T(denLab)}${note ? `<br>${note}` : ""}</div></div>`;
    return panel("Contacts devenus suspects", `${S.province === "Toutes" ? T("Toutes les provinces") : esc(S.province)}, ${T("contact déclaré « suspect » (ou symptômes notés) à au moins une visite, puis issue documentée au suivi ou dans la Linelist")}`, `
      <div class="grid g4" style="margin-bottom:8px">
        ${k("Devenus suspects (cumul)", n, nAll, "contacts listés", "--st-susp")}
        ${k("Suspects devenus cas", conf, n, "suspects", "--st-conf", `${T("soit")} ${pc(allCas ? 100 * conf / allCas : null, 0)} ${T("des contacts devenus cas étaient d’abord signalés suspects")}`)}
        ${k("Suspicion levée (« Non cas »)", inf, n, "suspects", "--st-done")}
        ${k("Issue non documentée", wait, n, "suspects", "--warn", T("À investiguer : résultat du test ou classification à saisir"))}
      </div>
      <div class="stackbar">${[[conf, "--st-conf", "Suspects devenus cas"], [inf, "--st-done", "Suspicion levée"], [wait, "--warn", "Issue non documentée"]].filter(x => x[0]).map(([v, c, t]) => `<i title="${T(t)} : ${nf(v)}" style="width:${100 * v / n}%;background:${col(c)}"></i>`).join("")}</div>`, { cls: "suspects-panel" });
  }
  /* ---- Réconciliation Linelist ↔ Contact tracing ---- */
  function recoPanel() {
    const rc = D.reconciliation || {}; if (!rc.cas) return "";
    const pp = D.preprocessing?.journal || [];
    const visits = rc.visites !== undefined ? rc.visites : (pp.find(x => x.etape && x.etape.startsWith("Lignes de suivi lues")) || {}).apres;
    const gen = (pp.find(x => x.etape === "Génération des candidats (4 passes)") || {}).detail || "";
    // ligne : libellé complet (retour à la ligne), effectif, % avec son dénominateur explicite, barre proportionnelle
    const bar = (label, n, tot, color, note, den) => `<div class="mrow"><div class="mrow-top"><span class="mrow-l">${esc(T(label))}</span><b class="mrow-n">${nf(n)}</b><span class="mrow-p">${den === null ? "" : tot ? `${pc(100 * n / tot, 1)} <span class="muted">${T("de")} ${esc(T(den || "la ligne de base"))}</span>` : "—"}</span></div><div class="track"><i style="width:${tot ? Math.max(.5, Math.min(100, 100 * n / tot)) : 0}%;background:${col(color)}"></i></div>${note ? `<div class="small muted mrow-note">${note}</div>` : ""}</div>`;
    const miss = contacts.filter(c => c.sc && !["Certain", "Probable"].includes(c.lkc) && inProv(c));
    const pz = (rc.par_zone || []).filter(z => z.cas > 0).filter(z => S.province === "Toutes" || (zones().some(x => x.zone_sante === z.zone_sante)));
    return `
    ${panel("Réconciliation Linelist ↔ Contact tracing", T("Contrôle d’exhaustivité : chaque contact, chaque cas index et chaque contact devenu cas est recherché dans l’autre base"), `
      <div class="grid g3 reco-grid" style="margin-bottom:0">
        <div class="reco-col"><h3>${T("1. Contact tracing → cas index")}</h3>
          ${visits ? bar("Visites de suivi lues", visits, visits, "--s1", "", null) : ""}
          ${bar("Contacts uniques consolidés (hors doublons)", rc.contacts, rc.contacts, "--s1", "", null)}
          ${bar("Rattachés à un cas index de la Linelist", rc.contacts_index_linelist, rc.contacts, "--good", "", "contacts")}
          ${bar("Cas index hors Linelist (conservés)", rc.contacts_index_hors_linelist, rc.contacts, "--warn", T("Aucun contact n’est perdu : les contacts sans cas index retrouvé restent visibles sous un cas index externe."), "contacts")}
        </div>
        <div class="reco-col"><h3>${T("2. Contacts déclarés « Confirmé » ou « Suspect » au suivi → Linelist")}</h3>
          ${bar("Déclarés « Confirmé » au suivi", rc.suivi_confirme, rc.contacts, "--st-conf", "", "contacts")}
          ${bar("… retrouvés dans la Linelist (lien certain / probable)", rc.suivi_confirme_retrouves, rc.suivi_confirme, "--good", "", "déclarés « Confirmé »")}
          ${bar("… candidat à vérifier", rc.suivi_confirme_a_verifier, rc.suivi_confirme, "--warn", "", "déclarés « Confirmé »")}
          ${bar("Déclarés « Suspect » au moins une fois", rc.suivi_suspect, rc.contacts, "--st-susp", "", "contacts")}
          ${bar("… retrouvés dans la Linelist (lien certain / probable)", rc.suivi_suspect_retrouves, rc.suivi_suspect, "--good", "", "suspects")}
          ${rc.suivi_suspect_devenus_cas !== undefined ? bar("… devenus cas confirmés / probables", rc.suivi_suspect_devenus_cas, rc.suivi_suspect, "--st-conf", "", "suspects") : ""}
          ${rc.suivi_suspect_infirmes !== undefined ? bar("… suspicion levée (« Non cas »)", rc.suivi_suspect_infirmes, rc.suivi_suspect, "--st-done", "", "suspects") : ""}
          ${rc.suivi_suspect_en_attente !== undefined ? bar("… issue non documentée", rc.suivi_suspect_en_attente, rc.suivi_suspect, "--warn", "", "suspects") : ""}
        </div>
        <div class="reco-col"><h3>${T("3. Cas de la Linelist → contact tracing")}</h3>
          ${bar("Cas confirmés + probables", rc.cas, rc.cas, "--s2", "", null)}
          ${bar("Ayant eux-mêmes des contacts listés", rc.cas_avec_contacts_listes, rc.cas, "--s1", "", "cas")}
          ${bar("Connus comme contacts avant d’être cas", rc.cas_connus_contacts, rc.cas, "--good", "", "cas")}
          ${bar("Source connue (contact listé ou source déclarée)", rc.cas_source_connue, rc.cas, "--s3", "", "cas")}
          ${bar("Déclarent un contact avec un malade, non retrouvés", rc.cas_contact_malade_oui_non_retrouves, rc.cas, "--critical", "", "cas")}
          ${bar("Sans aucun lien (ni source, ni contacts)", rc.cas_sans_lien, rc.cas, "--st-inc", "", "cas")}
        </div>
      </div>
      ${interp("Lecture", [
        `${T("Appariement en 4 passes")} : ${esc(gen)}.`,
        `${T("Contacts « Confirmé » au suivi retrouvés avec certitude")} : <b>${nf(rc.suivi_confirme_retrouves)} / ${nf(rc.suivi_confirme)}</b> ; ${T("les autres sont listés ci-dessous et dans le fichier de validation (onglet « Suivi Confirmé-Suspect non retrouvés ») pour vérification sur le terrain.")}`,
        `<b>${pc(100 * rc.cas_connus_contacts / Math.max(rc.cas, 1), 1)}</b> ${T("des cas étaient connus comme contacts et")} ${pc(100 * rc.cas_avec_contacts_listes / Math.max(rc.cas, 1), 1)} ${T("ont eux-mêmes des contacts listés : la couverture du listage des contacts est l’écart principal à combler.")}`,
        `${nf(rc.cas_contact_malade_oui_non_retrouves)} ${T("cas déclarent un contact avec un malade sans figurer dans aucune liste : priorité pour l’investigation (onglet « Cas contact déclaré non listés »).")}`,
        `${T("Réseau")} : ${nf(rc.reseau_niveau2)} ${T("contacts devenus cas ont à leur tour des contacts listés (développement au niveau suivant du graphe).")}`])}
      ${isPublic ? "" : `<div style="margin-top:12px;display:grid;gap:16px">
        <div><h3 class="small" style="margin:0 0 6px">${T("Contacts « Confirmé » / « Suspect » au suivi non retrouvés avec certitude")}</h3>${table("reco-miss", miss, [
          { k: "id", t: "ID contact" }, { k: "ini", t: "Init." }, { k: "sc", t: "Statut au suivi", v: x => x.sc === "C" ? badge("Confirmé", "b-crit") : badge("Suspect", "b-high"), csv: x => x.sc === "C" ? "Confirmé" : "Suspect" },
          { k: "zs", t: "Zone" }, { k: "lk", t: "Meilleur candidat", v: x => x.lk && caseBy.has(x.lk) ? `<a href="#/journey/${encodeURIComponent(x.lk)}">${esc(caseBy.get(x.lk).id)}</a> ${badge(x.lkc || "", LINKC[x.lkc])}` : "—", csv: x => x.lk ? ((caseBy.get(x.lk) || {}).id || x.lk) : "" },
          { k: "lks", t: "Score", num: true }, { k: "ix", t: "Cas index", v: x => `<a href="#/journey/${encodeURIComponent(x.ix)}">${esc((caseBy.get(x.ix) || {}).id || x.ix)}</a>`, csv: x => (caseBy.get(x.ix) || {}).id || x.ix }],
          { sort: "sc", maxh: 360, search: false })}</div>
        <div><h3 class="small" style="margin:0 0 6px">${T("Couverture par zone de santé")}</h3>${table("reco-zone", pz, [
          { k: "zone_sante", t: "Zone" }, { k: "cas", t: "Cas", num: true },
          { k: "connus_contacts", t: "Connus contacts", num: true, v: x => `${nf(x.connus_contacts)} <span class="muted small">${pc(100 * x.connus_contacts / Math.max(x.cas, 1), 0)}</span>`, sortv: x => x.connus_contacts / Math.max(x.cas, 1) },
          { k: "avec_contacts_listes", t: "Avec contacts listés", num: true, v: x => `${nf(x.avec_contacts_listes)} <span class="muted small">${pc(100 * x.avec_contacts_listes / Math.max(x.cas, 1), 0)}</span>`, sortv: x => x.avec_contacts_listes / Math.max(x.cas, 1) },
          { k: "source_declaree", t: "Source déclarée", num: true }, { k: "contact_malade_non_retrouves", t: "Contact déclaré non listé", num: true }], { sort: "cas", maxh: 360 })}</div>
      </div>`}`, { id: "reco" })}`;
  }
  function progress(v, color) { return v === null || v === undefined ? "—" : `<div class="flex" style="gap:6px;flex-wrap:nowrap"><div class="progress" style="flex:1"><i style="width:${Math.min(100, v)}%;background:${col(color || (v >= 80 ? "--good" : v >= 50 ? "--warn" : "--critical"))}"></i></div><span class="small">${nf(v, 0)} %</span></div>`; }
  function listRows(kind) {
    const n = Number(S.dlPeriod);
    const pz = contacts.filter(c => S.province === "Toutes" || c.prov === S.province);
    if (kind === "suspects") return pz.filter(c => c.st === "Devenu suspect" && (!n || inWin(c.ds, n)));
    if (kind === "nonvus") return pz.filter(c => c.st === "Non vu >3 j" && (!n || inWin(c.vl || c.v1 || c.exp, n)));
    return pz.filter(c => c.st === "Suivi clôturé incomplet" && (!n || inWin(c.fin, n)));
  }
  function downloadList(kind) {
    const rows = listRows(kind), n = Number(S.dlPeriod);
    const idxLbl = c => { const x = caseBy.get(c.ix); return x ? (x.id || c.ix) : String(c.ix).replace(/^EXT-/, ""); };
    const cols = [{ t: T("Zone de santé"), w: 18 }, { t: T("Aire de santé"), w: 20 }, { t: T("ID contact"), w: 26 }, { t: T("Initiales"), w: 9 }, { t: T("Sexe"), w: 10 }, { t: T("Âge"), w: 6 },
      { t: T("Relation"), w: 13 }, { t: T("Type de contact"), w: 24 }, { t: T("ID cas index"), w: 28 }, { t: T("Dernière exposition"), w: 13 }, { t: T("Fin de suivi prévue"), w: 13 }];
    const extra = kind === "suspects" ? [{ t: T("Date devenu suspect"), w: 13 }, { t: T("Dernière visite (vu)"), w: 13 }]
      : kind === "nonvus" ? [{ t: T("Dernière visite (vu)"), w: 13 }, { t: T("Jours sans visite"), w: 10 }, { t: T("Dernier motif non vu"), w: 22 }]
      : [{ t: T("Dernière visite (vu)"), w: 13 }, { t: T("Jours vus / attendus"), w: 12 }, { t: T("Complétude %"), w: 10 }];
    const allCols = [...cols, ...extra, { t: T("Statut de suivi"), w: 18 }, { t: T("Action / observation terrain"), w: 28 }];
    const line = c => [c.zs, c.as, c.id, c.ini, T(c.sexe || ""), c.age, T(c.rel || ""), T(String(c.type || "").replace(/^\d\.\s*/, "")), idxLbl(c), c.exp, c.fin,
      ...(kind === "suspects" ? [c.ds, c.vl] : kind === "nonvus" ? [c.vl || T("jamais"), c.vl ? days(c.vl, REF()) : null, c.rnv] : [c.vl || T("jamais"), `${c.jv}/${c.ja}`, c.comp]), T(c.st), ""];
    const sortFn = (a, b) => String(a.zs || "~").localeCompare(String(b.zs || "~")) || String(a.as || "~").localeCompare(String(b.as || "~")) ||
      (kind === "nonvus" ? String(a.vl || "").localeCompare(String(b.vl || "")) : String(a.ds || a.fin || "").localeCompare(String(b.ds || b.fin || "")));
    const title = { suspects: "Contacts suspects, issue à documenter", nonvus: "Contacts non vus depuis plus de 3 jours (perdus de vue)", incomplet: "Contacts, suivi clôturé incomplet" }[kind];
    const perTxt = n ? `${winStart(n)} → ${REF()} (${n} ${T("derniers jours")})` : T("Toute la période");
    const provs = [...new Set(rows.map(c => c.prov || T("Province non renseignée")))].sort();
    const summary = { name: T("Synthèse"), title: `${T(title)}, ${perTxt}, ${T("situation au")} ${D.meta.cutoff}`, columns: [{ t: T("Province"), w: 18 }, { t: T("Zone de santé"), w: 22 }, { t: T("Contacts"), w: 10 }],
      rows: [] };
    const sheets = provs.map(pv => {
      const g = rows.filter(c => (c.prov || T("Province non renseignée")) === pv).sort(sortFn);
      const byZ = {}; g.forEach(c => { byZ[c.zs || "—"] = (byZ[c.zs || "—"] || 0) + 1; });
      Object.keys(byZ).sort().forEach(z => summary.rows.push([pv, z, byZ[z]]));
      return { name: pv, title: `${T(title)}, ${pv}, ${perTxt}`, columns: allCols, rows: g.map(line) };
    });
    summary.rows.push([T("Total"), "", rows.length]);
    const fname = `${{ suspects: "Contacts_devenus_suspects", nonvus: "Contacts_perdus_de_vue_3j", incomplet: "Suivi_cloture_incomplet" }[kind]}_${S.province === "Toutes" ? "toutes_provinces" : S.province.replace(/\W+/g, "_")}_${n ? n + "j_" : ""}${D.meta.cutoff}`;
    window.HubXLSX.download(fname, [summary, ...sheets]);
  }
  function followupCharts() {
    genChart();
    const tr = (D.followup_trend || []).filter(r => r.province === (S.province === "Toutes" ? "Toutes" : S.province));
    Ch.xy($("#c-fu"), { data: tr, x: "date", xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), height: 250, barWidth: .8,
      series: [{ key: "contacts_a_suivre", label: T("Contacts à suivre"), color: "--seq-2" }, { key: "contacts_vus", label: T("Contacts vus"), color: "--s3" }] });
    Ch.xy($("#c-fu2"), { data: tr, x: "date", xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), height: 250, percent: true, yMax: 100,
      series: [{ key: "taux_vus_pct", label: T("% de contacts vus"), color: "--s1", type: "area" }] });
  }

  /* ================= CAS INDEX ================= */
  function idxRows() {
    let rows = idxCases.filter(inProv);
    if (S.idxZone !== "Toutes") rows = rows.filter(x => x.zone_sante === S.idxZone);
    if (S.idxActive) rows = rows.filter(x => x.actifs > 0);
    if (S.idxConf !== "Toutes") rows = rows.filter(x => S.idxConf === "À vérifier" ? x.confiance !== "Élevée" : x.confiance === S.idxConf);
    if (Number(S.gen)) rows = rows.filter(x => genOk(x.index_key, S.gen));
    const per = Number(S.idxPeriod);
    if (per) rows = rows.filter(x => (byIndex.get(x.index_key) || []).some(y => contactInWin(y, per)));
    return rows.map(x => { const n = NET.info(x.index_key); return { ...x, gen: n.depth, reseau: n.size, reseau_cas: n.cases }; });
  }
  function indexView() {
    const rows = idxRows(), all = idxCases.filter(inProv);
    const zl = ["Toutes", ...new Set(all.map(x => x.zone_sante).filter(Boolean))].sort();
    const sum = k => rows.reduce((s, x) => s + (Number(x[k]) || 0), 0);
    const nAct = sum("actifs"), v24 = sum("vus_24h"), nc = sum("contacts"), dc = sum("devenus_cas");
    const verif = rows.filter(x => x.confiance !== "Élevée").length;
    const med = (() => { const a = rows.map(x => x.contacts).sort((a, b) => a - b); return a.length ? a[Math.floor(a.length / 2)] : null; })();
    const genCount = [1, 2, 3, 4].map(g => ({ g: `G${g}`, n: all.filter(x => NET.depth(x.index_key) === g).length }));
    const filtTxt = [S.idxZone !== "Toutes" ? S.idxZone : "", Number(S.gen) ? `${S.gen} ${T("génération(s)")}` : "", Number(S.idxPeriod) ? `${S.idxPeriod} ${T("derniers jours")}` : "", S.idxActive ? T("suivi en cours") : "", S.idxConf !== "Toutes" ? T(S.idxConf) : ""].filter(Boolean).join(" · ");
    return `
    <section class="panel" style="padding-bottom:10px">
      <div class="flex">
        <label class="field">${T("Zone de santé")}<select data-state="idxZone">${zl.map(z => `<option value="${esc(z)}" ${z === S.idxZone ? "selected" : ""}>${esc(T(z))}</option>`).join("")}</select></label>
        <label class="field">${T("Confiance du lien")}<select data-state="idxConf">${["Toutes", "Élevée", "Moyenne", "À vérifier", "Non retrouvé"].map(z => `<option value="${z}" ${z === S.idxConf ? "selected" : ""}>${T(z)}</option>`).join("")}</select></label>
        <div><div class="small muted" style="margin-bottom:3px">${T("Générations du réseau")}</div>${segBtns("gen", GENS)}</div>
        <div><div class="small muted" style="margin-bottom:3px">${T("Contacts actifs sur la période")}</div>${periodSeg("idxPeriod")}</div>
        <label class="flex small" style="margin-top:14px"><input type="checkbox" data-check="idxActive" ${S.idxActive ? "checked" : ""}> ${T("Suivi en cours uniquement")}</label>
        <button class="btn sm" data-reset-idx style="margin-top:14px">↺ ${T("Réinitialiser les filtres")}</button>
      </div>
      <div class="small muted" style="margin-top:8px">${T("Filtres actifs")} : <b>${filtTxt || T("aucun")}</b>, ${nf(rows.length)} ${T("cas index sur")} ${nf(all.length)}</div>
    </section>
    <div class="grid g5">
      ${kpi("Cas index (filtrés)", nf(rows.length), `${T("Médiane")} ${nf(med)} ${T("contacts par cas index")}`)}
      ${kpi("Contacts listés", nf(nc), `${nf(nAct)} ${T("actifs")} · ${nAct ? pc(100 * v24 / nAct, 0) : "—"} ${T("vus ≤24 h")}`, { color: "--s1" })}
      ${kpi("Perdus de vue > 3 j", nf(sum("non_vus_48h")), T("À rechercher en priorité"), { cls: sum("non_vus_48h") ? "alert" : "good", color: "--st-nv" })}
      ${kpi("Contacts devenus cas", nf(dc), `${T("Taux d’attaque secondaire")} ${nc ? pc(100 * dc / nc, 2) : "—"}`, { color: "--st-conf" })}
      ${kpi("Liens à vérifier", nf(verif), T("Confiance moyenne, faible ou nom discordant"), { cls: verif ? "alert" : "" })}
    </div>
    <div class="grid g2">
      ${panel("Cas index par nombre de générations", T("Profondeur du réseau de contact tracing (tous les cas index de la province) ; cliquer pour filtrer"), `<div class="hbars">${genCount.map(x => `<div class="hbar clickable" data-gen-pick="${x.g.slice(1)}" style="grid-template-columns:60px 1fr 70px"><span>${x.g}</span><div class="track"><i style="width:${Math.max(1, 100 * x.n / Math.max(1, ...genCount.map(y => y.n)))}%;background:${col(["--s1", "--s3", "--s4", "--critical"][Number(x.g.slice(1)) - 1])}"></i></div><b>${nf(x.n)}</b></div>`).join("")}</div><div class="small muted" style="margin-top:6px">${T("G1 = cas index et ses contacts ; G2 = au moins un contact devenu cas a lui-même des contacts listés ; G3, G4 = chaînes de contacts plus longues.")}</div>`)}
      ${panel("Nombre de contacts par cas index", T("Cas index filtrés"), `<div id="c-idx-hist"></div>`, { png: "contacts_par_cas_index" })}
    </div>
    ${panel(Number(S.gen) ? `${T("Graphes des réseaux à")} ${S.gen} ${T("génération(s)")}` : T("Graphes des plus grands réseaux"), `${T("Les 12 premiers cas index filtrés (contacts devenus cas d’abord, puis taille du réseau) ; chaque graphe montre exactement les générations choisies ; cliquer pour ouvrir le parcours")}`, `<div class="grid g3" id="idx-gallery">${rows.slice().sort((a, b) => b.reseau_cas - a.reseau_cas || b.reseau - a.reseau).slice(0, 12).map(x => `<div class="mini-net clickable" data-open-case="${esc(x.index_key)}"><div class="flex between small"><b>${esc(x.id_cas || x.index_key)}</b><span class="badge">G${x.gen}</span></div><div class="small muted">${esc(x.zone_sante || "")} · ${nf(x.reseau)} ${T("contacts")} · ${nf(x.reseau_cas)} ${T("devenus cas")}</div><div class="mini-net-box" data-mini="${esc(x.index_key)}"></div></div>`).join("") || `<div class="empty">${T("Aucun cas index ne correspond aux filtres.")}</div>`}</div>
      ${legend([...STATUS.filter(x => x.k !== "Doublon").map(x => ({ t: x.k, c: x.c, round: true })), { t: "Cas (carré)", c: "--st-conf" }])}`)}
    ${panel("Cas index et leurs contacts", T("Chaque ligne = un cas index aligné sur la Linelist ; cliquer pour ouvrir le parcours et le graphe de contacts"), table("idx", rows, [
        { k: "id_cas", t: "Cas index", v: x => `<b>${esc(x.id_cas || x.index_key)}</b> <span class="muted">${esc(x.initiales || "")}</span>`, csv: x => x.id_cas || x.index_key },
        { k: "classification_std", t: "Classification", v: x => badge(x.dans_linelist ? (x.classification_std || "—") : "Hors Linelist", "", clsColor(x.dans_linelist ? x.classification_std : "Hors Linelist")) + (x.deces ? " " + badge("Décédé", "b-crit") : ""), csv: x => x.classification_std },
        { k: "zone_sante", t: "Zone" }, { k: "gen", t: "Générations", num: true, v: x => `<span class="badge">G${x.gen}</span>`, csv: x => x.gen }, { k: "contacts", t: "Contacts", num: true }, { k: "reseau", t: "Taille du réseau", num: true },
        { k: "statuts", t: "Statuts des contacts", v: x => stackbar(Object.fromEntries(STATUS.map(s => [s.k, x[s.k] || 0]))), csv: x => STATUS.map(s => `${s.k}:${x[s.k] || 0}`).join(" "), sortv: x => x.actifs },
        { k: "actifs", t: "Actifs", num: true }, { k: "non_vus_48h", t: "Non vus >3 j", num: true }, { k: "taux_vus_24h_pct", t: "% vus ≤24 h", num: true, v: x => x.actifs ? pc(x.taux_vus_24h_pct, 0) : "—" },
        { k: "devenus_cas", t: "Devenus cas", num: true }, { k: "fin_suivi", t: "Fin du suivi", v: x => dshort(x.fin_suivi) },
        { k: "confiance", t: "Lien Linelist", v: x => badge(x.confiance || "—", CONF[x.confiance]) + ` <span class="muted small">${esc(T(String(x.methode || "").replace(/ \(.*\)$/, "")))}</span>`, csv: x => `${x.confiance} (${x.methode})` },
        { k: "chaine", t: "Chaîne", v: x => x.chaine ? `<a href="#/chains/${x.chaine}">${x.chaine}</a>` : "—" }],
        { sort: Number(S.gen) > 1 ? "reseau" : "actifs", rowClick: true, rowKey: x => x.index_key, limit: 80, searchText: x => `${x.id_cas} ${x.initiales} ${x.zone_sante}` }), { csv: "idx" })}`;
  }
  function indexCharts() {
    const rows = idxRows();
    const bins = [[1, 5], [6, 10], [11, 20], [21, 30], [31, 50], [51, 100], [101, 1e9]];
    Ch.xy($("#c-idx-hist"), { data: bins.map(([a, b]) => ({ b: b > 1e8 ? `> ${a - 1}` : `${a}–${b}`, n: rows.filter(x => x.contacts >= a && x.contacts <= b).length })), x: "b", height: 200, barWidth: .8,
      series: [{ key: "n", label: T("Cas index"), color: "--s1" }], legend: false, xLabel: (v, r, tip) => tip ? `${v} ${T("contacts")}` : v });
    $$("[data-mini]").forEach(box => {
      const c = caseBy.get(box.dataset.mini); if (!c) return;
      const net = buildNetwork(c, Number(S.gen) || 4, S.idxPeriod);
      Ch.network(box, { nodes: net.nodes.map(n => ({ ...n, sub: n.level === 0 ? n.sub : "" })), links: net.links, rootId: "C:" + c.k, layout: "radial", height: 260, sexIcons: false, ringLabel: () => "", info: `${nf(net.nodes.length - 1)} ${T("nœuds")}`, onSelect: () => go("journey", c.k) });
    });
  }

  /* ================= PARCOURS DU CAS ================= */
  function journeyList() {
    const per = Number(S.jrPeriod);
    return idxCases.filter(inProv).filter(x => genOk(x.index_key, S.gen) && (!per || (byIndex.get(x.index_key) || []).some(y => contactInWin(y, per))))
      .sort((a, b) => NET.info(b.index_key).cases - NET.info(a.index_key).cases || b.actifs - a.actifs || b.contacts - a.contacts);
  }
  function defaultCase() {
    if (Number(S.gen)) { const l = journeyList(); if (l.length) return l[0].index_key; }
    const a = idxCases.filter(inProv).sort((x, y) => (y.classification_std === "Confirmé") - (x.classification_std === "Confirmé") || y.actifs - x.actifs || y.contacts - x.contacts)[0];
    return a ? a.index_key : (cases.find(c => c.cls === "Confirmé") || {}).k;
  }
  function caseLabel(c) { return c ? `${c.id || c.k}` : "—"; }
  function journey() {
    if (!S.caseKey || !caseBy.has(S.caseKey) || (Number(S.gen) && byIndex.has(S.caseKey) && !genOk(S.caseKey, S.gen)) || (Number(S.gen) && !byIndex.has(S.caseKey))) S.caseKey = defaultCase();
    const c = caseBy.get(S.caseKey);
    if (!c) return `<div class="empty">${T("Aucun cas disponible.")}</div>`;
    const ctAll = byIndex.get(c.k) || [];
    const ct = ctAll.filter(x => contactInWin(x, S.jrPeriod));
    const counts = {}; ct.forEach(x => counts[x.st] = (counts[x.st] || 0) + 1);
    const ix = idxBy.get(c.k);
    const per = Number(S.jrPeriod), perTxt = per ? `${T("Période")} : ${dshort(winStart(per))} → ${dshort(REF())} (${per} ${T("derniers jours")})` : T("Toute la période");
    const activeIdx = journeyList();
    const conv = ct.filter(x => x.st === "Devenu confirmé").length;
    const ev = (c.ev || []).find(e => e[0] === "symptomes");
    const srcs = c.src || [];
    const asContact = contacts.filter(x => x.lk === c.k && (x.lkc === "Certain" || x.lkc === "Probable"));
    return `
    <div class="flex between" style="margin-bottom:12px">
      <div class="search-box"><input type="search" id="case-search" placeholder="${T("Rechercher un cas : identifiant, initiales, zone…")}" autocomplete="off"><div id="case-results" class="search-results hide"></div></div>
      <div class="flex small"><span class="muted">${T("Période")}</span>${periodSeg("jrPeriod")}<span class="muted">${T("Générations")}</span>${segBtns("gen", GENS)}
        <select data-state="caseKey" title="${T("Cas index actifs sur la période")}" style="max-width:280px"><option value="">${T("Cas index, période et génération choisies")} (${nf(activeIdx.length)})</option>${activeIdx.slice(0, 400).map(x => `<option value="${esc(x.index_key)}" ${x.index_key === c.k ? "selected" : ""}>${esc(x.id_cas || x.index_key)} · ${esc(x.zone_sante || "")} · G${NET.depth(x.index_key)} · ${nf(NET.info(x.index_key).size)} ${T("contacts")}</option>`).join("")}</select></div>
      <div class="flex small muted">${T("Navigation")} :
        <button class="btn sm" data-nav="prev">← ${T("Cas précédent")}</button><button class="btn sm" data-nav="next">${T("Cas suivant")} →</button></div>
    </div>
    <section class="panel">
      <div class="case-head">
        <div class="avatar" style="background:${col(clsColor(c.cls))}">${esc(c.ini || "?")}</div>
        <div><h2>${esc(c.id || c.k)}</h2><div class="meta">${badge(c.cls || "—", "", clsColor(c.cls))} ${c.dc ? badge("Décédé", "b-crit") : ""} ${c.hcw ? badge("Personnel de santé", "b-info") : ""} ${c.kc ? badge("Était un contact suivi", "b-good") : ""} ${c.ext ? badge("Cas index hors Linelist", "b-high") : ""}
          <span style="margin-left:6px">${c.age !== null && c.age !== undefined ? nf(c.age, c.age < 1 ? 1 : 0) + " " + T("ans") : ""} ${esc(T(c.sexe || ""))} · ${esc([c.prov, c.zs, c.as, c.vil].filter(Boolean).join(" / "))}</span></div></div>
        <div class="flex">${c.ch ? `<a class="btn sm" href="#/chains/${c.ch}">⛓ ${T("Chaîne")} ${c.ch}${c.gen ? " · G" + c.gen : ""}</a>` : ""}<button class="btn sm" data-print>🖨 ${T("Imprimer")}</button></div>
      </div>
      <div class="facts">
        <div class="fact"><span>${T("Début des symptômes")}</span><b>${ev ? dfmt(ev[1]) : "—"}</b></div>
        <div class="fact"><span>${T("Date de rapportage")}</span><b>${dfmt(c.date)}</b></div>
        <div class="fact"><span>${T("Réseau de contact tracing")}</span><b>G${NET.depth(c.k)} · ${nf(NET.info(c.k).size)} ${T("contacts")} · ${nf(NET.info(c.k).cases)} ${T("devenus cas")}</b></div>
        <div class="fact"><span>${T("Contacts listés")}</span><b>${nf(ctAll.length)}${per ? ` <span class="muted small">(${nf(ct.length)} ${T("sur la période")})</span>` : ""}</b></div>
        <div class="fact"><span>${T("Contacts actifs")}</span><b>${nf(ix ? ix.actifs : 0)}</b></div>
        <div class="fact"><span>${T("Contacts devenus cas")}</span><b>${nf(conv)} ${ct.length ? `(${pc(100 * conv / ct.length)})` : ""}</b></div>
        <div class="fact"><span>${T("Devenus suspects (cumul)")}</span><b>${nf(ct.filter(x => x.sc === "S" || x.ds).length)}</b></div>
        <div class="fact"><span>${T("Fin du suivi des contacts")}</span><b>${ix ? dfmt(ix.fin_suivi) : "—"}</b></div>
        <div class="fact"><span>${T("Lien contact tracing ↔ Linelist")}</span><b>${ix ? badge(ix.confiance, CONF[ix.confiance]) : "—"}</b></div>
        <div class="fact"><span>${T("Laboratoire")}</span><b>${esc(c.lab || "—")}</b></div>
      </div>
    </section>
    <div class="grid g21" style="margin-top:14px">
      ${panel("Trajectoire du cas", `${T("Événements datés ; l’écart entre étapes est indiqué en jours")} · <b>${perTxt}</b>`, timelineHTML(c))}
      ${panel("Origine du cas (amont)", T("Cas source identifié par la liste de contacts ou l’investigation"), srcs.length || asContact.length ? `<div class="detail-card">${srcs.map(s => { const sc = caseBy.get(s.k); return `<div class="detail-row"><span>${s.t === "contact" ? T("Listé comme contact de") : T("Source déclarée")}</span><b><a href="#/journey/${encodeURIComponent(s.k)}">${esc(sc ? caseLabel(sc) : s.k)}</a> ${badge(s.c || "", s.t === "contact" ? LINKC[s.c] : "b-info")}</b></div>`; }).join("")}${asContact.length && !srcs.some(s => s.t === "contact") ? asContact.map(x => `<div class="detail-row"><span>${T("Listé comme contact de")}</span><b><a href="#/journey/${encodeURIComponent(x.ix)}">${esc((caseBy.get(x.ix) || {}).id || x.ix)}</a></b></div>`).join("") : ""}</div>` : `<div class="empty">${T("Aucune source identifiée pour ce cas.")}</div>`)}
    </div>
    ${ctAll.length ? panel("Trajectoire du suivi des contacts", `${T("Contacts à suivre, vus et non vus chaque jour")} · ${perTxt}`, `<div id="c-jrtraj"></div>`, { png: "trajectoire_suivi_" + (c.id || c.k) }) : ""}
    <div class="grid g21">
      ${panel("Graphe de contact tracing", T("Cas index au centre ; contacts colorés selon leur statut ; un contact devenu cas ouvre ses propres contacts (niveau suivant)"), `<div id="c-net"></div>
        ${legend([...STATUS.filter(x => x.k !== "Doublon").map(x => ({ t: x.k, c: x.c, round: true })), { t: "Cas (carré)", c: "--st-conf" }, { t: "Cas source (amont)", c: "--s7" }])}${S.netIcons ? `<div class="legend">${["M", "F", "I"].map(k => `<span>${Ch.sexIconHTML(k, col("--ink-2"), 15)}${T(SEXL[k])}</span>`).join("")}<span class="muted">${T("couleur = statut du suivi")}</span></div>` : ""}`,
        { png: "graphe_contacts_" + (c.id || c.k), tools: `${Number(S.gen) ? `<span class="badge">${T("Générations affichées")} : ${S.gen}</span>` : `<label class="small muted">${T("Profondeur")}</label><select data-state="netDepth">${[1, 2, 3, 4].map(n => `<option value="${n}" ${S.netDepth == n ? "selected" : ""}>${T("Niveau")} ${n}</option>`).join("")}</select>`}<div class="seg" data-seg="netLayout"><button data-v="radial" class="${S.netLayout === "radial" ? "on" : ""}">${T("Radial")}</button><button data-v="tree" class="${S.netLayout === "tree" ? "on" : ""}">${T("Arbre")}</button></div><label class="small flex" style="gap:4px"><input type="checkbox" data-check="netIcons" ${S.netIcons ? "checked" : ""}>${T("Homme / femme")}</label>` })}
      ${panel("Nœud sélectionné", T("Cliquer un nœud du graphe"), `<div id="node-detail">${nodeDetail()}</div><h3 class="small" style="margin:16px 0 6px">${T("Statut des contacts directs")}</h3>${stackbar(counts)}${legend(STATUS.filter(x => counts[x.k]).map(x => ({ t: x.k, c: x.c, n: counts[x.k] })))}`)}
    </div>
    ${panel("Contacts du cas index", `${T("Suivi individuel sur 21 jours, pseudonymisé")} · ${perTxt}`, table("jr-ct", ct, [
      { k: "ixs", t: "ID index", v: x => `<span class="nowrap">${esc(ixBase(x))}</span>`, csv: x => ixBase(x), sortv: x => ixBase(x) },
      { k: "id", t: "ID contact", v: x => `<b>${esc(x.id)}</b> <span class="muted">${esc(x.ini)}</span>`, csv: x => x.id }, { k: "age", t: "Âge", num: true, d: 0 }, { k: "sexe", t: "Sexe" },
      { k: "rel", t: "Relation" }, { k: "type", t: "Exposition", v: x => esc(T(String(x.type || "—").replace(/^\d\.\s*/, ""))) + (x.hr ? " " + badge("Haut risque", "b-high") : "") + (x.hosp ? " " + badge("Soins", "b-info") : ""), csv: x => x.type },
      { k: "as", t: "Aire" }, { k: "exp", t: "Dernière exposition", v: x => dshort(x.exp) }, { k: "fin", t: "Fin de suivi", v: x => dshort(x.fin) },
      { k: "comp", t: "Jours vus / attendus", v: x => `<div class="flex" style="gap:6px;flex-wrap:nowrap"><div class="progress" style="width:80px"><i style="width:${x.ja ? Math.min(100, 100 * x.jv / x.ja) : 0}%;background:${col(stColor(x.st))}"></i></div><span class="small">${x.jv}/${x.ja}</span></div>`, sortv: x => x.comp, csv: x => `${x.jv}/${x.ja}` },
      { k: "vl", t: "Dernier vu", v: x => x.vl ? dshort(x.vl) : T("jamais") }, { k: "st", t: "Statut", v: x => statusBadge(x.st), csv: x => x.st },
      { k: "lk", t: "Rapprochement Linelist", v: x => x.lk && caseBy.has(x.lk) ? `<a href="#/journey/${encodeURIComponent(x.lk)}">${esc(caseBy.get(x.lk).id)}</a> ${badge(x.lkc, LINKC[x.lkc])}` : (x.lk ? badge(x.lkc, LINKC[x.lkc]) : "—"), csv: x => x.lk ? `${(caseBy.get(x.lk) || {}).id || x.lk} (${x.lkc})` : "" }],
      { sort: "st", rowClick: true, rowKey: x => x.k, selected: x => x.k === S.nodeSel, maxh: 460 }), { csv: "jr-ct" })}
    ${contactListPanel()}`;
  }
  /* ID du cas index tel que saisi dans la base de suivi des contacts (sinon ID de la Linelist rapprochée) */
  function ixBase(x) { return x.ixs || (caseBy.get(x.ix) || {}).id || String(x.ix || "").replace(/^EXT-/, "") || "—"; }
  /* Liste de tous les contacts avec l'ID de leur cas index : depuis le début de l'épidémie ou pour des dates choisies */
  function contactListPanel() {
    const first = contacts.reduce((m, x) => (x.exp && (!m || x.exp < m) ? x.exp : m), "") || D.meta.plage_donnees?.[0] || "";
    const last = REF();
    const d1 = S.jlD1 || "", d2 = S.jlD2 || "";
    const base = S.jlBase === "v1" ? "v1" : "exp";
    const pz = contacts.filter(x => (S.province === "Toutes" || x.prov === S.province));
    const zl = ["Toutes", ...[...new Set(pz.map(x => x.zs).filter(Boolean))].sort()];
    if (!zl.includes(S.jlZone)) S.jlZone = "Toutes";
    const stl = ["Tous", ...STATUS.map(x => x.k).filter(k => pz.some(x => x.st === k))];
    const rows = pz.filter(x => (S.jlZone === "Toutes" || x.zs === S.jlZone) && (S.jlSt === "Tous" || x.st === S.jlSt)
      && (!d1 || (x[base] && x[base] >= d1)) && (!d2 || (x[base] && x[base] <= d2)));
    const nIdx = new Set(rows.map(x => x.ix)).size, nDev = rows.filter(x => x.sc === "C").length;
    const perTxt = d1 || d2 ? `${T("du")} ${d1 ? dfmt(d1) : dfmt(first)} ${T("au")} ${dfmt(d2 || last)}` : `${T("depuis le début de l’épidémie")} (${dfmt(first)} → ${dfmt(last)})`;
    const Q = [["all", "Depuis le début"], ["7", "7 j"], ["14", "14 j"], ["21", "21 j"], ["28", "28 j"], ["42", "42 j"], ["90", "90 j"]];
    const qOn = k => k === "all" ? (!d1 && !d2) : (d2 === last && d1 === addDays(last, -(Number(k) - 1)));
    return panel("Liste des contacts et de leur cas index", `${T("ID du cas index selon la base de suivi, ID du contact et rapprochement avec la Linelist")} · <b>${perTxt}</b>`, `
      <div class="filters jl-filters">
        <label class="small muted">${T("Date de référence")}<select data-state="jlBase"><option value="exp" ${base === "exp" ? "selected" : ""}>${T("Dernière exposition")}</option><option value="v1" ${base === "v1" ? "selected" : ""}>${T("Début du suivi (1re visite)")}</option></select></label>
        <label class="small muted">${T("Du")}<input type="date" data-state="jlD1" value="${esc(d1)}" min="${esc(first)}" max="${esc(last)}"></label>
        <label class="small muted">${T("au")}<input type="date" data-state="jlD2" value="${esc(d2)}" min="${esc(first)}" max="${esc(last)}"></label>
        <div class="seg">${Q.map(([k, t]) => `<button type="button" data-jlq="${k}" class="${qOn(k) ? "on" : ""}">${T(t)}</button>`).join("")}</div>
        <label class="small muted">${T("Zone de santé")}<select data-state="jlZone">${zl.map(z => `<option value="${esc(z)}" ${z === S.jlZone ? "selected" : ""}>${esc(T(z))}</option>`).join("")}</select></label>
        <label class="small muted">${T("Statut")}<select data-state="jlSt">${stl.map(z => `<option value="${esc(z)}" ${z === S.jlSt ? "selected" : ""}>${esc(T(z))}</option>`).join("")}</select></label>
      </div>
      <div class="small muted" style="margin:6px 0 8px">${nf(rows.length)} ${T("contacts")} · ${nf(nIdx)} ${T("cas index")} · ${nf(nDev)} ${T("devenus cas confirmés")}${S.province !== "Toutes" ? ` · ${T("Province")} : ${esc(S.province)}` : ""}</div>
      ${table("jr-all", rows, [
        { k: "ixs", t: "ID index", v: x => `<b class="nowrap">${esc(ixBase(x))}</b>`, csv: x => ixBase(x), sortv: x => ixBase(x), txt: x => ixBase(x) },
        { k: "ix", t: "Cas index dans la Linelist", v: x => caseBy.has(x.ix) ? `<a href="#/journey/${encodeURIComponent(x.ix)}">${esc(caseBy.get(x.ix).id || x.ix)}</a> ${x.ic ? badge(x.ic, CONF[x.ic]) : ""}` : `<span class="muted">${T("Hors Linelist")}</span>`, csv: x => caseBy.has(x.ix) ? `${caseBy.get(x.ix).id || x.ix} (${x.ic || ""})` : T("Hors Linelist"), txt: x => (caseBy.get(x.ix) || {}).id || "" },
        { k: "id", t: "ID contact", v: x => `<b>${esc(x.id)}</b> <span class="muted">${esc(x.ini || "")}</span>`, csv: x => x.id, txt: x => `${x.id} ${x.ini || ""}` },
        { k: "age", t: "Âge", num: true, d: 0 }, { k: "sexe", t: "Sexe" }, { k: "rel", t: "Relation" },
        { k: "zs", t: "Zone de santé" }, { k: "as", t: "Aire" },
        { k: "exp", t: "Dernière exposition", v: x => dshort(x.exp), csv: x => x.exp || "" }, { k: "v1", t: "1re visite", v: x => x.v1 ? dshort(x.v1) : "—", csv: x => x.v1 || "" },
        { k: "fin", t: "Fin de suivi", v: x => dshort(x.fin), csv: x => x.fin || "" },
        { k: "st", t: "Statut", v: x => statusBadge(x.st), csv: x => x.st },
        { k: "lk", t: "Devenu cas (Linelist)", v: x => x.lk && caseBy.has(x.lk) ? `<a href="#/journey/${encodeURIComponent(x.lk)}">${esc(caseBy.get(x.lk).id)}</a>` : "—", csv: x => x.lk ? ((caseBy.get(x.lk) || {}).id || x.lk) : "" }],
        { sort: "exp", rowClick: true, rowKey: x => x.ix, maxh: 520, limit: 100, searchText: x => `${ixBase(x)} ${(caseBy.get(x.ix) || {}).id || ""} ${x.id} ${x.ini || ""} ${x.zs || ""} ${x.as || ""}` })}`,
      { csv: "jr-all", id: "jr-all-panel" });
  }
  function timelineHTML(c) {
    const EVL = { symptomes: ["Début des symptômes", "--s2"], notification: ["Notification", "--s1"], investigation: ["Investigation", "--s7"], prelevement: ["Prélèvement", "--s4"], laboratoire: ["Résultat laboratoire", "--s3"], admission: ["Admission (CTE)", "--s5"], sortie: ["Sortie / issue", "--st-done"], rapportage: ["Rapportage", "--muted"] };
    let ev = (c.ev || []).filter(e => e[1]);
    const ct = byIndex.get(c.k) || [];
    const lastExp = ct.map(x => x.exp).filter(Boolean).sort().pop(), fin = ct.map(x => x.fin).filter(Boolean).sort().pop();
    if (ct.length && ct[0].v1) ev.push(["contacts", ct.map(x => x.v1).filter(Boolean).sort()[0], "Début du suivi des contacts", "--s6"]);
    if (fin) ev.push(["finsuivi", fin, "Fin prévue du suivi des contacts", "--good"]);
    const per = Number(S.jrPeriod);
    if (per) {
      // événements du cas dans la fenêtre + activité quotidienne de suivi des contacts
      ev = ev.filter(e => inWin(e[1], per));
      const days_ = [...new Set(ct.flatMap(x => [...(x.vu || []), ...(x.nv || [])]).filter(d => inWin(d, per)))].sort();
      days_.forEach(d => { const v = ct.filter(x => (x.vu || []).includes(d)).length, n = ct.filter(x => (x.nv || []).includes(d)).length; ev.push(["jour", d, `${T("Suivi")} : ${v} ${T("vus")}${n ? ` · ${n} ${T("non vus")}` : ""}`, n > v ? "--st-nv" : "--st-v24"]); });
      ct.filter(x => inWin(x.ds, per)).forEach(x => ev.push(["susp", x.ds, `${T("Contact devenu suspect")} (${x.ini})`, "--st-susp"]));
    }
    if (!ev.length) return `<div class="empty">${per ? T("Aucun événement pour ce cas sur la période choisie.") : T("Aucun événement daté.")}</div>`;
    ev.sort((a, b) => a[1].localeCompare(b[1]));
    const span = days(ev[0][1], ev[ev.length - 1][1]);
    const items = ev.map((e, i) => {
      const [lbl, c2] = e[2] ? [e[2], e[3]] : (EVL[e[0]] || [e[0], "--muted"]);
      const gap = i ? days(ev[i - 1][1], e[1]) : null;
      return `${i ? `<div class="tl-gap"><span>${gap ? "+" + gap + " " + T("j") : T("même jour")}</span></div>` : ""}<div class="tl-ev"><i style="background:${col(c2)}"></i><b>${esc(T(lbl))}</b><time>${dfmt(e[1])}</time></div>`;
    }).join("");
    return `<div class="tl">${items}</div><div class="small muted" style="margin-top:8px">${T("Durée totale")} : ${nf(span)} ${T("jours")}${lastExp ? ` · ${T("dernière exposition d’un contact")} : ${dshort(lastExp)}` : ""}</div>`;
  }
  function buildNetwork(c, depthMax, period) {
    depthMax = depthMax || (Number(S.gen) || S.netDepth); period = period === undefined ? S.jrPeriod : period;
    const nodes = [], links = [], seenCase = new Set([c.k]), maxNodes = 900;
    const ctitle = x => `<b>${esc(x.id)}</b> · ${esc(x.ini)}<div class="row"><span>${T("Statut")}</span><b>${esc(T(x.st))}</b></div><div class="row"><span>${T("Relation")}</span><b>${esc(T(x.rel || "—"))}</b></div><div class="row"><span>${T("Zone / aire")}</span><b>${esc([x.zs, x.as].filter(Boolean).join(" / "))}</b></div><div class="row"><span>${T("Jours vus")}</span><b>${x.jv}/${x.ja}</b></div>${x.lk ? `<div class="row"><span>${T("Lien Linelist")}</span><b>${esc(T(x.lkc))}</b></div>` : ""}`;
    nodes.push({ id: "C:" + c.k, level: 0, shape: "case", label: c.ini, sub: c.id, color: clsColor(c.cls), sex: c.sexe, selected: S.nodeSel === "C:" + c.k, title: `<b>${esc(c.id)}</b><div>${esc(T(c.cls))}</div><div>${esc([c.zs, c.as].filter(Boolean).join(" / "))}</div>`, ref: { type: "case", k: c.k } });
    (c.src || []).forEach((s, i) => { const sc = caseBy.get(s.k); const id = "S:" + s.k + i; nodes.push({ id, level: -1, shape: "source", label: sc ? sc.ini : "?", sub: sc ? sc.id : s.k, color: "--s7", sex: sc ? sc.sexe : null, title: `<b>${T("Cas source")}</b> · ${esc(sc ? sc.id : s.k)}<div>${esc(T(s.t === "contact" ? "Listé comme contact" : "Source déclarée"))}</div>`, ref: { type: "case", k: s.k } }); links.push({ source: id, target: "C:" + c.k, up: true }); });
    const expand = (caseKey, parentId, level) => {
      const ct = (byIndex.get(caseKey) || []).filter(x => x.st !== "Doublon" && contactInWin(x, period));
      ct.forEach(x => {
        if (nodes.length > maxNodes) return;
        const id = "K:" + x.k + "@" + level;
        const linked = x.lk && (x.lkc === "Certain" || x.lkc === "Probable") ? caseBy.get(x.lk) : null;
        nodes.push({ id, parent: parentId, level, shape: linked && ["Confirmé", "Probable"].includes(linked.cls) ? "case" : "contact", label: x.ini, sub: x.id.slice(-6),
          color: stColor(x.st), ring: linked ? "--ink" : null, selected: S.nodeSel === x.k, title: ctitle(x), ref: { type: "contact", k: x.k }, sex: x.sexe });
        links.push({ source: parentId, target: id, strong: x.st === "Devenu confirmé" });
        if (linked && level < depthMax && !seenCase.has(linked.k) && byIndex.has(linked.k)) { seenCase.add(linked.k); expand(linked.k, id, level + 1); }
      });
    };
    expand(c.k, "C:" + c.k, 1);
    nodes.forEach(n => { if (n.parent === undefined && n.level > 0) n.parent = "C:" + c.k; if (n.level === -1) n.parent = null; });
    return { nodes, links };
  }
  function nodeDetail() {
    const k = S.nodeSel; if (!k) return `<div class="muted small">${T("Aucun nœud sélectionné.")}</div>`;
    const x = contactBy.get(k);
    if (x) {
      const lc = x.lk ? caseBy.get(x.lk) : null;
      const rows = [["ID contact", x.id], ["Initiales", x.ini], ["Âge / sexe", `${x.age ?? "—"} ${T("ans")} · ${T(x.sexe || "—")}`], ["Relation", T(x.rel || "—")], ["Exposition", T(String(x.type || "—").replace(/^\d\.\s*/, ""))],
        ["Circonstance", T(String(x.circ || "—").replace(/^\d\.\s*/, ""))], ["Zone / aire", [x.zs, x.as].filter(Boolean).join(" / ")], ["Dernière exposition", dfmt(x.exp)], ["Fin de suivi", dfmt(x.fin)],
        ["Jours vus / attendus", `${x.jv} / ${x.ja}`], ["Dernière visite (vu)", x.vl ? dfmt(x.vl) : T("jamais")], ["Motif non vu", x.rnv || "—"], ["Lien au cas index", `${T(x.ic || "")} · ${T(String(x.im || "").replace(/ \(.*\)$/, ""))}`]];
      return `<div class="detail-card"><div>${statusBadge(x.st)}</div>${rows.map(([a, b]) => `<div class="detail-row"><span>${T(a)}</span><b>${esc(b)}</b></div>`).join("")}
        ${x.lk ? `<div class="notice ${x.lkc === "À vérifier" ? "warn" : ""}"><b>${T("Rapprochement Linelist")} : ${esc(T(x.lkc))}</b> (${T("score")} ${nf(x.lks)} %)<br>${lc ? `<a href="#/journey/${encodeURIComponent(x.lk)}">${esc(lc.id)}</a> · ${esc(T(lc.cls))}` : ""}${x.lkp ? `<br><span class="small">${esc(x.lkp)}</span>` : ""}</div>` : ""}</div>`;
    }
    const c = caseBy.get(k);
    if (c) return `<div class="detail-card"><div class="detail-row"><span>${T("Cas")}</span><b><a href="#/journey/${encodeURIComponent(c.k)}">${esc(c.id)}</a></b></div><div class="detail-row"><span>${T("Classification")}</span><b>${esc(T(c.cls))}</b></div><div class="detail-row"><span>${T("Zone")}</span><b>${esc(c.zs || "—")}</b></div><div class="detail-row"><span>${T("Contacts listés")}</span><b>${nf(c.nc)}</b></div></div>`;
    return "";
  }
  function journeyCharts() {
    const c = caseBy.get(S.caseKey); if (!c) return;
    const ctAll = (byIndex.get(c.k) || []).filter(x => x.st !== "Doublon");
    if ($("#c-jrtraj") && ctAll.length) {
      const per = Number(S.jrPeriod);
      let d0 = per ? winStart(per) : ctAll.map(x => x.exp || x.v1).filter(Boolean).sort()[0];
      const d1 = REF(), rows = [];
      if (d0 && !per && days(d0, d1) > 60) d0 = addDays(d1, -59);
      for (let d = d0; d && d <= d1; d = addDays(d, 1)) {
        rows.push({ date: d, a_suivre: ctAll.filter(x => x.exp && x.fin && x.exp < d && x.fin >= d).length,
          vus: ctAll.filter(x => (x.vu || []).includes(d)).length, non_vus: ctAll.filter(x => (x.nv || []).includes(d)).length,
          suspects: ctAll.filter(x => x.ds === d).length });
      }
      Ch.xy($("#c-jrtraj"), { data: rows, x: "date", height: 230, xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), xLabelWidth: 48,
        series: [{ key: "vus", label: T("Contacts vus"), color: "--st-v24" }, { key: "non_vus", label: T("Contacts non vus (visite sans contact)"), color: "--st-nv" },
          { key: "suspects", label: T("Devenus suspects"), color: "--st-susp" }, { key: "a_suivre", label: T("Contacts à suivre"), color: "--s1", type: "line" }] });
    }
    const net = buildNetwork(c);
    Ch.network($("#c-net"), { nodes: net.nodes, links: net.links, rootId: "C:" + c.k, layout: S.netLayout, ringLabel: i => `${T("Niveau")} ${i}`, sexIcons: S.netIcons,
      info: `${nf(net.nodes.length - 1)} ${T("nœuds · molette = zoom · glisser = déplacer")}`,
      onSelect: n => { if (n.ref.type === "contact") { S.nodeSel = n.ref.k; $("#node-detail").innerHTML = nodeDetail(); $$("tr[data-row^='jr-ct|']").forEach(tr => tr.classList.toggle("selected", tr.dataset.row === "jr-ct|" + n.ref.k)); } else if (n.ref.k !== c.k) go("journey", n.ref.k); else { S.nodeSel = c.k; $("#node-detail").innerHTML = nodeDetail(); } } });
    const inp = $("#case-search"), res = $("#case-results");
    const pool = cases.filter(x => inProv(x)).sort((a, b) => (b.nc - a.nc));
    let hl = 0, list = [];
    const show = () => {
      const q = norm(inp.value); if (!q) { res.classList.add("hide"); return; }
      list = pool.filter(x => norm(`${x.id} ${x.ini} ${x.zs} ${x.as}`).includes(q)).slice(0, 25);
      res.innerHTML = list.map((x, i) => `<button data-k="${esc(x.k)}" class="${i === hl ? "hl" : ""}"><span><b>${esc(x.id)}</b> · ${esc(x.ini)} <span class="muted">${esc(x.zs || "")}</span></span><span>${badge(x.cls, "", clsColor(x.cls))} <span class="muted small">${nf(x.nc)} ${T("contacts")}</span></span></button>`).join("") || `<div class="muted small" style="padding:10px">${T("Aucun résultat")}</div>`;
      res.classList.remove("hide");
    };
    inp.addEventListener("input", () => { hl = 0; show(); });
    inp.addEventListener("keydown", e => { if (e.key === "ArrowDown") { hl = Math.min(hl + 1, list.length - 1); show(); e.preventDefault(); } if (e.key === "ArrowUp") { hl = Math.max(hl - 1, 0); show(); e.preventDefault(); } if (e.key === "Enter" && list[hl]) go("journey", list[hl].k); if (e.key === "Escape") res.classList.add("hide"); });
    res.addEventListener("click", e => { const b = e.target.closest("button[data-k]"); if (b) go("journey", b.dataset.k); });
  }

  /* ================= CHAÎNES ================= */
  function chainsView() {
    const ch = D.chains || {}, st = ch.stats || {}, si = ch.intervalle_seriel || {};
    const rows = (ch.resume || []).filter(x => (S.province === "Toutes" || String(x.provinces || "").includes(S.province)) && (!Number(S.gen) || x.generations === Number(S.gen)));
    if (!S.chain || !rows.some(x => x.chaine === S.chain)) S.chain = (rows[0] || {}).chaine || "";
    const cur = rows.find(x => x.chaine === S.chain) || {};
    const r = D.riposte || {};
    return `
    <div class="grid g5">
      ${kpi("Chaînes reconstituées", nf(st.chaines), `${nf(st.cas_dans_chaines)} ${T("cas reliés")}`)}
      ${kpi("Chaînes de 3 cas ou plus", nf(st.chaines_3plus), `${T("jusqu’à")} ${nf(st.generations_max)} ${T("générations")}`)}
      ${kpi("Chaînes actives (21 j)", nf(st.actives_21j), T("Dernier cas depuis moins de 21 jours"), { cls: st.actives_21j ? "alert" : "" })}
      ${kpi("Intervalle sériel médian", si.mediane !== undefined ? nf(si.mediane, 1) + " j" : "—", si.n ? `IQR ${nf(si.q1)}–${nf(si.q3)} j · n = ${nf(si.n)}` : "")}
      ${kpi("Nouveaux cas avec source connue", pc(r.pct_nouveaux_cas_source_connue), T("Confirmés 14 j : contact listé ou source déclarée"), { cls: r.pct_nouveaux_cas_source_connue < 50 ? "alert" : "", meter: r.pct_nouveaux_cas_source_connue })}
    </div>
    <div class="flex" style="margin-bottom:10px"><span class="small muted">${T("Générations de la chaîne")}</span>${segBtns("gen", GENS)}<span class="small muted">${nf(rows.length)} ${T("chaînes")}</span></div>
    <div class="grid g12">
      ${panel("Liste des chaînes", T("Cliquer pour afficher la chaîne"), table("ch", rows, [{ k: "chaine", t: "Chaîne" }, { k: "cas", t: "Cas", num: true }, { k: "deces", t: "Décès", num: true }, { k: "generations", t: "Gén.", num: true }, { k: "dernier_cas", t: "Dernier cas", v: x => dshort(x.dernier_cas) }, { k: "active_21j", t: "Active", v: x => x.active_21j ? badge("Active", "b-crit") : badge("Éteinte", "") }, { k: "zones", t: "Zones", wrap: true }],
        { sort: "cas", rowClick: true, rowKey: x => x.chaine, selected: x => x.chaine === S.chain, maxh: 640 }), { csv: "ch" })}
      ${panel(`${T("Chaîne")} ${esc(S.chain)}`, `${nf(cur.cas)} ${T("cas")} · ${nf(cur.generations)} ${T("générations")} · ${esc(cur.zones || "")}`, `<div id="c-chain"></div>${legend([{ t: "Confirmé", c: "--st-conf" }, { t: "Probable", c: "--s5" }, { t: "Décédé (anneau)", c: "--ink" }, { t: "Lien contact suivi → cas", c: "--st-conf" }, { t: "Lien source déclarée", c: "--line-2" }])}<div class="legend">${["M", "F", "I"].map(k => `<span>${Ch.sexIconHTML(k, col("--ink-2"), 15)}${T(SEXL[k])}</span>`).join("")}</div>`,
        { png: "chaine_" + S.chain, tools: `<div class="seg" data-seg="chainLayout"><button data-v="time" class="${S.chainLayout === "time" ? "on" : ""}">${T("Chronologique")}</button><button data-v="tree" class="${S.chainLayout === "tree" ? "on" : ""}">${T("Générations")}</button></div>` })}
    </div>
    ${panel("Intervalle sériel", T("Jours entre le début des symptômes du cas source et du cas secondaire (dernière barre : 40 j et plus)"), `<div id="c-si"></div><div class="notice">${T("Un lien représente une relation épidémiologique documentée (contact suivi retrouvé comme cas, ou source déclarée lors de l’investigation), pas une preuve génomique de transmission.")}</div>`, { png: "intervalle_seriel" })}`;
  }
  function chainsCharts() {
    const ch = D.chains || {};
    const hm = new Map((ch.intervalle_seriel?.histogramme || []).map(x => [x.jours, x.paires]));
    Ch.histogram($("#c-si"), { data: Array.from({ length: 41 }, (_, i) => ({ jours: i === 40 ? "40+" : i, paires: hm.get(i) || 0 })), x: "jours", y: "paires", label: T("Paires de cas"), height: 220, xLabel: v => v, xLabelWidth: 26 });
    if (!S.chain) return;
    const members = cases.filter(c => c.ch === S.chain), set = new Set(members.map(c => c.k));
    const L = (ch.liens || []).filter(l => set.has(l.source) && set.has(l.target));
    const parentOf = {}; L.forEach(l => { if (!parentOf[l.target]) parentOf[l.target] = l.source; });
    const nodes = members.map(c => ({ id: c.k, parent: parentOf[c.k] || null, level: (c.gen || 1) - 1, shape: "case", label: c.ini, sex: c.sexe, sub: (c.id || "").slice(-9), color: clsColor(c.cls), ring: c.dc ? "--ink" : null,
      t: c.dde ? new Date(c.dde).getTime() : null, title: `<b>${esc(c.id)}</b><div>${esc(T(c.cls))}${c.dc ? " · " + T("décédé") : ""}</div><div>${T("Début")} : ${dfmt(c.dde)}</div><div>${esc(c.zs || "")}</div><div>${T("Génération")} ${c.gen || "?"}</div>`, ref: { type: "case", k: c.k } }));
    const links = L.map(l => ({ source: l.source, target: l.target, strong: String(l.type).includes("Contact") }));
    if (!nodes.length) { $("#c-chain").innerHTML = `<div class="empty">${T(isPublic ? "Graphe individuel non publié dans la version publique." : "Aucune donnée")}</div>`; return; }
    Ch.network($("#c-chain"), { nodes, links, rootId: (nodes.find(n => !n.parent) || {}).id, layout: S.chainLayout === "time" ? "time" : "tree", height: 520, sexIcons: S.netIcons,
      info: `${nodes.length} ${T("cas · cliquer un cas pour ouvrir son parcours")}`, onSelect: n => go("journey", n.ref.k) });
  }

  /* ================= DYNAMIQUE DE TRANSMISSION (approche RECON) ================= */
  const DY = D.dynamique || {}, RC = D.reconstruction || {};
  const SEXL = { M: "Hommes", F: "Femmes", I: "Sexe non renseigné" }, SEXC = { M: "--sex-m", F: "--sex-f", I: "--sex-i" };
  const AGEC = ["#3288BD", "#9ED1A3", "#FDAE61", "#E8684F", "#B0213A", "--sex-i"];
  const fmtR = v => v === null || v === undefined ? "—" : nf(v, 2);
  const ci = (a, b, d = 2) => (a === null || a === undefined) ? "" : `[${nf(a, d)}, ${nf(b, d)}]`;
  const sexIco = (s, size) => Ch.sexIconHTML(s, col(SEXC[s] || "--sex-i"), size);
  function dyGroups() { return DY.groupes || []; }
  function dyGroup() {
    const gs = dyGroups();
    if (S.province !== "Toutes" && S._lastProv !== S.province) { S._lastProv = S.province; if (gs.some(g => g.id === "P:" + S.province)) S.dynG = "P:" + S.province; }
    if (S.province === "Toutes" && S._lastProv && S._lastProv !== "Toutes") { S._lastProv = "Toutes"; S.dynG = "National"; }
    if (!gs.some(g => g.id === S.dynG)) S.dynG = "National";
    return gs.find(g => g.id === S.dynG) || { id: "National", nom: "National", niveau: "National" };
  }
  function groupSelect() {
    const gs = dyGroups(), lv = ["National", "Province", "Zone de santé"];
    return `<label class="field">${T("Territoire")}<select data-state="dynG">${lv.map(l => { const o = gs.filter(g => g.niveau === l); return o.length ? `<optgroup label="${esc(T(l))}">${o.map(g => `<option value="${esc(g.id)}" ${S.dynG === g.id ? "selected" : ""}>${esc(T(g.nom))} (${nf(g.cas)})</option>`).join("")}</optgroup>` : ""; }).join("")}</select></label>`;
  }
  function seriesRows(gid) {
    const s = (DY.series || {})[gid]; if (!s) return [];
    return s.observes.map((v, i) => ({ date: addDays(s.debut, i), obs: v, corr: s.corriges[i], comp: s.completude[i], imp: s.imputes[i], notif: s.notification[i] }));
  }
  const firstIdx = (rows, f) => { const i = rows.findIndex(f); return i < 0 ? null : i; };
  const segBtns = (key, opts) => `<div class="seg" data-seg="${key}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(S[key]) === String(v) ? "on" : ""}">${T(t)}</button>`).join("")}</div>`;
  const interp = (title, items, q) => `<div class="interp"><b>${T(title)}</b><ul>${items.filter(Boolean).map(x => `<li>${x}</li>`).join("")}</ul>${q ? `<span class="q">${q}</span>` : ""}</div>`;
  const stat = (label, value, sub) => `<div class="stat"><span>${T(label)}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const pctS = v => (v >= 0 ? "+" : "") + nf(v, 1) + " %";

  function growthFit() {
    const g = ((DY.croissance || {})[S.dynG] || {})[S.growBase];
    if (!g) return {};
    const fits = g.fits || {}; let w = S.growWin;
    if (!fits[w]) w = fits["12s"] ? "12s" : "tout";
    return { g, fit: fits[w], win: w };
  }
  function growthText(f, name) {
    if (!f || f.r === undefined) return [];
    const up = f.sens === "croissance", down = f.sens === "decroissance";
    const dbl = f.sens === "incertain" ? "" : f.temps_doublement ? `${T("temps de doublement")} ${nf(f.temps_doublement, 1)} ${T("j")}${f.temps_doublement_ic95 ? ` (IC 95 % ${nf(f.temps_doublement_ic95[0], 1)}, ${f.temps_doublement_ic95[1] ? nf(f.temps_doublement_ic95[1], 1) : "∞"} ${T("j")})` : ""}` : "";
    const half = f.sens === "incertain" ? "" : f.temps_demi ? `${T("temps de division par deux")} ${nf(f.temps_demi, 1)} ${T("j")}${f.temps_demi_ic95 ? ` (IC 95 % ${nf(f.temps_demi_ic95[0], 1)}, ${f.temps_demi_ic95[1] ? nf(f.temps_demi_ic95[1], 1) : "∞"} ${T("j")})` : ""}` : "";
    return [
      `${T("Taux de croissance journalier")} r = <b>${nf(f.r, 4)}</b> ${ci(f.r_ic95[0], f.r_ic95[1], 4)}, ${T("soit une variation hebdomadaire de")} <b>${pctS(f.variation_hebdo_pct)}</b> ${ci(f.variation_hebdo_ic95[0], f.variation_hebdo_ic95[1], 1)} ; ${dbl || half || T("aucune tendance nette")}.`,
      up ? `<b>${T("Croissance exponentielle significative")}</b> : ${T("l’intervalle de confiance de r est entièrement positif.")}` : down ? `<b>${T("Décroissance significative")}</b> : ${T("l’intervalle de confiance de r est entièrement négatif.")}` : `<b>${T("Tendance non significative")}</b> : ${T("l’intervalle de confiance de r contient 0 (plateau ou données insuffisantes) ; le temps de doublement n’est pas interprétable.")}`,
      f.R_implicite ? `${T("R implicite (Wallinga & Lipsitch, intervalle sériel retenu)")} : <b>${fmtR(f.R_implicite)}</b> ${f.R_implicite_ic95 && f.R_implicite_ic95[0] ? ci(f.R_implicite_ic95[0], f.R_implicite_ic95[1]) : ""}.` : "",
      `${T("Ajustement sur")} ${nf(f.semaines)} ${T("semaines")} (${dshort(f.debut)} → ${dshort(f.fin)}), R² = ${nf(f.r2, 2)}${f.zeros_ignores ? ` ; ${f.zeros_ignores} ${T("semaine(s) à 0 cas ignorée(s)")}` : ""}.`
    ];
  }

  function dynamicsView() {
    const grp = dyGroup(), gid = grp.id;
    const rt = (DY.rt || {})[gid] || {}, cons = rt.dernier_consolide || {}, last = rt.dernier || {};
    const lik = (DY.R_vraisemblance || {})[gid] || {}, l28 = lik["28j"] || {};
    const pj = (DY.projections || {})[gid] || {}, p14 = (pj.totaux || {})["14j"] || {};
    const { fit } = growthFit();
    const siu = DY.intervalle_seriel_utilise || {}, imp = DY.imputation || {};
    const winOpts = [["6s", "6 sem."], ["12s", "12 sem."], ["pic", "Depuis le pic"], ["split", "2 phases"], ["tout", "Tout"]];
    const rtTrend = cons.mediane === undefined ? "" : cons.q975 < 1 ? T("transmission en recul (R < 1 avec ≥ 97,5 % de probabilité)") : cons.q025 > 1 ? T("transmission en expansion (R > 1 avec ≥ 97,5 % de probabilité)") : T("transmission proche du seuil (R ≈ 1)");
    return `
    <div class="flex between" style="margin-bottom:12px">
      <div class="flex">${groupSelect()}</div>
      <div class="small muted">${T("Cas confirmés et probables par date de début des symptômes")} · ${nf(imp.dds_imputee)} ${T("dates imputées")} (${pc(imp.pct_imputee, 0)}) · ${T("dernier jour consolidé")} : ${dshort(cons.date)}</div>
    </div>
    <div class="grid g5">
      ${rtRefKpi("rtm")}
      ${kpi("Rt EpiEstim 7 j (expert)", cons.mediane !== undefined ? fmtR(cons.mediane) : "—", cons.mediane !== undefined ? `IC 95 % ${fmtR(cons.q025)}, ${fmtR(cons.q975)} · ${dshort(cons.date)} · P(R>1) = ${pc(100 * cons.p_sup_1, 0)}` : "", { cls: cons.q025 > 1 ? "alert" : cons.q975 < 1 ? "good" : "", color: "--rc-rt" })}
      ${kpi("Rt provisoire (derniers jours)", last.mediane !== undefined ? fmtR(last.mediane) : "—", last.mediane !== undefined ? `IC 95 % ${fmtR(last.q025)}, ${fmtR(last.q975)} · ${dshort(last.date)} · ${T("à confirmer")}` : "", { color: "--muted" })}
      ${kpi("Variation hebdomadaire", fit && fit.r !== undefined ? pctS(fit.variation_hebdo_pct) : fit && fit.apres ? pctS(fit.apres.variation_hebdo_pct) : "—", fit && fit.r !== undefined ? (fit.sens === "croissance" ? `${T("Doublement")} ${nf(fit.temps_doublement, 0)} ${T("j")} · ` : fit.sens === "decroissance" ? `${T("Division par deux")} ${nf(fit.temps_demi, 0)} ${T("j")} · ` : "") + `${T(fit.sens === "croissance" ? "croissance significative" : fit.sens === "decroissance" ? "décroissance significative" : "tendance non significative (plateau)")} · ${T(S.growWin === "6s" ? "6 sem." : S.growWin === "12s" ? "12 sem." : S.growWin === "pic" ? "depuis le pic" : "toute la période")}` : T("Modèle à 2 phases"), { color: "--s2" })}
      ${kpi("R (vraisemblance, 28 j)", l28.R_ml !== undefined ? fmtR(l28.R_ml) : "—", l28.R_ml !== undefined ? `IC 95 % ${fmtR(l28.ic95[0])}, ${fmtR(l28.ic95[1])} · ${nf(l28.cas, 0)} ${T("cas")}` : "", { color: "--rc-r1" })}
      ${kpi("Cas projetés sur 14 jours", p14.mediane !== undefined ? nf(p14.mediane) : "—", p14.mediane !== undefined ? `${T("Intervalle 80 %")} ${nf(p14.q10)}, ${nf(p14.q90)} · P(0 ${T("cas")}) ${pc(100 * p14.p_aucun_cas, 0)}` : "", { color: "--s7" })}
    </div>
    ${rt.dernier_consolide ? `<div class="notice ${cons.q025 > 1 ? "crit" : ""}"><b>${T("Synthèse")}, ${esc(T(grp.nom))}</b> : ${rtTrend}. ${T("Intervalle sériel utilisé")} : ${nf(siu.moyenne, 1)} ± ${nf(siu.ecart_type, 1)} ${T("j")} (${esc(T(siu.source || ""))}). ${T("Les derniers jours restent incomplets malgré la correction du retard de notification : privilégier le Rt consolidé pour la décision.")}</div>` : ""}

    ${panel("Courbe épidémique hebdomadaire et ajustement log-linéaire", T("incidence::fit, régression du logarithme de l’incidence hebdomadaire ; la courbe et sa bande donnent la tendance exponentielle et son IC 95 %"),
      `<div id="c-grow"></div><div class="statgrid" id="grow-stats"></div><div id="grow-interp"></div>`,
      { png: "croissance_loglineaire", tools: `${segBtns("growBase", [["dds", "Début des symptômes (corrigé)"], ["notification", "Notification"]])}${segBtns("growWin", winOpts)}` })}

    ${panel("Courbe épidémique quotidienne, hommes et femmes", T("Un carré = un cas lorsque les effectifs sont faibles (incidence::plot, show_cases) ; zone grisée = jours encore incomplets"),
      `<div id="c-dsex"></div><div id="dsex-interp"></div>`,
      { png: "courbe_quotidienne_sexe", tools: `${segBtns("dyStack", [["sexe", "Sexe"], ["age", "Classe d’âge"]])}${segBtns("dyBase", [["o", "Début des symptômes"], ["n", "Notification"]])}${segBtns("dyDays", [["30", "30 j"], ["60", "60 j"], ["120", "120 j"]])}` })}

    ${panel("Nombre de reproduction effectif Rt (EpiEstim)", T("Fenêtres glissantes de 7 jours, intervalle sériel paramétrique avec incertitude ; en haut l’incidence, en bas Rt (médiane, IC 50 % et 95 %), ligne pointillée : seuil R = 1"),
      `<div class="chart-stack"><div id="c-rt-inc"></div><div id="c-rt"></div></div><div id="rt-interp"></div>`,
      { png: "rt_epiestim", tools: `${segBtns("rtDays", [["60", "60 j"], ["120", "120 j"], ["200", "Tout"]])}${gid === "National" ? `<label class="small flex" style="gap:4px"><input type="checkbox" data-check="siCmp" ${S.siCmp ? "checked" : ""}>${T("Comparer SI OMS 2014")}</label>` : ""}` })}

    <div class="grid g2">
      ${panel("Vraisemblance de R (earlyR)", T("R supposé constant sur la fenêtre ; ligne verticale : seuil R = 1"), `<div id="c-rlik"></div><div id="rlik-interp"></div>`, { png: "vraisemblance_R", tools: segBtns("rlWin", [["14j", "14 j"], ["28j", "28 j"], ["tout", "Tout"]]) })}
      ${panel("Force d’infection λ", T("λt = Σ I(t−s)·w(s) : cas attendus si R = 1 (barres) ; cas observés (tiges pointillées)"), `<div id="c-lambda"></div><div id="lambda-interp"></div>`, { png: "force_infection" })}
    </div>

    ${panel("Projections à court terme (processus de branchement)", `${T("projections::project, 1 000 simulations, R tiré du posterior du dernier Rt consolidé et supposé constant")} · ${T("départ")} ${dshort(pj.depart)}`,
      `<div id="c-proj"></div><div id="proj-table"></div><div id="proj-interp"></div>`,
      { png: "projections", tools: segBtns("projH", [["14", "14 j"], ["30", "30 j"]]) })}

    <div class="grid g2">
      ${panel("Intervalle sériel", T("Histogramme (saumon) et loi gamma discrétisée ajustée (points violets), epitrix::fit_disc_gamma" + " · " + T("Ensemble des données (national)")), `<div id="c-si-fit"></div><div id="si-sum"></div>`, { png: "intervalle_seriel_ajuste" })}
      ${panel("Période d’incubation", T("Dernière exposition déclarée du contact → début des symptômes du cas (contacts devenus cas, lien certain ou probable)" + " · " + T("Ensemble des données (national)")), `<div id="c-inc-fit"></div><div id="inc-sum"></div>`, { png: "incubation_ajustee" })}
    </div>
    ${panel("Autres délais épidémiologiques", T("Distribution observée et loi gamma discrétisée ajustée (cas débutés il y a plus de 30 jours pour limiter la troncature)" + " · " + T("Ensemble des données (national)")), `<div id="c-dl-fit"></div><div id="dl-sum"></div>`,
      { png: "delais_ajustes", tools: `<select data-state="distK">${[["dds_notification", "Début des symptômes → notification"], ["dds_prelevement", "Début des symptômes → prélèvement"], ["dds_admission", "Début des symptômes → admission (CTE)"], ["prelevement_resultat", "Prélèvement → résultat de laboratoire"], ["admission_sortie", "Admission → sortie / issue"]].map(([k, t]) => `<option value="${k}" ${S.distK === k ? "selected" : ""}>${T(t)}</option>`).join("")}</select>` })}

    ${demoPanels()}`;
  }

  function demoPanels() {
    const dm = DY.demographie || {}, sx = dm.par_sexe || [], ct = dm.contacts_par_sexe || [];
    const card = r => `<div class="sexcard"><div>${sexIco(r.code, 40)}</div><div><div class="flex between"><b>${T(SEXL[r.code])}</b><span class="big">${nf(r.cas)}</span></div>
      <div class="row"><span>${T("Part des cas")}</span><b>${pc(r.pct, 1)}</b></div>
      <div class="row"><span>${T("Décès")}</span><b>${nf(r.deces)}</b></div>
      <div class="row"><span>${T("Létalité")}</span><b>${pc(r.letalite_pct, 1)} <span class="muted small">${ci(r.letalite_ic95[0], r.letalite_ic95[1], 1)}</span></b></div>
      <div class="row"><span>${T("Âge médian (IQR)")}</span><b>${nf(r.age_median, 0)} ${T("ans")} <span class="muted small">(${nf(r.age_q1, 0)}–${nf(r.age_q3, 0)})</span></b></div>
      <div class="row"><span>${T("Personnels de santé")}</span><b>${nf(r.agents_sante)}</b></div>
      ${r.connus_contacts !== null && r.connus_contacts !== undefined ? `<div class="row"><span>${T("Connus comme contacts")}</span><b>${nf(r.connus_contacts)} (${pc(100 * r.connus_contacts / Math.max(r.cas, 1), 1)})</b></div>` : ""}</div></div>`;
    const m = sx.find(r => r.code === "M"), f = sx.find(r => r.code === "F"), tst = dm.test_letalite_sexe;
    const items = m && f ? [
      `${T("Rapport de masculinité")} (H/F) : <b>${nf(dm.sex_ratio_MF, 2)}</b>, ${dm.sex_ratio_MF < 1 ? T("les femmes sont majoritaires parmi les cas, ce qui est classique pour Ebola (soins aux malades, rites funéraires).") : T("les hommes sont majoritaires parmi les cas.")}`,
      `${T("Létalité")} : ${T("hommes")} ${pc(m.letalite_pct, 1)} vs ${T("femmes")} ${pc(f.letalite_pct, 1)}${tst ? ` (χ² = ${nf(tst.chi2, 2)}, p = ${tst.p < .001 ? "< 0,001" : nf(tst.p, 3)}, ${tst.p < .05 ? T("différence statistiquement significative") : T("différence non significative")})` : ""}.`,
      ct.length ? `${T("Contacts devenus cas")} : ${ct.filter(c => c.code !== "I").map(c => `${T(SEXL[c.code])} ${pc(c.taux_pct, 2)} ${ci(c.taux_ic95[0], c.taux_ic95[1], 2)}`).join(" · ")}.` : ""
    ] : [];
    const ctTable = ct.length ? `<h3 class="small" style="margin:14px 0 4px">${T("Contacts suivis par sexe")}</h3><div class="table-wrap"><table class="rsum"><thead><tr><th>${T("Sexe")}</th><th>${T("Contacts")}</th><th>${T("Devenus cas")}</th><th>${T("Taux")} (IC 95 %)</th><th>${T("Devenus suspects")}</th><th>${T("Âge médian")}</th></tr></thead><tbody>${ct.map(r => `<tr><td>${sexIco(r.code, 14)} ${T(SEXL[r.code])}</td><td>${nf(r.contacts)}</td><td>${nf(r.devenus_cas)}</td><td>${pc(r.taux_pct, 2)} <span class="muted">${ci(r.taux_ic95[0], r.taux_ic95[1], 2)}</span></td><td>${nf(r.devenus_suspects)}</td><td>${nf(r.age_median, 0)}</td></tr>`).join("")}</tbody></table></div>` : "";
    const ages = (dm.par_age || []).filter(r => r.classe_age !== "Inconnu");
    const ageTable = ages.length ? `<div class="table-wrap" style="margin-top:10px"><table class="rsum"><thead><tr><th>${T("Âge")}</th><th>${sexIco("M", 13)} ${T("cas")}</th><th>${sexIco("M", 13)} ${T("létalité")}</th><th>${sexIco("F", 13)} ${T("cas")}</th><th>${sexIco("F", 13)} ${T("létalité")}</th></tr></thead><tbody>${ages.map(r => `<tr><td>${esc(r.classe_age)}</td><td>${nf(r.cas_M)}</td><td>${pc(r.letalite_M, 1)}</td><td>${nf(r.cas_F)}</td><td>${pc(r.letalite_F, 1)}</td></tr>`).join("")}</tbody></table></div>` : "";
    return `<div class="grid g2">
      ${panel("Hommes et femmes, profil des cas", T("Cas confirmés et probables ; létalité avec intervalle de Wilson à 95 %") + " · " + T("Ensemble des données (national)"), `<div class="sexcards">${sx.filter(r => r.code !== "I").map(card).join("")}</div>${ctTable}${interp("Lecture", items)}`)}
      ${panel("Létalité par classe d’âge et sexe", T("Classes d’âge des practicals RECON (0–10, 11–20, 21–30, 31–40, 41+)") + " · " + T("Ensemble des données (national)"), `<div id="c-cfr-age"></div>${ageTable}`, { png: "letalite_age_sexe" })}
    </div>`;
  }

  function distChart(id, d, opt = {}) {
    const box = $(id); if (!box) return;
    if (!d || !d.histogramme) { box.innerHTML = `<div class="empty">${T("Données insuffisantes")}</div>`; return; }
    const n = d.n || 1, fitp = d.ajustement && d.ajustement.pmf;
    const maxK = Math.min(60, Math.max(15, ...d.histogramme.map((v, i) => v ? i : 0)) + 3);
    const rows = Array.from({ length: maxK + 1 }, (_, k) => ({ k, freq: d.histogramme[k] / n, fit: fitp ? fitp[k] : null, ref: opt.ref ? opt.ref[k] : null }));
    Ch.xy(box, { data: rows, x: "k", height: 240, barWidth: .98, barStroke: "--surface", xLabel: (v, r, tip) => tip ? `${v} ${T("jours")}` : v, xLabelWidth: 26, digits: 3, yFmt: v => nf(v, 2),
      series: [{ key: "freq", label: T("Distribution observée (proportion)"), color: "--rc-salmon" }, ...(fitp ? [{ key: "fit", label: T("Gamma discrétisée ajustée"), color: "--rc-purple", type: "line", dash: "5 4", markers: true, r: 2.6 }] : []),
        ...(opt.ref ? [{ key: "ref", label: opt.refLabel, color: "--ink-2", type: "line", dash: "2 3", markers: false, width: 1.5 }] : [])] });
  }
  function discGammaJS(mean, sd, nmax = 60) {
    // CDF gamma par intégration numérique (pour la courbe de référence)
    const sh = (mean / sd) ** 2, sc = sd * sd / mean, lg = lgamma(sh), pdf = x => x <= 0 ? 0 : Math.exp((sh - 1) * Math.log(x) - x / sc - lg - sh * Math.log(sc));
    const out = []; for (let k = 0; k <= nmax; k++) { let s = 0; for (let j = 0; j < 20; j++) s += pdf(k + (j + .5) / 20) / 20; out.push(s); } return out;
  }
  function lgamma(z) { const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; if (z < .5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z); z -= 1; let x = c[0]; for (let i = 1; i < g + 2; i++) x += c[i] / (z + i); const t = z + g + .5; return .5 * Math.log(2 * Math.PI) + (z + .5) * Math.log(t) - t + Math.log(x); }
  function distSummary(d, ref) {
    if (!d || !d.resume) return `<div class="muted small">${T("Données insuffisantes")} (n = ${nf(d ? d.n : 0)})</div>`;
    const r = d.resume, f = d.ajustement || {};
    return `<table class="rsum"><thead><tr><th>${T("Résumé")}</th><th>Min.</th><th>1st Qu.</th><th>${T("Médiane")}</th><th>${T("Moyenne")}</th><th>3rd Qu.</th><th>Max.</th><th>n</th></tr></thead>
      <tbody><tr><td>${T("Observé")}</td><td>${nf(r.min)}</td><td>${nf(r.q1, 1)}</td><td>${nf(r.mediane, 1)}</td><td>${nf(r.moyenne, 2)}</td><td>${nf(r.q3, 1)}</td><td>${nf(r.max)}</td><td>${nf(d.n)}</td></tr></tbody></table>
      ${f.moyenne ? `<div class="statgrid">${stat("Moyenne μ (gamma)", `${nf(f.moyenne, 2)} ${T("j")}`, `IC 95 % ${nf(f.moyenne_ic95[0], 2)}, ${nf(f.moyenne_ic95[1], 2)}`)}${stat("Écart-type σ", `${nf(f.ecart_type, 2)} ${T("j")}`, `CV = ${nf(f.cv, 3)}`)}${stat("Forme / échelle", `${nf(f.shape, 3)} / ${nf(f.scale, 3)}`, `log-vraisemblance ${nf(f.loglik, 1)}`)}${stat("Médiane / 95e percentile", `${nf(f.mediane, 1)} / ${nf(f.p95, 1)} ${T("j")}`, "")}</div>` : ""}
      ${(d.exclus_negatifs || d.exclus_sup_60 || d.exclus_inf_1) ? `<div class="small muted" style="margin-top:6px">${T("Exclus")} : ${nf(d.exclus_negatifs || 0)} ${T("valeurs négatives")} · ${nf(d.exclus_sup_60 || 0)} > 60 ${T("j")}${d.exclus_inf_1 ? ` · ${nf(d.exclus_inf_1)} < 1 ${T("j")} (${T("exposition déclarée après le début des symptômes")})` : ""}</div>` : ""}
      ${ref ? `<div class="interp"><b>${T("Comparaison")}</b> : ${ref}</div>` : ""}`;
  }

  function dynamicsCharts() {
    const grp = dyGroup(), gid = grp.id;
    const rows = seriesRows(gid);
    const lastDay = (DY.series || {})[gid]?.dernier_jour_fiable;
    /* --- croissance log-linéaire --- */
    const { g, fit, win } = growthFit();
    if (g && $("#c-grow")) {
      const wk = g.semaines.map(r => ({ week: r.week, n: r.n }));
      const put = (f, k) => (f?.ajuste || []).forEach(a => { const r = wk.find(x => x.week === a.week); if (r) { r["fit" + k] = a.fit; r["lo" + k] = a.lo; r["hi" + k] = a.hi; } });
      const split = win === "split" && fit && fit.avant;
      if (split) { put(fit.avant, 1); put(fit.apres, 2); } else if (fit) put(fit, 1);
      Ch.xy($("#c-grow"), { data: wk, x: "week", height: 290, xLabel: (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v), tipSkipNull: true,
        bands: [{ lo: "lo1", hi: "hi1", color: "--s2", label: T("IC 95 % de l’ajustement"), opacity: .18 }, ...(split ? [{ lo: "lo2", hi: "hi2", color: "--s7", label: T("IC 95 %, phase 2"), opacity: .18 }] : [])],
        vlines: split ? [{ x: fit.separation, color: "--ink-2", label: T("Changement de phase") }] : [],
        series: [{ key: "n", label: S.growBase === "dds" ? T("Cas / semaine (début des symptômes, corrigé)") : T("Cas / semaine (notification)"), color: "--rc-bar" },
          { key: "fit1", label: split ? T("Phase 1 (croissance)") : T("Ajustement log-linéaire"), color: "--s2", type: "line", markers: false, width: 2.5 },
          ...(split ? [{ key: "fit2", label: T("Phase 2"), color: "--s7", type: "line", markers: false, width: 2.5 }] : [])] });
      const fs = split ? [["Phase 1", fit.avant], ["Phase 2", fit.apres]] : [["", fit]];
      $("#grow-stats").innerHTML = fs.filter(x => x[1]).map(([lab, f]) => [
        stat(`${lab ? T(lab) + " · " : ""}r ${T("par jour")}`, nf(f.r, 4), ci(f.r_ic95[0], f.r_ic95[1], 4)),
        stat(`${lab ? T(lab) + " · " : ""}${T("Variation hebdomadaire")}`, pctS(f.variation_hebdo_pct), ci(f.variation_hebdo_ic95[0], f.variation_hebdo_ic95[1], 1)),
        stat(`${lab ? T(lab) + " · " : ""}${f.r >= 0 ? T("Temps de doublement") : T("Temps de division par deux")}`, f.sens === "incertain" ? T("non interprétable") : f.r >= 0 ? (f.temps_doublement ? nf(f.temps_doublement, 1) + " " + T("j") : "—") : (f.temps_demi ? nf(f.temps_demi, 1) + " " + T("j") : "—"),
          f.r >= 0 ? (f.temps_doublement_ic95 ? `[${nf(f.temps_doublement_ic95[0], 1)}, ${f.temps_doublement_ic95[1] ? nf(f.temps_doublement_ic95[1], 1) : "∞"}]` : "") : (f.temps_demi_ic95 ? `[${nf(f.temps_demi_ic95[0], 1)}, ${f.temps_demi_ic95[1] ? nf(f.temps_demi_ic95[1], 1) : "∞"}]` : "")),
        stat(`${lab ? T(lab) + " · " : ""}${T("R implicite")}`, fmtR(f.R_implicite), f.R_implicite_ic95 && f.R_implicite_ic95[0] ? ci(f.R_implicite_ic95[0], f.R_implicite_ic95[1]) : ""),
        stat(`${lab ? T(lab) + " · " : ""}R²`, nf(f.r2, 3), `${nf(f.semaines)} ${T("semaines")}`)].join("")).join("");
      const items = split ? [`${T("Meilleure séparation en deux phases (incidence::fit_optim_split) le")} <b>${dfmt(fit.separation)}</b>.`, ...growthText(fit.avant).slice(0, 2).map(x => `${T("Phase 1")}, ${x}`), ...growthText(fit.apres).slice(0, 3).map(x => `${T("Phase 2")}, ${x}`)] : growthText(fit);
      $("#grow-interp").innerHTML = interp("Interprétation", [...items, S.growBase === "dds" ? T("Base « début des symptômes » : les semaines dont la complétude moyenne est < 80 % sont exclues ; l’incidence est corrigée du retard de notification.") : T("Base « notification » : reflète aussi l’effort de détection et les retards de saisie ; la semaine en cours est exclue.")],
        T("Limites : modèle exponentiel simple (pas de saturation), sensible aux changements de détection ; le temps de doublement n’a de sens que si r est significativement différent de 0."));
    }
    /* --- courbe quotidienne hommes / femmes --- */
    if ($("#c-dsex")) {
      const E = DY.epicourbes || {}, nd = Number(S.dyDays), base = S.dyBase;
      const end = D.meta.cutoff, start = addDays(end, -(nd - 1));
      const match = r => gid === "National" || (gid.startsWith("P:") ? r[2] === gid.slice(2) : r[3] === gid.slice(2));
      const map = new Map(); for (let d = start; d <= end; d = addDays(d, 1)) map.set(d, { date: d, M: 0, F: 0, I: 0, a0: 0, a1: 0, a2: 0, a3: 0, a4: 0, a5: 0 });
      (E.quotidien || []).forEach(r => { if (r[0] !== base || !map.has(r[1]) || !match(r)) return; const o = map.get(r[1]); o[r[4]] += r[7]; o["a" + r[5]] += r[7]; });
      const data = [...map.values()];
      const compOf = d => { const x = rows.find(y => y.date === d); return x ? x.comp : 1; };
      const prov = base === "o" ? firstIdx(data, r => compOf(r.date) < .9) : Math.max(0, data.length - 3);
      const series = S.dyStack === "age" ? (DY.classes_age || []).map((a, i) => ({ key: "a" + i, label: a === "Inconnu" ? T("Âge inconnu") : a + " " + T("ans"), color: AGEC[i] }))
        : ["M", "F", "I"].map(k => ({ key: k, label: T(SEXL[k]), color: SEXC[k] }));
      Ch.xy($("#c-dsex"), { data, x: "date", stacked: true, showCases: true, height: 260, xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), xLabelWidth: 52, series,
        shade: prov !== null ? { from: prov, label: T("incomplet") } : null });
      const tot = data.reduce((s, r) => ({ M: s.M + r.M, F: s.F + r.F, I: s.I + r.I }), { M: 0, F: 0, I: 0 });
      const all = tot.M + tot.F + tot.I;
      $("#dsex-interp").innerHTML = interp("Lecture", [`${T("Sur les")} ${nd} ${T("derniers jours")} (${esc(T(grp.nom))}) : <b>${nf(all)}</b> ${T("cas")}, ${sexIco("M", 14)} ${nf(tot.M)} ${T("hommes")} (${pc(100 * tot.M / Math.max(all, 1), 0)}) · ${sexIco("F", 14)} ${nf(tot.F)} ${T("femmes")} (${pc(100 * tot.F / Math.max(all, 1), 0)})${tot.I ? ` · ${nf(tot.I)} ${T("non renseignés")}` : ""}.`,
        base === "o" ? T("Par date de début des symptômes, les derniers jours sont sous-estimés tant que les cas n’ont pas été notifiés (zone grisée).") : T("Par date de notification, les 3 derniers jours peuvent être incomplets (saisie en cours).")]);
    }
    /* --- Rt --- */
    const rt = (DY.rt || {})[gid];
    if (rt && $("#c-rt")) {
      const nd = Number(S.rtDays);
      const R = rt.lignes.map(a => Object.fromEntries(rt.cols.map((c, i) => [c, a[i]]))).slice(-nd);
      if (S.siCmp && rt.sensibilite_si_oms) { const m = new Map(rt.sensibilite_si_oms.map(a => [a[0], a])); R.forEach(r => { const x = m.get(r.date); if (x) { r.oms = x[1]; } }); }
      const prov = firstIdx(R, r => r.provisoire);
      const inc = R.map(r => { const x = rows.find(y => y.date === r.date) || {}; return { date: r.date, obs: x.obs, corr: x.corr }; });
      Ch.xy($("#c-rt-inc"), { data: inc, x: "date", height: 150, xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), shade: prov !== null ? { from: prov, label: T("provisoire") } : null,
        series: [{ key: "obs", label: T("Cas observés (début des symptômes)"), color: "--rc-bar" }, { key: "corr", label: T("Corrigés du retard de notification"), color: "--s2", type: "line", markers: false }] });
      Ch.xy($("#c-rt"), { data: R, x: "date", height: 250, digits: 2, xLabel: (v, r, tip) => tip ? `${T("Fenêtre se terminant le")} ${dfmt(v)}` : dshort(v),
        shade: prov !== null ? { from: prov, label: T("provisoire") } : null,
        bands: [{ lo: "q025", hi: "q975", color: "--rc-rt", label: T("IC crédible 95 %"), opacity: .22 }, { lo: "q25", hi: "q75", color: "--rc-rt", label: T("IC 50 %"), opacity: .3 }],
        hlines: [{ y: 1, color: "--ink-2", dash: "6 4", label: "R = 1" }],
        tipExtra: r => `<div class="row"><span>P(R > 1)</span><b>${pc(100 * r.p_sup_1, 0)}</b></div><div class="row"><span>${T("Cas dans la fenêtre")}</span><b>${nf(r.cas_fenetre, 0)}</b></div>`,
        series: [{ key: "mediane", label: T("Rt médian"), color: "--rc-rt", type: "line", markers: false, width: 2.4 }, ...(S.siCmp && rt.sensibilite_si_oms ? [{ key: "oms", label: T("Rt médian avec SI OMS 2014 (15,3 ± 9,3 j)"), color: "--ink-2", type: "line", dash: "4 3", markers: false }] : [])] });
      const c = rt.dernier_consolide || {}, l = rt.dernier || {};
      const R7 = R.filter(r => !r.provisoire); const prev = R7.length > 14 ? R7[R7.length - 15] : null;
      $("#rt-interp").innerHTML = interp("Interprétation", [
        c.mediane !== undefined ? `${T("Dernier Rt consolidé")} (${dfmt(c.date)}) : <b>${fmtR(c.mediane)}</b> ${ci(c.q025, c.q975)} ; P(R > 1) = <b>${pc(100 * c.p_sup_1, 0)}</b>.` : "",
        prev ? `${T("Il y a deux semaines")} : ${fmtR(prev.mediane)} ${ci(prev.q025, prev.q975)} → ${c.mediane < prev.mediane ? T("baisse") : T("hausse")} ${T("de la transmission")}.` : "",
        l.mediane !== undefined && l.provisoire ? `${T("Les fenêtres les plus récentes")} (${T("zone grisée")}) ${T("donnent")} ${fmtR(l.mediane)} ${ci(l.q025, l.q975)} : ${T("valeur provisoire, généralement sous-estimée tant que les notifications tardives ne sont pas saisies.")}` : "",
        c.mediane !== undefined ? (c.q975 < 1 ? T("Chaque cas génère en moyenne moins d’un cas secondaire : l’épidémie décroît si les mesures sont maintenues.") : c.q025 > 1 ? T("Chaque cas génère en moyenne plus d’un cas secondaire : l’épidémie croît ; renforcer isolement, suivi des contacts et vaccination en anneau.") : T("R est proche de 1 : situation d’équilibre fragile, un relâchement peut relancer la croissance.")) : "",
        S.siCmp ? T("Sensibilité : avec l’intervalle sériel plus long de l’OMS (2014), Rt s’écarte davantage de 1 (plus haut en croissance, plus bas en décroissance) ; le sens de la tendance est inchangé.") : ""
      ], T("Limites (EpiEstim) : suppose une détection constante et des cas tous locaux ; mélange des zones dans l’estimation nationale ; sensibilité au choix de l’intervalle sériel."));
    }
    /* --- earlyR --- */
    const lk = (DY.R_vraisemblance || {})[gid];
    if (lk && $("#c-rlik")) {
      const L0 = lk[S.rlWin] || lk["28j"] || lk.tout;
      if (L0) {
        const Sx = L0.cas, Lm = Sx / L0.R_ml, se = Math.sqrt(Sx) / Lm;
        const lo = Math.max(0.001, Math.min(L0.ic95[0] - 4 * se, .97)), hi = Math.max(L0.ic95[1] + 4 * se, 1.03);
        const grid = Array.from({ length: 161 }, (_, i) => lo + (hi - lo) * i / 160);
        const llm = Sx * Math.log(L0.R_ml) - L0.R_ml * Lm;
        const data = grid.map(R => ({ R: R.toFixed(R < 10 ? 3 : 2), v: Math.exp(Sx * Math.log(R) - R * Lm - llm) }));
        const idxOf = v => grid.reduce((b, R, i) => Math.abs(R - v) < Math.abs(grid[b] - v) ? i : b, 0);
        Ch.xy($("#c-rlik"), { data, x: "R", height: 250, digits: 3, xLabel: (v, r, tip) => tip ? `R = ${nf(Number(v), 3)}` : nf(Number(v), 2), xLabelWidth: 54, yFmt: v => nf(v, 1),
          series: [{ key: "v", label: T("Vraisemblance relative"), color: "--rc-purple", type: "area", markers: false }],
          vlines: [{ i: idxOf(1), color: "--rc-r1", label: "R = 1", dash: "0" }, { i: idxOf(L0.R_ml), color: "--ink-2", label: `${T("MV")} ${nf(L0.R_ml, 3)}`, dy: 14 }, { i: idxOf(L0.ic95[0]), color: "--muted", dash: "2 3" }, { i: idxOf(L0.ic95[1]), color: "--muted", dash: "2 3" }] });
        $("#rlik-interp").innerHTML = interp("Interprétation", [`${T("Estimation du maximum de vraisemblance")} : <b>R = ${nf(L0.R_ml, 3)}</b> ${ci(L0.ic95[0], L0.ic95[1], 3)} ${T("sur")} ${L0.fenetre_jours} ${T("jours")} (${nf(L0.cas, 0)} ${T("cas")}) ; P(R > 1) = ${pc(100 * L0.p_sup_1, 1)}.`,
          (L0.ic95[1] < 1) ? T("R = 1 est en dehors de l’intervalle : la décroissance est nette sur cette fenêtre.") : (L0.ic95[0] > 1) ? T("R = 1 est en dehors de l’intervalle : la croissance est nette sur cette fenêtre.") : T("R = 1 est compatible avec les données de cette fenêtre."),
          S.rlWin === "tout" ? T("Sur toute la période, R constant est une hypothèse forte (earlyR est conçu pour le début d’épidémie) : comparer avec Rt.") : T("Comparer la fenêtre de 14 j à celle de 28 j : une valeur plus basse sur 14 j indique un ralentissement récent (ou des notifications tardives).")],
          T("Hypothèse clé : R constant et intervalle sériel connu, c’est la principale limite soulignée dans les practicals RECON."));
      }
      const lam = (lk.lambda || []).map(a => ({ date: a[0], lam: a[1], obs: a[2] })).slice(-60);
      Ch.xy($("#c-lambda"), { data: lam, x: "date", height: 250, xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), digits: 1,
        series: [{ key: "lam", label: T("Force d’infection λ (cas attendus si R = 1)"), color: "--rc-grey" }, { key: "obs", label: T("Cas observés (corrigés)"), color: "--rc-rt", type: "stem" }] });
      const l14 = lam.slice(-14), sl = l14.reduce((s, r) => s + r.lam, 0), so = l14.reduce((s, r) => s + (r.obs || 0), 0);
      $("#lambda-interp").innerHTML = interp("Lecture", [`${T("Sur les 14 derniers jours disponibles")} : ${nf(so, 0)} ${T("cas observés pour")} ${nf(sl, 0)} ${T("attendus si R = 1")} → ${T("rapport")} <b>${nf(so / Math.max(sl, 1e-9), 2)}</b> (${T("estimation grossière de R")}).`, T("Quand les tiges restent sous les barres, chaque génération est plus petite que la précédente.")]);
    }
    /* --- projections --- */
    const pj = (DY.projections || {})[gid];
    if (pj && $("#c-proj")) {
      const H = Number(S.projH), P = pj.lignes.map(a => Object.fromEntries(pj.cols.map((c, i) => [c, a[i]])));
      const end = D.meta.cutoff, stop = addDays(end, H);
      const hist = rows.filter(r => r.date >= addDays(pj.depart, -45) && r.date < pj.depart).map(r => ({ date: r.date, obs: r.obs, corr: r.corr }));
      const fut = P.filter(r => r.date <= stop).map(r => { const x = rows.find(y => y.date === r.date) || {}; return { date: r.date, obs: x.obs, corr: x.corr, med: r.mediane, q10: r.q10, q90: r.q90, q025: r.q025, q975: r.q975, p1: r.p_au_moins_1, mean: r.moyenne }; });
      const data = hist.concat(fut), iEnd = data.findIndex(r => r.date === end);
      Ch.xy($("#c-proj"), { data, x: "date", height: 300, digits: 1, xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), tipSkipNull: true,
        bands: [{ lo: "q025", hi: "q975", color: "--s7", label: T("Intervalle 95 %"), opacity: .12 }, { lo: "q10", hi: "q90", color: "--s7", label: T("Intervalle 80 % (q10–q90)"), opacity: .22 }],
        vlines: [{ x: pj.depart, edge: true, color: "--muted", label: T("début de projection") }, ...(iEnd >= 0 ? [{ i: iEnd, color: "--ink-2", label: T("aujourd’hui"), dy: 14 }] : [])],
        tipExtra: r => r.p1 !== undefined ? `<div class="row"><span>P(≥ 1 ${T("cas")})</span><b>${pc(100 * r.p1, 0)}</b></div>` : "",
        series: [{ key: "obs", label: T("Observés (début des symptômes)"), color: "--rc-bar" }, { key: "corr", label: T("Corrigés du retard"), color: "--s2", type: "line", markers: false }, { key: "med", label: T("Projection médiane"), color: "--s7", type: "line", markers: false, width: 2.4 }] });
      const pick = P.filter(r => r.date > end && r.date <= stop).filter((r, i, a) => i % 7 === 6 || i === 0 || i === a.length - 1);
      const tt = pj.totaux || {};
      $("#proj-table").innerHTML = `<table class="rsum"><thead><tr><th>${T("Date")}</th><th>Min.</th><th>1st Qu.</th><th>${T("Médiane")}</th><th>${T("Moyenne")}</th><th>3rd Qu.</th><th>Max.</th><th>P(≥ 1 ${T("cas")})</th></tr></thead><tbody>${pick.map(r => `<tr><td>${dfmt(r.date)}</td><td>${nf(r.min)}</td><td>${nf(r.q25)}</td><td>${nf(r.mediane)}</td><td>${nf(r.moyenne, 2)}</td><td>${nf(r.q75)}</td><td>${nf(r.max)}</td><td>${pc(100 * r.p_au_moins_1, 1)}</td></tr>`).join("")}</tbody></table>
        <div class="statgrid">${["7j", "14j", "30j"].filter(k => tt[k]).map(k => stat(`${T("Total sur")} ${k.replace("j", " " + T("jours"))}`, nf(tt[k].mediane), `80 % : ${nf(tt[k].q10)}, ${nf(tt[k].q90)} · 95 % : ${nf(tt[k].q025)}, ${nf(tt[k].q975)}`)).join("")}${stat("R utilisé", `${fmtR(pj.R_utilise?.mediane)}`, ci(pj.R_utilise?.q025, pj.R_utilise?.q975))}</div>`;
      const t14 = tt["14j"] || {};
      const back = fut.filter(r => r.date <= end && r.corr !== null && r.corr !== undefined);
      const inside = back.filter(r => r.corr >= r.q025 && r.corr <= r.q975).length;
      $("#proj-interp").innerHTML = interp("Interprétation", [
        `${T("Si la transmission reste au niveau du dernier Rt consolidé")} (${fmtR(pj.R_utilise?.mediane)}), ${T("on attend environ")} <b>${nf(t14.mediane)}</b> ${T("nouveaux cas (date de début) sur les 14 prochains jours")} (80 % : ${nf(t14.q10)}, ${nf(t14.q90)}).`,
        t14.p_aucun_cas !== undefined ? `${T("Probabilité qu’aucun cas n’apparaisse sur 14 jours")} : <b>${pc(100 * t14.p_aucun_cas, 1)}</b>, ${t14.p_aucun_cas < .05 ? T("la fin de l’épidémie n’est pas en vue à court terme ; ne pas réduire la riposte.") : T("la probabilité d’extinction devient non négligeable, mais la surveillance doit être maintenue 42 jours.")}` : "",
        back.length ? `${T("Contrôle")} : ${inside}/${back.length} ${T("jours déjà partiellement observés (entre le départ de la projection et aujourd’hui) tombent dans l’intervalle 95 %.")}` : ""
      ], T("Limites : R constant (pas d’effet des interventions futures), incidence par date de début (différente des notifications), pas d’importations ; au-delà de 2–3 semaines, ce sont des scénarios."));
    }
    /* --- distributions --- */
    const ds = DY.distributions || {};
    const si = ds.si, inc = ds.incubation;
    distChart("#c-si-fit", si, { ref: discGammaJS(15.3, 9.3), refLabel: T("Référence OMS 2014 (15,3 ± 9,3 j)") });
    if ($("#si-sum")) $("#si-sum").innerHTML = distSummary(si, si && si.ajustement ? `${T("moyenne locale")} ${nf(si.ajustement.moyenne, 1)} ± ${nf(si.ajustement.ecart_type, 1)} ${T("j")} ${T("contre")} 15,3 ± 9,3 ${T("j")} ${T("en Afrique de l’Ouest (OMS, 2014)")}. ${si.ajustement.moyenne < 15.3 ? T("Un intervalle plus court est cohérent avec un isolement plus précoce des cas.") : ""} ${T("Paires utilisées")} : ${nf(si.n)} (${T("contact suivi devenu cas et sources déclarées, deux dates de début connues")}).` : "");
    distChart("#c-inc-fit", inc);
    if ($("#inc-sum")) $("#inc-sum").innerHTML = distSummary(inc, inc && inc.ajustement ? `${T("moyenne locale")} ${nf(inc.ajustement.moyenne, 1)} ${T("j")} (95e percentile ${nf(inc.ajustement.p95, 1)} ${T("j")}) ${T("contre")} 11,4 ${T("j")} (95e percentile 21 ${T("j")}) ${T("pour l’OMS (2014)")}. ${inc.n < 50 ? T("Effectif limité : interpréter avec prudence ; la durée de suivi de 21 jours reste la norme.") : ""}` : "");
    distChart("#c-dl-fit", ds[S.distK]);
    if ($("#dl-sum")) $("#dl-sum").innerHTML = distSummary(ds[S.distK]);
    /* --- démographie --- */
    const dm = DY.demographie || {};
    if ($("#c-cfr-age") && dm.par_age) {
      const a = dm.par_age.filter(r => r.classe_age !== "Inconnu");
      Ch.xy($("#c-cfr-age"), { data: a, x: "classe_age", height: 230, percent: true, digits: 1, xLabel: (v, r, tip) => tip ? `${v} ${T("ans")}, ${nf(r.cas_M)} H / ${nf(r.cas_F)} F` : v,
        series: [{ key: "letalite_M", label: T("Létalité, hommes"), color: "--sex-m" }, { key: "letalite_F", label: T("Létalité, femmes"), color: "--sex-f" }] });
    }
  }

  /* ================= RECONSTRUCTION (qui a infecté qui) ================= */
  function reconView() {
    const s = RC.resume || {}, A = s.A || {}, B = s.B || {}, off = s.offspring || {}, nb = off.ajustement || {};
    const zones = [...new Set(cases.filter(c => c.on && (c.cls === "Confirmé" || c.cls === "Probable") && inProv(c)).map(c => c.zs).filter(Boolean))].sort();
    if (S.recZone && !zones.includes(S.recZone)) S.recZone = "";
    if (!S.recZone) { const cnt = {}; (RC.liens || []).forEach(l => { if (l[2] >= Number(S.recSup)) { const c = caseBy.get(l[1]); if (c && c.zs && inProv(c)) cnt[c.zs] = (cnt[c.zs] || 0) + 1; } }); S.recZone = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || zones[0] || ""; }
    return `
    <div class="notice"><b>${T("Reconstruction probabiliste de la transmission")}</b>, ${T("inspirée d’outbreaker2 (practicals RECON), sans données génomiques")} : ${T("pour chaque cas, les infecteurs candidats sont les cas de la même aire de santé débutés 1 à 60 jours avant (modèle A, temporel seul), auxquels s’ajoutent les liens documentés par le suivi des contacts et l’investigation, fortement favorisés (modèle B, temporel + contacts, ε = 0,05). Le support d’un lien est la probabilité a posteriori que ce cas soit l’infecteur.")}</div>
    <div class="grid g5">
      ${kpi("Cas analysés", nf(s.cas), T("Confirmés et probables avec date de début"))}
      ${kpi("Infecteur probable identifié", pc(100 * (RC.liens || []).filter(l => l[2] >= .5).length / Math.max(s.cas, 1), 1), `${nf((RC.liens || []).filter(l => l[2] >= .5).length)} ${T("cas avec un lien de support ≥ 0,5 (modèle B)")}`, { color: "--rc-purple" })}
      ${kpi("Support médian", `${nf(A.support_median, 2)} → ${nf(B.support_median, 2)}`, T("Modèle A (temporel) → modèle B (temporel + contacts)"))}
      ${kpi("Liens documentés retenus", nf(B.liens_documentes), T("Contact suivi devenu cas ou source déclarée"), { color: "--st-conf" })}
      ${kpi("Dispersion k", nb.k !== undefined ? nf(nb.k, 2) : "—", nb.k !== undefined ? `IC 95 % ${nf(nb.k_ic95?.[0], 2)}, ${nf(nb.k_ic95?.[1], 2)} · ${pc(100 * nb.part_cas_80pct, 1)} ${T("des cas → 80 % des transmissions identifiées")}` : "", { color: "--s2" })}
    </div>
    <div class="grid g2">
      ${panel("Support des liens, modèle A (temporel seul)", T("Consensus : infecteur de support maximal pour chaque cas"), `<div id="c-supA"></div>`, { png: "support_modele_A" })}
      ${panel("Support des liens, modèle B (temporel + contacts)", T("L’ajout des données de contact déplace les supports vers 1 pour les liens documentés"), `<div id="c-supB"></div>`, { png: "support_modele_B" })}
    </div>
    ${interp("Interprétation", [
      `${T("Modèle A")} : ${T("support médian")} <b>${nf(A.support_median, 2)}</b>, ${pc(A.pct_sup_05, 1)} ${T("des liens ≥ 0,5")}, ${T("la seule chronologie ne permet pas de savoir « qui a infecté qui » quand beaucoup de cas surviennent au même endroit au même moment (résolution faible, comme dans les practicals RECON).")}`,
      `${T("Modèle B")} : ${T("support médian")} <b>${nf(B.support_median, 2)}</b>, ${pc(B.pct_sup_05, 1)} ${T("des liens ≥ 0,5")} ; ${nf(B.liens_documentes)} ${T("liens documentés retenus.")} ${T("Les données de contact rendent les liens beaucoup plus certains, mais elles ne couvrent qu’une petite partie des cas.")}`,
      T("Conséquence pour la riposte : la plupart des cas n’ont pas de source identifiée ; améliorer l’investigation (source MA‑1/2/3), le listage des contacts et le séquençage (INRB) est la priorité pour reconstruire les chaînes.")
    ], T("Peut-on toujours se fier aux données de contact ? Non : erreurs d’identifiants, contacts non listés ; c’est pourquoi le modèle garde une probabilité ε de transmission hors contacts."))}
    ${panel("Arbre de transmission daté", T("epicontacts « ttree » : x = date, lignes ordonnées par taille de sous-arbre ; arêtes colorées selon le support (gris clair → violet foncé), taille des nœuds = nombre de cas secondaires R_i ; cliquer un cas isole son sous-arbre, double-clic = réinitialiser"),
      `<div class="flex" style="margin-bottom:8px">
        <label class="field">${T("Zone de santé")}<select data-state="recZone">${zones.map(z => `<option ${S.recZone === z ? "selected" : ""}>${esc(z)}</option>`).join("")}</select></label>
        <label class="field">${T("Support minimal")}<select data-state="recSup">${[["0.05", "≥ 0,05"], ["0.3", "≥ 0,3 (RECON)"], ["0.5", "≥ 0,5"], ["0.8", "≥ 0,8"]].map(([v, t]) => `<option value="${v}" ${S.recSup === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label class="field">${T("Couleur des nœuds")}<select data-state="recColor">${[["issue", "Issue (décès / vivant)"], ["age", "Classe d’âge"], ["sexe", "Sexe"], ["cls", "Classification"]].map(([v, t]) => `<option value="${v}" ${S.recColor === v ? "selected" : ""}>${T(t)}</option>`).join("")}</select></label>
        <label class="field">${T("Axe des dates")}<select data-state="recX"><option value="onset" ${S.recX === "onset" ? "selected" : ""}>${T("Début des symptômes")}</option><option value="inf" ${S.recX === "inf" ? "selected" : ""}>${T("Infection estimée")}</option></select></label>
        <label class="small flex" style="gap:4px"><input type="checkbox" data-check="recIcons" ${S.recIcons ? "checked" : ""}>${T("Symboles homme / femme")}</label>
        <label class="small flex" style="gap:4px"><input type="checkbox" data-check="recDoc" ${S.recDoc ? "checked" : ""}>${T("Liens documentés uniquement")}</label>
      </div><div id="c-ttree"></div><div id="ttree-legend"></div>`, { png: "arbre_transmission_" + S.recZone })}
    <div class="grid g21">
      ${panel("Distribution du nombre de cas secondaires (R_i)", T("Liens consensus de support ≥ 0,5 ; cas débutés il y a plus de 30 jours ; points : binomiale négative ajustée"), `<div id="c-off"></div>${nb.k !== undefined ? interp("Interprétation", [`${T("Moyenne")} ${nf(nb.R_moyen, 3)} ${T("cas secondaires identifiés par cas")} ; ${T("dispersion")} <b>k = ${nf(nb.k, 2)}</b> ${ci(nb.k_ic95?.[0], nb.k_ic95?.[1])} ; ${pc(100 * nb.part_zero, 1)} ${T("des cas sans cas secondaire identifié")}.`, nb.k < 1 ? T("k < 1 : transmission très hétérogène (« super-propagation »), une minorité de cas (souvent soins à domicile, funérailles, structures de santé) produit la majorité des cas secondaires ; cibler ces contextes.") : T("k ≥ 1 : transmission relativement homogène."), T("La moyenne est très inférieure à Rt car la majorité des transmissions ne sont pas documentées : k décrit l’hétérogénéité des transmissions identifiées, pas la totalité.")]) : ""}`, { png: "cas_secondaires" })}
      ${panel("Principaux propagateurs identifiés", T("Cas ayant le plus de cas secondaires (support ≥ 0,5), pseudonymisé"), table("rec-top", cases.filter(c => c.ri > 0 && inProv(c)).sort((a, b) => b.ri - a.ri).slice(0, 60), [{ k: "id", t: "Cas", v: x => `<a href="#/journey/${encodeURIComponent(x.k)}">${esc(x.id)}</a> <span class="muted">${esc(x.ini || "")}</span>`, csv: x => x.id }, { k: "sexe", t: "Sexe", v: x => `${sexIco(Ch.sexKey(x.sexe), 14)} ${esc(T(x.sexe || "—"))}`, csv: x => x.sexe }, { k: "age", t: "Âge", num: true }, { k: "zs", t: "Zone" }, { k: "on", t: "Début", v: x => dshort(x.on) }, { k: "ri", t: "Cas secondaires", num: true }, { k: "hcw", t: "Agent de santé", v: x => x.hcw ? badge("Oui", "b-info") : "" }, { k: "dc", t: "Décédé", v: x => x.dc ? badge("Oui", "b-crit") : "" }], { sort: "ri", maxh: 420, search: false }), { csv: "rec-top" })}
    </div>
    ${panel("Réseau des cas reliés (epicontacts)", T("Tous les liens documentés entre cas (contact suivi devenu cas, source déclarée) ; formes = homme / femme, couleur = classification, anneau = décédé ; chaque grappe est une chaîne"),
      `<div class="flex" style="margin-bottom:8px"><span class="small muted">${T("Taille minimale des chaînes")}</span>${segBtns("epiMin", [["2", "≥ 2 cas"], ["3", "≥ 3 cas"], ["5", "≥ 5 cas"]])}</div><div id="c-epinet"></div>${legend([{ t: "Confirmé", c: "--st-conf" }, { t: "Probable", c: "--s5" }, { t: "Lien contact suivi → cas", c: "--st-conf" }, { t: "Lien source déclarée", c: "--ink-2" }])}<div class="legend">${["M", "F", "I"].map(k => `<span>${sexIco(k, 15)}${T(SEXL[k])}</span>`).join("")}</div>`, { png: "reseau_cas" })}`;
  }
  function supHist(id, h) {
    if (!$(id)) return;
    const data = (h || []).map((v, i) => ({ b: (i * .05).toFixed(2) + "–" + ((i + 1) * .05).toFixed(2), v }));
    Ch.xy($(id), { data, x: "b", height: 220, barWidth: .98, barStroke: "--surface", xLabel: (v, r, tip) => tip ? `${T("Support")} ${v}` : v.split("–")[0], xLabelWidth: 34, series: [{ key: "v", label: T("Nombre de liens"), color: "--rc-grey" }], legend: false });
  }
  function reconCharts() {
    const s = RC.resume || {};
    supHist("#c-supA", s.A?.histogramme); supHist("#c-supB", s.B?.histogramme);
    const off = s.offspring || {}, nb = off.ajustement;
    if ($("#c-off") && off.histogramme) {
      const n = off.n_cas || 1;
      const data = off.histogramme.map((v, i) => ({ k: i, p: v / n, nb: nb ? nb.pmf[i] : null }));
      Ch.xy($("#c-off"), { data, x: "k", height: 230, digits: 4, barWidth: .9, barStroke: "--surface", yFmt: v => nf(v, 2), xLabel: (v, r, tip) => tip ? `${v} ${T("cas secondaires")}, ${nf(off.histogramme[v])} ${T("cas")}` : v,
        series: [{ key: "p", label: T("Proportion observée"), color: "--rc-salmon" }, ...(nb ? [{ key: "nb", label: T("Binomiale négative ajustée"), color: "--rc-purple", type: "line", dash: "5 4", markers: true, r: 2.6 }] : [])] });
    }
    /* arbre daté */
    if ($("#c-ttree")) {
      const minS = Number(S.recSup);
      const zc = cases.filter(c => c.zs === S.recZone && c.on && (c.cls === "Confirmé" || c.cls === "Probable"));
      const set = new Set(zc.map(c => c.k));
      const par = new Map();
      (RC.liens || []).forEach(l => { if (set.has(l[1]) && set.has(l[0]) && l[2] >= minS && (!S.recDoc || l[3])) par.set(l[1], l); });
      const inTree = new Set(); par.forEach((l, t) => { inTree.add(t); inTree.add(l[0]); });
      const incMed = DY.distributions?.incubation?.ajustement?.mediane || 9;
      const ageIdx = a => a === null || a === undefined ? 5 : a <= 10 ? 0 : a <= 20 ? 1 : a <= 30 ? 2 : a <= 40 ? 3 : 4;
      const colorOf = c => S.recColor === "age" ? AGEC[ageIdx(c.age)] : S.recColor === "sexe" ? SEXC[Ch.sexKey(c.sexe)] : S.recColor === "cls" ? clsColor(c.cls) : (c.dc ? "#3288BD" : "#ABDDA4");
      const nodes = zc.filter(c => inTree.has(c.k)).map(c => { const l = par.get(c.k); const t = new Date(c.on + "T00:00:00Z").getTime() - (S.recX === "inf" ? incMed * 864e5 : 0);
        return { id: c.k, parent: l ? l[0] : null, support: l ? l[2] : 1, t, r: c.ri || 0, sex: c.sexe, color: colorOf(c),
          title: `<b>${esc(c.id)}</b> · ${esc(c.ini || "")}<div class="row"><span>${T("Début des symptômes")}</span><b>${dfmt(c.on)}${c.oi ? " (" + T("imputé") + ")" : ""}</b></div><div class="row"><span>${T("Sexe / âge")}</span><b>${esc(T(c.sexe || "—"))} · ${c.age ?? "—"} ${T("ans")}</b></div><div class="row"><span>${T("Aire de santé")}</span><b>${esc(c.as || "—")}</b></div><div class="row"><span>${T("Cas secondaires (R_i)")}</span><b>${nf(c.ri || 0)}</b></div>${l ? `<div class="row"><span>${T("Infecteur probable")}</span><b>${esc((caseBy.get(l[0]) || {}).id || l[0])}</b></div><div class="row"><span>${T("Support")}</span><b>${nf(l[2], 2)}${l[3] ? " · " + T("documenté") : ""}</b></div><div class="row"><span>${T("Intervalle sériel")}</span><b>${l[4]} ${T("j")}</b></div>` : `<div class="muted">${T("Racine (aucun infecteur retenu)")}</div>`}${c.dc ? `<div><b>${T("Décédé")}</b></div>` : ""}`, ref: c.k }; });
      Ch.ttree($("#c-ttree"), { nodes, sexIcons: S.recIcons, height: 480, maxHeight: 1600, rowH: S.recIcons ? 24 : 15,
        empty: T("Aucun lien au-dessus du seuil de support dans cette zone."), info: `${nf(nodes.length)} ${T("cas")} · ${nf(par.size)} ${T("liens")} · ${T("molette = zoom · glisser = déplacer")}`, onSelect: () => {} });
      const legC = S.recColor === "age" ? (DY.classes_age || []).map((a, i) => ({ t: a === "Inconnu" ? "Âge inconnu" : a + " ans", c: AGEC[i] })) : S.recColor === "sexe" ? ["M", "F", "I"].map(k => ({ t: SEXL[k], c: SEXC[k] })) : S.recColor === "cls" ? [{ t: "Confirmé", c: "--st-conf" }, { t: "Probable", c: "--s5" }] : [{ t: "Décédé", c: "#3288BD" }, { t: "Vivant / guéri / inconnu", c: "#ABDDA4" }];
      const sp = Ch.PAL[document.documentElement.dataset.theme === "dark" ? "supportDark" : "support"];
      $("#ttree-legend").innerHTML = `${legend(legC)}<div class="gradient-legend"><span>${T("Support du lien")}</span><span>0</span><div class="bar" style="background:linear-gradient(90deg,${[0, .25, .5, .75, 1].map(sp).join(",")})"></div><span>1</span>${S.recIcons ? ["M", "F", "I"].map(k => `<span>${sexIco(k, 14)} ${T(SEXL[k])}</span>`).join("") : ""}<span class="muted">${T("Taille du nœud ∝ √R_i")}</span></div>`;
    }
    /* réseau epicontacts */
    if ($("#c-epinet")) {
      let L = ((D.chains || {}).liens || []).filter(l => { const a = caseBy.get(l.source), b = caseBy.get(l.target); return a && b && (inProv(a) || inProv(b)); });
      // taille des chaînes (composantes) : par défaut on n'affiche que les grappes de ≥ 3 cas
      const chainSize = {}; cases.forEach(x => { if (x.ch) chainSize[x.ch] = (chainSize[x.ch] || 0) + 1; });
      const minC = Number(S.epiMin);
      L = L.filter(l => { const c = (caseBy.get(l.source) || {}).ch; return !c || (chainSize[c] || 2) >= minC; });
      const ids = new Set(); L.forEach(l => { ids.add(l.source); ids.add(l.target); });
      const nodes = [...ids].map(k => { const c = caseBy.get(k); return { id: k, sex: c.sexe, color: clsColor(c.cls), ring: c.dc ? "--ink" : null, big: (c.ri || 0) >= 3,
        title: `<b>${esc(c.id)}</b> · ${esc(c.ini || "")}<div>${esc(T(c.cls))}${c.dc ? " · " + T("décédé") : ""}</div><div>${esc(T(c.sexe || ""))} · ${c.age ?? "—"} ${T("ans")}</div><div>${esc(c.zs || "")}</div>${c.ch ? `<div>${T("Chaîne")} ${c.ch}</div>` : ""}` }; });
      Ch.forceNet($("#c-epinet"), { nodes, links: L.map(l => ({ source: l.source, target: l.target, strong: String(l.type).includes("Contact") })), height: 560, uid: "epi",
        info: `${nf(nodes.length)} ${T("cas")} · ${nf(L.length)} ${T("liens")} · ${T("cliquer un cas pour ouvrir son parcours")}`, onSelect: n => go("journey", n.id), empty: T(isPublic ? "Graphe individuel non publié dans la version publique." : "Aucune donnée") });
    }
  }

  /* ================= ENFANTS (0–18 ANS) ================= */
  const KC = { c0_5: "#E8684F", c5_10: "#FDAE61", c10_18: "#3288BD", adulte: "#8a94a0" };
  /* ================= VACCINÉS DEVENUS CAS ET CAS RÉCURRENTS (guéris puis de nouveau confirmés) ================= */
  function vcView() {
    const R = D.vacc_cycles; if (!R) return `<div class="empty">${T("Analyse indisponible : relancez l’analyse complète.")}</div>`;
    const V = R.vaccines || {}, Cy = R.cycles || {}, pv = S.province, all = pv === "Toutes";
    const inP = x => all || (x.province || "Non précisée") === pv;
    const vl = (V.liste || []).filter(inP), cl = (Cy.liste || []).filter(inP);
    const cyc = cl.filter(x => x.type === "Guéri puis de nouveau confirmé"), ver = cl.filter(x => x.type !== "Guéri puis de nouveau confirmé");
    const hasList = (V.liste || []).length || (Cy.liste || []).length;
    const nV = all || !hasList ? V.n : vl.length;
    const nCy = all || !hasList ? Cy.cycles : cyc.length, nVer = all || !hasList ? Cy.a_verifier : ver.length;
    const dV = all || !hasList ? V.deces : vl.filter(x => x.issue === "Décédé").length;
    return `
    <h2 class="pil-q">${T("Contacts et contacts de contacts devenus cas confirmés")}</h2>
    ${genPanel()}
    <h2 class="pil-q">${T("Vaccinés devenus cas et cas guéris de nouveau confirmés")}</h2>
    <div class="grid g4">
      ${kpi("Vaccinés devenus cas confirmés", nf(nV), all ? `${pc(V.pct_parmi_statut_connu, 2)} ${T("des cas confirmés au statut vaccinal connu")} (${nf(V.statut_connu)})` : esc(pv), { color: "--s3" })}
      ${kpi("Part des vaccinés parmi les alertes « Non cas »", pc(V.non_cas?.pct, 2), `${nf(V.non_cas?.vaccines)} / ${nf(V.non_cas?.statut_connu)} ${T("au statut connu")} · ${T("comparaison descriptive")}`, { color: "--muted" })}
      ${kpi("Cas guéris puis de nouveau confirmés", nf(nCy), all ? `${T("taux de cycle")} ${pc(Cy.taux_cycle_pct, 2)} ${T("des")} ${nf(Cy.gueris)} ${T("cas sortis guéris")} [${nf(Cy.taux_ic95?.[0], 2)}–${nf(Cy.taux_ic95?.[1], 2)}]` : esc(pv), { color: "--critical", cls: nCy ? "alert" : "" })}
      ${kpi("Deux confirmations sans guérison enregistrée", nf(nVer), T("à vérifier : test de contrôle, doublon ou réinfection"), { color: "--warn" })}
    </div>
    <div class="grid g2">
      ${panel("Vaccinés devenus cas, par province", `${nf(dV)} ${T("décès")} · ${nf(V.agents_sante)} ${T("agents de santé")} · ${T("date de vaccination connue pour")} ${nf(V.date_vaccination_connue)} ${T("cas")}`, `<div id="c-vc-v"></div>`, { png: "vaccines_devenus_cas" })}
      ${panel("Cas récurrents, par province", `${T("écart médian entre les deux confirmations")} : ${Cy.ecart_median_j === null || Cy.ecart_median_j === undefined ? "—" : nf(Cy.ecart_median_j, 0) + " " + T("j")} · ${nf(Cy.deces_2e_episode)} ${T("décès au second épisode")}`, `<div id="c-vc-c"></div>`, { png: "cas_recurrents" })}
    </div>
    ${panel("Cas guéris puis de nouveau confirmés, et confirmations répétées à vérifier", T("Même personne (nom normalisé, sexe, âge ±3 ans) ; épisode 1 → épisode 2 ; identifiants et initiales seulement"),
      hasList ? table("vc-c", cl, [{ k: "type", t: "Situation", v: x => x.type === "Guéri puis de nouveau confirmé" ? badge("Guéri puis reconfirmé", "b-crit") : badge("À vérifier", "b-warn") },
        { k: "id_1", t: "ID épisode 1" }, { k: "id_2", t: "ID épisode 2" }, { k: "ini", t: "Initiales" }, { k: "sexe", t: "Sexe" }, { k: "age", t: "Âge", num: true },
        { k: "date_1", t: "Notifié (1)", v: x => dshort(x.date_1) }, { k: "sortie_1", t: "Sortie guéri (1)", v: x => dshort(x.sortie_1) }, { k: "date_2", t: "Reconfirmé (2)", v: x => dshort(x.date_2) },
        { k: "ecart_j", t: "Écart (j)", num: true }, { k: "jours_apres_sortie", t: "Jours après sortie", num: true },
        { k: "province", t: "Province" }, { k: "zone_sante", t: "Zone de santé (2)", v: x => esc(x.zone_sante || "—") + (x.zone_1 && x.zone_1 !== x.zone_sante ? ` <span class="muted small">(${T("avant")} : ${esc(x.zone_1)})</span>` : "") },
        { k: "aire_sante", t: "Aire de santé (2)", v: x => esc(x.aire_sante || "—") + (x.aire_1 && x.aire_1 !== x.aire_sante ? ` <span class="muted small">(${T("avant")} : ${esc(x.aire_1)})</span>` : "") },
        { k: "issue_2", t: "Issue (2)", v: x => esc(T(x.issue_2 || "—")) }], { sort: null, limit: 200, maxh: 520 }) : `<div class="empty">${T("Liste individuelle non publiée dans cette version.")}</div>`, { csv: "cas_recurrents" })}
    <div class="notice small">${esc(T(Cy.methode || ""))}</div>
    <div class="grid g2">
      ${panel("Cas récurrents par aire de santé", "", table("vc-cg", (Cy.geo || []).filter(inP), [{ k: "type", t: "Situation", v: x => esc(T(x.type)) }, { k: "province", t: "Province" }, { k: "zone_sante", t: "Zone de santé" }, { k: "aire_sante", t: "Aire de santé" }, { k: "n", t: "Personnes", num: true }], { search: false, sort: null }), { csv: "cas_recurrents_aires" })}
      ${panel("Vaccinés devenus cas par aire de santé", "", table("vc-vg", (V.geo || []).filter(inP), [{ k: "province", t: "Province" }, { k: "zone_sante", t: "Zone de santé" }, { k: "aire_sante", t: "Aire de santé" }, { k: "n", t: "Cas", num: true }], { search: true, sort: "n" }), { csv: "vaccines_aires" })}
    </div>
    ${panel("Vaccinés devenus cas confirmés", T("Statut vaccinal MVE « Oui » ; délai = début des symptômes − première vaccination (moins de 10 jours : protection pas encore acquise)"),
      hasList ? table("vc-v", vl, [{ k: "id", t: "ID" }, { k: "ini", t: "Initiales" }, { k: "sexe", t: "Sexe" }, { k: "age", t: "Âge", num: true }, { k: "province", t: "Province" }, { k: "zone_sante", t: "Zone de santé" }, { k: "aire_sante", t: "Aire de santé" },
        { k: "date", t: "Notification", v: x => dshort(x.date) }, { k: "dds", t: "Début des symptômes", v: x => dshort(x.dds) }, { k: "doses", t: "Doses" }, { k: "date_vaccination", t: "Vaccination", v: x => dshort(x.date_vaccination) },
        { k: "delai_vacc_dds", t: "Délai (j)", num: true }, { k: "agent_sante", t: "Agent de santé", v: x => x.agent_sante ? T("Oui") : "" }, { k: "issue", t: "Issue", v: x => esc(T(x.issue || "—")) }], { limit: 300, maxh: 520 }) : `<div class="empty">${T("Liste individuelle non publiée dans cette version.")}</div>`, { csv: "vaccines_devenus_cas" })}
    <div class="notice small">${esc(T(V.methode || ""))}</div>`;
  }
  function vcCharts() {
    genChart();
    const R = D.vacc_cycles; if (!R) return;
    if ($("#c-vc-v")) Ch.xy($("#c-vc-v"), { data: (R.vaccines?.par_province || []), x: "province", height: 220, series: [{ key: "n", label: T("Vaccinés devenus cas"), color: "--s3" }] });
    if ($("#c-vc-c")) Ch.xy($("#c-vc-c"), { data: (R.cycles?.par_province || []), x: "province", height: 220, stacked: true, series: [{ key: "cycles", label: T("Guéris puis reconfirmés"), color: "--critical" }, { key: "a_verifier", label: T("À vérifier"), color: "--warn" }] });
  }

  function kidsView() {
    const E = D.enfants || {}, G = E.groupes || [];
    if (!G.length) return `<div class="empty">${T("Aucune donnée")}</div>`;
    const kids = G.filter(g => g.cle !== "adulte"), ad = G.find(g => g.cle === "adulte") || {};
    const nk = kids.reduce((s, g) => s + g.cas, 0), tot = G.reduce((s, g) => s + g.cas, 0);
    const card = g => { const r = (g.rt || {}).dernier_consolide, si = (g.intervalle_seriel || {}).ajustement, tr = g.cas_14j_prec ? 100 * (g.cas_14j - g.cas_14j_prec) / g.cas_14j_prec : null;
      return `<div class="kpi"><div class="label"><i class="dot" style="background:${KC[g.cle]}"></i>${T(g.groupe)}</div><div class="value">${nf(g.cas)}</div>
        <div class="note">${pc(g.pct_cas, 1)} ${T("des cas")} · ${nf(g.deces)} ${T("décès")} · ${T("létalité")} <b>${pc(g.letalite_pct, 1)}</b> ${ci(g.letalite_ic95[0], g.letalite_ic95[1], 1)}</div>
        <div class="statgrid" style="grid-template-columns:1fr 1fr">${stat("Rt consolidé", r ? fmtR(r.mediane) : "—", r ? `${ci(r.q025, r.q975)} · P(R>1) ${pc(100 * r.p_sup_1, 0)}` : T("effectif insuffisant"))}${stat("Intervalle sériel", si ? `${nf(si.moyenne, 1)} ± ${nf(si.ecart_type, 1)} ${T("j")}` : "—", `n = ${nf((g.intervalle_seriel || {}).n || 0)} ${T("paires")}`)}${stat("Cas 14 j", nf(g.cas_14j), tr === null ? "" : `${pctS(tr)} ${T("vs 14 j précédents")}`)}${stat("Connus comme contacts", pc(g.pct_connus_contacts, 1), `${T("source connue")} ${pc(g.pct_source_connue, 1)}`)}</div></div>`; };
    const rows = [
      ["Cas confirmés + probables", g => nf(g.cas)], ["Part de l’ensemble des cas", g => pc(g.pct_cas, 1)], ["dont confirmés", g => nf(g.confirmes)],
      ["Garçons / hommes", g => `${sexIco("M", 13)} ${nf(g.hommes)}`], ["Filles / femmes", g => `${sexIco("F", 13)} ${nf(g.femmes)}`],
      ["Âge médian (ans)", g => nf(g.age_median, 1)], ["Moins d’un an", g => nf(g.moins_1_an)], ["Décès", g => nf(g.deces)],
      ["Létalité (IC 95 %)", g => `${pc(g.letalite_pct, 1)} <span class="muted small">${ci(g.letalite_ic95[0], g.letalite_ic95[1], 1)}</span>`],
      ["Admis en CTE", g => pc(g.pct_admis, 1)], ["Délai DDS → notification (médiane, j)", g => nf(g.delai_dds_notification, 1)], ["Délai DDS → admission (médiane, j)", g => nf(g.delai_dds_admission, 1)],
      ["Connus comme contacts", g => pc(g.pct_connus_contacts, 1)], ["Source connue", g => pc(g.pct_source_connue, 1)], ["Vaccinés (déclaré)", g => nf(g.vaccines)],
      ["Cas sur 14 jours", g => nf(g.cas_14j)], ["Cas 14 jours précédents", g => nf(g.cas_14j_prec)],
      ["Zones les plus touchées", g => (g.zones || []).slice(0, 3).map(z => `${esc(z.zone_sante)} (${nf(z.cas)})`).join(", ")]];
    const M = E.matrice || [];
    const matrix = M.length ? `<div class="table-wrap"><table class="rsum"><thead><tr><th>${T("Cas source ↓ / cas secondaire →")}</th>${G.map(g => `<th>${T(g.groupe)}</th>`).join("")}<th>${T("Total")}</th></tr></thead><tbody>${M.map((row, i) => { const t = row.reduce((a, b) => a + b, 0), mx = Math.max(1, ...M.flat()); return `<tr><td><b>${T(G[i].groupe)}</b></td>${row.map(v => `<td style="background:rgba(198,83,83,${(.08 + .6 * v / mx).toFixed(2)})">${nf(v)} <span class="muted small">${t ? pc(100 * v / t, 0) : ""}</span></td>`).join("")}<td>${nf(t)}</td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">${T("Aucune paire documentée")}</div>`;
    const kidsAsTarget = M.length ? [0, 1, 2].reduce((s, j) => s + M.reduce((a, row) => a + row[j], 0), 0) : 0;
    const fromAdults = M.length ? [0, 1, 2].reduce((s, j) => s + M[3][j], 0) : 0;
    const ctRows = G.map(g => ({ ...g.contacts, groupe: g.groupe, cle: g.cle }));
    return `
    <div class="notice"><b>${T("Analyses pédiatriques")}</b>, ${T("classes d’âge")} ${esc(E.bornes || "")}. ${E.age_douteux ? `<b>${nf(E.age_douteux)}</b> ${T("cas enregistrés « 0 an, 0 mois » (âge très probablement non saisi) sont exclus des classes d’âge ;")} ${nf(E.age_inconnu)} ${T("cas au total sans âge exploitable.")}` : ""} ${T("Cas confirmés et probables ; Rt calculé sur l’incidence de chaque classe (date de début des symptômes corrigée du retard de notification) avec l’intervalle sériel global ; intervalle sériel de chaque classe estimé sur les paires dont le cas secondaire appartient à la classe.")}</div>
    <div class="grid g4">${G.map(card).join("")}</div>
    ${interp("Synthèse", [
      `${T("Les enfants de moins de 18 ans représentent")} <b>${pc(100 * nk / Math.max(tot, 1), 1)}</b> ${T("des cas")} (${nf(nk)}).`,
      kids[0] ? `${T("Létalité chez les 0–5 ans")} : <b>${pc(kids[0].letalite_pct, 1)}</b> ${ci(kids[0].letalite_ic95[0], kids[0].letalite_ic95[1], 1)} ${T("contre")} ${pc(ad.letalite_pct, 1)} ${T("chez les adultes")}, ${kids[0].letalite_ic95[0] > (ad.letalite_ic95 || [0, 0])[1] ? T("surmortalité significative des jeunes enfants : prise en charge pédiatrique précoce et nutrition prioritaires.") : T("différence non significative.")}` : "",
      M.length ? `${T("Parmi les")} ${nf(kidsAsTarget)} ${T("enfants dont la source est documentée,")} ${nf(fromAdults)} (${pc(100 * fromAdults / Math.max(kidsAsTarget, 1), 0)}) ${T("ont été infectés par un adulte : la transmission aux enfants est surtout intrafamiliale (soins aux parents malades, allaitement).")}` : "",
      T("Rt et intervalle sériel par classe d’âge reposent sur des effectifs plus faibles : lire les intervalles de crédibilité avant de conclure.")])}
    <div class="grid g21">
      ${panel("Courbe épidémique hebdomadaire par classe d’âge", T("Cas confirmés et probables par semaine de notification (semaines complètes)"), `<div id="c-kids-epi"></div><div id="c-kids-pct" style="margin-top:8px"></div>`, { png: "enfants_courbe" })}
      ${panel("Pyramide des âges des enfants", T("Année d’âge révolue × sexe"), `<div id="kids-pyr">${kidsPyramid(E.pyramide || [])}</div>`)}
    </div>
    ${panel("Nombre de reproduction Rt par classe d’âge", T("EpiEstim, fenêtres de 7 jours ; bande = IC crédible 95 % ; ligne pointillée = R = 1 ; zone grisée = provisoire"), `<div class="grid g2" id="kids-rt">${G.map(g => `<div><h3 class="small" style="margin:0 0 4px"><i class="dot" style="display:inline-block;width:9px;height:9px;border-radius:3px;background:${KC[g.cle]}"></i> ${T(g.groupe)}</h3><div id="c-krt-${g.cle}"></div></div>`).join("")}</div>`, { png: "enfants_rt" })}
    ${panel("Intervalle sériel par classe d’âge", T("Paires cas source → cas secondaire (le cas secondaire appartient à la classe) ; histogramme saumon et gamma discrétisée ajustée"), `<div class="grid g2">${G.map(g => `<div><h3 class="small" style="margin:0 0 4px">${T(g.groupe)}</h3><div id="c-ksi-${g.cle}"></div>${kidsSiSummary(g)}</div>`).join("")}</div>`, { png: "enfants_intervalle_seriel" })}
    <div>
      ${panel("Profil descriptif comparé", T("Cas confirmés et probables"), `<div class="table-wrap"><table class="rsum"><thead><tr><th>${T("Indicateur")}</th>${G.map(g => `<th>${T(g.groupe)}</th>`).join("")}</tr></thead><tbody>${rows.map(([lab, f]) => `<tr><td>${T(lab)}</td>${G.map(g => `<td>${f(g)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`)}
      ${panel("Qui infecte qui ? Matrice par classe d’âge", T("Paires documentées (contact suivi devenu cas, source déclarée) ; % = répartition des cas secondaires d’une même source"), matrix)}
    </div>
    ${panel("Contacts suivis par classe d’âge", T("Contacts listés (hors doublons)"), `<div class="table-wrap"><table class="rsum"><thead><tr><th>${T("Classe d’âge")}</th><th>${T("Contacts")}</th><th>${T("Devenus cas")}</th><th>${T("Taux")} (IC 95 %)</th><th>${T("Devenus suspects")}</th><th>${T("Actifs")}</th><th>${T("Perdus de vue >3 j")}</th><th>${T("Relations les plus fréquentes")}</th></tr></thead><tbody>${ctRows.map(r => `<tr><td><b>${T(r.groupe)}</b></td><td>${nf(r.n)}</td><td>${nf(r.devenus_cas)}</td><td>${pc(r.taux_pct, 2)} <span class="muted small">${ci(r.taux_ic95[0], r.taux_ic95[1], 2)}</span></td><td>${nf(r.devenus_suspects)}</td><td>${nf(r.actifs)}</td><td>${nf(r.perdus_de_vue)}</td><td class="small" style="text-align:left">${(r.relations || []).slice(0, 3).map(x => `${esc(T(String(x.relation).replace(/^\d\.\s*/, "")))} (${nf(x.n)})`).join(", ")}</td></tr>`).join("")}</tbody></table></div>`)}`;
  }
  function kidsPyramid(rows) {
    if (!rows.length) return `<div class="empty">${T("Aucune donnée")}</div>`;
    const mx = Math.max(1, ...rows.flatMap(r => [r.M, r.F]));
    return `<div style="display:grid;grid-template-columns:1fr 40px 1fr;gap:3px 6px;align-items:center;font-size:11.5px">
      <div class="muted" style="text-align:right">${T("Garçons")} ${sexIco("M", 16)}</div><div></div><div class="muted">${sexIco("F", 16)} ${T("Filles")}</div>
      ${[...rows].reverse().map(r => `<div style="display:flex;justify-content:flex-end;align-items:center;gap:5px"><span class="muted">${nf(r.M)}</span><i style="display:block;height:11px;border-radius:3px 0 0 3px;width:${100 * r.M / mx}%;background:${col("--sex-m")}"></i></div><div style="text-align:center;font-weight:600">${r.age}</div><div style="display:flex;align-items:center;gap:5px"><i style="display:block;height:11px;border-radius:0 3px 3px 0;width:${100 * r.F / mx}%;background:${col("--sex-f")}"></i><span class="muted">${nf(r.F)}</span></div>`).join("")}</div>`;
  }
  function kidsSiSummary(g) {
    const d = g.intervalle_seriel || {}, f = d.ajustement, r = d.resume;
    if (!r) return `<div class="small muted">${T("Données insuffisantes")} (n = ${nf(d.n || 0)})</div>`;
    return `<div class="small" style="margin-top:4px">n = <b>${nf(d.n)}</b> · ${T("médiane")} ${nf(r.mediane, 1)} ${T("j")} (IQR ${nf(r.q1, 0)}–${nf(r.q3, 0)})${f ? ` · ${T("gamma")} : <b>${nf(f.moyenne, 1)} ± ${nf(f.ecart_type, 1)} ${T("j")}</b> (IC 95 % ${T("de la moyenne")} ${nf(f.moyenne_ic95[0], 1)}–${nf(f.moyenne_ic95[1], 1)})` : ""}${d.n < 30 ? ` · <span style="color:${col("--critical")}">${T("effectif faible")}</span>` : ""}</div>`;
  }
  function kidsCharts() {
    const E = D.enfants || {}, G = E.groupes || [];
    const wk = E.hebdo || [];
    if ($("#c-kids-epi")) {
      Ch.xy($("#c-kids-epi"), { data: wk, x: "week", stacked: true, height: 250, xLabel: (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v), series: (E.cles || []).map((k, i) => ({ key: k, label: T(E.labels[i]), color: KC[k] })) });
      Ch.xy($("#c-kids-pct"), { data: wk, x: "week", height: 150, percent: true, xLabel: (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v), series: [{ key: "pct_enfants", label: T("Part des enfants (< 18 ans) parmi les cas"), color: "#E8684F", type: "area" }] });
    }
    G.forEach(g => {
      const box = $("#c-krt-" + g.cle); if (!box) return;
      if (!g.rt) { box.innerHTML = `<div class="empty">${T("Effectif insuffisant")}</div>`; return; }
      const R = g.rt.lignes.map(a => Object.fromEntries(g.rt.cols.map((c, i) => [c, a[i]]))).slice(-120);
      const prov = firstIdx(R, r => r.provisoire);
      Ch.xy(box, { data: R, x: "date", height: 190, digits: 2, xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), shade: prov !== null ? { from: prov } : null, legend: false,
        bands: [{ lo: "q025", hi: "q975", color: KC[g.cle], opacity: .25, label: T("IC crédible 95 %") }], hlines: [{ y: 1, color: "--ink-2", dash: "6 4", label: "R = 1" }],
        tipExtra: r => `<div class="row"><span>P(R > 1)</span><b>${pc(100 * r.p_sup_1, 0)}</b></div><div class="row"><span>${T("Cas dans la fenêtre")}</span><b>${nf(r.cas_fenetre, 0)}</b></div>`,
        series: [{ key: "mediane", label: T("Rt médian"), color: KC[g.cle], type: "line", markers: false, width: 2.2 }] });
    });
    G.forEach(g => distChart("#c-ksi-" + g.cle, g.intervalle_seriel));
  }

  /* ================= RISQUE DE RÉSURGENCE ================= */
  const RESC = { "Résurgence en cours": "#BD6F68", "Alerte de remontée": "#E0927C", "Transmission active (pas de baisse)": "#EEB98A", "En baisse, sous surveillance": "#EBDD92", "Sans cas récent": "#C9DDB0", "Éteinte (≥ 42 j sans cas)": "#A3C98F" };
  const spark = (vals, color) => { const mx = Math.max(1, ...vals), w = 4; return `<svg width="${vals.length * (w + 1)}" height="22" viewBox="0 0 ${vals.length * (w + 1)} 22" aria-hidden="true">${vals.map((v, i) => `<rect x="${i * (w + 1)}" y="${22 - 20 * v / mx}" width="${w}" height="${Math.max(.5, 20 * v / mx)}" fill="${color}"/>`).join("")}</svg>`; };
  function resurgenceView() {
    const R = D.resurgence || {}, Z = (R.zones || []).filter(inProv);
    const cats = Object.keys(RESC), cnt = c => Z.filter(z => z.categorie === c).length;
    if (!S.resZone || !Z.some(z => z.zone_sante === S.resZone)) S.resZone = (Z[0] || {}).zone_sante || "";
    const z = Z.find(x => x.zone_sante === S.resZone) || {};
    const ser = (R.series || {})[z.zone_sante];
    const top = Z.filter(x => /Résurgence|Alerte/.test(x.categorie));
    return `
    <div class="notice"><b>${T("Risque de flambée dans les zones où les cas avaient baissé")}</b>, ${esc(T(R.methode || ""))}</div>
    <div class="grid g5">${cats.filter(c => c !== "Sans cas récent").map(c => kpi(c, nf(cnt(c)), T(c === "Résurgence en cours" ? "Hausse nette après une baisse" : c === "Alerte de remontée" ? "Signal de reprise à confirmer" : c === "En baisse, sous surveillance" ? "Baisse confirmée, pas de signal" : c === "Éteinte (≥ 42 j sans cas)" ? "Aucun cas depuis 42 jours" : "Pas encore de baisse"), { color: RESC[c], cls: c === "Résurgence en cours" && cnt(c) ? "alert" : "" })).join("")}</div>
    <div class="grid g21">
      ${panel("Carte du risque de résurgence", T("Catégorie de chaque zone de santé (zones ayant au moins 10 cas)"), `<div id="c-resmap"></div>`, { png: "carte_resurgence" })}
      ${panel(`${esc(z.zone_sante || "—")}`, `${esc(T(z.categorie || ""))} · ${T("score")} ${nf(z.score, 0)}/100`, `<div id="c-reszone"></div>
        <div class="statgrid">${stat("Cas 7 derniers jours", nf(z.cas_7j), `${T("7 j précédents")} : ${nf(z.cas_7j_prec)}`)}${stat("P(hausse)", pc(100 * (z.p_hausse || 0), 0), T("7 j vs 7 j précédents"))}${stat("Rt (zone)", z.rt === null || z.rt === undefined ? "—" : fmtR(z.rt), z.rt_p_sup_1 === null || z.rt_p_sup_1 === undefined ? "" : `P(R>1) ${pc(100 * z.rt_p_sup_1, 0)}`)}${stat("Pic (7 j)", nf(z.pic_7j), dshort(z.date_pic))}${stat("Creux (7 j)", nf(z.creux_7j), dshort(z.date_creux))}${stat("Réintroduction", z.reintroduction ? T("Oui") : T("Non"), z.reintroduction ? `${nf(z.jours_sans_cas_avant_reprise)} ${T("j sans cas avant la reprise")}` : "")}${stat("Nouveaux cas sans lien", z.pct_nouveaux_non_lies === null || z.pct_nouveaux_non_lies === undefined ? "—" : pc(z.pct_nouveaux_non_lies, 0), T("14 derniers jours"))}${stat("Perdus de vue >3 j", nf(z.contacts_perdus_de_vue), `${nf(z.contacts_suspects_7j)} ${T("contacts devenus suspects (7 j)")}`)}</div>
        ${interp("Lecture", resText(z))}`, { tools: `<select data-state="resZone">${Z.map(x => `<option ${x.zone_sante === z.zone_sante ? "selected" : ""}>${esc(x.zone_sante)}</option>`).join("")}</select>`, png: "resurgence_" + (z.zone_sante || "") })}
    </div>
    ${panel("Zones classées par risque de résurgence", T("Courbe = cas notifiés par semaine (20 dernières semaines) ; score 0–100 : P(hausse) 30 %, P(Rt > 1) 20 %, réintroduction 15 %, nouveaux cas sans lien 15 %, contacts perdus de vue 10 %, contacts devenus suspects 10 % (× 0,6 si la zone n’a pas encore connu de baisse)"), table("res", Z, [
      { k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" },
      { k: "rang_res", t: "Rang (province)", num: true, v: x => nf(resRank(Z, x)), sortv: x => resRank(Z, x) },
      { k: "categorie", t: "Catégorie", v: x => `<span class="badge" style="background:${RESC[x.categorie]};color:#2b2b2b">${esc(T(x.categorie))}</span>`, csv: x => x.categorie },
      { k: "score", t: "Score /100", num: true, v: x => `<div class="flex" style="gap:6px;flex-wrap:nowrap"><div class="progress" style="flex:1;min-width:50px"><i style="width:${Math.min(100, x.score)}%;background:${x.score >= 60 ? TL[4] : x.score >= 40 ? TL[3] : x.score >= 20 ? TL[2] : TL[0]}"></i></div><span class="small">${nf(x.score, 0)}</span></div>`, sortv: x => x.score, csv: x => nf(x.score, 0) },
      { k: "serie", t: "20 semaines", v: x => spark(((R.series || {})[x.zone_sante] || {}).valeurs || [], RESC[x.categorie]), csv: x => (((R.series || {})[x.zone_sante] || {}).valeurs || []).join(" ") },
      { k: "cas_7j", t: "Cas 7 j", num: true }, { k: "cas_7j_prec", t: "7 j préc.", num: true }, { k: "p_hausse", t: "P(hausse)", num: true, v: x => pc(100 * x.p_hausse, 0) },
      { k: "rt", t: "Rt", num: true, d: 2 }, { k: "reintroduction", t: "Réintroduction", v: x => x.reintroduction ? badge("Oui", "b-crit") : "" },
      { k: "pct_nouveaux_non_lies", t: "% sans lien", num: true, d: 0 }, { k: "contacts_perdus_de_vue", t: "Perdus de vue", num: true }, { k: "jours_depuis_dernier_cas", t: "Jours sans cas", num: true }],
      { sort: "score", rowClick: true, rowKey: x => x.zone_sante, selected: x => x.zone_sante === S.resZone, maxh: 560 }), { csv: "res" })}
    ${panel("Rt hebdomadaire par zone de santé", T("Carte de chaleur : Rt consolidé en fin de semaine (EpiEstim) ; vert < 0,8 · jaune 0,8–1 · orange 1–1,2 · rouge 1,2–1,5 · rouge foncé > 1,5 ; vide = moins de 3 cas dans la fenêtre ou semaine pas encore consolidée"), `<div id="res-heat">${rtHeat(R.rt_heat || {})}</div>`)}
    ${top.length ? interp("Zones à signaler", top.slice(0, 8).map(x => `<b>${esc(x.zone_sante)}</b> (${esc(T(x.categorie))}) : ${resText(x)[0]}`)) : ""}`;
  }
  function resText(z) {
    if (!z || !z.zone_sante) return [];
    const out = [];
    if (z.baisse_observee) out.push(`${T("Pic de")} ${nf(z.pic_7j)} ${T("cas sur 7 jours le")} ${dshort(z.date_pic)}, ${T("creux de")} ${nf(z.creux_7j)} ${T("le")} ${dshort(z.date_creux)} ; ${T("maintenant")} ${nf(z.cas_7j)} ${T("cas sur 7 jours")} (${T("probabilité de hausse")} ${pc(100 * z.p_hausse, 0)}).`);
    else out.push(`${T("La zone n’a pas encore connu de baisse nette")} : ${nf(z.cas_7j)} ${T("cas sur 7 jours")} (${T("7 jours précédents")} : ${nf(z.cas_7j_prec)}).`);
    if (z.rt !== null && z.rt !== undefined) out.push(`Rt ${fmtR(z.rt)} (P(R > 1) = ${pc(100 * z.rt_p_sup_1, 0)}).`);
    if (z.reintroduction) out.push(`${T("Réintroduction")} : ${T("nouveaux cas après")} ${nf(z.jours_sans_cas_avant_reprise)} ${T("jours sans cas, rechercher l’origine (déplacement, chaîne non suivie).")}`);
    if (z.pct_nouveaux_non_lies !== null && z.pct_nouveaux_non_lies !== undefined && z.pct_nouveaux_non_lies > 50) out.push(`${pc(z.pct_nouveaux_non_lies, 0)} ${T("des nouveaux cas sans lien connu : transmission non détectée probable.")}`);
    if (z.contacts_perdus_de_vue > 0) out.push(`${nf(z.contacts_perdus_de_vue)} ${T("contacts perdus de vue (> 3 jours) à retrouver.")}`);
    return out;
  }
  function rtHeat(h) {
    const W = h.semaines || [], Z = (h.zones || []).filter(z => S.province === "Toutes" || zones().some(x => x.zone_sante === z.zone_sante));
    if (!Z.length) return `<div class="empty">${T("Aucune donnée")}</div>`;
    const c = v => v === null || v === undefined ? "transparent" : v < .8 ? TL[0] : v < 1 ? TL[1] : v < 1.2 ? TL[2] : v < 1.5 ? TL[3] : TL[4];
    const tc = v => v === null || v === undefined ? "" : "#2b2b2b";
    return `<div class="table-wrap"><table class="rsum" style="font-size:11.5px"><thead><tr><th>${T("Zone de santé")}</th>${W.map(w => `<th>${dshort(w)}</th>`).join("")}</tr></thead><tbody>${Z.map(z => `<tr><td>${esc(z.zone_sante)} <span class="muted small">(${nf(z.cas)})</span></td>${z.valeurs.map(v => `<td style="background:${c(v)};color:${tc(v)};text-align:center">${v === null || v === undefined ? "" : nf(v, 2)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function resurgenceCharts() {
    const R = D.resurgence || {}, Z = (R.zones || []);
    const byZ = new Map(Z.map(z => [String(z.zone_sante).toUpperCase(), z]));
    const feats = (D.map_zones || []).filter(f => S.province === "Toutes" || norm(f.province) === norm(S.province));
    if ($("#c-resmap")) Ch.choropleth($("#c-resmap"), { features: feats, focus: "1", focusIf: f => byZ.has(String(f.data_zone).toUpperCase()), value: f => (byZ.get(String(f.data_zone).toUpperCase()) || {}).score ?? null, selected: S.resZone, digits: 0,
      colorFn: (v, f) => { const z = byZ.get(String(f.data_zone).toUpperCase()); return z ? RESC[z.categorie] : col("--seq-0"); }, labelIf: f => !!byZ.get(String(f.data_zone).toUpperCase()),
      legendHTML: Object.entries(RESC).map(([k, c]) => `<span class="flex" style="gap:4px"><i style="display:inline-block;width:14px;height:10px;border-radius:2px;background:${c}"></i>${T(k)}</span>`).join(""),
      tip: f => { const z = byZ.get(String(f.data_zone).toUpperCase()); return z ? `<b>${esc(z.zone_sante)}</b><div>${esc(T(z.categorie))}</div><div class="row"><span>${T("Score")}</span><b>${nf(z.score, 0)}</b></div><div class="row"><span>${T("Cas 7 j / 7 j préc.")}</span><b>${nf(z.cas_7j)} / ${nf(z.cas_7j_prec)}</b></div>` : `<b>${esc(f.data_zone)}</b><div>${T("moins de 10 cas")}</div>`; },
      onClick: f => { if (byZ.has(String(f.data_zone).toUpperCase())) { S.resZone = byZ.get(String(f.data_zone).toUpperCase()).zone_sante; render(); } } });
    const z = Z.find(x => x.zone_sante === S.resZone), ser = z && (R.series || {})[z.zone_sante];
    if (ser && $("#c-reszone")) {
      const rows = ser.valeurs.map((v, i) => ({ week: addDays(ser.debut, 7 * i), n: v }));
      Ch.xy($("#c-reszone"), { data: rows, x: "week", height: 210, xLabel: (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v), series: [{ key: "n", label: T("Cas notifiés par semaine"), color: RESC[z.categorie] }], legend: false,
        vlines: [{ x: rows.reduce((b, r) => r.week <= z.date_pic ? r.week : b, rows[0].week), color: "--ink-2", label: T("pic") }, ...(z.date_creux ? [{ x: rows.reduce((b, r) => r.week <= z.date_creux ? r.week : b, rows[0].week), color: "--good", label: T("creux"), dy: 14 }] : [])] });
    }
  }

  /* ================= INDICATEURS HEBDOMADAIRES DE LA RIPOSTE ================= */
  function perfPanel() {
    const P = D.performance || {}; const keys = Object.keys(P).filter(k => !k.startsWith("_"));
    if (!keys.length) return "";
    if (!keys.includes(S.perfG)) S.perfG = S.province !== "Toutes" && keys.includes(S.province) ? S.province : "National";
    return panel("Indicateurs hebdomadaires de la riposte", T("Semaines complètes de notification ; chaque courbe a sa propre échelle"), `
      <div class="grid g2" style="margin-bottom:0">
        <div><h3 class="small" style="margin:0 0 4px">${T("Cas et décès cumulés")}</h3><div id="c-pf-cum"></div></div>
        <div><h3 class="small" style="margin:0 0 4px">${T("Létalité hebdomadaire (décès / confirmés notifiés)")}</h3><div id="c-pf-cfr"></div></div>
        <div><h3 class="small" style="margin:0 0 4px">${T("Lien des nouveaux cas avec le suivi des contacts (%)")}</h3><div id="c-pf-link"></div></div>
        <div><h3 class="small" style="margin:0 0 4px">${T("Délais (médiane, jours) et contacts listés par cas")}</h3><div id="c-pf-del"></div></div>
      </div>`, { png: "indicateurs_hebdo", tools: `<select data-state="perfG">${keys.map(k => `<option ${S.perfG === k ? "selected" : ""}>${esc(T(k))}</option>`).join("")}</select>` });
  }
  function perfCharts() {
    const rows = (D.performance || {})[S.perfG]; if (!rows || !$("#c-pf-cum")) return;
    const xl = (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v);
    Ch.xy($("#c-pf-cum"), { data: rows, x: "week", height: 200, xLabel: xl, series: [{ key: "cumul_confirmes", label: T("Confirmés cumulés"), color: "--st-conf", type: "area", markers: false }, { key: "cumul_deces", label: T("Décès cumulés"), color: "--critical", type: "line", markers: false }] });
    Ch.xy($("#c-pf-cfr"), { data: rows, x: "week", height: 200, percent: true, xLabel: xl, digits: 1, series: [{ key: "letalite_pct", label: T("Létalité hebdomadaire"), color: "--critical", type: "line" }] });
    Ch.xy($("#c-pf-link"), { data: rows, x: "week", height: 200, percent: true, xLabel: xl, digits: 1, series: [{ key: "pct_source_connue", label: T("Source connue"), color: "--s3", type: "line" }, { key: "pct_connus_contacts", label: T("Connus comme contacts"), color: "--good", type: "line" }, { key: "pct_avec_contacts_listes", label: T("Avec contacts listés"), color: "--s1", type: "line" }] });
    Ch.xy($("#c-pf-del"), { data: rows, x: "week", height: 200, xLabel: xl, digits: 1, series: [{ key: "delai_dds_notification", label: T("DDS → notification"), color: "--s1", type: "line" }, { key: "delai_dds_isolement", label: T("DDS → isolement"), color: "--s7", type: "line" }, { key: "contacts_par_cas", label: T("Contacts listés par cas"), color: "--s4", type: "line", dash: "4 3" }] });
  }

  /* ================= SUPER-PROPAGATION ET LIEUX DE TRANSMISSION ================= */
  const SETC = { "Famille": "#7FA7A8", "Voisinage / social": "#9C7A4E", "Soins (structure de santé)": "#C98BA0", "Travail": "#A88BBF", "Funérailles": "#6E8F68", "Non précisé": "#B7B2A8" };
  const HUBL = { "Foyer": ["M", "Ménage / foyer"], "Hôpital": ["H", "Structure de santé"], "Lieu du travail": ["T", "Lieu de travail"], "Funérailles": ["F", "Funérailles"] };
  const circKey = c => { const s = String(c || "").replace(/^\d\.\s*/, "").trim(); return s || "Non précisé"; };
  const FAM = ["Fratrie", "Enfant", "Parent", "Epoux/ Épouse", "Époux/Épouse", "Epoux/Epouse"];
  function transCat(x) {
    const c = circKey(x.circ);
    if (c === "Hôpital") return "Soins (structure de santé)";
    if (c === "Lieu du travail") return "Travail";
    if (c === "Funérailles") return "Funérailles";
    if (FAM.includes(x.rel)) return "Famille";
    if (x.rel === "Voisinage") return "Voisinage / social";
    return "Non précisé";
  }
  function ssData() { const sp = D.superpropagation || {}; const keys = Object.keys(sp.jeux || {}); if (!keys.includes(S.ssSet)) S.ssSet = sp.reference || keys[0]; return { sp, set: (sp.jeux || {})[S.ssSet] }; }
  function superView() {
    const { sp, set } = ssData();
    if (!set) return `<div class="empty">${T("Données insuffisantes")}</div>`;
    const nb = set.nb, tr = sp.tracage || {}, pe = sp.p_epidemie || {};
    const kTxt = nb.k < .1 ? T("hétérogénéité extrême (super-propagation très marquée)") : nb.k < 1 ? T("transmission hétérogène : une minorité de cas génère la majorité des cas secondaires") : T("transmission relativement homogène");
    const setNames = { index: "Cas index suivis", tous: "Tous les cas (liens documentés)", chaines: "Cas des chaînes documentées" };
    return `
    <div class="notice"><b>${T("Super-propagation")}</b>, ${T("le nombre de cas secondaires par cas (distribution de descendance) est ajusté par une loi binomiale négative de moyenne R et de dispersion k (fitdistrplus / superspreading, Epiverse-TRACE). Plus k est petit, plus la transmission est concentrée sur quelques cas : c’est ce qui rend le traçage rétrograde (vers la source) particulièrement rentable.")}</div>
    <div class="flex" style="margin-bottom:12px"><span class="small muted">${T("Jeu de données")}</span>${segBtns("ssSet", Object.keys(sp.jeux || {}).map(k => [k, setNames[k] || k]))}<span class="small muted">${esc(T(set.nom))} · n = ${nf(set.n)} ${T("cas")} · ${nf(set.total_secondaires)} ${T("cas secondaires")}</span></div>
    <div class="grid g5">
      ${kpi("Dispersion k", nf(nb.k, 2), nb.k_ic95 ? `IC 95 % ${nf(nb.k_ic95[0], 2)}, ${nf(nb.k_ic95[1], 2)}` : "", { color: "--rc-purple", cls: nb.k < 1 ? "alert" : "" })}
      ${kpi("Cas secondaires par cas (R)", nf(nb.R, 2), nb.R_ic95 ? `IC 95 % ${nf(nb.R_ic95[0], 2)}, ${nf(nb.R_ic95[1], 2)} · ${pc(set.zeros_pct, 0)} ${T("sans cas secondaire")}` : "", { color: "--rc-rt" })}
      ${kpi("Cas responsables de 80 % de la transmission", pc(set.pct_cas_80, 1), `${T("observé")} : ${pc(set.pct_cas_80_empirique, 1)} · ${T("les 20 % les plus infectieux")} → ${pc(set.part_top20, 0)}`, { color: "--s2" })}
      ${kpi("Événements de super-propagation", nf(set.n_sse), `${T("cas ayant infecté plus de")} ${nf(set.seuil_sse)} ${T("personnes (99e percentile de Poisson)")} · ${pc(set.transmission_sse_pct, 0)} ${T("de la transmission")}`, { color: "--critical" })}
      ${kpi("Gain du traçage rétrograde", "× " + nf(set.gain_retrograde, 1), `${T("cas « frères » attendus par source retrouvée")} : ${nf(set.retrograde_freres, 2)} ${T("contre")} ${nf(nb.R, 2)} ${T("en prospectif")}`, { color: "--s1" })}
    </div>
    ${interp("Interprétation (lecture d’épidémiologiste)", [
      `k = <b>${nf(nb.k, 2)}</b> ${nb.k_ic95 ? ci(nb.k_ic95[0], nb.k_ic95[1]) : ""} : ${kTxt}.`,
      `${T("La binomiale négative est le meilleur modèle")} (ΔAIC ${T("Poisson")} = ${nf((set.modeles.find(m => m.modele === "Poisson") || {}).delta_AIC, 1)}) : ${T("la variance")} (${nf(set.variance, 2)}) ${T("dépasse largement la moyenne")} (${nf(set.moyenne, 2)}), ${T("surdispersion")}.`,
      `${pc(set.pct_cas_80, 1)} ${T("des cas expliquent 80 % de la transmission (règle 20/80 de Woolhouse : la proportion est d’autant plus faible que k est petit).")}`,
      S.ssSet === "tous" ? T("Attention : sur « tous les cas », la grande majorité des cas n’a aucun lien documenté ; les zéros sont gonflés par le sous-enregistrement des liens, ce qui exagère l’hétérogénéité. Le jeu « cas index suivis » (dénominateur complet, suivi clos) est la référence.") : S.ssSet === "chaines" ? T("Sur les seuls cas des chaînes documentées, les cas sans descendance sont sous-représentés : k est surestimé (hétérogénéité sous-estimée). À lire comme une borne.") : T("Jeu de référence : cas index dont tous les contacts ont terminé leur suivi ; le nombre de contacts devenus cas mesure directement la descendance observée par le traçage."),
      T("Conséquence opérationnelle : quand k < 1, chercher en priorité la SOURCE et l’ÉVÉNEMENT (funérailles, soins à domicile, structure de santé) de chaque nouveau cas, puis lister tous les participants : c’est là que se trouvent les grappes.")])}
    <div class="grid g2">
      ${panel("Distribution du nombre de cas secondaires", T("Histogramme observé (saumon), binomiale négative ajustée (violet) et Poisson de même moyenne (gris), epicontacts::get_degree + fitdistrplus::fitdist"), `<div id="c-ss-off"></div><div class="table-wrap" style="margin-top:8px"><table class="rsum"><thead><tr><th>${T("Modèle")}</th><th>${T("Paramètres")}</th><th>log-L</th><th>AIC</th><th>BIC</th><th>ΔAIC</th><th>${T("Poids AIC")}</th></tr></thead><tbody>${set.modeles.map(m => `<tr><td>${m.delta_AIC === 0 ? "<b>" + T(m.modele) + "</b>" : T(m.modele)}</td><td>${m.parametres}</td><td>${nf(m.loglik, 1)}</td><td>${nf(m.AIC, 1)}</td><td>${nf(m.BIC, 1)}</td><td>${nf(m.delta_AIC, 1)}</td><td>${pc(100 * m.poids_AIC, 1)}</td></tr>`).join("")}</tbody></table></div>`, { png: "distribution_descendance" })}
      ${panel("Concentration de la transmission", T("Part cumulée de la transmission (y) due à la part x des cas les plus infectieux ; diagonale = transmission homogène ; courbes de référence (Ebola, SARS)"), `<div id="c-ss-lor"></div>`, { png: "concentration_transmission" })}
    </div>
    <div class="grid g2">
      ${panel("Probabilité d’appartenir à une grappe", T("superspreading::proportion_cluster_size, probabilité qu’un cas détecté appartienne à une grappe (cas secondaires d’une même source) d’au moins c cas"), `<div id="c-ss-cl"></div>${interp("Lecture", [`${T("Un nouveau cas a")} <b>${pc(100 * (set.grappes["5"] || 0), 1)}</b> ${T("de probabilité (modèle) de provenir d’une grappe d’au moins 5 cas")} (${T("observé")} : ${pc(100 * (set.grappes_empiriques["5"] || 0), 1)}) ${T("et")} ${pc(100 * (set.grappes["2"] || 0), 0)} ${T("d’une grappe d’au moins 2 cas : remonter à la source permet de découvrir les autres cas de la grappe.")}`])}`, { png: "probabilite_grappes" })}
      ${panel("Probabilité qu’une introduction déclenche une épidémie", T("Processus de branchement à descendance binomiale négative : 1 − q, avec q = (1 + R(1 − q)/k)^−k"), `<div class="table-wrap"><table class="rsum"><thead><tr><th>R</th><th>k ${T("local")} (${nf(nb.k, 2)})</th><th>k = 5,1 (${T("Ebola, homogène")})</th></tr></thead><tbody>${(pe.scenarios || []).map(r => `<tr><td>${nf(r.R, 1)}</td><td>${pc(100 * r.p_k_local, 1)}</td><td>${pc(100 * r.p_k_homogene, 1)}</td></tr>`).join("")}</tbody></table></div>${interp("Lecture", [pe.R_actuel ? `${T("Avec le Rt actuel")} (${fmtR(pe.R_actuel)}), ${pe.R_actuel < 1 ? T("une nouvelle introduction s’éteint presque toujours.") : `${T("probabilité d’épidémie")} : ${pc(100 * pe.p_actuel, 1)}.`}` : "", T("Plus k est petit, plus une introduction a de chances de s’éteindre seule, mais quand elle ne s’éteint pas, elle démarre souvent par une flambée explosive (super-propagation). La surveillance doit donc détecter très tôt les événements à risque.")])}`)}
    </div>
    ${panel("Contrôler la super-propagation par le traçage des contacts", T("Traçage prospectif (vers les contacts du cas) et rétrograde (vers la source et ses autres contacts) : Endo et al. 2020 ; Raymenants et al. 2022"), `<div id="c-ss-trace"></div>
      <div class="grid g4" style="margin-top:10px">${kpi("Traçage prospectif réussi", pc(tr.prospectif_pct, 1), `${nf(tr.prospectif)} / ${nf(tr.cas)} ${T("confirmés (28 j) déjà listés comme contacts")}`, { color: "#7E9BD1" })}${kpi("Traçage rétrograde réussi", pc(tr.retrograde_pct, 1), `${nf(tr.retrograde)} ${T("confirmés avec une source identifiée")}`, { color: "#B98D6B" })}${kpi("Cas avec contacts listés", pc(tr.avec_contacts_listes_pct, 1), `${nf(tr.avec_contacts_listes)} ${T("confirmés (28 j) ayant au moins un contact listé")}`)}${kpi("Aucun lien", pc(tr.aucun_pct, 1), `${nf(tr.aucun)} ${T("confirmés (28 j) ni connus comme contacts, ni reliés à une source")}`, { cls: tr.aucun_pct > 50 ? "alert" : "", color: "#D08B5B" })}</div>
      ${interp("Interprétation (expertise épidémiologique)", [
        `${T("Avec k =")} ${nf(nb.k, 2)}, ${T("la source d’un cas a en moyenne")} <b>${nf(set.retrograde_freres, 2)}</b> ${T("autres cas secondaires (R(1 + 1/k)), contre")} ${nf(nb.R, 2)} ${T("cas secondaires attendus pour un cas pris au hasard : retrouver la source rapporte environ")} <b>${nf(set.gain_retrograde, 1)} ${T("fois")}</b> ${T("plus de cas que le seul traçage prospectif.")}`,
        `${T("Sur les 28 derniers jours, seuls")} ${pc(tr.prospectif_pct, 1)} ${T("des nouveaux confirmés étaient connus comme contacts (traçage prospectif) et")} ${pc(tr.retrograde_pct, 1)} ${T("ont une source identifiée (traçage rétrograde) : la grande majorité des chaînes échappe au traçage.")}`,
        T("Recommandations : (1) pour chaque nouveau cas, investigation rétrograde sur 21 jours avant le début des symptômes (funérailles, soins à un malade, visites en structure de santé, tradipraticiens) ; (2) listage exhaustif de tous les participants aux événements identifiés ; (3) priorité de suivi aux contacts des événements de super-propagation ; (4) suivi quotidien de l’indicateur « % de nouveaux cas connus comme contacts » (objectif > 80 %)."),
        T("Limites : les liens sont incomplets (sous-détection des sources) et la descendance d’un cas peut être répartie entre plusieurs listes ; k et R observés décrivent la transmission documentée, pas la transmission totale.")])}`, { png: "tracage_prospectif_retrograde" })}
    <div class="grid g21">
      ${panel("Taux d’attaque secondaire par lieu d’exposition", T("Contacts listés devenus cas ; IC de Wilson à 95 % ; test du χ² d’homogénéité"), `${sarTable(sp.lieux?.circonstance)}`)}
      ${panel("Par type de contact et par relation", "", `${sarTable(sp.lieux?.type_contact)}<div style="height:10px"></div>${sarTable(sp.lieux?.relation)}`)}
    </div>
    ${isPublic && !pubParcours ? "" : panel("Graphe des lieux potentiels de transmission", T("Chaque grappe = un cas index (rond rose = source avec source connue, blanc = source non identifiée) relié au lieu d’exposition (M = ménage/foyer, H = structure de santé, T = travail, F = funérailles), puis à ses contacts ; couleur = type de transmission ; anneau rouge = contact devenu cas ; carré plein = suivi de 21 jours terminé (quarantaine menée à terme), carré pointillé = suivi en cours, sans carré = perdu de vue ou suivi incomplet"),
      `<div class="flex" style="margin-bottom:8px">
        <label class="field">${T("Lieu")}<select data-state="ssPlace">${["Tous", "Funérailles", "Hôpital", "Lieu du travail", "Foyer"].map(v => `<option value="${v}" ${S.ssPlace === v ? "selected" : ""}>${T(v === "Tous" ? "Tous les lieux" : HUBL[v][1])}</option>`).join("")}</select></label>
        <label class="field">${T("Taille minimale de la grappe")}<select data-state="ssMin">${["2", "5", "10", "20"].map(v => `<option value="${v}" ${S.ssMin === v ? "selected" : ""}>≥ ${v} ${T("contacts")}</option>`).join("")}</select></label>
        <label class="small flex" style="gap:4px"><input type="checkbox" data-check="ssCases" ${S.ssCases ? "checked" : ""}>${T("Grappes avec au moins un contact devenu cas")}</label>
      </div><div id="c-ss-net"></div><div class="legend">${Object.entries(SETC).map(([k, c]) => `<span><i class="round" style="background:${c}"></i>${T(k)}</span>`).join("")}<span><i class="round" style="background:#E8A598"></i>${T("Source avec source connue")}</span><span><i class="round" style="background:#F4F2EC;border:1px solid #999"></i>${T("Source non identifiée")}</span><span><i style="background:transparent;border:2px solid ${col("--st-conf")};border-radius:50%"></i>${T("Devenu cas")}</span><span><i style="background:transparent;border:1.5px solid ${col("--ink-2")}"></i>${T("Suivi 21 j terminé")}</span><span><i style="background:transparent;border:1.5px dashed ${col("--ink-2")}"></i>${T("Suivi en cours")}</span></div>`, { png: "lieux_transmission" })}`;
  }
  function sarTable(t) {
    if (!t) return "";
    const mx = Math.max(1, ...t.lignes.map(r => r.ic95[1] || 0));
    return `<h3 class="small" style="margin:0 0 6px">${T(t.label)}${t.test ? ` <span class="muted">(χ² = ${nf(t.test.chi2, 1)}, p ${t.test.p < .001 ? "< 0,001" : "= " + nf(t.test.p, 3)})</span>` : ""}</h3>
      <div class="table-wrap"><table class="rsum"><thead><tr><th>${T("Catégorie")}</th><th>${T("Contacts")}</th><th>${T("Devenus cas")}</th><th style="min-width:180px">${T("Taux d’attaque secondaire (IC 95 %)")}</th><th>${T("Suspects")}</th><th>${T("Perdus de vue")}</th></tr></thead><tbody>${t.lignes.map(r => `<tr><td>${esc(T(r.valeur))}</td><td>${nf(r.contacts)}</td><td>${nf(r.devenus_cas)}</td><td><div style="position:relative;height:14px;background:${col("--surface-3")};border-radius:3px"><i style="position:absolute;left:${100 * r.ic95[0] / mx}%;width:${Math.max(.5, 100 * (r.ic95[1] - r.ic95[0]) / mx)}%;top:5px;height:4px;background:${col("--rc-purple")};opacity:.45"></i><i style="position:absolute;left:calc(${100 * (r.taux_pct || 0) / mx}% - 4px);top:3px;width:8px;height:8px;border-radius:50%;background:${col("--rc-purple")}"></i></div><span class="small">${pc(r.taux_pct, 2)} ${ci(r.ic95[0], r.ic95[1], 2)}</span></td><td>${nf(r.devenus_suspects)}</td><td>${nf(r.perdus_de_vue)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function superCharts() {
    const { sp, set } = ssData(); if (!set) return;
    const n = set.n || 1;
    const off = set.histogramme.map((v, i) => ({ k: i, p: v / n, nb: set.pmf_nb[i], po: set.pmf_poisson[i] }));
    Ch.xy($("#c-ss-off"), { data: off, x: "k", height: 240, barWidth: .9, barStroke: "--surface", digits: 4, yFmt: v => nf(v, 2), xLabel: (v, r, tip) => tip ? `${v} ${T("cas secondaires")}, ${nf(set.histogramme[v])} ${T("cas")}` : v, xLabelWidth: 22,
      vlines: [{ i: Math.min(set.seuil_sse + 1, off.length - 1), edge: true, color: "--critical", label: `${T("seuil SSE")} > ${set.seuil_sse}` }],
      series: [{ key: "p", label: T("Proportion observée"), color: "--rc-salmon" }, { key: "nb", label: T("Binomiale négative"), color: "--rc-purple", type: "line", dash: "5 4", markers: true, r: 2.6 }, { key: "po", label: T("Poisson (même moyenne)"), color: "--ink-2", type: "line", dash: "2 3", markers: false }] });
    const L = set.lorenz.map((a, i) => ({ x: Math.round(100 * a[0]) + " %", nb: 100 * a[1], emp: set.lorenz_empirique[i] ? 100 * set.lorenz_empirique[i][1] : null, homo: 100 * a[0],
      ebo: sp.references?.[1]?.lorenz?.[i] ? 100 * sp.references[1].lorenz[i][1] : null, sars: sp.references?.[2]?.lorenz?.[i] ? 100 * sp.references[2].lorenz[i][1] : null }));
    Ch.xy($("#c-ss-lor"), { data: L, x: "x", height: 280, percent: true, digits: 1, xLabel: (v, r, tip) => tip ? `${T("les")} ${v} ${T("cas les plus infectieux")}` : v, xLabelWidth: 40,
      vlines: [{ i: 8, color: "--muted", label: "20 %" }], hlines: [{ y: 80, color: "--muted", label: "80 %" }],
      series: [{ key: "nb", label: `${T("Binomiale négative")} (k = ${nf(set.nb.k, 2)})`, color: "--rc-purple", type: "line", markers: false, width: 2.6 }, { key: "emp", label: T("Observé"), color: "--rc-salmon", type: "line", markers: false },
        { key: "sars", label: "SARS-1 (k = 0,16)", color: "--critical", type: "line", dash: "4 3", markers: false, width: 1.4 }, { key: "ebo", label: `${sp.references?.[1]?.maladie || "Ebola"} (k = ${nf(sp.references?.[1]?.k, 2)})`, color: "--s3", type: "line", dash: "4 3", markers: false, width: 1.4 },
        { key: "homo", label: T("Transmission homogène"), color: "--line-2", type: "line", dash: "2 3", markers: false, width: 1 }] });
    const cl = ["2", "5", "10", "25"].map(c => ({ c: "≥ " + c, nb: 100 * (set.grappes[c] || 0), emp: 100 * (set.grappes_empiriques[c] || 0) }));
    Ch.xy($("#c-ss-cl"), { data: cl, x: "c", height: 220, percent: true, digits: 1, xLabel: (v, r, tip) => tip ? `${T("grappe")} ${v} ${T("cas")}` : v, series: [{ key: "nb", label: T("Modèle (binomiale négative)"), color: "--rc-purple" }, { key: "emp", label: T("Observé"), color: "--rc-salmon" }] });
    const tr = sp.tracage || {};
    Ch.tracingDiagram($("#c-ss-trace"), { tFwd: T("Traçage prospectif seul"), tBack: T("Traçage prospectif et rétrograde"),
      nFwd: `${T("Observé")} : ${pc(tr.prospectif_pct, 1)} ${T("des nouveaux cas déjà listés comme contacts")}`, nBack: `${T("Observé")} : ${pc(tr.retrograde_pct, 1)} ${T("avec source retrouvée")} · ${T("gain attendu")} × ${nf(set.gain_retrograde, 1)}`,
      lT: T("Transmission"), lOk: T("Traçage réussi"), lKo: T("Traçage échoué"), lCase: T("Cas non détecté"), lIdx: T("Cas index du traçage"), lQ: T("Cas mis en quarantaine / suivi") });
    if ($("#c-ss-net")) {
      const minN = Number(S.ssMin), groups = new Map();
      contacts.forEach(x => { if (x.st === "Doublon" || !inProv(x)) return; const c = circKey(x.circ); if (S.ssPlace !== "Tous" && c !== S.ssPlace) return; if (!HUBL[c]) return; const key = x.ix + "§" + c; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(x); });
      let cls = [...groups.entries()].map(([key, xs]) => { const [ix, c] = key.split("§"); return { ix, c, xs, cases: xs.filter(x => x.st === "Devenu confirmé").length }; })
        .filter(g => g.xs.length >= minN && (!S.ssCases || g.cases > 0)).sort((a, b) => b.cases - a.cases || b.xs.length - a.xs.length).slice(0, 30);
      const clusters = cls.map(g => { const ic = caseBy.get(g.ix) || {}; const hasSrc = (ic.src || []).length > 0;
        return { id: g.ix + g.c, hub: { letter: HUBL[g.c][0], title: `<b>${T(HUBL[g.c][1])}</b><div>${nf(g.xs.length)} ${T("contacts exposés")} · ${nf(g.cases)} ${T("devenus cas")}</div>` },
          source: { label: ic.ini || "", color: hasSrc ? "#E8A598" : "#F4F2EC", title: `<b>${esc(ic.id || g.ix)}</b> ${esc(ic.ini || "")}<div>${esc(T(ic.cls || ""))} · ${esc(ic.zs || "")}</div><div>${hasSrc ? T("source connue") : T("source non identifiée")}</div>`, k: g.ix },
          caption: `${esc((ic.id || g.ix).slice(-12))} · ${nf(g.xs.length)}`,
          nodes: g.xs.map(x => ({ color: SETC[transCat(x)], caseRing: x.st === "Devenu confirmé", frame: x.st === "Suivi terminé (21 j)" ? "solid" : ["Vu ≤24 h", "Vu 1–3 j"].includes(x.st) ? "dashed" : null, k: x.k,
            title: `<b>${esc(x.id)}</b> · ${esc(x.ini)}<div>${esc(T(transCat(x)))} · ${esc(T(String(x.rel || "—")))}</div><div>${esc(T(String(x.type || "").replace(/^\d\.\s*/, "")))}</div><div>${T("Statut")} : <b>${esc(T(x.st))}</b></div>` })) }; });
      Ch.settingNet($("#c-ss-net"), { clusters, height: 420, maxHeight: 2000, empty: T("Aucune grappe ne correspond aux filtres."), info: `${nf(clusters.length)} ${T("grappes")} · ${nf(clusters.reduce((s, c) => s + c.nodes.length, 0))} ${T("contacts")} · ${T("cliquer la source pour ouvrir son parcours")}`, onSource: c => go("journey", c.source.k) });
    }
  }

  /* ================= LABORATOIRES ================= */
  function labsView() {
    const labs = D.labs || [];
    const tot = labs.reduce((s, x) => s + x.tests_valides, 0), pos = labs.reduce((s, x) => s + x.positifs, 0);
    return `
    <div class="grid g4">${kpi("Échantillons analysés", nf(tot), T("Résultat positif ou négatif"))}${kpi("Positifs", nf(pos), "", { color: "--s2" })}${kpi("Positivité globale", pc(tot ? 100 * pos / tot : null), T("Positifs / analysés"))}${kpi("Laboratoires", nf(labs.length), "")}</div>
    <div class="grid g2">
      ${panel("Échantillons analysés par semaine", T("Positifs et négatifs (barres empilées)"), `<div id="c-lab1"></div>`, { png: "labo_volumes", tools: `<select data-state="lab"><option value="Tous">${T("Tous les laboratoires")}</option>${labs.map(l => `<option ${S.lab === l.laboratoire ? "selected" : ""}>${esc(l.laboratoire)}</option>`).join("")}</select>` })}
      ${panel("Taux de positivité hebdomadaire", T("Positifs / échantillons analysés"), `<div id="c-lab2"></div>`, { png: "labo_positivite" })}
    </div>
    ${panel("Comparaison des laboratoires", T("Intervalle de confiance de Wilson à 95 %"), table("labs", labs, [{ k: "laboratoire", t: "Laboratoire" }, { k: "tests_valides", t: "Analysés", num: true }, { k: "positifs", t: "Positifs", num: true }, { k: "negatifs", t: "Négatifs", num: true }, { k: "taux_positivite_pct", t: "Positivité %", num: true, d: 1 }, { k: "ic", t: "IC 95 %", v: x => `${nf(x.ic95_inf_pct, 1)}, ${nf(x.ic95_sup_pct, 1)}` }], { sort: "tests_valides" }), { csv: "labs" })}`;
  }
  function labWeekly() {
    if (S.lab === "Tous") return D.lab_weekly || [];
    const g = {}; (D.lab_daily || []).filter(x => x.laboratoire === S.lab).forEach(r => { const wd = (new Date(r.date + "T00:00:00Z").getUTCDay() + 6) % 7, k = addDays(r.date, -wd); g[k] ??= { week: k, tests: 0, positifs: 0, non_positifs: 0 }; g[k].tests += r.tests; g[k].positifs += r.positifs; g[k].non_positifs += r.negatifs; });
    return Object.values(g).sort((a, b) => a.week.localeCompare(b.week)).map(r => ({ ...r, positivite_pct: r.tests ? 100 * r.positifs / r.tests : null }));
  }
  function labsCharts() {
    const w = labWeekly().slice(-20);
    Ch.xy($("#c-lab1"), { data: w, x: "week", stacked: true, height: 250, xLabel: (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v), series: [{ key: "positifs", label: T("Positifs"), color: "--s2" }, { key: "non_positifs", label: T("Négatifs"), color: "--seq-2" }] });
    Ch.xy($("#c-lab2"), { data: w, x: "week", height: 250, percent: true, xLabel: (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v), series: [{ key: "positivite_pct", label: T("Positivité"), color: "--s1", type: "line" }] });
  }

  /* Laboratoires : activité des laboratoires (fichier labo) et valeurs Ct / délais (Linelist lln) réunis dans un seul menu */
  function labsAllView() {
    const hasCt = !!LL().laboratoire;
    if (!hasCt && S.labTab === "ct") S.labTab = "act";
    const sub = [["act", "Activité et positivité", "échantillons, positivité, comparaison des laboratoires"], ["ct", "Valeurs Ct et délais", "gravité, circuit de laboratoire, machines (Linelist lln)"]];
    const tabs = `<div class="subtabs" role="tablist">${sub.map(([k, l, d]) => `<button role="tab" aria-selected="${S.labTab === k}" data-subtab="labTab" data-v="${k}" class="${S.labTab === k ? "on" : ""}" ${k === "ct" && !hasCt ? "disabled" : ""}><b>${T(l)}</b><small>${T(d)}</small></button>`).join("")}</div>`;
    return tabs + (S.labTab === "ct" ? lab2View() : labsView());
  }
  function labsAllCharts() { (S.labTab === "ct" ? lab2Charts : labsCharts)(); }

  /* ================= NOWCASTING ================= */
  function nowcastView() {
    const n = D.nowcast || {}, rows = (n.series || []).slice(-S.nowH), l7 = rows.slice(-7);
    const obs = l7.reduce((s, x) => s + x.observes, 0), adj = l7.reduce((s, x) => s + x.attendus_corriges, 0), p = n.probabilite_croissance_pct || 0;
    const sig = p >= 70 ? T("une croissance probable") : p <= 30 ? T("une diminution probable") : T("une évolution incertaine ou stable");
    const last = rows[rows.length - 1] || {};
    return `
    <div class="grid g4">${kpi("Délai médian DDS → notification", nf(n.delai_median_jours, 1) + " j", `P90 : ${nf(n.delai_p90_jours, 1)} j`)}${kpi("Observés (7 derniers jours)", nf(obs), T("Par date de début des symptômes"))}${kpi("Attendus après correction", nf(adj, 0), `${T("Écart")} : ${nf(Math.max(0, adj - obs), 0)} ${T("cas non encore notifiés")}`, { color: "--s2" })}${kpi("Probabilité de croissance", p < 1 ? "< 1 %" : p > 99 ? "> 99 %" : pc(p, 0), sig, { cls: p >= 70 ? "alert" : "" })}</div>
    ${panel("Cas confirmés observés et corrigés du retard", T("Par date de début des symptômes"), `<div id="c-now"></div><div class="notice"><b>${T("Interprétation")} :</b> ${T("sur les 7 derniers jours,")} ${nf(obs)} ${T("cas observés contre")} ${nf(adj, 1)} ${T("attendus après correction, ce qui suggère")} ${sig}. ${T("Complétude estimée du dernier jour")} : ${pc(last.completude_estimee_pct, 0)}. ${T("Les derniers jours sont les plus incertains.")}</div>`, { png: "nowcasting", tools: `<select data-state="nowH">${[14, 30, 60, 90, 120].map(h => `<option value="${h}" ${S.nowH == h ? "selected" : ""}>${h} ${T("jours")}</option>`).join("")}</select>` })}
    ${panel("Détail", esc(T(n.methode || "")), table("now", [...rows].reverse(), [{ k: "date", t: "Date", v: x => dfmt(x.date) }, { k: "observes", t: "Observés", num: true }, { k: "attendus_corriges", t: "Attendus corrigés", num: true, d: 1 }, { k: "borne_inf_95", t: "Borne inf. 95 %", num: true, d: 1 }, { k: "borne_sup_95", t: "Borne sup. 95 %", num: true, d: 1 }, { k: "completude_estimee_pct", t: "Complétude %", num: true }], { maxh: 360, search: false }), { csv: "now" })}`;
  }
  function nowcastCharts() {
    Ch.xy($("#c-now"), { data: (D.nowcast?.series || []).slice(-S.nowH), x: "date", height: 290, xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), band: { lo: "borne_inf_95", hi: "borne_sup_95", color: "--s2", label: T("Intervalle 95 %") },
      series: [{ key: "observes", label: T("Observés"), color: "--seq-3" }, { key: "attendus_corriges", label: T("Corrigés du retard"), color: "--s2", type: "line" }] });
  }

  /* ================= PRÉVISIONS ================= */
  const FT = { confirmes: "Cas confirmés", alertes: "Alertes", suspects: "Cas suspects", deces: "Décès", contacts_symptomatiques: "Contacts symptomatiques", prelevements: "Prélèvements", demande_lits: "Admissions (lits)", charge_laboratoire: "Charge laboratoire" };
  function forecastView() {
    const all = S.fLevel === "National" ? (D.forecast_national || []) : (D.forecast_geo || []).filter(x => x.niveau === S.fLevel);
    const terr = [...new Set(all.map(x => x.territoire))].sort(); if (!terr.includes(S.fTerr)) S.fTerr = terr[0] || "National";
    const tg = [...new Set(all.filter(x => x.territoire === S.fTerr).map(x => x.cible))]; if (!tg.includes(S.fTarget)) S.fTarget = tg[0] || "confirmes";
    const rows = all.filter(x => x.territoire === S.fTerr && x.cible === S.fTarget && x.horizon_jour <= S.fH);
    // intervalle du total : somme des variances journalières (les bornes journalières ne s'additionnent pas)
    const tot = rows.reduce((s, x) => s + x.attendu, 0), sdT = Math.sqrt(rows.reduce((s, x) => s + Math.pow((x.borne_sup_95 - x.borne_inf_95) / 3.92, 2), 0));
    const lo = Math.max(0, tot - 1.96 * sdT), hi = tot + 1.96 * sdT;
    return `
    <h2 class="pil-q" style="margin-top:0">${T("Prévision à court terme : cas confirmés des 3 et 7 prochains jours")}</h2>
    ${pcBlock()}
    <h2 class="pil-q">${T("Prévisions à moyen terme et autres indicateurs")}</h2>
    <div class="flex" style="margin-bottom:12px">
      <label class="field">${T("Niveau")}<select data-state="fLevel">${["National", "Province", "Zone de santé"].map(x => `<option value="${x}" ${S.fLevel === x ? "selected" : ""}>${T(x)}</option>`).join("")}</select></label>
      <label class="field">${T("Territoire")}<select data-state="fTerr">${terr.map(x => `<option ${S.fTerr === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
      <label class="field">${T("Indicateur")}<select data-state="fTarget">${tg.map(x => `<option value="${x}" ${S.fTarget === x ? "selected" : ""}>${T(FT[x] || x)}</option>`).join("")}</select></label>
      <label class="field">${T("Horizon")}<select data-state="fH">${[14, 30, 60, 90, 120].map(x => `<option value="${x}" ${S.fH == x ? "selected" : ""}>${x} ${T("jours")}</option>`).join("")}</select></label>
    </div>
    <div class="grid g3">${kpi("Total attendu sur l’horizon", nf(tot), `${T("Intervalle 95 %")} : ${nf(lo)}, ${nf(hi)}`, { color: "--s2" })}${kpi("Moyenne attendue par jour", nf(rows.length ? tot / rows.length : null, 1), "")}${kpi("Horizon", `${S.fH} ${T("jours")}`, T("Au-delà de 30 jours : scénarios exploratoires"))}</div>
    ${panel(`${T(FT[S.fTarget] || S.fTarget)}, ${esc(S.fTerr)}`, T("Historique récent observé puis prévision de l’ensemble pondéré"), `<div id="c-fc"></div>`, { png: "prevision" })}
    ${panel("Validation rétrospective des modèles", T("Erreur sur les derniers jours retenus ; poids de l’ensemble inversement proportionnels à la MAE"), table("fv", (D.forecast_validation || []).filter(x => x.target === S.fTarget), [{ k: "modele", t: "Modèle" }, { k: "MAE", t: "MAE", num: true, d: 2 }, { k: "RMSE", t: "RMSE", num: true, d: 2 }, { k: "WIS95", t: "WIS95", num: true, d: 2 }, { k: "couverture_95_pct", t: "Couverture 95 %", num: true, d: 0 }], { search: false }))}`;
  }
  function forecastCharts() {
    pcChart();
    const all = S.fLevel === "National" ? (D.forecast_national || []) : (D.forecast_geo || []).filter(x => x.niveau === S.fLevel);
    const rows = all.filter(x => x.territoire === S.fTerr && x.cible === S.fTarget && x.horizon_jour <= S.fH);
    let hist = [];
    const map = { confirmes: "confirmes", alertes: "alertes", suspects: "suspects", deces: "deces" };
    if (map[S.fTarget]) {
      if (S.fLevel === "National") hist = (D.daily || []).slice(-45).map(r => ({ date: r.date, observe: r[map[S.fTarget]] }));
      else { const g = {}; (D.zone_daily || []).filter(r => (S.fLevel === "Province" ? r.province : r.zone_sante) === S.fTerr).forEach(r => { g[r.date] = (g[r.date] || 0) + (r[map[S.fTarget]] || 0); }); hist = Object.keys(g).sort().slice(-45).map(d => ({ date: d, observe: g[d] })); }
    }
    const kInc = Number(D.preprocessing?.parametres?.jours_incomplets_prevision ?? 3);
    hist.forEach((r, i) => { if (i >= hist.length - kInc) { r.observe_inc = r.observe; r.observe = null; } });
    const data = hist.concat(rows.map(r => ({ date: r.date, attendu: r.attendu, lo: r.borne_inf_95, hi: r.borne_sup_95 })));
    Ch.xy($("#c-fc"), { data, x: "date", height: 300, xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v), band: { lo: "lo", hi: "hi", color: "--s2", label: T("Intervalle 95 %") },
      series: [{ key: "observe", label: T("Observé"), color: "--seq-3" }, { key: "observe_inc", label: T("Observé (jours incomplets, exclus du modèle)"), color: "--seq-1" }, { key: "attendu", label: T("Prévision"), color: "--s2", type: "line" }], stacked: true });
  }

  /* ================= PRIORISATION ================= */
  const CONTRIB = [["nouveaux_confirmes", "Nouveaux confirmés", "--s2"], ["croissance", "Croissance", "--s8"], ["deces_14j", "Décès", "--s7"], ["contacts_non_vus", "Contacts non vus", "--s4"], ["contacts_suspects", "Contacts suspects/cas", "--s5"], ["nouveaux_cas_hors_contacts_pct", "Nouveaux cas hors contacts", "--s1"], ["positivite_pct", "Positivité", "--s3"], ["autres", "Délai et couverture", "--s6"]];
  function priorityView() {
    const r = (D.risk_scores || []).filter(inProv).map(x => ({ ...x, c: { ...x.contributions, autres: (x.contributions?.delai_notification_jours || 0) + (x.contributions?.couverture_geo_pct || 0) } }));
    const mx = Math.max(1, ...r.map(x => x.risk_score));
    return `<div class="notice"><b>${T("Score de risque additif et explicable")}</b>, ${T("somme pondérée d’indicateurs normalisés entre zones : nouveaux confirmés 22 %, croissance 16 %, décès 14 %, contacts non vus 12 %, contacts devenus suspects/cas 10 %, nouveaux cas hors listes de contacts 10 %, positivité 7 %, délai de notification 5 %, couverture géographique 4 %.")}</div>
    ${panel("Classement des zones", T("Longueur = score ; couleurs = contribution de chaque facteur"), `<div class="hbars">${r.slice(0, 25).map(x => `<div class="hbar" style="grid-template-columns:minmax(90px,160px) 1fr 110px"><span>${esc(x.zone_sante)}</span><div class="track" style="display:flex;width:${100 * x.risk_score / mx}%;background:none">${CONTRIB.map(([k, t, c]) => (x.c[k] || 0) > 0 ? `<i title="${T(t)} : ${nf(x.c[k], 1)}" style="width:${100 * x.c[k] / Math.max(x.risk_score, 1e-9)}%;background:${col(c)};border-radius:0"></i>` : "").join("")}</div><b>${nf(x.risk_score, 1)} ${badge(x.niveau_risque, RISK[x.niveau_risque])}</b></div>`).join("")}</div>${legend(CONTRIB.map(([k, t, c]) => ({ t, c })))}`)}
    ${panel("Détail des indicateurs", "", table("prio", r, [{ k: "zone_sante", t: "Zone" }, { k: "risk_score", t: "Score", num: true, d: 1 }, { k: "niveau_risque", t: "Niveau", v: x => badge(x.niveau_risque, RISK[x.niveau_risque]), csv: x => x.niveau_risque }, { k: "nouveaux_confirmes", t: "Confirmés 7 j", num: true }, { k: "croissance", t: "Croissance", num: true, d: 2 }, { k: "deces_14j", t: "Décès 14 j", num: true }, { k: "contacts_non_vus", t: "Non vus >3 j", num: true }, { k: "nouveaux_cas_hors_contacts_pct", t: "% hors contacts", num: true }, { k: "positivite_pct", t: "Positivité %", num: true, d: 1 }, { k: "explication", t: "Explication", wrap: true }], { sort: "risk_score" }), { csv: "prio" })}`;
  }

  /* ================= QUALITÉ & PREPROCESSING ================= */
  function qualityView() {
    const q = D.quality_framework || {}, pp = D.preprocessing || {}, lk = D.linkage || {};
    const j = pp.journal || [];
    return `
    <div class="grid g3">
      ${panel("Score de qualité des données", T("Moyenne des dimensions calculables"), `<div class="score-ring" style="--v:${q.score_global_pct || 0}"><b>${pc(q.score_global_pct, 0)}</b></div>`)}
      ${panel("Dimensions", "", hbars((q.dimensions || []).filter(d => d.score_pct !== null), "dimension", "score_pct", { pct: true, limit: 10, color: r => r.score_pct >= 90 ? "--good" : r.score_pct >= 75 ? "--warn" : "--critical" }), { cls: "" })}
      ${panel("Alignement cas index ↔ contacts", T("Méthode de liaison de chaque contact à son cas index"), hbars(lk.methodes || [], "methode", "contacts", { color: "--s1" }) + `<div style="margin-top:12px">${(lk.confiance || []).map(x => badge(`${T(x.confiance)} : ${nf(x.contacts)}`, CONF[x.confiance])).join(" ")}</div>`)}
    </div>
    ${panel("Journal de preprocessing", `${T("Fenêtre de dates plausibles")} : ${dfmt(pp.fenetre_dates?.[0])} → ${dfmt(pp.fenetre_dates?.[1])}`, `<div class="pipeline">${j.map((s, i) => `<div class="pstep"><div class="n">${i + 1}</div><div><h4>${esc(T(s.etape))} <span class="badge">${esc(T(s.base))}</span></h4><p>${esc(s.detail || "")}</p></div><div class="io">${s.avant !== null ? `${nf(s.avant)} → ` : ""}<b>${s.apres !== null ? nf(s.apres) : ""}</b></div></div>`).join("")}</div>${(pp.avertissements || []).length ? `<div class="notice warn">${pp.avertissements.map(esc).join("<br>")}</div>` : ""}`)}
    ${isPublic ? "" : panel("Liens cas index à vérifier", T("Liens de confiance moyenne ou faible ; les noms sont dans le fichier Excel de validation (outputs/confidentiel)"), table("lk-verif", lk.a_verifier || [], [{ k: "id_saisi", t: "ID saisi (contact tracing)" }, { k: "initiales_saisies", t: "Init. saisies" }, { k: "id_linelist", t: "ID retenu (Linelist)" }, { k: "initiales_linelist", t: "Init. Linelist" }, { k: "methode", t: "Méthode" }, { k: "confiance", t: "Confiance", v: x => badge(x.confiance, CONF[x.confiance]), csv: x => x.confiance }, { k: "similarite_nom", t: "Similarité nom %", num: true }, { k: "n_lignes", t: "Lignes", num: true }, { k: "zone_contacts", t: "Zone" }], { sort: "n_lignes" }), { csv: "lk-verif" })}
    ${panel("Registre des contrôles", T("Règles déterministes, probabilistes, statistiques et ML"), table("dq", q.issues || [], [{ k: "dimension", t: "Dimension" }, { k: "controle", t: "Contrôle", wrap: true }, { k: "anomalies", t: "Anomalies", num: true }, { k: "denominateur", t: "Dénominateur", num: true }, { k: "taux_conformite_pct", t: "Conformité %", num: true, v: x => progress(x.taux_conformite_pct), sortv: x => x.taux_conformite_pct }, { k: "type_regle", t: "Type" }, { k: "severite", t: "Sévérité" }], { sort: "taux_conformite_pct", dir: 1 }), { csv: "dq" })}
    ${panel("Complétude des variables clés", "", table("compl", q.completude_variables || [], [{ k: "base", t: "Base" }, { k: "variable", t: "Variable" }, { k: "completude_pct", t: "Complétude", v: x => progress(x.completude_pct), sortv: x => x.completude_pct }, { k: "manquants", t: "Manquants", num: true }], { sort: "completude_pct", dir: 1, search: false }))}`;
  }

  /* ================= MÉTHODOLOGIE ================= */
  // « Priority N » en gras, en anglais dans les deux versions (demande de l'équipe), suivi du reste de l'orientation
  function prioHtml(s) {
    const tx = T(s || ""), m = tx.match(/^Priorit(?:é|y)\s*(\d)(.*)$/s);
    return m ? `<b>Priority ${m[1]}</b>${esc(m[2])}` : esc(tx);
  }
  function methodView() { return panel("Méthodologie", T("Définitions, preprocessing, alignement et modèles"), `<div class="method">${(window.HUB_METHOD || {})[lang] || ""}</div>`); }
  function termsView() { return panel("Conditions d’utilisation", "", `<div class="method">${(window.HUB_TERMS || {})[lang] || ""}</div>`); }

  /* ================= Rendu ================= */
  /* ======================================================================
     v3.4 : Rt multi-méthodes, zones à risque, analyses lln, Linelist fusionnée, chargement des fichiers
     ====================================================================== */
  const RTM_COL = { RP: "--s1", RPa: "--s5", WT: "--s3", EG: "--s4", DSS: "--s2", BPS: "--s6", FBI: "--s7", FBIs: "--s8", SB: "--st-done", ICL: "--ink" };
  const RTM_INFO = {
    RP: ["Renouvellement (Cori 2013, EpiEstim)", "Fenêtre glissante de 7 jours, a priori Gamma(1, 5)", "Référence opérationnelle ; bien calibré en transmission modérée", "Retard d’environ une demi-fenêtre ; sensible au choix de la fenêtre et de l’intervalle sériel"],
    RPa: ["EpiEstim, fenêtre optimale (Parag & Donnelly 2020)", "Fenêtre choisie parmi 3 à 21 jours par l’erreur de prédiction cumulée (APE)", "Fenêtre objective, adaptée aux données", "Même hypothèses qu’EpiEstim"],
    WT: ["Wallinga & Teunis 2004 (Rt de cas)", "Probabilité de chaque paire infecteur–infecté selon l’intervalle sériel ; censure à droite corrigée (Cauchemez 2006)", "Interprétation directe : nombre de cas secondaires d’un cas apparu ce jour", "Utilise des données futures : les 2 à 3 dernières semaines ne sont pas estimables"],
    EG: ["Croissance exponentielle (Wallinga & Lipsitch 2007 ; package R0)", "Pente r d’une régression de Poisson sur 21 jours, R = (1 + r σ²/ρ)^(ρ²/σ²)", "Simple ; bon outil d’alerte en croissance", "Biaisé et faux négatifs près du seuil R = 1 (article : 15 % de faux négatifs)"],
    DSS: ["Lissage spline par dérivée (Barro et al. 2026)", "P-spline de Poisson (vraisemblance marginale), dérivée de log μ(t), puis fonction génératrice des moments", "Le plus précis (biais, EQM) et le mieux calibré en transmission forte ou faible dans l’article", "Effets de bord en fin de série ; dépend de la qualité de la courbe"],
    BPS: ["P-splines bayésiennes (Gressani 2022, EpiLPS)", "Binomiale négative + P-spline, approximation de Laplace (LPSMAP), Rt = μt / Σ μ(t−s) ws", "Gère la surdispersion ; courbe lisse", "Le moins robuste pour R0 dans l’article (queues longues, sous-couverture)"],
    FBI: ["Filtrage bayésien (Parag 2021, EpiFilter)", "Rt suit une marche aléatoire ; filtre récursif sur grille (η = 0,1)", "Robuste quand les cas sont peu nombreux ; temps réel", "Surestimation et transitions lissées selon η (article)"],
    FBIs: ["EpiFilter, lisseur avant–arrière", "Même modèle, utilise aussi les données futures", "Meilleure précision rétrospective", "Non opérationnel en temps réel (révisé quand arrivent de nouvelles données)"],
    ICL: ["Rt des infections corrigé de la détection (ICL–INRB 2026)", "Alertes validées vivantes et décédées ; non testées pondérées par la positivité de leur type ; détection = p + (1 − p) × létalité hors CTE (42,8 %) ; infections = positives attendues / détection ; Rt = infections / infectiosité, droite de Theil–Sen sur 13 jours", "Corrige les écarts de détection entre zones et dans le temps ; dates de début imputées au hasard ; IC = imputations × bootstrap", "Repose sur une létalité hors CTE supposée et sur la notification de tous les décès ; fenêtre centrée : retard de 6 jours ; sensible aux non-cas non saisis"],
    SB: ["Bayésien séquentiel (Bettencourt & Ribeiro 2008)", "I(t+1) ~ Poisson(I(t) exp(γ (Rt − 1))), γ = 1 / moyenne du SI", "Mise à jour jour par jour", "Peu informatif quand γ est petit (Ebola) : intervalles larges"],
  };
  const rtmData = () => D.rt_methodes || { groupes: [], resultats: {}, methodes: [] };
  function rtmMethodsView() {
    const R = rtmData(), gs = R.groupes || [];
    if (!gs.length) return `<div class="empty">${T("Rt multi-méthodes indisponible (série trop courte).")}</div>`;
    if (!gs.some(g => g.id === S.rtmG)) S.rtmG = gs[0].id;
    const r = R.resultats[S.rtmG] || {}, cons = r.consensus || {}, last = r.dernier || [], perf = r.performance || [];
    const best = perf[0];
    const sigTxt = cons.n_croissance > cons.n_methodes / 2 ? T("croissance") : cons.n_controle > cons.n_methodes / 2 ? T("contrôle (décroissance)") : T("signal incertain");
    const r0 = Object.entries(r.R0 || {}).map(([k, v]) => ({ methode: k, libelle: T((R.methodes.find(m => m.code === k) || {}).libelle || k), R0: v.R0, lo: v.ic95?.[0], hi: v.ic95?.[1] }));
    const byGroup = gs.map(g => { const x = R.resultats[g.id] || {}; const f = k => (x.dernier || []).find(d => d.methode === k); return { id: g.id, nom: g.nom, niveau: g.niveau, cons: x.consensus?.mediane, min: x.consensus?.min, max: x.consensus?.max, nc: x.consensus?.n_croissance, nd: x.consensus?.n_controle, nm: x.consensus?.n_methodes, RP: f("RP")?.mediane, DSS: f("DSS")?.mediane, FBI: f("FBI")?.mediane, BPS: f("BPS")?.mediane }; });
    const sigBadge = s => badge(s, s === "Croissance" ? "b-crit" : s === "Contrôle" ? "b-good" : "b-mod");
    return `
    <div class="flex" style="margin-bottom:12px">
      <label class="field">${T("Territoire")}<select data-state="rtmG">${gs.map(g => `<option value="${esc(g.id)}" ${S.rtmG === g.id ? "selected" : ""}>${esc(T(g.niveau))}, ${esc(g.nom)}</option>`).join("")}</select></label>
      <label class="field">${T("Méthodes")}<select data-state="rtmSet">${[["all", "Toutes"], ["rt", "Temps réel seulement"], ["smooth", "Lissage et rétrospectives"]].map(([v, t]) => `<option value="${v}" ${S.rtmSet === v ? "selected" : ""}>${T(t)}</option>`).join("")}</select></label>
      <div class="seg" data-seg="rtmDays">${[["60", "60 j"], ["120", "120 j"], ["0", "Tout"]].map(([v, t]) => `<button data-v="${v}" class="${S.rtmDays === v ? "on" : ""}">${T(t)}</button>`).join("")}</div>
    </div>
    <div class="grid g4">
      ${kpi("Consensus (médiane des méthodes)", nf(cons.mediane, 2), `${T("Étendue")} ${nf(cons.min, 2)}, ${nf(cons.max, 2)}`, { color: cons.mediane > 1 ? "--critical" : "--s2" })}
      ${kpi("Méthodes en croissance", `${nf(cons.n_croissance)} / ${nf(cons.n_methodes)}`, T("Borne inférieure de l’IC > 1"), { color: "--critical" })}
      ${kpi("Méthodes en contrôle", `${nf(cons.n_controle)} / ${nf(cons.n_methodes)}`, T("Borne supérieure de l’IC < 1"), { color: "--s2" })}
      ${kpi("Meilleure prévision à 1 jour", best ? esc(T(best.libelle)) : "—", best ? `${T("Couverture IC 95 %")} : ${pc(best.couverture_95_pct, 0)}` : "")}
    </div>
    <div class="notice"><b>${T("Lecture")} :</b> ${T("au dernier jour consolidé, les méthodes indiquent")} <b>${sigTxt}</b> ${T("pour")} ${esc(r && gs.find(g => g.id === S.rtmG)?.nom || "")}. ${T("Aucune méthode n’est supérieure partout (Barro et al. 2026) : on décide sur la concordance des méthodes, en privilégiant EpiEstim (contrôle du risque) et le lissage DSS (précision), et on vérifie la calibration empirique ci-dessous.")}</div>
    ${panel("Rt estimé par chaque méthode", T("Médianes ; ligne pointillée : seuil R = 1 ; zone grisée : jours non consolidés (notifications tardives)"), `<div id="c-rtm-all"></div>`, { png: "rt_toutes_methodes" })}
    <div class="grid g3">${(r.series ? Object.keys(r.series) : []).filter(rtmKeep).map(k => panel(METH(k), esc(T(RTM_INFO[k]?.[1] || "")), `<div id="c-rtm-${k}"></div>`, { png: "rt_" + k, cls: "compact" })).join("")}</div>
    <div class="grid g2">
      ${panel("Dernier Rt par méthode", `${T("Dernier jour consolidé ; Wallinga–Teunis s’arrête plus tôt (descendance non encore observée)")}`, table("rtm-last", last, [{ k: "libelle", t: "Méthode", v: x => esc(T(x.libelle)) }, { k: "date", t: "Date", v: x => dfmt(x.date) }, { k: "mediane", t: "Rt médian", num: true, d: 2 }, { k: "ic", t: "IC 95 %", v: x => `${nf(x.ic95[0], 2)}, ${nf(x.ic95[1], 2)}` }, { k: "signal", t: "Signal", v: x => sigBadge(x.signal) }, { k: "temps_reel", t: "Temps réel", v: x => x.temps_reel ? T("Oui") : T("Non") }], { search: false, sort: null }))}
      ${panel("R0 de la phase initiale", `${T("Médiane de Rt jusqu’au point t* où le taux de croissance est maximal")} (${dfmt(r.t_star)}), ${T("méthode de l’article")}`, table("rtm-r0", r0, [{ k: "libelle", t: "Méthode" }, { k: "R0", t: "R0", num: true, d: 2 }, { k: "lo", t: "IC bas", num: true, d: 2 }, { k: "hi", t: "IC haut", num: true, d: 2 }], { search: false, sort: null }))}
    </div>
    ${panel("Calibration empirique : prévision à 1 jour", T("Pour chaque méthode temps réel, Rt(t) × Λ(t+1) prédit les cas du lendemain sur les 60 derniers jours consolidés. Score logarithmique (plus bas = meilleur), erreur absolue moyenne et couverture de l’intervalle à 95 % (idéal : 95 %)."), table("rtm-perf", perf, [{ k: "libelle", t: "Méthode", v: x => esc(T(x.libelle)) }, { k: "score_log", t: "Score log", num: true, d: 2 }, { k: "mae", t: "Erreur absolue moyenne", num: true, d: 1 }, { k: "couverture_95_pct", t: "Couverture IC 95 %", v: x => pc(x.couverture_95_pct, 0) }, { k: "jours", t: "Jours", num: true }], { search: false, sort: null }))}
    ${panel("Comparaison par territoire", T("Dernier Rt consolidé ; consensus = médiane des méthodes ; nombre de méthodes signalant une croissance / un contrôle"), table("rtm-geo", byGroup, [{ k: "nom", t: "Territoire" }, { k: "niveau", t: "Niveau", v: x => T(x.niveau) }, { k: "cons", t: "Consensus", num: true, d: 2 }, { k: "min", t: "Min", num: true, d: 2 }, { k: "max", t: "Max", num: true, d: 2 }, { k: "RP", t: "EpiEstim", num: true, d: 2 }, { k: "DSS", t: "DSS", num: true, d: 2 }, { k: "BPS", t: "EpiLPS", num: true, d: 2 }, { k: "FBI", t: "EpiFilter", num: true, d: 2 }, { k: "nc", t: "Croissance", num: true }, { k: "nd", t: "Contrôle", num: true }], { rowClick: true, rowKey: x => x.id, sort: "cons", dir: -1 }))}
    ${panel("Guide des méthodes", T("Principe, forces et limites ; d’après Barro et al., Discover Public Health 2026, et la littérature citée"), table("rtm-guide", Object.entries(RTM_INFO).map(([k, v]) => ({ code: k, nom: v[0], principe: v[1], forces: v[2], limites: v[3] })), [{ k: "nom", t: "Méthode", wrap: true }, { k: "principe", t: "Principe", wrap: true }, { k: "forces", t: "Forces", wrap: true }, { k: "limites", t: "Limites", wrap: true }], { search: false, sort: null }))}
    <div class="notice small">${T("Paramètres")} : ${T("intervalle sériel")} ${nf(r.parametres?.SI_moyenne, 1)} ± ${nf(r.parametres?.SI_ecart_type, 1)} j ; ${T("fenêtre APE retenue")} ${nf(r.parametres?.fenetre_APE)} j ; DSS λ = ${nf(r.parametres?.DSS?.lambda, 1)}, ${T("ddl")} ${nf(r.parametres?.DSS?.edf, 1)} ; EpiLPS λ = ${nf(r.parametres?.BPS?.lambda, 1)}, φ = ${nf(r.parametres?.BPS?.dispersion_nb, 0)} ; EpiFilter η = ${nf(r.parametres?.EpiFilter_eta, 2)}.</div>`;
  }
  const METH = k => (rtmData().methodes.find(m => m.code === k) || {}).libelle || k;
  const rtmKeep = k => S.rtmSet === "all" || (S.rtmSet === "rt" ? ["RP", "RPa", "EG", "FBI", "SB"].includes(k) : ["WT", "DSS", "BPS", "FBIs", "ICL"].includes(k));
  function rtmRows() {
    const r = rtmData().resultats[S.rtmG]; if (!r) return { rows: [], prov: null };
    const n = r.n, start = r.debut;
    const rows = Array.from({ length: n }, (_, i) => ({ date: addDays(start, i), inc: r.incidence[i] }));
    Object.entries(r.series).forEach(([k, v]) => rows.forEach((x, i) => { const cap = z => z === null || z === undefined ? null : Math.min(z, 4); x[k] = cap(v.med[i]); x[k + "_lo"] = cap(v.lo[i]); x[k + "_hi"] = cap(v.hi[i]); }));
    const d = Number(S.rtmDays) || n;
    const out = rows.slice(-d);
    const prov = r.provisoire_des ? out.findIndex(x => x.date >= r.provisoire_des) : -1;
    return { rows: out, prov: prov >= 0 ? prov : null };
  }
  function rtmMethodsCharts() {
    const { rows, prov } = rtmRows(); if (!rows.length) return;
    const keys = Object.keys(rtmData().resultats[S.rtmG]?.series || {}).filter(rtmKeep);
    const xl = (v, r, tip) => tip ? dfmt(v) : dshort(v);
    const shade = prov !== null ? { from: prov, label: T("provisoire") } : null;
    Ch.xy($("#c-rtm-all"), { data: rows, x: "date", height: 320, xLabel: xl, xTitle: T("Date"), shade, hlines: [{ y: 1, color: "--ink-2", dash: "6 4", label: "R = 1" }], tipSkipNull: true,
      series: keys.map(k => ({ key: k, label: T(METH(k)), color: RTM_COL[k], type: "line", width: k === "RP" || k === "DSS" ? 2.6 : 1.6 })) });
    keys.forEach(k => Ch.xy($("#c-rtm-" + k), { data: rows, x: "date", height: 200, xLabel: xl, xTitle: T("Date"), shade, hlines: [{ y: 1, color: "--ink-2", dash: "6 4" }], tipSkipNull: true,
      bands: [{ lo: k + "_lo", hi: k + "_hi", color: RTM_COL[k], label: T("IC 95 %"), opacity: .22 }], series: [{ key: k, label: T("Rt médian"), color: RTM_COL[k], type: "line" }] }));
  }

  const resRank = (Z, x) => 1 + Z.filter(z => z.province === x.province && (z.score || 0) > (x.score || 0)).length;
  /* ---------------- Rt par province et zone de santé (EpiEstim, fenêtres 7 / 14 / 21 j) ---------------- */
  const TAU_COL = { "7": "--s1", "14": "--s3", "21": "--s7" };
  function rtmView() {
    const modes = [["zones", "Par province et zone de santé"], ["methodes", "Comparaison des 10 méthodes"], ["detection", "Les deux Rt face à face (cas et infections, ICL)"]];
    const seg = `<div class="seg big-seg" data-seg="rtmMode" style="margin-bottom:12px">${modes.map(([v, t]) => `<button data-v="${v}" class="${S.rtmMode === v ? "on" : ""}">${T(t)}</button>`).join("")}</div>`;
    return seg + (S.rtmMode === "methodes" ? rtmMethodsView() : S.rtmMode === "detection" ? iclView() : rtzView());
  }
  function rtmCharts() { if (S.rtmMode === "methodes") rtmMethodsCharts(); else if (S.rtmMode === "detection") iclCharts(); else rtzCharts(); }
  /* ---------------- Détection et Rt des infections (approche ICL–INRB) ---------------- */
  const ICLD = () => D.rt_icl || { groupes: [], series: {} };
  const TEND = { hausse: "▲ hausse", baisse: "▼ baisse", stable: "● stable" };
  function iclView() {
    const R = ICLD(), gs = R.groupes || [];
    if (!gs.length) return `<div class="empty">${T("Méthode ICL indisponible : relancez l’analyse complète.")}</div>`;
    if (!gs.some(g => g.id === S.iclG)) S.iclG = "National";
    const g = gs.find(x => x.id === S.iclG) || gs[0], r = g.rt, a = g.detection, P = R.parametres || {};
    const rtTxt = x => x ? `${nf(x.mediane, 2)} (${nf(x.ic95[0], 2)}–${nf(x.ic95[1], 2)})` : T("données insuffisantes");
    const detTxt = x => x ? `${pc(100 * x.moyenne, 0)} (${nf(100 * x.ic95[0], 0)}–${nf(100 * x.ic95[1], 0)})` : "—";
    const low = x => x.pct_testees_14j !== null && x.pct_testees_14j < 50;
    const rows = gs.filter(x => x.id !== "National").map(x => ({ ...x, rtm: x.rt?.mediane, det: x.detection?.moyenne }));
    const fillR = x => !x.rt ? "" : x.rt.ic95[0] > 1 ? "b-crit" : x.rt.ic95[1] < 1 ? "b-good" : "b-mod";
    const map = (D.cartes?.cartes || []).find(c => /detection/.test(c.fichier));
    const base = D.cartes ? (D.cartes.base || `../reports/${encodeURIComponent(D.cartes.dossier)}/`) : "";
    return `
    <div class="flex" style="margin-bottom:12px">
      <label class="field">${T("Territoire")}<select data-state="iclG">${gs.map(x => `<option value="${esc(x.id)}" ${S.iclG === x.id ? "selected" : ""}>${esc(T(x.niveau))}, ${esc(x.nom)}</option>`).join("")}</select></label>
    </div>
    <div class="grid g4">
      ${kpi("Rt des infections", r ? nf(r.mediane, 2) : "—", r ? `${T("IC 95 %")} ${nf(r.ic95[0], 2)}–${nf(r.ic95[1], 2)} · P(Rt>1) ${pc(100 * r.p_sup_1, 0)} · ${T("centre")} ${dshort(r.date)}${r.tendance_14j ? " · " + T(TEND[r.tendance_14j]) : ""}` : T("moins de 20 cas confirmés sur 28 jours"), { color: r && r.ic95[0] > 1 ? "--critical" : r && r.ic95[1] < 1 ? "--good" : "--warn" })}
      ${kpi("Part des infections détectées", a ? pc(100 * a.moyenne, 0) : "—", a ? `${T("IC 95 %")} ${nf(100 * a.ic95[0], 0)}–${nf(100 * a.ic95[1], 0)} % · ${dshort(a.debut)}–${dshort(a.fin)}${a.tendance ? " · " + T(TEND[a.tendance]) : ""}` : "", { color: "--s1" })}
      ${kpi("Alertes déjà décédées (14 j)", pc(g.pct_decedees_14j, 0), `${nf(g.alertes_valides_14j)} ${T("alertes validées")}`, { color: "--ink-2" })}
      ${kpi("Alertes validées testées (14 j)", pc(g.pct_testees_14j, 0), `${T("positivité")} ${pc(g.positivite_14j, 0)}`, { color: low(g) ? "--critical" : "--s3", cls: low(g) ? "alert" : "" })}
    </div>
    ${low(g) ? `<div class="notice"><b>${T("Attention")} :</b> ${T("moins de la moitié des alertes validées ont un résultat saisi ; si les non-cas ne sont pas saisis, la détection est sous-estimée et le Rt des infections peut être biaisé.")}</div>` : ""}
    ${iclFaceToFace(g, r)}
    <div class="grid g2">
      ${panel(`${T("Part des infections détectées")}, ${esc(g.nom)}`, T("Cas confirmés / infections estimées, sommes glissantes sur 14 jours ; IC 95 %"), `<div id="c-icl-det"></div>`, { png: "detection_icl" })}
      ${panel("Comment lire les deux Rt ensemble", T("Cas détectés = infections × part détectée"), `<div class="method-box">
        <p>${T("Les deux courbes mesurent la même transmission avec des données différentes. Quand elles concordent, la tendance est solide. Quand elles divergent, l’écart renseigne sur la surveillance :")}</p>
        <ul>
          <li><b>${T("Rt des cas < Rt des infections")}</b> : ${T("la part des infections détectées baisse (alertes non testées, décès communautaires non prélevés) ; l’épidémie est probablement sous-estimée.")}</li>
          <li><b>${T("Rt des cas > Rt des infections")}</b> : ${T("la détection s’améliore (plus de tests, recherche active) ; une partie de la hausse des cas vient de la détection, pas de la transmission.")}</li>
          <li><b>${T("Les deux sous 1 avec un IC 95 % sous 1")}</b> : ${T("la transmission diminue réellement.")}</li>
        </ul>
        <p class="muted small">${T("Pour décider, regarder les deux Rt, la part des infections détectées et la part des alertes testées (cartes ci-dessus).")}</p></div>`)}
    </div>
    ${panel("Détection et Rt des infections par province et zone de santé", T("Zones avec au moins 20 cas confirmés sur 28 jours ou 100 cas au total ; tendance : comparaison avec 14 jours plus tôt (probabilité ≥ 80 %) ; ⚠ : moins de la moitié des alertes testées, détection probablement sous-estimée"), table("icl-geo", rows, [
      { k: "nom", t: "Territoire", v: x => `${esc(x.nom)}${low(x) ? ` <span title="${T("moins de la moitié des alertes testées")}">⚠</span>` : ""}` }, { k: "niveau", t: "Niveau", v: x => T(x.niveau) }, { k: "province", t: "Province", v: x => esc(x.province || "") },
      { k: "confirmes_28j", t: "Confirmés 28 j", num: true },
      { k: "rtm", t: "Rt des infections (IC 95 %)", v: x => x.rt ? badge(rtTxt(x.rt), fillR(x)) : `<span class="muted">${T("insuffisant")}</span>`, sortv: x => x.rtm },
      { k: "p1", t: "P(Rt > 1)", num: true, v: x => x.rt ? pc(100 * x.rt.p_sup_1, 0) : "—", sortv: x => x.rt?.p_sup_1 },
      { k: "tr", t: "Tendance Rt", v: x => x.rt?.tendance_14j ? T(TEND[x.rt.tendance_14j]) : "—" },
      { k: "det", t: "Détection (IC 95 %)", v: x => detTxt(x.detection), sortv: x => x.det },
      { k: "trd", t: "Tendance détection", v: x => x.detection?.tendance ? T(TEND[x.detection.tendance]) : "—" },
      { k: "pct_decedees_14j", t: "% alertes décédées 14 j", num: true, d: 0 }, { k: "pct_testees_14j", t: "% testées 14 j", num: true, d: 0 }, { k: "positivite_14j", t: "Positivité 14 j", num: true, d: 0 }],
      { rowClick: true, rowKey: x => x.id, sort: "confirmes_28j", maxh: 520 }), { csv: "icl-geo" })}
    ${map ? panel("Carte de la part des infections détectées", T("Carte de rapport (A4) ; légende et commentaire identiques à ceux du menu « Cartes pour rapport »"), `<img class="map-img" style="width:100%;height:auto;display:block;border:1px solid var(--line);border-radius:6px" src="${base}${encodeURIComponent(map.fichier)}${VQ()}" alt="${esc(map.titre)}" loading="lazy"><p class="map-cap">${capHtml(map.commentaire)}</p>`) : ""}`;
  }
  /* Les deux Rt face à face : Rt des cas (EpiEstim) et Rt des infections (ICL–INRB), même territoire, même échelle */
  function iclFaceToFace(g, r) {
    const z = (RZ().series || {})[g.id], zd = ((RZ().groupes || []).find(x => x.id === g.id) || {}).dernier || {};
    const tau = ["7", "14", "21"].includes(S.iclTau) ? S.iclTau : "14", rc = zd[tau];
    const v = x => x ? `<b>${nf(x.mediane, 2)}</b> <span class="muted">(${T("IC 95 %")} ${nf(x.ic95[0], 2)}–${nf(x.ic95[1], 2)} · P(Rt>1) ${pc(100 * x.p_sup_1, 0)} · ${dshort(x.date)})</span>` : `<span class="muted">${T("données insuffisantes")}</span>`;
    const caseM = `<div class="method-box">
      <h4>${T("Méthode")}</h4><p>${T("Cas confirmés et probables comptés par date de début des symptômes (dates manquantes tirées dans le délai observé), jours récents corrigés du retard de notification. Rt = cas du jour / infectiosité des cas antérieurs (intervalle sériel Ebola), estimation bayésienne EpiEstim (Cori 2013) sur une fenêtre glissante ; IC 95 %. Masqué sous 20 cas confirmés en 28 jours.")}</p>
      <h4>${T("Avantages")}</h4><ul><li>${T("Méthode de référence OMS, simple à expliquer et à reproduire.")}</li><li>${T("Réagit vite (fenêtre de 7 jours) et se calcule pour chaque zone de santé.")}</li><li>${T("Utilise seulement la Linelist des cas : disponible chaque jour.")}</li></ul>
      <h4>${T("Limites")}</h4><ul><li>${T("Suppose que la part des cas détectés reste constante : si la détection baisse, le Rt est sous-estimé.")}</li><li>${T("Les derniers jours restent provisoires.")}</li></ul></div>`;
    const infM = `<div class="method-box">
      <h4>${T("Méthode")}</h4><p>${T("Les alertes validées non testées reçoivent la probabilité d’être positives des alertes testées du même type (vivante ou décédée). Infections = alertes positives attendues / probabilité qu’une infection produise une alerte (vivante, ou décès avec la létalité hors CTE). Rt = infections / infectiosité des infections antérieures, pente de Theil–Sen sur 13 jours ; 20 imputations × 10 bootstraps.")}</p>
      <h4>${T("Avantages")}</h4><ul><li>${T("Corrige les variations de détection (alertes non testées, décès communautaires).")}</li><li>${T("Donne en plus la part des infections détectées, indicateur direct de la surveillance.")}</li><li>${T("Peu sensible aux jours atypiques (Theil–Sen) et à l’incertitude des dates (imputation).")}</li></ul>
      <h4>${T("Limites")}</h4><ul><li>${T("Dépend de la saisie des résultats de toutes les alertes, y compris les non-cas.")}</li><li>${T("Létalité hors CTE supposée fixe (42,8 %).")}</li><li>${T("Plus lissé : réagit plus lentement, IC plus larges dans les petites zones.")}</li></ul></div>`;
    let gap = "";
    if (rc && r) {
      const d = rc.mediane - r.mediane;
      gap = Math.abs(d) < .1 ? T("Les deux Rt concordent (écart < 0,1) : tendance solide.")
        : d < 0 ? T("Le Rt des cas est plus bas que le Rt des infections : la détection baisse probablement, l’épidémie peut être sous-estimée.")
        : T("Le Rt des cas est plus haut que le Rt des infections : la détection s’améliore probablement ; une partie de la hausse des cas vient de la détection.");
    }
    return `
    <div class="flex between" style="margin:4px 0 8px"><h3 class="h-sec">${T("Les deux Rt face à face")}, ${esc(g.nom)}</h3>
      <div class="field"><span>${T("Fenêtre du Rt des cas")}</span><div class="seg" data-seg="iclTau">${["7", "14", "21"].map(t => `<button data-v="${t}" class="${tau === t ? "on" : ""}">${t} ${T("j")}</button>`).join("")}</div></div></div>
    ${gap ? `<div class="notice small"><b>${T("Lecture")} :</b> ${gap}</div>` : ""}
    <div class="grid g2 rt-f2f">
      ${panel(`${T("Rt des cas (EpiEstim)")}, ${esc(g.nom)}`, `${T("Dernière estimation")} : ${v(rc)}`, z ? `<div id="c-icl-rtc"></div>${caseM}` : `<div class="empty">${T("Rt des cas indisponible pour ce territoire.")}</div>${caseM}`, { png: "rt_cas_epiestim" })}
      ${panel(`${T("Rt des infections (ICL–INRB)")}, ${esc(g.nom)}`, `${T("Dernière estimation")} : ${v(r)}`, `<div id="c-icl-rt"></div>${infM}`, { png: "rt_infections_icl" })}
    </div>`;
  }
  function iclCharts() {
    const s = (ICLD().series || {})[S.iclG]; if (!s || !$("#c-icl-rt")) return;
    const rows = Array.from({ length: s.n }, (_, i) => ({ date: addDays(s.debut, i), rt: s.rt.med[i] == null ? null : Math.min(s.rt.med[i], 4), lo: s.rt.lo[i] == null ? null : Math.min(s.rt.lo[i], 4), hi: s.rt.hi[i] == null ? null : Math.min(s.rt.hi[i], 4),
      det: s.detection.med[i] == null ? null : 100 * s.detection.med[i], dlo: s.detection.lo[i] == null ? null : 100 * s.detection.lo[i], dhi: s.detection.hi[i] == null ? null : 100 * s.detection.hi[i] }));
    const out = rows.slice(-150);
    const prov = s.provisoire_des && out.some(x => x.date >= s.provisoire_des) ? { from: s.provisoire_des, label: T("provisoire") } : null;
    const xl = (v, r, tip) => tip ? dfmt(v) : dshort(v);
    // Rt des cas sur la même période et la même échelle que le Rt des infections
    const z = (RZ().series || {})[S.iclG], tau = ["7", "14", "21"].includes(S.iclTau) ? S.iclTau : "14";
    let ymax = Math.max(2, ...out.map(x => x.hi || 0));
    if (z && z.rt && z.rt[tau] && $("#c-icl-rtc")) {
      const zr = z.rt[tau], c = q => q === null || q === undefined ? null : Math.min(q, 4);
      const crow = out.map(x => { const i = days(z.debut, x.date); return { date: x.date, rt: i >= 0 && i < z.n ? c(zr.med[i]) : null, lo: i >= 0 && i < z.n ? c(zr.lo[i]) : null, hi: i >= 0 && i < z.n ? c(zr.hi[i]) : null }; });
      ymax = Math.max(ymax, ...crow.map(x => x.hi || 0)); ymax = Math.min(4, Math.ceil(ymax * 2) / 2);
      const provC = z.provisoire_des && crow.some(x => x.date >= z.provisoire_des) ? { from: z.provisoire_des, label: T("provisoire") } : null;
      Ch.xy($("#c-icl-rtc"), { data: crow, x: "date", height: 260, xLabel: xl, shade: provC, tipSkipNull: true, yMax: ymax, hlines: [{ y: 1, color: "--ink-2", dash: "6 4", label: "R = 1" }],
        bands: [{ lo: "lo", hi: "hi", color: "--s1", label: T("IC 95 %"), opacity: .2 }], series: [{ key: "rt", label: `${T("Rt des cas")} (${tau} ${T("j")})`, color: "--s1", type: "line", width: 2.2 }] });
    } else ymax = Math.min(4, Math.ceil(ymax * 2) / 2);
    Ch.xy($("#c-icl-rt"), { data: out, x: "date", height: 260, xLabel: xl, shade: prov, tipSkipNull: true, yMax: ymax, hlines: [{ y: 1, color: "--ink-2", dash: "6 4", label: "R = 1" }],
      bands: [{ lo: "lo", hi: "hi", color: "--critical", label: T("IC 95 %"), opacity: .2 }], series: [{ key: "rt", label: T("Rt des infections"), color: "--critical", type: "line", width: 2.2 }] });
    Ch.xy($("#c-icl-det"), { data: out, x: "date", height: 260, xLabel: xl, shade: prov, tipSkipNull: true, yFmt: v => nf(v, 0) + " %",
      bands: [{ lo: "dlo", hi: "dhi", color: "--s1", label: T("IC 95 %"), opacity: .2 }], series: [{ key: "det", label: T("Part des infections détectées"), color: "--s1", type: "line", width: 2.2 }] });
  }
  const RZ = () => D.rt_zones || { groupes: [], series: {}, taus: [7, 14, 21] };
  function rtzView() {
    const R = RZ(), gs = R.groupes || [];
    if (!gs.length) return `<div class="empty">${T("Rt par zone indisponible : relancez l’analyse complète.")}</div>`;
    const provs = ["Toutes", ...new Set(gs.filter(g => g.niveau === "Province").map(g => g.nom))];
    if (!provs.includes(S.rtzProv)) S.rtzProv = "Toutes";
    const opts = gs.filter(g => S.rtzProv === "Toutes" ? true : (g.nom === S.rtzProv && g.niveau === "Province") || g.province === S.rtzProv);
    if (!opts.some(g => g.id === S.rtzG)) S.rtzG = S.rtzProv === "Toutes" ? "National" : `P:${S.rtzProv}`;
    const g = gs.find(x => x.id === S.rtzG) || gs[0];
    const d = g.dernier || {};
    const ref = D.meta.cutoff;
    const old = x => x && days(x.date, ref) > 21;
    const sig = x => !x ? "—" : x.ic95[0] > 1 ? badge("Croissance", "b-crit") : x.ic95[1] < 1 ? badge("Contrôle", "b-good") : badge("Incertain", "b-mod");
    const zones = gs.filter(x => x.niveau === "Zone de santé" && (S.rtzProv === "Toutes" || x.province === S.rtzProv));
    const tbl = zones.map(x => ({ id: x.id, nom: x.nom, province: x.province, cas: x.cas, cas_21j: x.cas_21j,
      r7: x.dernier?.["7"], r14: x.dernier?.["14"], r21: x.dernier?.["21"] }));
    const rv = k => ({ k, t: `Rt ${k.slice(1)} j`, num: true, v: x => x[k] ? `${nf(x[k].mediane, 2)}${old(x[k]) ? ` <span class="muted small" title="${T("Dernière estimation ancienne : pas de cas récents")}">(${dshort(x[k].date)})</span>` : ""}` : "—", sortv: x => x[k] ? x[k].mediane : null });
    return `
    <div class="flex" style="margin-bottom:12px">
      <label class="field">${T("Province")}<select data-state="rtzProv">${provs.map(p => `<option value="${esc(p)}" ${S.rtzProv === p ? "selected" : ""}>${esc(T(p))}</option>`).join("")}</select></label>
      <label class="field">${T("Zone de santé")}<select data-state="rtzG">${opts.map(o => `<option value="${esc(o.id)}" ${S.rtzG === o.id ? "selected" : ""}>${o.niveau === "Zone de santé" ? "— " : ""}${esc(o.niveau === "Zone de santé" ? o.nom : (o.niveau === "National" ? T("National") : `${T("Toute la province")} ${o.nom}`))}${o.niveau === "Zone de santé" ? ` (${nf(o.cas)} ${T("cas")})` : ""}</option>`).join("")}</select></label>
      <div class="field"><span>${T("Fenêtre d’estimation")}</span><div class="seg" data-seg="rtzTau">${[["7", "7 j"], ["14", "14 j"], ["21", "21 j"], ["cmp", "Comparer"]].map(([v, t]) => `<button data-v="${v}" class="${S.rtzTau === v ? "on" : ""}">${T(t)}</button>`).join("")}</div></div>
      <div class="field"><span>${T("Affichage")}</span><div class="seg" data-seg="rtzDays">${[["7", "7 j"], ["14", "14 j"], ["21", "21 j"], ["28", "28 j"], ["42", "42 j"], ["60", "60 j"], ["90", "90 j"], ["120", "120 j"], ["0", "Tout"]].map(([v, t]) => `<button data-v="${v}" class="${S.rtzDays === v ? "on" : ""}">${T(t)}</button>`).join("")}</div></div>
    </div>
    <div class="grid g5">${rtRefKpi()}
      ${["7", "14", "21"].map(t => kpi(`Rt, fenêtre de ${t} jours`, d[t] ? nf(d[t].mediane, 2) : "—", d[t] ? `${T("IC 95 %")} ${nf(d[t].ic95[0], 2)}–${nf(d[t].ic95[1], 2)} · P(Rt>1) ${pc(100 * d[t].p_sup_1, 0)} · ${dshort(d[t].date)}${old(d[t]) ? ` · <b>${T("ancienne")}</b>` : ""}` : T("Trop peu de cas"), { color: TAU_COL[t] })).join("")}
      ${kpi("Cas (21 derniers jours)", nf(g.cas_21j), `${nf(g.cas)} ${T("cas au total")} · ${esc(T(g.niveau))}`)}
    </div>
    ${panel(`Rt, ${g.niveau === "National" ? T("National") : esc(g.nom)}`, T("EpiEstim (Cori 2013) sur l’incidence par date de début des symptômes corrigée du retard de notification ; fenêtre glissante de 7, 14 ou 21 jours ; zone grisée : jours non consolidés ; Rt masqué quand le territoire compte moins de 20 cas sur les 28 jours précédents (critère ICL–INRB)."), `<div id="c-rtz"></div><div id="c-rtz-inc"></div>`, { png: "rt_" + g.nom })}
    <div class="notice small"><b>${T("Lecture")} :</b> ${T("la fenêtre de 7 jours réagit vite mais fluctue ; 14 et 21 jours lissent les variations dues aux petits effectifs (zones avec peu de cas). Une zone est en croissance quand la borne inférieure de l’IC 95 % dépasse 1, en contrôle quand la borne supérieure est sous 1.")}</div>
    ${panel(S.rtzProv === "Toutes" ? "Dernier Rt par zone de santé" : `Dernier Rt par zone de santé, ${esc(S.rtzProv)}`, T("Cliquer une zone pour afficher ses courbes ; entre parenthèses : date de la dernière estimation quand elle date de plus de 21 jours"), table("rtz-geo", tbl, [
      { k: "nom", t: "Zone de santé" }, { k: "province", t: "Province" }, { k: "cas", t: "Cas", num: true }, { k: "cas_21j", t: "Cas 21 j", num: true }, rv("r7"), rv("r14"), rv("r21"),
      { k: "sig", t: "Signal (7 j)", v: x => old(x.r7) ? `<span class="muted">${T("pas de cas récents")}</span>` : sig(x.r7), sortv: x => x.r7 ? x.r7.ic95[0] : null }],
      { rowClick: true, rowKey: x => x.id, sort: "cas_21j", maxh: 460 }), { csv: "rtz-geo" })}`;
  }
  function rtzCharts() {
    const R = RZ(), ser = (R.series || {})[S.rtzG]; if (!ser || !$("#c-rtz")) return;
    const rows = Array.from({ length: ser.n }, (_, i) => ({ date: addDays(ser.debut, i), inc: ser.incidence[i] }));
    ["7", "14", "21"].forEach(t => { const v = ser.rt[t]; if (!v) return; rows.forEach((x, i) => { const c = z => z === null || z === undefined ? null : Math.min(z, 5); x["r" + t] = c(v.med[i]); x["lo" + t] = c(v.lo[i]); x["hi" + t] = c(v.hi[i]); }); });
    const nd = Number(S.rtzDays) || rows.length;
    const out = rows.slice(-Math.max(nd, 2));
    const prov = ser.provisoire_des && out.some(x => x.date >= ser.provisoire_des) ? { from: ser.provisoire_des, label: T("provisoire") } : null;
    const xl = (v, r, tip) => tip ? dfmt(v) : dshort(v);
    const taus = S.rtzTau === "cmp" ? ["7", "14", "21"] : [S.rtzTau];
    Ch.xy($("#c-rtz"), { data: out, x: "date", height: 300, xLabel: xl, xTitle: T("Date"), shade: prov, noClip: true, tipSkipNull: true,
      hlines: [{ y: 1, color: "--ink-2", dash: "6 4", label: "R = 1" }],
      bands: taus.length === 1 ? [{ lo: "lo" + taus[0], hi: "hi" + taus[0], color: TAU_COL[taus[0]], label: T("IC 95 %"), opacity: .2 }] : [],
      series: taus.map(t => ({ key: "r" + t, label: `Rt (${T("fenêtre")} ${t} j)`, color: TAU_COL[t], type: "line", width: 2.2 })) });
    Ch.xy($("#c-rtz-inc"), { data: out, x: "date", height: 150, xLabel: xl, noClip: true, barWidth: .8, series: [{ key: "inc", label: T("Cas par date de début des symptômes"), color: "--seq-2" }] });
  }

  /* ---------------- Opérations par province et zone de santé : décès au CTE / hors CTE, EDS, CTE, swabs, PPL ----------------
     Recalcul dans le navigateur à partir des lignes pseudonymisées (D.operations.lignes) : plage de dates, province, zone, CTE. */
  const opNk = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const OPT = [["deces", "Décès au CTE et hors CTE"], ["eds", "EDS"], ["cte", "CTE (admissions, issues)"], ["swabs", "Swabs"], ["ppl", "PPL"], ["qualite", "Contrôle des données"]];
  const opsRows = () => {
    const G = D.operations?.lignes; if (!G || !G.rows) return null;
    if (G._arr) return G;
    const R = G.rows, n = R.c.length, arr = new Array(n);
    for (let i = 0; i < n; i++) arr[i] = { p: R.p[i], z: R.z[i], c: R.c[i], dn: R.dn[i], dp: R.dp[i], da: R.da[i], ds: R.ds[i], dd: R.dd[i], al: R.al[i], pl: R.pl[i], o: R.o[i], cte: R.cte[i], sw: R.sw[i], pp: R.pp[i], e: R.e[i] };
    G._arr = arr; return G;
  };
  const opOff = s => s ? days(D.operations.lignes.base, s) : null;
  const opIso = o => addDays(D.operations.lignes.base, o);
  function opsFilter(G) {
    const pi = S.opProv === "Toutes" ? -1 : G.provinces.indexOf(S.opProv), zi = S.opZone === "Toutes" ? -1 : G.zones.indexOf(S.opZone), ci = S.opCte === "Tous" ? -1 : G.ctes.indexOf(S.opCte);
    return r => (pi < 0 || r.p === pi) && (zi < 0 || r.z === zi) && (ci < 0 || r.cte === ci);
  }
  function opsDefaults(G) {
    const last = G.sources?.derniere_notification || D.meta.cutoff;
    if (!S.opD2) S.opD2 = last;
    if (!S.opD1) S.opD1 = addDays(S.opD2, -20);
    if (S.province && S.province !== "Toutes" && S.opProv === "Toutes") S.opProv = S.province;
  }
  const inR = (o, a, b) => o !== null && o !== undefined && o >= a && o <= b;
  function opsAgg(G, rows, a, b) {
    const by = new Map(), tot = { n: 0 };
    const key = r => r.z;
    const add = (r, k, v = 1) => { const z = key(r); if (!by.has(z)) by.set(z, { z, p: r.p }); const o = by.get(z); o[k] = (o[k] || 0) + v; tot[k] = (tot[k] || 0) + v; };
    const cls = S.opCls === "cp" ? [1, 2] : [1];
    for (const r of rows) {
      // décès des cas
      if (cls.includes(r.c) && r.pl > 0 && inR(r.dd, a, b)) { add(r, "dec"); add(r, r.pl === 1 ? "dec_cte" : "dec_hors"); if (r.pl === 2) add(r, "dec_comm"); if (r.pl === 3) add(r, "dec_struct"); if (r.pl === 4) add(r, "dec_np"); }
      // alertes décès et EDS
      if ((r.al || r.pl > 0) && inR(r.dd, a, b)) { add(r, "dal"); if (r.e === 1) add(r, "eds_ok"); else if (r.e === 2) add(r, "eds_non"); else add(r, "eds_nd"); if (r.c === 1) add(r, "dal_conf"); }
      // CTE
      if (r.c === 1 && inR(r.da, a, b)) { add(r, "adm"); add(r, { G: "gueri", D: "dcd", E: "evade", T: "transf", A: "aband", C: "encours", S: "sortie_nd" }[r.o] || "issue_nd"); }
      if (r.c === 1 && inR(r.dn, a, b)) { add(r, "conf"); if (r.da === null) add(r, "non_adm"); }
      // prélèvements
      if (inR(r.dp, a, b)) { add(r, "prel"); if (r.sw) { add(r, "sw"); if (r.sw === 2) add(r, "sw_pm"); if (r.c === 1) add(r, "sw_pos"); } }
      // PPL
      if (r.pp && inR(r.dn, a, b)) { add(r, "ppl"); if (r.c === 1) { add(r, "ppl_conf"); if (r.pl > 0) add(r, "ppl_dec"); } }
    }
    const Z = [...by.values()].map(o => ({ ...o, zone_sante: G.zones[o.z] || T("Non précisée"), province: G.provinces[o.p] || "" }));
    return { Z, tot };
  }
  function opsView() {
    const O = D.operations, G = opsRows();
    if (!O || !G) return `<div class="empty">${T("Indicateurs opérationnels indisponibles : relancez l’analyse complète.")}</div>`;
    opsDefaults(G);
    if (!OPT.some(x => x[0] === S.opTab)) S.opTab = "deces";
    const provs = ["Toutes", ...G.provinces];
    if (!provs.includes(S.opProv)) S.opProv = "Toutes";
    const zs = ["Toutes", ...G.zones.filter(z => S.opProv === "Toutes" || G.zone_province[z] === S.opProv)];
    if (!zs.includes(S.opZone)) S.opZone = "Toutes";
    const ctes = ["Tous", ...G.ctes];
    if (!ctes.includes(S.opCte)) S.opCte = "Tous";
    const a = opOff(S.opD1), b = opOff(S.opD2), f = opsFilter(G);
    const rows = G._arr.filter(f);
    const { Z, tot } = opsAgg(G, rows, a, b);
    const quick = [["7", "7 j"], ["14", "14 j"], ["21", "21 j"], ["28", "28 j"], ["90", "90 j"], ["all", "Tout"]];
    const lastN = G.sources?.derniere_notification || D.meta.cutoff;
    const sel = (k, opts, lab) => `<label class="field">${T(lab)}<select data-state="${k}">${opts.map(v => `<option value="${esc(v)}" ${S[k] === v ? "selected" : ""}>${esc(T(v))}</option>`).join("")}</select></label>`;
    const head = `
    <div class="seg big-seg" data-seg="opTab" style="margin-bottom:12px">${OPT.map(([k, t]) => `<button data-v="${k}" class="${S.opTab === k ? "on" : ""}">${T(t)}</button>`).join("")}</div>
    ${S.opTab === "qualite" ? "" : `<div class="panel" style="padding:12px 16px;margin-bottom:14px"><div class="flex" style="align-items:flex-end">
      <label class="field">${T("Du")}<input type="date" data-state="opD1" value="${esc(S.opD1)}" max="${esc(lastN)}"></label>
      <label class="field">${T("au")}<input type="date" data-state="opD2" value="${esc(S.opD2)}" max="${esc(lastN)}"></label>
      <div class="seg" data-opquick>${quick.map(([v, t]) => `<button type="button" data-opq="${v}">${T(t)}</button>`).join("")}</div>
      ${sel("opProv", provs, "Province")}${sel("opZone", zs, "Zone de santé")}${["deces", "cte"].includes(S.opTab) ? sel("opCte", ctes, "CTE") : ""}
      ${S.opTab === "deces" ? `<div class="field"><span>${T("Cas")}</span><div class="seg" data-seg="opCls"><button data-v="c" class="${S.opCls !== "cp" ? "on" : ""}">${T("Confirmés")}</button><button data-v="cp" class="${S.opCls === "cp" ? "on" : ""}">${T("Confirmés + probables")}</button></div></div>` : ""}
    </div><div class="small muted" style="margin-top:6px">${T("Période")} : ${dfmt(S.opD1)} → ${dfmt(S.opD2)} (${nf(days(S.opD1, S.opD2) + 1)} ${T("jours")}) · ${S.opProv === "Toutes" ? T("toutes les provinces") : esc(S.opProv)}${S.opZone !== "Toutes" ? " · " + esc(S.opZone) : ""}${S.opCte !== "Tous" && ["deces", "cte"].includes(S.opTab) ? " · " + esc(S.opCte) : ""}</div></div>`}`;
    const src = G.sources || {};
    const lastOut = src.derniere_sortie_pec || src.derniere_sortie_lln, viaPec = !!src.derniere_sortie_pec;
    const stale = lastOut && S.opD2 > lastOut;
    const staleNote = stale && ["deces", "cte"].includes(S.opTab) ? `<div class="notice warn"><b>${T("Données du CTE incomplètes après le")} ${dfmt(lastOut)}</b> : ${viaPec
      ? `${T("les issues au CTE viennent de la base de prise en charge, dont la dernière sortie saisie date du")} ${dfmt(lastOut)}. ${T("Déposez une base de prise en charge récente dans « Charger les données » ; les décès à l’alerte (hors CTE) sont à jour jusqu’au")} ${dfmt(src.derniere_notification)}.`
      : `${T("les issues au CTE (guérison, décès au CTE) et le lieu du décès viennent de l’export lln, dont la dernière sortie saisie date du")} ${dfmt(lastOut)}. ${T("Déposez la base de prise en charge (ou un export lln récent) dans « Charger les données » pour compléter les décès au CTE ; les décès à l’alerte (hors CTE) sont à jour jusqu’au")} ${dfmt(src.derniere_notification)}.`}</div>` : "";
    const pecNote = viaPec && ["deces", "cte"].includes(S.opTab) && !stale ? `<div class="notice small"><b>${T("Source des issues au CTE")} :</b> ${T("base de prise en charge")} (${esc(G.pec?.fichier || "")}), ${nf(src.pec_apparie)} ${T("alertes appariées à la Linelist")}, ${T("dernière sortie saisie le")} ${dfmt(src.derniere_sortie_pec)}.</div>` : "";
    const col2 = (k, t, o = {}) => ({ k, t, num: true, ...o });
    const zt = (cols, sortK) => table("op-z-" + S.opTab, Z.filter(z => cols.some(c => z[c.k])), [{ k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" }, ...cols], { sort: sortK, maxh: 520 });
    const pcs = (x, y) => pc(y ? 100 * x / y : null, 1);
    let body = "";
    if (S.opTab === "deces") {
      const t = tot, dec = t.dec || 0;
      const cteRows = (() => { const m = new Map(); const cls = S.opCls === "cp" ? [1, 2] : [1]; rows.forEach(r => { if (cls.includes(r.c) && r.pl === 1 && inR(r.dd, a, b)) { const k = r.cte >= 0 ? G.ctes[r.cte] : T("Nom du CTE non saisi"); m.set(k, (m.get(k) || 0) + 1); } }); return [...m].map(([k, v]) => ({ cte: k, n: v })); })();
      const MK = [["dec", "Tous les décès"], ["dec_cte", "Décès au CTE"], ["dec_hors", "Décès hors CTE"], ["pcte", "% des décès survenus au CTE"]];
      if (!MK.some(x => x[0] === S.opMapK)) S.opMapK = "dec";
      body = `
      ${staleNote}${pecNote}
      <div class="grid g4">
        ${kpi("Décès (cas " + (S.opCls === "cp" ? "confirmés + probables" : "confirmés") + ")", nf(dec), `${dfmt(S.opD1)} → ${dfmt(S.opD2)}`, { color: "--ink-2" })}
        ${kpi("Décès au CTE", nf(t.dec_cte || 0), `${pcs(t.dec_cte || 0, dec)} ${T("des décès")}`, { color: "--s1" })}
        ${kpi("Décès hors CTE", nf(t.dec_hors || 0), `${pcs(t.dec_hors || 0, dec)} ${T("des décès")} · ${nf(t.dec_comm || 0)} ${T("dans la communauté")}`, { color: "--critical" })}
        ${kpi("Hors CTE : autre structure / lieu non précisé", `${nf(t.dec_struct || 0)} / ${nf(t.dec_np || 0)}`, T("décès en structure de santé hors CTE / lieu non saisi"), { color: "--warn" })}
      </div>
      <div class="notice small"><b>${T("Définitions")} :</b> ${esc(T(G.definitions.deces_cte))} ${esc(T(G.definitions.deces_hors_cte))}</div>
      ${panel("Décès au CTE et hors CTE par jour", T("Date du décès ; barres empilées"), `<div id="c-op-dec"></div>`, { png: "deces_cte_hors_cte" })}
      ${panel(`${T("Carte")} : ${T((MK.find(x => x[0] === S.opMapK) || MK[0])[1])}, ${dfmt(S.opD1)} → ${dfmt(S.opD2)}`, T("Zone de notification ; période, province, CTE et classification choisis ci-dessus ; cliquer une zone pour la sélectionner"),
        `<div class="seg" data-seg="opMapK" style="margin-bottom:10px">${MK.map(([k, t]) => `<button data-v="${k}" class="${S.opMapK === k ? "on" : ""}">${T(t)}</button>`).join("")}</div><div id="c-op-map"></div>`, { png: "carte_deces_" + S.opMapK })}
      <div class="grid g21">
        ${panel("Par zone de santé", T("Zone de notification ; tri par colonne ; export CSV"), zt([col2("dec", "Décès"), col2("dec_cte", "Au CTE"), col2("dec_hors", "Hors CTE"), col2("dec_comm", "dont communauté"), col2("dec_struct", "dont autre structure"), col2("dec_np", "dont lieu non précisé"), { k: "pcte", t: "% au CTE", v: x => pcs(x.dec_cte || 0, x.dec || 0), sortv: x => x.dec ? (x.dec_cte || 0) / x.dec : null }], "dec"), { csv: "op-z-deces" })}
        ${panel("Décès au CTE par CTE", T("Nom du CTE normalisé (fautes de frappe corrigées)"), table("op-cte-dec", cteRows, [{ k: "cte", t: "CTE" }, { k: "n", t: "Décès", num: true }], { search: false, sort: "n" }), { csv: "op-cte-dec" })}
      </div>
      ${opsSitrepPanel(G)}`;
    } else if (S.opTab === "eds") {
      const t = tot, doc = (t.eds_ok || 0) + (t.eds_non || 0);
      body = `
      <div class="grid g4">
        ${kpi("Alertes décès", nf(t.dal || 0), `${nf(t.dal_conf || 0)} ${T("cas confirmés")}`, { color: "--ink-2" })}
        ${kpi("EDS réalisés", nf(t.eds_ok || 0), T("funérailles par l’équipe d’enterrement"), { color: "--good" })}
        ${kpi("EDS non réalisés", nf(t.eds_non || 0), `${pcs(t.eds_non || 0, doc)} ${T("des funérailles documentées")}`, { color: "--critical" })}
        ${kpi("Funérailles non documentées", nf(t.eds_nd || 0), `${pcs(t.eds_nd || 0, t.dal || 0)} ${T("des décès : à compléter dans le lln")}`, { color: "--warn" })}
      </div>
      <div class="notice small"><b>${T("Définition")} :</b> ${esc(T(O.definitions.eds))}</div>
      ${opsVizPanels("eds", Z)}
      ${panel("Par zone de santé", T("Date du décès ; zone de notification"), zt([col2("dal", "Alertes décès"), col2("dal_conf", "Décès confirmés"), col2("eds_ok", "EDS réalisés"), col2("eds_non", "EDS non réalisés"), col2("eds_nd", "Non documentés"), { k: "pnr", t: "% non réalisés", v: x => pcs(x.eds_non || 0, (x.eds_ok || 0) + (x.eds_non || 0)), sortv: x => (x.eds_ok || 0) + (x.eds_non || 0) ? (x.eds_non || 0) / ((x.eds_ok || 0) + (x.eds_non || 0)) : null }], "dal"), { csv: "op-z-eds" })}
      ${opsEdsSitrep(O)}`;
    } else if (S.opTab === "cte") {
      const t = tot;
      const cteRows = (() => { const m = new Map(); rows.forEach(r => { if (r.c === 1 && inR(r.da, a, b)) { const k = r.cte >= 0 ? G.ctes[r.cte] : T("Nom du CTE non saisi"); const o = m.get(k) || { cte: k, adm: 0, gueri: 0, dcd: 0, evade: 0, encours: 0 }; o.adm++; if (r.o === "G") o.gueri++; if (r.o === "D") o.dcd++; if (r.o === "E") o.evade++; if (r.o === "C") o.encours++; m.set(k, o); } }); return [...m.values()]; })();
      body = `
      ${staleNote}
      <div class="grid g4">
        ${kpi("Confirmés admis en CTE", nf(t.adm || 0), `${T("date d’admission dans la période")}`, { color: "--s1" })}
        ${kpi("Issues : guéris / décédés", `${nf(t.gueri || 0)} / ${nf(t.dcd || 0)}`, `${T("létalité au CTE")} ${pcs(t.dcd || 0, (t.gueri || 0) + (t.dcd || 0))} · ${nf(t.evade || 0)} ${T("évadés")}`, { color: "--good" })}
        ${kpi("Encore hospitalisés", nf(t.encours || 0), `${nf((t.sortie_nd || 0) + (t.issue_nd || 0))} ${T("sorties sans issue saisie")}`, { color: "--s3" })}
        ${kpi("Confirmés sans admission", nf(t.non_adm || 0), `${pcs(t.non_adm || 0, t.conf || 0)} ${T("des confirmés notifiés dans la période")}`, { color: "--warn" })}
      </div>
      <div class="notice small"><b>${T("Définition")} :</b> ${esc(T(O.definitions.cte))} ${esc(T(G.definitions.cte))}</div>
      ${opsVizPanels("cte", Z, cteRows)}
      <div class="grid g21">
        ${panel("Par zone de santé", T("Zone de notification ; admissions dans la période"), zt([col2("conf", "Confirmés notifiés"), col2("adm", "Admis au CTE"), col2("gueri", "Guéris"), col2("dcd", "Décédés"), col2("evade", "Évadés"), col2("encours", "En cours"), col2("non_adm", "Sans admission")], "adm"), { csv: "op-z-cte" })}
        ${panel("Par CTE", T("Nom du CTE normalisé ; « Nom du CTE non saisi » : admission sans nom de CTE dans la Linelist ni le lln ; « CTE (lieu non précisé) » : saisi « CTE » sans lieu"), table("op-cte", cteRows, [{ k: "cte", t: "CTE" }, { k: "adm", t: "Admis", num: true }, { k: "gueri", t: "Guéris", num: true }, { k: "dcd", t: "Décédés", num: true }, { k: "evade", t: "Évadés", num: true }, { k: "encours", t: "En cours", num: true }], { search: false, sort: "adm" }), { csv: "op-cte" })}
      </div>`;
    } else if (S.opTab === "swabs") {
      const t = tot;
      body = `
      <div class="grid g4">
        ${kpi("Prélèvements", nf(t.prel || 0), T("date du prélèvement dans la période"), { color: "--ink-2" })}
        ${kpi("Swabs (écouvillons)", nf(t.sw || 0), `${pcs(t.sw || 0, t.prel || 0)} ${T("des prélèvements")}`, { color: "--s7" })}
        ${kpi("Swabs post-mortem", nf(t.sw_pm || 0), `${pcs(t.sw_pm || 0, t.sw || 0)} ${T("des swabs")}`, { color: "--ink-2" })}
        ${kpi("Swabs positifs", nf(t.sw_pos || 0), `${T("positivité")} ${pcs(t.sw_pos || 0, t.sw || 0)}`, { color: "--critical" })}
      </div>
      <div class="notice small"><b>${T("Définition")} :</b> ${esc(T(O.definitions.swabs))}</div>
      ${opsVizPanels("swabs", Z)}
      ${panel("Par zone de santé", T("Date du prélèvement ; zone de notification"), zt([col2("prel", "Prélèvements"), col2("sw", "Swabs"), col2("sw_pm", "Post-mortem"), col2("sw_pos", "Positifs"), { k: "psw", t: "Positivité", v: x => pcs(x.sw_pos || 0, x.sw || 0), sortv: x => x.sw ? (x.sw_pos || 0) / x.sw : null }], "sw"), { csv: "op-z-swabs" })}`;
    } else if (S.opTab === "ppl") {
      const t = tot;
      body = `
      <div class="grid g4">
        ${kpi("Alertes parmi le personnel", nf(t.ppl || 0), T("date de notification dans la période"), { color: "--ink-2" })}
        ${kpi("PPL confirmés", nf(t.ppl_conf || 0), `${pcs(t.ppl_conf || 0, t.conf || 0)} ${T("des confirmés")}`, { color: "--critical" })}
        ${kpi("PPL décédés", nf(t.ppl_dec || 0), `${T("létalité")} ${pcs(t.ppl_dec || 0, t.ppl_conf || 0)}`, { color: "--ink-2" })}
        ${kpi("Positivité parmi le personnel", pcs(t.ppl_conf || 0, t.ppl || 0), T("confirmés / alertes"), { color: "--s1" })}
      </div>
      <div class="notice small"><b>${T("Définition")} :</b> ${esc(T(O.definitions.ppl))}</div>
      ${opsVizPanels("ppl", Z)}
      ${panel("Par zone de santé", T("Date de notification ; zone de notification"), zt([col2("ppl", "Alertes PPL"), col2("ppl_conf", "PPL confirmés"), col2("ppl_dec", "PPL décédés")], "ppl_conf"), { csv: "op-z-ppl" })}`;
    } else {
      body = opsQualite(O, G);
    }
    return head + body;
  }
  function opsSitrepPanel(G) {
    const sr = D.operations?.sitrep_zones; if (!sr || !sr.zones?.length) return "";
    const cls = S.opCls === "cp" ? [1, 2] : [1];
    const cum = new Map(); G._arr.forEach(r => { if (cls.includes(r.c) && r.pl > 0) { const z = G.zones[r.z]; cum.set(opNk(z), (cum.get(opNk(z)) || 0) + 1); } });
    const rows = sr.zones.filter(z => !z.a_ventiler && (S.opProv === "Toutes" || opNk(z.province) === opNk(S.opProv))).map(z => ({ zone_sante: z.zone_sante, province: z.province, sitrep: z.deces, outil: cum.get(opNk(z.zone_sante)) || 0, comm24: z.deces_communautaires_24h, cte24: z.deces_cte_24h }));
    rows.forEach(r => { r.ecart = r.outil - (r.sitrep || 0); });
    const pr = (sr.provinces || []).filter(p => S.opProv === "Toutes" || opNk(p.province) === opNk(S.opProv));
    return `<div class="grid g12">
      ${panel(`SitRep ${esc(String(sr.numero || ""))} : ${T("décès des dernières 24 h")}`, `${T("Officiel, rapport du")} ${dfmt(sr.date)} ${T("(décès communautaires = swabs positifs ; intra-CTE = confirmés décédés au CTE)")}`, table("op-sr-dec", pr, [{ k: "province", t: "Province" }, { k: "deces_communautaires_24h", t: "Communautaires", num: true }, { k: "deces_cte_24h", t: "Intra-CTE", num: true }, { k: "deces_24h", t: "Total 24 h", num: true }, { k: "deces", t: "Cumul décès", num: true }], { search: false, sort: null }))}
      ${panel("Contrôle : décès cumulés par zone, SitRep et outil", T("Tous les décès depuis le début (sans filtre de dates) ; un écart signale une saisie manquante ou en retard dans la Linelist ou le lln"), table("op-sr-z", rows, [{ k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" }, { k: "sitrep", t: "SitRep", num: true }, { k: "outil", t: "Outil", num: true }, { k: "ecart", t: "Écart", num: true, v: x => `<b style="color:${col(Math.abs(x.ecart) > Math.max(5, .1 * (x.sitrep || 0)) ? "--critical" : "--muted")}">${x.ecart > 0 ? "+" : ""}${nf(x.ecart)}</b>`, sortv: x => Math.abs(x.ecart) }, { k: "cte24", t: "Intra-CTE 24 h", num: true }], { sort: "sitrep", maxh: 420 }), { csv: "op-sr-z" })}
    </div>`;
  }
  function opsEdsSitrep(O) {
    const sr = O.sitrep_24h; if (!sr) return "";
    const rows = (sr.provinces || []).filter(x => x.eds_attendus_24h !== undefined);
    if (!rows.length) return "";
    return panel(`SitRep N° ${esc(String(sr.numero || ""))} : EDS des dernières 24 h`, `${T("Lu dans le pilier PCI/EDS du SitRep du")} ${dfmt(sr.date)}`, table("op-sr", rows, [
      { k: "province", t: "Province" }, { k: "eds_attendus_24h", t: "EDS attendus", num: true }, { k: "eds_realises_24h", t: "EDS réalisés", num: true }, { k: "eds_non_realises_24h", t: "EDS non réalisés", num: true },
      { k: "pct", t: "% réalisés", v: x => pc(x.eds_attendus_24h ? 100 * x.eds_realises_24h / x.eds_attendus_24h : null, 1) }, { k: "corps_swabes_24h", t: "Corps swabés", num: true }, { k: "eds_echecs_24h", t: "Échecs", num: true }], { search: false, sort: null }));
  }
  function opsQualite(O, G) {
    const C = O.controle_excel || [], Q = G.incoherences || [], K = G.corrections || [], s = G.sources || {};
    const champs = ["Tous", ...new Set(K.map(x => x.champ))];
    if (!champs.includes(S.opChamp)) S.opChamp = "Tous";
    return `
    <div class="notice"><b>${T("Fraîcheur des données")} :</b> ${T("dernière notification")} ${dfmt(s.derniere_notification)} ; ${T("dernière admission saisie dans la Linelist")} ${dfmt(s.derniere_admission_linelist)} ; ${s.derniere_sortie_pec ? `${T("base de prise en charge : dernière admission")} ${dfmt(s.derniere_admission_pec)}, ${T("dernière sortie")} ${dfmt(s.derniere_sortie_pec)} ; ` : ""}${T("export lln : dernière admission")} ${dfmt(s.derniere_admission_lln)}, ${T("dernière sortie")} ${dfmt(s.derniere_sortie_lln)}.</div>
    ${panel("Contrôle avec les fichiers de base", T("Recompte direct dans les fichiers Excel / CSV déposés, sans traitement de l’outil ; chaque écart est expliqué"), table("op-ctl", C, [{ k: "indicateur", t: "Indicateur", wrap: true }, { k: "fichier", t: "Fichier" }, { k: "excel", t: "Fichier de base", num: true }, { k: "outil", t: "Outil", num: true },
      { k: "ecart", t: "Écart", num: true, v: x => x.ecart === null || x.ecart === undefined ? "—" : `<b style="color:${col(x.ecart === 0 ? "--good" : Math.abs(x.ecart) <= Math.max(20, .01 * (x.excel || 0)) ? "--warn" : "--critical")}">${x.ecart > 0 ? "+" : ""}${nf(x.ecart)}</b>` }, { k: "explication", t: "Explication", wrap: true }], { search: false, sort: null }), { csv: "op-ctl" })}
    ${panel("Incohérences de saisie à corriger", T("Nombre de lignes concernées et exemples d’identifiants (pseudonymisés) ; à transmettre aux équipes de saisie"), table("op-inc", Q, [{ k: "controle", t: "Contrôle", wrap: true }, { k: "lignes", t: "Lignes", num: true }, { k: "confirmes", t: "Dont confirmés", num: true }, { k: "exemples", t: "Exemples", wrap: true, v: x => `<span class="small">${esc((x.exemples || []).join(", "))}</span>`, csv: x => (x.exemples || []).join(" ") }], { search: false, sort: "lignes" }), { csv: "op-inc" })}
    ${panel("Valeurs corrigées automatiquement", T("Fautes de frappe et variantes d’écriture : valeur saisie → valeur retenue par l’outil"), `<div class="flex" style="margin-bottom:8px"><label class="field">${T("Champ")}<select data-state="opChamp">${champs.map(c => `<option value="${esc(c)}" ${S.opChamp === c ? "selected" : ""}>${esc(T(c))}</option>`).join("")}</select></label></div>` +
      table("op-corr", K.filter(x => S.opChamp === "Tous" || x.champ === S.opChamp), [{ k: "champ", t: "Champ" }, { k: "saisi", t: "Valeur saisie" }, { k: "retenu", t: "Valeur retenue" }, { k: "lignes", t: "Lignes", num: true }], { sort: "lignes", maxh: 460 }), { csv: "op-corr" })}`;
  }
  /* graphiques des onglets EDS, CTE, swabs, PPL : évolution dans le temps (barres jointives empilées) et classement des zones */
  const OPV = {
    eds: { t: "Alertes décès et EDS", sub: "Date du décès ; barres empilées : EDS réalisés, non réalisés, funérailles non documentées",
      s: [["eds_ok", "EDS réalisés", "--good"], ["eds_non", "EDS non réalisés", "--critical"], ["eds_nd", "Non documentés", "--muted"]],
      rk: { t: "Part des EDS réalisés par zone de santé", sub: "Funérailles documentées ; zones avec au moins 5 alertes décès", v: z => { const d = (z.eds_ok || 0) + (z.eds_non || 0); return (z.dal || 0) >= 5 && d ? 100 * (z.eds_ok || 0) / d : null; }, pct: true, color: r => r.v >= 80 ? "--good" : r.v >= 50 ? "--warn" : "--critical" } },
    cte: { t: "Admissions au CTE selon l’issue", sub: "Date d’admission ; barres empilées par issue ; ligne noire : décès au CTE",
      s: [["gueri", "Guéris", "--good"], ["dcd", "Décédés", "--critical"], ["encours", "En cours", "--s1"], ["autre", "Évadés, transférés, autres", "--warn"]],
      rk: { t: "Admissions par CTE", sub: "Nom du CTE normalisé ; admissions de la période", cte: true } },
    swabs: { t: "Prélèvements et swabs", sub: "Date du prélèvement ; swabs positifs, swabs négatifs ou en attente, autres prélèvements",
      s: [["sw_pos", "Swabs positifs", "--critical"], ["sw_neg", "Swabs négatifs ou en attente", "--s7"], ["prel_autre", "Autres prélèvements", "--line-2"]],
      rk: { t: "Swabs par zone de santé", sub: "Nombre de swabs de la période (dont post-mortem)", v: z => z.sw || null, color: () => "--s7" } },
    ppl: { t: "Personnel de santé : alertes et cas confirmés", sub: "Date de notification ; barres empilées : confirmés et autres alertes ; ligne noire : PPL décédés",
      s: [["ppl_conf", "PPL confirmés", "--critical"], ["ppl_autre", "Autres alertes PPL", "--s1"]],
      rk: { t: "PPL confirmés par zone de santé", sub: "Zone de notification ; période choisie", v: z => z.ppl_conf || null, color: () => "--critical" } },
  };
  function opsVizPanels(tab, Z, cteRows) {
    const V = OPV[tab]; if (!V) return "";
    const rk = V.rk;
    let rank;
    if (rk.cte) rank = hbars((cteRows || []).map(x => ({ z: x.cte, v: x.adm })), "z", "v", { limit: 14, color: "--s1" });
    else rank = hbars(Z.map(z => ({ z: z.zone_sante, v: rk.v(z) })).filter(r => r.v !== null && r.v !== undefined), "z", "v", { limit: 14, pct: !!rk.pct, d: rk.pct ? 0 : 0, color: rk.color || "--s1" });
    return `<div class="grid g21">
      ${panel(V.t, T(V.sub), `<div id="c-op-ts"></div>`, { png: "operations_" + tab })}
      ${panel(rk.t, T(rk.sub), rank, { png: "operations_" + tab + "_zones" })}
    </div>`;
  }
  function opsVizChart() {
    const V = OPV[S.opTab], box = $("#c-op-ts"); if (!V || !box) return;
    const G = opsRows(); if (!G) return;
    const a = opOff(S.opD1), b = opOff(S.opD2), f = opsFilter(G), n = b - a + 1, weekly = n > 120;
    const keyOf = o => { if (!weekly) return opIso(o); const d = new Date(opIso(o) + "T00:00:00Z"); const wd = (d.getUTCDay() + 6) % 7; return addDays(opIso(o), -wd); };
    const bins = new Map();
    for (let o = a; o <= b; o++) { const k = keyOf(o); if (!bins.has(k)) bins.set(k, { date: k }); }
    const add = (o, k) => { const x = bins.get(keyOf(o)); if (x) x[k] = (x[k] || 0) + 1; };
    G._arr.forEach(r => {
      if (!f(r)) return;
      if (S.opTab === "eds" && (r.al || r.pl > 0) && inR(r.dd, a, b)) add(r.dd, r.e === 1 ? "eds_ok" : r.e === 2 ? "eds_non" : "eds_nd");
      if (S.opTab === "cte" && r.c === 1 && inR(r.da, a, b)) add(r.da, r.o === "G" ? "gueri" : r.o === "D" ? "dcd" : r.o === "C" ? "encours" : "autre");
      if (S.opTab === "swabs" && inR(r.dp, a, b)) add(r.dp, r.sw ? (r.c === 1 ? "sw_pos" : "sw_neg") : "prel_autre");
      if (S.opTab === "ppl" && r.pp && inR(r.dn, a, b)) { add(r.dn, r.c === 1 ? "ppl_conf" : "ppl_autre"); if (r.c === 1 && r.pl > 0) add(r.dn, "ppl_dec"); }
    });
    const data = [...bins.values()];
    data.forEach(x => V.s.forEach(([k]) => { x[k] = x[k] || 0; }));
    if (S.opTab === "cte") data.forEach(x => { x.ligne = x.dcd; });
    if (S.opTab === "ppl") data.forEach(x => { x.ligne = x.ppl_dec || 0; });
    const xl = (v, r, tip) => tip ? (weekly ? T("semaine du") + " " + dfmt(v) : dfmt(v)) : dshort(v);
    const series = V.s.map(([k, l, c]) => ({ key: k, label: T(l), color: c, type: "bar" }));
    if (S.opTab === "cte") series.push({ key: "ligne", label: T("Décès au CTE"), color: "--ink", type: "line" });
    if (S.opTab === "ppl") series.push({ key: "ligne", label: T("PPL décédés"), color: "--ink", type: "line" });
    Ch.xy(box, { data, x: "date", height: 270, xLabel: xl, noClip: true, stacked: true, series });
  }
  function opsCharts() {
    opsVizChart();
    if (S.opTab !== "deces" || !$("#c-op-dec")) return;
    const G = opsRows(); if (!G) return;
    const a = opOff(S.opD1), b = opOff(S.opD2), f = opsFilter(G), cls = S.opCls === "cp" ? [1, 2] : [1];
    const n = b - a + 1, weekly = n > 120;
    const bins = new Map();
    const keyOf = o => { if (!weekly) return opIso(o); const d = new Date(opIso(o) + "T00:00:00Z"); const wd = (d.getUTCDay() + 6) % 7; return addDays(opIso(o), -wd); };
    for (let o = a; o <= b; o++) { const k = keyOf(o); if (!bins.has(k)) bins.set(k, { date: k, cte: 0, hors: 0 }); }
    G._arr.forEach(r => { if (f(r) && cls.includes(r.c) && r.pl > 0 && inR(r.dd, a, b)) { const x = bins.get(keyOf(r.dd)); if (x) { if (r.pl === 1) x.cte++; else x.hors++; } } });
    const data = [...bins.values()];
    const xl = (v, r, tip) => tip ? (weekly ? T("semaine du") + " " + dfmt(v) : dfmt(v)) : dshort(v);
    Ch.xy($("#c-op-dec"), { data, x: "date", height: 260, xLabel: xl, noClip: true, stacked: true, barWidth: .85,
      series: [{ key: "cte", label: T("Décès au CTE"), color: "--s1", type: "bar" }, { key: "hors", label: T("Décès hors CTE"), color: "--critical", type: "bar" }] });
    // carte des décès par zone de santé (même modèle que les autres cartes : encart RDC, légende, zoom)
    if ($("#c-op-map")) {
      const { Z } = opsAgg(G, G._arr.filter(f), a, b);
      const byZ = new Map(Z.map(z => [opNk(z.zone_sante), z]));
      const k = S.opMapK || "dec", pct = k === "pcte";
      const val = fz => { const z = byZ.get(opNk(fz.data_zone)); if (!z) return pct ? null : 0; return pct ? (z.dec ? 100 * (z.dec_cte || 0) / z.dec : null) : (z[k] || 0); };
      const feats = (D.map_zones || []).filter(fz => S.opProv === "Toutes" || opNk(fz.province) === opNk(S.opProv));
      const m = pct ? { k: "v", t: "% au CTE", type: "down", br: [10, 25, 50, 75], unit: "%", d: 0 } : { k: "v", t: "Décès", type: "count" };
      const vrows = feats.map(fz => ({ v: val(fz) })).filter(r => r.v !== null);
      const cls = classesFor(m, vrows);
      const touched = fz => { const z = byZ.get(opNk(fz.data_zone)); return !!z && (z.dec || z.dal || z.conf); };
      const legend = [...cls.map(c => ({ color: c.color, label: c.label, count: feats.filter(fz => classOf(cls, m, val(fz)) === c).length })), { color: col(TL_NA), label: T(pct ? "aucun décès" : "aucune donnée"), count: feats.filter(fz => !classOf(cls, m, val(fz))).length }];
      const title = T((([["dec", "Tous les décès"], ["dec_cte", "Décès au CTE"], ["dec_hors", "Décès hors CTE"], ["pcte", "% des décès survenus au CTE"]]).find(x => x[0] === k) || [0, ""])[1]);
      Ch.choropleth($("#c-op-map"), { features: feats, allFeatures: D.map_zones || feats, focus: true, focusIf: touched, value: val, selected: S.opZone !== "Toutes" ? (feats.find(fz => opNk(fz.data_zone) === opNk(S.opZone)) || {}).data_zone || null : null, digits: 0,
        colorFn: v => { const c = classOf(cls, m, v); return c ? c.color : col(TL_NA); }, legend, legendTitle: title, countLabel: T("zones"), inset: true,
        insetProvinces: S.opProv !== "Toutes" ? [...new Set(feats.map(fz => fz.province))] : [...new Set(feats.filter(touched).map(fz => fz.province))],
        insetLabel: S.opProv !== "Toutes" ? `${T("Province sélectionnée")} : ${S.opProv}` : T("Province(s) concernée(s)"),
        labelIf: fz => { const v = val(fz); return v !== null && (pct || v > 0); }, labelRank: fz => (byZ.get(opNk(fz.data_zone)) || {}).dec || 0,
        labelText: (fz, v) => `${fz.data_zone} · ${pct ? nf(v, 0) + " %" : nf(v)}`, unit: pct ? "%" : T("décès"),
        tip: fz => { const z = byZ.get(opNk(fz.data_zone)) || {}; return `<b>${esc(fz.data_zone)}</b><div class="row"><span>${T("Décès")}</span><b>${nf(z.dec || 0)}</b></div><div class="row"><span>${T("Au CTE")}</span><b>${nf(z.dec_cte || 0)}</b></div><div class="row"><span>${T("Hors CTE")}</span><b>${nf(z.dec_hors || 0)}</b></div><div class="row"><span>${T("dont communauté")}</span><b>${nf(z.dec_comm || 0)}</b></div><div class="row"><span>${T("% au CTE")}</span><b>${z.dec ? pc(100 * (z.dec_cte || 0) / z.dec, 0) : "—"}</b></div>`; },
        onClick: fz => { const z = byZ.get(opNk(fz.data_zone)); if (!z) return; S.opZone = z.zone_sante; if (S.opProv === "Toutes") S.opProv = G.zone_province[z.zone_sante] || "Toutes"; render(); } });
    }
  }

  /* ---------------- Personnel de santé (PPL) ---------------- */
  const SIT_BASE = () => isPublic ? "situation/" : "../reports/situation/";
  const dlBtn = (f, lab, primary) => f ? `<a class="btn ${primary ? "primary" : ""} sm" href="${SIT_BASE()}${encodeURIComponent(f)}${VQ()}" download="${esc(f)}">⤓ ${T(lab)}</a>` : "";
  function pplView() {
    const P = D.ppl; if (!P || !P.totaux) return `<div class="empty">${PER ? T("Disponible pour la situation complète : choisissez « Tout » dans la période d’analyse.") : T("Analyse des PPL indisponible : relancez l’analyse complète.")}</div>`;
    const provs = ["Toutes", ...P.provinces.map(p => p.province)];
    if (!provs.includes(S.pplProv)) S.pplProv = "Toutes";
    const all = S.pplProv === "Toutes", t = all ? P.totaux : P.provinces.find(p => p.province === S.pplProv) || {};
    const zs = P.zones.filter(z => all || z.province === S.pplProv), ar = P.aires.filter(a => all || a.province === S.pplProv);
    const sr = P.sitrep, srN = sr ? (all ? sr.total : Object.entries(sr.provinces || {}).find(([k]) => norm(k) === norm(S.pplProv))?.[1]) : null;
    const ex = all ? P.exposition : Object.values(P.exposition_province.filter(r => r.province === S.pplProv).reduce((o, r) => { o[r.lieu] = { lieu: r.lieu, infectes: r.infectes }; return o; }, {}));
    const fx = all ? P.fonctions : Object.values(P.fonctions_province.filter(r => r.province === S.pplProv).reduce((o, r) => { o[r.fonction] = { categorie: r.fonction, alertes: r.alertes, confirmes: r.confirmes, deces: r.deces }; return o; }, {}));
    const F = D.situation?.fichiers || {}, ctx = P.contexte || {};
    const liste = (P.liste_cas || []).filter(r => all || r.province === S.pplProv);
    const mcols = [{ k: "alertes", t: "Alertes PPL", num: true }, { k: "preleves", t: "Prélevés", num: true }, { k: "swabs", t: "Swabs", num: true },
      { k: "confirmes", t: "Confirmés", num: true }, { k: "probables", t: "Probables", num: true }, { k: "non_cas", t: "Non-cas", num: true }, { k: "en_attente", t: "En attente", num: true },
      { k: "deces", t: "Décès", num: true }, { k: "deces_confirmes", t: "Décès confirmés", num: true }, { k: "confirmes_21j", t: "Confirmés 21 j", num: true },
      { k: "positivite_pct", t: "Positivité", v: x => pc(x.positivite_pct), sortv: x => x.positivite_pct }, { k: "letalite_pct", t: "Létalité", v: x => pc(x.letalite_pct), sortv: x => x.letalite_pct },
      { k: "pct_parmi_confirmes", t: "% des confirmés", v: x => pc(x.pct_parmi_confirmes), sortv: x => x.pct_parmi_confirmes }];
    return `
    <div class="flex" style="margin-bottom:12px;flex-wrap:wrap;gap:10px">
      <label class="field">${T("Province")}<select data-state="pplProv">${provs.map(p => `<option value="${esc(p)}" ${S.pplProv === p ? "selected" : ""}>${esc(T(p))}</option>`).join("")}</select></label>
      <div class="flex" style="gap:8px;align-items:flex-end">${dlBtn(F.ppl_docx, "Analyse détaillée des PPL (Word)", true)}${dlBtn(F.ppl_xlsx, "Tableaux et liste (Excel)")}</div>
    </div>
    <div class="grid g4">
      ${kpi("PPL infectés", nf(t.infectes), `${nf(t.confirmes)} ${T("confirmés")} · ${nf(t.probables)} ${T("probables")} · ${pc(t.pct_parmi_confirmes)} ${T("des confirmés")}${srN !== undefined && srN !== null ? ` · SitRep : ${nf(srN)}` : ""}`, { color: "--critical" })}
      ${kpi("PPL décédés", nf(t.deces), `${nf(t.deces_confirmes)} ${T("confirmés")} · ${T("létalité")} ${pc(t.letalite_pct)}`, { color: "--ink-2" })}
      ${kpi("Prélevés / swabés", `${nf(t.preleves)} / ${nf(t.swabs)}`, `${T("positivité")} ${pc(t.positivite_pct)} · ${nf(t.swabs_post_mortem)} ${T("swabs post-mortem")}`, { color: "--s7" })}
      ${kpi("Infections récentes", `${nf(t.confirmes_7j)} / ${nf(t.confirmes_21j)}`, T("PPL confirmés 7 j / 21 j"), { color: "--s4" })}
    </div>
    <div class="notice small"><b>${T("Définition")} :</b> ${esc(T(P.definition))} ${nf(t.alertes)} ${T("lignes « personnel de santé »")} (${nf(P.positions_distinctes)} ${T("valeurs différentes saisies")} ; ${nf(t.doublons)} ${T("doublons probables")}).${sr ? ` ${T("Le SitRep")} n° ${esc(String(sr.numero))} ${T("rapporte")} ${nf(sr.total)} ${T("PPL touchés : l’écart vient des PPL non encore saisis ou non identifiés dans la Linelist.")}` : ""}</div>
    <div class="grid g21">
      ${panel("PPL infectés par semaine", T("Confirmés et probables, semaine de début des signes (sinon de notification), par province"), `<div id="c-ppl-wk"></div>`, { png: "ppl_hebdo" })}
      ${panel("Zones de santé ayant le plus de PPL infectés", all ? T("Toutes les provinces") : esc(S.pplProv), hbars(zs.map(z => ({ ...z, lab: `${z.zone_sante}${all ? " (" + z.province + ")" : ""}` })), "lab", "infectes", { limit: 12, color: "--critical" }))}
    </div>
    ${panel(all ? "Par province" : `Zones de santé, ${esc(S.pplProv)}`, T("Alertes, prélèvements, classification, décès ; tri par colonne"),
      table("ppl-niv", all ? P.provinces : zs, [all ? { k: "province", t: "Province" } : { k: "zone_sante", t: "Zone de santé" }, ...mcols], { sort: "confirmes", search: !all, maxh: 460 }), { csv: "ppl-niv" })}
    ${all ? panel("Par zone de santé", T("Toutes les zones ayant au moins une alerte chez un PPL"), table("ppl-zs", zs, [{ k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" }, ...mcols], { sort: "confirmes", maxh: 460 }), { csv: "ppl-zs" }) : ""}
    <div class="grid g2">
      ${panel("Fonctions des PPL", T("Valeur saisie dans « S1 - Personnel santé - position », regroupée par fonction"), hbars(fx, "categorie", "confirmes", { limit: 14, color: "--s4" }) + table("ppl-fx", fx, [{ k: "categorie", t: "Fonction" }, { k: "alertes", t: "Alertes", num: true }, { k: "confirmes", t: "Confirmés", num: true }, { k: "deces", t: "Décès", num: true }, ...(all ? [{ k: "positivite_pct", t: "Positivité", v: x => pc(x.positivite_pct), sortv: x => x.positivite_pct }] : [])], { sort: "confirmes", search: false, maxh: 300 }), { csv: "ppl-fx" })}
      ${panel("Lieux d'exposition des PPL infectés", T("Fiche de contact (lieu déclaré), funérailles, ou contact avec un cas connu"), hbars(ex, "lieu", "infectes", { limit: 8, color: "--s1" }) + `<div class="notice small">${all ? `${T("Exposition documentée pour")} ${nf(ctx.exposition_documentee)} ${T("PPL infectés sur")} ${nf(ctx.infectes)} (${pc(ctx.pct_exposition_documentee)}) ; ${nf(ctx.connus_comme_contacts)} ${T("étaient suivis comme contacts avant leur notification.")} ` : ""}${T("Un PPL sans exposition communautaire documentée doit faire l’objet d’une investigation d’infection nosocomiale (structure, service, port des EPI, triage).")}</div>`
        + (all ? `<h3 style="margin:14px 0 6px;font-size:13px">${T("Lieu de détection (source de l’alerte)")}</h3>` + hbars(P.detection, "source", "infectes", { limit: 8, color: "--s3" }) : ""))}
    </div>
    ${panel("Aires de santé les plus touchées", T("PPL infectés (confirmés + probables)"), table("ppl-as", ar, [{ k: "aire_sante", t: "Aire de santé" }, { k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" }, { k: "infectes", t: "PPL infectés", num: true }, { k: "confirmes", t: "Confirmés", num: true }, { k: "deces", t: "Décès", num: true }], { sort: "infectes", maxh: 360 }), { csv: "ppl-as" })}
    ${liste.length ? panel("PPL infectés (liste pseudonymisée)", T("Identifiant et initiales uniquement"), table("ppl-list", liste, [{ k: "id", t: "Identifiant" }, { k: "ini", t: "Initiales" }, { k: "province", t: "Province" }, { k: "zone", t: "Zone" }, { k: "aire", t: "Aire" },
      { k: "fonction", t: "Fonction" }, { k: "structure", t: "Structure mentionnée" }, { k: "cls", t: "Classification" }, { k: "date", t: "Notification", v: x => dfmt(x.date), sortv: x => x.date }, { k: "dds", t: "Début des signes", v: x => dfmt(x.dds), sortv: x => x.dds },
      { k: "dc", t: "Décédé", v: x => x.dc ? badge("Oui", "b-crit") : "", sortv: x => x.dc ? 1 : 0 }, { k: "expo", t: "Lieu d’exposition", wrap: true }, { k: "src", t: "Source de l’alerte" }], { sort: "date", maxh: 480 }), { csv: "ppl-list" }) : ""}
    <details class="panel" style="padding:14px 18px"><summary><b>${T("Valeurs saisies dans la colonne et fonction retenue")}</b> (${nf(P.positions_distinctes)})</summary>
      ${table("ppl-pos", P.positions_saisies, [{ k: "position", t: "Valeur saisie" }, { k: "lignes", t: "Lignes", num: true }, { k: "fonction", t: "Fonction retenue" }], { sort: "lignes", maxh: 380 })}</details>`;
  }
  function pplCharts() {
    const P = D.ppl, el = $("#c-ppl-wk"); if (!P || !el) return;
    const H = P.hebdo || { provinces: [], rows: [] }, all = S.pplProv === "Toutes";
    const provs = all ? H.provinces : H.provinces.filter(p => p === S.pplProv);
    const pal = ["--s1", "--critical", "--s4", "--s3", "--s5", "--s7", "--s2", "--s6"];
    const data = H.rows.map(r => { const o = { week: r[0] }; H.provinces.forEach((p, i) => o[p] = r[1 + i]); return o; });
    Ch.xy(el, { data, x: "week", stacked: true, height: 260, xLabel: wkLab, xTitle: T("Semaine"), series: provs.map((p, i) => ({ key: p, label: p, color: pal[i % pal.length] })) });
  }

  /* ---------------- Situation épidémiologique par province ---------------- */
  function sitTexte(nom, N, Sx) {
    const a = N.alertes, c = N.contacts, p = N.ppl, hr = N.haut_risque || [];
    const l = [`Situation épidémiologique, ${nom}, au ${dfmt(Sx.date)}`,
      `• Alertes : ${nf(a.jour.recues)} reçues le ${dfmt(Sx.jour || Sx.date)}, ${nf(a.sept_jours.recues)} sur 7 jours (${nf(a.cumul.recues)} au total) ; ${pc(a.sept_jours.pct_investiguees)} investiguées sur 7 jours (${pc(a.sept_jours.pct_investiguees_24h)} dans les 24 h) ; ${nf(a.sept_jours.validees)} validées (${pc(a.sept_jours.pct_validees)}).`,
      `• Suivi des contacts : ${nf(c.actifs)} contacts en cours de suivi ; taux de suivi ${pc(c.pct_vus_24h)} (vus ≤ 24 h, Linelist)${c.sitrep_pct_suivi !== null && c.sitrep_pct_suivi !== undefined ? `, ${pc(c.sitrep_pct_suivi)} selon le SitRep` : ""}.`,
      `• Contacts devenus suspects : ${nf(c.devenus_suspects)} (${pc(c.pct_devenus_suspects)} des contacts listés) ; ${nf(c.devenus_suspects_21j)} ces 21 derniers jours (${pc(c.pct_devenus_suspects_21j)}) ; ${nf(c.devenus_cas)} contacts devenus cas confirmés.`,
      `• PPL infectés : ${nf(p.infectes)} (${nf(p.confirmes)} confirmés, ${nf(p.probables)} probables)${N.ppl_sitrep !== null && N.ppl_sitrep !== undefined ? ` : SitRep : ${nf(N.ppl_sitrep)}` : ""} ; ${nf(p.confirmes_21j)} ces 21 derniers jours ; ${nf(p.deces)} décès.`,
      `• Zones de santé avec le plus de PPL infectés : ${(N.zones_ppl || []).slice(0, 5).map(z => `${z.zone_sante} (${z.infectes})`).join(", ") || "aucune"}.`,
      `• Lieux d’exposition des PPL infectés : ${(N.exposition_ppl || []).map(r => `${r.lieu} (${r.infectes})`).join(", ") || "—"}.`,
      `• Lieux d’exposition de plus haut risque : ${hr.map(r => `${r.categorie} (${pc(r.taux_cas_pct)} des contacts devenus cas, ${nf(r.devenus_cas)}/${nf(r.contacts)})`).join(" ; ") || "—"}.`];
    if (N.pci?.actions) l.push(`• Actions PCI (SitRep n° ${Sx.sitrep?.numero} du ${dfmt(Sx.sitrep?.date)}) : ${N.pci.actions}`);
    return l.join("\n");
  }
  function sitView() {
    const Sx = D.situation; if (!Sx || !Sx.national) return `<div class="empty">${PER ? T("Disponible pour la situation complète : choisissez « Tout » dans la période d’analyse.") : T("Situation par province indisponible : relancez l’analyse complète.")}</div>`;
    const opts = [["national", "National (RDC)"], ...Sx.provinces.map(p => [p.code, p.province])];
    if (!opts.some(o => o[0] === S.sitNiv)) S.sitNiv = "national";
    const nat = S.sitNiv === "national", N = nat ? Sx.national : Sx.provinces.find(p => p.code === S.sitNiv), nom = nat ? "National (RDC)" : `Province : ${N.province}`;
    const a = N.alertes, c = N.contacts, p = N.ppl, F = Sx.fichiers || {}, sr = Sx.sitrep || {};
    const exL = (N.exposition_contacts || []).filter(r => r.dimension === "Lieu d'exposition"), exT = (N.exposition_contacts || []).filter(r => r.dimension !== "Lieu d'exposition");
    const hr0 = (N.haut_risque || [])[0];
    const exCols = [{ k: "categorie", t: "Catégorie" }, { k: "contacts", t: "Contacts", num: true }, { k: "devenus_suspects", t: "Devenus suspects", num: true }, { k: "devenus_cas", t: "Devenus cas", num: true },
      { k: "taux_suspects_pct", t: "% suspects", v: x => pc(x.taux_suspects_pct), sortv: x => x.taux_suspects_pct },
      { k: "taux_cas_pct", t: "% devenus cas (IC 95 %)", v: x => `<b>${pc(x.taux_cas_pct)}</b> <span class="muted">${x.ic95 && x.ic95[0] !== null ? `(${nf(x.ic95[0], 1)}–${nf(x.ic95[1], 1)})` : ""}</span>`, sortv: x => x.taux_cas_pct, csv: x => x.taux_cas_pct }];
    const comp = nat ? panel("Comparaison des provinces", T("Indicateurs clés de la fiche, une ligne par province"), table("sit-comp", Sx.provinces.map(x => ({ province: x.province, code: x.code,
      al7: x.alertes.sept_jours.recues, inv: x.alertes.sept_jours.pct_investiguees_24h, val: x.alertes.sept_jours.validees, act: x.contacts.actifs, suiv: x.contacts.pct_vus_24h, srs: x.contacts.sitrep_pct_suivi,
      dsus: x.contacts.devenus_suspects, pdsus: x.contacts.pct_devenus_suspects, ppl: x.ppl.infectes, ppl21: x.ppl.confirmes_21j, hr: (x.haut_risque || [])[0]?.categorie })),
      [{ k: "province", t: "Province", v: x => `<a href="#" data-sitniv="${esc(x.code)}">${esc(x.province)}</a>`, sortv: x => x.province, csv: x => x.province }, { k: "al7", t: "Alertes 7 j", num: true }, { k: "inv", t: "Investiguées ≤ 24 h", v: x => pc(x.inv), sortv: x => x.inv },
        { k: "val", t: "Validées 7 j", num: true }, { k: "act", t: "Contacts suivis", num: true }, { k: "suiv", t: "Suivi ≤ 24 h", v: x => pc(x.suiv), sortv: x => x.suiv }, { k: "srs", t: "Suivi (SitRep)", v: x => pc(x.srs), sortv: x => x.srs },
        { k: "dsus", t: "Devenus suspects", num: true }, { k: "pdsus", t: "% devenus suspects", v: x => pc(x.pdsus), sortv: x => x.pdsus }, { k: "ppl", t: "PPL infectés", num: true }, { k: "ppl21", t: "PPL conf. 21 j", num: true }, { k: "hr", t: "Lieu le plus à risque" }],
      { sort: "al7", search: false }), { csv: "sit-comp" }) : "";
    const pci = nat ? Sx.provinces.filter(x => x.pci?.actions).map(x => `<p><b>${esc(x.province)} :</b> ${esc(x.pci.actions)}</p>`).join("") + (sr.pci_defis ? `<p><b>${T("Défis")} :</b> ${esc(sr.pci_defis)}</p>` : "")
      : N.pci?.actions ? `<p>${esc(N.pci.actions)}</p>` : `<div class="empty">${T("Aucune action PCI mentionnée pour cette province dans le dernier SitRep déposé.")}</div>`;
    const eds = N.pci || {};
    return `
    <div class="flex" style="margin-bottom:12px;flex-wrap:wrap;gap:10px">
      <label class="field">${T("Niveau")}<select data-state="sitNiv">${opts.map(([k, l]) => `<option value="${esc(k)}" ${S.sitNiv === k ? "selected" : ""}>${esc(T(l))}</option>`).join("")}</select></label>
      <div class="flex" style="gap:8px;align-items:flex-end">${dlBtn(nat ? F.situation_docx : N.fichier, nat ? "Fiches national + provinces (Word)" : "Fiche de la province (Word)", true)}${dlBtn(F.situation_xlsx, "Tableaux (Excel)")}${nat ? "" : dlBtn(F.situation_docx, "Toutes les fiches (Word)")}</div>
    </div>
    <div class="notice small">${T("Situation au")} <b>${dfmt(Sx.date)}</b> : Linelist et suivi des contacts${sr.numero ? ` ; actions PCI et taux de suivi officiels : SitRep n° ${esc(String(sr.numero))} du ${dfmt(sr.date)}` : ""}. ${T("Mise à jour automatique à chaque analyse.")}</div>
    <h3 style="margin:18px 0 8px;font-size:14px;color:var(--ink-2)">${T("Alertes")}</h3>
    <div class="grid g4">
      ${kpi("Alertes reçues", nf(a.jour.recues), `${T("le")} ${dfmt(Sx.jour || Sx.date)} · ${nf(a.sept_jours.recues)} ${T("sur 7 j")} · ${nf(a.cumul.recues)} ${T("au total")}`, { color: "--s1" })}
      ${kpi("Alertes investiguées (7 j)", nf(a.sept_jours.investiguees), `${pc(a.sept_jours.pct_investiguees)} · ${T("≤ 24 h")} : ${pc(a.sept_jours.pct_investiguees_24h)}`, { color: "--s3", meter: a.sept_jours.pct_investiguees_24h, meterColor: (a.sept_jours.pct_investiguees_24h ?? 0) >= 95 ? "--good" : "--warn" })}
      ${kpi("Alertes validées (7 j)", nf(a.sept_jours.validees), `${pc(a.sept_jours.pct_validees)} ${T("des alertes")} · ${T("cumul")} ${nf(a.cumul.validees)}`, { color: "--s4" })}
      ${kpi("Alertes de décès (7 j)", nf(a.sept_jours.deces), `${nf(a.sept_jours.confirmees)} ${T("alertes confirmées sur 7 j")}`, { color: "--ink-2" })}
    </div>
    <h3 style="margin:18px 0 8px;font-size:14px;color:var(--ink-2)">${T("Suivi des contacts")}</h3>
    <div class="grid g4">
      ${kpi("Contacts en cours de suivi", nf(c.actifs), `${nf(c.non_vus_3j)} ${T("non vus depuis plus de 3 j")}`, { color: "--s1" })}
      ${kpi("Taux de suivi des contacts", pc(c.pct_vus_24h), `${T("vus ≤ 24 h (Linelist)")} · ≤ 72 h : ${pc(c.pct_vus_72h)}${c.sitrep_pct_suivi !== null && c.sitrep_pct_suivi !== undefined ? ` · SitRep : <b>${pc(c.sitrep_pct_suivi)}</b>` : ""}`, { color: "--good", meter: c.sitrep_pct_suivi ?? c.pct_vus_24h, meterColor: (c.sitrep_pct_suivi ?? c.pct_vus_24h ?? 0) >= 95 ? "--good" : "--warn" })}
      ${kpi("Contacts devenus suspects", nf(c.devenus_suspects), `${pc(c.pct_devenus_suspects)} ${T("des contacts listés")} · 21 j : ${nf(c.devenus_suspects_21j)} (${pc(c.pct_devenus_suspects_21j)})`, { color: "--warn" })}
      ${kpi("Contacts devenus cas", nf(c.devenus_cas), `${pc(c.pct_devenus_cas)} ${T("des")} ${nf(c.listes)} ${T("contacts listés")} · 21 j : ${nf(c.devenus_cas_21j)}`, { color: "--critical" })}
    </div>
    <h3 style="margin:18px 0 8px;font-size:14px;color:var(--ink-2)">${T("Personnel de santé (PPL)")}</h3>
    <div class="grid g4">
      ${kpi("PPL infectés", nf(p.infectes), `${nf(p.confirmes)} ${T("confirmés")} · ${nf(p.probables)} ${T("probables")}${N.ppl_sitrep !== null && N.ppl_sitrep !== undefined ? ` · SitRep : ${nf(N.ppl_sitrep)}` : ""}`, { color: "--critical", go: "ppl" })}
      ${kpi("PPL confirmés récents", `${nf(p.confirmes_7j)} / ${nf(p.confirmes_21j)}`, T("7 j / 21 j"), { color: "--s4" })}
      ${kpi("PPL décédés", nf(p.deces), `${nf(p.deces_confirmes)} ${T("confirmés")} · ${T("létalité")} ${pc(p.letalite_pct)}`, { color: "--ink-2" })}
      ${kpi("Alertes chez des PPL", nf(p.alertes), `${nf(p.preleves)} ${T("prélevés")} · ${nf(p.swabs)} ${T("swabs")} · ${pc(p.pct_parmi_confirmes)} ${T("des confirmés")}`, { color: "--s1" })}
    </div>
    ${comp}
    <div class="grid g2">
      ${panel("Zones de santé ayant le plus de PPL infectés", esc(nom), N.zones_ppl.length ? table("sit-zs", N.zones_ppl, [{ k: "zone_sante", t: "Zone de santé" }, ...(nat ? [{ k: "province", t: "Province" }] : []), { k: "infectes", t: "PPL infectés", num: true }, { k: "confirmes", t: "Confirmés", num: true }, { k: "deces", t: "Décès", num: true }, { k: "confirmes_21j", t: "Confirmés 21 j", num: true }], { sort: "infectes", search: false }) : `<div class="empty">${T("Aucun PPL infecté")}</div>`, { csv: "sit-zs" })}
      ${panel("Lieux d'exposition des PPL infectés", T("Fiche de contact, funérailles ou contact avec un cas connu"), hbars(N.exposition_ppl || [], "lieu", "infectes", { limit: 8, color: "--s1" }))}
    </div>
    ${panel("Lieux d'exposition et risque de devenir cas", T("Contacts listés par lieu d’exposition déclaré : part devenue suspecte ou cas (IC 95 % de Wilson)"),
      (hr0 ? `<div class="notice crit"><b>${T("Lieu de plus haut risque")} : ${esc(T(hr0.categorie))}</b>, ${pc(hr0.taux_cas_pct)} ${T("des contacts qui y ont été exposés sont devenus des cas")} (${nf(hr0.devenus_cas)} / ${nf(hr0.contacts)}). ${T("Renforcer en priorité la PCI et le suivi des contacts autour de ce type d’exposition.")}</div>` : "")
      + `<div class="grid g2">${table("sit-exl", exL, [{ k: "categorie", t: "Lieu d’exposition" }, ...exCols.slice(1)], { sort: "taux_cas_pct", search: false })}${table("sit-ext", exT, [{ k: "categorie", t: "Type de contact" }, ...exCols.slice(1)], { sort: "taux_cas_pct", search: false })}</div>`, { csv: "sit-exl" })}
    `;
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-sit-copy]");
    if (b) { const el = $("#sit-txt"); if (el && navigator.clipboard) navigator.clipboard.writeText(el.innerText).then(() => { b.textContent = "✓ " + T("Copié"); }); return; }
    const a = e.target.closest("[data-sitniv]");
    if (a) { e.preventDefault(); S.sitNiv = a.dataset.sitniv; render(); window.scrollTo(0, 0); }
  });


  /* ================= INCIDENT MANAGER (version locale) ================= */
  const IM_D = (d, n) => addDays(d, n);
  function imAlertDays(ref) {
    const A = D.alertes_jour || { cols: [], rows: [] }, ci = Object.fromEntries((A.cols || []).map((c, i) => [c, i]));
    const days = [IM_D(ref, -2), IM_D(ref, -1), ref], pv = S.province;
    const keys = ["alertes", "deces", "inv", "inv24", "suspects", "prel", "iso", "conf", "src_ess", "src_com", "src_ra", "src_poe", "src_ct", "src_mo", "src_aut"];
    return days.map(d => { const o = { date: d }; keys.forEach(k => o[k] = 0);
      (A.rows || []).forEach(r => { if (r[ci.date] === d && (pv === "Toutes" || norm(r[ci.province]) === norm(pv))) keys.forEach(k => o[k] += Number(r[ci[k]]) || 0); });
      return o; });
  }
  function imComment(P, X, Z) {
    const K = X.kpi, out = [], adv = [];
    const n7 = K.nouveaux_7j.v, p7 = K.nouveaux_7j.prec, dv = p7 ? Math.round(100 * (n7 - p7) / p7) : null;
    out.push(`${T("Sur les 7 derniers jours")}, <b>${nf(n7)}</b> ${T("cas confirmés ont été notifiés")}${p7 !== null && p7 !== undefined ? `, ${T("contre")} ${nf(p7)} ${T("la semaine précédente")} (${dv > 0 ? "+" : ""}${nf(dv)} %)` : ""}. ${dv === null ? "" : dv <= -10 ? T("La notification est en baisse.") : dv >= 10 ? T("La notification est en hausse.") : T("La notification est stable.")}`);
    if (K.rt) out.push(`${T("Le nombre de reproduction est estimé à")} <b>${nf(K.rt.v, 2)}</b> (${T("IC 95 %")} ${nf(K.rt.ic[0], 2)}–${nf(K.rt.ic[1], 2)}) ; ${T("probabilité que l’épidémie croisse")} : ${pc(100 * (K.rt.p_sup_1 || 0), 0)}.`);
    const up = (P.ordre || []).filter(t => t !== "National").map(t => [t, P.territoires[t]?.kpi?.rt]).filter(([, r]) => r && (r.ic[0] > 1 || (r.p_sup_1 || 0) >= .5));
    if (up.length) { out.push(`${T("Transmission probablement en croissance")} : ${up.map(([t, r]) => `<b>${esc(t)}</b> (Rt ${nf(r.v, 2)})`).join(", ")}.`); adv.push(`${T("Renforcer la riposte dans")} ${up.map(([t]) => esc(t)).join(", ")} : ${T("recherche active, listage exhaustif et vaccination en anneau autour de chaque nouveau cas.")}`); }
    out.push(`${T("Létalité cumulée")} : <b>${pc(K.letalite.v, 1)}</b> ; ${nf(K.deces_7j.v)} ${T("décès confirmés en 7 jours, dont")} <b>${nf(K.deces_7j.hors_cte)}</b> ${T("hors CTE")}.`);
    if (K.deces_7j.v && K.deces_7j.hors_cte / K.deces_7j.v > .5) adv.push(T("Plus de la moitié des décès surviennent hors CTE : accélérer la détection et le transfert des cas, EDS et prélèvement de tous les décès communautaires."));
    out.push(`${T("Seuls")} <b>${pc(K.cas_issus_contacts.v, 0)}</b> ${T("des cas des 14 derniers jours étaient des contacts connus")} ; ${pc(K.contacts_vus_24h.v, 0)} ${T("des contacts actifs vus dans les 24 h")} (${T("cible 95 %")}).`);
    if ((K.cas_issus_contacts.v ?? 100) < 50) adv.push(T("La majorité des cas échappe au suivi des contacts : listage exhaustif des contacts dans les 24 h de chaque confirmation, retrouver les contacts perdus de vue."));
    if ((K.contacts_vus_24h.v ?? 100) < 80) adv.push(T("Le suivi quotidien des contacts est insuffisant : renforcer les équipes de suivi dans les zones où le taux est le plus bas."));
    if ((K.delai_isolement.v || 0) > 3) adv.push(`${T("Délai médian symptômes → isolement de")} ${nf(K.delai_isolement.v, 1)} ${T("jours (objectif ≤ 3) : décentraliser l’isolement et accélérer le transfert.")}`);
    const R = (Z.zones || []).filter(z => z.categorie === "Rouge" && (S.province === "Toutes" || norm(z.province) === norm(S.province))).sort((a, b) => (b.score_risque || 0) - (a.score_risque || 0));
    if (R.length) out.push(`<b>${nf(R.length)}</b> ${T("zones de santé en catégorie rouge (hotspots)")}, ${T("les plus prioritaires")} : ${R.slice(0, 5).map(z => `${esc(z.zone_sante)} (${nf(z.score_risque, 0)})`).join(", ")}.`);
    const G = (window.RISQUE_SPATIAL || D.risque_spatial || {}).profils?.[0];
    if (G) { const hu = (G.zones || []).filter(z => z.niveau === "Haute urgence" && (S.province === "Toutes" || norm(z.province) === norm(S.province))).slice(0, 6);
      if (hu.length) { out.push(`${T("Modèle Google AI + INRB (semaine du")} ${dfmt(G.fenetre?.[0])}) : ${T("zones indemnes en haute urgence")} : ${hu.map(z => esc(z.zone)).join(", ")}.`); adv.push(`${T("Préparer les zones indemnes en haute urgence")} (${hu.slice(0, 4).map(z => esc(z.zone)).join(", ")}) : ${T("pré-positionnement, surveillance à base communautaire, formation PCI et capacité d’isolement.")}`); } }
    const PC = (D.prevision_courte || {}).niveaux?.[S.province === "Toutes" ? "National" : S.province];
    if (PC) out.push(`${T("Prévision")} : <b>${nf(PC.j7.med)}</b> ${T("cas confirmés attendus dans les 7 prochains jours")} (${T("IC 90 %")} ${nf(PC.j7.ic90[0])}–${nf(PC.j7.ic90[1])}).`);
    const zoneAdv = R.slice(0, 6).map(z => `<li><b>${esc(z.zone_sante)}</b> <span class="muted">(${esc(z.province)}, ${T("score")} ${nf(z.score_risque, 0)}, ${T("létalité")} ${letTxt(z)})</span> : ${prioHtml(String(z.orientation || "").replace(/^[^:]*:\s*/, ""))}</li>`).join("");
    return { out, adv, zoneAdv };
  }
  function imView() {
    const P = PIL(); if (!P) return `<div class="empty">${T("Synthèse indisponible : relancez l’analyse complète.")}</div>`;
    const key = S.province === "Toutes" ? "National" : (P.territoires[S.province] ? S.province : "National");
    const X = P.territoires[key], K = X.kpi, Z = zrData(), ref = P.jour_24h || P.date;
    const AD = imAlertDays(ref), conf = d => { const r = (D.daily || []).find(x => x.date === d); return r ? r.confirmes : null; };
    const pv = S.province === "Toutes" ? null : S.province;
    const pct = (a, b) => b ? `${nf(a)} <span class="muted">(${nf(100 * a / b, 0)} %)</span>` : nf(a);
    const row = (lab, f, o = {}) => `<tr${o.b ? ' class="im-b"' : ""}><td>${T(lab)}</td>${AD.map((d, i) => `<td class="num">${f(d, i)}</td>`).join("")}<td class="num im-tr">${o.tr ? imTrend(o.tr(AD[2]), o.tr(AD[1])) : ""}</td></tr>`;
    const C = imComment(P, X, Z);
    const provs = [...new Set((Z.zones || []).filter(z => ["Rouge", "Orange"].includes(z.categorie) && (!pv || norm(z.province) === norm(pv))).map(z => z.province))]
      .map(p => ({ p, max: Math.max(...(Z.zones || []).filter(z => z.province === p).map(z => z.score_risque || 0)) })).sort((a, b) => b.max - a.max).slice(0, pv ? 1 : 4).map(x => x.p);
    const rtRows = [["National", P.territoires.National?.kpi?.rt], ...(P.ordre || []).filter(t => t !== "National").map(t => [t, P.territoires[t]?.kpi?.rt])].filter(([, r]) => r);
    const forest = rtRows.map(([t, r]) => { const X0 = v => Math.max(0, Math.min(100, 100 * v / 2)); const c = r.ic[0] > 1 ? "--critical" : r.ic[1] < 1 ? "--good" : "--warn";
      return `<div class="im-fr"><span class="im-fl">${t === "National" ? `<b>${T("National")}</b>` : esc(t)}</span><span class="im-fa"><i class="im-one"></i><i class="im-ci" style="left:${X0(r.ic[0])}%;width:${X0(r.ic[1]) - X0(r.ic[0])}%;background:${col(c)}"></i><i class="im-pt" style="left:${X0(r.v)}%;background:${col(c)}"></i></span><span class="im-fv"><b style="color:${col(c)}">${nf(r.v, 2)}</b> <span class="muted">(${nf(r.ic[0], 2)}–${nf(r.ic[1], 2)}) · P(R>1) ${pc(100 * (r.p_sup_1 || 0), 0)}</span></span></div>`; }).join("");
    return `
    <div class="im-head">
      <div><div class="im-kicker">${T("Synthèse pour l’Incident Manager")}</div><h2>${pv ? esc(pv) : T("Riposte nationale")} · ${T("situation au")} ${dfmt(P.date)}</h2>
        <p class="im-lead">${C.out[0]}</p></div>
      <div class="im-actions"><button class="btn" type="button" data-im-print>⎙ ${T("Imprimer / PDF")}</button></div>
    </div>
    <div class="grid g6 im-kpis">
      ${kpi2("Confirmés (7 j)", nf(K.nouveaux_7j.v), { delta: { v: K.nouveaux_7j.v, p: K.nouveaux_7j.prec, better: "down" }, spark: (X.tendance?.v || []).slice(-9, -1), status: K.nouveaux_7j.var_pct === null || K.nouveaux_7j.var_pct === undefined ? "" : K.nouveaux_7j.var_pct >= 10 ? "crit" : K.nouveaux_7j.var_pct <= -10 ? "good" : "warn", note: T("8 dernières semaines") })}
      ${kpi2("Décès confirmés (7 j)", nf(K.deces_7j.v), { delta: { v: K.deces_7j.v, p: K.deces_7j.prec, better: "down" }, note: `${nf(K.deces_7j.hors_cte)} ${T("hors CTE")}`, status: K.deces_7j.prec ? (K.deces_7j.v > K.deces_7j.prec * 1.1 ? "crit" : K.deces_7j.v < K.deces_7j.prec * 0.9 ? "good" : "warn") : "" })}
      ${rtRefKpi("rtm")}
      ${kpi2("Létalité cumulée", pc(K.letalite.v, 1), { note: `${nf(K.letalite.num)} / ${nf(K.letalite.den)}` })}
      ${kpi2("Cas issus des contacts", pc(K.cas_issus_contacts.v, 0), { note: T("14 derniers jours"), target: { txt: "≥ 80 %", pct: K.cas_issus_contacts.v }, status: (K.cas_issus_contacts.v ?? 100) < 50 ? "crit" : (K.cas_issus_contacts.v ?? 100) < 80 ? "warn" : "good" })}
      ${kpi2("Contacts vus ≤ 24 h", pc(K.contacts_vus_24h.v, 0), { target: { txt: "≥ 95 %", pct: K.contacts_vus_24h.v }, status: (K.contacts_vus_24h.v ?? 100) < 80 ? "crit" : (K.contacts_vus_24h.v ?? 100) < 95 ? "warn" : "good" })}
    </div>
    <h2 class="pil-q">1. ${T("Courbe épidémique hebdomadaire")}</h2>
    ${panel("Cas confirmés et décès par semaine de notification", T("Semaine en cours incomplète (grisée) ; national ou province choisie en haut de page"), `<div id="c-im-epi"></div>`, { png: "im_courbe_hebdo" })}
    <h2 class="pil-q">2. ${T("Indicateurs des 3 derniers jours")}</h2>
    ${panel("Alertes, investigation et confirmation", `${T("Jours de notification")} ; ${T("dernier jour complet")} : ${dfmt(ref)}`, `<div class="table-wrap"><table class="im-3j"><thead><tr><th></th>${AD.map(d => `<th class="num">${dfmt(d.date)}</th>`).join("")}<th class="num">${T("Évolution")}</th></tr></thead><tbody>
      ${row("Alertes reçues", d => nf(d.alertes), { b: 1, tr: d => d.alertes })}
      ${row("dont alertes décès", d => pct(d.deces, d.alertes))}
      ${row("Alertes investiguées", d => pct(d.inv, d.alertes))}
      ${row("investiguées en moins de 24 h", d => pct(d.inv24, d.inv))}
      ${row("Cas suspects (alertes validées)", d => pct(d.suspects, d.alertes), { b: 1, tr: d => d.suspects })}
      ${row("Suspects prélevés", d => pct(d.prel, d.suspects))}
      ${row("Suspects isolés", d => pct(d.iso, d.suspects))}
      ${row("Cas confirmés notifiés", (d) => nf(pv ? d.conf : (conf(d.date) ?? d.conf)), { b: 1, tr: d => pv ? d.conf : (conf(d.date) ?? d.conf) })}
      <tr class="im-sub"><td colspan="5">${T("Sources des alertes")}</td></tr>
      ${Object.entries(D.sources_alertes || {}).map(([k, l]) => row(l, d => nf(d[k]))).join("")}
      </tbody></table></div>`, { csv: null })}
    <h2 class="pil-q">3. ${T("Zones à risque par province et classement")}</h2>
    <div class="grid g2 im-maps">${provs.map((p, i) => {
      const zz = (Z.zones || []).filter(z => z.province === p && z.categorie !== "Non touchée").sort((a, b) => (b.score_risque || 0) - (a.score_risque || 0)).slice(0, 6);
      return panel(`${esc(p)}`, T("Catégorie de chaque zone ; classement par score de risque (0–100)"), `<div id="c-im-map-${i}" class="im-map"></div>
        <table class="rsum im-rank"><thead><tr><th>#</th><th>${T("Zone")}</th><th>${T("Catégorie")}</th><th class="num">${T("Score")}</th><th class="num">${T("Cas 21 j")}</th><th class="num">${T("Létalité")}</th></tr></thead><tbody>
        ${zz.map(z => `<tr><td>${nf(z.rang_province)}</td><td><b>${esc(z.zone_sante)}</b></td><td><span class="badge"><i style="background:${ZCOL[z.categorie]}"></i>${esc(T(z.categorie))}</span></td><td class="num">${nf(z.score_risque, 0)}</td><td class="num">${nf(z.cas_21j)}</td><td class="num">${letTxt(z)}</td></tr>`).join("")}</tbody></table>`, { png: `im_zones_risque_${slugP(p)}` }); }).join("") || `<div class="empty">${T("Aucune zone rouge ou orange.")}</div>`}</div>
    <h2 class="pil-q">4. ${T("Nombre de reproduction (Rt), national et par province")}</h2>
    ${panel("Rt estimé et intervalle de confiance à 95 %", `${T("Ligne verticale : Rt = 1")} ; ${T("rouge : croissance probable ; vert : décroissance probable ; orange : incertain")}`, `<div class="im-forest"><div class="im-fr im-axis"><span class="im-fl"></span><span class="im-fa">${[0, .5, 1, 1.5, 2].map(v => `<em style="left:${50 * v}%">${nf(v, 1)}</em>`).join("")}</span><span class="im-fv"></span></div>${forest}</div>`, { png: "im_rt_provinces" })}
    <h2 class="pil-q">5. ${T("Commentaire et conseils")}</h2>
    <div class="grid g2">
      ${panel("Situation épidémiologique en bref", T("Généré à partir des données de l’outil ; à valider en réunion"), `<div class="im-prose">${C.out.slice(1).map(t => `<p>${t}</p>`).join("")}</div>`)}
      ${panel("Conseils pour la riposte", T("Actions prioritaires déduites des indicateurs et de la grille des zones à risque"), `<div class="im-prose">${C.adv.length ? `<ul>${C.adv.map(a => `<li>${a}</li>`).join("")}</ul>` : `<p class="muted">${T("Aucun signal d’alerte particulier.")}</p>`}
        ${C.zoneAdv ? `<h3>${T("Zones à risque prioritaires")}</h3><ul class="im-zones">${C.zoneAdv}</ul>` : ""}</div>`)}
    </div>`;
  }
  function imTrend(a, b) { if (a === null || a === undefined || b === null || b === undefined || b === 0) return ""; const d = Math.round(100 * (a - b) / b); return `<span style="color:${col(d > 0 ? "--critical" : d < 0 ? "--good" : "--muted")}">${d > 0 ? "▲" : d < 0 ? "▼" : "="} ${d > 0 ? "+" : ""}${d} %</span>`; }
  function imCharts() {
    const P = PIL(), Z = zrData(), pv = S.province === "Toutes" ? null : S.province;
    if ($("#c-im-epi")) {
      let w;
      if (!pv) w = (D.weekly || []).slice(-20).map(r => ({ week: r.week, confirmes: r.confirmes, deces: r.deces }));
      else { const g = {}; (D.zone_daily || []).filter(r => norm(r.province) === norm(pv)).forEach(r => { const wd = (new Date(r.date + "T00:00:00Z").getUTCDay() + 6) % 7, k = addDays(r.date, -wd); g[k] ??= { week: k, confirmes: 0, deces: 0 }; g[k].confirmes += r.confirmes || 0; g[k].deces += r.deces || 0; });
        w = Object.values(g).sort((a, b) => a.week.localeCompare(b.week)).slice(-20); }
      const i0 = w.findIndex(r => addDays(r.week, 6) > D.meta.cutoff);
      Ch.xy($("#c-im-epi"), { data: w, x: "week", height: 300, xLabel: (v, r, tip) => tip ? `${T("semaine du")} ${dfmt(v)}` : dshort(v), shade: i0 >= 0 ? { from: i0, label: T("incomplète") } : null,
        series: [{ key: "confirmes", label: T("Cas confirmés"), color: "--st-conf" }, { key: "deces", label: T("Décès (alertes décès)"), color: "--critical", type: "line", width: 2.2 }] });
    }
    const provs = [...document.querySelectorAll("[id^='c-im-map-']")];
    const list = [...new Set((Z.zones || []).filter(z => ["Rouge", "Orange"].includes(z.categorie) && (!pv || norm(z.province) === norm(pv))).map(z => z.province))]
      .map(p => ({ p, max: Math.max(...(Z.zones || []).filter(z => z.province === p).map(z => z.score_risque || 0)) })).sort((a, b) => b.max - a.max).map(x => x.p);
    provs.forEach((el, i) => { const p = list[i]; if (!p) return; const by = new Map((Z.zones || []).filter(z => z.province === p).map(z => [norm(z.zone_sante), z]));
      const feats = (D.map_zones || []).filter(f => norm(f.province) === norm(p));
      Ch.choropleth(el, { features: feats, allFeatures: feats, focus: false, inset: false, countLabel: T("zones"), value: f => by.get(norm(f.data_zone))?.score_risque ?? null,
        colorFn: (v, f) => ZCOL[by.get(norm(f.data_zone))?.categorie] || "#E9E6DF", legendTitle: T("Catégorie de la zone"),
        legend: ["Rouge", "Orange", "Jaune", "Verte"].map(c => ({ color: ZCOL[c], label: T(c), count: feats.filter(f => by.get(norm(f.data_zone))?.categorie === c).length })),
        labelMode: "all", labelIf: f => { const z = by.get(norm(f.data_zone)); return z && ["Rouge", "Orange"].includes(z.categorie); }, labelRank: f => by.get(norm(f.data_zone))?.score_risque || 0,
        labelText: f => { const z = by.get(norm(f.data_zone)); return `${f.data_zone} · ${nf(z?.rang_province)}`; },
        tip: f => { const z = by.get(norm(f.data_zone)); return `<b>${esc(f.data_zone)}</b>${z ? `<div class="row"><span>${T("Catégorie")}</span><b>${esc(T(z.categorie))}</b></div><div class="row"><span>${T("Rang / score")}</span><b>${nf(z.rang_province)} / ${nf(z.score_risque, 0)}</b></div><div class="row"><span>${T("Létalité")}</span><b>${letTxt(z)}</b></div>` : ""}`; },
        onClick: f => { S.province = p; if (provSel) provSel.value = p; S.zrZone = by.get(norm(f.data_zone))?.zone_sante || ""; go("riskzones"); }, unit: T("score") }); });
  }
  /* ---------------- Zones à risque (grille de la riposte) ---------------- */
  const ZCOL = { "Rouge": "#BD6F68", "Orange": "#EEB98A", "Jaune": "#EBDD92", "Verte": "#A3C98F", "Non touchée": "#D9D6CF" };
  const ZORD = ["Rouge", "Orange", "Jaune", "Verte", "Non touchée"];
  const zrData = () => D.zones_risque || { zones: [], criteres: [], resume: {} };
  /* létalité (décès parmi les confirmés, même définition que le pilotage) : couleurs et texte */
  const LET_BR = [[0, 20, "#f6dcc4"], [20, 40, "#f0b07e"], [40, 60, "#e07a4e"], [60, 80, "#bb4535"], [80, 101, "#7a1f1a"]];
  const LET_COL = p => p === null || p === undefined ? "#E9E6DF" : (LET_BR.find(([a, b]) => p >= a && p < b) || LET_BR[4])[2];
  const letTxt = (x, k = "letalite_pct") => x && x[k] !== null && x[k] !== undefined ? `${nf(x[k], 0)} %` : "—";
  /* contours des aires de santé : un fichier par province (dashboard/aires/), chargé seulement quand une zone est choisie */
  const slugP = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const AIRES_ETAT = {};
  function airesProvince(pv) {
    const H = window.HUB_AIRES || {}, k = Object.keys(H).find(x => slugP(x) === slugP(pv));
    if (k) return H[k];
    if (!AIRES_ETAT[slugP(pv)]) {
      AIRES_ETAT[slugP(pv)] = "chargement";
      const sc = document.createElement("script"); sc.src = `aires/${slugP(pv)}.js`;
      sc.onload = () => { AIRES_ETAT[slugP(pv)] = "ok"; if (S.tab === "riskzones" || S.tab === "incident" || S.tab === "tend-carte") render(); };
      sc.onerror = () => { AIRES_ETAT[slugP(pv)] = "absent"; if (S.tab === "riskzones") render(); };
      document.head.appendChild(sc);
    }
    return null;
  }
  const zrAires = () => ((zrData().aires) || []);
  function zrAireFeats(pv, zone) {
    const F = airesProvince(pv); if (!F) return null;
    return F.filter(f => norm(f.data_zone) === norm(zone)).map(f => ({ ...f, data_zone: f.aire, zone: f.data_zone }));
  }
  function riskZonesView() {
    const Z = zrData(), zs = (Z.zones || []).filter(inProv), sum = Z.resume || {};
    const shown = S.zrCat === "Toutes" ? zs : zs.filter(z => z.categorie === S.zrCat);
    const crit = Z.criteres || [], miss = crit.filter(c => !c.disponible);
    const yes = v => v === true ? `<b style="color:${col("--critical")}">✔</b>` : v === false ? `<span class="muted">—</span>` : `<span class="muted" title="${T("Donnée manquante")}">?</span>`;
    const cnt = c => zs.filter(z => z.categorie === c).length;
    const perNote = PER ? `<div class="notice"><b>${T("Période")} ${dfmt(PER.debut)} → ${dfmt(PER.fin)}</b> : ${T("seuls les cas notifiés pendant la période sont pris en compte ; la catégorie est évaluée à la date de fin.")} ${days(PER.debut, PER.fin) + 1 < 43 ? T("Période de moins de 43 jours : les catégories Jaune (22–42 j sans cas) et Verte (> 42 j) ne peuvent apparaître que si la période est assez longue ; une zone sans cas dans la période est « non touchée » pour cette période.") : ""}</div>` : "";
    const zList = S.province === "Toutes" ? [] : [...new Set(zs.filter(z => z.categorie !== "Non touchée").map(z => z.zone_sante))].sort((a, b) => String(a).localeCompare(String(b)));
    if (S.zrZone && !zList.includes(S.zrZone)) { S.zrZone = ""; S.zrAire = ""; }
    const AZ = S.zrZone ? zrAires().filter(a => norm(a.zone_sante) === norm(S.zrZone)) : [];
    if (S.zrAire && !AZ.some(a => a.aire_sante === S.zrAire)) S.zrAire = "";
    const zoneRow = S.zrZone ? zs.find(z => z.zone_sante === S.zrZone) : null;
    const filt = `<div class="zr-filters">
        <label class="field"><span>${T("Province")}</span><select data-zrprov>${["Toutes", ...(D.provinces || []).map(x => x.province).filter(Boolean)].map(x => `<option value="${esc(x)}" ${x === S.province ? "selected" : ""}>${esc(x === "Toutes" ? T("Toutes les provinces") : x)}</option>`).join("")}</select></label>
        ${S.province === "Toutes" ? `<span class="small muted">${T("Choisissez une province pour afficher ses zones de santé, puis une zone pour ses aires de santé.")}</span>` : `<label class="field"><span>${T("Zone de santé")}</span><select data-state="zrZone"><option value="">${T("Toutes les zones de la province")}</option>${zList.map(z => `<option value="${esc(z)}" ${S.zrZone === z ? "selected" : ""}>${esc(z)}</option>`).join("")}</select></label>`}
        ${S.zrZone ? `<label class="field"><span>${T("Aire de santé")}</span><select data-state="zrAire"><option value="">${T("Toutes les aires de la zone")} (${nf(AZ.length)})</option>${[...AZ].sort((a, b) => String(a.aire_sante).localeCompare(String(b.aire_sante))).map(a => `<option value="${esc(a.aire_sante)}" ${S.zrAire === a.aire_sante ? "selected" : ""}>${esc(a.aire_sante)}</option>`).join("")}</select></label>` : ""}
        ${Z.excel && !isPublic ? `<a class="btn" href="${esc(Z.excel)}${VQ()}" download>⤓ ${T("Zones et aires à risque (Excel)")}</a>` : ""}
      </div>`;
    if (S.zrZone) return perNote + filt + zrZoneView(zoneRow, AZ, Z);
    return `${perNote}${filt}
    <div class="grid g5">${ZORD.map(c => `<div class="kpi clickable" data-zrcat="${c}"><div class="label"><i class="dot" style="background:${ZCOL[c]}"></i>${T(c === "Rouge" ? "Hotspot / Rouge" : c === "Orange" ? "Orange (< 21 j)" : c === "Jaune" ? "Jaune (21–42 j)" : c === "Verte" ? "Verte (> 42 j)" : "Non touchée")}</div><div class="value">${nf(cnt(c))}</div><div class="note">${T("zones de santé")}</div></div>`).join("")}</div>
    ${miss.length ? `<div class="notice"><b>${T("Données manquantes pour ce calibrage")} :</b> ${miss.map(c => esc(T(c.critere))).join(" · ")}. ${T("Ces critères sont affichés « ? » et seront intégrés au prochain calibrage dès que les données seront fournies.")}</div>` : ""}
    <div class="grid g21">
      ${panel(S.zrColor === "score" ? "Carte du score de risque" : "Carte des catégories de zones", `${T("Situation au")} ${dfmt(Z.date)}, ${T("survolez une zone pour le détail, cliquez pour l’analyser ; étiquettes : zone et score de risque (0–100)")}`, `
        <div class="flex" style="margin-bottom:8px"><div class="seg" data-seg="zrColor"><button data-v="categorie" class="${S.zrColor !== "score" ? "on" : ""}">${T("Couleur : catégorie")}</button><button data-v="score" class="${S.zrColor === "score" ? "on" : ""}">${T("Couleur : score")}</button></div>
        <div class="seg" data-seg="zrLab">${[["score", "Étiquettes : score"], ["nom", "Noms seuls"], ["aucune", "Sans étiquette"]].map(([v, t]) => `<button data-v="${v}" class="${S.zrLab === v ? "on" : ""}">${T(t)}</button>`).join("")}</div>${zrLetBtn()}</div>
        <div id="c-zr-map"></div>`, { tools: mapReportBtn(S.zrColor === "score" ? "03b_score_risque.png" : "03_categories_zones_risque.png") })}
      ${zrDetail(zs)}
    </div>
    ${zrProvPanel(zs)}
    <div class="grid g2">
      ${panel("Règles de classement", T("Grille de la riposte ; seuils modifiables dans config/parametres.json"), `<div class="table-wrap"><table><thead><tr><th>${T("Catégorie")}</th><th>${T("Règle appliquée")}</th></tr></thead><tbody>
        <tr><td>${badge("Rouge", "", "--critical")}</td><td class="wrap">${T("Cas notifiés dans les 21 derniers jours ET au moins un critère d’aggravation (hausse > 25 % des confirmés vs semaine précédente, Rt > 1, décès communautaire testé positif, décès groupés) OU au moins deux critères de contexte (zone frontalière, sites miniers, insécurité, camps de déplacés, résistance).")}</td></tr>
        <tr><td>${T("Orange")}</td><td class="wrap">${T("Cas notifiés dans les 21 derniers jours sans critère rouge ; les critères favorables (baisse sur 21 jours, capacité de surveillance) sont indiqués.")}</td></tr>
        <tr><td>${T("Jaune")}</td><td class="wrap">${T("Dernier cas il y a 22 à 42 jours ; contacts encore en file active signalés.")}</td></tr>
        <tr><td>${T("Verte")}</td><td class="wrap">${T("Plus de 42 jours sans cas : zone de résilience.")}</td></tr>
        <tr><td>${T("Non touchée")}</td><td class="wrap">${T("Aucun cas confirmé ou probable ; contexte (frontière, mines, proximité) affiché pour la préparation.")}</td></tr>
        <tr><td><b>${T("Score")}</b></td><td class="wrap">${T("Score de risque 0–100 : cas 21 j (20), tendance (12), P(Rt > 1) (12), décès communautaires (8), décès groupés (5), proximité d’une zone à incidence élevée (10), frontière (5), mines (5), contacts non vus > 3 j (8), résurgence (10), EDS non réalisés (5). Priorité 1 ≥ 70 ; priorité 2 : 50–69 ; priorité 3 : 30–49 ; veille < 30.")}</td></tr></tbody></table></div>
        <p class="small muted">${T("Références")} : ${esc(Z.references?.mines?.fichier || "—")} (${nf(Z.references?.mines?.sites)} ${T("sites")}) · ${esc(Z.references?.frontalieres?.fichier || "—")} (${nf(Z.references?.frontalieres?.zones)} ${T("zones")})</p>`)}
    </div>
    ${panel(`${T("Zones classées")}, ${T(S.zrCat)}`, T("✔ critère rempli ·, non rempli · ? donnée manquante"), table("zr", shown, [
      { k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" },
      { k: "categorie", t: "Catégorie", v: x => `<span class="badge"><i style="background:${ZCOL[x.categorie]}"></i>${esc(T(x.categorie))}</span>`, sortv: x => ZORD.indexOf(x.categorie) },
      { k: "score_risque", t: "Score", num: true, d: 0 }, { k: "rang_province", t: "Rang (province)", num: true },
      { k: "jours_depuis_dernier_cas", t: "Jours depuis le dernier cas", num: true }, { k: "cas_21j", t: "Cas 21 j", num: true }, { k: "cas_21j_prec", t: "21 j précédents", num: true },
      { k: "confirmes_cumul", t: "Confirmés (cumul)", num: true }, { k: "deces_confirmes_cumul", t: "Décès confirmés", num: true },
      { k: "letalite_pct", t: "Létalité", v: x => letTxt(x), sortv: x => x.letalite_pct }, { k: "letalite_21j_pct", t: "Létalité 21 j", v: x => letTxt(x, "letalite_21j_pct"), sortv: x => x.letalite_21j_pct },
      { k: "c_hausse_25", t: "Hausse > 25 %", v: x => yes(x.c_hausse_25) }, { k: "rt", t: "Rt", num: true, d: 2 }, { k: "c_deces_communautaire_pos", t: "Décès comm. +", v: x => yes(x.c_deces_communautaire_pos) },
      { k: "c_deces_groupes", t: "Décès groupés", v: x => yes(x.c_deces_groupes) }, { k: "c_frontaliere", t: "Frontalière", v: x => yes(x.c_frontaliere) }, { k: "c_proximite", t: "Proximité incidence élevée", v: x => yes(x.c_proximite) },
      { k: "sites_miniers", t: "Sites miniers", num: true }, { k: "c_insecurite", t: "Insécurité", v: x => yes(x.c_insecurite) }, { k: "c_deplaces", t: "Déplacés", v: x => yes(x.c_deplaces) },
      { k: "c_resistance", t: "Résistance", v: x => yes(x.c_resistance) }, { k: "eleves_confirmes_21j", t: "Élèves confirmés 21 j", num: true },
      { k: "pct_investiguees_24h", t: "% alertes investiguées ≤ 24 h", v: x => pc(x.pct_investiguees_24h, 0) }, { k: "contacts_actifs", t: "Contacts actifs", num: true },
      { k: "explication", t: "Justification", wrap: true }], { sort: "categorie", dir: 1, limit: 80, rowClick: true, rowKey: x => x.zone_sante }))}
    ${panel("Critères et disponibilité des données", T("Chaque critère de la grille, sa source et son statut"), table("zr-crit", crit, [{ k: "critere", t: "Critère", wrap: true }, { k: "categorie", t: "Catégorie" }, { k: "type", t: "Type" }, { k: "source", t: "Source", wrap: true }, { k: "zones_concernees", t: "Zones concernées", num: true }, { k: "statut", t: "Statut", v: x => x.disponible ? badge(x.statut, "b-good") : badge(x.statut, "b-mod") }], { search: false, sort: null }))}`;
  }

  const SCORE_PARTS = [["s_cas_21j", "Cas 21 j"], ["s_tendance", "Tendance à la hausse"], ["s_rt", "P(Rt > 1)"], ["s_deces_communautaires", "Décès communautaires +"], ["s_deces_groupes", "Décès groupés"],
    ["s_proximite", "Proximité incidence élevée"], ["s_frontiere", "Frontière"], ["s_mines", "Sites miniers"], ["s_suivi_contacts", "Contacts non vus > 3 j"], ["s_resurgence", "Résurgence"], ["s_eds", "EDS non réalisés"]];
  const PRIO_COL = s => s >= 70 ? "#8f2d2a" : s >= 50 ? "#d9673f" : s >= 30 ? "#f0b48a" : "#f3e6d8";
  function mapReportBtn(file) {
    return `<button class="btn sm" type="button" data-zr-report data-png="carte" title="${T("Carte de rapport pour la période et la province affichées : légende des couleurs avec effectifs, scores, nord, source")}">⤓ ${T("Carte (PNG rapport)")}</button>`;
  }
  function zrDetail(zs) {
    if (!zs.length) return panel("Zone sélectionnée", "", `<div class="empty">${T("Aucune zone")}</div>`);
    const z = zs.find(x => x.zone_sante === S.zrSel) || [...zs].sort((a, b) => (b.score_risque || 0) - (a.score_risque || 0))[0];
    const parts = SCORE_PARTS.map(([k, t]) => ({ t, v: z[k] || 0 })).filter(x => x.v > 0);
    return panel(`${esc(z.zone_sante)}, ${T("score")} ${nf(z.score_risque, 0)}/100`, `${esc(T(z.province || ""))} · ${T("rang")} ${nf(z.rang_province)} ${T("dans la province")} · <span class="badge"><i style="background:${ZCOL[z.categorie]}"></i>${esc(T(z.categorie))}</span>`, `
      <div class="prio-chip" style="background:${PRIO_COL(z.score_risque || 0)};color:${(z.score_risque || 0) >= 50 ? "#fff" : "#3a2a20"}">${prioHtml(z.niveau_priorite)}</div>
      <div class="small" style="margin:8px 0"><b>${T("Orientation opérationnelle")} :</b> ${prioHtml(z.orientation)}</div>
      <h3 class="small" style="margin:10px 0 6px">${T("Contribution de chaque facteur au score")}</h3>
      ${parts.length ? hbars(parts, "t", "v", { color: "--critical", d: 1 }) : `<div class="muted small">${T("Aucun facteur de risque")}</div>`}
      <div class="small muted" style="margin-top:8px">${esc(T(z.explication || ""))}${z.zones_voisines_incidence_elevee ? ` · ${T("Zones voisines à incidence élevée")} : ${esc(z.zones_voisines_incidence_elevee)}` : ""}</div>`);
  }
  function zrProvPanel(zs) {
    const pmax = {}; zs.forEach(z => { pmax[z.province] = Math.max(pmax[z.province] || 0, z.score_risque || 0); });
    const rows = zs.filter(z => (z.score_risque || 0) > 0 && z.province).sort((a, b) => (pmax[b.province] - pmax[a.province]) || String(a.province).localeCompare(String(b.province)) || a.rang_province - b.rang_province);
    const byP = {};
    zs.forEach(z => { const p = z.province || "—"; byP[p] = byP[p] || { province: p, p1: 0, p2: 0, p3: 0, veille: 0, max: 0, top: "" }; const o = byP[p], sc = z.score_risque || 0;
      if (sc >= 70) o.p1++; else if (sc >= 50) o.p2++; else if (sc >= 30) o.p3++; else o.veille++; if (sc > o.max) { o.max = sc; o.top = z.zone_sante; } });
    const prov = Object.values(byP).filter(o => o.max > 0 && o.province !== "—").sort((a, b) => b.max - a.max);
    return `<div>
      ${panel("Priorités par province", T("Nombre de zones par niveau de priorité et zone la plus prioritaire"), table("zr-pv", prov, [{ k: "province", t: "Province" }, { k: "p1", t: "Priorité 1", num: true }, { k: "p2", t: "Priorité 2", num: true }, { k: "p3", t: "Priorité 3", num: true }, { k: "veille", t: "Veille", num: true }, { k: "top", t: "Zone la plus prioritaire", v: x => `${esc(x.top)} (${nf(x.max, 0)})` }], { search: false, sort: null }), { csv: "zr-pv" })}
      ${panel("Classement des zones par province (score de risque)", T("Cliquer une zone pour afficher sa décomposition ; l’orientation résume les actions prioritaires"), table("zr-rank", rows, [
        { k: "province", t: "Province" }, { k: "rang_province", t: "Rang", num: true }, { k: "zone_sante", t: "Zone de santé" },
        { k: "score_risque", t: "Score", v: x => `<span class="score-pill" style="background:${PRIO_COL(x.score_risque)};color:${x.score_risque >= 50 ? "#fff" : "#3a2a20"}">${nf(x.score_risque, 0)}</span>`, sortv: x => x.score_risque },
        { k: "categorie", t: "Catégorie", v: x => `<span class="badge"><i style="background:${ZCOL[x.categorie]}"></i>${esc(T(x.categorie))}</span>`, sortv: x => ZORD.indexOf(x.categorie) },
        { k: "letalite_pct", t: "Létalité", v: x => letTxt(x), sortv: x => x.letalite_pct },
        { k: "inc21", t: "Incidence 21 j / 100 000", num: true, v: x => { const i = per100k(x.cas_21j || 0, popByZone().get(norm(x.zone_sante))); return i === null ? "—" : nf(i, 1); }, sortv: x => per100k(x.cas_21j || 0, popByZone().get(norm(x.zone_sante))) || 0 },
        { k: "tr12", t: "Tendance 12 sem.", v: x => trBadge(((tendOf("Zone de santé", x.zone_sante) || {}).consensus || {}).global || "na"), sortv: x => ({ croissance: 3, stable: 2, decroissance: 1 }[((tendOf("Zone de santé", x.zone_sante) || {}).consensus || {}).global] || 0) },
        { k: "facteurs_principaux", t: "Facteurs principaux", wrap: true, v: x => `<span class="small">${esc(x.facteurs_principaux || "")}</span>` }, { k: "orientation", t: "Orientation opérationnelle", wrap: true, v: x => `<span class="small">${prioHtml(x.orientation)}</span>`, csv: x => x.orientation || "" }],
        { rowClick: true, rowKey: x => x.zone_sante, sort: null, maxh: 560, limit: 150 }), { csv: "zr-rank" })}
    </div>`;
  }
  function zrLetBtn() { return `<button type="button" class="btn sm zr-let ${S.zrLet ? "on" : ""}" data-zrlet aria-pressed="${S.zrLet}" title="${T("Colorer la carte selon la létalité (décès parmi les confirmés) et l’afficher dans les étiquettes")}">${S.zrLet ? "✓ " : ""}${T("Létalité sur la carte")}</button>`; }
  const LET_LEG = () => LET_BR.map(([a, b, c]) => ({ color: c, label: b > 100 ? "≥ 80 %" : `${a}–${b} %` }));
  /* vue d'une zone de santé : carte et classement de ses aires de santé */
  function zrZoneView(z, AZ, Z) {
    const pv = S.province, feats = zrAireFeats(pv, S.zrZone), etat = AIRES_ETAT[slugP(pv)];
    const sel = AZ.find(a => a.aire_sante === S.zrAire) || [...AZ].sort((a, b) => (b.score_risque || 0) - (a.score_risque || 0))[0];
    const cnt = c => AZ.filter(a => a.categorie === c).length;
    const shown = S.zrAire ? AZ.filter(a => a.aire_sante === S.zrAire) : AZ;
    const mapBody = feats ? `<div class="flex" style="margin-bottom:8px"><div class="seg" data-seg="zrColor"><button data-v="categorie" class="${S.zrColor !== "score" ? "on" : ""}">${T("Couleur : catégorie")}</button><button data-v="score" class="${S.zrColor === "score" ? "on" : ""}">${T("Couleur : score")}</button></div>
        <div class="seg" data-seg="zrLab">${[["score", "Étiquettes : score"], ["nom", "Noms seuls"], ["aucune", "Sans étiquette"]].map(([v, t]) => `<button data-v="${v}" class="${S.zrLab === v ? "on" : ""}">${T(t)}</button>`).join("")}</div>${zrLetBtn()}</div><div id="c-zr-map"></div>`
      : etat === "absent" ? `<div class="empty">${T("Contours des aires de santé indisponibles pour cette province (dossier dashboard/aires).")}</div>` : `<div class="empty">${T("Chargement des contours des aires de santé…")}</div>`;
    const sp = sel ? `
      <div class="prio-chip" style="background:${PRIO_COL(sel.score_risque || 0)};color:${(sel.score_risque || 0) >= 50 ? "#fff" : "#3a2a20"}">${prioHtml(sel.niveau_priorite)}</div>
      <table class="rsum" style="margin-top:10px"><tbody>
        <tr><td>${T("Catégorie")}</td><td class="num"><span class="badge"><i style="background:${ZCOL[sel.categorie]}"></i>${esc(T(sel.categorie))}</span></td></tr>
        <tr><td>${T("Jours depuis le dernier cas")}</td><td class="num">${nf(sel.jours_depuis_dernier_cas)}</td></tr>
        <tr><td>${T("Cas 21 j / 21 j précédents")}</td><td class="num">${nf(sel.cas_21j)} / ${nf(sel.cas_21j_prec)}</td></tr>
        <tr><td>${T("Confirmés (cumul)")}</td><td class="num">${nf(sel.confirmes_cumul)}</td></tr>
        <tr><td>${T("Décès confirmés (cumul)")}</td><td class="num">${nf(sel.deces_confirmes_cumul)}</td></tr>
        <tr><td>${T("Létalité cumulée / 21 j")}</td><td class="num"><b>${letTxt(sel)}</b> / ${letTxt(sel, "letalite_21j_pct")}</td></tr>
        <tr><td>${T("Contacts actifs")}</td><td class="num">${nf(sel.contacts_actifs)}</td></tr></tbody></table>
      <div class="small muted" style="margin-top:8px">${esc(T(sel.explication || ""))}</div>` : `<div class="empty">${T("Aucune aire de santé avec cas dans cette zone.")}</div>`;
    return `
    <div class="zr-zonehead">
      <div><h2 style="margin:0">${esc(S.zrZone)}</h2><div class="small muted">${esc(pv)}${z ? ` · ${T("zone")} <span class="badge"><i style="background:${ZCOL[z.categorie]}"></i>${esc(T(z.categorie))}</span> · ${T("score")} ${nf(z.score_risque, 0)}/100 · ${T("rang")} ${nf(z.rang_province)} ${T("dans la province")} · ${T("létalité")} ${letTxt(z)}` : ""}</div></div>
      <button class="btn sm" type="button" data-zrback>← ${T("Retour aux zones de la province")}</button>
    </div>
    <div class="grid g5">${["Rouge", "Orange", "Jaune", "Verte"].map(c => `<div class="kpi"><div class="label"><i class="dot" style="background:${ZCOL[c]}"></i>${T(c === "Rouge" ? "Hotspot / Rouge" : c === "Orange" ? "Orange (< 21 j)" : c === "Jaune" ? "Jaune (21–42 j)" : "Verte (> 42 j)")}</div><div class="value">${nf(cnt(c))}</div><div class="note">${T("aires de santé")}</div></div>`).join("")}
      <div class="kpi"><div class="label">${T("Létalité de la zone")}</div><div class="value">${letTxt(z)}</div><div class="note">${z ? `${nf(z.deces_confirmes_cumul)} / ${nf(z.confirmes_cumul)} ${T("confirmés")} · 21 j : ${letTxt(z, "letalite_21j_pct")}` : ""}</div></div></div>
    <div class="grid g21">
      ${panel(`${T("Aires de santé de")} ${esc(S.zrZone)}`, T("Survolez une aire pour le détail, cliquez pour la sélectionner ; aires sans cas en gris clair"), mapBody, { png: `aires_risque_${slugP(S.zrZone)}` })}
      ${panel(sel ? `${esc(sel.aire_sante)}, ${T("score")} ${nf(sel.score_risque, 0)}/100` : T("Aire sélectionnée"), sel ? `${T("rang")} ${nf(sel.rang_zone)} ${T("dans la zone")}` : "", sp)}
    </div>
    ${panel(`${T("Aires de santé classées")}, ${esc(S.zrZone)}`, T("Même grille que les zones ; critères calculables à l’échelle de l’aire : cas 21 j, hausse > 25 %, décès communautaire positif, décès groupés, contacts non vus. Contexte et Rt : à l’échelle de la zone."), table("zr-aires", shown, [
      { k: "rang_zone", t: "Rang", num: true }, { k: "aire_sante", t: "Aire de santé" },
      { k: "categorie", t: "Catégorie", v: x => `<span class="badge"><i style="background:${ZCOL[x.categorie]}"></i>${esc(T(x.categorie))}</span>`, sortv: x => ZORD.indexOf(x.categorie), csv: x => x.categorie },
      { k: "score_risque", t: "Score", v: x => `<span class="score-pill" style="background:${PRIO_COL(x.score_risque)};color:${x.score_risque >= 50 ? "#fff" : "#3a2a20"}">${nf(x.score_risque, 0)}</span>`, sortv: x => x.score_risque, csv: x => x.score_risque },
      { k: "jours_depuis_dernier_cas", t: "Jours depuis le dernier cas", num: true }, { k: "cas_cumul", t: "Cas (cumul)", num: true }, { k: "cas_21j", t: "Cas 21 j", num: true }, { k: "cas_21j_prec", t: "21 j précédents", num: true },
      { k: "confirmes_cumul", t: "Confirmés (cumul)", num: true }, { k: "deces_confirmes_cumul", t: "Décès confirmés", num: true },
      { k: "letalite_pct", t: "Létalité", v: x => letTxt(x), sortv: x => x.letalite_pct, csv: x => x.letalite_pct }, { k: "letalite_21j_pct", t: "Létalité 21 j", v: x => letTxt(x, "letalite_21j_pct"), sortv: x => x.letalite_21j_pct, csv: x => x.letalite_21j_pct },
      { k: "c_hausse_25", t: "Hausse > 25 %", v: x => x.c_hausse_25 ? `<b style="color:${col("--critical")}">✔</b>` : `<span class="muted">—</span>` },
      { k: "deces_communautaires_pos_21j", t: "Décès comm. + 21 j", num: true }, { k: "contacts_actifs", t: "Contacts actifs", num: true }, { k: "explication", t: "Justification", wrap: true }],
      { sort: "rang_zone", dir: 1, limit: 100, rowClick: true, rowKey: x => x.aire_sante, selected: x => x.aire_sante === (sel && sel.aire_sante) }), { csv: "zr-aires" })}`;
  }
  function zrAireMapOpts() {
    const feats = zrAireFeats(S.province, S.zrZone) || [];
    const by = new Map(zrAires().filter(a => norm(a.zone_sante) === norm(S.zrZone)).map(a => [norm(a.aire_sante), a]));
    const A = f => by.get(norm(f.data_zone));
    const LET = S.zrLet, SC = S.zrColor === "score";
    const legend = LET ? LET_LEG().map(x => ({ ...x, count: feats.filter(f => { const a = A(f); return a && a.letalite_pct !== null && a.letalite_pct !== undefined && LET_COL(a.letalite_pct) === x.color; }).length }))
      : SC ? [[70, 101, "Priorité 1 (≥ 70)", 80], [50, 70, "Priorité 2 (50–69)", 60], [30, 50, "Priorité 3 (30–49)", 40], [-1, 30, "Veille (< 30)", 10]].map(([a, b, t, v]) => ({ color: PRIO_COL(v), label: T(t), count: feats.filter(f => { const x = A(f); return x && (x.score_risque || 0) >= a && (x.score_risque || 0) < b; }).length }))
      : ["Rouge", "Orange", "Jaune", "Verte"].map(c => ({ color: ZCOL[c], label: T(c), count: feats.filter(f => A(f)?.categorie === c).length }));
    legend.push({ color: "#EFEDE8", label: T("Aire sans cas"), count: feats.filter(f => !A(f)).length });
    return { features: feats, allFeatures: feats, focus: false, inset: false, countLabel: T("aires"),
      value: f => { const a = A(f); return !a ? null : LET ? a.letalite_pct : SC ? a.score_risque : ({ Rouge: 4, Orange: 3, Jaune: 2, Verte: 1 })[a.categorie]; },
      colorFn: (v, f) => { const a = A(f); return !a ? "#EFEDE8" : LET ? LET_COL(a.letalite_pct) : SC ? PRIO_COL(a.score_risque || 0) : ZCOL[a.categorie]; },
      selected: S.zrAire ? (feats.find(f => norm(f.data_zone) === norm(S.zrAire))?.data_zone || null) : null,
      onClick: f => { const a = A(f); S.zrAire = a ? a.aire_sante : ""; render(); },
      legendTitle: LET ? T("Létalité (décès parmi les confirmés)") : SC ? T("Niveau de priorité (score 0–100)") : T("Catégorie de l’aire de santé"), legend,
      labelMode: S.zrLab === "aucune" ? "none" : "all", labelIf: f => !!A(f), labelRank: f => A(f)?.score_risque || 0,
      labelText: f => { const a = A(f); return LET ? `${f.data_zone} · ${letTxt(a)}` : S.zrLab === "nom" ? f.data_zone : `${f.data_zone} · ${nf(a?.score_risque, 0)}`; },
      tip: f => { const a = A(f); return `<b>${esc(f.data_zone)}</b>${a ? `<div class="row"><span>${T("Catégorie")}</span><b>${esc(T(a.categorie))}</b></div><div class="row"><span>${T("Score de risque")}</span><b>${nf(a.score_risque, 0)} / 100</b></div><div class="row"><span>${T("Cas 21 j")}</span><b>${nf(a.cas_21j)}</b></div><div class="row"><span>${T("Confirmés / décès")}</span><b>${nf(a.confirmes_cumul)} / ${nf(a.deces_confirmes_cumul)}</b></div><div class="row"><span>${T("Létalité")}</span><b>${letTxt(a)}</b></div><div class="row"><span>${T("Jours depuis le dernier cas")}</span><b>${nf(a.jours_depuis_dernier_cas)}</b></div>` : `<div class="row"><span>${T("Statut")}</span><b>${T("Aucun cas notifié")}</b></div>`}`; },
      unit: LET ? T("létalité (%)") : SC ? T("score de risque (0–100)") : T("catégorie") };
  }
  function riskZonesCharts() { const el = $("#c-zr-map"); if (!el) return; Ch.choropleth(el, S.zrZone ? zrAireMapOpts() : zrMapOpts()); }
  function zrMapOpts() {
    const Z = zrData(), by = new Map((Z.zones || []).map(z => [norm(z.zone_sante), z]));
    const code = { "Rouge": 5, "Orange": 4, "Jaune": 3, "Verte": 2, "Non touchée": 1 };
    const feats = (D.map_zones || []).filter(f => S.province === "Toutes" || norm(f.province) === norm(S.province));
    return { features: feats, focus: true, focusIf: f => { const z = by.get(norm(f.data_zone)); return z && z.categorie !== "Non touchée"; },
      value: f => S.zrColor === "score" ? (by.get(norm(f.data_zone))?.score_risque ?? null) : (code[by.get(norm(f.data_zone))?.categorie] || null),
      colorFn: (v, f) => { const z = by.get(norm(f.data_zone)); return S.zrLet ? (z && z.confirmes_cumul ? LET_COL(z.letalite_pct) : "#E9E6DF") : S.zrColor === "score" ? (z ? PRIO_COL(z.score_risque || 0) : "#E9E6DF") : (ZCOL[z?.categorie] || "#E9E6DF"); },
      selected: S.zrSel ? ((D.map_zones || []).find(f => norm(f.data_zone) === norm(S.zrSel))?.data_zone || S.zrSel) : null, onClick: f => { S.zrSel = by.get(norm(f.data_zone))?.zone_sante || f.data_zone; render(); },
      allFeatures: D.map_zones || feats, inset: true, countLabel: T("zones"),
      insetProvinces: S.province !== "Toutes" ? [...new Set(feats.map(f => f.province))] : [...new Set(feats.filter(f => { const z = by.get(norm(f.data_zone)); return z && z.categorie !== "Non touchée"; }).map(f => f.province))],
      insetLabel: S.province !== "Toutes" ? `${T("Province sélectionnée")} : ${S.province}` : T("Province(s) concernée(s)"),
      legendTitle: S.zrLet ? T("Létalité (décès parmi les confirmés)") : S.zrColor === "score" ? T("Niveau de priorité (score 0–100)") : T("Catégorie de la zone"),
      legend: S.zrLet ? LET_LEG().map(x => ({ ...x, count: feats.filter(f => { const z = by.get(norm(f.data_zone)); return z && z.confirmes_cumul && LET_COL(z.letalite_pct) === x.color; }).length }))
        : S.zrColor === "score"
        ? [[70, 101, "Priorité 1 (≥ 70)", 80], [50, 70, "Priorité 2 (50–69)", 60], [30, 50, "Priorité 3 (30–49)", 40], [-1, 30, "Veille (< 30)", 10]].map(([a, b, t, v]) => ({ color: PRIO_COL(v), label: T(t), count: feats.filter(f => { const z = by.get(norm(f.data_zone)); return z && z.categorie !== "Non touchée" && (z.score_risque || 0) >= a && (z.score_risque || 0) < b; }).length }))
        : ZORD.map(c => ({ color: ZCOL[c], label: T(c === "Rouge" ? "Rouge, hotspot" : c === "Orange" ? "Orange, cas < 21 j" : c === "Jaune" ? "Jaune, 22–42 j sans cas" : c === "Verte" ? "Verte, > 42 j sans cas" : "Non touchée"), count: feats.filter(f => (by.get(norm(f.data_zone))?.categorie || "Non touchée") === c).length })),
      labelMode: S.zrLab === "aucune" ? "none" : "all",
      labelIf: f => { const z = by.get(norm(f.data_zone)); return !!z && z.categorie !== "Non touchée" && (S.zrColor !== "score" || (z.score_risque || 0) >= 30); }, labelRank: f => by.get(norm(f.data_zone))?.score_risque || 0,
      labelText: f => { const z = by.get(norm(f.data_zone)); return S.zrLet ? `${f.data_zone} · ${letTxt(z)}` : S.zrLab === "nom" ? f.data_zone : `${f.data_zone} · ${nf(z?.score_risque, 0)}`; },
      tip: f => { const z = by.get(norm(f.data_zone)); return `<b>${esc(f.data_zone)}</b>${z ? `<div class="row"><span>${T("Score de risque")}</span><b>${nf(z.score_risque, 0)} / 100</b></div><div class="row"><span>${T("Létalité")}</span><b>${letTxt(z)}${z.confirmes_cumul ? ` (${nf(z.deces_confirmes_cumul)}/${nf(z.confirmes_cumul)})` : ""}</b></div><div class="row"><span>${T("Rang dans la province")}</span><b>${nf(z.rang_province)}</b></div><div class="row"><span>${T("Priorité")}</span><b>${esc(T(z.niveau_priorite || ""))}</b></div>` : ""}<div class="row"><span>${T("Catégorie")}</span><b>${esc(T(z?.categorie || "—"))}</b></div>${z ? `<div class="row"><span>${T("Cas 21 j")}</span><b>${nf(z.cas_21j)}</b></div><div class="row"><span>${T("Jours sans cas")}</span><b>${nf(z.jours_depuis_dernier_cas)}</b></div><div class="small" style="max-width:280px">${esc(z.explication || "")}</div>` : ""}`; },
      legendHTML: S.zrLet ? LET_LEG().map(x => `<span><i style="background:${x.color};display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px"></i>${x.label}</span>`).join(" ") : S.zrColor === "score" ? [[80, "Priorité 1 (≥ 70)"], [60, "Priorité 2 (50–69)"], [40, "Priorité 3 (30–49)"], [10, "Veille (< 30)"]].map(([v, t]) => `<span><i style="background:${PRIO_COL(v)};display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px"></i>${T(t)}</span>`).join(" ")
        : ZORD.map(c => `<span><i style="background:${ZCOL[c]};display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px"></i>${T(c)}</span>`).join(" "), unit: S.zrColor === "score" ? T("score de risque (0–100)") : T("catégorie (5 = rouge … 1 = non touchée)") };
  }
  /* Carte de rapport des zones à risque, produite dans le navigateur pour la période et la province affichées */
  function zrReportPNG() {
    const Z = zrData(), zs = (Z.zones || []).filter(z => S.province === "Toutes" || norm(z.province) === norm(S.province));
    const score = S.zrColor === "score";
    const PR = [[70, 101, "Priorité 1 (≥ 70)", 80], [50, 70, "Priorité 2 (50–69)", 60], [30, 50, "Priorité 3 (30–49)", 40], [-1, 30, "Veille (< 30)", 10]];
    const legend = score
      ? PR.map(([a, b, t, v]) => ({ color: PRIO_COL(v), label: T(t), count: zs.filter(z => z.categorie !== "Non touchée" && (z.score_risque || 0) >= a && (z.score_risque || 0) < b).length }))
      : ZORD.map(c => ({ color: ZCOL[c], label: T(c === "Rouge" ? "Rouge, hotspot" : c === "Orange" ? "Orange, cas < 21 j" : c === "Jaune" ? "Jaune, 22–42 j sans cas" : c === "Verte" ? "Verte, > 42 j sans cas" : "Non touchée"), count: zs.filter(z => z.categorie === c).length }));
    const top = [...zs].filter(z => z.categorie !== "Non touchée").sort((a, b) => (b.score_risque || 0) - (a.score_risque || 0)).slice(0, 6);
    const per = PER ? `${T("Période du")} ${dfmt(PER.debut)} ${T("au")} ${dfmt(PER.fin)}` : `${T("Situation au")} ${dfmt(Z.date || D.meta.cutoff)}`;
    const prov = S.province === "Toutes" ? T("Toutes provinces") : `${T("Province")} : ${S.province}`;
    const opt = zrMapOpts();
    Ch.reportChoropleth(opt, {
      title: score ? T("Score de risque de résurgence par zone de santé, zones prioritaires (score ≥ 30)") : T("Catégories de risque des zones de santé"),
      subtitle: `${per} · ${prov} · ${score ? T("étiquettes : zones de priorité 1 à 3 (score ≥ 30)") : T("étiquettes : zone · score de risque (0–100)")}`,
      legendTitle: score ? T("Niveau de priorité (score 0–100)") : T("Catégorie de la zone"), legend, countLabel: T("zones"),
      sideNotes: [score ? T("Score = cas 21 j (20) + tendance (12) + P(Rt>1) (12) + décès communautaires (8) + décès groupés (5) + proximité d’une incidence élevée (10) + frontière (5) + mines (5) + contacts non vus > 3 j (8) + résurgence (10) + EDS non réalisés (5).")
        : T("Rouge : cas dans les 21 derniers jours et au moins un critère d’aggravation, ou deux critères de contexte. Orange : cas < 21 j sans critère rouge.")],
      notes: top.length ? [`${T("Zones les plus prioritaires")} : ${top.map(z => `${z.zone_sante} (${nf(z.score_risque, 0)}${z.niveau_priorite ? ", " + T(z.niveau_priorite) : ""})`).join(" ; ")}.`] : [],
      source: `${T("Source")} : Linelist, contact tracing, SitRep · Ebola Outbreak, SGI-TASK FORCE · ${per}`,
      file: `carte_${score ? "score_risque" : "categories_zones"}_${PER ? PER.debut + "_" + PER.fin : (Z.date || D.meta.cutoff)}${S.province === "Toutes" ? "" : "_" + S.province}` });
  }

  /* ---------------- Google Invasion Spatial Risque : profils hebdomadaires Google AI + INRB (contenu des fichiers déposés seulement) ---------------- */
  const GS_ORD = ["Haute urgence", "Veille renforcée", "Routine, signal", "Routine, niveau de base"];
  const GS_TILE = { "Haute urgence": "#bd0026", "Veille renforcée": "#fd8d3c", "Routine, signal": "#fed976", "Routine, niveau de base": "#ffffcc" };
  const YLORRD = ["#ffffcc", "#ffeda0", "#fed976", "#feb24c", "#fd8d3c", "#fc4e2a", "#e31a1c", "#bd0026", "#800026"];
  const ylorrd = v => {   /* couleurs du rapport PDF (matplotlib YlOrRd), risque relatif 0 → 1 */
    v = Math.min(Math.max(Number(v) || 0, 0), 1); const x = v * (YLORRD.length - 1), i = Math.min(Math.floor(x), YLORRD.length - 2), t = x - i;
    const a = YLORRD[i], b = YLORRD[i + 1], c = [1, 3, 5].map(k => Math.round(parseInt(a.slice(k, k + 2), 16) * (1 - t) + parseInt(b.slice(k, k + 2), 16) * t));
    return "#" + c.map(n => n.toString(16).padStart(2, "0")).join("");
  };
  const GS_BR = [0, .2, .4, .6, .8, 1.0001];
  const gsAll = () => { const R = window.RISQUE_SPATIAL || D.risque_spatial; if (!R) return null; return R.profils ? R : { profils: [R], courant: R.coupure }; };
  const gsData = () => { const A = gsAll(); if (!A || !(A.profils || []).length) return null; return A.profils.find(p => p.coupure === S.gsDate) || A.profils[0]; };
  const gsVal = z => S.gsProv === "Toutes" ? z.score : (z.score_prov ?? z.score);
  const gsNum = (v, d = 4) => v === null || v === undefined ? "—" : nf(v, d);
  const gsFac = f => lang === "en" && f[3] ? f[3] : f[0];
  const gsLevel = z => `<span class="badge"><i style="background:${GS_TILE[z.classe] || GS_TILE[z.niveau]};border:1px solid #c9c9c9"></i>${esc(T(z.niveau))}</span>`;
  function gsFeatZone(R) { const m = new Map(); (R.zones || []).forEach(z => { if (z.carte) m.set(z.carte, z); }); return m; }
  function gsView() {
    const A = gsAll(), R = gsData();
    if (!R) return `<div class="notice"><b>${T("Aucun profil de risque d’invasion spatiale chargé.")}</b> ${T("Déposez dans « Charger les données » le profil hebdomadaire (CSV « DRC_Weekly_Ebola_Emergence_Risk_Profile ») et le rapport PDF « DRC Ebola Outbreak Prediction » de la même semaine, puis relancez l’analyse : les fichiers sont reconnus par leur contenu.")}</div>`;
    if (!S.gsDate || !(A.profils || []).some(p => p.coupure === S.gsDate)) S.gsDate = R.coupure;
    const Sy = R.synthese || {}, F = R.fichiers || {}, base = F.base || `../reports/risque_spatial/${R.coupure.replace(/-/g, "")}/`;
    const provs = (R.provinces || []).filter(p => p.zones).map(p => p.province);
    if (S.gsProv !== "Toutes" && !provs.includes(S.gsProv)) S.gsProv = "Toutes";
    const inP = z => S.gsProv === "Toutes" || z.province === S.gsProv;
    const Z = (R.zones || []).filter(inP);
    const shown = S.gsNiv === "Toutes" ? Z : S.gsNiv === "Prioritaires" ? Z.filter(z => z.niveau !== "Routine") : Z.filter(z => z.classe === S.gsNiv || z.niveau === S.gsNiv);
    const f0 = R.fenetre?.[0], f1 = R.fenetre?.[1];
    const dl = (f, t, cls = "") => f ? `<a class="btn ${cls}" href="${base}${encodeURIComponent(f)}${VQ()}" download="${esc(f)}">⤓ <span>${T(t)}</span></a>` : "";
    const cnt = c => Z.filter(z => z.classe === c).length;
    const tile = (c, label, note) => `<div class="kpi clickable" data-gsniv="${c}"><div class="label"><i class="dot" style="background:${GS_TILE[c]};border:1px solid #c9c9c9"></i>${T(label)}</div><div class="value">${nf(cnt(c))}</div><div class="note">${note}</div></div>`;
    const forte = Z.filter(z => (z.concordance || "").startsWith("Forte"));
    const nDeja = (R.deja_touchees || []).filter(inP).length;
    return `
    <div class="flex" style="gap:12px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px">
      <label class="field" style="min-width:230px"><span>${T("Profil de risque du")}</span><select data-state="gsDate">${(A.profils || []).map((p, i) => `<option value="${p.coupure}" ${p.coupure === R.coupure ? "selected" : ""}>${dfmt(p.coupure)}${i === 0 ? " · " + T("le plus récent") : ""}</option>`).join("")}</select></label>
      <label class="field" style="min-width:220px"><span>${T("Province")}</span><select data-state="gsProv"><option value="Toutes">${T("Toutes les provinces")}</option>${provs.map(p => `<option value="${esc(p)}" ${S.gsProv === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select></label>
      <div class="flex" style="gap:8px;flex-wrap:wrap">${dl(F.pdf, "Rapport Google AI + INRB (PDF)", "primary")}${dl(F.xlsx, "Profil de risque (Excel)")}${dl(F.csv, "Profil de risque (CSV)")}${dl(F.labo, "Accès aux laboratoires (CSV)")}</div>
    </div>
    <p class="small muted" style="margin:0 0 12px">${T("Semaine de prévision du")} ${dfmt(f0)} ${T("au")} ${dfmt(f1)} · ${T("date de coupure")} ${dfmt(R.coupure)}${R.fraicheur?.sitrep_jusqu_au ? ` · ${T("cas du SitRep jusqu’au")} ${dfmt(R.fraicheur.sitrep_jusqu_au)}` : ""} · ${T("source : profil CSV et rapport PDF déposés, sans autre donnée")}</p>
    <div class="grid g5">
      ${tile("Haute urgence", "Haute urgence", `${T("zones indemnes")}${S.gsProv === "Toutes" ? ` · ${nf((Sy.provinces_haute || []).length)} ${T("provinces")}` : ""}`)}
      ${tile("Veille renforcée", "Veille renforcée", T("zones indemnes"))}
      ${tile("Routine, signal", "Routine, risque détectable", T("risque prédit au-dessus du plancher"))}
      <div class="kpi clickable" data-gsniv="Déjà touchée"><div class="label"><i class="dot" style="background:repeating-linear-gradient(45deg,#ffffcc 0 2px,#777 2px 3px)"></i>${T("Déjà touchées")}</div><div class="value">${nf(nDeja)}</div><div class="note">${T("hors classement d’invasion")}</div></div>
      <div class="kpi"><div class="label">${T("Concordance forte")}</div><div class="value">${nf(forte.length)}</div><div class="note">${T("Google et INRB ≤ 20")}</div></div>
    </div>
    <div class="grid g21">
      ${panel(S.gsProv === "Toutes" ? "Risque national d’invasion spatiale" : `${T("Risque d’invasion spatiale")}, ${esc(S.gsProv)}`, `${S.gsProv === "Toutes" ? T("Risque relatif d’invasion (score RRF ramené entre 0 et 1), couleurs du rapport") : T("Risque relatif dans la province (0 = faible, 1 = élevé), comme les cartes provinciales du rapport")} · ${T("survolez une zone pour le détail, cliquez pour l’analyser")}`, `
        <div class="flex" style="margin-bottom:8px;flex-wrap:wrap">${segBtns("gsLab", [["rang", "Étiquettes : rang"], ["nom", "Noms seuls"], ["aucune", "Sans étiquette"]])}</div>
        <div id="c-gs-map"></div>`, { tools: `<button class="btn sm" type="button" data-gs-report title="${T("Carte de rapport (légende, effectifs, source)")}">⤓ ${T("Carte (PNG rapport)")}</button>` })}
      ${gsDetail(R)}
    </div>
    ${panel("Synthèse par province", T("Cliquer une province pour zoomer la carte et filtrer les tableaux"), table("gs-prov", (R.provinces || []).filter(p => p.zones), [
      { k: "province", t: "Province" }, { k: "haute", t: "Haute urgence", num: true }, { k: "veille", t: "Veille renforcée", num: true }, { k: "signal", t: "Risque détectable", num: true },
      { k: "zones", t: "Zones classées", num: true }, { k: "top", t: "Zone la mieux classée", v: x => x.top ? `${esc(x.top)} <span class="muted">(${nf(x.top_rrf)})</span>` : "—", sortv: x => x.top_rrf },
      { k: "vuln_haute", t: "Prioritaires très vulnérables", num: true }, { k: "deja_touchees", t: "Déjà touchées", num: true },
      { k: "zones_prioritaires", t: "Zones prioritaires", v: x => esc((x.zones_prioritaires || []).join(", ")) || "—", wrap: true }], { rowClick: true, rowKey: x => x.province, sort: null, search: false }), { csv: "gs-prov" })}
    ${panel(`${T("Zones de santé classées")}${S.gsProv === "Toutes" ? "" : ", " + esc(S.gsProv)}`, T("Rang RRF national ; concordance « forte » : les deux modèles classent la zone dans leurs 20 premières ; facteurs : part signée de l’attribution du modèle"), `
      <div style="margin-bottom:8px">${segBtns("gsNiv", [["Prioritaires", "Prioritaires"], ["Haute urgence", "Haute urgence"], ["Veille renforcée", "Veille renforcée"], ["Routine, signal", "Risque détectable"], ["Toutes", "Toutes"]])}</div>
      ${table("gs-z", shown, [
        { k: "rrf", t: "Rang RRF", num: true }, { k: "zone", t: "Zone de santé" }, { k: "province", t: "Province" },
        { k: "niveau", t: "Niveau", v: x => gsLevel(x), sortv: x => GS_ORD.indexOf(x.classe), csv: x => x.niveau }, { k: "google", t: "Rang Google", num: true }, { k: "inrb", t: "Rang INRB", num: true },
        { k: "concordance", t: "Concordance" }, { k: "risque", t: "Risque prédit", v: x => gsNum(x.risque), sortv: x => x.risque }, { k: "ic", t: "IC 95 %", v: x => x.ic && x.ic[0] !== null ? `${gsNum(x.ic[0])} – ${gsNum(x.ic[1])}` : "—", sortv: x => x.ic?.[1] },
        { k: "score", t: "Risque relatif", v: x => `<span class="score-pill" style="background:${ylorrd(gsVal(x))};color:${(gsVal(x) || 0) > .55 ? "#fff" : "#3a2a20"}">${nf(gsVal(x), 2)}</span>`, sortv: x => gsVal(x) },
        { k: "vuln", t: "Vulnérabilité", v: x => nf(x.vuln, 2), sortv: x => x.vuln },
        { k: "facteurs", t: "Facteurs principaux", v: x => esc((x.facteurs || []).slice(0, 3).map(f => `${gsFac(f)} (${f[1] > 0 ? "+" : ""}${nf(f[1], 1)} %)`).join(" ; ")) || "—", wrap: true }],
        { sort: "rrf", dir: 1, limit: 40, rowClick: true, rowKey: x => x.carte || x.zone, selected: x => (x.carte || x.zone) === S.gsSel })}`, { csv: "gs-z" })}
    ${gsTouched(R)}
    ${gsTiers(R)}
    ${gsLabo(R)}
    ${gsHistory(A)}
    ${gsGallery(R, base)}
    ${gsProse("Méthode", [T("Le profil classe chaque semaine les zones de santé encore indemnes selon leur risque de première invasion. Deux modèles sont combinés par fusion des rangs réciproques : score = 1/(60 + rang Google) + 1/(60 + rang INRB). Google AI (gradient boosting) utilise la gravité spatiale, les flux de mobilité téléphonique (Flowminder), le temps de trajet jusqu’aux zones actives et des indicateurs socio-économiques ; l’INRB fournit un modèle SEIR."),
      `${T("Le niveau d’alerte (haute urgence, veille renforcée, routine) provient du profil ; « risque détectable » : risque prédit au-dessus du plancher du modèle")} (${nf(R.methode?.plancher, 4)}). ${T("Les cartes reprennent les couleurs du rapport : risque relatif national, ou risque relatif dans la province quand une province est choisie.")}`])}
    ${gsProse("Limites", null, [...(lang === "en" && R.limites_en ? R.limites_en : (R.limites || [])), T("Le classement est relatif : une zone en routine n’est pas « sans risque ». Les valeurs absolues sont faibles et les IC larges : prioriser sur le rang et le niveau.")])}
    ${gsProse("Lecture pour les opérations", [T("Lecture tirée uniquement du profil et du rapport de la semaine ; à valider en réunion de coordination.")], null,
      (R.messages || []).map(m => `<div class="gs-msg"><h3>${esc(lang === "en" && m.titre_en ? m.titre_en : m.titre)}</h3><p>${esc(lang === "en" && m.texte_en ? m.texte_en : m.texte)}</p></div>`).join(""))}`;
  }
  /* bloc de texte : titre puis paragraphes (et liste), même présentation que les autres textes explicatifs de l’outil */
  function gsProse(title, paras, items, extra) {
    return `<section class="prose-block"><h2>${T(title)}</h2>${(paras || []).map(p => `<p>${p}</p>`).join("")}${items ? `<ul>${items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}${extra || ""}</section>`;
  }
  function gsDetail(R) {
    const fz = gsFeatZone(R);
    const zs = (R.zones || []).filter(z => S.gsProv === "Toutes" || z.province === S.gsProv);
    let z = S.gsSel ? fz.get(S.gsSel) || (R.zones || []).find(x => x.zone === S.gsSel) : null;
    const dt = !z && S.gsSel ? (R.deja_touchees || []).find(d => d.zone === S.gsSel) : null;
    if (dt) {
      const pr = R.previsions || {}, f = l => (l || []).find(x => x.carte === dt.zone || x.zone === dt.zone), A = f(pr.A), B = f(pr.B), C = f(pr.C);
      return panel(`${esc(dt.zone)}`, `${esc(dt.province || "")} · ${T("zone déjà touchée (hors classement d’invasion)")}`, `
        ${A ? `<table class="rsum"><tbody><tr><td>${T("Cas confirmés attendus sur 7 jours")}</td><td class="num"><b>${nf(A.prevision7, 1)}</b> (${T("IC 80 %")} ${A.i80[0]}–${A.i80[1]})</td></tr><tr><td>${T("Cas des 7 / 28 derniers jours")}</td><td class="num">${nf(A.cas7)} / ${nf(A.cas28)}</td></tr></tbody></table>` : ""}
        ${B ? `<p class="small">${T("Probabilité d’au moins 5 nouveaux cas")} : <b>${pc(100 * B.p5, 0)}</b> ; ${T("d’au moins 1 cas")} : <b>${pc(100 * B.p1, 0)}</b> (${T("rang")} ${B.rang} ${T("des points chauds")}).</p>` : ""}
        ${C ? `<div class="notice warn">${T("Aucun cas la semaine dernière mais probabilité d’au moins un cas cette semaine")} : <b>${pc(100 * C.p1, 0)}</b>.</div>` : ""}
        ${!A && !B && !C ? `<div class="muted small">${T("Pas de prévision à 7 jours pour cette zone dans le rapport de la semaine.")}</div>` : ""}`);
    }
    if (!z) z = [...zs].sort((a, b) => (a.rrf || 999) - (b.rrf || 999))[0];
    if (!z) return panel("Zone sélectionnée", "", `<div class="empty">${T("Aucune zone")}</div>`);
    const fac = z.facteurs || [], mx = Math.max(1, ...fac.map(f => Math.abs(f[1])));
    const movers = z.rang_prec ? ` · ${T("semaine précédente")} : ${z.rang_prec}` : "";
    return panel(`${esc(z.zone)}, ${T("rang")} ${nf(z.rrf)}`, `${esc(z.province)} · ${gsLevel(z)}${movers}`, `
      <table class="rsum"><tbody>
        <tr><td>${T("Rang Google / rang INRB")}</td><td class="num"><b>${nf(z.google)}</b> / <b>${nf(z.inrb)}</b> · ${esc(T(z.concordance || ""))}</td></tr>
        <tr><td>${T("Risque prédit (IC 95 %)")}</td><td class="num">${gsNum(z.risque)} (${gsNum(z.ic?.[0])} – ${gsNum(z.ic?.[1])})</td></tr>
        ${z.inrb_pred != null ? `<tr><td>${T("Prédiction INRB")}</td><td class="num">${gsNum(z.inrb_pred)}</td></tr>` : ""}
        <tr><td>${T("Risque relatif national / dans la province")}</td><td class="num"><span class="score-pill" style="background:${ylorrd(z.score)};color:${(z.score || 0) > .55 ? "#fff" : "#3a2a20"}">${nf(z.score, 2)}</span> <span class="score-pill" style="background:${ylorrd(z.score_prov)};color:${(z.score_prov || 0) > .55 ? "#fff" : "#3a2a20"}">${nf(z.score_prov, 2)}</span></td></tr>
        <tr><td>${T("Vulnérabilité (0–1)")}</td><td class="num"><b>${nf(z.vuln, 2)}</b></td></tr>
        ${z.prio ? `<tr><td>${T("Rang de priorité (rapport)")}</td><td class="num">${nf(z.prio)}</td></tr>` : ""}
      </tbody></table>
      ${fac.length ? `<div class="small muted" style="margin:10px 0 4px">${T("Facteurs qui expliquent le classement (part signée ; rouge = augmente le risque)")}</div>
      <div class="gs-fac">${fac.map(f => `<div class="gs-f"><span title="${esc(gsFac(f))}">${esc(gsFac(f))}</span><div class="gs-axis"><i style="${f[1] >= 0 ? "left:50%" : `right:50%`};width:${50 * Math.abs(f[1]) / mx}%;background:${f[1] >= 0 ? "#e31a1c" : "#7FA3C6"}"></i></div><b>${f[1] > 0 ? "+" : ""}${nf(f[1], 1)} %</b></div>`).join("")}</div>` : `<div class="small muted" style="margin-top:8px">${T("Facteurs non détaillés dans le rapport PDF pour cette zone (seulement pour le top 25 et les provinces prioritaires).")}</div>`}`);
  }
  function gsTouched(R) {
    const pr = R.previsions || {}, inP = x => S.gsProv === "Toutes" || x.province === S.gsProv;
    const A = (pr.A || []).filter(inP), B = (pr.B || []).filter(inP), C = (pr.C || []).filter(inP);
    if (!A.length && !B.length && !C.length) return "";
    return `<div class="grid g2" id="gs-touched">
      ${panel("Zones déjà touchées : cas attendus sur 7 jours", `${T("Semaine du")} ${dfmt(R.fenetre?.[0])} ${T("au")} ${dfmt(R.fenetre?.[1])} · ${T("section A du rapport")}`, table("gs-a", A, [
        { k: "rang", t: "#", num: true }, { k: "zone", t: "Zone" }, { k: "province", t: "Province" }, { k: "cas7", t: "Cas 7 j", num: true }, { k: "cas28", t: "Cas 28 j", num: true },
        { k: "prevision7", t: "Prévision 7 j", num: true, d: 1 }, { k: "i80", t: "IC 80 %", v: x => `${x.i80[0]}–${x.i80[1]}`, sortv: x => x.i80[1] }, { k: "persistance", t: "Persistance", num: true }],
        { sort: "prevision7", search: false, rowClick: true, rowKey: x => x.carte || x.zone }), { csv: "gs-a" })}
      <div>
      ${panel("Points chauds : probabilité d’au moins 5 nouveaux cas", T("Section B du rapport : zones déjà touchées classées par P(≥ 5 cas) sur 7 jours"), hbars(B.map(x => ({ z: `${x.zone} (${x.province})`, v: 100 * x.p5 })), "z", "v", { pct: true, limit: 20, color: r => r.v >= 70 ? "--critical" : r.v >= 50 ? "--high" : "--moderate" }))}
      ${C.length ? panel("Récurrence : zones sans cas la semaine dernière", T("Section C du rapport : probabilité d’au moins un cas cette semaine"), table("gs-c", C, [{ k: "rang", t: "#", num: true }, { k: "zone", t: "Zone" }, { k: "province", t: "Province" }, { k: "p1", t: "P(≥ 1 cas)", v: x => pc(100 * x.p1, 0), sortv: x => x.p1 }, { k: "cas28", t: "Cas 28 j", num: true }, ...(C.some(x => x.jours_sans_cas !== undefined) ? [{ k: "jours_sans_cas", t: "Jours sans cas", num: true }, { k: "jours_avant_42", t: "Jours avant 42 j", num: true }] : [])], { search: false, sort: null, rowClick: true, rowKey: x => x.carte || x.zone })) : ""}
      </div></div>`;
  }
  /* Paliers d'action de surveillance (renforcer / maintenir / échelle de sortie), tels que publiés dans le rapport */
  const GS_TIER_C = { "Renforcer": "#bd0026", "Maintenir": "#fd8d3c", "Échelle de sortie": "#41ab5d" };
  function gsTiers(R) {
    const P = R.paliers; if (!P || !(P.zones || []).length) return "";
    const inP = x => S.gsProv === "Toutes" || x.province === S.gsProv;
    const Z = P.zones.filter(inP), n = t => Z.filter(x => x.palier === t).length;
    const card = (t, note) => `<div class="kpi"><div class="label"><i class="dot" style="background:${GS_TIER_C[t]}"></i>${T(t)}</div><div class="value">${nf(n(t))}</div><div class="note">${T(note)}</div></div>`;
    const motif = m => T(String(m || "").replace(/^Hotspot rank (\d+) \(P\(≥5\)\)$/, "Point chaud, rang $1 (P(≥ 5))").replace(/^Quiet last 7d, resurgence rank (\d+) \(P\(≥1\)\)$/, "Aucun cas en 7 j, rang $1 de résurgence (P(≥ 1))").replace(/^(\d+)d to ≥42d$/, "$1 j avant 42 j").replace(/^Silent ≥(\d+)d$/, "Silencieuse depuis ≥ $1 j"));
    return `
    <h2 class="pil-q">${T("Paliers d’action de surveillance des zones déjà touchées")}</h2>
    <div class="grid g4">${card("Renforcer", "point chaud (rang ≤ 10) ou résurgence (top 5)")}${card("Maintenir", "moins de 42 jours depuis le dernier cas")}${card("Échelle de sortie", "silencieuses depuis au moins 42 jours")}
      <div class="kpi"><div class="label">${T("Zones déjà touchées")}</div><div class="value">${nf(Z.length)}</div><div class="note">${S.gsProv === "Toutes" ? T("selon le rapport de la semaine") : esc(S.gsProv)}</div></div></div>
    <div class="grid g21">
      ${panel("Palier par zone de santé", T("Tels que publiés par le rapport ; jours sans cas d’après les dates des SitRep (plafonnés à 90), pas le compte officiel de 42 jours"), table("gs-t", Z, [
        { k: "palier", t: "Palier", v: x => `<span class="tag" style="background:${GS_TIER_C[x.palier]}1f;color:${GS_TIER_C[x.palier]};border:1px solid ${GS_TIER_C[x.palier]}55">${T(x.palier)}</span>`, sortv: x => Object.keys(GS_TIER_C).indexOf(x.palier), csv: x => x.palier },
        { k: "zone", t: "Zone de santé" }, { k: "province", t: "Province" }, { k: "jours_sans_cas", t: "Jours sans cas", num: true, sortv: x => parseInt(String(x.jours_sans_cas).replace("≥", "")) },
        { k: "jours_avant_42", t: "Jours avant 42 j", num: true }, { k: "echelon", t: "Échelon de sortie", v: x => esc(x.echelon || "—") },
        { k: "p1", t: "P(≥ 1 cas)", v: x => pc(100 * x.p1, 0), sortv: x => x.p1 }, { k: "p5", t: "P(≥ 5 cas)", v: x => pc(100 * x.p5, 0), sortv: x => x.p5 }, { k: "motif", t: "Motif", v: x => esc(motif(x.motif)), wrap: true }],
        { sort: null, limit: 25, rowClick: true, rowKey: x => x.carte || x.zone }), { csv: "gs-t" })}
      ${(P.echelle || []).length ? panel("Échelle de sortie : risque historique de reprise", T("Part des zones silencieuses ayant eu un nouveau cas dans les 28 jours suivants, selon le seuil de silence choisi (historique du rapport)"), `
        <table class="rsum"><thead><tr><th>${T("Réduire à partir de")}</th><th class="num">${T("Zones à ce seuil")}</th><th class="num">${T("Reprise en 28 j")}</th><th class="num">${T("Taux (IC 95 %)")}</th></tr></thead><tbody>
        ${P.echelle.map(e => `<tr><td>≥ ${e.palier} ${T("jours de silence")}</td><td class="num">${nf(e.zones_maintenant)}</td><td class="num">${nf(e.reprises)} / ${nf(e.semaines)} ${T("semaines-zones")}</td><td class="num"><b>${nf(e.taux)} %</b> (${nf(e.ic[0])}–${nf(e.ic[1])} %)</td></tr>`).join("")}</tbody></table>
        <p class="small muted">${T("Plus le seuil est élevé, moins de zones sont libérées, mais moins le risque de manquer une reprise est grand. Avant de retirer des équipes, vérifier que les prélèvements et les alertes de la zone n’ont pas baissé.")}</p>`) : ""}
    </div>`;
  }
  /* Accès aux laboratoires et transport des échantillons (CSV lab_gap + recommandations du rapport) */
  function gsLabo(R) {
    const L = R.labo; if (!L || !(L.zones || []).length) return "";
    const inP = x => S.gsProv === "Toutes" || x.province === S.gsProv;
    const Z = L.zones.filter(inP), act = Z.filter(z => z.statut === "Déjà touchée"), Sy = L.synthese || {};
    const sites = (L.sites_suggeres || []).filter(inP);
    const top = [...Z].sort((a, b) => (a.rang || 9e9) - (b.rang || 9e9));
    return `
    <h2 class="pil-q">${T("Laboratoires et transport des échantillons")}</h2>
    <div class="notice warn small">${esc(lang === "en" ? (L.avertissement || "") : `${T("Sites de laboratoire")} : ${T("plan de décentralisation Africa CDC du")} ${dfmt(L.date_labos)} (${T("capacité prévue, fonctionnement non vérifié")}). ${T("Temps de route : estimations OSRM en voiture, à multiplier par 1,5 à 2 pour le transport réel des échantillons.")}`)}</div>
    <div class="grid g4">
      <div class="kpi"><div class="label">${T("Zones avec laboratoire (plan)")}</div><div class="value">${nf(Z.filter(z => z.a_labo).length)}</div><div class="note">${T("sur")} ${nf(Z.length)} ${T("zones")}</div></div>
      <div class="kpi"><div class="label">${T("Zones déjà touchées à plus de 4 h d’un laboratoire")}</div><div class="value" style="color:${col("--critical")}">${nf(act.filter(z => (z.h15 || 0) > 4).length)}</div><div class="note">${T("temps de terrain estimé (×1,5)")} · ${T("sur")} ${nf(act.length)}</div></div>
      <div class="kpi"><div class="label">${T("Écart d’accès le plus élevé")}</div><div class="value">${top[0] ? esc(top[0].zone) : "—"}</div><div class="note">${top[0] ? `${T("score")} ${nf(top[0].score, 1)} · ${nf(top[0].h, 1)} h ${T("jusqu’à")} ${esc(top[0].labo_proche || "—")}` : ""}</div></div>
      <div class="kpi"><div class="label">${T("Nouveaux sites GeneXpert proposés")}</div><div class="value">${nf(sites.length || (Sy.sites_suggeres || []).filter(n => Z.some(z => z.zone === n)).length)}</div><div class="note">${esc((sites.length ? sites.map(x => x.zone) : (Sy.sites_suggeres || [])).slice(0, 5).join(", "))}</div></div>
    </div>
    <div class="grid g21">
      ${panel("Écart d’accès au laboratoire par zone de santé", T("Score = P(≥ 1 cas) × heures de route jusqu’au laboratoire le plus proche (plafonné à 12 h) ; ★ : site GeneXpert proposé"), `<div id="c-gs-lab"></div>`, { png: "ecart_acces_laboratoire" })}
      ${sites.length ? panel("Sites GeneXpert ou laboratoires mobiles proposés", T("Ajoutés un par un, chacun réduisant le plus le temps de transport pondéré par le risque ; chaque ligne suppose les précédents installés"), table("gs-ls", sites, [
        { k: "priorite", t: "Priorité", num: true }, { k: "zone", t: "Zone candidate" }, { k: "province", t: "Province" }, { k: "sites_sante", t: "Formations sanitaires (GRID3)", num: true },
        { k: "heures_labo", t: "Route actuelle jusqu’au labo", v: x => `${nf(x.heures_labo, 1)} h`, sortv: x => x.heures_labo }, { k: "zones_a_moins_4h", t: "Zones ramenées à moins de 4 h", num: true },
        { k: "reduction_pct", t: "Baisse du transport pondéré", v: x => `${nf(x.reduction_pct)} %`, sortv: x => x.reduction_pct }], { search: false, sort: null }), { csv: "gs-ls" }) : ""}
    </div>
    ${panel(`${T("Zones de santé : laboratoire le plus proche et temps de transport")}${S.gsProv === "Toutes" ? "" : ", " + esc(S.gsProv)}`, T("Classement par écart d’accès ; temps de terrain : route en voiture × 1,5 à × 2"), table("gs-lab", top, [
      { k: "rang", t: "Rang", num: true }, { k: "zone", t: "Zone de santé" }, { k: "province", t: "Province" }, { k: "statut", t: "Statut", v: x => T(x.statut) },
      { k: "p1", t: "P(≥ 1 cas)", v: x => pc(100 * (x.p1 || 0), 0), sortv: x => x.p1 }, { k: "cas_prevus", t: "Cas prévus 7 j", num: true, d: 1 },
      { k: "labo_proche", t: "Laboratoire le plus proche", v: x => x.a_labo ? `<b>${T("Dans la zone")}</b>` : esc(x.labo_proche || "—") },
      { k: "h", t: "Route (voiture)", v: x => x.h === null ? "—" : `${nf(x.h, 1)} h`, sortv: x => x.h }, { k: "h15", t: "Terrain (×1,5–×2)", v: x => x.h15 === null ? "—" : `${nf(x.h15, 1)}–${nf(x.h2, 1)} h`, sortv: x => x.h15 },
      { k: "score", t: "Écart d’accès", v: x => `<span class="score-pill" style="background:${ylorrd((x.score || 0) / 12)};color:${(x.score || 0) > 6.5 ? "#fff" : "#3a2a20"}">${nf(x.score, 2)}</span>`, sortv: x => x.score },
      { k: "sites_sante", t: "Formations sanitaires", num: true }, { k: "site_suggere", t: "Site proposé", v: x => x.site_suggere ? T("Oui") : "", sortv: x => x.site_suggere ? 1 : 0 }],
      { sort: "score", limit: 30, rowClick: true, rowKey: x => x.carte || x.zone }), { csv: "gs-lab" })}`;
  }
  function gsLabMapOpts() {
    const R = gsData() || {}, L = R.labo || { zones: [] };
    const fz = new Map(L.zones.filter(z => z.carte).map(z => [z.carte, z]));
    const feats = (D.map_zones || []).filter(f => S.gsProv === "Toutes" || norm(f.province) === norm(S.gsProv) || norm(fz.get(f.data_zone)?.province) === norm(S.gsProv));
    const BR = [0, 2, 4, 6, 8, 12.01], lab = f => fz.get(f.data_zone);
    const legend = BR.slice(0, -1).map((a, i) => ({ color: ylorrd((a + Math.min(BR[i + 1], 12)) / 24), label: `${nf(a, 0)} – ${nf(Math.min(BR[i + 1], 12), 0)}`, count: feats.filter(f => { const z = lab(f); return z && !z.a_labo && (z.score || 0) >= a && (z.score || 0) < BR[i + 1]; }).length }))
      .concat([{ color: "#2c7fb8", label: T("Laboratoire dans la zone (plan)"), count: feats.filter(f => lab(f)?.a_labo).length }]);
    return { features: feats, focus: S.gsProv !== "Toutes", allFeatures: D.map_zones || feats, inset: false, countLabel: T("zones"),
      value: f => lab(f) ? lab(f).score || 0 : null,
      colorFn: (v, f) => { const z = lab(f); return !z ? "#E9E6DF" : z.a_labo ? "#2c7fb8" : ylorrd((z.score || 0) / 12); },
      legendTitle: T("Écart d’accès au laboratoire (score)"), legend,
      labelMode: S.gsLab === "aucune" ? "none" : "all", labelIf: f => { const z = lab(f); return !!z && ((z.rang || 999) <= 12 || z.site_suggere); }, labelRank: f => -(lab(f)?.rang || 999),
      labelText: f => { const z = lab(f); return `${f.data_zone}${z?.site_suggere ? " ★" : ""}`; },
      tip: f => { const z = lab(f); if (!z) return `<b>${esc(f.data_zone)}</b>`;
        return `<b>${esc(z.zone)}</b> <span class="muted">(${esc(z.province)})</span><div class="row"><span>${T("Statut")}</span><b>${T(z.statut)}</b></div><div class="row"><span>${T("Laboratoire le plus proche")}</span><b>${z.a_labo ? T("Dans la zone") : esc(z.labo_proche || "—")}</b></div><div class="row"><span>${T("Route (voiture)")}</span><b>${z.h === null ? "—" : nf(z.h, 1) + " h"}</b></div><div class="row"><span>${T("Terrain (×1,5–×2)")}</span><b>${z.h15 === null ? "—" : `${nf(z.h15, 1)}–${nf(z.h2, 1)} h`}</b></div><div class="row"><span>${T("P(≥ 1 cas)")}</span><b>${pc(100 * (z.p1 || 0), 0)}</b></div><div class="row"><span>${T("Écart d’accès")}</span><b>${nf(z.score, 2)}${z.rang ? ` (${T("rang")} ${z.rang})` : ""}</b></div>${z.site_suggere ? `<div class="row"><span>${T("Site GeneXpert proposé")}</span><b>★</b></div>` : ""}`; },
      onClick: f => { S.gsSel = f.data_zone; render(); }, unit: T("score") };
  }
  function gsHistory(A) {
    const H = A.profils || [];
    if (H.length < 2) return "";
    return panel("Évolution des zones en haute urgence", T("Profils des semaines déposées"), table("gs-h", H.map(p => ({ date: p.coupure, haute: p.zones.filter(z => z.niveau === "Haute urgence").map(z => z.zone), veille: p.zones.filter(z => z.niveau === "Veille renforcée").map(z => z.zone) })),
      [{ k: "date", t: "Coupure", v: x => dfmt(x.date) }, { k: "haute", t: "Haute urgence", v: x => esc(x.haute.join(", ")), wrap: true }, { k: "veille", t: "Veille renforcée", v: x => esc(x.veille.join(", ")), wrap: true }], { search: false, sort: null }));
  }
  function gsGallery(R, base) {
    const C = (R.fichiers || {}).cartes || [];
    if (!C.length) return "";
    return panel("Cartes pour le rapport", T("PNG haute définition (A4 paysage), aux couleurs du rapport ; cliquer pour ouvrir"), `<div class="maps-grid">${C.map(c => `
      <section class="panel map-card"><div class="panel-head"><div><h2>${esc(lang === "en" && c.titre_en ? c.titre_en : c.titre)}</h2></div><div class="panel-tools"><a class="btn sm" href="${base}${encodeURIComponent(c.fichier)}${VQ()}" download="${esc(c.fichier)}">⤓ PNG</a></div></div>
        <a href="${base}${encodeURIComponent(c.fichier)}${VQ()}" target="_blank" rel="noopener"><img class="map-img" src="${base}${encodeURIComponent(c.fichier)}${VQ()}" alt="${esc(c.titre)}"></a>
        <p class="map-cap">${esc(lang === "en" && c.commentaire_en ? c.commentaire_en : (c.commentaire || ""))}</p></section>`).join("")}</div>`);
  }
  function gsMapOpts() {
    const R = gsData() || { zones: [] }, fz = gsFeatZone(R);
    const deja = new Map((R.deja_touchees || []).map(d => [d.zone, d]));
    const feats = (D.map_zones || []).filter(f => S.gsProv === "Toutes" || norm(f.province) === norm(S.gsProv) || norm(fz.get(f.data_zone)?.province) === norm(S.gsProv));
    const val = f => { const z = fz.get(f.data_zone); return z ? gsVal(z) || 0 : null; };
    const legendItems = GS_BR.slice(0, -1).map((a, i) => { const b = Math.min(GS_BR[i + 1], 1); return { color: ylorrd((a + b) / 2), label: `${nf(a, 1)} – ${nf(b, 1)}`, count: feats.filter(f => { const v = val(f); return v !== null && v >= a && v < GS_BR[i + 1]; }).length }; })
      .concat([{ color: "#fffbe0", label: T("Déjà touchée (hors classement)"), count: feats.filter(f => deja.has(f.data_zone)).length }]);
    const pri = f => { const z = fz.get(f.data_zone); return !!z && z.niveau !== "Routine"; };
    return { features: feats, focus: S.gsProv !== "Toutes", focusIf: f => S.gsProv === "Toutes" ? pri(f) : true,
      value: f => val(f) ?? (deja.has(f.data_zone) ? 0 : null),
      colorFn: (v, f) => fz.get(f.data_zone) ? ylorrd(val(f)) : deja.has(f.data_zone) ? "#fffbe0" : "#E9E6DF",
      selected: S.gsSel || null, onClick: f => { S.gsSel = f.data_zone; render(); },
      allFeatures: D.map_zones || feats, inset: true, countLabel: T("zones"),
      insetProvinces: S.gsProv !== "Toutes" ? [S.gsProv] : [...new Set((R.zones || []).filter(z => z.niveau !== "Routine").map(z => z.province))],
      insetLabel: S.gsProv !== "Toutes" ? `${T("Province sélectionnée")} : ${S.gsProv}` : T("Provinces avec zone prioritaire"),
      legendTitle: S.gsProv === "Toutes" ? T("Risque relatif d’invasion (score RRF)") : T("Risque relatif dans la province"), legend: legendItems,
      legendHTML: legendItems.map(x => `<span><i style="background:${x.color};display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;border:1px solid #bbb"></i>${esc(x.label)} (${nf(x.count)})</span>`).join(" "),
      labelMode: S.gsLab === "aucune" ? "none" : "all",
      labelIf: f => { const z = fz.get(f.data_zone); return !!z && (z.niveau !== "Routine" || (S.gsProv !== "Toutes" && (z.rrf || 999) <= 60)); }, labelRank: f => -(fz.get(f.data_zone)?.rrf || 999),
      labelText: f => { const z = fz.get(f.data_zone); return S.gsLab === "nom" ? f.data_zone : `${f.data_zone} · ${z?.rrf ?? ""}`; },
      tip: f => { const z = fz.get(f.data_zone);
        if (!z) return `<b>${esc(f.data_zone)}</b><div class="row"><span>${T("Province")}</span><b>${esc(f.province || "")}</b></div>${deja.has(f.data_zone) ? `<div class="row"><span>${T("Statut")}</span><b>${T("Déjà touchée (hors classement)")}</b></div>` : ""}`;
        return `<b>${esc(z.zone)}</b> <span class="muted">(${esc(z.province)})</span><div class="row"><span>${T("Niveau")}</span><b>${esc(T(z.niveau))}</b></div><div class="row"><span>${T("Rang RRF")}</span><b>${nf(z.rrf)}</b></div><div class="row"><span>${T("Google / INRB")}</span><b>${nf(z.google)} / ${nf(z.inrb)}</b></div><div class="row"><span>${T("Risque relatif")}</span><b>${nf(gsVal(z), 2)}</b></div><div class="row"><span>${T("Risque prédit")}</span><b>${gsNum(z.risque)}</b></div><div class="row"><span>${T("Vulnérabilité")}</span><b>${nf(z.vuln, 2)}</b></div>${z.facteurs ? `<div class="small" style="max-width:280px">${esc(z.facteurs.slice(0, 2).map(x => `${gsFac(x)} (${x[1] > 0 ? "+" : ""}${nf(x[1], 1)} %)`).join(" ; "))}</div>` : ""}`; },
      unit: T("risque relatif (0–1)") };
  }
  function gsCharts() { if ($("#c-gs-map")) Ch.choropleth($("#c-gs-map"), gsMapOpts()); if ($("#c-gs-lab")) Ch.choropleth($("#c-gs-lab"), gsLabMapOpts()); }
  function gsReportPNG() {
    const R = gsData(); if (!R) return;
    const opt = gsMapOpts();
    const pv = S.gsProv === "Toutes" ? T("RDC entière") : `${T("Province")} : ${S.gsProv}`;
    const top = (R.zones || []).filter(z => (S.gsProv === "Toutes" || z.province === S.gsProv) && z.niveau !== "Routine").sort((a, b) => a.rrf - b.rrf).slice(0, 8);
    Ch.reportChoropleth(opt, {
      title: S.gsProv === "Toutes" ? T("Risque national d’invasion spatiale de la MVE") : `${T("Risque d’invasion spatiale par zone de santé")}, ${S.gsProv}`,
      subtitle: `${T("Profil Google AI + INRB du")} ${dfmt(R.coupure)} · ${T("semaine du")} ${dfmt(R.fenetre?.[0])} ${T("au")} ${dfmt(R.fenetre?.[1])} · ${pv}`,
      legendTitle: opt.legendTitle, legend: opt.legend, countLabel: T("zones"),
      sideNotes: [T("Rang RRF = fusion des rangs Google AI et INRB (k = 60). Couleurs du rapport : du jaune pâle (faible) au rouge sombre (élevé).")],
      notes: top.length ? [`${T("Zones prioritaires")} : ${top.map(z => `${z.zone} (${z.rrf}, ${T(z.niveau).toLowerCase()})`).join(" ; ")}.`] : [],
      source: `${T("Source")} : DRC Ebola Outbreak Prediction (Google AI + INRB) · Ebola Outbreak, SGI-TASK FORCE`,
      file: `carte_risque_invasion_${R.coupure}${S.gsProv === "Toutes" ? "" : "_" + S.gsProv}` });
  }

  /* ---------------- Vaccination en anneau : anneaux à vacciner, priorités, rapport ---------------- */
  const RG_COL = { P1: "#8f2d2a", P2: "#d9673f", P3: "#f0b48a", Veille: "#f3e6d8" };
  const rgPill = p => `<span class="score-pill" style="background:${RG_COL[p] || "#eee"};color:${p === "P1" || p === "P2" ? "#fff" : "#3a2a20"}">${esc(p)}</span>`;
  const ringData = () => PER ? D.anneaux : ((window.HUB_ANNEAUX && (!D.anneaux || (window.HUB_ANNEAUX.date || "") >= (D.anneaux.date || ""))) ? window.HUB_ANNEAUX : D.anneaux);
  /* ================= ANALYSE PATH : hotspots par aire de santé (contenu du fichier PATH de la semaine seulement) ================= */
  const AP_CRIT = { 3: ["#b2182b", "#ffffff"], 2: ["#e8766f", "#1a1a1a"], 1: ["#fbd3cf", "#1a1a1a"] };
  const apAll = () => { const R = window.ANALYSE_PATH || D.analyse_path; return R && (R.profils || []).length ? R : null; };
  const apData = () => { const A = apAll(); if (!A) return null; return A.profils.find(p => p.semaine_fin === S.apDate) || A.profils[0]; };
  const apCrit = n => { const c = AP_CRIT[Math.min(3, Number(n) || 0)]; return c ? `<span class="ap-crit" style="background:${c[0]};color:${c[1]}">${nf(n)}</span>` : `<span class="ap-crit">${nf(n || 0)}</span>`; };
  const apCk = v => v ? `<span class="ap-ck">✓</span>` : "";
  const apRows = R => S.apProv === "National" ? (R.lignes || []) : (R.lignes || []).filter(z => z.province === S.apProv);
  const apTot = R => (R.totaux || {})[S.apProv === "National" ? "national" : S.apProv] || {};
  const apId = () => "PATH_hotspots_" + String(S.apProv).replace(/\W+/g, "_") + "_au_" + ((apData() || {}).semaine_fin || "");
  const apScope = () => S.apProv === "National" ? T("National") : esc(S.apProv);
  const apSum = (rows, k) => rows.reduce((s, z) => s + (Number(z[k]) || 0), 0);
  const apTotalRow = rows => ({ _total: true, cas_cumules: apSum(rows, "cas_cumules"), nouveaux_7j: apSum(rows, "nouveaux_7j"), nouveaux_21j: apSum(rows, "nouveaux_21j") });
  /* colonnes de PATH, dans l'ordre ; la ligne Total reste en bas quel que soit le tri (valeurs nulles = dernières) */
  function apCols() {
    const t = x => !!x._total, nul = (x, v) => t(x) ? null : v, b = (x, v) => t(x) ? `<b>${v}</b>` : v;
    return [
      { k: "province", t: "Province", v: x => t(x) ? `<b>${T("Total")}</b>` : esc(x.province), sortv: x => nul(x, x.province), csv: x => t(x) ? T("Total") : x.province },
      { k: "zone_sante", t: "Zone de santé", v: x => t(x) ? "" : esc(x.zone_sante), sortv: x => nul(x, x.zone_sante), csv: x => t(x) ? "" : x.zone_sante },
      { k: "aire_sante", t: "Aire de santé", v: x => t(x) ? "" : `${esc(x.aire_sante)}${x.nouvelle ? ` <span class="badge b-info" title="${T("Absente du tableau de la semaine précédente")}">${T("nouvelle")}</span>` : ""}`, sortv: x => nul(x, x.aire_sante), csv: x => t(x) ? "" : x.aire_sante },
      { k: "cas_cumules", t: "Cas cumulés", num: true, v: x => b(x, nf(x.cas_cumules)), sortv: x => nul(x, x.cas_cumules), csv: x => x.cas_cumules },
      { k: "nouveaux_7j", t: "Nouveaux cas (7 derniers jours)", num: true, v: x => b(x, nf(x.nouveaux_7j)), sortv: x => nul(x, x.nouveaux_7j), csv: x => x.nouveaux_7j },
      { k: "nouveaux_21j", t: "Nouveaux cas (21 derniers jours)", num: true, v: x => b(x, nf(x.nouveaux_21j)), sortv: x => nul(x, x.nouveaux_21j), csv: x => x.nouveaux_21j },
      { k: "nb_criteres", t: "Nombre de critères remplis", num: true, v: x => t(x) ? "" : apCrit(x.nb_criteres), sortv: x => nul(x, (x.nb_criteres || 0) * 100000 + (x.nouveaux_7j || 0)), csv: x => t(x) ? "" : x.nb_criteres },
      { k: "soutenu", t: "Soutenu", v: x => t(x) ? "" : apCk(x.soutenu), sortv: x => nul(x, x.soutenu ? 1 : 0), csv: x => !t(x) && x.soutenu ? "✓" : "" },
      { k: "hausse_pct", t: "Hausse de 15 %+", v: x => t(x) ? "" : `<span class="ap-ck" style="color:inherit">${esc(x.hausse_pct || "")}</span>`, sortv: x => nul(x, x.hausse_pct ? 1 : 0), csv: x => t(x) ? "" : (x.hausse_pct || "") },
      { k: "forte_charge", t: "Forte charge", v: x => t(x) ? "" : apCk(x.forte_charge), sortv: x => nul(x, x.forte_charge ? 1 : 0), csv: x => !t(x) && x.forte_charge ? "✓" : "" },
      { k: "deces_communautaires_7j", t: "Décès communautaires (7 derniers jours)", num: true, v: x => t(x) || x.deces_communautaires_7j === null || x.deces_communautaires_7j === undefined ? "" : nf(x.deces_communautaires_7j), sortv: x => nul(x, x.deces_communautaires_7j), csv: x => t(x) ? "" : (x.deces_communautaires_7j ?? "") }
    ];
  }
  function apView() {
    const A = apAll(), R = apData();
    if (!R) return `<div class="notice"><b>${T("Aucune analyse PATH chargée.")}</b> ${T("Déposez dans « Charger les données » (ou dans data/) le tableau hebdomadaire « BVD Hotspots by Health Area » envoyé par PATH (CSV ou Excel, en-têtes en français ou en anglais) et, si possible, son fichier de métadonnées « .meta.json » de même nom, puis relancez l’analyse : les fichiers sont reconnus par leur contenu.")}</div>`;
    if (!S.apDate || !A.profils.some(p => p.semaine_fin === S.apDate)) S.apDate = R.semaine_fin;
    const provs = R.provinces || [];
    const apK = x => norm(x);   // « Nord Kivu » (filtre global) = « Nord-Kivu » (fichier PATH) : majuscules sans accents ni séparateurs
    if (S._apGP !== S.province) { S._apGP = S.province; S.apProv = provs.find(p => apK(p) === apK(S.province)) || "National"; }   // filtre province global de l'outil
    if (S.apProv !== "National" && !provs.includes(S.apProv)) S.apProv = "National";
    const rows = apRows(R), tot = apTot(R), F = R.fichiers || {}, base = F.base || `../reports/analyse_path/${R.semaine_fin.replace(/-/g, "")}/`;
    const tx = lang === "en" ? (R.textes_en || R.textes_fr || {}) : (R.textes_fr || {});
    const n3 = rows.filter(z => (z.nb_criteres || 0) >= 3).length, cum = tot.hotspots_cumules ?? apSum(rows, "cas_cumules");
    const dl = (f, t, cls = "") => f ? `<a class="btn ${cls}" href="${base}${encodeURIComponent(f)}${VQ()}" download="${esc(f)}">⤓ <span>${T(t)}</span></a>` : "";
    const part = tot.cumul_toutes_aires ? `${T("Les aires hotspot représentent")} <b>${nf(cum)}</b> ${T("cas confirmés cumulés sur les")} <b>${nf(tot.cumul_toutes_aires)}</b> ${T("de toutes les aires de santé")} (<b>${nf(tot.part_pct, 0)} %</b>).` : "";
    return `
    <div class="flex" style="gap:12px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px">
      <label class="field" style="min-width:260px"><span>${T("Semaine")}</span><select data-state="apDate">${A.profils.map((p, i) => `<option value="${p.semaine_fin}" ${p.semaine_fin === R.semaine_fin ? "selected" : ""}>${dfmt(p.semaine_debut)} – ${dfmt(p.semaine_fin)}${i === 0 ? " · " + T("la plus récente") : ""}</option>`).join("")}</select></label>
      <div class="flex" style="gap:8px;flex-wrap:wrap">${dl(F.xlsx, "Classeur Excel (national et provinces)", "primary")}${dl(F.csv, "Tableau reçu (CSV)")}</div>
    </div>
    <p class="small muted" style="margin:0 0 12px"><b>${esc(R.titre || "BVD Hotspots by Health Area")}</b> · ${T("source")} : ${esc(R.source || "PATH")} · ${T("semaine du")} ${dfmt(R.semaine_debut)} ${T("au")} ${dfmt(R.semaine_fin)} · ${T("données : linelist INSP au")} ${dfmt(R.date_donnees)} · ${T("contenu du fichier PATH seulement, sans autre donnée")}</p>
    <div class="grid g4">
      ${kpi("Aires de santé hotspot", nf(rows.length), apScope(), { color: "--critical" })}
      ${kpi("Aires à 3 critères", nf(n3), T("soutenu, hausse de 15 %+ et forte charge"), { color: "--serious" })}
      ${kpi("Nouveaux cas dans les hotspots (7 jours)", nf(apSum(rows, "nouveaux_7j")), `${nf(apSum(rows, "nouveaux_21j"))} ${T("sur 21 jours")}`, { color: "--st-conf" })}
      ${kpi("Part des cas cumulés dans les hotspots", tot.part_pct === null || tot.part_pct === undefined ? "—" : pc(tot.part_pct, 0), tot.cumul_toutes_aires ? `${nf(cum)} ${T("sur")} ${nf(tot.cumul_toutes_aires)} ${T("cas confirmés cumulés")}` : T("cumul de toutes les aires non fourni"), { color: "--brand-2" })}
    </div>
    ${panel(`${T("Hotspots par aire de santé")}, ${apScope()}`, T("Mêmes colonnes et même ordre que PATH : nombre de critères décroissant puis nouveaux cas des 7 derniers jours ; ligne Total en bas"), `
      <div style="margin-bottom:8px">${segBtns("apProv", [["National", "National"], ...provs.map(p => [p, p])])}</div>
      ${table(apId(), [...rows, apTotalRow(rows)], apCols(), { sort: null, limit: 200, maxh: 720, searchText: x => x._total ? "" : `${x.province} ${x.zone_sante} ${x.aire_sante}` })}
      ${part ? `<p class="ap-part">${part}</p>` : ""}`, { csv: apId(), tools: `<button class="btn sm" type="button" data-ap-xlsx title="${T("Tableau affiché au format Excel")}">⤓ Excel</button>` })}
    ${gsProse("Définitions (PATH)", [esc(tx.inclusion || "")], [tx.soutenu, tx.hausse, tx.forte_charge, tx.deces_communautaires].filter(Boolean),
      `${tx.note_deces ? `<p>${esc(tx.note_deces)}</p>` : ""}${tx.tri ? `<p class="small muted">${esc(tx.tri)}</p>` : ""}`)}`;
  }
  /* tableau affiché (même tri, ligne Total) au format Excel */
  function apExcel() {
    const R = apData(); if (!R) return;
    const t = TABLES[apId()], cols = t ? t.cols : apCols(), rows = t ? t.rows : [...apRows(R), apTotalRow(apRows(R))];
    const strip = h => String(h ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const sheet = { name: S.apProv === "National" ? T("National") : S.apProv, columns: cols.map((c, i) => ({ t: T(c.t), w: i < 3 ? 20 : 14 })),
      title: `${R.titre || "BVD Hotspots by Health Area"} (${R.source || "PATH"}) · ${strip(apScope())} · ${T("semaine du")} ${dfmt(R.semaine_debut)} ${T("au")} ${dfmt(R.semaine_fin)} · ${T("données : linelist INSP au")} ${dfmt(R.date_donnees)}`,
      rows: rows.map(x => cols.map(c => { const v = c.csv ? c.csv(x) : strip(c.v ? c.v(x) : x[c.k]); return v === null || v === undefined ? "" : v; })) };
    window.HubXLSX.download(apId(), [sheet]);
  }
  /* ---- Hotspots PATH recalculés automatiquement (port Python du script R v4 de PATH : scripts/path_hotspots.py) ---- */
  const PHD = () => D.path_hotspots || null;
  const PH_ICO = {
    grid: "M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z",
    flame: "M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-2-6 1-10z",
    chart: "M4 20h16v2H4zM5 10h3v8H5zm5-5h3v13h-3zm5 3h3v10h-3z",
    pulse: "M3 12h4l2-6 4 12 2-6h6v2h-4.8l-3.2 8L9 10l-1 4H3z",
    cross: "M10 2h4v6h6v4h-6v10h-4V12H4V8h6z",
    map: "M3 5 9 3l6 2 6-2v16l-6 2-6-2-6 2zm6 0v14m6-12v14"
  };
  /* carte KPI en dégradé : libellé en capitales, grand nombre, sous-titre, icône en filigrane */
  const kpig = (label, value, sub, color = "blue", ico = "grid", o = {}) =>
    `<div class="kpig ${color} ${o.go ? "clickable" : ""}" ${o.go ? `data-go="${o.go}"` : ""}><div class="kpig-label">${T(label)}</div><div class="kpig-value">${value}</div>${sub ? `<div class="kpig-sub">${sub}</div>` : ""}<svg class="kpig-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${PH_ICO[ico] || PH_ICO.grid}"/></svg></div>`;
  const phCritCol = n => { const t = Math.max(0, Math.min(1, ((n || 1) - 1) / 3)), a = [0xfd, 0xe9, 0xe7], b = [0xc0, 0x39, 0x2b]; return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(",")})`; };
  const phK = x => norm(String(x || "").replace(/[-_]/g, " "));
  function phGroupInfo(R, g) {
    const G = R.groups || {}; if (G[g]) return G[g];
    const rows = (R.hotspots || []).filter(h => phK(h.province_name) === phK(g)), P = (R.provinces || []).find(p => phK(p.province_name) === phK(g));
    const ht = rows.reduce((s, h) => s + (h.cum_cases || 0), 0), at = P ? P.cum : null;
    return { hotspot_total: ht, all_area_total: at, pct: at ? Math.round(100 * ht / at) : null, n: rows.length, calc: true };
  }
  function phView() {
    const R = PHD();
    if (!R) return `<div class="empty">${T("Hotspots PATH (calcul automatique) indisponibles : relancez l’analyse complète (Linelist DHIS2 et contours GRID3 des aires de santé dans config/grid3/).")}</div>`;
    const C = R.chiffres || {}, Dt = R.dates || {}, F = R.fichiers || {}, figs = R.figures || {}, base = F.base || `../reports/${R.dossier}/`;
    const grps = ["All", ...(R.provinces || []).map(p => p.province_name).filter(p => (R.hotspots || []).some(h => h.province_name === p))];
    if (S._phGP !== S.province) { S._phGP = S.province; S.phGrp = grps.find(x => x !== "All" && phK(x) === phK(S.province)) || "All"; }
    if (!grps.includes(S.phGrp)) S.phGrp = "All";
    const g = S.phGrp, gi = phGroupInfo(R, g), all = g === "All";
    const rows = (R.hotspots || []).filter(h => all || h.province_name === g);
    const P = all ? null : (R.provinces || []).find(p => p.province_name === g);
    const sum = k => rows.reduce((s, h) => s + (Number(h[k]) || 0), 0);
    const n3 = rows.filter(h => (h.n_reasons || 0) >= 3).length;
    const L2 = (fr, en) => lang === "en" ? en : fr;
    const url = f => `${base}${f.split("/").map(encodeURIComponent).join("/")}${VQ()}`;
    const dl = (f, t, cls = "") => f ? `<a class="btn ${cls}" href="${url(f)}" download="${esc(f.split("/").pop())}">⤓ <span>${T(t)}</span></a>` : "";
    const img = (f, alt) => f ? `<div class="ph-fig-wrap"><a href="${url(f)}" target="_blank" rel="noopener"><img class="ph-fig" src="${url(f)}" alt="${esc(alt)}" loading="lazy"></a></div>` : `<div class="empty">${T("Figure non produite")}</div>`;
    const totalRow = { _total: true, province_name: "", zone_name: "", area_name: T("Total"), cum_cases: sum("cum_cases"), new_cases_7d: sum("new_cases_7d"), new_cases_21d: sum("new_cases_21d") };
    const scope = all ? T("toutes les provinces") : `${T("province")} : ${esc(g)}`;
    const week = `${esc(Dt.lab_prev || "")} – ${esc(Dt.lab_latest || "")}`;
    const cols = [
      { k: "zone_name", t: "Health zone" }, { k: "area_name", t: "Health area", v: x => x._total ? `<b>${x.area_name}</b>` : esc(x.area_name), csv: x => x.area_name },
      { k: "cum_cases", t: "Cumulative cases", num: true, v: x => x._total ? `<b>${nf(x.cum_cases)}</b>` : nf(x.cum_cases), sortv: x => x._total ? -1 : x.cum_cases },
      { k: "new_cases_7d", t: "New cases (last 7d)", num: true, v: x => x._total ? `<b>${nf(x.new_cases_7d)}</b>` : nf(x.new_cases_7d), sortv: x => x._total ? -1 : x.new_cases_7d },
      { k: "new_cases_21d", t: "New cases (last 21d)", num: true, v: x => x._total ? `<b>${nf(x.new_cases_21d)}</b>` : nf(x.new_cases_21d), sortv: x => x._total ? -1 : x.new_cases_21d },
      { k: "n_reasons", t: "# criteria", num: true, v: x => x._total ? "" : `<span class="ph-crit" style="background:${phCritCol(x.n_reasons)}">${nf(x.n_reasons)}</span>`, sortv: x => x._total ? -1 : x.n_reasons, csv: x => x.n_reasons },
      { k: "sustained", t: "Sustained", v: x => esc(x.sustained || ""), sortv: x => x.sustained ? 1 : 0 }, { k: "increase", t: "15%+ increase", v: x => esc(x.increase || ""), sortv: x => x.pct_chg },
      { k: "burden", t: "High burden", v: x => esc(x.burden || ""), sortv: x => x.burden ? 1 : 0 }, { k: "comm_deaths", t: "Community deaths", v: x => esc(x.comm_deaths || ""), sortv: x => x.cd_7d || 0 }];
    if (all) cols.unshift({ k: "province_name", t: "Province" });
    const part = gi.all_area_total ? `${T("Les aires hotspot représentent")} <b>${nf(gi.hotspot_total)}</b> ${T("cas confirmés cumulés sur les")} <b>${nf(gi.all_area_total)}</b> ${T("de toutes les aires de santé")}${all ? "" : ` (${esc(g)})`} (<b>${nf(gi.pct, 0)} %</b>).` : "";
    const flows = figs.flows || {}, fp = flows.provinces || {}, fpNames = Object.keys(fp);
    if (!S.phFlowProv || !fp[S.phFlowProv]) S.phFlowProv = fpNames.find(x => phK(x) === phK(g)) || fpNames[0] || "";
    const figOpts = [["hotspot", "Tableau des hotspots"], ["change", "Variation des cas (nuage de points)"], ["change_prov", "Variation par province"], ["days_map", "Carte : jours depuis le dernier cas"], ["top_map", "Carte : 15 premiers hotspots"], ["days_table", "Tableau : jours depuis le dernier cas"], ["flow", "Cascade de laboratoire (Bas-Uele)"], ["flow_prov", "Cascade de laboratoire par province"]];
    const fig = S.phFig || "hotspot";
    const figBody = fig === "hotspot" ? img((figs.hotspot_tables || {})[g] || (figs.hotspot_tables || {}).All, `BVD Hotspots ${g}`) : fig === "change" ? img(figs.change_all, "Change in confirmed cases") : fig === "change_prov" ? img(figs.change_prov, "Change by province")
      : fig === "days_map" ? img(figs.days_map, "Days since last case map") : fig === "top_map" ? img(figs.top_map, "Top hotspots map") : fig === "days_table" ? img(figs.days_table, "Days since last case table")
      : fig === "flow" ? `<div class="grid g2">${img((flows.bas_uele || {}).overall, "Bas-Uele overall")}${img((flows.bas_uele || {}).monthly, "Bas-Uele monthly")}</div>${figs.bu_cases_table && !isPublic ? `<p class="small muted" style="margin-top:8px">${T("Tableau des cas confirmés du Bas-Uele (identifiants de laboratoire, sur cet ordinateur seulement)")} : <a href="${url(figs.bu_cases_table)}" target="_blank" rel="noopener">${esc(figs.bu_cases_table.split("/").pop())}</a></p>` : ""}`
      : `<div style="margin-bottom:8px"><label class="field" style="min-width:220px"><span>${T("Province")}</span><select data-state="phFlowProv">${fpNames.map(p => `<option value="${esc(p)}" ${p === S.phFlowProv ? "selected" : ""}>${esc(p)}${fp[p].machine ? ` · ${esc(fp[p].machine)}` : ""}</option>`).join("")}</select></label></div><div class="grid g2">${img((fp[S.phFlowProv] || {}).overall, `${S.phFlowProv} overall`)}${img((fp[S.phFlowProv] || {}).monthly, `${S.phFlowProv} monthly`)}</div>`;
    const ds = (R.days_since || []).filter(x => all || x.province_name === g), ch = (R.change || []).filter(x => all || x.province_name === g);
    const prov = (R.provinces || []).filter(p => all || p.province_name === g);
    const um = (R.unmatched || []).filter(x => all || phK(x.province_key) === phK(g));
    const pr = R.params || {};
    return `
    <div class="flex" style="gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
      ${segBtns("phGrp", grps.map(x => [x, x === "All" ? "Toutes les provinces" : x]))}
      <div class="flex" style="gap:8px;flex-wrap:wrap">${dl(F.qgis_area_xlsx, "Aires hotspot pour QGIS (Excel)", "primary")}${dl(F.area_weekly_csv, "Aires par semaine (CSV)")}${dl(F.qgis_cases_xlsx, "Cas confirmés géolocalisés (Excel)")}${dl(F.qgis_cases_csv, "Cas confirmés géolocalisés (CSV)")}</div>
    </div>
    <p class="small muted" style="margin:0 0 12px"><b>BVD Hotspots by Health Area</b> · ${T("calcul automatique à chaque synchronisation (INSP ou DHIS2), même méthode que le script R v4 de PATH")} · ${T("semaine")} ${week} (${T("semaine close le samedi")} ${dfmt(Dt.as_of)}) · ${T("données : linelist INSP au")} ${dfmt(Dt.latest_in_linelist)} · ${T("source")} : ${esc((R.source || {}).fichier || "")} · ${T("généré le")} ${esc(R.genere || "")}</p>
    <div class="grid g5">
      ${kpig("Aires hotspot", nf(rows.length), `${nf(n3)} ${T("à 3 critères ou plus")} · ${scope}`, "blue", "grid")}
      ${kpig("Nouveaux cas (7 j) dans les hotspots", nf(sum("new_cases_7d")), `${nf(sum("new_cases_21d"))} ${T("sur 21 jours")} · ${T("toutes aires")} : ${nf(all ? C.new_7d_all : P?.new_7d)}`, "red", "flame")}
      ${kpig("Part des cas cumulés", gi.pct === null || gi.pct === undefined ? "—" : `${nf(gi.pct, 0)} %`, gi.all_area_total ? `${nf(gi.hotspot_total)} ${T("sur")} ${nf(gi.all_area_total)} ${T("cas confirmés cumulés")}` : "", "orange", "chart")}
      ${kpig("Aires actives (42 j)", nf(all ? C.areas_active : P?.active), `${nf(all ? C.areas_n : P?.areas)} ${T("aires avec au moins 1 cas confirmé")}`, "green", "pulse")}
      ${kpig("Décès communautaires (7 j)", nf(all ? C.cd_7d : P?.cd_7d), `${all ? nf(C.cd_all) + " " + T("depuis le début") + " · " : ""}${T("cas confirmés, alerte « Communauté » + « Décès »")}`, "purple", "cross")}
    </div>
    ${panel(`${T("Hotspots par aire de santé")} · ${all ? T("Toutes les provinces") : esc(g)} · ${T("semaine")} ${week}`, T("Aires classées par nombre de critères décroissant puis nouveaux cas des 7 derniers jours ; ligne Total en bas ; mêmes colonnes que le tableau PATH"),
      `${table("ph-hs", [...rows, totalRow], cols, { sort: null, limit: 200, maxh: 720, searchText: x => x._total ? "" : `${x.province_name} ${x.zone_name} ${x.area_name}` })}
      ${part ? `<p class="ap-part">${part}</p>` : ""}
      <div class="small muted" style="margin-top:8px">${(R.notes || []).map(n => `<p style="margin:4px 0">${esc(n)}</p>`).join("")}</div>`, { csv: "ph-hs", help: true })}
    ${panel("Figures produites", T("Mêmes figures que le script PATH (en anglais) ; cliquez sur une figure pour l’ouvrir en taille réelle"), `
      <div style="margin-bottom:10px">${segBtns("phFig", figOpts)}</div>${figBody}`)}
    <div class="grid g2">
      ${panel("Résumé par province", T("Cas confirmés cumulés à la fin de semaine, nouveaux cas 7 et 21 jours, aires avec au moins un cas, aires actives (42 jours), décès communautaires 7 jours"),
        table("ph-prov", prov, [{ k: "province_name", t: "Province" }, { k: "cum", t: "Cas cumulés", num: true }, { k: "new_7d", t: "Nouveaux 7 j", num: true }, { k: "new_21d", t: "Nouveaux 21 j", num: true }, { k: "areas", t: "Aires", num: true }, { k: "active", t: "Aires actives", num: true }, { k: "cd_7d", t: "Décès comm. 7 j", num: true }], { search: false, sort: "cum" }), { csv: "ph-prov" })}
      ${panel("Contrôle de qualité", T("Chiffres de contrôle du script : enregistrements, cas confirmés, cas rattachés à une aire GRID3"),
        table("ph-qc", [...(R.qc || []), { metric: "Facilities matched to GRID3 (manual coordinates)", value: C.facilities_ok }, { metric: "Facilities requiring review", value: C.facilities_review }, { metric: "Duplicate GRID3 name keys", value: C.grid3_dups }, { metric: "Rows with missing/unparseable date", value: C.n_bad_date }], [{ k: "metric", t: "Indicateur" }, { k: "value", t: "Valeur", num: true, v: x => nf(x.value, Number.isInteger(x.value) ? 0 : 1) }], { search: false, sort: null }), { csv: "ph-qc" })}
    </div>
    <div class="grid g2">
      ${panel("Jours depuis le dernier cas confirmé, par aire de santé", `${T("Classes")} : 0–7, 8–14, 15–28, 29–42, 42+ · ${nf(ds.length)} ${T("aires")}`,
        table("ph-ds", ds, [{ k: "province_name", t: "Province" }, { k: "zone_name", t: "Zone de santé" }, { k: "area_name", t: "Aire de santé" }, { k: "last_case_date", t: "Dernier cas", v: x => dfmt(x.last_case_date) }, { k: "days_since", t: "Jours", num: true, v: x => `<span class="ph-crit" style="background:${x.days_bin === "0–7" ? "#D73027" : x.days_bin === "8–14" ? "#F46D43" : x.days_bin === "15–28" ? "#FEE08B" : x.days_bin === "29–42" ? "#A6D96A" : "#1A9850"};color:${x.days_bin === "0–7" || x.days_bin === "42+" ? "#fff" : "#0f1720"}">${nf(x.days_since)}</span>`, sortv: x => x.days_since, csv: x => x.days_since }, { k: "days_bin", t: "Classe" }, { k: "cum_latest", t: "Cas cumulés", num: true }, { k: "new_7d", t: "Nouveaux 7 j", num: true }], { sort: "days_since", dir: 1, limit: 60, maxh: 520 }), { csv: "ph-ds" })}
      ${panel("Variation des cas confirmés par aire de santé", `${T("Semaine")} ${week} · ${T("variation absolue et relative (plafonnée à")} ${nf(pr.y_cap)} %)`,
        table("ph-ch", ch, [{ k: "province_name", t: "Province" }, { k: "zone_name", t: "Zone de santé" }, { k: "area_name", t: "Aire de santé" }, { k: "cum_prev", t: "Cumul précédent", num: true }, { k: "cum_latest", t: "Cumul actuel", num: true }, { k: "new_7d", t: "Nouveaux 7 j", num: true }, { k: "pct_chg", t: "Variation %", v: x => x.is_new ? T("nouvelle aire") : x.pct_chg === null || x.pct_chg === undefined ? "—" : `${x.pct_chg > 0 ? "+" : ""}${nf(x.pct_chg, 0)} %${x.is_capped ? " ▲" : ""}`, sortv: x => x.pct_plot, csv: x => x.pct_chg }], { sort: "new_7d", limit: 60, maxh: 520 }), { csv: "ph-ch" })}
    </div>
    ${um.length ? panel("Aires de santé non rattachées à GRID3", `${nf(um.length)} ${T("aires de la linelist sans correspondance dans les contours GRID3 (non cartographiées, mais comptées dans les tableaux)")} · ${nf(C.unmatched_cases)} ${T("cas confirmés")}`,
      table("ph-um", um, [{ k: "province_key", t: "Province" }, { k: "zone_key", t: "Zone de santé" }, { k: "area_key", t: "Aire de santé (clé)" }, { k: "totalcases", t: "Cas confirmés", num: true }], { sort: "totalcases", limit: 40 }), { csv: "ph-um" }) : ""}
    ${(R.facility_review || []).length ? panel("Formations sanitaires à vérifier (coordonnées manuelles)", T("Points de la liste des 25 structures tombant dans plusieurs aires GRID3 ou aucune"), table("ph-fr", R.facility_review, Object.keys(R.facility_review[0]).map(k => ({ k, t: k })), { limit: 40 }), { csv: "ph-fr" }) : ""}
    ${gsProse("Méthode (script R v4 de PATH, porté en Python sans ajout ni retrait)", [
      L2(`Semaine épidémiologique close le samedi (« as_of » = dernier samedi avant ou à la date du fichier ${esc(Dt.latest_in_linelist || "")}) ; comparaison avec la semaine précédente (${esc(Dt.d_prev || "")}). Cas confirmés = classification finale « ${esc(pr.confirmed_label || "Cas confirmé")} » ; les codes DHIS2 (CC, COM, DCD…) sont décodés en libellés avant le calcul, comme dans l’export nominal de PATH.`,
         `Epidemiological week ending on Saturday ("as_of" = last Saturday on or before the file date ${esc(Dt.latest_in_linelist || "")}); compared with the previous week (${esc(Dt.d_prev || "")}). Confirmed cases = final classification "${esc(pr.confirmed_label || "Cas confirmé")}"; DHIS2 codes (CC, COM, DCD…) are decoded to labels before the computation, as in PATH's named export.`),
      L2("Aires de santé rattachées aux contours GRID3 (config/grid3) par clé province / zone / aire normalisée (Latin-ASCII, minuscules), avec la table de correspondance manuelle et les 25 formations sanitaires géolocalisées du script ; les aires sans correspondance restent dans les tableaux mais pas sur les cartes.",
         "Health areas matched to GRID3 boundaries (config/grid3) by a normalised province / zone / area key (Latin-ASCII, lower case), with the script's manual crosswalk and 25 geolocated facilities; unmatched areas stay in the tables but not on the maps.")],
      [L2(`Inclusion : au moins 1 cas confirmé dans les ${nf(pr.baseline_days)} derniers jours.`, `Inclusion: at least 1 confirmed case in the last ${nf(pr.baseline_days)} days.`),
       L2(`Sustained : ${nf(pr.min_new_cases)} nouveaux cas ou plus par semaine, sur chacune des 2 dernières semaines.`, `Sustained: ${nf(pr.min_new_cases)}+ new cases per week in each of the last 2 weeks.`),
       L2(`15%+ increase : au moins ${nf(pr.min_new_cases)} nouveaux cas ET hausse de ${nf(pr.pct_increase)} % ou plus des cas cumulés sur 7 jours.`, `15%+ increase: at least ${nf(pr.min_new_cases)} new cases AND a ${nf(pr.pct_increase)}%+ increase in cumulative cases over 7 days.`),
       L2(`High burden : ${nf(pr.high_burden_cases)} cas confirmés cumulés ou plus.`, `High burden: ${nf(pr.high_burden_cases)}+ cumulative confirmed cases.`),
       L2(`Community deaths : au moins ${nf(pr.min_comm_deaths)} cas confirmé avec source d’alerte « Communauté » et nature d’alerte « Décès » dans les 7 derniers jours (approximation linelist).`, `Community deaths: at least ${nf(pr.min_comm_deaths)} confirmed case with alert source "Communauté" and alert nature "Décès" in the last 7 days (linelist proxy).`)],
      `<p class="small muted">${L2("Les figures (tableaux gt, nuages de points, cartes, cascades de laboratoire) et les exports QGIS sont régénérés à chaque actualisation dans reports/path_hotspots/&lt;semaine&gt;/ ; le script R d’origine est documenté dans docs/methodologie.md.", "Figures (gt tables, scatter plots, maps, lab cascades) and QGIS exports are regenerated at every update in reports/path_hotspots/&lt;week&gt;/; the original R script is documented in docs/methodologie.md.")}</p>`)}`;
  }
  function ringsView() {
    const R = ringData();
    if (!R) return `<div class="empty">${T("Analyse des anneaux indisponible : relancez l’analyse complète (Linelist et suivi des contacts).")}</div>`;
    const L2 = (fr, en) => lang === "en" ? en : fr;
    const F = R.fichiers || {}, base = F.base || "../reports/vaccination/", Sy = R.synthese || {}, Q = R.qualite || {};
    const A = (R.aires || []).filter(inProv), Rg = (R.anneaux || []).filter(inProv), Zs = (R.zones || []).filter(inProv);
    const aShown = S.rgPrio === "Toutes" ? A : S.rgPrio === "P1-P2" ? A.filter(a => a.priorite === "P1" || a.priorite === "P2") : A.filter(a => a.priorite === S.rgPrio);
    const rShown = S.rgStat === "tous" ? Rg : S.rgStat === "urgents" ? Rg.filter(r => r.statut.startsWith("Vacciner")) : S.rgStat === "rattrapage" ? Rg.filter(r => r.statut.startsWith("Rattrapage")) : Rg.filter(r => !r.statut.startsWith("Fermé"));
    const dl = (f, t, cls = "") => f ? `<a class="btn ${cls}" href="${base}${encodeURIComponent(f)}${VQ()}" download="${esc(f)}">⤓ ${T(t)}</a>` : "";
    const sp = n => nf(n);
    const cible = A.reduce((s, a) => s + (a.cible || 0), 0);
    const sel = A.find(a => `${a.zone_sante}|${a.aire_sante}` === S.rgSel) || A[0];
    return `
    <div class="flex" style="gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">${dl(F.pdf, "Plan opérationnel de vaccination (PDF)", "primary")}${dl(F.xlsx, "Plan et tableaux des anneaux (Excel)")}
      <span class="small muted">${L2(`Situation au ${dfmt(R.date)} · cas confirmés des ${nf(R.parametres?.anneau_historique_j)} derniers jours`, `Situation as of ${dfmt(R.date)} · confirmed cases from the last ${nf(R.parametres?.anneau_historique_j)} days`)}${F.confidentiel && !isPublic ? ` · ${L2("listes nominatives des contacts à vacciner (sur cet ordinateur seulement)", "named lists of contacts to vaccinate (on this computer only)")} : <code>outputs/confidentiel/${esc(F.confidentiel)}</code>` : ""}</span></div>
    <div class="grid g6">
      ${kpi("Anneaux à vacciner maintenant", nf(Rg.filter(r => r.statut.startsWith("Vacciner")).length), T("cas confirmé il y a 7 jours ou moins"), { color: "--critical" })}
      ${kpi("Anneaux actifs", nf(Rg.filter(r => !r.statut.startsWith("Fermé")).length), T("dont rattrapage (8–21 jours)"), { color: "--s1" })}
      ${kpi("Aires de santé en priorité 1", nf(A.filter(a => a.priorite === "P1").length), L2(`${nf(A.filter(a => a.priorite === "P2").length)} en priorité 2, sur ${nf(A.length)} aires actives (21 j)`, `${nf(A.filter(a => a.priorite === "P2").length)} in priority 2, out of ${nf(A.length)} active areas (21 d)`), { color: "--critical" })}
      ${kpi("Doses estimées", sp(A.reduce((s, a) => s + (a.doses || 0), 0)), L2(`dont ${sp(Rg.filter(r => r.statut.startsWith("Vacciner")).reduce((s, r) => s + (r.doses || 0), 0))} pour les anneaux urgents · cible + ${Math.round(100 * (R.parametres?.anneau_perte_doses ?? .1))} % de perte`, `incl. ${sp(Rg.filter(r => r.statut.startsWith("Vacciner")).reduce((s, r) => s + (r.doses || 0), 0))} for urgent rings · target + ${Math.round(100 * (R.parametres?.anneau_perte_doses ?? .1))}% wastage`), { color: "--s2" })}
      ${kpi("Population cible estimée", sp(cible), L2(`${sp(A.reduce((s, a) => s + (a.contacts_eligibles || 0), 0))} contacts vaccinables déjà listés`, `${sp(A.reduce((s, a) => s + (a.contacts_eligibles || 0), 0))} eligible contacts already listed`), { color: "--s2" })}
      ${kpi("Cas avec contacts listés", pc(Q.pct_cas_avec_contacts, 0), L2(`anneau type : ${nf(Q.taille_type)} personnes`, `typical ring: ${nf(Q.taille_type)} people`), { color: Q.pct_cas_avec_contacts < 50 ? "--critical" : "--good", cls: Q.pct_cas_avec_contacts < 50 ? "alert" : "" })}
    </div>
    <section class="prose-block" style="margin-top:14px"><h2>${T("Stratégie recommandée")}</h2><ul>${((lang === "en" && R.strategie_en) || R.strategie || []).map(x => `<li>${esc(x)}</li>`).join("")}</ul></section>
    <div class="grid g21">
      ${panel("Carte des priorités de vaccination", T("Zone de santé colorée selon l’aire de santé la plus prioritaire ; survolez pour le détail, cliquez pour filtrer les tableaux"), `<div id="c-rg-map"></div>`, { png: "carte_vaccination_anneaux" })}
      ${panel("Population cible par zone de santé", T("Somme des aires actives : anneaux classiques + anneaux géographiques"), hbars(Zs.map(z => ({ z: z.zone_sante, v: z.cible })), "z", "v", { limit: 15, color: "--s2" }), { png: "cible_vaccination_zones" })}
    </div>
    ${panel("Aires de santé à vacciner", T("Une ligne par aire de santé ayant au moins un cas confirmé en 21 jours ; stratégie : géographique si la moitié des cas ou plus n’ont aucun contact listé"), `
      <div style="margin-bottom:8px">${segBtns("rgPrio", [["P1-P2", "Priorités 1 et 2"], ["P1", "Priorité 1"], ["P2", "Priorité 2"], ["P3", "Priorité 3"], ["Toutes", "Toutes"]])}</div>
      ${table("rg-a", aShown, [
        { k: "priorite", t: "Priorité", v: x => rgPill(x.priorite), sortv: x => x.score }, { k: "score", t: "Score", num: true, d: 1 }, { k: "province", t: "Province" }, { k: "zone_sante", t: "Zone de santé" },
        { k: "aire_sante", t: "Aire de santé" }, { k: "cas_7j", t: "Cas 7 j", num: true }, { k: "cas_21j", t: "Cas 21 j", num: true }, { k: "jours_depuis_dernier", t: "Jours depuis le dernier cas", num: true },
        { k: "pct_sans_contact", t: "% cas sans contact listé", v: x => pc(x.pct_sans_contact, 0), sortv: x => x.pct_sans_contact }, { k: "deces_communaute", t: "Décès communautaires", num: true },
        { k: "contacts_eligibles", t: "Contacts vaccinables listés", num: true }, { k: "cible", t: "Population cible estimée", num: true }, { k: "doses", t: "Doses estimées", num: true }, { k: "strategie", t: "Stratégie", wrap: true },
        { k: "villages", t: "Villages / quartiers signalés", wrap: true }],
        { sort: "score", rowClick: true, rowKey: x => `${x.zone_sante}|${x.aire_sante}`, selected: x => `${x.zone_sante}|${x.aire_sante}` === S.rgSel, limit: 40 })}`, { csv: "rg-a" })}
    ${sel ? panel(`${esc(sel.aire_sante)} (${esc(sel.zone_sante)})${L2(" : pourquoi cette priorité", ": why this priority")}`, `${T("Score")} ${nf(sel.score, 1)} / 100 · ${rgPill(sel.priorite)}`, hbars(Object.entries(sel.parts || {}).map(([k, v]) => ({ k: T(k), v })), "k", "v", { d: 1, color: "--critical", limit: 10 })) : ""}
    ${panel("Anneaux classiques (cas avec contacts listés)", T("Anneaux fusionnés quand ils partagent des contacts ou une chaîne ; cible = contacts vaccinables + contacts de contacts estimés ; échéance = 7 jours après le dernier cas confirmé"), `
      <div style="margin-bottom:8px">${segBtns("rgStat", [["actifs", "Actifs"], ["urgents", "À vacciner maintenant"], ["rattrapage", "Rattrapage"], ["tous", "Tous, y compris fermés"]])}</div>
      ${table("rg-r", rShown, [
        { k: "priorite", t: "Priorité", v: x => rgPill(x.priorite), sortv: x => x.score }, { k: "score", t: "Score", num: true, d: 1 }, { k: "anneau", t: "Anneau" }, { k: "ids", t: "Cas index (identifiant, initiales)", wrap: true },
        { k: "zone_sante", t: "Zone de santé" }, { k: "aire_sante", t: "Aire de santé" }, { k: "dernier", t: "Dernier cas", v: x => dfmt(x.dernier), sortv: x => x.dernier }, { k: "jours", t: "Jours", num: true },
        { k: "eligibles", t: "Contacts vaccinables", num: true }, { k: "haut_risque", t: "Haut risque", num: true }, { k: "cas_secondaires", t: "Cas secondaires 21 j", num: true },
        { k: "cdc_estimes", t: "Contacts de contacts estimés", num: true }, { k: "cible", t: "Cible", num: true }, { k: "doses", t: "Doses", num: true }, { k: "type", t: "Type d’anneau", wrap: true },
        { k: "statut", t: "Statut", v: x => `<span class="badge ${x.statut.startsWith("Vacciner") ? "b-crit" : x.statut.startsWith("Rattrapage") ? "b-mod" : ""}">${esc(T(x.statut))}</span>`, csv: x => x.statut },
        { k: "echeance", t: "Échéance", v: x => dfmt(x.echeance) }], { sort: "score", limit: 40 })}`, { csv: "rg-r" })}
    ${panel("Synthèse par zone de santé", "", table("rg-z", Zs, [{ k: "province", t: "Province" }, { k: "zone_sante", t: "Zone de santé" }, { k: "aires", t: "Aires actives", num: true }, { k: "aires_p1", t: "Aires en priorité 1", num: true },
      { k: "cas_7j", t: "Cas 7 j", num: true }, { k: "cas_21j", t: "Cas 21 j", num: true }, { k: "anneaux", t: "Anneaux classiques", num: true }, { k: "anneaux_urgents", t: "À vacciner maintenant", num: true },
      { k: "cible", t: "Population cible estimée", num: true }], { sort: "aires_p1", search: false }), { csv: "rg-z" })}
    <section class="prose-block"><h2>${T("Qualité des données utilisées")}</h2><ul>
      <li>${L2("Cas confirmés des 42 derniers jours avec au moins un contact listé", "Confirmed cases from the last 42 days with at least one listed contact")} : <b>${pc(Q.pct_cas_avec_contacts, 1)}</b>${Q.pct_cas_connus_contacts !== null && Q.pct_cas_connus_contacts !== undefined ? ` ; ${L2("cas déjà connus comme contacts", "cases already known as contacts")} : <b>${pc(Q.pct_cas_connus_contacts, 1)}</b>` : ""}.</li>
      <li>${L2("Contacts listés par cas bien documenté (médiane)", "Listed contacts per well-documented case (median)")} : <b>${nf(Q.contacts_par_cas_median, 0)}</b> ; ${L2("anneau type (contacts + contacts de contacts)", "typical ring (contacts + contacts of contacts)")} : <b>${nf(Q.taille_type)}</b> ${L2("personnes", "people")}.</li>
      <li>${L2("Contacts avec date d’exposition connue", "Contacts with a known exposure date")} : <b>${pc(Q.pct_contacts_date_exposition, 1)}</b>.</li></ul></section>
    <section class="prose-block"><h2>${T("Méthodologie : plan mathématique et opérationnel")}</h2>${((lang === "en" && R.methodologie_en) || R.methodologie || []).map(([t, d]) => `<h3>${esc(t)}</h3><p>${esc(d)}</p>`).join("")}</section>`;
  }
  function ringsCharts() {
    const R = ringData(), box = $("#c-rg-map"); if (!R || !box) return;
    const rank = { P1: 4, P2: 3, P3: 2, Veille: 1 };
    const byZ = new Map();
    (R.aires || []).forEach(a => { const k = norm(a.zone_sante), o = byZ.get(k); if (!o || a.score > o.score) byZ.set(k, { ...a, n: (o?.n || 0) + 1, cible_z: (o?.cible_z || 0) + a.cible }); else { o.n++; o.cible_z += a.cible; } });
    const feats = (D.map_zones || []).filter(f => S.province === "Toutes" || norm(f.province) === norm(S.province));
    const z = f => byZ.get(norm(f.data_zone));
    Ch.choropleth(box, { features: feats, allFeatures: D.map_zones || feats, focus: true, focusIf: f => !!z(f), inset: true, countLabel: T("zones"),
      value: f => z(f) ? rank[z(f).priorite] : null, colorFn: (v, f) => z(f) ? RG_COL[z(f).priorite] : "#E9E6DF",
      insetProvinces: [...new Set(feats.filter(f => z(f)).map(f => f.province))], insetLabel: T("Province(s) concernée(s)"),
      legendTitle: T("Aire de santé la plus prioritaire de la zone"), legend: ["P1", "P2", "P3", "Veille"].map(p => ({ color: RG_COL[p], label: T(p === "Veille" ? "Veille" : "Priorité " + p.slice(1)), count: feats.filter(f => z(f)?.priorite === p).length })),
      labelIf: f => !!z(f) && (z(f).priorite === "P1" || z(f).priorite === "P2"), labelRank: f => z(f)?.score || 0, labelText: f => `${f.data_zone} · ${nf(z(f).cible_z)}`,
      tip: f => { const o = z(f); return `<b>${esc(f.data_zone)}</b>${o ? `<div class="row"><span>${T("Aire la plus prioritaire")}</span><b>${esc(o.aire_sante)} (${o.priorite})</b></div><div class="row"><span>${T("Aires actives")}</span><b>${nf(o.n)}</b></div><div class="row"><span>${T("Population cible estimée")}</span><b>${nf(o.cible_z)}</b></div>` : `<div class="small">${T("Aucune aire active")}</div>`}`; },
      onClick: f => { const o = z(f); if (o) { S.rgSel = `${o.zone_sante}|${o.aire_sante}`; render(); } }, unit: T("priorité") });
  }

  /* ---------------- Linelist lln : surveillance des alertes ---------------- */
  const LL = () => D.lln || {};
  const noLln = () => `<div class="empty">${T("Ajoutez le Linelist lln (export lln_mve_notifications) pour ces analyses.")}</div>`;
  const wkRows = (h, keys) => (h?.semaines || []).map((w, i) => { const o = { week: w }; keys.forEach(k => o[k] = (h.series?.[k] || [])[i] ?? 0); return o; });
  const wkLab = (v, r, tip) => tip ? `${T("Semaine du")} ${dfmt(v)}` : dshort(v);
  function alertsView() {
    const s = LL().surveillance; if (!s) return noLln();
    const val = (s.conclusion || []).find(x => x.conclusion === "Validee"), di = s.delai_investigation || {};
    const casc = s.cascade || [];
    return `
    <div class="grid g4">
      ${kpi("Alertes notifiées", nf(s.n_alertes), `${nf(s.n_alertes_21j)} ${T("sur les 21 derniers jours")}`)}
      ${kpi("Alertes validées", pc(val?.pct, 1), `${nf(val?.n)} ${T("alertes")}`)}
      ${kpi("Investiguées en ≤ 24 h", pc(di.pct_24h, 1), `${T("Délai médian")} ${nf(di.mediane, 1)} j · P90 ${nf(di.p90, 1)} j`, { color: di.pct_24h >= 80 ? "--s2" : "--critical" })}
      ${kpi("Commission PEC prévenue", pc(s.commission_pec_prevenue_pct, 1), `${T("Mobilisation sociale prévenue")} : ${pc(s.mobilisation_sociale_prevenue_pct, 1)}`)}
    </div>
    <div class="grid g2">
      ${panel("Alertes par semaine selon la conclusion", T("Validées, invalidées, en cours d’investigation"), `<div id="c-al-w"></div>`, { png: "alertes_conclusion" })}
      ${panel("Délai notification → investigation", T("Médiane hebdomadaire (jours) et part des alertes investiguées en ≤ 24 h"), `<div id="c-al-d"></div>`, { png: "alertes_delai" })}
    </div>
    <div class="grid g2">
      ${panel("Cascade alerte → prélèvement → résultat", T("Toutes les alertes du lln"), `<div class="hbars">${casc.map(c => `<div class="hbar"><span class="lbl">${esc(T(c.etape))}</span><span class="bar"><i style="width:${Math.max(1, c.pct_alertes || 0)}%;background:${col("--s1")}"></i></span><span class="val">${nf(c.n)} · ${pc(c.pct_alertes, 0)}</span></div>`).join("")}</div>`)}
      ${panel("Orientation initiale de l’alerte", T("Classification initiale à l’investigation"), table("al-or", s.orientation_initiale || [], [{ k: "orientation", t: "Orientation" }, { k: "n", t: "Alertes", num: true }, { k: "pct", t: "%", v: x => pc(x.pct, 1) }], { search: false }))}
    </div>
    ${panel("Performance de la surveillance par zone de santé", T("Validation, rapidité d’investigation, prélèvement et positivité (zones ≥ 20 alertes)"), table("al-z", (s.par_zone || []).filter(inProv), [{ k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" }, { k: "alertes", t: "Alertes", num: true }, { k: "alertes_21j", t: "21 derniers jours", num: true }, { k: "pct_validees", t: "% validées", v: x => pc(x.pct_validees, 0) }, { k: "pct_investiguees_24h", t: "% investiguées ≤ 24 h", v: x => pc(x.pct_investiguees_24h, 0) }, { k: "delai_investigation_median_j", t: "Délai médian (j)", num: true, d: 1 }, { k: "pct_validees_prelevees", t: "% validées prélevées", v: x => pc(x.pct_validees_prelevees, 0) }, { k: "positivite_pct", t: "Positivité", v: x => pc(x.positivite_pct, 0) }, { k: "pct_deces_parmi_alertes", t: "% alertes décès", v: x => pc(x.pct_deces_parmi_alertes, 0) }], { sort: "alertes_21j", dir: -1 }))}`;
  }
  function alertsCharts() {
    const s = LL().surveillance; if (!s) return;
    const keys = Object.keys(s.hebdo_conclusion?.series || {});
    const pal = { "Validee": "--s2", "Invalidee(Non validee)": "--st-done", "En cours d'investigation": "--s4", "Non Investiguee": "--critical", "Non renseigné": "--st-inc" };
    Ch.xy($("#c-al-w"), { data: wkRows(s.hebdo_conclusion, keys), x: "week", stacked: true, height: 260, xLabel: wkLab, xTitle: T("Semaine"), series: keys.map(k => ({ key: k, label: T(k), color: pal[k] || "--s7" })) });
    Ch.xy($("#c-al-d"), { data: (s.delai_investigation_hebdo || []).map(x => ({ week: x.semaine, med: x.mediane_j, p24: x.pct_24h })), x: "week", height: 260, xLabel: wkLab, xTitle: T("Semaine"), percent: true, hlines: [{ y: 80, color: "--muted", label: "80 %" }],
      series: [{ key: "p24", label: T("% investiguées ≤ 24 h"), color: "--s1", type: "line" }] });
  }

  /* ---------------- Décès communautaires et EDS ---------------- */
  function edsView() {
    const d = LL().deces_eds; if (!d) return noLln();
    const f = d.funerailles || {}, p = d.participation_funerailles || {};
    return `
    <div class="grid g4">
      ${kpi("Alertes décès", nf(d.alertes_deces), `${pc(d.pct_prelevees, 0)} ${T("prélevées")}`)}
      ${kpi("Positivité des décès testés", pc(d.positivite_deces_pct, 1), `${nf(d.alertes_deces_positives)} / ${nf(d.alertes_deces_testees)} · IC ${nf(d.positivite_deces_ic95?.[0], 0)}–${nf(d.positivite_deces_ic95?.[1], 0)} %`, { color: "--critical" })}
      ${kpi("Enterrements dignes et sécurisés (EDS)", pc(f.pct_eds, 0), `${nf(f.eds)} / ${nf(f.renseignees)} ${T("funérailles renseignées")}`, { color: f.pct_eds >= 90 ? "--s2" : "--critical" })}
      ${kpi("Participation aux funérailles", `RC ${nf(p.rapport_cotes, 2)}`, `${T("Confirmés")} ${pc(p.pct_confirmes, 0)} ${T("vs non-cas")} ${pc(p.pct_non_cas, 0)} · IC ${nf(p.ic95?.[0], 2)}–${nf(p.ic95?.[1], 2)}`)}
    </div>
    <div class="grid g2">
      ${panel("Alertes décès par semaine selon le résultat", T("Prélèvement post-mortem : positif, négatif ou sans résultat"), `<div id="c-eds-a"></div>`, { png: "alertes_deces" })}
      ${panel("Funérailles : EDS ou famille / communauté", T("Décès confirmés avec mode d’enterrement renseigné ; ligne : % EDS"), `<div id="c-eds-w"></div>`, { png: "eds_hebdo" })}
    </div>
    <div class="grid g3">
      ${panel("Lieu de décès des cas confirmés", T("Statut final"), table("eds-l", d.lieu_deces_confirmes || [], [{ k: "lieu", t: "Lieu" }, { k: "n", t: "Décès", num: true }, { k: "pct", t: "%", v: x => pc(x.pct, 1) }], { search: false }))}
      ${panel("Délais et mobilité des funérailles", "", `<div class="table-wrap"><table><tbody>
        <tr><td>${T("Délai décès → funérailles (médiane)")}</td><td class="num">${nf(f.delai_deces_funerailles?.mediane, 1)} j (P90 ${nf(f.delai_deces_funerailles?.p90, 1)} j)</td></tr>
        <tr><td>${T("Funérailles hors de la zone du décès")}</td><td class="num">${nf(f.funerailles_hors_zone_deces)} / ${nf(f.avec_zones)}</td></tr>
        <tr><td>${T("Corps touché aux funérailles (déclaré)")}</td><td class="num">${nf(f.corps_touche_funerailles)}</td></tr></tbody></table></div>`)}
      ${panel("Participation aux funérailles et infection", T("Tableau 2 × 2 chez les alertes testées"), `<div class="table-wrap"><table><thead><tr><th></th><th class="num">${T("Confirmés")}</th><th class="num">${T("Non-cas")}</th></tr></thead><tbody>
        <tr><td>${T("A participé")}</td><td class="num">${nf(p.confirmes_oui)}</td><td class="num">${nf(p.non_cas_oui)}</td></tr>
        <tr><td>${T("N’a pas participé")}</td><td class="num">${nf(p.confirmes_non)}</td><td class="num">${nf(p.non_cas_non)}</td></tr></tbody></table></div>
        <p class="small">${T("Rapport de cotes")} ${nf(p.rapport_cotes, 2)} [${nf(p.ic95?.[0], 2)}–${nf(p.ic95?.[1], 2)}] ; p ${p.p !== null && p.p < .001 ? "< 0,001" : "= " + nf(p.p, 3)}</p>`)}
    </div>
    ${panel("Décès et EDS par zone de santé", T("Zones avec au moins 10 alertes"), table("eds-z", (d.par_zone || []).filter(inProv), [{ k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" }, { k: "deces_confirmes", t: "Décès confirmés", num: true }, { k: "deces_domicile", t: "Dont à domicile", num: true }, { k: "funerailles_renseignees", t: "Funérailles renseignées", num: true }, { k: "pct_eds", t: "% EDS", v: x => pc(x.pct_eds, 0) }, { k: "alertes_deces", t: "Alertes décès", num: true }, { k: "alertes_deces_positives", t: "Positives", num: true }], { sort: "deces_confirmes", dir: -1 }))}`;
  }
  function edsCharts() {
    const d = LL().deces_eds; if (!d) return;
    const keys = Object.keys(d.hebdo_alertes_deces?.series || {});
    const pal = { "Positif": "--critical", "Négatif": "--st-done", "Sans résultat": "--st-inc" };
    Ch.xy($("#c-eds-a"), { data: wkRows(d.hebdo_alertes_deces, keys), x: "week", stacked: true, height: 260, xLabel: wkLab, xTitle: T("Semaine"), series: keys.map(k => ({ key: k, label: T(k), color: pal[k] || "--s7" })) });
    Ch.xy($("#c-eds-w"), { data: (d.hebdo_eds || []).map(x => ({ week: x.semaine, eds: x.eds, fam: x.famille })), x: "week", stacked: true, height: 260, xLabel: wkLab, xTitle: T("Semaine"),
      series: [{ key: "eds", label: T("Équipe d’enterrement (EDS)"), color: "--s1" }, { key: "fam", label: T("Famille / communauté"), color: "--critical" }] });
  }

  /* ---------------- Décès communautaires (SitRep d'abord, Linelist pour le cumul) ---------------- */
  const DC = () => D.deces_communautaires || null;
  const dcTerr = key => { const X = DC(); if (!X || !X.territoires) return null; if (X.territoires[key]) return X.territoires[key]; const k = Object.keys(X.territoires).find(n => norm(n) === norm(key)); return k ? X.territoires[k] : null; };
  const dcWin = (key, w) => { const t = dcTerr(key); return t && t.fenetres ? t.fenetres[w] || null : null; };
  const dcStatus = p => p === null || p === undefined ? "" : p >= 50 ? "crit" : p >= 30 ? "warn" : "good";
  const dcPts = v => v === null || v === undefined ? "—" : `<b style="color:${col(v > 0 ? "--critical" : v < 0 ? "--good" : "--muted")}">${v > 0 ? "+" : ""}${nf(v, 1)} pt</b>`;
  const dcGrow = (v, p) => p ? `<span class="delta ${v > p ? "bad" : v < p ? "good" : "flat"}">${v > p ? "▲" : v < p ? "▼" : "="} ${v - p > 0 ? "+" : ""}${nf(100 * (v - p) / p, 0)} %</span>` : "—";
  const DC_WIN = [["7", "7 jours"], ["14", "14 jours"], ["21", "21 jours"]];
  function decesComView() {
    const X = DC(); if (!X) return `<div class="empty">${T("Décès communautaires indisponibles : relancez l’analyse complète.")}</div>`;
    const key = S.province === "Toutes" ? "National" : S.province, Tt = dcTerr(key);
    if (!Tt) return `<div class="empty">${T("Aucun SitRep lu ne détaille cette province.")}</div>`;
    const F = Tt.fenetres || {}, L = Tt.linelist || {}, sr = X.sitrep || {}, lt = L.tout || {}, fs = F.sitrep || {};
    const w = S.dcWin, fw = F[w] || {};
    const kp = (lab, f) => kpi2(lab, pc(f.part, 0), { status: dcStatus(f.part), delta: { v: f.comm, p: f.comm_prec, better: "down" },
      note: `${nf(f.comm)} ${T("communautaires")} / ${nf(f.total)} ${T("décès confirmés")} · ${T("période précédente")} ${pc(f.part_prec, 0)} (${dcPts(f.var_part_pts)}) · ${nf(f.n_sitrep)} SitRep` });
    const rows = [
      { k: "7 jours", src: "SitRep", f: F["7"] }, { k: "14 jours", src: "SitRep", f: F["14"] }, { k: "21 jours", src: "SitRep", f: F["21"] },
      { k: "Depuis le premier SitRep lu", src: "SitRep", f: fs }, { k: "Depuis le début de l’épidémie", src: "Linelist DHIS2", f: lt }
    ].filter(r => r.f && (r.f.total || r.f.total === 0)).map(r => ({ ...r, ...r.f, periode: r.f.debut ? `${dshort(r.f.debut)} → ${dshort(r.f.fin)}` : "—" }));
    const provs = Object.values(X.territoires || {}).filter(t => t.niveau === "Province" && (S.province === "Toutes" || norm(t.territoire) === norm(S.province)))
      .map(t => ({ province: t.territoire, ...(t.fenetres?.[w] || {}) })).filter(r => r.total !== undefined);
    const zones = (X.zones?.[w] || []).filter(z => S.province === "Toutes" || norm(z.province) === norm(S.province));
    const seg = `<div class="seg" data-seg="dcWin">${DC_WIN.map(([v, t]) => `<button data-v="${v}" class="${S.dcWin === v ? "on" : ""}">${T(t)}</button>`).join("")}</div>`;
    const llRows = ["7", "14", "21", "tout"].map(k => L[k] ? { k: k === "tout" ? "Depuis le début de l’épidémie" : `${k} jours`, ...L[k] } : null).filter(Boolean);
    return `
    <div class="notice"><b>${T("Source")} :</b> ${T("SitRep de l’INSP")} n° ${esc(String(sr.premier_numero ?? "—"))} → ${esc(String(sr.numero ?? "—"))} (${dfmt(sr.premiere_date)} → ${dfmt(sr.date)}, ${nf(sr.n_sitrep)} ${T("SitRep lus sur")} ${nf(sr.jours_couverts)} ${T("jours")}). ${T("Quand un indicateur existe dans le SitRep et dans DHIS2, le SitRep fait foi ; la Linelist DHIS2 ne sert qu’au cumul depuis le début de l’épidémie et à la comparaison.")}${key !== "National" ? ` · ${T("Province")} : ${esc(key)}` : ""}</div>
    <div class="grid g4">
      ${kp("Part des décès communautaires (7 j)", F["7"] || {})}
      ${kp("Part des décès communautaires (14 j)", F["14"] || {})}
      ${kp("Part des décès communautaires (21 j)", F["21"] || {})}
      ${kpi2("Part des décès communautaires depuis le début", pc(lt.part, 0), { status: dcStatus(lt.part), note: `${nf(lt.comm)} ${T("hors CTE")} / ${nf(lt.total)} ${T("décès confirmés")} · ${T("Linelist DHIS2, lieu du décès")} · ${T("SitRep depuis le n°")} ${esc(String(sr.premier_numero ?? "—"))} : ${pc(fs.part, 0)}` })}
    </div>
    ${panel("Part et croissance des décès communautaires selon la fenêtre", T("Fenêtre terminée à la date du dernier SitRep lu ; période précédente = fenêtre de même longueur juste avant ; croissance = variation du nombre par rapport à la période précédente"),
      table("dc-win", rows, [{ k: "k", t: "Fenêtre" }, { k: "periode", t: "Période" }, { k: "src", t: "Source" }, { k: "comm", t: "Décès communautaires", num: true }, { k: "cte", t: "Intra-CTE", num: true }, { k: "total", t: "Total décès confirmés", num: true },
        { k: "part", t: "Part communautaire", v: x => `<b>${pc(x.part, 1)}</b>` }, { k: "part_prec", t: "Part période précédente", v: x => pc(x.part_prec, 1) }, { k: "var_part_pts", t: "Variation (points)", v: x => dcPts(x.var_part_pts) },
        { k: "var_comm_pct", t: "Croissance des décès communautaires", v: x => x.comm_prec === undefined ? "—" : dcGrow(x.comm, x.comm_prec), csv: x => x.var_comm_pct }, { k: "var_total_pct", t: "Croissance de tous les décès", v: x => x.total_prec === undefined ? "—" : dcGrow(x.total, x.total_prec), csv: x => x.var_total_pct },
        { k: "n_sitrep", t: "SitRep", num: true }], { search: false, sort: null }), { csv: "dc-win", help: true })}
    <div class="grid g2">
      ${panel("Décès confirmés par jour : communautaires et intra-CTE", T("SitRep de l’INSP (tableau 2, dernières 24 h) ; un jour sans barre = SitRep non disponible"), `<div id="c-dc-d"></div>`)}
      ${panel("Part des décès communautaires (7 jours glissants)", T("Décès communautaires / décès confirmés des 7 derniers jours de SitRep ; repère : 50 %"), `<div id="c-dc-p"></div>`)}
    </div>
    <div class="grid g2">
      ${panel("Par province", `${T("SitRep, fenêtre de")} ${T(DC_WIN.find(x => x[0] === w)[1])} · ${dshort(fw.debut)} → ${dshort(fw.fin)}`, table("dc-prov", provs, [{ k: "province", t: "Province" }, { k: "comm", t: "Communautaires", num: true }, { k: "cte", t: "Intra-CTE", num: true }, { k: "total", t: "Total", num: true }, { k: "part", t: "Part", v: x => pc(x.part, 0) }, { k: "part_prec", t: "Part précédente", v: x => pc(x.part_prec, 0) }, { k: "var_part_pts", t: "Variation", v: x => dcPts(x.var_part_pts) }, { k: "comm_prec", t: "Croissance", v: x => dcGrow(x.comm, x.comm_prec), csv: x => x.var_comm_pct }], { search: false, sort: "comm" }), { csv: "dc-prov", tools: seg })}
      ${panel("Par zone de santé", `${T("SitRep, fenêtre de")} ${T(DC_WIN.find(x => x[0] === w)[1])} · ${T("zones avec au moins un décès confirmé sur la fenêtre ou la précédente")}`, table("dc-zs", zones, [{ k: "zone_sante", t: "Zone de santé" }, { k: "province", t: "Province" }, { k: "comm", t: "Communautaires", num: true }, { k: "cte", t: "Intra-CTE", num: true }, { k: "total", t: "Total", num: true }, { k: "part", t: "Part", v: x => pc(x.part, 0) }, { k: "comm_prec", t: "Comm. précédente", num: true }, { k: "var_comm", t: "Écart", num: true, v: x => `<b style="color:${col(x.var_comm > 0 ? "--critical" : x.var_comm < 0 ? "--good" : "--muted")}">${x.var_comm > 0 ? "+" : ""}${nf(x.var_comm)}</b>` }], { sort: "comm", maxh: 460 }), { csv: "dc-zs" })}
    </div>
    <div class="grid g2">
      ${panel("Linelist DHIS2 : décès des cas confirmés par semaine selon le lieu", T("Hors CTE (communauté, autre structure, lieu non précisé) et au CTE, depuis le début de l’épidémie ; comparaison, en retard sur le SitRep"), `<div id="c-dc-w"></div>`)}
      ${panel("Linelist DHIS2 : mêmes fenêtres, pour comparaison", T("Lieu du décès des cas confirmés (lignes d’opérations) ; l’écart avec le SitRep mesure le retard de saisie"), table("dc-ll", llRows, [{ k: "k", t: "Fenêtre" }, { k: "comm", t: "Hors CTE", num: true }, { k: "cte", t: "Au CTE", num: true }, { k: "total", t: "Total", num: true }, { k: "part", t: "Part hors CTE", v: x => pc(x.part, 0) }, { k: "part_prec", t: "Part précédente", v: x => pc(x.part_prec, 0) }], { search: false, sort: null }) + (lt.total ? `<p class="small">${T("Depuis le début, hors CTE")} : ${nf(lt.communaute)} ${T("en communauté")}, ${nf(lt.structure)} ${T("dans une autre structure de santé")}, ${nf(lt.non_precise)} ${T("lieu non précisé")}.</p>` : ""))}
    </div>
    ${panel("Méthode", "", `<div class="method"><ul>${Object.values(X.definitions || {}).map(d => `<li>${T(d)}</li>`).join("")}</ul></div>`)}`;
  }
  function decesComCharts() {
    const X = DC(); if (!X) return;
    const key = S.province === "Toutes" ? "National" : S.province, Tt = dcTerr(key); if (!Tt) return;
    const sr = (Tt.serie_sitrep || []).map(r => ({ d: r.date, comm: r.comm, cte: r.cte, part7: r.part7, part: r.part }));
    const dl = (v, r, tip) => tip ? `${dfmt(v)} · SitRep n° ${(Tt.serie_sitrep || []).find(x => x.date === v)?.numero ?? ""}` : dshort(v);
    Ch.xy($("#c-dc-d"), { data: sr, x: "d", stacked: true, height: 260, xLabel: dl, xTitle: T("Jour"), series: [{ key: "comm", label: T("Décès communautaires"), color: "--critical" }, { key: "cte", label: T("Décès intra-CTE"), color: "--s1" }] });
    Ch.xy($("#c-dc-p"), { data: sr, x: "d", height: 260, percent: true, xLabel: dl, xTitle: T("Jour"), hlines: [{ y: 50, color: "--ink-2", dash: "5 4" }],
      series: [{ key: "part7", type: "line", label: T("Part communautaire, 7 jours glissants"), color: "--critical" }, { key: "part", type: "points", label: T("Part du jour"), color: "--s7" }] });
    const H = (Tt.hebdo_linelist || []).map(x => ({ week: x.semaine, hors: x.hors_cte, cte: x.cte }));
    Ch.xy($("#c-dc-w"), { data: H, x: "week", stacked: true, height: 260, xLabel: wkLab, xTitle: T("Semaine"), series: [{ key: "hors", label: T("Hors CTE"), color: "--critical" }, { key: "cte", label: T("Au CTE"), color: "--s1" }] });
  }

  /* ---------------- Symptômes et score clinique ---------------- */
  function clinicView() {
    const s = LL().symptomes; if (!s) return noLln();
    const m = s.score_clinique || {}, sig = s.signes || [];
    const orTxt = x => x.rapport_cotes === null || x.rapport_cotes === undefined ? "—" : `${nf(x.rapport_cotes, 2)} [${nf(x.ic95?.[0], 2)}–${nf(x.ic95?.[1], 2)}]`;
    return `
    <div class="grid g4">
      ${kpi("Alertes testées (confirmés + non-cas)", nf(s.n_testes), `${nf(s.n_confirmes)} ${T("confirmés")} · ${nf(s.n_non_cas)} ${T("non-cas")}`)}
      ${kpi("Score clinique : aire sous la courbe ROC", nf(m.auc_validation_croisee, 2), T("Régression logistique, validation croisée à 5 plis"))}
      ${kpi("Au seuil de sensibilité 90 %", `${T("Spécificité")} ${pc(m.seuil_sens90?.specificite, 0)}`, `${pc(m.seuil_sens90?.pct_alertes_au_dessus, 0)} ${T("des alertes au-dessus du seuil")}`)}
      ${kpi("Signes hémorragiques (confirmés)", pc(s.hemorragiques_pct_confirmes, 1), T("Fiche d’investigation"))}
    </div>
    <div class="notice"><b>${T("Lecture")} :</b> ${T("aucun symptôme isolé ne distingue bien un cas d’Ebola d’un non-cas : la définition de cas doit rester large (sensibilité), et le test de laboratoire reste indispensable. Les signes les plus discriminants (rapport de cotes élevé) peuvent servir à prioriser le prélèvement et l’isolement.")}</div>
    ${panel("Fréquence des symptômes : confirmés et non-cas", T("% des alertes testées présentant le signe"), `<div id="c-cl-sym"></div>`, { png: "symptomes_confirmes_noncas" })}
    ${panel("Valeur diagnostique de chaque symptôme", T("Sensibilité, spécificité, valeurs prédictives et rapport de cotes (IC 95 %, Woolf)"), table("cl-sig", sig, [{ k: "signe", t: "Symptôme" }, { k: "source", t: "Fiche" }, { k: "pct_confirmes", t: "% confirmés", v: x => pc(x.pct_confirmes, 0) }, { k: "pct_non_cas", t: "% non-cas", v: x => pc(x.pct_non_cas, 0) }, { k: "sensibilite", t: "Sensibilité", v: x => pc(x.sensibilite, 0) }, { k: "specificite", t: "Spécificité", v: x => pc(x.specificite, 0) }, { k: "vpp", t: "VPP", v: x => pc(x.vpp, 0) }, { k: "vpn", t: "VPN", v: x => pc(x.vpn, 0) }, { k: "rapport_cotes", t: "Rapport de cotes [IC 95 %]", v: orTxt }, { k: "renseigne", t: "Renseigné", num: true }], { sort: "rapport_cotes", dir: -1 }))}
    <div class="grid g2">
      ${panel("Nombre de symptômes et positivité", T("Fiche de notification"), `<div id="c-cl-n"></div>`, { png: "nombre_symptomes" })}
      ${panel("Température à l’investigation", T("Confirmés et non-cas"), `<div id="c-cl-t"></div>`, { png: "temperature" })}
    </div>
    <div class="grid g2">
      ${panel("Signes associés au décès (confirmés)", T("Létalité selon la présence du signe"), table("cl-dc", s.signes_deces || [], [{ k: "signe", t: "Signe" }, { k: "letalite_si_present", t: "Létalité si présent", v: x => pc(x.letalite_si_present, 0) }, { k: "letalite_si_absent", t: "si absent", v: x => pc(x.letalite_si_absent, 0) }, { k: "rapport_cotes", t: "Rapport de cotes [IC 95 %]", v: orTxt }, { k: "n", t: "n", num: true }], { search: false, sort: "rapport_cotes", dir: -1 }))}
      ${panel("Score clinique : coefficients", T("Rapports de cotes ajustés (régression logistique pénalisée L2, classes équilibrées)"), table("cl-lr", m.coefficients || [], [{ k: "variable", t: "Variable" }, { k: "rapport_cotes_ajuste", t: "RC ajusté", num: true, d: 2 }, { k: "coefficient", t: "Coefficient", num: true, d: 3 }], { search: false, sort: null, maxh: 420 }))}
    </div>`;
  }
  function clinicCharts() {
    const s = LL().symptomes; if (!s) return;
    const rows = (s.signes || []).filter(x => x.source === "Fiche de notification").sort((a, b) => (b.pct_confirmes || 0) - (a.pct_confirmes || 0)).slice(0, 16).map(x => ({ s: x.signe, c: x.pct_confirmes, n: x.pct_non_cas }));
    Ch.xy($("#c-cl-sym"), { data: rows, x: "s", height: 300, percent: true, xTitle: T("Symptôme"), xLabel: (v, r, tip) => tip ? v : (v.length > 12 ? v.slice(0, 11) + "…" : v), series: [{ key: "c", label: T("Confirmés"), color: "--critical" }, { key: "n", label: T("Non-cas"), color: "--st-done" }] });
    Ch.xy($("#c-cl-n"), { data: (s.nombre_symptomes || []).map(x => ({ k: x.n_symptomes, c: x.confirmes, n: x.non_cas, p: x.positivite_pct })), x: "k", height: 240, xTitle: T("Nombre de symptômes"), series: [{ key: "c", label: T("Confirmés"), color: "--critical" }, { key: "n", label: T("Non-cas"), color: "--st-done" }] });
    Ch.xy($("#c-cl-t"), { data: (s.temperature || []).map(x => ({ t: x.temperature + " °C", c: x.confirmes, n: x.non_cas })), x: "t", height: 240, xTitle: T("Température"), series: [{ key: "c", label: T("Confirmés"), color: "--critical" }, { key: "n", label: T("Non-cas"), color: "--st-done" }] });
  }

  /* ---------------- Laboratoire avancé ---------------- */
  function lab2View() {
    const l = LL().laboratoire; if (!l) return noLln();
    const ct = l.ct || {}, tr = l.tests_repetes || {};
    return `
    <div class="grid g4">
      ${kpi("Valeur Ct médiane (confirmés)", nf(ct.mediane, 1), `${nf(ct.n)} ${T("valeurs")} · IQR ${nf(ct.q1, 1)}–${nf(ct.q3, 1)}`)}
      ${kpi("Ct : décédés vs vivants", `${nf(ct.deces?.mediane, 1)} / ${nf(ct.vivants?.mediane, 1)}`, `Mann–Whitney p ${ct.p_mann_whitney !== null && ct.p_mann_whitney < .001 ? "< 0,001" : "= " + nf(ct.p_mann_whitney, 3)}`, { color: "--critical" })}
      ${kpi("Prélèvement → résultat (médiane)", nf((l.delais || [])[2]?.mediane, 1) + " j", `P90 ${nf((l.delais || [])[2]?.p90, 1)} j`)}
      ${kpi("Incidents majeurs de laboratoire", pc(l.incidents?.pct, 1), `${nf(l.incidents?.majeurs)} / ${nf(l.incidents?.renseignes)}`)}
    </div>
    <div class="notice"><b>${T("Lecture")} :</b> ${T("une valeur Ct basse signifie une charge virale élevée. La létalité est nettement plus forte quand le Ct est bas : le Ct au diagnostic est un signal de gravité utile pour la prise en charge.")}</div>
    <div class="grid g2">
      ${panel("Distribution des valeurs Ct (EBOV)", T("Cas confirmés ; 1 barre = 1 cycle"), `<div id="c-l2-ct"></div>`, { png: "ct_distribution" })}
      ${panel("Létalité selon la valeur Ct", T("IC de Wilson à 95 %"), `<div id="c-l2-cfr"></div>`, { png: "ct_letalite" })}
    </div>
    <div class="grid g2">
      ${panel("Ct selon le délai début des symptômes → prélèvement", T("Médiane et quartiles"), table("l2-dl", ct.selon_delai || [], [{ k: "delai", t: "Délai" }, { k: "n", t: "n", num: true }, { k: "mediane", t: "Ct médian", num: true, d: 1 }, { k: "q1", t: "Q1", num: true, d: 1 }, { k: "q3", t: "Q3", num: true, d: 1 }], { search: false, sort: null }))}
      ${panel("Délais du circuit de laboratoire", T("Jours (médiane, quartiles, P90)"), table("l2-del", l.delais || [], [{ k: "etape", t: "Étape" }, { k: "n", t: "n", num: true }, { k: "mediane", t: "Médiane", num: true, d: 1 }, { k: "q3", t: "Q3", num: true, d: 1 }, { k: "p90", t: "P90", num: true, d: 1 }, { k: "moyenne", t: "Moyenne", num: true, d: 2 }], { search: false, sort: null }))}
    </div>
    ${panel("Délai prélèvement → résultat par semaine", T("Médiane et 90e percentile"), `<div id="c-l2-w"></div>`, { png: "delai_labo_hebdo" })}
    <div class="grid g2">
      ${panel("Machines de diagnostic", T("Tests, positivité et taux d’invalides"), table("l2-m", l.machines || [], [{ k: "machine", t: "Machine" }, { k: "tests", t: "Tests", num: true }, { k: "positifs", t: "Positifs", num: true }, { k: "positivite_pct", t: "Positivité", v: x => pc(x.positivite_pct, 1) }, { k: "pct_invalides", t: "% invalides", v: x => pc(x.pct_invalides, 2) }], { search: false }))}
      ${panel("Types d’échantillons", T("Positivité ; prélèvements post-mortem"), table("l2-t", l.types || [], [{ k: "type", t: "Type" }, { k: "tests", t: "Tests", num: true }, { k: "positivite_pct", t: "Positivité", v: x => pc(x.positivite_pct, 1) }, { k: "dont_decedes_au_prelevement", t: "Décédés au prélèvement", num: true }], { search: false }))}
    </div>
    <div class="grid g2">
      ${panel("Rang du prélèvement", "", table("l2-r", l.rang_prelevement || [], [{ k: "rang", t: "Rang" }, { k: "n", t: "Prélèvements", num: true }], { search: false }))}
      ${panel("Tests répétés chez les confirmés", "", `<div class="table-wrap"><table><tbody>
        <tr><td>${T("Confirmés testés plusieurs fois")}</td><td class="num">${nf(tr.confirmes_plusieurs_tests)}</td></tr>
        <tr><td>${T("Positif puis négatif (négativation)")}</td><td class="num">${nf(tr.positif_puis_negatif)}</td></tr>
        <tr><td>${T("Délai confirmation → dernier test (médiane)")}</td><td class="num">${nf(tr.delai_confirmation_dernier_test?.mediane, 1)} j (IQR ${nf(tr.delai_confirmation_dernier_test?.q1, 0)}–${nf(tr.delai_confirmation_dernier_test?.q3, 0)})</td></tr></tbody></table></div>`)}
    </div>`;
  }
  function lab2Charts() {
    const l = LL().laboratoire; if (!l) return;
    const h = l.ct?.histogramme || [], s0 = l.ct?.histogramme_debut || 10;
    Ch.xy($("#c-l2-ct"), { data: h.map((v, i) => ({ ct: String(s0 + i), n: v })), x: "ct", height: 240, xTitle: "Ct", series: [{ key: "n", label: T("Confirmés"), color: "--s1" }] });
    Ch.xy($("#c-l2-cfr"), { data: (l.ct?.par_classe || []).map(x => ({ c: x.classe_ct, v: x.letalite_pct, lo: x.ic95?.[0], hi: x.ic95?.[1] })), x: "c", height: 240, percent: true, xTitle: T("Classe de Ct"), series: [{ key: "v", label: T("Létalité"), color: "--critical" }],
      bands: [{ lo: "lo", hi: "hi", color: "--critical", label: T("IC 95 %"), opacity: .15 }] });
    Ch.xy($("#c-l2-w"), { data: (l.delais_hebdo || []).map(x => ({ week: x.semaine, m: x.mediane_j, p: x.p90_j })), x: "week", height: 230, xLabel: wkLab, xTitle: T("Semaine"), series: [{ key: "m", label: T("Médiane (j)"), color: "--s1", type: "line" }, { key: "p", label: T("P90 (j)"), color: "--s4", type: "line", dash: "5 4" }] });
  }

  /* ---------------- Prise en charge, vaccination, expositions, agents de santé ---------------- */
  function pecView() {
    const p = LL().pec, v = LL().vaccination, e = LL().expositions, pr = LL().professions; if (!p) return noLln();
    const hc = pr?.agents_sante || {};
    return `
    <div class="grid g4">
      ${kpi("Confirmés admis en CTE", pc(p.pct_admis, 1), `${nf(p.admis)} / ${nf(p.confirmes)} · ${T("délai médian")} ${nf(p.delai_dds_admission?.mediane, 1)} j`)}
      ${kpi("Létalité au CTE (issues closes)", pc(p.letalite_cte_pct, 1), `${T("hors CTE")} : ${pc(p.letalite_hors_cte_pct, 1)}`, { color: "--critical" })}
      ${kpi("Évasions du CTE", nf(p.evades), pc(p.pct_evades, 1) + " " + T("des admis"))}
      ${kpi("Agents de santé confirmés", nf(hc.confirmes), `${pc(hc.pct_confirmes, 1)} ${T("des confirmés")} · ${T("létalité")} ${pc(hc.letalite_pct, 0)}`, { color: "--critical" })}
    </div>
    <div class="grid g2">
      ${panel("Modalités de sortie du CTE", T("Durée de séjour médiane par modalité"), table("pec-s", p.modalites_sortie || [], [{ k: "modalite", t: "Modalité" }, { k: "n", t: "Patients", num: true }, { k: "pct", t: "%", v: x => pc(x.pct, 1) }, { k: "los", t: "Séjour médian (j)", v: x => nf(x.duree_sejour?.mediane, 1) }], { search: false }))}
      ${panel("Provenance des patients admis", "", table("pec-p", p.provenance || [], [{ k: "provenance", t: "Provenance" }, { k: "n", t: "Patients", num: true }, { k: "pct", t: "%", v: x => pc(x.pct, 1) }], { search: false }))}
    </div>
    ${panel("Établissements de prise en charge", T("Admis, guéris, décès et évasions (20 premiers)"), table("pec-e", p.par_etablissement || [], [{ k: "etablissement", t: "Établissement" }, { k: "admis", t: "Admis", num: true }, { k: "gueris", t: "Guéris", num: true }, { k: "deces", t: "Décès", num: true }, { k: "evades", t: "Évadés", num: true }]))}
    <div class="grid g2">
      ${panel("Statut vaccinal (alertes testées)", esc(T(v?.note || "")), table("pec-v", v?.tableau || [], [{ k: "statut", t: "Statut vaccinal" }, { k: "testes", t: "Testés", num: true }, { k: "confirmes", t: "Confirmés", num: true }, { k: "positivite_pct", t: "Positivité", v: x => pc(x.positivite_pct, 1) }, { k: "letalite_pct", t: "Létalité (confirmés)", v: x => `${pc(x.letalite_pct, 1)} [${nf(x.letalite_ic95?.[0], 0)}–${nf(x.letalite_ic95?.[1], 0)}]` }], { search: false }) + `<p class="small">${T("Rapport de cotes de décès, vaccinés vs non vaccinés")} : ${nf(v?.rc_deces_vaccines_vs_non, 2)} [${nf(v?.ic95?.[0], 2)}–${nf(v?.ic95?.[1], 2)}]</p>`)}
      ${panel("Agents de santé confirmés par semaine", T("Profession « personnel de santé » ou position renseignée"), `<div id="c-pec-hcw"></div>`, { png: "agents_sante" })}
    </div>
    <div class="grid g2">
      ${panel("Expositions déclarées et positivité", T("Alertes testées : confirmés vs non-cas"), table("pec-x", e?.tableau || [], [{ k: "variable", t: "Exposition", wrap: true }, { k: "modalite", t: "Réponse" }, { k: "confirmes", t: "Confirmés", num: true }, { k: "non_cas", t: "Non-cas", num: true }, { k: "positivite_pct", t: "Positivité", v: x => pc(x.positivite_pct, 1) }], { search: false, limit: 40 }))}
      ${panel("Types de contact déclarés (confirmés)", `${T("Confirmés connus comme contacts")} : ${pc(e?.confirmes_contacts_connus_pct, 1)} · ${T("suivis")} : ${pc(e?.confirmes_contacts_suivis_pct, 1)}`, table("pec-tc", e?.types_contact || [], [{ k: "type", t: "Type de contact" }, { k: "n", t: "Confirmés", num: true }], { search: false }) + table("pec-lp", e?.lien_parente || [], [{ k: "lien", t: "Lien de parenté avec le cas source" }, { k: "n", t: "Confirmés", num: true }], { search: false }))}
    </div>
    ${panel("Cas confirmés par profession", T("Codes du lln ; les codes non documentés sont affichés tels quels"), table("pec-pr", pr?.tableau || [], [{ k: "profession", t: "Profession" }, { k: "confirmes", t: "Confirmés", num: true }, { k: "pct", t: "%", v: x => pc(x.pct, 1) }, { k: "deces", t: "Décès", num: true }, { k: "letalite_pct", t: "Létalité", v: x => pc(x.letalite_pct, 1) }, { k: "age_median", t: "Âge médian", num: true, d: 0 }], { search: false, limit: 30 }))}`;
  }
  function pecCharts() {
    const h = LL().professions?.agents_sante?.hebdo; if (!h) return;
    Ch.xy($("#c-pec-hcw"), { data: wkRows(h, ["n"]), x: "week", height: 240, xLabel: wkLab, xTitle: T("Semaine"), series: [{ key: "n", label: T("Agents de santé confirmés"), color: "--critical" }] });
  }

  /* ---------------- Linelist fusionnée ---------------- */
  function fusionView() {
    const F = D.fusion; if (!F) return `<div class="empty">${T("Un seul format de Linelist a été fourni : pas de fusion. Ajoutez l’export DHIS2 (format 1) et l’export lln (format 2).")}</div>`;
    const st = F.stats || {}, f = F.fichiers || {};
    const passes = Object.entries(st.passes || {}).map(([k, v]) => ({ passe: k, n: v, pct: st.format1 ? 100 * v / st.format1 : null }));
    const links = !isPublic && f.xlsx ? `<a class="btn" href="../outputs/confidentiel/${encodeURIComponent(f.xlsx)}" download>⤓ ${T("Linelist fusionnée (Excel)")}</a> <a class="btn" href="../outputs/confidentiel/${encodeURIComponent(f.csv)}" download>⤓ CSV</a>` : "";
    return `
    <div class="grid g4">
      ${kpi("Format 1 (Linelist DHIS2)", nf(st.format1), T("lignes après dédoublonnage"))}
      ${kpi("Format 2 (lln)", nf(st.lln), T("alertes après dédoublonnage par EPID"))}
      ${kpi("Lignes appariées", nf(st.apparies), pc(st.format1 ? 100 * st.apparies / st.format1 : null, 1) + " " + T("du format 1"), { color: "--s2" })}
      ${kpi("Ajoutées depuis le lln", nf(st.lln_seul), `${nf(st.format1_seul)} ${T("seulement dans le format 1")}`)}
    </div>
    <div class="notice"><b>${T("Principe")} :</b> ${T("les identifiants du format 1 sont conservés ; une case vide du format 1 est complétée par le lln apparié (jamais l’inverse) ; les alertes présentes seulement dans le lln sont ajoutées. Le fichier fusionné garde les valeurs d’origine (dates en vraies dates, nombres en nombres) ; les colonnes calculées par l’outil sont préfixées « calc_ ». Il contient des noms : il est enregistré dans outputs/confidentiel.")} ${links}</div>
    <div class="grid g2">
      ${panel("Passes d’appariement", T("Chaque passe ne travaille que sur les lignes encore libres, avec des clés uniques des deux côtés"), table("fu-p", passes, [{ k: "passe", t: "Passe" }, { k: "n", t: "Lignes appariées", num: true }, { k: "pct", t: "% du format 1", v: x => pc(x.pct, 1) }], { search: false, sort: null }))}
      ${panel("Origine des lignes de la Linelist fusionnée", "", table("fu-o", F.origine || [], [{ k: "origine", t: "Origine" }, { k: "count", t: "Lignes", num: true }], { search: false }))}
    </div>
    ${panel("Dictionnaire des variables", T("Colonnes du fichier fusionné, source et taux de remplissage"), table("fu-d", F.dictionnaire || [], [{ k: "colonne", t: "Colonne" }, { k: "source", t: "Source" }, { k: "renseignee_pct", t: "Renseignée", v: x => pc(x.renseignee_pct, 1), sortv: x => x.renseignee_pct }], { limit: 250, maxh: 520 }))}`;
  }

  /* ---------------- Conversion contacts -> cas par génération (suivi des contacts) ---------------- */
  function genPanel() {
    const g = D.generations; if (!g || !(g.tableau || []).length) return "";
    const rows = [...g.tableau, ...(g.total ? [g.total] : [])];
    const tot = g.total || {};
    const g2 = g.tableau.filter(x => x.generation >= 2).reduce((a, x) => ({ p: a.p + (x.personnes || 0), k: a.k + (x.devenus_cas || 0) }), { p: 0, k: 0 });
    return `<div class="grid ${g.recycles ? "g5" : "g4"}">
      ${kpi("Contacts devenus cas confirmés", nf(tot.devenus_cas), `${pc(tot.pct, 2)} ${T("des personnes listées")} (${nf(tot.personnes)}) · ${nf(tot.devenus_verifies)} ${T("vérifiés Linelist")}, ${nf(tot.devenus_declares)} ${T("déclarés au suivi")}`, { color: "--st-conf" })}
      ${kpi("Contacts des cas index devenus cas (G1)", pc(g.tableau[0]?.pct, 2), `${nf(g.tableau[0]?.devenus_cas)} / ${nf(g.tableau[0]?.personnes)} ${T("personnes")}`, { color: "--s2" })}
      ${kpi("Contacts de contacts devenus cas (G2 et plus)", nf(g2.k), `${pc(g2.p ? 100 * g2.k / g2.p : null, 2)} ${T("de")} ${nf(g2.p)} ${T("personnes listées")}`, { color: "--critical" })}
      ${kpi("Devenus cas ayant leurs contacts listés", pc(tot.pct_devenus_cas_avec_liste, 0), `${nf(tot.devenus_cas_avec_liste)} ${T("cas devenus à leur tour cas index")}`, { color: "--s7" })}
      ${g.recycles ? kpi("Contacts recyclés devenus cas", nf(g.recycles.devenus_cas), `${pc(g.recycles.pct, 2)} ${T("de")} ${nf(g.recycles.personnes)} ${T("contacts recyclés (remis en suivi après une nouvelle exposition)")}`, { color: "--warn" }) : ""}
    </div>` + panel("Contacts devenus cas confirmés par génération", `${T("G1 = contacts des cas index ; G2 = contacts de contacts devenus cas ; etc.")} ${esc(T(g.methode || ""))}`,
      `<div id="c-gen"></div><div>${table("gen", rows, [{ k: "generation", t: "Génération", v: x => x.generation ? "G" + x.generation : T("Total") }, { k: "libelle", t: "Description", wrap: true, v: x => esc(T(x.libelle)) }, { k: "listes", t: "Listes de contacts", num: true }, { k: "personnes", t: "Personnes listées", num: true }, { k: "devenus_cas", t: "Devenues cas confirmés", num: true }, { k: "devenus_verifies", t: "dont vérifiés Linelist", num: true }, { k: "pct", t: "% devenus cas [IC 95 %]", v: x => `<b>${pc(x.pct, 2)}</b> [${nf(x.ic95?.[0], 2)}–${nf(x.ic95?.[1], 2)}]` }, { k: "pct_lignes", t: "% par ligne de contact", v: x => pc(x.pct_lignes, 2) }, { k: "pct_devenus_cas_avec_liste", t: "Devenus cas ayant leurs propres contacts listés", v: x => `${nf(x.devenus_cas_avec_liste)} (${pc(x.pct_devenus_cas_avec_liste, 0)})` }], { search: false, sort: null })}</div>
      <div class="notice small">${T("Un contact devenu cas dont les propres contacts ne sont pas listés interrompt la chaîne de suivi : la part « ayant leurs propres contacts listés » doit tendre vers 100 %.")}</div>`, { png: "conversion_generations" })
      + ((g.g2_geo || []).length ? panel("Contacts de contacts devenus cas confirmés, par aire de santé", T("Contacts listés autour d’un contact devenu cas (G2 et plus) et devenus à leur tour cas confirmés"),
        table("gen-geo", g.g2_geo.filter(x => S.province === "Toutes" || x.province === S.province), [{ k: "province", t: "Province" }, { k: "zone_sante", t: "Zone de santé" }, { k: "aire_sante", t: "Aire de santé" }, { k: "personnes", t: "Personnes listées", num: true }, { k: "devenus_cas", t: "Devenues cas confirmés", num: true }, { k: "pct", t: "%", v: x => pc(x.pct, 1), sortv: x => x.pct }], { search: true, sort: "devenus_cas" }), { csv: "contacts_de_contacts_geo" }) : "");
  }
  function genChart() {
    const g = D.generations; const el = $("#c-gen"); if (!g || !el) return;
    Ch.xy(el, { data: g.tableau.map(x => ({ g: "G" + x.generation, p: x.pct, lo: x.ic95?.[0], hi: x.ic95?.[1] })), x: "g", height: 220, xTitle: T("Génération"), yFmt: v => nf(v, 1) + " %", series: [{ key: "p", label: T("% devenus cas (IC 95 % dans le tableau)"), color: "--critical" }] });
  }

  /* ---------------- Outils génériques de chaque panneau : Tableau, CSV, PNG ---------------- */
  function enhancePanels() {
    $$("#content .panel").forEach((p, i) => {
      if (p.dataset.enh) return; p.dataset.enh = "1";
      /* panneau de texte seul (méthode, règles, limites…) : titre puis texte, comme les autres textes explicatifs */
      const body = [...p.children].filter(c => !c.classList.contains("panel-head"));
      const ttl = (p.querySelector(".panel-head h2")?.textContent || "").trim();
      if (body.length && !p.closest(".maps-grid") && /^(Méthode|Méthodologie|Methodology|Method|Limites|Limits|Limitations|Lecture|Reading|Interprétation|Interpretation|Règles|Rules|Définitions|Definitions|Comment lire|How to read|Hypothèses|Assumptions|Sources|Notes|À propos|About|Conditions|Terms|Glossaire|Glossary|Principe|Démarche)/i.test(ttl) && !p.querySelector("table,svg,canvas,img,.kpi,.chart,input,select,textarea,button:not(.btn.sm),.hbars,.stackbar,[id^='c-']")
          && body.reduce((n, c) => n + (c.textContent || "").trim().length, 0) > 160) { p.classList.add("prose-panel"); body.forEach(c => c.classList.add("prose-body")); }
      const tools = p.querySelector(".panel-tools"); if (!tools) return;
      const charts = [...p.querySelectorAll(".chart")].filter(c => c.__tbl);
      const hasTable = !!p.querySelector("table"), hasSvg = !!p.querySelector("svg");
      let html = "";
      if (charts.length) html += `<button class="btn sm" data-tbl-toggle title="${T("Afficher les données du graphique")}">▦ ${T("Tableau")}</button>`;
      if (!tools.querySelector("[data-csv]") && (charts.length || hasTable)) html += `<button class="btn sm" data-csv-any title="${T("Exporter CSV")}">⤓ CSV</button>`;
      if (!tools.querySelector("[data-png]") && (hasSvg || hasTable)) html += `<button class="btn sm" data-png-any title="${T("Télécharger PNG")}">⤓ PNG</button>`;
      tools.insertAdjacentHTML("beforeend", html);
    });
  }
  function panelTables(p) {
    const out = [];
    [...p.querySelectorAll(".chart")].filter(c => c.__tbl).forEach((c, i) => { const cap = c.closest(".panel")?.querySelector(".panel-head h2")?.textContent || ""; out.push({ title: cap + (i ? ` (${i + 1})` : ""), cols: c.__tbl.cols, rows: c.__tbl.rows }); });
    if (!out.length) p.querySelectorAll("table").forEach((tb, i) => { const rows = [...tb.querySelectorAll("tr")].map(tr => [...tr.children].map(td => td.textContent.replace(/\s+/g, " ").trim())); if (rows.length) out.push({ title: (p.querySelector(".panel-head h2")?.textContent || "") + (i ? ` (${i + 1})` : ""), cols: rows[0], rows: rows.slice(1) }); });
    return out;
  }
  function panelCSV(p) {
    const tabs = panelTables(p); if (!tabs.length) return;
    const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = tabs.flatMap((t, i) => [...(tabs.length > 1 ? [q(t.title)] : []), t.cols.map(q).join(";"), ...t.rows.map(r => r.map(v => typeof v === "number" ? String(v).replace(".", ",") : q(v)).join(";")), ""]);
    const name = (p.querySelector(".panel-head h2")?.textContent || "tableau").replace(/[^\w\-]+/g, "_");
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name + "_" + (D.meta.cutoff || "") + ".csv"; a.click();
  }
  function toggleDataView(p) {
    const ex = p.querySelector(".data-view"); if (ex) { ex.remove(); return; }
    const tabs = panelTables(p);
    const h = tabs.map(t => `<div class="table-wrap" style="max-height:360px"><table><thead><tr>${t.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(v => `<td class="${typeof v === "number" ? "num" : ""}">${typeof v === "number" ? nf(v, 3) : esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`).join("");
    p.querySelector(".panel-head").insertAdjacentHTML("afterend", `<div class="data-view">${h}</div>`);
  }

  /* ---------------- Cartes pour rapport (PNG A4, commentaire scientifique) ---------------- */
  let MAPSET = null;
  const capHtml = t => esc(t || "").replace(/&lt;(\/?)b&gt;/g, "<$1b>");
  function mapsView() {
    const set = PER ? (MAPSET || D.cartes || null) : (D.cartes || null);
    const L = D.livrables || {}, lb = L.base || "../reports/";
    const dl = (L.rapport || L.presentation || L.synthese) ? panel("Rapport national, présentation et synthèse par zone", PER && !isPublic ? `${T("Produits automatiquement pour la période du")} ${dfmt(PER.debut)} ${T("au")} ${dfmt(PER.fin)} ${T("à partir des données arrêtées à cette date")}` : T("Produits automatiquement à chaque exécution, à partir des dernières données chargées"), `<div class="flex" style="gap:10px;flex-wrap:wrap">
      ${menuRapport([[L.rapport, "pdf", "Rapport épidémiologique national", "PDF"], [L.presentation, "pptx", "Présentation de la riposte", "PowerPoint"], [L.synthese, "xlsx", "Synthèse par zone de santé", "Excel"]]
        .map(([f, fmt, t, sous]) => f ? { href: `${lb}${encodeURIComponent(f)}${VQ()}`, nom: f, fmt, titre: T(t), sous: T(sous) } : null), "Télécharger le rapport", { cls: "gauche" })}</div>
      <p class="small muted" style="margin-top:8px">${T("Question opérationnelle de la présentation")} : ${esc(T(L.question || ""))}</p>`) : "";
    const intro = dl + `<div class="notice">${T("Cartes thématiques prêtes pour les rapports et présentations : titre, cadre, flèche du nord, échelle en km, légende avec bornes et effectifs par classe, limites de province, source, projection (Mercator, WGS 84) et date ; chacune est accompagnée d’un commentaire (méthode, résultats, limites) à reprendre dans le rapport.")} ${T("Fichiers PNG haute définition (A4 paysage) dans le dossier reports du projet.")}</div>`;
    if (PER && !set && isPublic) return `${intro}<div class="notice">${T("Sur le site public, les cartes sont publiées pour la situation complète : revenez à « Tout » dans la période d’analyse.")}</div>`;
    if (PER && !set) return `${intro}${panel("Cartes de la période", `${dfmt(PER.debut)} → ${dfmt(PER.fin)}`, `<div class="flex"><button class="btn primary" type="button" data-maps-run ${SERVED_P ? "" : "disabled"}>${T("Produire les cartes de cette période")}</button><span class="muted small" id="maps-state">${T("Environ 15 secondes.")}</span></div>`)}`;
    if (!set || !(set.cartes || []).length) return `${intro}<div class="empty">${T("Aucune carte produite : relancez l’analyse complète.")}</div>`;
    const base = set.base || `../reports/${encodeURIComponent(set.dossier)}/`;
    return `${intro}<div class="maps-grid">${set.cartes.map((c, i) => `
      <section class="panel map-card"><div class="panel-head"><div><div class="eyebrow">${T("Carte")} ${i + 1}</div><h2>${esc(T(c.titre))}</h2></div>
        <div class="panel-tools"><button class="btn sm" type="button" data-map-png="${i}" data-map-file="${esc(c.fichier)}" title="${T("Carte et commentaire dans une seule image")}">⤓ PNG</button><a class="btn sm" href="${base}${encodeURIComponent(c.fichier)}${VQ()}" target="_blank" rel="noopener">${T("Ouvrir")}</a><button class="btn sm" type="button" data-copy-cap="${i}">${T("Copier le commentaire")}</button></div></div>
        <a href="${base}${encodeURIComponent(c.fichier)}${VQ()}" target="_blank" rel="noopener"><img class="map-img" src="${base}${encodeURIComponent(c.fichier)}${VQ()}" alt="${esc(c.titre)}" loading="lazy"></a>
        <p class="map-cap" id="map-cap-${i}">${capHtml(c.commentaire)}</p></section>`).join("")}</div>`;
  }
  async function mapsRun() {
    const st = $("#maps-state"); if (st) st.textContent = T("Production des cartes…");
    try {
      const r = await fetch("/api/cartes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ debut: PER.debut, fin: PER.fin }) });
      const j = await r.json();
      if (!j.ok) { if (st) st.textContent = j.error || T("Erreur"); return; }
      MAPSET = { dossier: j.dossier, cartes: j.cartes }; render();
    } catch (e) { if (st) st.textContent = T("Serveur local injoignable : lancez 00_INTERFACE."); }
  }
  document.addEventListener("click", e => {
    if (e.target.closest("[data-maps-run]")) { mapsRun(); return; }
    const mp = e.target.closest("[data-map-png]");
    if (mp) { const card = mp.closest(".map-card"); const img = card && card.querySelector("img.map-img"); if (img) { img.loading = "eager"; Ch.mapCaptionPNG(img, $("#map-cap-" + mp.dataset.mapPng), mp.dataset.mapFile).catch(() => {}); } return; }
    const cp = e.target.closest("[data-copy-cap]");
    if (cp) { const el = $("#map-cap-" + cp.dataset.copyCap); if (el && navigator.clipboard) navigator.clipboard.writeText(el.innerText).then(() => { cp.textContent = "✓ " + T("Copié"); }); }
  });

  /* ================= PILOTAGE STRATÉGIQUE (décideurs) =================
     Cinq questions, une page : progression, foyers, détection / isolement, efficacité de la riposte, décisions du jour.
     Indicateurs observés (comptés) et estimés (modèles) séparés ; chaque proportion avec son numérateur / dénominateur. */
  const PIL = () => D.pilotage || null;
  const pilKey = () => `hub-pil-${D.meta.cutoff}-${S.pilT}`;
  function pilSaved() { try { return JSON.parse(localStorage.getItem(pilKey()) || "{}"); } catch (e) { return {}; } }
  function pilSave(o) { try { localStorage.setItem(pilKey(), JSON.stringify(o)); } catch (e) { /* stockage indisponible */ } }
  const pilTrend = (v, p, bad = "up") => {
    if (v === null || v === undefined || p === null || p === undefined) return "";
    const d = v - p; if (Math.abs(d) < 1e-9) return `<span class="pil-tr flat">= ${T("stable")}</span>`;
    const up = d > 0, worse = bad === "up" ? up : !up;
    return `<span class="pil-tr ${worse ? "worse" : "better"}">${up ? "▲" : "▼"} ${up ? "+" : "−"}${nf(Math.abs(d), Math.abs(d) < 10 && d % 1 ? 1 : 0)}</span>`;
  };
  const pilFrac = (o, d = 0) => o && o.den ? `${nf(o.num)} / ${nf(o.den)}` : "";
  function pilCard(label, value, note, o = {}) {
    if (o.delta || o.target || o.spark || o.status) return kpi2(label, value, { ...o, note });
    return `<div class="kpi pil-kpi ${o.cls || ""}"><div class="label">${o.color ? `<i class="dot" style="background:${col(o.color)}"></i>` : ""}${T(label)}${o.estim ? ` <span class="pil-est">${T("Estimation")}</span>` : ""}</div>
      <div class="value">${value}</div><div class="note">${note || ""}</div></div>`;
  }
  const PIL_ZLBL = { "Rouge": "Foyer actif avec signal d’aggravation", "Orange": "Cas récents (≤ 21 j)", "Jaune": "Sous surveillance (22–42 j sans cas)", "Verte": "Plus de 42 j sans cas", "Non touchée": "Non touchée" };
  // territoire choisi : province, puis zone de santé, puis aire de santé (seulement celles ayant eu un cas confirmé)
  function pilSel(P) {
    const A = P.arbre || {};
    if (S._pilGP !== S.province) {   // le filtre Province de l'en-tête pilote aussi ce menu
      S._pilGP = S.province;
      const gp = S.province && S.province !== "Toutes" ? S.province : "National";
      if (gp !== S.pilT && (P.territoires[gp] || gp === "National")) { S.pilT = gp; S.pilZ = ""; S.pilA = ""; }
    }
    if (!P.territoires[S.pilT]) S.pilT = "National";
    const zs = S.pilT !== "National" ? Object.keys(A[S.pilT] || {}) : [];
    if (!zs.includes(S.pilZ)) S.pilZ = "";
    const as = S.pilZ ? (A[S.pilT][S.pilZ] || []) : [];
    if (!as.includes(S.pilA)) S.pilA = "";
    const key = S.pilA ? `A:${S.pilT}|${S.pilZ}|${S.pilA}` : S.pilZ ? `Z:${S.pilT}|${S.pilZ}` : S.pilT;
    return { key: P.territoires[key] ? key : S.pilT, zs, as };
  }

  /* ---- Tendances des cas confirmés et décès (format SGI-MVE17) : barres empilées jointives (décès en bas, vivants au-dessus,
     contour noir) et létalité hebdomadaire en pointillés sur un second axe (0–100 %) ; tend = {w0, v[], d[]} (semaines du lundi) */
  const isoWk = s => { const d = new Date(s + "T00:00:00Z"), th = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 3 - (d.getUTCDay() + 6) % 7)), y = th.getUTCFullYear();
    return [y, Math.ceil(((th - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)]; };
  function tendChart(box, tend) {
    const NS = "http://www.w3.org/2000/svg";
    const el = (tag, a, par) => { const e = document.createElementNS(NS, tag); for (const k in a) if (a[k] !== null && a[k] !== undefined) e.setAttribute(k, a[k]); if (par) par.appendChild(e); return e; };
    const draw = () => {
      box.innerHTML = "";
      const n = tend.v.length, weeks = tend.v.map((_, i) => addDays(tend.w0, 7 * i)), tot = tend.v.map((v, i) => v + tend.d[i]);
      const W = Math.max(360, box.clientWidth || 900), H = 380, m = { l: 58, r: 64, t: 34, b: 62 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
      const nice = v => { if (v < 10) return Math.max(1, Math.ceil(v)); const p = Math.pow(10, Math.floor(Math.log10(v))), q = v / p; return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(k => q <= k) * p; };
      const mx = 4 * nice(Math.max(1, ...tot) * 1.08 / 4);   // 4 intervalles de valeur entière
      const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": T("Tendances des cas confirmés et décès") }, box);
      const Y = v => m.t + ph - ph * v / mx, Y2 = p => m.t + ph - ph * p / 100, slot = pw / n, X = i => m.l + i * slot;
      const step = Math.max(1, Math.ceil(n / Math.floor(pw / 44)));
      for (let k = 0; k <= 4; k++) {
        el("line", { x1: m.l, x2: W - m.r, y1: Y(mx * k / 4), y2: Y(mx * k / 4), class: "td-grid" }, svg);
        el("text", { x: m.l - 7, y: Y(mx * k / 4) + 4, "text-anchor": "end", class: "td-n" }, svg).textContent = nf(mx * k / 4);
        el("text", { x: W - m.r + 9, y: Y2(25 * k) + 4, class: "td-ax2" }, svg).textContent = 25 * k + "%";
      }
      weeks.forEach((w, i) => { if (i % step) return; const cx = X(i) + slot / 2, [y, k] = isoWk(w);
        el("line", { x1: cx, x2: cx, y1: m.t, y2: m.t + ph, class: "td-grid" }, svg);
        el("text", { x: cx, y: m.t + ph + 15, "text-anchor": "middle", class: "td-n" }, svg).textContent = k;
        el("text", { x: cx, y: m.t + ph + 28, "text-anchor": "middle", class: "td-n" }, svg).textContent = y; });
      weeks.forEach((w, i) => {
        const d = tend.d[i], v = tend.v[i], t = tot[i], [y, k] = isoWk(w);
        const hit = el("rect", { x: X(i), y: m.t, width: slot, height: ph, fill: "transparent" }, svg);
        if (d) el("rect", { x: X(i), y: Y(d), width: slot, height: Y(0) - Y(d), class: "td-d" }, svg);
        if (v) el("rect", { x: X(i), y: Y(d + v), width: slot, height: Y(d) - Y(d + v), class: "td-v" }, svg);
        hit.addEventListener("mousemove", ev => Ch.showTip(`<b>${T("Semaine")} ${k} (${y})</b><br>${T("du")} ${dfmt(w)} ${T("au")} ${dfmt(addDays(w, 6))}<br>${T("Vivants")} : ${nf(v)}<br>${T("Décédés")} : ${nf(d)}<br>${T("Total")} : ${nf(t)}<br>${T("Létalité")} : ${t ? nf(100 * d / t) + " %" : "—"}`, ev));
        hit.addEventListener("mouseleave", Ch.hideTip);
      });
      el("line", { x1: m.l, x2: m.l, y1: m.t, y2: m.t + ph, class: "td-axis" }, svg);
      el("line", { x1: m.l, x2: W - m.r, y1: m.t + ph, y2: m.t + ph, class: "td-axis" }, svg);
      el("line", { x1: W - m.r, x2: W - m.r, y1: m.t, y2: m.t + ph, class: "td-axis2" }, svg);
      let path = "", pen = false;
      weeks.forEach((_, i) => { if (!tot[i]) { pen = false; return; } path += (pen ? "L" : "M") + (X(i) + slot / 2).toFixed(1) + " " + Y2(100 * tend.d[i] / tot[i]).toFixed(1); pen = true; });
      el("path", { d: path, class: "td-line" }, svg);
      weeks.forEach((_, i) => { if (!tot[i]) return; const x = X(i) + slot / 2, y = Y2(100 * tend.d[i] / tot[i]); el("path", { d: `M${x} ${y - 4}L${x + 4} ${y}L${x} ${y + 4}L${x - 4} ${y}Z`, class: "td-pt" }, svg); });
      el("text", { x: 14, y: m.t + ph / 2, transform: `rotate(-90 14 ${m.t + ph / 2})`, "text-anchor": "middle", class: "td-tit" }, svg).textContent = T("Nombre des confirmés et décès");
      el("text", { x: W - 18, y: m.t + ph / 2, transform: `rotate(90 ${W - 18} ${m.t + ph / 2})`, "text-anchor": "middle", class: "td-tit td-ax2" }, svg).textContent = T("Létalité");
      el("text", { x: m.l + pw / 2, y: H - 8, "text-anchor": "middle", class: "td-tit" }, svg).textContent = T("Semaine de notification");
      const lx = m.l + pw / 2;
      [["td-v", T("Vivant"), -92], ["td-d", T("Décédé"), 12]].forEach(([c, t, dx]) => { el("rect", { x: lx + dx, y: 9, width: 26, height: 13, class: c }, svg); el("text", { x: lx + dx + 33, y: 20, class: "td-lg" }, svg).textContent = t; });
      box.__tbl = { cols: [T("Semaine"), T("Année"), T("Début de la semaine"), T("Vivants"), T("Décédés"), T("Total"), T("Létalité (%)")],
        rows: weeks.map((w, i) => { const [y, k] = isoWk(w); return [k, y, w, tend.v[i], tend.d[i], tot[i], tot[i] ? Math.round(1000 * tend.d[i] / tot[i]) / 10 : null]; }) };
    };
    box.classList.add("chart", "tend");
    if (Ch.register) Ch.register(box, draw); else draw();
  }
  function tendPanel(X, lieuT, lieu, date) {
    const td = X && X.tendance; if (!td || !td.v.length) return "";
    const N = td.v.reduce((a, b) => a + b, 0) + td.d.reduce((a, b) => a + b, 0), Dd = td.d.reduce((a, b) => a + b, 0);
    let li = -1; td.v.forEach((v, i) => { if (v + td.d[i]) li = i; });
    const lw = addDays(td.w0, 7 * li), enCours = addDays(lw, 6) > date;
    return panel(`${T("Tendances cas confirmés et décès")} ${esc(lieuT)}${lieuT ? " " : ""}MVB, RDC`,
      `${esc(lieu)}, ${nf(N)} ${T("cas confirmés dont")} ${nf(Dd)} ${T("décédés et")} ${nf(N - Dd)} ${T("vivants depuis le début de l'épidémie")} · ${T("liste linéaire au")} ${dfmt(date)}`,
      `<div id="c-pil-tend"></div><div class="method-box tend-res"><p><b>${T("Résultats.")}</b> ${nf(N)} ${T("cas confirmés dont")} ${nf(Dd)} ${T("décédés")} (${pc(N ? 100 * Dd / N : null, 0)}) ; ${T("dernier cas : semaine")} ${isoWk(lw)[1]} ${enCours ? `(${T("semaine en cours, données jusqu'au")} ${dfmt(date)})` : `(${T("du")} ${dfmt(lw)} ${T("au")} ${dfmt(addDays(lw, 6))})`}. ${T("Semaines de notification (date de rapportage de la Linelist) ; létalité hebdomadaire sur l'axe de droite.")} <span class="muted">SGI-MVE17 ©2026</span></p></div>`,
      { png: "tendances_cas_deces", cls: "tend-head" });
  }
  function pilotageView() {
    const P = PIL();
    if (!P) return `<div class="empty">${T("Pilotage stratégique indisponible : relancez l’analyse complète.")}</div>`;
    const sel = pilSel(P), X = P.territoires[sel.key], K = X.kpi, E = X.estim, nat = S.pilT === "National";
    const lvl = X.niveau || (nat ? "N" : "P"), sub = lvl === "Z" || lvl === "A";
    const uAct = sub ? "Aires de santé actives (14 j)" : "Zones de santé actives (14 j)";
    const uNew = sub ? "Aires nouvellement touchées (7 j)" : "Zones nouvellement touchées (7 j)";
    const uSil = sub ? "Aires silencieuses" : "Zones silencieuses";
    const noAire = T("non estimé à l’échelle de l’aire de santé");
    const rt = K.rt, ri = K.rt_icl;
    const rtCol = r => !r ? "--muted" : r.ic[0] > 1 ? "--critical" : r.ic[1] < 1 ? "--good" : "--warn";
    const rtTxt = r => r ? `${nf(r.v, 2)}` : "—";
    const nd = T("Non disponible");
    const cards = [
      pilCard("Cas confirmés cumulés", nf(K.cumul_confirmes.v), `<b>+${nf(K.cumul_confirmes.plus7)}</b> ${T("sur 7 jours")}${nat ? ` · ${T("source SitRep")}` : ` · ${T("Linelist")}`}`, { color: "--s2" }),
      pilCard("Nouveaux cas confirmés (7 j)", nf(K.nouveaux_7j.v), `${nf(K.nouveaux_24h.v)} ${T("en 24 h")} · ${T("8 dernières semaines")}`, { delta: { v: K.nouveaux_7j.v, p: K.nouveaux_7j.prec, better: "down" }, spark: (X.tendance?.v || []).slice(-9, -1), status: K.nouveaux_7j.var_pct === null || K.nouveaux_7j.var_pct === undefined ? "" : K.nouveaux_7j.var_pct >= 10 ? "crit" : K.nouveaux_7j.var_pct <= -10 ? "good" : "warn" }),
      pilCard("Nouveaux décès confirmés (7 j)", nf(K.deces_7j.v), `${nf(K.deces_7j.cte)} ${T("au CTE")} · <b>${nf(K.deces_7j.hors_cte)} ${T("hors CTE")}</b>`, { delta: { v: K.deces_7j.v, p: K.deces_7j.prec, better: "down" }, spark: (X.tendance?.d || []).slice(-9, -1), status: K.deces_7j.prec ? (K.deces_7j.v > K.deces_7j.prec * 1.1 ? "crit" : K.deces_7j.v < K.deces_7j.prec * 0.9 ? "good" : "warn") : "" }),
      pilCard("Létalité cumulée", pc(K.letalite.v, 1), `${T("décès / cas confirmés")} : ${pilFrac(K.letalite)}${K.letalite.sitrep ? ` · SitRep ${pc(K.letalite.sitrep, 1)}` : ""}`, { color: "--ink-2" }),
      pilCard(uAct, nf(K.zones_actives_14j.v), T("avec au moins un cas confirmé notifié"), { color: "--s1" }),
      pilCard("R(t) estimé", `<span style="color:${col(rtCol(rt))}">${rtTxt(rt)}</span>`, rt ? `${T("IC 95 %")} ${nf(rt.ic[0], 2)}–${nf(rt.ic[1], 2)} · P(R>1) ${pc(100 * rt.p_sup_1, 0)} · ${dshort(rt.date)}${ri ? `<br>${T("Rt des infections (ICL)")} ${nf(ri.v, 2)} (${nf(ri.ic[0], 2)}–${nf(ri.ic[1], 2)})` : ""}` : lvl === "A" ? noAire : T("moins de 20 cas confirmés sur 28 jours"), { color: rtCol(rt), estim: true }),
      pilCard("Cas issus des contacts connus", pc(K.cas_issus_contacts.v, 0), `${T("parmi les cas confirmés des 14 derniers jours")} : ${pilFrac(K.cas_issus_contacts)}`, { target: { txt: "≥ 80 %", pct: K.cas_issus_contacts.v }, status: (K.cas_issus_contacts.v ?? 100) < 50 ? "crit" : (K.cas_issus_contacts.v ?? 100) < 80 ? "warn" : "good" }),
      pilCard("Contacts vus dans les 24 h", pc(K.contacts_vus_24h.v, 0), `${T("parmi les contacts actifs")} : ${pilFrac(K.contacts_vus_24h)}`, { target: { txt: "≥ 95 %", pct: K.contacts_vus_24h.v }, status: (K.contacts_vus_24h.v ?? 100) < 80 ? "crit" : (K.contacts_vus_24h.v ?? 100) < 95 ? "warn" : "good" }),
      pilCard("Délai symptômes → isolement", K.delai_isolement.v === null ? "—" : `${nf(K.delai_isolement.v, 1)} ${T("j")}`, `${T("médiane, cas admis sur 28 jours")} (n = ${nf(K.delai_isolement.n)})`, { delta: { v: K.delai_isolement.v, p: K.delai_isolement.prec, better: "down", abs: true, d: 1 }, target: { txt: "≤ 3 j" }, status: K.delai_isolement.v === null ? "" : K.delai_isolement.v > 5 ? "crit" : K.delai_isolement.v > 3 ? "warn" : "good" }),
      pilCard("Alertes investiguées en moins de 24 h", pc(K.alertes_inv_24h.v, 0), `${T("alertes des 7 derniers jours avec date d’investigation")} : ${pilFrac(K.alertes_inv_24h)}`, { target: { txt: "≥ 90 %", pct: K.alertes_inv_24h.v }, status: (K.alertes_inv_24h.v ?? 100) < 70 ? "crit" : (K.alertes_inv_24h.v ?? 100) < 90 ? "warn" : "good" }),
      pilCard("Couverture vaccinale", nd, T("liste de vaccination et population cible à charger"), { color: "--muted", cls: "pil-nd" }),
      pilCard(uNew, nf(K.zones_nouvelles_7j.v), K.zones_nouvelles_7j.v ? esc(K.zones_nouvelles_7j.liste.join(", ")) : T(sub ? "aucune nouvelle aire" : "aucune nouvelle zone"), { color: "--critical", cls: K.zones_nouvelles_7j.v ? "alert" : "" }),
    ].join("");
    const si = P.intervalle_seriel;
    const pv = E.prevision_7j, pv14 = E.prevision_14j, und = E.non_detecte_pct;
    const pcN = (lvl === "N" || lvl === "P") && !P.periode ? pcLevel(S.pilT) : null;
    const pcZA = !P.periode && (lvl === "Z" || lvl === "A") ? pcZACards(S.pilT, S.pilZ, lvl === "A" ? S.pilA : null) : null;
    const estim = `
      <div class="grid g4">
        ${pcZA ? pcZA[0] : pcN ? pcCard(pcN, "j3", "Cas confirmés attendus dans les 3 prochains jours") : pilCard("Cas confirmés attendus à 7 jours", pv ? nf(pv.v) : "—", pv ? `${T("intervalle approché")} ${nf(pv.ic[0])}–${nf(pv.ic[1])}` : lvl === "A" ? noAire : "", { color: "--s1", estim: true })}
        ${pcZA ? pcZA[1] : pcN ? pcCard(pcN, "j7", "Cas confirmés attendus dans les 7 prochains jours") : pilCard("Cas confirmés attendus à 14 jours", pv14 ? nf(pv14.v) : "—", pv14 ? `${T("intervalle approché")} ${nf(pv14.ic[0])}–${nf(pv14.ic[1])}` : lvl === "A" ? noAire : "", { color: "--s1", estim: true })}
        ${pilCard("Transmission non détectée", und ? `${nf(und.v)} %` : "—", und ? `${T("part des infections non détectées")} (${nf(und.ic[0])}–${nf(und.ic[1])} %), ${dshort(und.periode[0])}–${dshort(und.periode[1])} · ${T("méthode ICL")}` : (lvl === "A" ? noAire : T("données insuffisantes")), { color: "--warn", estim: true })}
        ${pilCard("Intervalle sériel", si ? `${nf(si.mediane)} ${T("j")}` : "—", si ? `${T("médiane")} · ${T("quartiles")} ${nf(si.q1)}–${nf(si.q3)} ${T("j")} · ${nf(si.n)} ${T("paires infecteur–infecté")}${nat ? "" : ` · ${T("valeur nationale")}`}` : "", { color: "--s7", estim: true })}
      </div>
      <div class="grid g2">
        ${panel("Zones non touchées les plus exposées", T("Zones sans cas confirmé voisines de zones ayant eu des cas dans les 21 derniers jours ; classement par nombre de cas voisins (risque relatif, pas une probabilité)"),
          (E.risque_propagation || []).length ? table("pil-expo", E.risque_propagation, [{ k: "zone", t: "Zone de santé" }, { k: "province", t: "Province", v: x => esc(x.province || "—") }, { k: "cas_voisins_21j", t: "Cas voisins 21 j", num: true }, { k: "voisines_actives", t: "Zones voisines actives", num: true }, { k: "via", t: "Par", v: x => esc((x.via || []).join(", ")) }], { search: false, sort: "cas_voisins_21j" }) : `<div class="empty">${T("Aucune zone exposée identifiée.")}</div>`, { csv: "pil-expo" })}
        ${panel("Létalité au CTE selon le délai d’admission", T("Confirmés admis avec issue connue (décès ou guérison) ; analyse brute, non ajustée sur la gravité ni l’âge"), `<div id="c-pil-cfr"></div>`, { png: "letalite_delai_admission" })}
      </div>`;
    const terrs = P.ordre.filter(t => P.territoires[t]);
    const opt = (v, cur, lab) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${lab}</option>`;
    const where = [S.pilT === "National" ? T("National") : S.pilT, S.pilZ, S.pilA].filter(Boolean).map(esc).join(" › ");
    const tile = (label, value, sub, o = {}) => `<div class="pil-tile ${o.cls || ""}"><span>${T(label)}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
    const daily = [
      tile("Cas confirmés 24 h", nf(K.nouveaux_24h.v)),
      tile("Décès confirmés notifiés 24 h", nf(K.deces_24h?.v)),
      tile("Alertes 24 h", nf(K.alertes_24h?.v)),
      tile("Positivité 7 j", pc(K.positivite_7j?.v, 0), pilFrac(K.positivite_7j)),
      tile("Patients en CTE", nf(K.cte_occupes.v)),
      tile("Contacts actifs", nf(K.contacts_actifs.v)),
      tile("Nouveaux contacts suivis 24 h", nf(K.contacts_nouveaux_24h?.v)),
      tile("Contacts perdus de vue > 3 j", nf(K.contacts_perdus.v), "", { cls: K.contacts_perdus.v ? "warn" : "" }),
      tile("Personnel de santé infecté 7 j", nf(K.ppl_7j?.v), "", { cls: K.ppl_7j?.v ? "warn" : "" }),
      tile("Alertes décès prélevées 7 j", pc(K.deces_preleves_7j?.v, 0), pilFrac(K.deces_preleves_7j)),
      sub ? tile("Situation de la zone", esc(T(PIL_ZLBL[K.categorie_zone] || "Non touchée")), "", { cls: `txt ${["Rouge", "Orange"].includes(K.categorie_zone) ? "warn" : ""}` }) : tile("Zones avec signal d’alerte", nf(K.zones_signal.v)),
      tile(uSil, nf(K.zones_silencieuses.v), "", { cls: K.zones_silencieuses.v ? "warn" : "" }),
    ].join("");
    return `${sourceLine()}
    <div class="flex between" style="margin-bottom:10px;align-items:flex-end">
      <div class="flex" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
        <label class="field">${T("Province")}<select data-state="pilT">${terrs.map(t => opt(t, S.pilT, t === "National" ? T("National (toutes)") : esc(t))).join("")}</select></label>
        ${sel.zs.length ? `<label class="field">${T("Zone de santé")}<select data-state="pilZ">${opt("", S.pilZ, T("Toutes"))}${sel.zs.map(z => opt(z, S.pilZ, esc(z))).join("")}</select></label>` : ""}
        ${sel.as.length ? `<label class="field">${T("Aire de santé")}<select data-state="pilA">${opt("", S.pilA, T("Toutes"))}${sel.as.map(a => opt(a, S.pilA, esc(a))).join("")}</select></label>` : ""}
      </div>
      <span class="small muted"><b>${where}</b> · ${T("situation au")} <b>${dfmt(P.date)}</b>${P.periode ? `<br>${T("Période choisie : situation à la date de fin, tendances et cumuls sur tout l’historique jusqu’à cette date")}` : ""}</span>
    </div>
    <div class="grid g6 pil-cards">${cards}</div>
    <h2 class="pil-q">${T("Indicateurs du jour")}${P.jour_24h ? ` <span class="small muted" style="font-weight:400">· ${T("« 24 h » = notifications du")} ${dfmt(P.jour_24h)}${P.jour_24h_complet === false ? ` (${T("dernier jour complet ; le jour de l’extraction est encore presque vide")})` : ""}</span>` : ""}</h2>
    <div class="pil-tiles">${daily}</div>
    <h2 class="pil-q">${T("Évolution de l’épidémie")}</h2>
    ${tendPanel(X, S.pilA ? `AS ${S.pilA}` : S.pilZ ? `ZS ${S.pilZ}` : nat ? "" : `DPS ${S.pilT}`, S.pilA ? `${T("Aire de santé")} ${S.pilA} (ZS ${S.pilZ})` : S.pilZ ? `ZS ${S.pilZ}` : nat ? "RDC" : S.pilT, P.date)}
    <div class="grid g2">
      ${panel("Courbe épidémique : cas confirmés par semaine de début des symptômes", T("Zone grisée : semaines provisoires (cas pas encore notifiés) et projection ; pointillés : estimation corrigée du délai de notification puis projection à 4 semaines, avec intervalle à 90 %"), `<div id="c-pil-epi"></div>${pilProj(X)}`, { png: "courbe_dds_pilotage" })}
      ${panel("Décès confirmés par semaine, au CTE et hors CTE", T("Semaine du décès ; une part élevée hors CTE signale des cas non isolés à temps"), `<div id="c-pil-dec"></div>`, { png: "deces_cte_hors_cte_hebdo" })}
    </div>
    <h2 class="pil-q">${T("Foyers actifs et risque de propagation")}</h2>
    ${panel("Zones de santé : foyers actifs, surveillance et signaux inhabituels", T("Rouge : cas dans les 21 derniers jours avec un signal d’aggravation ; orange : cas récents ; jaune : 22 à 42 jours sans cas, encore sous surveillance ; vert : plus de 42 jours sans cas ; cliquez sur une zone touchée pour l’afficher"), `<div id="c-pil-map"></div>`, { png: "carte_pilotage" })}
    <h2 class="pil-q">${T("Détection et isolement des cas")}</h2>
    <div class="grid g21">
      ${panel("Délai entre symptômes et isolement", T("Médiane hebdomadaire (jours), confirmés admis, par semaine d’admission ; les deux dernières semaines sont provisoires (peu de cas, sorties incomplètes)"), `<div id="c-pil-del"></div>`, { png: "delai_isolement" })}
      ${panel("Repères", "", `<div class="statgrid">${stat("Cas issus des contacts connus", pc(K.cas_issus_contacts.v, 0), pilFrac(K.cas_issus_contacts))}${stat("Cas sans lien connu", pc(K.cas_sans_lien.v, 0), pilFrac(K.cas_sans_lien))}${stat("Alertes investiguées ≤ 24 h", pc(K.alertes_inv_24h.v, 0), pilFrac(K.alertes_inv_24h))}${stat("Délai prélèvement → résultat", K.delai_labo.v === null ? "—" : `${nf(K.delai_labo.v, 1)} ${T("j")}`, "")}</div>`)}
    </div>
    <h2 class="pil-q">${T("Indicateurs estimés par modélisation")}</h2>
    ${estim}`;
  }
  /* prévision à court terme des cas confirmés (scripts/prevision_courte.py) */
  const pcLevel = t => ((D.prevision_courte || {}).niveaux || {})[t] || null;
  const pcPer = q => `${dshort(q.du)}–${dshort(q.au)}`;
  function pcCard(n, h, label) {
    const q = n[h], v = n.validation && n.validation[h];
    return pilCard(label, nf(q.med), `${T("du")} ${pcPer(q)} · ${T("IC 90 %")} ${nf(q.ic90[0])}–${nf(q.ic90[1])}${v ? `<br>${T("erreur moyenne en validation")} : ± ${nf(v.erreur_rel_pct)} %` : ""}<br><span class="muted">${T("détails : menu Prévisions")}</span>`, { color: "--s1", estim: true });
  }
  const pcZone = (pv, z) => ((D.prevision_courte || {}).zones || []).find(r => norm(r.province) === norm(pv) && norm(r.zone) === norm(z));
  const pcAire = (pv, z, a) => ((D.prevision_courte || {}).aires || []).find(r => norm(r.province) === norm(pv) && norm(r.zone) === norm(z) && norm(r.aire) === norm(a));
  function pcZACards(pv, z, a) {
    const PC = D.prevision_courte; if (!PC || !PC.zones) return null;
    const d1 = dshort(new Date(Date.parse(PC.origine) + 864e5).toISOString().slice(0, 10)), d = h => dshort(new Date(Date.parse(PC.origine) + h * 864e5).toISOString().slice(0, 10));
    const more = `<br><span class="muted">${T("détails : menu Prévisions")}</span>`;
    if (a) {
      const r = pcAire(pv, z, a);
      const none = pilCard("Probabilité d’au moins un cas confirmé (7 prochains jours)", "—", T("aucun cas confirmé dans cette aire depuis 42 jours : pas de prévision propre"), { color: "--s1", estim: true });
      if (!r) return [pilCard("Probabilité d’au moins un cas confirmé (3 prochains jours)", "—", T("aucun cas confirmé dans cette aire depuis 42 jours : pas de prévision propre"), { color: "--s1", estim: true }), none];
      return [pilCard("Probabilité d’au moins un cas confirmé (3 prochains jours)", `${nf(r.p3)} %`, `${T("du")} ${d1}–${d(3)}${more}`, { color: r.p3 >= 50 ? "--critical" : "--s1", estim: true }),
              pilCard("Probabilité d’au moins un cas confirmé (7 prochains jours)", `${nf(r.p7)} %`, `${T("du")} ${d1}–${d(7)} · ${T("cas attendus")} : ${nf(r.attendu7, 1)}${more}`, { color: r.p7 >= 50 ? "--critical" : "--s1", estim: true })];
    }
    const r = pcZone(pv, z);
    if (!r) return [pilCard("Cas confirmés attendus dans les 3 prochains jours", "0", T("aucun cas confirmé dans cette zone depuis 42 jours"), { color: "--s1", estim: true }), pilCard("Cas confirmés attendus dans les 7 prochains jours", "0", T("aucun cas confirmé dans cette zone depuis 42 jours"), { color: "--s1", estim: true })];
    return [pilCard("Cas confirmés attendus dans les 3 prochains jours", nf(r.j3.med), `${T("du")} ${d1}–${d(3)} · ${T("IC 90 %")} ${nf(r.j3.ic90[0])}–${nf(r.j3.ic90[1])} · P(≥ 1) ${nf(r.p3)} %${more}`, { color: "--s1", estim: true }),
            pilCard("Cas confirmés attendus dans les 7 prochains jours", nf(r.j7.med), `${T("du")} ${d1}–${d(7)} · ${T("IC 90 %")} ${nf(r.j7.ic90[0])}–${nf(r.j7.ic90[1])} · P(≥ 1) ${nf(r.p7)} %${more}`, { color: "--s1", estim: true })];
  }
  function pcZABlock() {
    const PC = D.prevision_courte; if (!PC || !PC.zones || !PC.zones.length) return "";
    const pv = S.pcT === "National" ? null : S.pcT;
    const Z = PC.zones.filter(r => !pv || r.province === pv);
    const zl = [...new Set(PC.aires.filter(r => !pv || r.province === pv).map(r => r.zone))].sort();
    if (S.pcZ && !zl.includes(S.pcZ)) S.pcZ = "";
    const A = PC.aires.filter(r => (!pv || r.province === pv) && (!S.pcZ || r.zone === S.pcZ));
    const VZ = ((PC.validation_initiale || {}).zones_aires) || {};
    const ic = q => `${nf(q.ic90[0])}–${nf(q.ic90[1])}`, dl = r => r.dernier_cas ? dshort(r.dernier_cas) : "—";
    const pct = k => ({ k, t: k === "p3" ? "P(≥ 1 cas) 3 j" : "P(≥ 1 cas) 7 j", num: true, v: x => `<b style="color:${col(x[k] >= 75 ? "--critical" : x[k] >= 50 ? "--warn" : "--ink-2")}">${nf(x[k])} %</b>` });
    return `
    <h2 class="pil-q">${T("Prévision par zone de santé et par aire de santé")}</h2>
    <p class="small muted" style="margin-top:-4px">${T("La prévision de la province est répartie entre ses zones, puis celle de chaque zone entre ses aires, selon leur part des cas confirmés des 28 derniers jours (corrigée des retards de saisie, les jours récents pesant plus). Seules les unités ayant eu au moins un cas en 42 jours sont listées.")}${pv ? "" : ` ${T("Choisissez une province ci-dessus pour filtrer.")}`}</p>
    <div>
      ${panel("Zones de santé : cas confirmés attendus", T("Médiane et intervalle à 90 % ; P(≥ 1 cas) : probabilité d’au moins un cas confirmé notifié"), table("pc-zones", Z.map(r => ({ ...r, m3: r.j3.med, m7: r.j7.med })), [
        { k: "zone", t: "Zone de santé", v: x => `<b>${esc(x.zone)}</b>${pv ? "" : `<br><span class="small muted">${esc(x.province)}</span>`}` },
        { k: "m3", t: "Attendus 3 j", num: true, v: x => `<b>${nf(x.m3)}</b> <span class="small muted">${ic(x.j3)}</span>` },
        { k: "m7", t: "Attendus 7 j", num: true, v: x => `<b>${nf(x.m7)}</b> <span class="small muted">${ic(x.j7)}</span>` },
        pct("p7"), { k: "cas_7j", t: "Cas 7 derniers j", num: true }, { k: "cas_28j", t: "Cas 28 j", num: true }, { k: "dernier_cas", t: "Dernier cas", v: dl }],
        { search: true, sort: "m7", maxh: 520 }), { csv: "pc-zones" })}
      ${panel("Aires de santé : probabilité d’au moins un cas confirmé", T("Probabilités recalibrées sur la validation ; classement pour orienter recherche active, vaccination et surveillance"),
        `<div class="flex" style="margin-bottom:8px"><label class="field">${T("Zone de santé")}<select data-state="pcZ"><option value="">${T("Toutes")}</option>${zl.map(z => `<option value="${esc(z)}" ${S.pcZ === z ? "selected" : ""}>${esc(z)}</option>`).join("")}</select></label></div>` +
        table("pc-aires", A, [{ k: "aire", t: "Aire de santé", v: x => `<b>${esc(x.aire)}</b><br><span class="small muted">${esc(x.zone)}${pv ? "" : `, ${esc(x.province)}`}</span>` },
          pct("p3"), pct("p7"), { k: "attendu7", t: "Cas attendus 7 j", num: true, d: 1 }, { k: "cas_7j", t: "Cas 7 derniers j", num: true }, { k: "cas_28j", t: "Cas 28 j", num: true }, { k: "dernier_cas", t: "Dernier cas", v: dl }],
          { search: true, sort: "p7", maxh: 520 }), { csv: "pc-aires" })}
    </div>
    ${VZ.zones ? panel("Fiabilité des prévisions par zone et par aire", T(VZ.note || ""), `
      <div>
        <div>${table("pc-vz", VZ.zones, [{ k: "modele", t: "Zones : modèle", v: x => esc(T(x.modele)) }, { k: "wis_rel_reel_j3", t: "WIS relatif 3 j", num: true, d: 2 }, { k: "wis_rel_reel_j7", t: "WIS relatif 7 j", num: true, d: 2 }, { k: "couverture90_reel_j7_pct", t: "Couverture IC 90 % (7 j)", num: true, v: x => nf(x.couverture90_reel_j7_pct) + " %" }], { search: false })}</div>
        <div>${table("pc-va", VZ.aires, [{ k: "modele", t: "Aires : modèle", v: x => esc(T(x.modele)) }, { k: "brier_reel_j7", t: "Score de Brier 7 j", num: true, d: 3 }, { k: "auc_reel_j7", t: "AUC 7 j", num: true, d: 2 }], { search: false })}</div>
      </div>
      <p class="small muted">${T("Extractions réelles ; WIS relatif < 1 : meilleur que la moyenne brute de la zone ; Brier : plus bas = meilleur ; AUC : capacité à distinguer les aires qui auront un cas (1 = parfait, 0,5 = hasard).")} ${esc(T(VZ.calibration_aires || ""))}</p>`) : ""}`;
  }
  function pcBlock() {
    const PC = D.prevision_courte;
    if (!PC) return `<div class="empty">${T("Prévision à court terme non calculée : relancez l’analyse complète.")}</div>`;
    if (!PC.niveaux[S.pcT]) S.pcT = "National";
    const n = PC.niveaux[S.pcT], v = n.validation, V0 = PC.validation_initiale || {};
    const vrow = h => v && v[h] ? `<tr><td>${h === "j3" ? T("3 jours") : T("7 jours")}</td><td class="num">± ${nf(v[h].erreur_abs_moy, 0)} ${T("cas")} (${nf(v[h].erreur_rel_pct)} %)</td><td class="num">± ${nf(v[h].erreur_abs_moy_naif, 0)}</td><td class="num">${nf(v[h].wis_relatif, 2)}</td><td class="num">${nf(v[h].couverture90_pct)} %</td></tr>` : "";
    const memb = Object.entries(n.membres).map(([k, x]) => `<tr><td>${T(k)}</td><td class="num">${nf(x.j3)}</td><td class="num">${nf(x.j7)}</td></tr>`).join("");
    const reel = (V0.reel || {}).modeles || [];
    return `
    <div class="flex between" style="margin-bottom:10px;align-items:flex-end">
      <label class="field">${T("Territoire")}<select data-state="pcT">${PC.ordre.map(t => `<option value="${esc(t)}" ${S.pcT === t ? "selected" : ""}>${esc(t === "National" ? T("National") : t)}</option>`).join("")}</select></label>
      <span class="small muted">${T("Données au")} <b>${dfmt(PC.origine)}</b> · ${T("cas confirmés par date de notification")}</span>
    </div>
    <div class="grid g4">
      ${kpi("Cas confirmés attendus dans les 3 prochains jours", nf(n.j3.med), `${pcPer(n.j3)} · ${T("IC 50 %")} ${nf(n.j3.ic50[0])}–${nf(n.j3.ic50[1])} · ${T("IC 90 %")} ${nf(n.j3.ic90[0])}–${nf(n.j3.ic90[1])}`, { color: "--s1" })}
      ${kpi("Cas confirmés attendus dans les 7 prochains jours", nf(n.j7.med), `${pcPer(n.j7)} · ${T("IC 50 %")} ${nf(n.j7.ic50[0])}–${nf(n.j7.ic50[1])} · ${T("IC 90 %")} ${nf(n.j7.ic90[0])}–${nf(n.j7.ic90[1])}`, { color: "--s1" })}
      ${kpi("Moyenne journalière récente", nf(n.moyenne_7j_corrigee, 1), `${T("corrigée des retards de saisie ; brute")} : ${nf(n.moyenne_7j_brute, 1)}`, { color: "--s2" })}
      ${kpi("R(t) utilisé par le modèle de renouvellement", nf(n.rt[0], 2), `${T("IC 90 %")} ${nf(n.rt[1], 2)}–${nf(n.rt[2], 2)} · ${T("cas notifiés entre J-21 et J-7")}`, { color: n.rt[1] > 1 ? "--critical" : n.rt[2] < 1 ? "--good" : "--warn" })}
    </div>
    <div class="grid g21">
      ${panel("Cas confirmés par jour : 21 derniers jours et 7 prochains jours", T("Barres : cas saisis à ce jour ; pointillés : estimation corrigée des retards de saisie (les derniers jours sont encore incomplets) ; ligne pleine et zones colorées : prévision médiane, intervalles à 50 % et 90 %"), `<div id="c-pc"></div>`, { png: "prevision_courte_confirmes" })}
      ${panel("Méthode retenue et fiabilité", "", `
        <p class="small" style="margin-top:0">${T("Ensemble de quatre modèles appliqués après correction des retards de saisie. Les deux derniers jours, trop incomplets, sont écartés ; la prévision repart de J-2.")}</p>
        <table class="rsum"><thead><tr><th>${T("Modèle")}</th><th class="num">${T("3 j")}</th><th class="num">${T("7 j")}</th></tr></thead><tbody>${memb}<tr><td><b>${T("Ensemble retenu")}</b></td><td class="num"><b>${nf(n.j3.med)}</b></td><td class="num"><b>${nf(n.j7.med)}</b></td></tr></tbody></table>
        ${v ? `<p class="small" style="margin-bottom:4px"><b>${T("Validation sur les données actuelles")}</b> (${nf(v.origines)} ${T("origines du")} ${dshort(v.periode[0])} ${T("au")} ${dshort(v.periode[1])})</p>
        <table class="rsum"><thead><tr><th>${T("Horizon")}</th><th class="num">${T("Erreur moyenne")}</th><th class="num">${T("Erreur de la moyenne brute 7 j")}</th><th class="num">${T("WIS relatif")}</th><th class="num">${T("Couverture IC 90 %")}</th></tr></thead><tbody>${vrow("j3")}${vrow("j7")}</tbody></table>` : `<p class="small muted">${T("Validation propre à ce territoire non disponible : profil de saisie national appliqué.")}</p>`}
        <p class="small muted">${T("WIS relatif < 1 : meilleur que la moyenne brute des 7 derniers jours.")} ${n.profil === "national" ? T("Profil de saisie : national.") : ""}</p>`)}
    </div>
    ${reel.length ? panel("Pourquoi ce modèle : comparaison sur les extractions réelles", T((V0.reel || {}).note || ""), table("pc-reel", reel, [{ k: "modele", t: "Modèle", v: x => esc(T(x.modele)) }, { k: "wis_j3", t: "WIS 3 j", num: true, d: 1 }, { k: "wis_j7", t: "WIS 7 j", num: true, d: 1 }, { k: "couverture90_j3_pct", t: "Couverture IC 90 % (3 j)", num: true, v: x => nf(x.couverture90_j3_pct) + " %" }, { k: "couverture90_j7_pct", t: "Couverture IC 90 % (7 j)", num: true, v: x => nf(x.couverture90_j7_pct) + " %" }], { search: false, sort: "wis_j3", dir: 1 }), { csv: "pc-reel" }) : ""}
    ${pcZABlock()}`;
  }
  function pcChart() {
    const PC = D.prevision_courte, n = PC && PC.niveaux[S.pcT]; if (!n || !$("#c-pc")) return;
    const data = n.jours.map(r => ({ ...r }));
    const i0 = data.findIndex(r => r.type === "prévision");
    if (i0 > 0) { const a = data[i0 - 1]; a.prevu = a.estime ?? a.observe; }
    Ch.xy($("#c-pc"), { data, x: "date", height: 300, tipSkipNull: true, xLabel: (v, r, tip) => tip ? dfmt(v) : dshort(v),
      shade: i0 >= 0 ? { from: i0, label: T("prévision") } : null,
      bands: [{ lo: "lo90", hi: "hi90", color: "--s1", opacity: .14, label: T("Intervalle à 90 %") }, { lo: "lo50", hi: "hi50", color: "--s1", opacity: .26, label: T("Intervalle à 50 %") }],
      series: [{ key: "observe", label: T("Cas confirmés saisis"), color: "--seq-3" }, { key: "estime", label: T("Estimation corrigée des retards"), color: "--critical", type: "line", dash: "6 4", width: 2 },
               { key: "prevu", label: T("Prévision médiane"), color: "--s1", type: "line", width: 2.4 }] });
  }
  function pilProj(X) {
    const p = X && X.estim && X.estim.projection;
    if (!p) return `<p class="small muted" style="margin:6px 0 0">${T("Projection non calculée : trop peu de cas récents dans ce territoire.")}</p>`;
    const [v, lo, hi] = p.cas_28j;
    return `<p class="small" style="margin:6px 0 0"><b>${T("Projection sur 28 jours")}</b> (${T("jusqu’au")} ${dfmt(p.jusqu_au)}) : ${nf(v)} ${T("cas")} (${T("IC 90 %")} ${nf(lo)}–${nf(hi)}) · R<sub>t</sub> ${nf(p.rt, 2)} (${nf(p.rt_ic[0], 2)}–${nf(p.rt_ic[1], 2)}) · ${T("probabilité que l’épidémie croisse")} : ${nf(p.p_croissance)} %. <span class="muted">${T("Hypothèse : la transmission mesurée entre J-21 et J-8 se maintient ; à relire chaque jour.")}</span></p>`;
  }
  function pilotageCharts() {
    const P = PIL(); if (!P) return;
    const X = P.territoires[pilSel(P).key] || P.territoires.National;
    const xl = (v, r, tip) => tip ? `${T("semaine du")} ${dfmt(v)}` : dshort(v);
    const i0 = X.serie.findIndex(r => r.provisoire);
    const hasEst = X.serie.some(r => r.estim !== undefined && r.estim !== null);
    if ($("#c-pil-tend") && X.tendance) tendChart($("#c-pil-tend"), X.tendance);
    if ($("#c-pil-epi")) Ch.xy($("#c-pil-epi"), { data: X.serie, x: "semaine", xLabel: xl, height: 280, tipSkipNull: true,
      shade: i0 >= 0 ? { from: i0, label: hasEst ? T("provisoire · projection") : T("provisoire") } : null,
      band: hasEst ? { lo: "estim_lo", hi: "estim_hi", color: "--critical", label: T("Intervalle à 90 %") } : null,
      series: [{ key: "cas_dds", label: T("Début des symptômes (observé)"), color: "--s2" }, { key: "cas_notif", label: T("Notification"), color: "--s1", type: "line", markers: false },
               ...(hasEst ? [{ key: "estim", label: T("Estimation corrigée et projection"), color: "--critical", type: "line", dash: "6 4", width: 2.2 }] : [])] });
    if ($("#c-pil-dec")) Ch.xy($("#c-pil-dec"), { data: X.deces, x: "semaine", xLabel: xl, height: 260, stacked: true,
      series: [{ key: "cte", label: T("Décès au CTE"), color: "--s1" }, { key: "hors_cte", label: T("Décès hors CTE"), color: "--critical" }] });
    if ($("#c-pil-del")) Ch.xy($("#c-pil-del"), { data: X.serie, x: "semaine", xLabel: (v, r, tip) => tip ? `${T("semaine du")} ${dfmt(v)} · n = ${nf(r.n_isoles)}` : dshort(v), height: 260, tipSkipNull: true, shade: i0 >= 0 ? { from: i0, label: T("provisoire") } : null,
      hlines: [{ y: 3, color: "--good", dash: "5 4", label: T("objectif ≤ 3 j") }],
      series: [{ key: "delai_isolement", label: T("Délai médian symptômes → isolement (j)"), color: "--warn", type: "line", width: 2.4 }] });
    const cfr = (X.estim.letalite_delai || []).filter(r => r.n);
    if ($("#c-pil-cfr")) Ch.xy($("#c-pil-cfr"), { data: cfr, x: "delai", height: 240, yMax: 100, barWidth: .6, xTitle: T("Délai symptômes → admission"),
      xLabel: (v, r, tip) => tip ? `${v} · n = ${nf(r.n)} · ${T("IC 95 %")} ${nf(r.ic[0], 0)}–${nf(r.ic[1], 0)} %` : `${v} (n = ${nf(r.n)})`, yFmt: v => nf(v, 0) + " %",
      series: [{ key: "letalite", label: T("Létalité au CTE (%)"), color: "--critical" }] });
    if ($("#c-pil-map")) {
      const Z = (D.zones_risque || {}).zones || [], by = new Map(Z.map(z => [norm(z.zone_sante), z]));
      const pv = S.pilT === "National" ? null : S.pilT;
      const selF = X.zone ? (D.map_zones || []).find(f => norm(f.data_zone) === norm(X.zone) && (!pv || norm(f.province) === norm(pv))) : null;
      const zOf = f => {   // [province, zone] de l'arbre du pilotage correspondant à une zone de la carte
        for (const [p, zz] of Object.entries(P.arbre || {})) { if (pv === null && norm(p) !== norm(f.province)) continue; if (pv && p !== pv) continue; const z = Object.keys(zz).find(k => norm(k) === norm(f.data_zone)); if (z) return [p, z]; }
        return null; };
      const feats = (D.map_zones || []).filter(f => !pv || norm(f.province) === norm(pv));
      const cat = f => (by.get(norm(f.data_zone)) || {}).categorie || "Non touchée";
      const code = { "Rouge": 5, "Orange": 4, "Jaune": 3, "Verte": 2, "Non touchée": 1 };
      const LBL = PIL_ZLBL;
      const c21 = f => (by.get(norm(f.data_zone)) || {}).cas_21j;
      Ch.choropleth($("#c-pil-map"), { features: feats, allFeatures: D.map_zones || feats, focus: true, focusIf: f => cat(f) !== "Non touchée", value: f => code[cat(f)] || null,
        colorFn: (v, f) => ZCOL[cat(f)] || "#E9E6DF", inset: true,
        insetProvinces: pv ? [...new Set(feats.map(f => f.province))] : [...new Set(feats.filter(f => cat(f) !== "Non touchée").map(f => f.province))],
        insetLabel: pv ? `${T("Province sélectionnée")} : ${pv}` : T("Province(s) concernée(s)"), selected: selF ? selF.data_zone : null,
        legendTitle: T("Situation des zones de santé"), countLabel: T("zones"),
        legend: ZORD.map(c => ({ color: ZCOL[c], label: T(LBL[c]), count: feats.filter(f => cat(f) === c).length })),
        labelIf: f => ["Rouge", "Orange"].includes(cat(f)), labelRank: f => c21(f) || 0, labelText: f => `${f.data_zone} · ${nf(c21(f) || 0)}`, unit: T("catégorie"),
        tip: f => { const z = by.get(norm(f.data_zone)) || {}; return `<b>${esc(f.data_zone)}</b><div class="row"><span>${T("Situation")}</span><b>${esc(T(LBL[cat(f)]))}</b></div><div class="row"><span>${T("Cas 21 j")}</span><b>${nf(z.cas_21j)}</b></div>${z.explication ? `<div class="small" style="max-width:280px">${esc(T(z.explication))}</div>` : ""}`; },
        onClick: f => {   // une zone ayant eu des cas : elle devient la sélection du menu ; sinon fiche des zones à risque
          const z = zOf(f);
          if (z) { S.pilT = z[0]; S.pilZ = z[1]; S.pilA = ""; S.province = z[0]; S._pilGP = z[0]; const ps = $("#province-filter"); if (ps) ps.value = z[0]; render(); return; }
          S.zrSel = (by.get(norm(f.data_zone)) || {}).zone_sante || f.data_zone; go("riskzones"); } });
    }
  }
  function pilPrint() {
    const box = $("#pil-bulletin"); if (!box) return;
    const ifr = document.createElement("iframe"); ifr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(ifr);
    const doc = ifr.contentDocument, css = [...document.querySelectorAll("link[rel=stylesheet],style")].map(n => n.outerHTML).join("");
    const clone = box.cloneNode(true); clone.querySelectorAll("input").forEach(i => { const sp = doc.createElement("span"); sp.textContent = i.value || i.placeholder; sp.style.fontWeight = "600"; i.replaceWith(sp); });
    clone.querySelectorAll(".panel-tools").forEach(n => n.remove());
    doc.open(); doc.write(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${T("Bulletin décisionnel")} ${D.meta.cutoff}</title>${css}<style>body{background:#fff;padding:18px}.panel{box-shadow:none;border:1px solid #ccc}</style></head><body><div style="font:700 18px system-ui;margin-bottom:4px">Ebola Outbreak, SGI-TASK FORCE</div><div style="font:13px system-ui;color:#555;margin-bottom:12px">${T("Situation au")} ${dfmt(D.meta.cutoff)}</div>${clone.outerHTML}</body></html>`); doc.close();
    setTimeout(() => { ifr.contentWindow.focus(); ifr.contentWindow.print(); setTimeout(() => ifr.remove(), 2000); }, 400);
  }
  /* ================= TENDANCES MULTI-MODÈLES ================= */
  const TRV = { croissance: { t: "Croissance significative", c: "b-crit", s: "↑" }, decroissance: { t: "Décroissance significative", c: "b-good", s: "↓" }, stable: { t: "Stable / non significatif", c: "b-info", s: "→" }, na: { t: "Non applicable", c: "", s: "·" }, indetermine: { t: "Indéterminé", c: "", s: "?" } };
  const TRR = { reprise: { t: "Reprise récente possible", c: "b-crit" }, ralentissement: { t: "Ralentissement récent", c: "b-good" }, aucun: { t: "Aucun signal récent", c: "" } };
  const TRF = { "6": "6 semaines", "12": "12 semaines", "tout": "Toute l’épidémie" };
  const TR_SC = { stable: "Stable", croissance: "Croissance", decroissance: "Décroissance", resurgence: "Résurgence", fluctuations: "Fortes fluctuations", faible_incidence: "Faible incidence" };
  const trKey = u => [u.niveau, u.province || "", u.zone || "", u.aire || ""].join("|");
  const trLabel = u => u.niveau === "National" ? T("National") : u.niveau === "Province" ? u.nom : u.niveau === "Zone de santé" ? `${u.nom} (${u.province})` : `${u.nom} (${u.zone}, ${u.province})`;
  function trUnits() { const TD = D.tendances; if (!TD || !TD.unites) return []; let u = TD.unites.filter(x => x.niveau === S.trNiv); if (S.trNiv !== "National") u = u.filter(inProv); return u; }
  const trBadge = v => { const d = TRV[v] || TRV.na; return `<span class="badge ${d.c}">${d.s} ${esc(T(d.t))}</span>`; };
  const trTend = x => x.verdict === "stable" && x.tendance && x.tendance !== "nulle" ? ` <span class="muted small">(${T(x.tendance === "hausse" ? "hausse non significative" : "baisse non significative")})</span>` : "";
  function trPhrase(f, r) {
    const cs = r.consensus, g = cs.global, nomF = T(TRF[f] || f).toLowerCase();
    let s;
    if (g === "croissance") s = T("Sur {0}, la majorité des méthodes ({1} sur {2}) conclut à une croissance significative des cas confirmés.").replace("{0}", nomF).replace("{1}", cs.croissance).replace("{2}", cs.n);
    else if (g === "decroissance") s = T("Sur {0}, la majorité des méthodes ({1} sur {2}) conclut à une décroissance significative des cas confirmés.").replace("{0}", nomF).replace("{1}", cs.decroissance).replace("{2}", cs.n);
    else if (g === "stable") s = T("Sur {0}, aucune tendance significative ne se dégage ({1} méthodes en hausse, {2} en baisse sur {3}) : situation stable ou fluctuante.").replace("{0}", nomF).replace("{1}", cs.croissance).replace("{2}", cs.decroissance).replace("{3}", cs.n);
    else s = T("Données insuffisantes pour conclure.");
    if (cs.recent === "reprise") s += " " + T("Les méthodes sensibles aux changements récents (GAM, Joinpoint, ruptures) signalent une reprise sur les dernières semaines.");
    else if (cs.recent === "ralentissement") s += " " + T("Les méthodes sensibles aux changements récents (GAM, Joinpoint, ruptures) signalent un ralentissement sur les dernières semaines.");
    if (r.variation_obs !== null && r.variation_obs !== undefined) s += " " + T("Variation observée : {0} entre les {1} semaines précédentes et les {1} dernières.").replace("{0}", pctS(r.variation_obs)).replace(/\{1\}/g, r.demi);
    return s;
  }
  function trendView() {
    const TD = D.tendances;
    if (!TD || !TD.unites || !TD.unites.length) return `<div class="empty">${T("Tendances multi-modèles non calculées : relancez l’actualisation complète.")}</div>`;
    const units = trUnits(); if (!units.some(u => trKey(u) === S.trU)) S.trU = units[0] ? trKey(units[0]) : "";
    const u = units.find(x => trKey(x) === S.trU); const f = TD.fenetres.includes(S.trF) ? S.trF : "12";
    const noms = Object.fromEntries(TD.methodes.map(m => [m.id, m]));
    const sel = `<div class="flex" style="margin-bottom:12px">
      <label class="field">${T("Niveau")}<select data-state="trNiv">${["National", "Province", "Zone de santé", "Aire de santé"].map(x => `<option value="${x}" ${S.trNiv === x ? "selected" : ""}>${T(x)}</option>`).join("")}</select></label>
      <label class="field">${T("Unité")}<select data-state="trU">${units.map(x => `<option value="${esc(trKey(x))}" ${S.trU === trKey(x) ? "selected" : ""}>${esc(trLabel(x))} · ${nf(x.cas_total)}</option>`).join("")}</select></label>
      <label class="field">${T("Fenêtre")}<select data-state="trF">${TD.fenetres.map(x => `<option value="${x}" ${f === x ? "selected" : ""}>${T(TRF[x] || x)}</option>`).join("")}</select></label>
      ${TD.fichiers?.excel && !isPublic ? `<a class="btn sm" href="${esc(TD.fichiers.excel)}${VQ()}" download>⤓ ${T("Classeur Excel")}</a>` : ""}
      <span class="muted small">${T("Situation au")} ${dfmt(TD.date)} · ${T("dernière semaine complète")} : ${dfmt(TD.derniere_semaine)}</span>
    </div>`;
    if (!u) return sel + `<div class="empty">${T("Aucune unité à ce niveau pour la province choisie.")}</div>`;
    const r = u.fenetres[f] || {}; const cs = r.consensus || {};
    let html = sel;
    if (!r.applicable) {
      html += `<div class="empty">${T("Trop peu de cas sur cette fenêtre pour ajuster les modèles")} (${nf(r.cas)} ${T("cas")}, ${nf(r.n)} ${T("semaines")}).</div>`;
    } else {
      const g = TRV[cs.ensemble || cs.global] || TRV.na, rc = TRR[cs.recent] || TRR.aucun;
      html += `<div class="grid g4">
        ${kpi(cs.ensemble ? "Verdict d’ensemble (boosting)" : "Verdict (consensus)", `${g.s} ${T(g.t)}`, `${T("Méthodes")} : ${cs.croissance} ↑ · ${cs.decroissance} ↓ · ${cs.stable} → ${T("sur")} ${cs.n}${cs.points !== undefined && cs.points !== null ? ` · ${T("points")} ${nf(cs.points)} / 100` : ""}`, { cls: (cs.ensemble || cs.global) === "croissance" ? "alert" : "", color: (cs.ensemble || cs.global) === "croissance" ? "--critical" : (cs.ensemble || cs.global) === "decroissance" ? "--good" : "--accent" })}
        ${kpi("Signal récent", T(rc.t), T("GAM, Joinpoint, Pettitt, rupture bayésienne"), { cls: cs.divergence ? "alert" : "", color: cs.recent === "reprise" ? "--critical" : cs.recent === "ralentissement" ? "--good" : "--muted" })}
        ${kpi("Variation observée", r.variation_obs === null || r.variation_obs === undefined ? "—" : pctS(r.variation_obs), `${nf(r.obs_prec)} → ${nf(r.obs_recent)} ${T("cas")} (${r.demi} ${T("sem. précédentes vs")} ${r.demi} ${T("dernières")})`)}
        ${kpi("Cas sur la fenêtre", nf(r.cas), `${nf(r.n)} ${T("semaines complètes")} · ${T("dernière")} : ${dshort(r.semaines[r.semaines.length - 1])}`)}
      </div>`;
      html += `<div class="notice ${cs.divergence ? "warn" : ""}"><b>${T(cs.divergence ? "Signal de vigilance épidémiologique" : "Lecture")} :</b> ${esc(trPhrase(f, r))}${cs.divergence ? " " + esc(T("La tendance globale et le signal récent divergent : une investigation est recommandée.")) : ""}</div>`;
      html += panel(`${T("Cas confirmés par semaine et courbes ajustées")} · ${esc(trLabel(u))}`, T("Barres : cas observés ; ligne sombre : corrigés des retards de saisie ; autres lignes : Theil-Sen, binomiale négative, GAM, Joinpoint, espace-état"), `<div id="c-tr"></div>`, { png: "tendances" });
      const rows = r.resultats.map(x => ({ ...x, nom: noms[x.id]?.nom || x.id, famille: noms[x.id]?.famille || "", question: noms[x.id]?.question || "" }));
      html += panel("Verdict de chaque méthode", T("Significatif si p < 0,05 (probabilité a posteriori ≥ 0,95 pour la rupture bayésienne) ; les méthodes ne répondent pas toutes à la même question"),
        table("trm", rows, [
          { k: "nom", t: "Méthode", v: x => `<b>${esc(x.nom)}</b><br><span class="muted small">${esc(T(x.question))}</span>` },
          { k: "famille", t: "Famille", v: x => badge(x.famille, "b-info") },
          { k: "verdict", t: "Verdict", v: x => trBadge(x.verdict) + trTend(x) },
          { k: "est", t: "Estimation", num: true, v: x => x.est === null || x.est === undefined ? "—" : `${nf(x.est, Math.abs(x.est) < 10 ? 2 : 1)} <span class="muted small">${esc(T(x.unite || ""))}</span>` },
          { k: "ic", t: "IC 95 %", v: x => x.ic && x.ic[0] !== null && x.ic[0] !== undefined ? `${nf(x.ic[0], 1)} ; ${nf(x.ic[1], 1)}` : "—" },
          { k: "p", t: "p / probabilité", num: true, v: x => x.p !== null && x.p !== undefined ? (x.p < 0.001 ? "< 0,001" : nf(x.p, 3)) : x.prob !== null && x.prob !== undefined ? `P = ${nf(x.prob, 2)}` : "—" },
          { k: "detail", t: "Détail", wrap: true, v: x => `<span class="small">${esc(x.detail || "")}</span>` }
        ], { search: false, limit: 20, sort: null }), { csv: "trm" });
    }
    const key6 = ["mk", "nb", "gls", "gam", "joinpoint", "bcp"];
    const urows = units.map(x => { const q = x.fenetres[f] || {}; const c = q.consensus || {}; const vm = Object.fromEntries((q.resultats || []).map(y => [y.id, y.verdict])); return { k: trKey(x), nom: trLabel(x), cas: q.cas, n: q.n, global: c.global || "na", up: c.croissance, down: c.decroissance, tot: c.n, recent: c.recent || "aucun", div: c.divergence, var: q.variation_obs, ...Object.fromEntries(key6.map(m => [m, vm[m] || "na"])) }; });
    html += panel(`${T("Toutes les unités du niveau")} · ${T(S.trNiv)} · ${T(TRF[f] || f)}`, T("Cliquer une ligne pour afficher son détail ; flèches = verdict de chaque méthode (↑ croissance, ↓ décroissance, → stable, · non applicable)"),
      table("tru", urows, [
        { k: "nom", t: "Unité" }, { k: "cas", t: "Cas (fenêtre)", num: true }, { k: "n", t: "Semaines", num: true },
        { k: "global", t: "Consensus", v: x => trBadge(x.global), sortv: x => ({ croissance: 3, stable: 2, decroissance: 1 }[x.global] || 0) },
        { k: "up", t: "↑ / ↓ / total", v: x => x.tot ? `${x.up} / ${x.down} / ${x.tot}` : "—", sortv: x => (x.up || 0) - (x.down || 0) },
        { k: "recent", t: "Signal récent", v: x => badge((TRR[x.recent] || TRR.aucun).t, (TRR[x.recent] || TRR.aucun).c) + (x.div ? ` <span title="${T("Divergence entre tendance globale et signal récent")}">⚠</span>` : ""), sortv: x => ({ reprise: 2, ralentissement: 1 }[x.recent] || 0) },
        { k: "var", t: "Variation observée", num: true, v: x => x.var === null || x.var === undefined ? "—" : pctS(x.var), sortv: x => x.var },
        ...key6.map(m => ({ k: m, t: (noms[m]?.nom || m).split(" (")[0], v: x => `<span title="${esc(T((TRV[x[m]] || TRV.na).t))}">${(TRV[x[m]] || TRV.na).s}</span>`, sortv: x => ({ croissance: 3, stable: 2, decroissance: 1 }[x[m]] || 0) }))
      ], { rowClick: true, rowKey: x => x.k, selected: x => x.k === S.trU, sort: "global", limit: 80 }), { csv: "tru" });
    const B = TD.benchmark;
    if (B && B.lignes) {
      const scen = Object.keys(B.scenarios || {}); const by = {}; B.lignes.forEach(l => { (by[l.methode] = by[l.methode] || {})[l.scenario] = l; });
      const brows = TD.methodes.map(m => ({ id: m.id, nom: m.nom, ...Object.fromEntries(scen.map(s => [s, by[m.id]?.[s]])), delai: by[m.id]?.resurgence?.delai_median, det: by[m.id]?.resurgence?.detecte_pct }));
      const cell = l => !l ? "—" : l.correct_pct === null || l.correct_pct === undefined ? `<span class="muted">${T("non noté")}</span>` : `<b>${nf(l.correct_pct, 0)} %</b> <span class="muted small">/ ${nf(l.faux_pos_pct, 0)} %</span>`;
      html += panel("Banc d’essai par simulation : fiabilité de chaque méthode", `${esc(T("Par scénario : verdicts corrects % / faux positifs %."))} ${esc(T(B.lecture || ""))}`,
        table("trb", brows, [{ k: "nom", t: "Méthode" }, ...scen.map(s => ({ k: s, t: T(TR_SC[s] || s), v: x => cell(x[s]) })), { k: "delai", t: "Délai de détection (sem.)", num: true, d: 1 }, { k: "det", t: "Résurgence détectée", v: x => x.det === null || x.det === undefined ? "—" : pc(x.det, 0) }], { search: false, limit: 20, sort: null }),
        { csv: "trb" });
    }
    html += `<div class="notice"><b>${T("Méthode")} :</b> ${esc(T(TD.methode || ""))} ${T("Série")} : ${esc(T(TD.correction || ""))}.</div>`;
    return html;
  }
  function trendCharts() {
    const TD = D.tendances; if (!TD || !$("#c-tr")) return;
    const u = trUnits().find(x => trKey(x) === S.trU); const f = TD.fenetres.includes(S.trF) ? S.trF : "12";
    const r = u && u.fenetres[f]; if (!r || !r.applicable) return;
    const ser = Object.fromEntries(u.serie.map(s => [s.semaine, s]));
    const fit = Object.fromEntries(r.resultats.filter(x => x.ajuste).map(x => [x.id, x.ajuste]));
    const data = r.semaines.map((s, i) => ({ semaine: s, cas: ser[s]?.cas, cas_corr: ser[s]?.cas_corr, theilsen: fit.theilsen?.[i], nb: fit.nb?.[i], gam: fit.gam?.[i], ssm: fit.ssm?.[i], joinpoint: fit.joinpoint?.[i] }));
    const series = [{ key: "cas", label: T("Cas confirmés observés"), color: "--seq-3" }, { key: "cas_corr", label: T("Corrigés des retards"), color: "--ink", type: "line" },
      { key: "theilsen", label: "Theil-Sen", color: "--s1", type: "line" }, { key: "nb", label: T("Binomiale négative"), color: "--s2", type: "line" }, { key: "gam", label: "GAM", color: "--s3", type: "line" },
      { key: "joinpoint", label: "Joinpoint", color: "--s4", type: "line" }, { key: "ssm", label: T("Espace-état"), color: "--s7", type: "line" }].filter(s => data.some(d => d[s.key] !== undefined && d[s.key] !== null));
    Ch.xy($("#c-tr"), { data, x: "semaine", height: 300, noClip: true, xLabel: (v, row, tip) => tip ? dfmt(v) : dshort(v), series });
  }

  /* ================= BRIEFING DU JOUR (phase 1) : KPI v2, verdict, signaux, zones, changements ================= */
  const spark2 = (vals, o = {}) => {
    const v = (vals || []).map(Number).filter(x => Number.isFinite(x)); if (v.length < 2) return "";
    const W = o.w || 110, H = o.h || 26, mx = Math.max(...v, 1e-9), mn = Math.min(...v, 0);
    const X = i => (i / (v.length - 1)) * (W - 4) + 2, Y = x => H - 3 - ((x - mn) / (mx - mn || 1)) * (H - 6);
    const d = v.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`).join(" "), c = col(o.color || "--accent");
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path d="${d}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${X(v.length - 1).toFixed(1)}" cy="${Y(v[v.length - 1]).toFixed(1)}" r="2.6" fill="${c}"/></svg>`;
  };
  const deltaChip = (v, p, better = "down", o = {}) => {
    if (v === null || v === undefined || p === null || p === undefined || !Number.isFinite(Number(p)) || Number(p) === 0) return "";
    const d = v - p, pct = 100 * d / p, good = better === "down" ? d < 0 : d > 0, cls = Math.abs(pct) < 2 ? "flat" : good ? "good" : "bad";
    const txt = o.abs ? `${d > 0 ? "+" : ""}${nf(d, o.d || 0)}` : `${pct > 0 ? "+" : ""}${nf(pct, 0)} %`;
    return `<span class="delta ${cls}" title="${T("Période précédente")} : ${nf(p, o.d || 0)}">${d > 0 ? "▲" : d < 0 ? "▼" : "="} ${txt}</span>`;
  };
  const stCol = st => st === "crit" ? "--critical" : st === "warn" ? "--warn" : st === "good" ? "--good" : "--accent";
  function kpi2(label, value, o = {}) {
    const st = o.status || "";
    const target = o.target ? `<div class="target"><span>${T("cible")} ${esc(o.target.txt)}</span>${o.target.pct !== undefined && o.target.pct !== null ? `<div class="meter"><i style="width:${Math.max(0, Math.min(100, o.target.pct))}%;background:${col(stCol(st))}"></i></div>` : ""}</div>` : "";
    return `<div class="kpi kpi2 ${st} ${o.go ? "clickable" : ""}" ${o.go ? `data-go="${o.go}"` : ""}><div class="label">${st ? `<i class="dot" style="background:${col(stCol(st))}"></i>` : ""}${T(label)}</div>
      <div class="row"><div class="value">${value}</div>${o.delta ? deltaChip(o.delta.v, o.delta.p, o.delta.better, o.delta) : ""}</div>
      ${o.spark && o.spark.length > 1 ? spark2(o.spark, { color: stCol(st) }) : ""}
      ${o.note ? `<div class="note">${o.note}</div>` : ""}${target}</div>`;
  }
  const popByZone = () => { if (!popByZone._m) popByZone._m = new Map((D.map_zones || []).map(f => [norm(f.data_zone || f.name), f.population])); return popByZone._m; };
  const per100k = (n, pop) => pop ? 1e5 * n / pop : null;
  const tendOf = (niveau, nom, f = "12") => { const u = (D.tendances?.unites || []).find(x => x.niveau === niveau && norm(x.nom) === norm(nom)); return u ? u.fenetres[f] : null; };
  const pilKey2 = P => S.province === "Toutes" ? "National" : (P && P.territoires && P.territoires[S.province] ? S.province : "National");
  const rtRef = () => { const P = PIL(); return P ? P.territoires?.[pilKey2(P)]?.kpi?.rt || null : null; };
  const rtStatus = r => r ? (r.ic[0] > 1 ? "crit" : r.ic[1] < 1 ? "good" : "warn") : "";
  function rtRefKpi(go) {
    const r = rtRef();
    return kpi2("Rt de référence", r ? nf(r.v, 2) : "—", { status: rtStatus(r), note: r ? `IC 95 % ${nf(r.ic[0], 2)}–${nf(r.ic[1], 2)} · P(Rt > 1) ${pc(100 * (r.p_sup_1 || 0), 0)} · ${dshort(r.date)} · ${T("même valeur sur toutes les pages")}` : T("Non disponible"), target: { txt: "< 1" }, go });
  }
  function briefingView() {
    const P = PIL(); if (!P) return `<div class="empty">${T("Briefing indisponible : relancez l’analyse complète.")}</div>`;
    const pv = S.province === "Toutes" ? null : S.province, key = pilKey2(P);
    const X = P.territoires[key], K = X.kpi, Z = zrData(), B = X.bulletin || {}, F = B.fiabilite || {};
    const tr = tendOf(key === "National" ? "National" : "Province", key), cs = (tr && tr.consensus) || {};
    const zsTr = (D.tendances?.unites || []).filter(u => u.niveau === "Zone de santé" && (!pv || norm(u.province) === norm(pv)));
    const c12 = u => u.fenetres["12"]?.consensus || {};
    const growing = zsTr.filter(u => c12(u).global === "croissance").map(u => ({ nom: u.nom, cas: u.fenetres["12"].cas })).sort((a, b) => b.cas - a.cas);
    const reprise = zsTr.filter(u => c12(u).recent === "reprise" && c12(u).global !== "croissance").map(u => u.nom);
    const tv = (X.tendance?.v || []).slice(-9, -1), td = (X.tendance?.d || []).slice(-9, -1);
    const ft = (D.followup_trend || []).filter(x => x.province === (pv || "Toutes") && x.date <= D.meta.cutoff && x.contacts_a_suivre > 0).slice(-8).map(x => x.taux_vus_pct);
    const rt = K.rt, v7 = K.nouveaux_7j?.var_pct, st7 = v7 === null || v7 === undefined ? "" : v7 >= 10 ? "crit" : v7 <= -10 ? "good" : "warn";
    const cic = K.cas_issus_contacts?.v, cst = cic === null || cic === undefined ? "" : cic < 50 ? "crit" : cic < 80 ? "warn" : "good";
    const cv = K.contacts_vus_24h?.v, vst = cv === null || cv === undefined ? "" : cv < 80 ? "crit" : cv < 95 ? "warn" : "good";
    const di = K.delai_isolement?.v, dst = di === null || di === undefined ? "" : di > 5 ? "crit" : di > 3 ? "warn" : "good";
    const d7 = K.deces_7j || {}, dSt = d7.prec ? (d7.v > d7.prec * 1.1 ? "crit" : d7.v < d7.prec * 0.9 ? "good" : "warn") : "";
    const q = F.score_qualite ?? D.quality_framework?.score_global_pct, qst = q === undefined || q === null ? "" : q >= 90 ? "good" : q >= 75 ? "warn" : "crit";
    const gap = K.cumul_confirmes && K.cumul_confirmes.linelist !== undefined && K.cumul_confirmes.linelist !== null ? K.cumul_confirmes.v - K.cumul_confirmes.linelist : null;
    const verd = [], gl = cs.global, nomF = T("12 semaines");
    if (gl === "croissance") verd.push(`<b>${T("Croissance significative")}</b> ${T("des cas confirmés sur")} ${nomF} (${cs.croissance}/${cs.n} ${T("méthodes")})`);
    else if (gl === "decroissance") verd.push(`<b>${T("Décroissance significative")}</b> ${T("des cas confirmés sur")} ${nomF} (${cs.decroissance}/${cs.n} ${T("méthodes")})`);
    else if (gl === "stable") verd.push(`<b>${T("Situation stable")}</b> ${T("sur les")} ${nomF} (${T("aucune tendance significative")}, ${cs.n} ${T("méthodes")})`);
    if (rt) verd.push(`${T("Rt de référence")} <b>${nf(rt.v, 2)}</b> (${nf(rt.ic[0], 2)}–${nf(rt.ic[1], 2)}) : ${rt.ic[0] > 1 ? T("transmission en croissance") : rt.ic[1] < 1 ? T("transmission en recul") : T("transmission au seuil")}`);
    if (growing.length) verd.push(`${nf(growing.length)} ${T("zones en croissance significative")} : <b>${growing.slice(0, 5).map(g => esc(g.nom)).join(", ")}</b>${growing.length > 5 ? "…" : ""}`);
    if (reprise.length) verd.push(`${T("reprise récente possible")} : ${reprise.slice(0, 4).map(esc).join(", ")}`);
    if (cic !== null && cic !== undefined) verd.push(cic < 50 ? `${T("chaîne de transmission peu visible")} (<b>${pc(cic, 0)}</b> ${T("des cas issus de contacts listés")})` : `${pc(cic, 0)} ${T("des cas issus de contacts listés")}`);
    const pc7 = X.estim?.prevision_7j; if (pc7) verd.push(`${T("attendus sur 7 jours")} : <b>${nf(pc7.v)}</b> (${nf(pc7.ic[0])}–${nf(pc7.ic[1])})`);
    const sig = signalsAll(pv).filter(x => x.etat !== "clos");
    const sevCls = s => s >= 80 ? "crit" : s >= 60 ? "warn" : "info";
    const pop = popByZone(), byTr = new Map(zsTr.map(u => [norm(u.nom), c12(u)]));
    const top = (Z.zones || []).filter(z => (!pv || norm(z.province) === norm(pv)) && (z.confirmes_7j || 0) > 0).sort((a, b) => (b.confirmes_7j || 0) - (a.confirmes_7j || 0)).slice(0, 10)
      .map(z => { const c = byTr.get(norm(z.zone_sante)) || {}; return { ...z, inc7: per100k(z.confirmes_7j || 0, pop.get(norm(z.zone_sante))), tr: c.global || "na", rec: c.recent || "aucun" }; });
    const changed = [["cas confirmés en 24 h", K.nouveaux_24h?.v], ["décès en 24 h", K.deces_24h?.v], ["alertes en 24 h", K.alertes_24h?.v], ["nouveaux contacts en 24 h", K.contacts_nouveaux_24h?.v], ["zones nouvellement touchées (7 j)", K.zones_nouvelles_7j?.v], ["PPL infectés (7 j)", K.ppl_7j?.v]].filter(([, v]) => v !== null && v !== undefined);
    return `
    <div class="im-head brief-head">
      <div><div class="im-kicker">${T("Briefing du jour")} · ${pv ? esc(pv) : T("Riposte nationale")}</div><h2>${T("Situation au")} ${dfmt(P.date)}</h2>
        <p class="im-lead">${verd.join(" · ")}.</p></div>
      <div class="im-actions"><button class="btn" type="button" data-im-print>⎙ ${T("Imprimer / PDF")}</button></div>
    </div>
    <div class="brief-src">
      <span class="badge ${qst === "good" ? "b-good" : qst === "warn" ? "b-warn" : qst ? "b-crit" : ""}">${T("Données")} : ${q !== undefined && q !== null ? `${T("qualité")} ${nf(q, 0)} %` : "—"} · ${T("dernière notification")} ${dshort(K.derniere_notification || F.derniere_notification)}</span>
      <span class="muted small">${T("Cumuls officiels")} : ${esc(D.meta.cumuls_source || "SitRep")} · ${T("dynamique et contacts")} : ${T("Linelist du")} ${dfmt(D.meta.extraction)}${gap !== null ? ` · ${T("écart SitRep − Linelist")} : ${gap > 0 ? "+" : ""}${nf(gap)} ${T("cas")}` : ""}</span>
      <button class="btn sm help-btn" type="button" data-help="Sources et écarts" title="${T("Qu’est-ce que c’est ?")}">ⓘ</button>
    </div>
    <div class="grid g6 brief-kpis">
      ${kpi2("Cas confirmés (7 j)", nf(K.nouveaux_7j?.v), { status: st7, delta: { v: K.nouveaux_7j?.v, p: K.nouveaux_7j?.prec, better: "down" }, spark: tv, note: `${T("8 dernières semaines")} · ${nf(K.cumul_confirmes?.v)} ${T("au total")}`, go: "dynamics" })}
      ${rtRefKpi("rtm")}
      ${(() => { const s7 = dcWin(key, "7"); return s7 && s7.total ? kpi2("Décès confirmés (7 j)", nf(s7.total), { status: dSt, delta: { v: s7.total, p: s7.total_prec, better: "down" }, spark: td, note: `${nf(s7.comm)} ${T("communautaires")} (${pc(s7.part, 0)}) · SitRep · ${T("Linelist")} : ${nf(d7.v)}`, go: "decescom" })
        : kpi2("Décès confirmés (7 j)", nf(d7.v), { status: dSt, delta: { v: d7.v, p: d7.prec, better: "down" }, spark: td, note: `${nf(d7.hors_cte)} ${T("hors CTE")} (${pc(d7.v ? 100 * d7.hors_cte / d7.v : null, 0)})`, go: "ops" }); })()}
      ${kpi2("Cas issus des contacts", pc(cic, 0), { status: cst, note: `${nf(K.cas_issus_contacts?.num)} / ${nf(K.cas_issus_contacts?.den)} · ${T("14 derniers jours")}`, target: { txt: "≥ 80 %", pct: cic }, go: "followup" })}
      ${kpi2("Contacts vus ≤ 24 h", pc(cv, 0), { status: vst, spark: ft, note: `${nf(K.contacts_vus_24h?.num)} / ${nf(K.contacts_vus_24h?.den)} · ${T("8 derniers jours")}`, target: { txt: "≥ 95 %", pct: cv }, go: "followup" })}
      ${kpi2("Délai symptômes → isolement", di === null || di === undefined ? "—" : `${nf(di, 1)} j`, { status: dst, delta: { v: di, p: K.delai_isolement?.prec, better: "down", abs: true, d: 1 }, note: `${T("médiane")} · ${nf(K.delai_isolement?.n)} ${T("cas isolés")}`, target: { txt: "≤ 3 j" }, go: "pilotage" })}
    </div>
    <div class="grid g21">
      ${panel("Zones de santé par catégorie de risque", T("Grille de la riposte : rouge = hotspot, orange < 21 j, jaune 21–42 j, verte > 42 j ; cliquer une zone pour l’ouvrir"), `<div id="c-brief-map"></div>`, { png: "briefing_carte", fold: false })}
      ${panel("Signaux du jour", T("Classés par gravité ; issus du bulletin, des tendances multi-modèles, des aires, des contacts et du pilotage"), sig.length ? `<div class="alerts">${sig.slice(0, 8).map(a => `<div class="alert-item ${sevCls(a.sev)}"><span class="ic">${sevCls(a.sev) === "info" ? "i" : "!"}</span><div><div><b>${esc(a.terr)}</b> · ${a.txt}</div>${a.dec ? `<div class="small"><b>${T("Décision")} :</b> ${esc(a.dec)}${a.delai ? ` · <span class="muted">${T("délai")} ${esc(a.delai)}</span>` : ""}</div>` : ""}<div class="muted small">${T("source")} : ${esc(a.src)}</div></div></div>`).join("")}</div><div style="margin-top:8px"><button class="btn sm" type="button" data-go="signaux">${T("Ouvrir le centre de signaux")} (${nf(sig.length)}) →</button></div>` : `<div class="empty">${T("Aucun signal particulier.")}</div>`, { fold: false })}
    </div>
    <div class="grid g21">${phasePanel(pv, true)}${airePanel(pv, 8)}</div>
    ${panel("Zones de santé les plus actives (7 jours)", T("Cas confirmés des 7 derniers jours, incidence pour 100 000 habitants (population GRID3), Rt, catégorie de risque et verdict des tendances sur 12 semaines ; cliquer pour ouvrir la zone"),
      table("brief-zones", top, [
        { k: "zone_sante", t: "Zone de santé", v: z => `<span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;background:${ZCOL[z.categorie] || "#E9E6DF"}"></span>${esc(z.zone_sante)} <span class="muted small">${esc(z.province)}</span>`, csv: z => z.zone_sante },
        { k: "confirmes_7j", t: "Cas 7 j", num: true }, { k: "confirmes_7j_prec", t: "7 j précédents", num: true, v: z => `${nf(z.confirmes_7j_prec)} ${deltaChip(z.confirmes_7j, z.confirmes_7j_prec, "down")}` },
        { k: "inc7", t: "Incidence 7 j / 100 000", num: true, d: 1, v: z => z.inc7 === null || z.inc7 === undefined ? "—" : nf(z.inc7, 1) },
        { k: "rt", t: "Rt", num: true, d: 2, v: z => z.rt === null || z.rt === undefined ? "—" : `${nf(z.rt, 2)} <span class="muted small">P>1 ${pc(100 * (z.rt_p_sup_1 || 0), 0)}</span>` },
        { k: "tr", t: "Tendance 12 sem.", v: z => trBadge(z.tr) + (z.rec === "reprise" ? ` <span title="${T("Reprise récente possible")}">⚠</span>` : ""), sortv: z => ({ croissance: 3, stable: 2, decroissance: 1 }[z.tr] || 0) },
        { k: "score_risque", t: "Score de risque", num: true, d: 0 }
      ], { rowClick: true, rowKey: z => z.zone_sante, search: false, limit: 10, sort: "confirmes_7j" }), { csv: "brief-zones", fold: false })}
    <div class="grid g21">
      ${panel("Ce qui a changé depuis hier", `${T("Dernier jour de notification")} : ${dfmt(P.jour_24h || P.date)}`, `<div class="brief-changed">${changed.map(([l, v]) => `<div><b>${nf(v)}</b>${T(l)}</div>`).join("")}${(K.zones_nouvelles_7j?.liste || []).length ? `<div class="wide">${T("Nouvelles zones")} : ${K.zones_nouvelles_7j.liste.map(esc).join(", ")}</div>` : ""}</div>`, { fold: false })}
      ${panel("Aller plus loin", T("Pages thématiques et analyses avancées"), `<div class="brief-links">${[["dynamics", "Transmission et dynamique"], ["followup", "Contacts et suivi"], ["territories", "Territoires et risque"], ["alerts", "Surveillance et alertes"], ["pec", "Prise en charge et expositions"], ["tendances", "Tendances multi-modèles"], ["forecast", "Prévisions"], ["quality", "Qualité des données"]].map(([id, l]) => `<button class="btn" type="button" data-go="${id}">${T(l)} →</button>`).join("")}</div>`, { fold: false })}
    </div>`;
  }
  function briefingCharts() {
    const el = $("#c-brief-map"); if (!el) return;
    const o = zrMapOpts(); o.onClick = f => { S.zoneSel = f.data_zone; go("territories"); }; o.selected = null;
    Ch.choropleth(el, o);
  }
  /* ---- glossaire contextuel (ⓘ sur les panneaux) ---- */
  const GLOSS = {
    "Hotspots par aire de santé": { fr: "Classement hebdomadaire des aires de santé de PATH (script R v4), recalculé ici automatiquement à partir de la Linelist DHIS2 : une aire est « hotspot » si elle a au moins un cas confirmé dans les 42 derniers jours et remplit au moins un des quatre critères (transmission soutenue, hausse de 15 % ou plus, forte charge cumulée, décès communautaire). Les aires sont classées par nombre de critères puis par nouveaux cas des 7 derniers jours.", en: "PATH's weekly ranking of health areas (R script v4), recomputed here automatically from the DHIS2 line list: an area is a hotspot if it has at least one confirmed case in the last 42 days and meets at least one of the four criteria (sustained transmission, 15%+ increase, high cumulative burden, community death). Areas are ranked by number of criteria then by new cases in the last 7 days." },
    "Part des décès communautaires": { fr: "Décès communautaires (swabs positifs) rapportés aux décès confirmés (communautaires + intra-CTE) du SitRep sur la fenêtre. Une part élevée signifie que beaucoup de malades meurent sans avoir été pris en charge : détection tardive, alertes non remontées, refus de référencement. La croissance compare la fenêtre à la précédente de même longueur. Source : SitRep de l’INSP (tableau 2) ; la Linelist DHIS2 ne sert qu’au cumul depuis le début de l’épidémie.", en: "Community deaths (positive swabs) over confirmed deaths (community + in-ETC) from the SitRep over the window. A high share means many patients die without care: late detection, alerts not reported, referral refusals. Growth compares the window with the previous one of the same length. Source: INSP SitRep (table 2); the DHIS2 Linelist is only used for the cumulative total since the start of the outbreak." },
    "Sources et écarts": { fr: "Les cumuls officiels (cas, décès, guéris) viennent du SitRep du jour ; la dynamique (cas par semaine, Rt, prévisions) et le suivi des contacts viennent de la Linelist et de la base de contact tracing, extraites le jour indiqué. L’écart entre les deux reflète les délais de saisie et les corrections : il est normal s’il reste faible et stable.", en: "Official cumulative figures (cases, deaths, recovered) come from the day’s SitRep; the dynamics (weekly cases, Rt, forecasts) and contact follow-up come from the line list and the contact-tracing database, extracted on the indicated date. The gap between the two reflects data-entry delays and corrections: it is normal as long as it stays small and stable." },
    "Zones de santé par catégorie de risque": { fr: "Grille de la riposte : Rouge = hotspot (hausse > 25 %, décès communautaires, foyers groupés…), Orange = cas dans les 21 derniers jours, Jaune = dernier cas il y a 21 à 42 jours, Verte = plus de 42 jours sans cas. Le score (0–100) hiérarchise les zones à l’intérieur d’une catégorie.", en: "Response grid: Red = hotspot (rise > 25%, community deaths, clustered deaths…), Orange = cases in the last 21 days, Yellow = last case 21–42 days ago, Green = more than 42 days without a case. The score (0–100) ranks zones within a category." },
    "Signaux du jour": { fr: "Alertes produites automatiquement : progression de zones, décès hors CTE, cas sans lien, zones en croissance significative (tendances multi-modèles), zones nouvellement touchées, zones silencieuses. La gravité ordonne la liste ; la décision proposée est indicative et doit être validée en réunion.", en: "Automatically generated alerts: zones progressing, deaths outside ETCs, cases without an epidemiological link, zones in significant growth (multi-model trends), newly affected zones, silent zones. Severity orders the list; the proposed decision is indicative and must be validated in the coordination meeting." },
    "Zones de santé les plus actives (7 jours)": { fr: "Cas confirmés notifiés au cours des 7 derniers jours. L’incidence pour 100 000 habitants rend les zones comparables entre elles (population GRID3). Le verdict de tendance vient de l’onglet Tendances multi-modèles (consensus de 11 méthodes sur 12 semaines).", en: "Confirmed cases notified in the last 7 days. Incidence per 100,000 inhabitants makes zones comparable (GRID3 population). The trend verdict comes from the Multi-model trends tab (consensus of 11 methods over 12 weeks)." },
    "Courbe épidémique hebdomadaire": { fr: "Cas confirmés par semaine (lundi). La semaine en cours est incomplète : les derniers jours ne sont saisis qu’à 50 à 90 %. Lire la tendance sur les semaines complètes.", en: "Confirmed cases per week (Monday). The current week is incomplete: the last days are only 50–90% entered. Read the trend on complete weeks." },
    "Cas confirmés et décès par semaine de notification": { fr: "Même courbe que la Vue générale, limitée au territoire choisi. La zone grisée signale la semaine incomplète.", en: "Same curve as the Overview, limited to the chosen territory. The grey area marks the incomplete week." },
    "Rt estimé et intervalle de confiance à 95 %": { fr: "Nombre de reproduction effectif : nombre moyen de personnes infectées par un cas. Rt > 1 : l’épidémie croît ; Rt < 1 : elle recule. L’intervalle de confiance doit être entièrement au-dessus ou en dessous de 1 pour conclure.", en: "Effective reproduction number: average number of people infected by one case. Rt > 1: the epidemic grows; Rt < 1: it recedes. The confidence interval must lie entirely above or below 1 to conclude." },
    "Nombre de reproduction effectif Rt (EpiEstim)": { fr: "Rt estimé par la méthode de Cori (EpiEstim) sur une fenêtre glissante, avec l’intervalle sériel estimé localement. Les derniers jours sont provisoires (cas non encore notifiés). Le Rt de référence affiché en tête est la valeur consolidée reprise sur toutes les pages.", en: "Rt estimated with the Cori method (EpiEstim) on a sliding window, using the locally estimated serial interval. The last days are provisional (cases not yet notified). The reference Rt shown at the top is the consolidated value used on every page." },
    "Vraisemblance de R (earlyR)": { fr: "Estimation de R en début d’épidémie par vraisemblance (earlyR), sur les 28 derniers jours : utile pour comparer, mais moins réactive que le Rt de référence.", en: "Early-epidemic likelihood estimate of R (earlyR) over the last 28 days: useful for comparison, less reactive than the reference Rt." },
    "Cas confirmés observés et corrigés du retard": { fr: "Nowcasting : les cas des derniers jours ne sont pas encore tous notifiés. La courbe corrigée estime combien de cas seront finalement comptés, à partir des délais observés dans les extractions précédentes.", en: "Nowcasting: cases from the last days are not yet all notified. The corrected curve estimates how many cases will eventually be counted, from delays observed in previous extractions." },
    "Liste des chaînes": { fr: "Chaîne de transmission = ensemble de cas reliés par un lien épidémiologique documenté (contact devenu cas, source déclarée). Ce n’est pas une preuve génomique.", en: "Transmission chain = set of cases linked by a documented epidemiological link (contact who became a case, declared source). It is not genomic evidence." },
    "Arbre de transmission daté": { fr: "Reconstruction probabiliste de qui a contaminé qui, à partir des dates de début des symptômes, de l’intervalle sériel et des contacts listés. Le « support » est la probabilité du lien retenu ; en dessous de 0,5, le lien est incertain.", en: "Probabilistic reconstruction of who infected whom, from symptom onset dates, the serial interval and listed contacts. The “support” is the probability of the retained link; below 0.5 the link is uncertain." },
    "Carte des priorités de vaccination": { fr: "Anneaux de vaccination : contacts et contacts de contacts de chaque cas confirmé. La priorité 1 désigne les aires où un anneau doit être ouvert ou complété maintenant.", en: "Vaccination rings: contacts and contacts of contacts of each confirmed case. Priority 1 marks the health areas where a ring must be opened or completed now." },
    "Risque national d’invasion spatiale": { fr: "Probabilité qu’une zone encore indemne reçoive des cas dans les semaines à venir, d’après la proximité des foyers, la mobilité et l’historique (modèle Google AI + INRB). « Haute urgence » = préparer la zone maintenant.", en: "Probability that a still unaffected zone receives cases in the coming weeks, from proximity to foci, mobility and history (Google AI + INRB model). “High urgency” = prepare the zone now." },
    "Hotspots par aire de santé, National": { fr: "Méthode PATH : une aire est « hotspot » quand elle cumule plusieurs critères (cas récents, décès communautaires, contacts non vus, résurgence). La liste sert à cibler les équipes au niveau de l’aire.", en: "PATH method: a health area is a “hotspot” when it meets several criteria (recent cases, community deaths, unseen contacts, resurgence). The list is used to target teams at health-area level." },
    "Statut de suivi de tous les contacts": { fr: "Chaque contact listé est suivi 21 jours après sa dernière exposition. Vu ≤ 24 h = conforme ; non vu > 3 jours = perdu de vue, à rechercher en priorité ; devenu suspect ou confirmé = contact passé en cas.", en: "Each listed contact is followed for 21 days after the last exposure. Seen ≤ 24 h = compliant; not seen > 3 days = lost to follow-up, to trace as a priority; became suspected or confirmed = contact who became a case." },
    "Classement des zones par province (score de risque)": { fr: "Score 0–100 combinant cas des 21 derniers jours, tendance, Rt, décès communautaires, décès groupés, proximité d’une zone à incidence élevée, frontière, mines, suivi des contacts, résurgence et EDS. Il sert à ordonner les priorités, pas à mesurer l’incidence.", en: "Score 0–100 combining cases in the last 21 days, trend, Rt, community deaths, clustered deaths, proximity to a high-incidence zone, border, mines, contact follow-up, resurgence and safe burials. It orders priorities; it does not measure incidence." },
    "Cas confirmés par jour : 21 derniers jours et 7 prochains jours": { fr: "Prévision à court terme : ensemble de quatre modèles après correction des retards de saisie. L’intervalle à 90 % est volontairement large ; la fiabilité passée est affichée en dessous.", en: "Short-term forecast: ensemble of four models after correcting for data-entry delays. The 90% interval is deliberately wide; past reliability is shown below." },
    "Taux de positivité hebdomadaire": { fr: "Part des échantillons testés positifs. Une positivité élevée avec peu de tests signale une surveillance insuffisante ; une positivité qui monte avec un nombre de tests stable signale une transmission en hausse.", en: "Share of tested samples that are positive. High positivity with few tests signals insufficient surveillance; rising positivity with stable testing signals increasing transmission." },
    "Alertes par semaine selon la conclusion": { fr: "Alerte = signalement d’un cas suspect ou d’un décès. Validée = répond à la définition de cas ; investiguée en moins de 24 h = objectif de performance de la surveillance.", en: "Alert = report of a suspected case or death. Validated = meets the case definition; investigated within 24 h = surveillance performance target." },
    "Verdict de chaque méthode": { fr: "Quinze méthodes statistiques jugent la même série hebdomadaire. Croissance ou décroissance « significative » = variation statistiquement différente de zéro (p < 0,05). Les méthodes ne posent pas toutes la même question : tendance globale, amplitude, rupture, dynamique récente.", en: "Fifteen statistical methods assess the same weekly series. “Significant” increase or decrease = change statistically different from zero (p < 0.05). The methods do not all ask the same question: overall trend, magnitude, change point, recent dynamics." },
    "Délai entre symptômes et isolement": { fr: "Jours entre le début des symptômes et l’admission en CTE ou l’isolement. Objectif ≤ 3 jours : au-delà, le cas transmet dans la communauté. La létalité au CTE augmente aussi avec ce délai.", en: "Days between symptom onset and admission to an ETC or isolation. Target ≤ 3 days: beyond that, the case transmits in the community. ETC case fatality also rises with this delay." },
    "Pyramide des âges": { fr: "Répartition des cas confirmés par sexe et classe d’âge. Un excès chez les femmes adultes évoque les soins aux malades et les funérailles ; un excès chez les enfants, la transmission domestique.", en: "Distribution of confirmed cases by sex and age group. An excess among adult women suggests caregiving and funerals; an excess among children, household transmission." },
    "Délais opérationnels": { fr: "Médianes hebdomadaires des délais clés : symptômes → notification, → prélèvement, prélèvement → résultat, symptômes → admission. Les raccourcir réduit la transmission et la létalité.", en: "Weekly medians of key delays: onset → notification, → sampling, sampling → result, onset → admission. Shortening them reduces transmission and fatality." }
  };
  function showHelp(anchor, key) {
    const g = GLOSS[key]; if (!g) return;
    const sec = anchor.closest(".panel") || anchor.closest(".brief-src") || anchor.parentElement;
    const old = sec.querySelector(":scope > .help-box, :scope + .help-box");
    if (old) { old.remove(); return; }
    const box = document.createElement("div"); box.className = "help-box"; box.innerHTML = `<b>${esc(T(key))}</b> · ${esc(lang === "en" ? g.en : g.fr)}`;
    const head = sec.querySelector(":scope > .panel-head"); if (head) head.insertAdjacentElement("afterend", box); else sec.insertAdjacentElement("afterend", box);
  }
  function buildToc() {
    const old = $("#toc"); if (old) old.remove();
    const heads = $$("#content .panel > .panel-head h2"); if (heads.length < 5) return;
    heads.forEach((h, i) => { const p = h.closest(".panel"); if (!p.id) p.id = `sec-${i}`; });
    const nav = document.createElement("nav"); nav.id = "toc"; nav.className = "toc"; nav.setAttribute("aria-label", T("Sommaire"));
    nav.innerHTML = `<span class="muted small">${T("Sommaire")}</span>` + heads.map(h => `<a href="#" data-toc="${h.closest(".panel").id}">${esc(h.textContent.trim().slice(0, 44))}</a>`).join("");
    $("#content").prepend(nav);
  }

  /* ================= PHASES 2-3 (2026-11-28) : signaux, phases épidémiques, cascade des délais, alertes par aire, lecture, parties ================= */
  const tgtCell = (v, good, warn, o = {}) => { if (v === null || v === undefined || Number.isNaN(Number(v))) return "—"; const inv = !!o.inverse; const ok = inv ? v <= good : v >= good, mid = inv ? v <= warn : v >= warn; const cls = ok ? "b-good" : mid ? "b-warn" : "b-crit"; return `<span class="badge ${cls}" title="${T("cible")} ${inv ? "≤" : "≥"} ${good}${o.unit || " %"}">${o.fmt ? o.fmt(v) : pc(v, 0)}</span>`; };
  function sourceLine() {
    const P = PIL(); const K = P && P.territoires && P.territoires.National && P.territoires.National.kpi; if (!K || !K.cumul_confirmes) return "";
    const gap = K.cumul_confirmes.linelist !== undefined && K.cumul_confirmes.linelist !== null ? K.cumul_confirmes.v - K.cumul_confirmes.linelist : null;
    return `<div class="brief-src"><span class="muted small">${T("Cumuls officiels")} : ${esc(D.meta.cumuls_source || "SitRep")} · ${T("dynamique et contacts")} : ${T("Linelist du")} ${dfmt(D.meta.extraction)}${gap !== null ? ` · ${T("écart SitRep − Linelist")} : ${gap > 0 ? "+" : ""}${nf(gap)} ${T("cas")}` : ""}</span><button class="btn sm help-btn" type="button" data-help="Sources et écarts" title="${T("Qu’est-ce que c’est ?")}">ⓘ</button></div>`;
  }
  /* ---- phases épidémiques par zone (définition opérationnelle) ---- */
  const PHASES = [["croissance", "En croissance", "--critical"], ["plateau", "Plateau actif", "--serious"], ["declin", "En déclin", "--warn"], ["sans21", "Sans cas depuis 21–42 j", "--s4"], ["sans42", "Sans cas depuis 42–90 j", "--good"], ["fin", "Plus de 90 j sans cas", "--muted"], ["indemne", "Jamais touchée", "--line-2"]];
  const PH = Object.fromEntries(PHASES.map(p => [p[0], p]));
  function phaseOf(z, tr) {
    const j = z.jours_depuis_dernier_cas, c = z.cas_21j || 0, p = z.cas_21j_prec || 0;
    if (j === null || j === undefined) return (z.confirmes_cumul || z.cas_cumul || c) ? "plateau" : "indemne";
    if (j > 90) return "fin"; if (j > 42) return "sans42"; if (j > 21) return "sans21";
    const g = (tr && tr.global) || "";
    if (g === "croissance" || (c >= 5 && c > 1.25 * p)) return "croissance";
    if (g === "decroissance" || (p >= 5 && c < 0.75 * p)) return "declin";
    return "plateau";
  }
  function phaseRows(pv) {
    const Z = zrData(), zsTr = new Map((D.tendances?.unites || []).filter(u => u.niveau === "Zone de santé").map(u => [norm(u.nom), u.fenetres["12"]?.consensus]));
    return (Z.zones || []).filter(z => !pv || norm(z.province) === norm(pv)).map(z => { const ph = phaseOf(z, zsTr.get(norm(z.zone_sante))); const j = z.jours_depuis_dernier_cas; return { ...z, phase: ph, j42: j !== null && j !== undefined && j <= 42 ? 42 - j : null, j90: j !== null && j !== undefined && j <= 90 ? 90 - j : null, tr: (zsTr.get(norm(z.zone_sante)) || {}).global || "na" }; });
  }
  const phaseBadge = ph => { const p = PH[ph] || PH.indemne; return `<span class="badge"><i style="background:${col(p[2])}"></i>${esc(T(p[1]))}</span>`; };
  function phasePanel(pv, compact) {
    const rows = phaseRows(pv), cnt = Object.fromEntries(PHASES.map(p => [p[0], rows.filter(r => r.phase === p[0]).length]));
    const soon = rows.filter(r => r.phase === "sans21" || r.phase === "sans42").sort((a, b) => (a.phase === "sans21" ? a.j42 : a.j90) - (b.phase === "sans21" ? b.j42 : b.j90)).slice(0, 8);
    const tiles = `<div class="phase-tiles">${PHASES.filter(p => p[0] !== "indemne").map(p => `<div class="phase-tile" style="border-color:${col(p[2])}"><b>${nf(cnt[p[0]])}</b><span>${T(p[1])}</span></div>`).join("")}</div>`;
    const body = tiles + (compact ? (soon.length ? `<div class="small" style="margin-top:8px"><b>${T("Compte à rebours")} :</b> ${soon.map(r => `${esc(r.zone_sante)} (${r.phase === "sans21" ? `${r.j42} j → 42` : `${r.j90} j → 90`})`).join(" · ")}</div>` : "") :
      table("phases", rows.filter(r => r.phase !== "indemne"), [
        { k: "zone_sante", t: "Zone de santé", v: r => `${esc(r.zone_sante)} <span class="muted small">${esc(r.province)}</span>` }, { k: "phase", t: "Phase", v: r => phaseBadge(r.phase), sortv: r => PHASES.findIndex(p => p[0] === r.phase) },
        { k: "cas_21j", t: "Cas 21 j", num: true }, { k: "cas_21j_prec", t: "21 j précédents", num: true }, { k: "jours_depuis_dernier_cas", t: "Jours sans cas", num: true },
        { k: "j42", t: "Avant 42 j", num: true, v: r => r.j42 === null ? "—" : `${nf(r.j42)} j`, sortv: r => r.j42 }, { k: "j90", t: "Avant 90 j (fin)", num: true, v: r => r.j90 === null ? "—" : `${nf(r.j90)} j`, sortv: r => r.j90 },
        { k: "tr", t: "Tendance 12 sem.", v: r => trBadge(r.tr), sortv: r => ({ croissance: 3, stable: 2, decroissance: 1 }[r.tr] || 0) }, { k: "categorie", t: "Catégorie", v: r => `<span class="badge"><i style="background:${ZCOL[r.categorie]}"></i>${esc(T(r.categorie))}</span>` }
      ], { sort: "phase", dir: 1, limit: 60 }));
    return panel("Phase épidémique par zone de santé", T("Croissance / plateau / déclin selon les cas des 21 derniers jours et le consensus des tendances ; compte à rebours de 42 jours (fin de la transmission locale) et 90 jours (fin de l’épidémie) après le dernier cas"), body, { fold: false, csv: compact ? undefined : "phases" });
  }
  /* ---- alerte précoce par aire de santé ---- */
  function aireAlerts(pv) {
    const A = (zrData().aires || []).filter(a => (!pv || norm(a.province) === norm(pv)) && !/^(CTE|CT|HGR|CS|PS)\b/i.test(String(a.aire_sante || "")));
    const trA = new Map((D.tendances?.unites || []).filter(u => u.niveau === "Aire de santé").map(u => [norm(u.zone) + "|" + norm(u.nom), u.fenetres["6"]?.consensus]));
    return A.map(a => { const c7 = a.confirmes_7j || 0, p7 = a.confirmes_7j_prec || 0, tr = trA.get(norm(a.zone_sante) + "|" + norm(a.aire_sante)) || {};
      const motifs = [];
      if (c7 >= 2 && p7 === 0 && (a.cas_21j || 0) === c7) motifs.push(T("première alerte : nouveaux cas dans une aire sans cas récent"));
      else if (c7 >= 2 && p7 === 0) motifs.push(T("reprise après une semaine sans cas"));
      if (c7 >= 3 && p7 > 0 && c7 >= 2 * p7) motifs.push(T("doublement en une semaine"));
      if (tr.global === "croissance") motifs.push(T("croissance significative sur 6 semaines"));
      if ((a.max_deces_meme_aire_7j || 0) >= 2) motifs.push(T("décès groupés"));
      if ((a.deces_communautaires_pos_21j || 0) >= 2) motifs.push(T("décès communautaires positifs"));
      return { ...a, c7, p7, motifs, niveau: motifs.length >= 2 || c7 >= 5 ? "crit" : motifs.length ? "warn" : "" };
    }).filter(a => a.motifs.length && a.c7 >= 2).sort((a, b) => (b.niveau === "crit") - (a.niveau === "crit") || b.c7 - a.c7);
  }
  function airePanel(pv, limit = 12) {
    const rows = aireAlerts(pv);
    return panel("Alerte précoce par aire de santé", T("Aires avec au moins 2 cas confirmés en 7 jours et un signal : première alerte, reprise, doublement, croissance significative, décès groupés ou communautaires"), rows.length ? table("aires-alerte", rows, [
      { k: "aire_sante", t: "Aire de santé", v: a => `<span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;background:${col(a.niveau === "crit" ? "--critical" : "--warn")}"></span>${esc(a.aire_sante)} <span class="muted small">${esc(a.zone_sante)}, ${esc(a.province)}</span>`, csv: a => a.aire_sante },
      { k: "c7", t: "Cas 7 j", num: true }, { k: "p7", t: "7 j précédents", num: true }, { k: "cas_21j", t: "Cas 21 j", num: true },
      { k: "motifs", t: "Signal", v: a => a.motifs.map(m => `<span class="badge ${a.niveau === "crit" ? "b-crit" : "b-warn"}">${esc(m)}</span>`).join(" "), csv: a => a.motifs.join(" ; ") },
      { k: "categorie", t: "Catégorie de la zone", v: a => `<span class="badge"><i style="background:${ZCOL[a.categorie] || "#ddd"}"></i>${esc(T(a.categorie || "—"))}</span>` }
    ], { search: false, limit, sort: null }) : `<div class="empty">${T("Aucune aire en alerte.")}</div>`, { fold: false, csv: "aires-alerte" });
  }
  /* ---- cascade des délais ---- */
  function cascadePanel() {
    const W = (D.delays_weekly || []).filter(w => w.n > 0), last = W.slice(-4), prev = W.slice(-8, -4);
    const med = (arr, k) => { const v = arr.map(x => x[k]).filter(x => x !== null && x !== undefined); return v.length ? v.sort((a, b) => a - b)[Math.floor(v.length / 2)] : null; };
    const P = PIL(), K = (P && P.territoires && P.territoires[pilKey2(P)] && P.territoires[pilKey2(P)].kpi) || {};
    const inv = D.lln?.surveillance?.delai_investigation;
    const steps = [
      { t: "Symptômes → notification", v: med(last, "dds_notification"), p: med(prev, "dds_notification"), cible: 2 },
      { t: "Notification → investigation", v: inv ? inv.mediane : null, p: null, cible: 1, note: inv ? `${pc(inv.pct_24h, 0)} ${T("en moins de 24 h")}` : "" },
      { t: "Symptômes → prélèvement", v: med(last, "dds_prelevement"), p: med(prev, "dds_prelevement"), cible: 3 },
      { t: "Prélèvement → résultat", v: med(last, "prelevement_resultat"), p: med(prev, "prelevement_resultat"), cible: 1 },
      { t: "Symptômes → admission / isolement", v: K.delai_isolement ? K.delai_isolement.v : med(last, "dds_admission"), p: K.delai_isolement ? K.delai_isolement.prec : med(prev, "dds_admission"), cible: 3 }
    ];
    const mx = Math.max(4, ...steps.map(s => s.v || 0));
    const body = `<div class="cascade">${steps.map(s => { const st = s.v === null || s.v === undefined ? "" : s.v <= s.cible ? "good" : s.v <= s.cible * 2 ? "warn" : "crit"; return `<div class="casc-row"><span class="casc-lbl">${T(s.t)}</span><div class="casc-bar"><i style="width:${s.v === null || s.v === undefined ? 0 : Math.min(100, 100 * s.v / mx)}%;background:${col(stCol(st))}"></i><em style="left:${Math.min(100, 100 * s.cible / mx)}%" title="${T("cible")} ≤ ${s.cible} j"></em></div><b>${s.v === null || s.v === undefined ? "—" : `${nf(s.v, 1)} j`}</b>${deltaChip(s.v, s.p, "down", { abs: true, d: 1 })}<span class="muted small">${T("cible")} ≤ ${s.cible} j${s.note ? ` · ${s.note}` : ""}</span></div>`; }).join("")}</div>
      <div class="muted small">${T("Médianes des 4 dernières semaines complètes (variation vs 4 semaines précédentes) ; le trait vertical marque la cible. Raccourcir ces délais réduit la transmission et la létalité.")}</div>`;
    return panel("Cascade des délais : du symptôme à l’isolement", T("Délais médians en jours et cibles de la riposte"), body, { fold: false, png: "cascade_delais" });
  }
  /* ---- centre de signaux ---- */
  const SIG_KEY = "hub-signaux-etat";
  const sigStates = () => { try { return JSON.parse(localGet(SIG_KEY) || "{}"); } catch (e) { return {}; } };
  const sigSet = (id, etat) => { const s = sigStates(); s[id] = { etat, date: new Date().toISOString().slice(0, 10) }; localSet(SIG_KEY, JSON.stringify(s)); };
  const sigId = s => (s.type + "|" + s.terr + "|" + s.txt).replace(/<[^>]+>/g, "").replace(/\d[\d  ,.]*/g, "#").slice(0, 160);
  function signalsAll(pv) {
    const P = PIL(); if (!P) return [];
    const out = [], terrs = pv ? [pv] : (P.ordre || ["National"]);
    terrs.forEach(t => { const X = P.territoires[t]; if (!X) return; const K = X.kpi || {};
      ((X.bulletin || {}).alertes || []).forEach(a => out.push({ sev: a.sev || 50, type: a.type || "bulletin", terr: t, txt: esc(a.texte), dec: a.decision, delai: a.delai, src: T("bulletin") }));
      if ((K.zones_nouvelles_7j?.v || 0) > 0) out.push({ sev: 85, type: "nouvelle_zone", terr: t, txt: `${T("Zones nouvellement touchées (7 j)")} : ${esc((K.zones_nouvelles_7j.liste || []).join(", "))}`, dec: T("Déployer une équipe d’intervention rapide et la vaccination en anneau"), delai: "24 h", src: T("pilotage") });
      if ((K.zones_silencieuses?.v || 0) > 0 && (t !== "National" || pv === null)) out.push({ sev: 40, type: "silence", terr: t, txt: `${T("Zones actives sans notification récente")} : ${esc((K.zones_silencieuses.liste || []).join(", "))}`, dec: T("Vérifier la transmission des données"), delai: "24 h", src: T("qualité des données") });
    });
    const zsTr = (D.tendances?.unites || []).filter(u => u.niveau === "Zone de santé" && (!pv || norm(u.province) === norm(pv)));
    zsTr.forEach(u => { const c = u.fenetres["12"]?.consensus || {}; if (c.global === "croissance") out.push({ sev: 80, type: "tendance", terr: u.province, txt: `${esc(u.nom)} : ${T("croissance significative sur 12 semaines")} (${c.croissance}/${c.n} ${T("méthodes")}, ${nf(u.fenetres["12"].cas)} ${T("cas")})`, dec: T("Vérifier la dynamique locale, renforcer la recherche active et le listage des contacts"), delai: "48 h", src: T("tendances") });
      else if (c.recent === "reprise") out.push({ sev: 65, type: "reprise", terr: u.province, txt: `${esc(u.nom)} : ${T("reprise récente possible")}`, dec: T("Investiguer les nouveaux cas et leurs liens"), delai: "72 h", src: T("tendances") }); });
    aireAlerts(pv).filter(a => a.niveau === "crit").slice(0, 10).forEach(a => out.push({ sev: 75, type: "aire", terr: a.province, txt: `${T("Aire")} ${esc(a.aire_sante)} (${esc(a.zone_sante)}) : ${a.motifs.map(esc).join(", ")} · ${nf(a.c7)} ${T("cas en 7 j")}`, dec: T("Recherche active, listage des contacts et vaccination en anneau dans l’aire"), delai: "48 h", src: T("aires") }));
    (zones() || []).filter(z => (z.contacts_non_vus || 0) >= 30).sort((a, b) => b.contacts_non_vus - a.contacts_non_vus).slice(0, 6).forEach(z => out.push({ sev: 70, type: "contacts", terr: z.province, txt: `${esc(z.zone_sante)} : ${nf(z.contacts_non_vus)} ${T("contacts non vus depuis plus de 3 jours")}`, dec: T("Retrouver les contacts perdus de vue, renforcer les équipes de suivi"), delai: "24 h", src: T("suivi des contacts") }));
    const G = (window.RISQUE_SPATIAL || D.risque_spatial || {}).profils?.[0];
    if (G) (G.zones || []).filter(z => z.niveau === "Haute urgence" && (!pv || norm(z.province) === norm(pv))).slice(0, 6).forEach(z => out.push({ sev: 55, type: "invasion", terr: z.province, txt: `${esc(z.zone)} : ${T("zone indemne en haute urgence (risque d’invasion)")}`, dec: T("Préparer la zone : surveillance, PCI, stocks, équipes"), delai: "7 j", src: T("risque spatial") }));
    (D.preprocessing?.avertissements || []).filter(w => /^ALERTE/.test(w)).forEach(w => out.push({ sev: 60, type: "donnees", terr: "National", txt: esc(w), dec: T("Corriger à la source"), delai: "48 h", src: T("qualité des données") }));
    const st = sigStates();
    return out.map(s => { s.id = sigId(s); s.etat = (st[s.id] || {}).etat || "nouveau"; s.date = P.date; return s; }).sort((a, b) => b.sev - a.sev);
  }
  const SIG_ET = { nouveau: ["Nouveau", "b-crit"], encours: ["En cours", "b-warn"], clos: ["Clos", "b-good"] };
  const sigNew = () => signalsAll(S.province === "Toutes" ? null : S.province).filter(s => s.etat === "nouveau" && s.sev >= 75).length;
  function signauxView() {
    const pv = S.province === "Toutes" ? null : S.province;
    const all = signalsAll(pv); let rows = all; if (S.sgEtat !== "tous") rows = rows.filter(r => r.etat === S.sgEtat);
    const counts = { nouveau: 0, encours: 0, clos: 0 }; all.forEach(r => counts[r.etat]++);
    const sevCls = s => s >= 80 ? "crit" : s >= 60 ? "warn" : "info";
    return `
    <div class="grid g3">${kpi("Signaux nouveaux", nf(counts.nouveau), T("à examiner"), { cls: counts.nouveau ? "alert" : "", color: "--critical" })}${kpi("En cours de traitement", nf(counts.encours), T("action engagée"), { color: "--warn" })}${kpi("Clos", nf(counts.clos), T("réglés ou sans suite"), { color: "--good" })}</div>
    <div class="flex" style="margin-bottom:12px"><label class="field">${T("État")}<select data-state="sgEtat">${[["tous", "Tous"], ["nouveau", "Nouveau"], ["encours", "En cours"], ["clos", "Clos"]].map(([v, l]) => `<option value="${v}" ${S.sgEtat === v ? "selected" : ""}>${T(l)}</option>`).join("")}</select></label><span class="muted small">${T("L’état est enregistré sur cet ordinateur (navigateur) ; il sert au suivi d’une réunion à l’autre.")}</span></div>
    ${panel("Centre de signaux", T("Tous les signaux générés automatiquement (bulletin, tendances, aires, contacts, risque d’invasion, données), classés par gravité, avec la décision proposée et le délai"), rows.length ? `<div class="alerts">${rows.map(a => `<div class="alert-item ${sevCls(a.sev)} ${a.etat === "clos" ? "sig-clos" : ""}"><span class="ic">${sevCls(a.sev) === "info" ? "i" : "!"}</span><div><div><b>${esc(a.terr)}</b> · ${a.txt} <span class="badge ${SIG_ET[a.etat][1]}">${T(SIG_ET[a.etat][0])}</span></div>${a.dec ? `<div class="small"><b>${T("Décision")} :</b> ${esc(a.dec)}${a.delai ? ` · <span class="muted">${T("délai")} ${esc(a.delai)}</span>` : ""}</div>` : ""}<div class="muted small">${T("source")} : ${esc(a.src)} · ${dfmt(a.date)} · <button class="btn sm" type="button" data-sig="${esc(a.id)}" data-etat="encours">${T("En cours")}</button> <button class="btn sm" type="button" data-sig="${esc(a.id)}" data-etat="clos">${T("Clore")}</button> <button class="btn sm" type="button" data-sig="${esc(a.id)}" data-etat="nouveau">${T("Rouvrir")}</button></div></div></div>`).join("")}</div>` : `<div class="empty">${T("Aucun signal.")}</div>`, { fold: false })}`;
  }
  /* ---- phrases de lecture automatiques sous les graphiques ---- */
  const weekStartOf = s => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  function lectureSerie(rows, key, o = {}) {
    const v = rows.map(r => Number(r[key])).filter(x => Number.isFinite(x));
    if (v.length < 4) return "";
    const n = Math.min(o.n || 4, Math.floor(v.length / 2)), last = v.slice(-n), prev = v.slice(-2 * n, -n);
    const agg = a => o.mean ? a.reduce((s, x) => s + x, 0) / a.length : a.reduce((s, x) => s + x, 0);
    const L = agg(last), Pp = agg(prev), d = Pp ? 100 * (L - Pp) / Pp : null;
    const dir = d === null ? "stable" : Math.abs(d) < 5 ? "stable" : d > 0 ? "hausse" : "baisse";
    const good = dir === "stable" ? null : (o.better === "up" ? dir === "hausse" : dir === "baisse");
    const cls = dir === "stable" ? "" : good ? "good" : "crit";
    const f = x => o.fmt ? o.fmt(x) : nf(x, o.d || 0);
    const txt = `${T(o.label || "")} : <b>${f(L)}</b> ${T("sur les")} ${n} ${T(o.unit || "dernières semaines complètes")} ${T("contre")} ${f(Pp)} ${T("sur les")} ${n} ${T(o.unit === "derniers jours" ? "précédents" : "précédentes")}${d === null ? "" : ` (<b class="${cls}">${d > 0 ? "+" : ""}${nf(d, 0)} %</b>)`} : ${dir === "stable" ? T("situation stable") : good ? T("amélioration") : T("dégradation")}.${o.extra ? " " + o.extra : ""}`;
    return `<div class="notice lecture ${cls === "crit" ? "crit" : ""}"><b>${T("Lecture")} :</b> ${txt}</div>`;
  }
  const LECTURES = {
    "#c-epi": () => lectureSerie((D.weekly || []).filter(x => x.confirmes !== null && x.week < weekStartOf(D.meta.cutoff)), "confirmes", { label: "Cas confirmés", better: "down" }),
    "#c-pil-epi": () => lectureSerie((D.weekly || []).filter(x => x.confirmes !== null && x.week < weekStartOf(D.meta.cutoff)), "confirmes", { label: "Cas confirmés", better: "down" }),
    "#c-im-epi": () => lectureSerie((D.weekly || []).filter(x => x.confirmes !== null && x.week < weekStartOf(D.meta.cutoff)), "confirmes", { label: "Cas confirmés", better: "down" }),
    "#c-lab2": () => lectureSerie((D.lab_weekly || []).filter(x => x.tests > 20), "positivite_pct", { label: "Positivité", better: "down", mean: true, d: 1, fmt: v => pc(v, 1), extra: T("Une positivité qui monte à nombre de tests stable signale une transmission en hausse.") }),
    "#c-fu2": () => lectureSerie((D.followup_trend || []).filter(x => x.province === (S.province === "Toutes" ? "Toutes" : S.province) && x.contacts_a_suivre > 0).slice(-14), "taux_vus_pct", { label: "Contacts vus", better: "up", mean: true, n: 7, unit: "derniers jours", d: 0, fmt: v => pc(v, 0), extra: T("Cible : 95 % des contacts vus chaque jour.") })
  };
  function placeLectures() {
    Object.entries(LECTURES).forEach(([sel, fn]) => { const el = document.querySelector(sel); if (!el || (el.nextElementSibling && el.nextElementSibling.classList && el.nextElementSibling.classList.contains("lecture"))) return; let html = ""; try { html = fn(); } catch (e) { html = ""; } if (html) el.insertAdjacentHTML("afterend", html); });
  }
  /* ---- panneaux ajoutés en fin de page (phases 2-3) ---- */
  const EXTRA_PANELS = {
    territories: () => phasePanel(S.province === "Toutes" ? null : S.province, false),
    riskzones: () => airePanel(S.province === "Toutes" ? null : S.province, 40),
    pilotage: () => cascadePanel(),
    alerts: () => cascadePanel(),
    followup: () => `<div class="notice"><b>${T("Cibles")} :</b> ${T("≥ 95 % des contacts vus chaque jour, ≥ 80 % des nouveaux cas déjà listés comme contacts, 0 contact perdu de vue depuis plus de 3 jours. Les cellules colorées du tableau indiquent l’écart à la cible.")}</div>`
  };
  /* ---- parties du jeu de données chargées à la demande ---- */
  const PARTS_FOR = { "crb-syn": "parcours", "crb-multi": "parcours", "crb-trans": "parcours", "crb-surv": "parcours", "crb-spat": "parcours", "crb-grav": "parcours", "crb-prev": "parcours", "crb-interv": "parcours", "crb-adv": "parcours", index: "parcours", journey: "parcours", recon: "parcours", chains: "parcours", vaccycles: "parcours", followup: "parcours", superspreading: "parcours", rings: "parcours", forecast: "previsions", indicateurs: "indicateurs" };
  function partMissing(tab) { const need = PARTS_FOR[tab]; if (!need) return null; const keys = ((D.meta && D.meta.parts) || {})[need]; if (!keys) return null; return keys.some(k => !(k in D)) ? need : null; }
  function loadPart(name) {
    let f = []; try { f = JSON.parse(sessionStorage.getItem("hub-parts") || "[]"); } catch (e) { f = []; }
    // garde-fou : si la partie a déjà été demandée (rechargement précédent) et manque encore, on ne recharge pas en boucle
    if (f.includes(name) || (window.HUB_PARTS_ECHEC || []).includes(name)) {
      $("#content").innerHTML = `<div class="empty">${T("Données détaillées indisponibles pour cette page (chargement de la partie « {0} » impossible). Rechargez la page ou lancez l’actualisation complète.").replace("{0}", name)}</div>`;
      return;
    }
    f.push(name); try { sessionStorage.setItem("hub-parts", JSON.stringify(f)); } catch (e) { /* stockage indisponible */ }
    location.reload();
  }
  /* ---- mode réunion ---- */
  /* ---- Mode décision (2026-12-17) : méthodes, définitions, sous-titres explicatifs et longues notes sont masqués et ne se
     lisent qu'après un clic ; le bouton « Explications » de l'en-tête les affiche tous ---- */
  const TXT_SUB_MAX = 80, TXT_CLAMP_MIN = 220;
  function compactTexts() {
    const root = $("#content"); if (!root) return;
    const foldBtn = () => `<button class="btn sm fold-btn" type="button" data-fold>${T("Afficher")} ▾</button>`;
    /* panneaux de texte (méthode, limites, définitions…) repliés */
    $$("#content .panel.prose-panel").forEach(p => {
      if (p.dataset.txt) return; p.dataset.txt = "1";
      if (!p.classList.contains("folded")) { p.classList.add("folded"); const tools = p.querySelector(".panel-tools"); if (tools && !tools.querySelector("[data-fold]")) tools.insertAdjacentHTML("beforeend", foldBtn()); }
    });
    /* blocs de prose (gsProse) repliés sous leur titre */
    $$("#content section.prose-block").forEach(b => {
      if (b.dataset.txt) return; b.dataset.txt = "1";
      b.classList.add("folded"); const h = b.querySelector(":scope > h2"); if (h) h.insertAdjacentHTML("afterend", foldBtn()); else b.insertAdjacentHTML("afterbegin", foldBtn());
    });
    /* sous-titres explicatifs des panneaux : visibles au clic sur ⓘ (le bouton du glossaire sert aussi) */
    $$("#content .panel > .panel-head > div > p").forEach(sub => {
      if (sub.dataset.txt) return; sub.dataset.txt = "1";
      const txt = (sub.textContent || "").trim();
      if (txt.length <= TXT_SUB_MAX || sub.querySelector("button,select,input,label")) return;
      const panel = sub.closest(".panel"); if (!panel || panel.classList.contains("prose-panel")) return;
      sub.classList.add("sub-fold");
      const tools = panel.querySelector(":scope > .panel-head > .panel-tools"); if (!tools) return;
      const help = tools.querySelector(".help-btn");
      if (help) help.dataset.subfold = "1"; else tools.insertAdjacentHTML("afterbegin", `<button class="btn sm help-btn" type="button" data-subfold="1" title="${T("Explication")}">ⓘ</button>`);
    });
    /* notices et notes longues : deux lignes puis « Lire la suite » */
    $$("#content .notice, #content p.small, #content div.small, #content .ap-part, #content .map-cap, #content .interp, #content .method-box, #content .help-box").filter(el => !el.classList.contains("no-clamp")).forEach(el => {
      if (el.dataset.txt || el.closest(".clamp, .prose-block, .prose-panel, .kpi")) return; el.dataset.txt = "1";
      if ((el.textContent || "").trim().length < TXT_CLAMP_MIN || el.querySelector("button,select,input")) return;
      el.classList.add("clamp");
      el.insertAdjacentHTML("afterend", `<button class="btn sm clamp-btn" type="button" data-clamp>${T("Lire la suite")} ▾</button>`);
    });
  }
  function applyTextes(on) { document.documentElement.classList.toggle("explications", !!on); localSet("hub-explications", on ? "1" : "0"); const b = $("#textes-toggle"); if (b) { b.classList.toggle("on", !!on); b.textContent = `${on ? "▣" : "▢"} ${T("Explications")}`; } }
  function applyReunion(on) { document.documentElement.classList.toggle("reunion", !!on); localSet("hub-reunion", on ? "1" : "0"); const b = $("#reunion-toggle"); if (b) { b.classList.toggle("on", !!on); b.textContent = `${on ? "▣" : "▢"} ${T("Réunion")}`; } }

  /* ================= CROISSANCE OU DÉCROISSANCE : top 10 par catégorie, classement par points, carte (2026-11-29) ================= */
  const TCOL = { croissance: "#c6303e", decroissance: "#1f9d6a", stable: "#e8b43a", na: "#d9d6cf" };
  const TCAT = [["croissance", "Croissance significative"], ["decroissance", "Décroissance significative"], ["stable", "Stable / non significatif"], ["na", "Non applicable"]];
  const tcOf = cs => (cs && (cs.ensemble || cs.global)) || "na";
  const tcPts = cs => cs && cs.points !== undefined && cs.points !== null ? cs.points : (cs && cs.n ? Math.round(50 + 50 * ((cs.croissance - cs.decroissance) / cs.n)) : null);
  function tendRows(niv, f) {
    const TD = D.tendances; if (!TD) return [];
    const pv = S.province === "Toutes" ? null : S.province;
    return TD.unites.filter(u => u.niveau === niv && (niv === "National" || !pv || norm(u.province) === norm(pv)) && (niv !== "Aire de santé" || !S.tsZone || norm(u.zone) === norm(S.tsZone))).map(u => {
      const r = u.fenetres[f] || {}, cs = r.consensus || {}, nb = (r.resultats || []).find(x => x.id === "nb"), ts = (r.resultats || []).find(x => x.id === "theilsen");
      return { k: trKey(u), niveau: niv, nom: u.nom, province: u.province, zone: u.zone, aire: u.aire, label: trLabel(u), cas: r.cas || 0, n: r.n || 0, cat: r.applicable ? tcOf(cs) : "na", pts: r.applicable ? tcPts(cs) : null, score: cs.score, up: cs.croissance, down: cs.decroissance, tot: cs.n, recent: cs.recent || "aucun", pct: nb && nb.est !== null && nb.est !== undefined ? nb.est : null, pente: ts && ts.est !== null && ts.est !== undefined ? ts.est : null, var: r.variation_obs };
    });
  }
  const tcBadge = c => `<span class="badge" style="background:${TCOL[c]}22;color:${c === "stable" ? "#7a5a00" : c === "na" ? "var(--muted)" : TCOL[c]}"><i style="background:${TCOL[c]}"></i>${esc(T((TCAT.find(x => x.x === c) || TCAT.find(x => x[0] === c) || ["", ""])[1]))}</span>`;
  const ptsBar = p => p === null || p === undefined ? "—" : `<span class="pts"><i style="width:${p}%;background:${p >= 67 ? TCOL.croissance : p <= 33 ? TCOL.decroissance : TCOL.stable}"></i><b>${nf(p)}</b></span>`;
  function tendSyntheseView() {
    const TD = D.tendances; if (!TD || !TD.unites) return `<div class="empty">${T("Tendances non calculées : relancez l’actualisation complète.")}</div>`;
    const f = TD.fenetres.includes(S.tsF) ? S.tsF : "12", niv = S.tsNiv;
    const zCount = {}; TD.unites.filter(u => u.niveau === "Aire de santé" && (S.province === "Toutes" || norm(u.province) === norm(S.province))).forEach(u => { zCount[u.zone] = (zCount[u.zone] || 0) + 1; });
    const zonesOf = Object.keys(zCount).sort((a, b) => zCount[b] - zCount[a] || a.localeCompare(b));
    const rows = tendRows(niv, f);
    const sel = `<div class="flex" style="margin-bottom:12px">
      <label class="field">${T("Niveau")}<select data-state="tsNiv">${["Province", "Zone de santé", "Aire de santé"].map(x => `<option value="${x}" ${niv === x ? "selected" : ""}>${T(x)}</option>`).join("")}</select></label>
      ${niv === "Aire de santé" ? `<label class="field">${T("Zone de santé")}<select data-state="tsZone"><option value="">${T("Toutes")}</option>${zonesOf.map(z => `<option ${S.tsZone === z ? "selected" : ""}>${esc(z)}</option>`).join("")}</select></label>` : ""}
      <label class="field">${T("Fenêtre")}<select data-state="tsF">${TD.fenetres.map(x => `<option value="${x}" ${f === x ? "selected" : ""}>${T(TRF[x] || x)}</option>`).join("")}</select></label>
      ${TD.fichiers?.excel && !isPublic ? `<a class="btn sm" href="${esc(TD.fichiers.excel)}${VQ()}" download>⤓ ${T("Classeur Excel")}</a>` : ""}
      <span class="muted small">${nf(rows.length)} ${T("unités")} · ${T("verdict d’ensemble pondéré (boosting) ; points : 100 = croissance unanime, 50 = stable, 0 = décroissance unanime")}</span>
    </div>`;
    const cnt = Object.fromEntries(TCAT.map(([c]) => [c, rows.filter(r => r.cat === c).length]));
    const kp = `<div class="grid g4">${TCAT.map(([c, l]) => kpi(l, nf(cnt[c]), `${T("sur")} ${nf(rows.length)} ${T(niv === "Province" ? "provinces" : niv === "Zone de santé" ? "zones de santé" : "aires de santé")}`, { color: c === "croissance" ? "--critical" : c === "decroissance" ? "--good" : c === "stable" ? "--warn" : "--muted", cls: c === "croissance" && cnt[c] ? "alert" : "" })).join("")}</div>`;
    const sorter = { croissance: (a, b) => (b.pts - a.pts) || (b.cas - a.cas), decroissance: (a, b) => (a.pts - b.pts) || (b.cas - a.cas), stable: (a, b) => (b.cas - a.cas), na: (a, b) => (b.cas - a.cas) };
    const topCols = c => [{ k: "rang", t: "#", num: true }, { k: "label", t: "Unité", v: r => `<a href="#" data-tdet="${esc(r.k)}">${esc(r.label)}</a>` }, { k: "cas", t: "Cas", num: true },
      ...(c === "na" ? [{ k: "n", t: "Semaines", num: true }] : [{ k: "pts", t: "Points", v: r => ptsBar(r.pts), sortv: r => r.pts }, { k: "up", t: "↑ / ↓ / total", v: r => r.tot ? `${r.up} / ${r.down} / ${r.tot}` : "—" }, { k: "pct", t: "%/sem (binomiale nég.)", num: true, v: r => r.pct === null ? "—" : pctS(r.pct) }, { k: "recent", t: "Signal récent", v: r => r.recent === "aucun" ? "—" : badge((TRR[r.recent] || {}).t || r.recent, (TRR[r.recent] || {}).c || "") }])];
    const tops = TCAT.map(([c, l]) => { const rs = rows.filter(r => r.cat === c).sort(sorter[c]).slice(0, 10).map((r, i) => ({ ...r, rang: i + 1 }));
      return panel(`Top 10 · ${l}`, `${nf(cnt[c])} ${T("unités dans cette catégorie")}`, rs.length ? table("tt-" + c, rs, topCols(c), { search: false, limit: 10, sort: null }) : `<div class="empty">${T("Aucune unité.")}</div>`, { csv: "tt-" + c, fold: false, cls: "top-" + c }); }).join("");
    const ranking = rows.filter(r => r.pts !== null).sort((a, b) => (b.pts - a.pts) || (b.cas - a.cas)).map((r, i) => ({ ...r, rang: i + 1 }));
    const rk = panel("Classement par points de tendance", T("Toutes les unités applicables, du plus fort signal de croissance (100) au plus fort signal de décroissance (0) ; 50 = stable ; cliquer une unité pour le détail des méthodes"),
      table("tt-rank", ranking, [{ k: "rang", t: "Rang", num: true }, { k: "label", t: "Unité", v: r => `<a href="#" data-tdet="${esc(r.k)}">${esc(r.label)}</a>` }, { k: "cat", t: "Catégorie", v: r => tcBadge(r.cat), sortv: r => ({ croissance: 3, stable: 2, decroissance: 1 }[r.cat] || 0) },
        { k: "pts", t: "Points", v: r => ptsBar(r.pts), sortv: r => r.pts }, { k: "cas", t: "Cas (fenêtre)", num: true }, { k: "up", t: "↑ / ↓ / total", v: r => r.tot ? `${r.up} / ${r.down} / ${r.tot}` : "—", sortv: r => (r.up || 0) - (r.down || 0) },
        { k: "pct", t: "%/sem (binomiale nég.)", num: true, v: r => r.pct === null ? "—" : pctS(r.pct), sortv: r => r.pct }, { k: "pente", t: "Pente (cas/sem, Theil-Sen)", num: true, d: 1, v: r => r.pente === null ? "—" : nf(r.pente, 1) }, { k: "var", t: "Variation observée", num: true, v: r => r.var === null || r.var === undefined ? "—" : pctS(r.var), sortv: r => r.var },
        { k: "recent", t: "Signal récent", v: r => r.recent === "aucun" ? "—" : badge((TRR[r.recent] || {}).t || r.recent, (TRR[r.recent] || {}).c || "") }], { sort: null, limit: 100 }), { csv: "tt-rank", fold: false });
    const W = TD.poids || [], noms = Object.fromEntries((TD.methodes || []).map(m => [m.id, m.nom]));
    const wp = W.length ? panel("Poids de l’ensemble (boosting)", esc(T(TD.methode_ensemble || "")), table("tt-poids", W.map(w => ({ ...w, nom: noms[w.id] || w.id })), [{ k: "nom", t: "Méthode" }, { k: "erreur", t: "Erreur (banc d’essai)", num: true, v: w => w.erreur === null || w.erreur === undefined ? "—" : pc(100 * w.erreur, 0) }, { k: "poids", t: "Poids", num: true, d: 2 }, { k: "poids_norm", t: "Poids normalisé", v: w => w.poids_norm === undefined ? "—" : pc(100 * w.poids_norm, 0), sortv: w => w.poids_norm }], { search: false, sort: "poids", limit: 20 }), { csv: "tt-poids" }) : "";
    return sel + kp + `<div class="grid g2 tops">${tops}</div>` + rk + wp;
  }
  function tendCarteView() {
    const TD = D.tendances; if (!TD || !TD.unites) return `<div class="empty">${T("Tendances non calculées : relancez l’actualisation complète.")}</div>`;
    const f = TD.fenetres.includes(S.tcF) ? S.tcF : "12", niv = S.tcNiv;
    const zCount = {}; TD.unites.filter(u => u.niveau === "Aire de santé" && (S.province === "Toutes" || norm(u.province) === norm(S.province))).forEach(u => { zCount[u.zone] = (zCount[u.zone] || 0) + 1; });
    const zonesOf = Object.keys(zCount).sort((a, b) => zCount[b] - zCount[a] || a.localeCompare(b));
    if (niv === "Aire de santé" && !zonesOf.includes(S.tcZone)) S.tcZone = zonesOf[0] || "";
    const rows = tendRows(niv === "Aire de santé" ? "Aire de santé" : niv, f);
    if (niv === "Aire de santé") rows.forEach(() => 0);
    const cnt = Object.fromEntries(TCAT.map(([c]) => [c, 0]));
    const feats = niv === "Aire de santé" ? (zrAireFeats(S.province === "Toutes" ? (TD.unites.find(u => u.niveau === "Zone de santé" && u.nom === S.tcZone) || {}).province : S.province, S.tcZone) || null) : (D.map_zones || []).filter(x => S.province === "Toutes" || norm(x.province) === norm(S.province));
    (feats || []).forEach(x => { const c = tcFeat(x, niv, rows); cnt[c]++; });
    const sel = `<div class="flex" style="margin-bottom:12px">
      <label class="field">${T("Niveau")}<select data-state="tcNiv">${["Province", "Zone de santé", "Aire de santé"].map(x => `<option value="${x}" ${niv === x ? "selected" : ""}>${T(x)}</option>`).join("")}</select></label>
      ${niv === "Aire de santé" ? `<label class="field">${T("Zone de santé")}<select data-state="tcZone">${zonesOf.map(z => `<option ${S.tcZone === z ? "selected" : ""}>${esc(z)}</option>`).join("")}</select></label>` : ""}
      <label class="field">${T("Fenêtre")}<select data-state="tcF">${TD.fenetres.map(x => `<option value="${x}" ${f === x ? "selected" : ""}>${T(TRF[x] || x)}</option>`).join("")}</select></label>
      <span class="muted small">${T("Mêmes contours que les menus Territoires et Zones à risque (zones GRID3, aires de santé) ; cliquer une unité pour le détail des méthodes")}</span>
    </div>`;
    const leg = `<div class="legend">${TCAT.map(([c, l]) => `<span><i style="background:${TCOL[c]}"></i>${esc(T(l))} <b>${nf(cnt[c])}</b></span>`).join("")}</div>`;
    const body = niv === "Aire de santé" && !feats ? `<div class="empty">${T("Chargement des contours des aires de santé…")}</div>` : `<div id="c-tend-map"></div>`;
    return sel + panel(`${T("Carte des tendances")} · ${T(niv)} · ${T(TRF[f] || f)}`, T("Couleur = verdict d’ensemble pondéré des 15 méthodes sur la fenêtre choisie"), leg + body, { png: "carte_tendances", fold: false });
  }
  function tcFeat(x, niv, rows) {
    if (niv === "Province") { const r = rows.find(u => norm(u.nom) === norm(x.province)); return r ? r.cat : "na"; }
    if (niv === "Zone de santé") { const r = rows.find(u => norm(u.nom) === norm(x.data_zone)); return r ? r.cat : "na"; }
    const r = rows.find(u => norm(u.nom) === norm(x.data_zone) && norm(u.zone) === norm(S.tcZone)); return r ? r.cat : "na";
  }
  function tendCarteCharts() {
    const el = $("#c-tend-map"); if (!el) return;
    const TD = D.tendances, f = TD.fenetres.includes(S.tcF) ? S.tcF : "12", niv = S.tcNiv;
    const rows = tendRows(niv, f);
    const rowOf = x => niv === "Province" ? rows.find(u => norm(u.nom) === norm(x.province)) : niv === "Zone de santé" ? rows.find(u => norm(u.nom) === norm(x.data_zone)) : rows.find(u => norm(u.nom) === norm(x.data_zone) && norm(u.zone) === norm(S.tcZone));
    const code = { croissance: 3, stable: 2, decroissance: 1, na: null };
    const tipOf = x => { const r = rowOf(x); return `<b>${esc(niv === "Province" ? x.province : x.data_zone)}</b>${r ? `<div class="row"><span>${T("Catégorie")}</span><b>${esc(T((TCAT.find(c => c[0] === r.cat) || ["", ""])[1]))}</b></div><div class="row"><span>${T("Points")}</span><b>${nf(r.pts)}</b></div><div class="row"><span>${T("Cas (fenêtre)")}</span><b>${nf(r.cas)}</b></div><div class="row"><span>↑ / ↓ / total</span><b>${r.up} / ${r.down} / ${r.tot}</b></div>` : `<div class="muted">${T("Non applicable")}</div>`}`; };
    if (niv === "Aire de santé") {
      const pv = S.province === "Toutes" ? (TD.unites.find(u => u.niveau === "Zone de santé" && u.nom === S.tcZone) || {}).province : S.province;
      const feats = zrAireFeats(pv, S.tcZone) || [];
      Ch.choropleth(el, { features: feats, allFeatures: feats, focus: false, inset: false, countLabel: T("aires"), value: x => { const r = rowOf(x); return r ? code[r.cat] : null; }, colorFn: (v, x) => TCOL[(rowOf(x) || {}).cat || "na"],
        onClick: x => { const r = rowOf(x); if (r) { S.trNiv = "Aire de santé"; S.trU = r.k; S.trF = f; go("tendances"); } }, legendTitle: T("Catégorie de tendance"), legend: TCAT.map(([c, l]) => ({ color: TCOL[c], label: T(l), count: feats.filter(x => (rowOf(x) || {}).cat === c || (!rowOf(x) && c === "na")).length })),
        labelMode: "all", labelIf: x => !!rowOf(x), labelRank: x => (rowOf(x) || {}).cas || 0, labelText: x => `${x.data_zone} · ${nf((rowOf(x) || {}).pts)}`, tip: tipOf, unit: T("catégorie") });
      return;
    }
    const feats = (D.map_zones || []).filter(x => S.province === "Toutes" || norm(x.province) === norm(S.province));
    Ch.choropleth(el, { features: feats, allFeatures: D.map_zones || feats, focus: true, focusIf: x => !!rowOf(x), inset: true, countLabel: T("zones"),
      insetProvinces: [...new Set(feats.filter(x => !!rowOf(x)).map(x => x.province))], insetLabel: T("Province(s) concernée(s)"),
      value: x => { const r = rowOf(x); return r ? code[r.cat] : null; }, colorFn: (v, x) => TCOL[(rowOf(x) || {}).cat || "na"],
      onClick: x => { const r = rowOf(x); if (r) { S.trNiv = niv; S.trU = r.k; S.trF = f; go("tendances"); } },
      legendTitle: T("Catégorie de tendance"), legend: TCAT.map(([c, l]) => ({ color: TCOL[c], label: T(l), count: feats.filter(x => ((rowOf(x) || {}).cat || "na") === c).length })), tip: tipOf, unit: T("catégorie") });
  }

  /* ================= MODÈLE SEIHDR v2 (9 états, 6 leviers) : paramètres, projection interactive, contrôle optimal, méthodologie (2026-11-30) ================= */
  const SEI = () => D.seihdr || null;
  const seiUnits = () => (SEI()?.unites || []);
  const seiUnit = () => { const us = seiUnits(); return us.find(u => u.nom === S.seU) || us[0] || null; };
  const seiL = (fr, en) => lang === "en" ? en : fr;
  const SEI_ORIG = { donnees: ["Données du National", "--good"], donnees_repli: ["Données (repli province / national)", "--accent"], litterature: ["Littérature", "--s2"], hypothese: ["Hypothèse", "--warn"], saisi: ["À saisir / saisi", "--critical"] };
  const SEI_COL = { communaute: "#1f9d6a", detection: "#2a6fdb", traitement: "#e8b43a", inhumation: "#c6303e", pci: "#7c3aed", vaccination: "#0e9aa7" };
  const LEV_KEYS = () => (SEI()?.leviers || ["communaute", "detection", "traitement", "inhumation", "pci", "vaccination"]);
  const LEVIERS_FR_JS = () => (SEI()?.leviers_fr || {});
  const ETATS_JS = () => (SEI()?.etats || ["S", "V", "E", "IU", "ID", "H", "D", "R", "B", "M", "C", "K"]);
  const seiOver = () => { try { return JSON.parse(localGet("hub-seihdr-params") || "{}") || {}; } catch (e) { return {}; } };
  const seiVals = u => { const o = seiOver(); const v = {}; for (const k in u.parametres) v[k] = (o[k] !== undefined && o[k] !== null && o[k] !== "") ? Number(o[k]) : u.parametres[k].valeur; return v; };
  const seiLev = () => { if (!S.seLev) S.seLev = {}; LEV_KEYS().forEach(k => { if (S.seLev[k] === undefined) S.seLev[k] = 0; }); return S.seLev; };
  /* --- même formulation que scripts/seihdr.py --- */
  function seiTaux(v, N, ctl, partPop) {
    const p = { N };
    p.sigma = 1 / Math.max(v.incubation_j, 1);
    const pH = Math.min(Math.max(v.part_hospitalisee, .02), .98), cfrc = Math.min(Math.max(v.letalite_communautaire, .01), .99), cfrh = Math.min(Math.max(v.letalite_cte, .01), .99);
    const rc = 1 / (cfrc * v.duree_symptomes_deces_j + (1 - cfrc) * v.duree_symptomes_guerison_j);
    p.delta = cfrc * rc; p.gamma = (1 - cfrc) * rc;
    p.alpha0 = 1 / Math.max(v.delai_detection_j, .5); p.alpha_max = Math.max(p.alpha0, 1 / Math.max(ctl.delai_detection_min_j || 1.5, .25));
    p.tau = pH * (p.gamma + p.delta) / (1 - pH);
    p.r_H = 1 / (cfrh * v.duree_cte_deces_j + (1 - cfrh) * v.duree_cte_sortie_j); p.delta_H = cfrh * p.r_H; p.gamma_H = (1 - cfrh) * p.r_H;
    p.kappa0 = 1 / Math.max(v.delai_inhumation_j, .25); p.kappa_max = Math.max(p.kappa0, 1 / Math.max(ctl.delai_inhumation_min_j || .5, .1));
    p.rho_ID = v.transmission_relative_detecte; p.rho_H = v.transmission_relative_cte; p.rho_D = v.transmission_relative_funeraire;
    p.p_eds = Math.min(Math.max(v.part_eds || 0, 0), 1); p.eta1 = v.effet_max_communautaire; p.eta5 = v.effet_max_pci; p.eta6 = v.effet_max_vaccination || 0; p.eps = v.efficacite_vaccin; p.e_tr = v.reduction_letalite_traitement;
    p.cap_vacc = Math.max((v.capacite_vaccination_jour || 0) * partPop, 0); p.lits = Math.max(v.lits_cte || 0, 0);
    p.pH = pH; p.cfr_c = cfrc; p.cfr_h = cfrh; p.a_U = p.alpha0 + p.gamma + p.delta; p.a_D = p.tau + p.gamma + p.delta; p.part_detectee = p.alpha0 / p.a_U;
    return p;
  }
  function seiLeviers(p, u) {
    const alpha = p.alpha0 + u[1] * (p.alpha_max - p.alpha0), dH = p.delta_H * (1 - p.e_tr * u[2]), gH = p.r_H - dH, kap = p.kappa0 + u[3] * (p.kappa_max - p.kappa0);
    return { alpha, dH, gH, kap, fI: (1 - p.eta1 * u[0]) * (1 - p.eps * p.eta6 * u[5]), fH: p.rho_H * (1 - p.eta5 * u[4]), fD: p.rho_D * (1 - p.p_eds) * (1 - u[3]), vacc: u[5] * p.cap_vacc };
  }
  function seiSejours(p, u) {
    const L = seiLeviers(p, u), aU = L.alpha + p.gamma + p.delta, aD = p.tau + p.gamma + p.delta, b = p.r_H;
    const tIU = 1 / aU, tID = (L.alpha / aU) / aD, tH = (L.alpha / aU) * (p.tau / aD) / b, tD = (p.delta * tIU + p.delta * tID + L.dH * tH) / L.kap;
    return { tIU, tID, tH, tD, L };
  }
  const Z6 = [0, 0, 0, 0, 0, 0];
  function seiR0(beta, p, sfrac = 1, u = Z6) { const s = seiSejours(p, u); return sfrac * beta * (s.L.fI * (s.tIU + p.rho_ID * s.tID) + s.L.fH * s.tH + s.L.fD * s.tD); }
  function seiRhs(y, beta, p, u) {
    const [Sx, V, E, IU, ID, H, Dd, R] = y, L = seiLeviers(p, u);
    const Nv = Sx + V + E + IU + ID + H + R, lam = Nv > 0 ? beta * (L.fI * (IU + p.rho_ID * ID) + L.fH * H + L.fD * Dd) / Nv : 0;
    const nuS = Math.min(L.vacc, Sx), inc = p.sigma * E, det = L.alpha * IU, dec = p.delta * (IU + ID) + L.dH * H, infS = lam * Sx, infV = (1 - p.eps) * lam * V;
    return [-infS - nuS, nuS - infV, infS + infV - inc, inc - (L.alpha + p.gamma + p.delta) * IU, det - (p.tau + p.gamma + p.delta) * ID, p.tau * ID - (L.gH + L.dH) * H, dec - L.kap * Dd, p.gamma * (IU + ID) + L.gH * H, L.kap * Dd, dec, inc, det];
  }
  function seiSim(y0, beta, p, T, dt, u) {
    const n = Math.round(T / dt), Y = [y0.slice()]; let y = y0.slice();
    const add = (a, b, h) => a.map((v, i) => v + h * b[i]);
    for (let i = 0; i < n; i++) {
      const k1 = seiRhs(y, beta, p, u), k2 = seiRhs(add(y, k1, dt / 2), beta, p, u), k3 = seiRhs(add(y, k2, dt / 2), beta, p, u), k4 = seiRhs(add(y, k3, dt), beta, p, u);
      y = y.map((v, j) => Math.max(0, v + dt / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])));
      Y.push(y);
    }
    return Y;
  }
  function seiResume(Y, dt, p, u) {
    const L = seiLeviers(p, u), k = Math.round(7 / dt);
    const hebdo = [], hebdoInf = []; for (let i = k; i < Y.length; i += k) { hebdo.push(Y[i][11] - Y[i - k][11]); hebdoInf.push(Y[i][10] - Y[i - k][10]); }
    const inc = Y.map((r, i) => i ? (r[10] - Y[i - 1][10]) / dt : 0), det = Y.map((r, i) => i ? (r[11] - Y[i - 1][11]) / dt : 0);
    let ip = 0; inc.forEach((v, i) => { if (v > inc[ip]) ip = i; });
    let ih = 0; Y.forEach((r, i) => { if (r[5] > Y[ih][5]) ih = i; });
    const last = Y[Y.length - 1];
    return { hebdo, hebdoInf, cas: last[10] - Y[0][10], det: last[11] - Y[0][11], deces: last[9] - Y[0][9], vaccines: last[1] - Y[0][1], picJour: ip * dt, picCasJour: inc[ip], picDetJour: Math.max(...det), picCasSem: hebdo.length ? Math.max(...hebdo) : null,
             picLits: Y[ih][5], picLitsJour: ih * dt, picInh: Math.max(...Y.map(r => L.kap * r[6])), finSem: hebdo.length ? hebdo[hebdo.length - 1] : null, H: Y.map(r => r[5]), M: Y.map(r => r[9]),
             regime: ip * dt <= 7 ? "decroissance" : ip >= inc.length - 1 ? "croissance_lente" : "pic", depassement: p.lits > 0 && Y[ih][5] > p.lits };
  }
  const seiDate = (u, j) => { const d = new Date(u.fin_fenetre + "T00:00:00"); d.setDate(d.getDate() + Math.round(j)); return d.toISOString().slice(0, 10); };
  const seiBadgeOrig = o => { const x = SEI_ORIG[o] || SEI_ORIG.litterature; return `<span class="badge" style="background:${col(x[1])}22;color:${col(x[1])}">${T(x[0])}</span>`; };
  const seiUnitSel = () => `<select data-state="seU">${["National", "Province", "Zone de santé"].map(n => { const us = seiUnits().filter(u => u.niveau === n); return us.length ? `<optgroup label="${T(n)}">${us.map(u => `<option value="${esc(u.nom)}" ${u.nom === (seiUnit() || {}).nom ? "selected" : ""}>${esc(u.nom)}${u.province ? ` (${esc(u.province)})` : ""}</option>`).join("")}</optgroup>` : ""; }).join("")}</select>`;
  function seiHeader(u, page) {
    const cb = u.calibration, r = u.projection.resume, st = cb.R0 > 1.05 ? "crit" : cb.R0 < .95 ? "good" : "warn", v = cb.validation;
    const nav = [["sei-param", "Paramètres et calibration"], ["sei-proj", "Projection et scénarios"], ["sei-ctrl", "Contrôle optimal et ressources"], ["sei-metho", "Méthodologie du modèle"]];
    return `<div class="sei-top"><div class="sei-nav">${nav.map(([id, t]) => `<button class="btn sm ${id === page ? "on" : ""}" data-go="${id}">${T(t)}</button>`).join("")}</div>
      <div class="flex"><label class="field">${T("Unité")} ${seiUnitSel()}</label><span class="muted small">${T("population GRID3")} ${nf(u.population)} · ${T("fenêtre de calibration")} ${dshort(u.fenetre.debut)} → ${dshort(u.fin_fenetre)} (${u.fenetre.n} ${T("semaines")}, ${nf(u.fenetre.cas)} ${T("cas")})</span></div></div>
      <div class="grid g4">
        ${kpi2("R0 calibré", nf(cb.R0, 2), { status: st, note: `IC 95 % ${nf(cb.R0_ic95[0], 2)}–${nf(cb.R0_ic95[1], 2)} · ${T("R effectif")} ${nf(cb.R_eff, 2)} · ${T("part détectée")} ${pc(100 * cb.part_detectee, 0)}` })}
        ${kpi2("Qualité de l’ajustement", cb.erreur_pct === null || cb.erreur_pct === undefined ? "—" : `± ${nf(cb.erreur_pct, 0)} %`, { status: cb.erreur_pct <= 15 ? "good" : cb.erreur_pct <= 30 ? "warn" : "crit", note: v ? `${T("validation sur")} ${v.semaines} ${T("sem.")} : ${T("erreur")} ${nf(v.erreur_pct, 0)} %, ${T("couverture")} ${nf(v.couverture_pct, 0)} %` : `${T("erreur moyenne")} · ${T("écart type")} ${nf(cb.rmse, 1)} ${T("cas/sem")}` })}
        ${kpi2("Pic (sans effort supplémentaire)", r.regime === "pic" ? dfmt(r.pic_date) : r.regime === "decroissance" ? T("déjà dépassé") : T("Plateau (R ≈ 1)"), { status: r.regime === "pic" ? "crit" : r.regime === "decroissance" ? "good" : "warn", note: r.regime === "pic" ? `${nf(r.pic_cas_semaine, 0)} ${T("cas/sem")} · ${nf(r.pic_lits, 0)} ${T("lits CTE au pic")}` : `${nf(r.fin_cas_semaine, 0)} ${T("cas/sem à l’horizon")} (${nf(u.projection.horizon_jours, 0)} j)` })}
        ${kpi2("Où se fait la transmission", `${pc(cb.contributions.pct.communaute, 0)}`, { status: "", note: `${T("communauté")} · ${T("CTE")} ${pc(cb.contributions.pct.cte, 0)} · ${T("funérailles")} ${pc(cb.contributions.pct.funerailles, 0)}` })}
      </div>`;
  }
  const seiIntro = () => `<div class="notice small">${T("Modèle compartimental à neuf états (susceptibles, vaccinés, exposés, infectieux non détectés, détectés, admis en CTE, décédés non inhumés, guéris, inhumés) calibré sur le flux de détections hebdomadaires (cas confirmés notifiés, corrigés de la complétude) par vraisemblance binomiale négative. Les projections sont des scénarios conditionnels (mélange homogène dans l’unité), pas des prédictions : les utiliser pour dimensionner la riposte et comparer des stratégies, en complément du nowcasting et des prévisions courtes.")}</div>`;

  /* ---------- page 1 : paramètres et calibration ---------- */
  function seiParamView() {
    const Z = SEI(); if (!Z || !seiUnits().length) return `<div class="empty">${T("Modèle SEIHDR non calculé : lancez l’actualisation complète.")}</div>`;
    const u = seiUnit(), lib = Z.bibliotheque, over = seiOver(), vals = seiVals(u);
    const cards = Object.keys(lib).map(k => {
      const sp = lib[k], pv = u.parametres[k] || {}, o = over[k] !== undefined && over[k] !== "" ? "saisi" : pv.origine;
      const refs = (sp.references || []).map(r => `<li>${esc(r.auteur || "")} (${r.annee || ""})${r.titre ? `, <i>${esc(r.titre)}</i>` : ""}${r.revue ? `, ${esc(r.revue)}` : ""}${r.doi ? ` · <a href="https://doi.org/${esc(r.doi)}" target="_blank" rel="noopener">DOI</a>` : ""}${r.valeur ? ` — <b>${esc(r.valeur)}</b>` : ""}</li>`).join("");
      const pub = sp.pubmed ? `<a class="btn sm" href="https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(sp.pubmed)}&sort=date" target="_blank" rel="noopener" title="${T("Publications récentes sur PubMed")}">PubMed ↗</a>` : "";
      const unit = sp.unite === "proportion" ? "%" : sp.unite === "jours" ? T("j") : sp.unite === "rapport" ? "×" : sp.unite === "personnes" ? T("pers.") : sp.unite === "lits" ? T("lits") : "";
      const shown = sp.unite === "proportion" ? nf(100 * vals[k], 1) : nf(vals[k], 2);
      const step = sp.unite === "proportion" ? 0.5 : (sp.unite === "personnes" || sp.unite === "lits") ? 10 : 0.1, lo = sp.plage ? (sp.unite === "proportion" ? 100 * sp.plage[0] : sp.plage[0]) : "", hi = sp.plage ? (sp.unite === "proportion" ? 100 * sp.plage[1] : sp.plage[1]) : "";
      return `<div class="panel sei-card ${o === "saisi" ? "edited" : ""}"><div class="sei-card-head"><b>${esc(T(sp.libelle))}</b>${seiBadgeOrig(o)}${pv.n ? `<span class="muted small">n = ${nf(pv.n)}</span>` : ""}</div>
        <div class="sei-val"><input type="number" data-seip="${k}" data-prop="${sp.unite === "proportion" ? 1 : 0}" value="${shown}" step="${step}" min="${lo}" max="${hi}"><span class="unit">${unit}</span>
          ${sp.plage ? `<span class="muted small">${T("plage plausible")} ${sp.unite === "proportion" ? `${nf(100 * sp.plage[0])}–${nf(100 * sp.plage[1])} %` : `${nf(sp.plage[0], 1)}–${nf(sp.plage[1], 1)}`}</span>` : ""}</div>
        ${sp.note ? `<p class="small muted">${esc(T(sp.note))}</p>` : ""}${refs ? `<details><summary>${T("Références")} (${(sp.references || []).length})</summary><ul class="sei-refs">${refs}</ul></details>` : ""}<div class="flex">${pub}</div></div>`;
    }).join("");
    const rows = seiUnits().map(x => ({ ...x, r0: x.calibration.R0, r0lo: x.calibration.R0_ic95[0], r0hi: x.calibration.R0_ic95[1], r2: x.calibration.erreur_pct, val: (x.calibration.validation || {}).erreur_pct, cov: (x.calibration.validation || {}).couverture_pct, regime: x.projection.resume.regime, pic: x.projection.resume.pic_date, pics: x.projection.resume.pic_cas_semaine, lits: x.projection.resume.pic_lits, d180: x.projection.resume.deces_nouveaux, cas: x.fenetre.cas, pdet: x.calibration.part_detectee }));
    const tx = u.taux, v = u.calibration.validation;
    return `${seiHeader(u, "sei-param")}${seiIntro()}
    ${panel("Ajustement du modèle à la courbe observée", `${T("Cas confirmés par semaine de notification ; barres = observés, tirets = corrigés de la complétude, ligne = détections du modèle ajusté, pointillés = projection sans effort supplémentaire avec l’incertitude sur β, gris = infections symptomatiques projetées (dont non détectées)")}`, `<div id="c-sei-fit"></div>`, { png: "c-sei-fit", fold: false })}
    <div class="grid g21">
      ${panel("Taux du modèle (dérivés des paramètres)", T("Valeurs journalières utilisées par les équations ; β est calibré, les autres taux découlent des durées et proportions ci-dessous"), `<div class="statgrid">
        ${[["β (transmission)", nf(u.calibration.beta, 3), `IC 95 % ${nf(u.calibration.beta_ic95[0], 3)}–${nf(u.calibration.beta_ic95[1], 3)}`], ["σ (1/incubation)", nf(tx.sigma, 3), `${nf(1 / tx.sigma, 1)} j`], ["α₀ (détection)", nf(tx.alpha0, 3), `${T("part détectée")} ${pc(100 * tx.part_detectee, 0)}`],
           ["τ (admission des détectés)", nf(tx.tau, 3), `${pc(100 * tx.tau / tx.a_D, 0)} ${T("admis")} · ${nf(tx.delai_admission_implicite, 1)} j`], ["γ / δ (communauté)", `${nf(tx.gamma, 3)} / ${nf(tx.delta, 3)}`, `${T("létalité")} ${pc(100 * tx.delta / (tx.gamma + tx.delta), 0)}`], ["γ_H / δ_H (CTE)", `${nf(tx.gamma_H, 3)} / ${nf(tx.delta_H, 3)}`, `${T("létalité")} ${pc(100 * tx.delta_H / tx.r_H, 0)} · ${T("séjour")} ${nf(1 / tx.r_H, 1)} j`],
           ["κ₀ (inhumation)", nf(tx.kappa0, 2), `${nf(1 / tx.kappa0, 1)} j · EDS ${pc(100 * tx.p_eds, 0)}`], ["ρ_ID, ρ_H, ρ_D", `${nf(tx.rho_ID, 2)} · ${nf(tx.rho_H, 2)} · ${nf(tx.rho_D, 2)}`, T("transmissibilités relatives")], ["k (surdispersion)", nf(u.calibration.dispersion_k, 1), T("binomiale négative")]].map(([l, vv, n]) => `<div class="stat"><span>${T(l)}</span><b>${vv}</b><small>${n}</small></div>`).join("")}</div>`, { fold: false })}
      ${panel("Lecture", null, `<ul class="sei-read">${seiLectureCal(u).map(s => `<li>${s}</li>`).join("")}</ul>${v ? `<div class="small muted">${T("Validation temporelle : ajustement sur")} ${u.fenetre.n - v.semaines} ${T("semaines, prédiction des")} ${v.semaines} ${T("dernières")} — ${T("observé")} ${v.observe.map(x => nf(x)).join(", ")} ; ${T("prédit")} ${v.predit.map(x => nf(x, 0)).join(", ")} (IC 95 % ${v.ic_bas.map((a, i) => `${nf(a)}–${nf(v.ic_haut[i])}`).join(", ")}).</div>` : ""}`, { fold: false })}
    </div>
    ${panel("Paramètres du modèle : origine, valeur et sources", `${T("Les valeurs « Données » sont recalculées à chaque actualisation ; les autres viennent de la littérature (références ci-dessous), sont des hypothèses ou sont à saisir. Modifier une valeur l’applique au simulateur (page Projection) pour toutes les unités ; β calibré est conservé.")}`,
      `<div class="flex between"><span class="muted small">${Object.keys(over).filter(k => over[k] !== "").length ? `${Object.keys(over).filter(k => over[k] !== "").length} ${T("paramètre(s) modifié(s) par vous")}` : T("aucune valeur modifiée")}</span><button class="btn sm" data-seireset="1">${T("Rétablir les valeurs calculées")}</button></div><div class="sei-cards">${cards}</div>`, { fold: false })}
    ${panel("Calibration par unité", T("R0 ajusté sur les 12 dernières semaines complètes ; validation = erreur de prédiction des 3 dernières semaines (ajustement sur les 9 premières) ; cliquer une ligne pour choisir l’unité"), table("sei-units", rows, [
      { k: "niveau", t: "Niveau" }, { k: "nom", t: "Unité", v: x => `${esc(x.nom)}${x.province ? ` <span class="muted small">${esc(x.province)}</span>` : ""}` }, { k: "cas", t: "Cas (fenêtre)", num: true },
      { k: "r0", t: "R0", num: true, d: 2, v: x => `<b style="color:${col(x.r0 > 1.05 ? "--critical" : x.r0 < .95 ? "--good" : "--warn")}">${nf(x.r0, 2)}</b> <span class="muted small">${nf(x.r0lo, 2)}–${nf(x.r0hi, 2)}</span>` },
      { k: "pdet", t: "Part détectée", num: true, v: x => pc(100 * x.pdet, 0) }, { k: "r2", t: "Erreur (%)", num: true, d: 0 }, { k: "val", t: "Validation (%)", num: true, d: 0, v: x => x.val === undefined || x.val === null ? "—" : `${nf(x.val, 0)} <span class="muted small">${T("couv.")} ${nf(x.cov, 0)} %</span>` },
      { k: "pic", t: "Pic (sans effort)", v: x => x.regime === "pic" ? dshort(x.pic) : `<span class="muted">${T(x.regime === "decroissance" ? "dépassé" : "plateau")}</span>`, sortv: x => x.regime === "pic" ? x.pic : x.regime }, { k: "pics", t: "Cas/sem au pic", num: true, d: 0 }, { k: "lits", t: "Lits au pic", num: true, d: 0 }, { k: "d180", t: "Décès à l’horizon", num: true, d: 0 }
    ], { rowClick: true, rowKey: x => x.nom, search: true, sort: "r0", selected: x => x.nom === u.nom }), { csv: "sei-units", fold: false })}`;
  }
  function seiLectureCal(u) {
    const cb = u.calibration, r = u.projection.resume, c = cb.contributions.pct, out = [];
    out.push(cb.R0 > 1.05 ? T("Sur {0}, chaque cas en génère en moyenne {1} (IC 95 % {2}–{3}) : l’épidémie progresse tant que l’effort ne change pas.").replace("{0}", esc(u.nom)).replace("{1}", nf(cb.R0, 2)).replace("{2}", nf(cb.R0_ic95[0], 2)).replace("{3}", nf(cb.R0_ic95[1], 2))
      : cb.R0 < .95 ? T("Sur {0}, R0 = {1} (IC 95 % {2}–{3}) : la transmission recule au niveau d’effort actuel ; le risque est le relâchement.").replace("{0}", esc(u.nom)).replace("{1}", nf(cb.R0, 2)).replace("{2}", nf(cb.R0_ic95[0], 2)).replace("{3}", nf(cb.R0_ic95[1], 2))
      : T("Sur {0}, R0 = {1} (IC 95 % {2}–{3}) : transmission au seuil ; un effort supplémentaire modeste fait basculer la courbe.").replace("{0}", esc(u.nom)).replace("{1}", nf(cb.R0, 2)).replace("{2}", nf(cb.R0_ic95[0], 2)).replace("{3}", nf(cb.R0_ic95[1], 2)));
    out.push(T("Avec un délai de détection de {0} jours, environ {1} des cas symptomatiques sont détectés de leur vivant ; les autres restent infectieux dans la communauté jusqu’à l’issue.").replace("{0}", nf(1 / u.taux.alpha0, 1)).replace("{1}", pc(100 * cb.part_detectee, 0)));
    const top = [["communauté", c.communaute], ["CTE", c.cte], ["funérailles", c.funerailles]].sort((a, b) => b[1] - a[1])[0];
    out.push(T("La transmission se fait surtout dans la {0} ({1}) ; c’est le levier qui a le plus d’effet.").replace("{0}", T(top[0])).replace("{1}", pc(top[1], 0)));
    out.push(r.regime === "decroissance" ? T("Sans effort supplémentaire, le pic est dépassé : {0} cas/sem attendus à l’horizon ({1} décès supplémentaires sur la période).").replace("{0}", nf(r.fin_cas_semaine, 0)).replace("{1}", nf(r.deces_nouveaux, 0))
      : r.regime === "pic" ? T("Sans effort supplémentaire, le pic arriverait vers le {0} avec {1} cas/sem et {2} lits CTE occupés ; {3} décès supplémentaires sur l’horizon.").replace("{0}", dfmt(r.pic_date)).replace("{1}", nf(r.pic_cas_semaine, 0)).replace("{2}", nf(r.pic_lits, 0)).replace("{3}", nf(r.deces_nouveaux, 0))
      : T("Sans effort supplémentaire, la courbe reste en plateau ou en croissance lente : {0} cas/sem à l’horizon et {1} décès supplémentaires.").replace("{0}", nf(r.fin_cas_semaine, 0)).replace("{1}", nf(r.deces_nouveaux, 0)));
    if (cb.validation && cb.validation.couverture_pct < 60) out.push(T("Validation temporelle insuffisante (les 3 dernières semaines sortent de l’intervalle prédit) : la dynamique récente s’écarte du modèle, prudence."));
    if (cb.erreur_pct !== null && cb.erreur_pct > 30) out.push(T("Ajustement médiocre (erreur moyenne élevée) : courbe irrégulière ou effectifs faibles, lire les projections avec prudence."));
    return out;
  }
  function seiParamCharts() {
    const u = seiUnit(); if (!u) return;
    const el = $("#c-sei-fit"); if (!el) return;
    const rows = u.semaines.map((s, i) => ({ x: s, obs: u.observes[i], corr: u.observes_corriges[i], fit: null, proj: null, inf: null, lo: null, hi: null }));
    const fi = rows.findIndex(r => r.x === u.fenetre.debut);
    u.fenetre.ajuste.forEach((v, i) => { if (rows[fi + i]) rows[fi + i].fit = v; });
    const H = u.projection.resume.hebdo.slice(0, 16), b = u.projection.bandes, HI = u.projection.resume.hebdo_infections || [];
    H.forEach((v, i) => rows.push({ x: seiDate(u, 7 * i), obs: null, corr: null, fit: null, proj: v, inf: HI[i] ?? null, lo: b.bas.hebdo[i], hi: b.haut.hebdo[i] }));
    Ch.xy(el, { data: rows, x: "x", xLabel: (d, r, full) => full ? dfmt(d) : dshort(d), height: 300, shade: { from: u.semaines.length, label: T("projection") },
      series: [{ key: "obs", label: T("Observés"), color: "--s1", type: "bar" }, { key: "corr", label: T("Corrigés de la complétude"), color: "--ink-2", type: "line", dash: "4 3", width: 1.4, markers: false },
               { key: "fit", label: T("Modèle ajusté (détections)"), color: "--brand-2", type: "line", width: 2.4, markers: false }, { key: "proj", label: T("Projection sans effort supplémentaire"), color: "--brand-2", type: "line", dash: "6 4", markers: false },
               { key: "inf", label: T("Infections symptomatiques (dont non détectées)"), color: "--muted", type: "line", dash: "2 3", width: 1.4, markers: false }],
      band: { lo: "lo", hi: "hi", color: "--brand-2", label: T("IC 95 % (β)") } });
  }

  /* ---------- page 2 : projection interactive ---------- */
  const SEI_LEV_UI = {
    communaute: { t: "Communication des risques et engagement communautaire", d: "Sensibilisation, dialogue communautaire, distanciation des malades : réduit la transmission dans la communauté (effet maximal η₁)", f: (p, x) => `${T("transmission communautaire réduite de")} ${pc(100 * p.eta1 * x, 0)}` },
    detection: { t: "Surveillance active et recherche des contacts", d: "Recherche active, alertes, suivi des contacts : raccourcit le délai de détection et augmente la part de cas détectés", f: (p, x) => { const a = p.alpha0 + x * (p.alpha_max - p.alpha0); return `${T("détection en")} ${nf(1 / a, 1)} j · ${pc(100 * a / (a + p.gamma + p.delta), 0)} ${T("détectés")}`; } },
    traitement: { t: "Prise en charge clinique", d: "Anticorps monoclonaux précoces, soins de support : réduit la létalité des patients admis", f: (p, x) => `${T("létalité en CTE")} ${pc(100 * p.cfr_h * (1 - p.e_tr * x), 0)}` },
    inhumation: { t: "Inhumation sécurisée et digne", d: "Équipes EDS, alerte des décès communautaires : accélère l’inhumation et supprime la transmission funéraire résiduelle", f: (p, x) => `${T("inhumation en")} ${nf(1 / (p.kappa0 + x * (p.kappa_max - p.kappa0)), 1)} j · ${T("inhumations sécurisées")} ${pc(100 * (p.p_eds + x * (1 - p.p_eds)), 0)}` },
    pci: { t: "Prévention et contrôle de l’infection", d: "PCI dans les CTE et les structures de soins : réduit la transmission nosocomiale (effet maximal η₅)", f: (p, x) => `${T("transmission en CTE réduite de")} ${pc(100 * p.eta5 * x, 0)}` },
    vaccination: { t: "Vaccination", d: "Vaccination en anneau des contacts des cas détectés : réduit la transmission communautaire évitable (ε·η₆) et déplace des susceptibles vers V", f: (p, x) => `${T("transmission communautaire réduite de")} ${pc(100 * p.eps * p.eta6 * x, 0)} · ${nf(x * p.cap_vacc, 0)} ${T("vaccinations / jour")}` }
  };
  function seiScenario(u, lev, H) {
    const Z = SEI(), vals = seiVals(u), p = seiTaux(vals, u.population, Z.controle_config, u.part_population || 1), beta = u.calibration.beta;
    const y0 = ETATS_JS().map(k => u.etat_fin[k]);
    const uu = LEV_KEYS().map(k => Math.min(1, Math.max(0, Number(lev[k]) || 0)));
    const dt = .5, Nv = y0[0] + y0[1] + y0[2] + y0[3] + y0[4] + y0[5] + y0[7], sfrac = (y0[0] + (1 - p.eps) * y0[1]) / Math.max(Nv, 1);
    const base = seiResume(seiSim(y0, beta, p, H, dt, Z6), dt, p, Z6), sc = seiResume(seiSim(y0, beta, p, H, dt, uu), dt, p, uu);
    return { p, beta, uu, dt, base, sc, R0base: seiR0(beta, p, sfrac), R0sc: seiR0(beta, p, sfrac, uu) };
  }
  function seiProjView() {
    const Z = SEI(); if (!Z || !seiUnits().length) return `<div class="empty">${T("Modèle SEIHDR non calculé : lancez l’actualisation complète.")}</div>`;
    const u = seiUnit(), lev = seiLev(), H = Number(S.seH || 120);
    const opt = u.strategies ? u.strategies.find(s => s.id === "combinee") : null;
    const sliders = LEV_KEYS().map(k => { const ui = SEI_LEV_UI[k]; return `<div class="sei-lev" style="--c:${SEI_COL[k]}"><div class="flex between"><b>${T(ui.t)}</b><span class="sei-levv" data-seilv="${k}">${pc(100 * lev[k], 0)}</span></div>
      <input type="range" min="0" max="100" step="5" value="${Math.round(100 * lev[k])}" data-sei="${k}"><div class="muted small" data-seild="${k}"></div><div class="muted small">${T(ui.d)}</div></div>`; }).join("");
    const presets = `<div class="flex"><span class="muted small">${T("Préréglages")} :</span><button class="btn sm" data-seipre="0">${T("Aucun effort")}</button>${opt ? `<button class="btn sm" data-seipre="opt">${T("Effort optimal (moyenne du contrôle)")}</button>` : ""}<button class="btn sm" data-seipre="max">${T("Effort maximal")}</button>
      <label class="field">${T("Horizon")} <select data-state="seH">${[60, 90, 120, 180].map(h => `<option ${h === H ? "selected" : ""}>${h}</option>`).join("")}</select> ${T("jours")}</label></div>`;
    return `${seiHeader(u, "sei-proj")}${seiIntro()}
    <div class="grid g12">
      ${panel("Leviers de la riposte (effort supplémentaire)", T("0 % = situation actuelle calibrée, 100 % = effort maximal plausible ; les courbes se recalculent instantanément"), `${presets}<div class="sei-levs">${sliders}</div>`, { fold: false, cls: "sei-levpanel" })}
      <div>
        <div class="grid g4" id="sei-kpis"></div>
        ${panel("Cas détectés par semaine : observé, sans effort, avec le scénario", T("Dernières semaines observées, puis projection des détections ; la bande grise est l’incertitude sur β de la projection sans effort ; pointillés gris = infections symptomatiques totales (dont non détectées)"), `<div id="c-sei-sc"></div>`, { png: "c-sei-sc", fold: false })}
      </div>
    </div>
    <div class="grid g2">
      ${panel("Lits CTE occupés", T("Patients admis simultanément (compartiment H) ; dimensionne la capacité d’isolement ; ligne rouge = lits disponibles si renseignés"), `<div id="c-sei-h"></div>`, { png: "c-sei-h", fold: false })}
      ${panel("Décès cumulés", T("Décès depuis la fin de la fenêtre de calibration, communauté et CTE"), `<div id="c-sei-m"></div>`, { png: "c-sei-m", fold: false })}
    </div>
    ${panel("Lecture du scénario", null, `<ul class="sei-read" id="sei-lect"></ul>`, { fold: false })}`;
  }
  function seiProjCharts() { seiSimUpdate(); }
  function seiSimUpdate() {
    const u = seiUnit(); if (!u || !$("#sei-kpis")) return;
    const lev = seiLev(), H = Number(S.seH || 120), r = seiScenario(u, lev, H), ext = SEI().extra || {};
    LEV_KEYS().forEach(k => { const e = $(`[data-seild="${k}"]`); if (e) e.textContent = SEI_LEV_UI[k].f(r.p, lev[k]); const v = $(`[data-seilv="${k}"]`); if (v) v.textContent = pc(100 * lev[k], 0); });
    const any = r.uu.some(x => x > 0), b = r.base, s = r.sc;
    const st = x => x > 1.05 ? "crit" : x < .95 ? "good" : "warn";
    $("#sei-kpis").innerHTML = `
      ${kpi2("R effectif", nf(r.R0sc, 2), { status: st(r.R0sc), note: any ? `${T("sans effort")} ${nf(r.R0base, 2)}` : T("situation actuelle") })}
      ${kpi2("Pic de cas", s.regime === "pic" ? dfmt(seiDate(u, s.picJour)) : s.regime === "decroissance" ? T("dépassé") : T("Croissance lente"), { status: s.regime === "pic" ? "crit" : s.regime === "decroissance" ? "good" : "warn", note: `${nf(s.regime === "pic" ? s.picCasSem : s.finSem, 0)} ${T("cas/sem")}${any ? ` · ${T("sans effort")} ${b.regime === "pic" ? dshort(seiDate(u, b.picJour)) : T(b.regime === "decroissance" ? "dépassé" : "plateau")}` : ""}` })}
      ${kpi2("Lits CTE au pic", nf(s.picLits, 0), { status: s.depassement ? "crit" : "", note: `${T("vers le")} ${dshort(seiDate(u, s.picLitsJour))}${any ? ` · ${T("sans effort")} ${nf(b.picLits, 0)}` : ""}${r.p.lits ? ` · ${T("disponibles")} ${nf(r.p.lits)}${s.depassement ? " ⚠" : ""}` : ""}` })}
      ${kpi2(`${T("Décès en")} ${H} j`, nf(s.deces, 0), { status: any && s.deces < b.deces ? "good" : "", note: any ? `${nf(b.deces - s.deces, 0)} ${T("évités")} (${pc(100 * (b.deces - s.deces) / Math.max(b.deces, 1), 0)}) · ${nf(b.cas - s.cas, 0)} ${T("infections évitées")}${s.vaccines > 0 ? ` · ${nf(s.vaccines, 0)} ${T("vaccinés")}` : ""}` : `${nf(s.cas, 0)} ${T("infections")}, ${nf(s.det, 0)} ${T("détectées")}` })}`;
    const obsN = 12, rows = u.semaines.slice(-obsN).map((x, i) => ({ x, obs: u.observes[u.observes.length - obsN + i], base: null, sc: null, inf: null, lo: null, hi: null }));
    const band = u.projection.bandes;
    b.hebdo.forEach((v, i) => rows.push({ x: seiDate(u, 7 * i), obs: null, base: v, sc: any ? s.hebdo[i] : null, inf: any ? s.hebdoInf[i] : b.hebdoInf[i], lo: band.bas.hebdo[i] ?? null, hi: band.haut.hebdo[i] ?? null }));
    Ch.xy($("#c-sei-sc"), { data: rows, x: "x", xLabel: (d, rr, full) => full ? dfmt(d) : dshort(d), height: 280, shade: { from: obsN, label: T("projection") },
      series: [{ key: "obs", label: T("Observés"), color: "--s1", type: "bar" }, { key: "base", label: T("Sans effort supplémentaire"), color: "--ink-2", type: "line", dash: "6 4", markers: false }, ...(any ? [{ key: "sc", label: T("Scénario"), color: "--good", type: "line", width: 2.6, markers: false }] : []), { key: "inf", label: T("Infections symptomatiques (dont non détectées)"), color: "--muted", type: "line", dash: "2 3", width: 1.3, markers: false }],
      band: { lo: "lo", hi: "hi", color: "--ink-2", label: T("IC 95 % (β)") } });
    const step = Math.round(1 / r.dt), days = [];
    for (let i = 0; i < b.H.length; i += step) days.push({ x: seiDate(u, i * r.dt), base: b.H[i], sc: any ? s.H[i] : null, mb: b.M[i] - b.M[0], ms: any ? s.M[i] - s.M[0] : null });
    Ch.xy($("#c-sei-h"), { data: days, x: "x", xLabel: (d, rr, full) => full ? dfmt(d) : dshort(d), height: 220, xLabelWidth: 70, series: [{ key: "base", label: T("Sans effort supplémentaire"), color: "--ink-2", type: "area", dash: "6 4", markers: false }, ...(any ? [{ key: "sc", label: T("Scénario"), color: "--good", type: "line", width: 2.4, markers: false }] : [])],
      hlines: r.p.lits ? [{ y: r.p.lits, color: "--critical", legend: T("Lits disponibles") }] : [] });
    Ch.xy($("#c-sei-m"), { data: days, x: "x", xLabel: (d, rr, full) => full ? dfmt(d) : dshort(d), height: 220, xLabelWidth: 70, series: [{ key: "mb", label: T("Sans effort supplémentaire"), color: "--critical", type: "line", dash: "6 4", markers: false }, ...(any ? [{ key: "ms", label: T("Scénario"), color: "--good", type: "line", width: 2.4, markers: false }] : [])] });
    const cpc = Number(ext.contacts_par_cas) || 15, L = [];
    if (!any) L.push(T("Déplacez un levier pour comparer un scénario à la situation actuelle."));
    else {
      const used = LEV_KEYS().filter(k => lev[k] > 0).map(k => `${T(SEI_LEV_UI[k].t).toLowerCase()} ${pc(100 * lev[k], 0)}`).join(", ");
      L.push(T("Scénario : {0}. R effectif passe de {1} à {2}.").replace("{0}", used).replace("{1}", nf(r.R0base, 2)).replace("{2}", nf(r.R0sc, 2)));
      L.push(T("En {0} jours : {1} infections et {2} décès évités ({3} de décès en moins) ; {4} lits CTE au pic au lieu de {5}.").replace("{0}", H).replace("{1}", nf(b.cas - s.cas, 0)).replace("{2}", nf(b.deces - s.deces, 0)).replace("{3}", pc(100 * (b.deces - s.deces) / Math.max(b.deces, 1), 0)).replace("{4}", nf(s.picLits, 0)).replace("{5}", nf(b.picLits, 0)));
      if (lev.detection > 0 && s.det > b.det * 1.02) L.push(T("Une meilleure détection fait d’abord monter les cas notifiés ({0} contre {1} détectés) tout en réduisant les infections réelles : ne pas lire cette hausse comme une aggravation.").replace("{0}", nf(s.det, 0)).replace("{1}", nf(b.det, 0)));
    }
    L.push(T("Au pic du scénario : {0} cas détectés par jour, soit environ {1} contacts à lister par jour ({2} contacts par cas) et {3} inhumations sécurisées par jour.").replace("{0}", nf(s.picDetJour, 1)).replace("{1}", nf(s.picDetJour * cpc, 0)).replace("{2}", nf(cpc, 0)).replace("{3}", nf(s.picInh, 1)));
    if (s.depassement) L.push(T("Les lits CTE disponibles sont dépassés au pic : prévoir une extension de capacité ou renforcer les leviers."));
    if (r.R0sc > 1) L.push(T("R effectif reste supérieur à 1 : l’épidémie continue de croître ; augmentez les leviers jusqu’à passer sous 1."));
    $("#sei-lect").innerHTML = L.map(x => `<li>${x}</li>`).join("");
  }

  /* ---------- page 3 : contrôle optimal et ressources ---------- */
  function seiCtrlView() {
    const Z = SEI(); if (!Z || !seiUnits().length) return `<div class="empty">${T("Modèle SEIHDR non calculé : lancez l’actualisation complète.")}</div>`;
    const u = seiUnit();
    if (!u.controle) return `${seiHeader(u, "sei-ctrl")}<div class="notice">${T("Le contrôle optimal et les stratégies sont calculés au niveau national et provincial ; choisissez une de ces unités.")}</div>`;
    const c = u.controle, strat = u.strategies || [], res = u.ressources || {}, cfg = Z.controle_config;
    const rrows = [];
    for (const [sc, hz] of Object.entries(res.horizons || {})) for (const [h, v] of Object.entries(hz)) rrows.push({ sc: sc === "optimal" ? T("Stratégie combinée optimale") : T("Sans effort supplémentaire"), h: Number(h), ...v });
    const sens = u.sensibilite || [], base = sens.length ? sens[0].deces_base : 0, amax = Math.max(1, ...sens.map(r => Math.max(Math.abs(r.deces_plus - base), Math.abs(r.deces_moins - base))));
    const torn = sens.map(r => `<div class="torn"><span title="${esc(T(r.libelle))}">${esc(T(r.libelle))}</span><div class="torn-track"><i class="m" style="width:${50 * Math.abs(r.deces_moins - base) / amax}%;${r.deces_moins - base < 0 ? "right:50%" : "left:50%"}"></i><i class="p" style="width:${50 * Math.abs(r.deces_plus - base) / amax}%;${r.deces_plus - base < 0 ? "right:50%" : "left:50%"}"></i></div><b>${r.elasticite_deces === null ? "—" : nf(r.elasticite_deces, 2)}</b></div>`).join("");
    const eff = s => `<div class="sei-eff">${(s.effort || []).map((e, i) => `<i title="${T(LEVIERS_FR_JS()[LEV_KEYS()[i]])} ${pc(100 * e, 0)}" style="width:${Math.max(2, 100 * e / 6)}%;background:${SEI_COL[LEV_KEYS()[i]]}"></i>`).join("")}</div>`;
    const cw = cfg.c || {};
    return `${seiHeader(u, "sei-ctrl")}${seiIntro()}
    <div class="grid g21">
      ${panel("Contrôle optimal : effort recommandé jour par jour", `${T("Principe du maximum de Pontryagin (balayage avant-arrière) : trajectoire des six leviers qui minimise infections, décès, jours-malades non détectés, dépassement de lits et coût de l’effort sur")} ${nf(c.t[c.t.length - 1], 0)} ${T("jours")} · ${c.converge ? T("convergé en") + " " + c.iterations + " " + T("itérations") : T("non convergé")}`, `<div id="c-sei-u"></div>`, { png: "c-sei-u", fold: false })}
      ${panel("Ce que dit le contrôle optimal", null, `<ul class="sei-read">${seiLectureCtrl(u).map(s => `<li>${s}</li>`).join("")}</ul>
        <div class="muted small">${T("Poids du coût")} : w_incidence ${cfg.w_incidence}, w_deces ${cfg.w_deces}, w_IU ${cfg.w_iu}, w_lits ${cfg.w_lits} · c = ${LEV_KEYS().map(k => `${T(LEVIERS_FR_JS()[k]).split(" ")[0]} ${cw[k]}`).join(", ")} (${T("config/seihdr_parametres.json")})</div>`, { fold: false })}
    </div>
    ${panel("Comparaison des stratégies (120 jours)", T("Chaque stratégie est optimisée avec ses seuls leviers actifs ; les autres sont fixés à zéro. Effort = intensité moyenne de chaque levier sur la période"), table("sei-strat", strat.map(s => ({ ...s })), [
      { k: "libelle", t: "Stratégie", v: s => `${esc(T(s.libelle))}${s.depassement_lits ? ` <span class="badge" style="color:${col("--critical")}">${T("lits dépassés")}</span>` : ""}` }, { k: "cas", t: "Infections", num: true, d: 0 }, { k: "deces", t: "Décès", num: true, d: 0 }, { k: "deces_evites", t: "Décès évités", num: true, d: 0, v: s => `<b style="color:${col("--good")}">${nf(s.deces_evites, 0)}</b>` },
      { k: "reduction_deces_pct", t: "Réduction", num: true, v: s => s.reduction_deces_pct === null ? "—" : pc(s.reduction_deces_pct, 0) }, { k: "pic_lits", t: "Lits au pic", num: true, d: 0 }, { k: "vaccines", t: "Vaccinés", num: true, d: 0 }, { k: "cout", t: "Coût (relatif)", num: true, d: 0 }, { k: "effort", t: "Effort par levier", v: eff, sortv: s => (s.effort || []).reduce((a, b) => a + b, 0) }
    ], { search: false, sort: "deces", dir: 1 }), { csv: "sei-strat", fold: false })}
    <div class="grid g21">
      ${panel("Ressources nécessaires", `${T("Besoins au pic de chaque horizon : lits CTE, contacts à lister par jour ({0} contacts par cas), contacts actifs sous suivi (21 j), personnes à vacciner en anneau par jour (contacts et contacts de contacts, facteur {1}), vaccinés cumulés du scénario").replace("{0}", nf(res.contacts_par_cas || 15, 0)).replace("{1}", nf(res.facteur_anneau || 3, 0))}`, table("sei-res", rrows, [
        { k: "sc", t: "Scénario" }, { k: "h", t: "Horizon (j)", num: true }, { k: "lits_pic", t: "Lits CTE", num: true, d: 0, v: x => `${nf(x.lits_pic, 0)}${x.depassement_lits ? " ⚠" : ""}` }, { k: "cas_jour_pic", t: "Cas / jour (pic)", num: true, d: 1 }, { k: "contacts_jour_pic", t: "Contacts / jour", num: true, d: 0 }, { k: "contacts_actifs_pic", t: "Contacts actifs", num: true, d: 0 }, { k: "doses_anneau_jour", t: "Vaccinations / jour", num: true, d: 0 }, { k: "vaccines_cumules", t: "Vaccinés", num: true, d: 0 }, { k: "cas_cumules", t: "Infections cumulées", num: true, d: 0 }, { k: "deces_cumules", t: "Décès cumulés", num: true, d: 0 }
      ], { search: false, sort: null }), { csv: "sei-res", fold: false })}
      ${panel("Sensibilité : quels paramètres pèsent le plus", T("Décès à 90 jours quand chaque paramètre varie de ±20 % (rouge : +20 %, bleu : −20 %) ; élasticité = variation relative des décès / variation relative du paramètre"), `<div class="tornado">${torn || `<div class="empty">${T("Aucune donnée")}</div>`}</div>`, { fold: false })}
    </div>
    ${!isPublic && SEI().fichiers ? panel("Fichiers produits", null, `<div class="flex"><a class="btn sm" href="../${esc(SEI().fichiers.classeur)}" download>⤓ ${T("Classeur Excel (calibration, validation, stratégies, ressources, références)")}</a>${Object.entries(SEI().fichiers.figures || {}).map(([k, f]) => `<a class="btn sm" href="../${esc(f)}" target="_blank">${esc(k)} PNG</a>`).join("")}</div>`, { fold: false }) : ""}`;
  }
  function seiLectureCtrl(u) {
    const c = u.controle, s = u.strategies || [], out = [];
    const comb = s.find(x => x.id === "combinee"), base = s.find(x => x.id === "sans_effort");
    if (comb && base) out.push(T("La stratégie combinée optimale évite {0} décès et {1} infections en 120 jours ({2} de décès en moins) pour un coût total {3} fois plus faible que l’inaction.").replace("{0}", nf(comb.deces_evites, 0)).replace("{1}", nf(comb.cas_evites, 0)).replace("{2}", pc(comb.reduction_deces_pct, 0)).replace("{3}", nf(base.cout / Math.max(comb.cout, 1), 1)));
    const singles = s.filter(x => !["combinee", "sans_effort"].includes(x.id)).sort((a, b) => b.deces_evites - a.deces_evites);
    if (singles.length) out.push(T("Levier seul le plus efficace : {0} ({1} décès évités), puis {2}.").replace("{0}", T(singles[0].libelle).toLowerCase()).replace("{1}", nf(singles[0].deces_evites, 0)).replace("{2}", singles.slice(1, 4).map(x => `${T(x.libelle).toLowerCase()} (${nf(x.deces_evites, 0)})`).join(", ")));
    const peak = LEV_KEYS().map(k => { const a = c.u[k] || []; let im = 0; a.forEach((v, i) => { if (v > a[im]) im = i; }); return [k, a[im] || 0, c.t[im]]; }).filter(x => x[1] > .05).sort((a, b) => b[1] - a[1]);
    if (peak.length) out.push(T("Le contrôle optimal recommande un effort fort immédiat puis décroissant : {0}.").replace("{0}", peak.map(([k, v, t]) => `${T(LEVIERS_FR_JS()[k]).toLowerCase()} ${T("jusqu’à")} ${pc(100 * v, 0)} (${T("maximum au jour")} ${nf(t, 0)})`).join(" ; ")));
    if (c.resume) out.push(T("Sous contrôle optimal : {0} lits CTE au pic, {1} décès sur la période{2}.").replace("{0}", nf(c.resume.pic_lits, 0)).replace("{1}", nf(c.resume.deces_nouveaux, 0)).replace("{2}", c.resume.depassement_lits ? ` — ${T("capacité en lits dépassée")}` : ""));
    return out;
  }
  function seiCtrlCharts() {
    const u = seiUnit(); if (!u || !u.controle || !$("#c-sei-u")) return;
    const c = u.controle, rows = c.t.map((t, i) => ({ x: seiDate(u, t), ...Object.fromEntries(LEV_KEYS().map(k => [k, 100 * (c.u[k] || [])[i]])) }));
    Ch.xy($("#c-sei-u"), { data: rows, x: "x", xLabel: (d, r, full) => full ? dfmt(d) : dshort(d), height: 270, percent: true, xLabelWidth: 70, series: LEV_KEYS().map(k => ({ key: k, label: T(LEVIERS_FR_JS()[k]), color: SEI_COL[k], type: "line", width: 2.2, markers: false })) });
  }
  /* ---------- page 4 : méthodologie (schéma, dérivations, paramètres) ---------- */
  const SEI_SYMB = { incubation_j: "1/σ", delai_detection_j: "1/α₀", part_hospitalisee: "p_H", delai_admission_j: "d_adm", duree_symptomes_deces_j: "d_†", duree_symptomes_guerison_j: "1/γ", letalite_communautaire: "CFR_c", letalite_cte: "CFR_H", duree_cte_deces_j: "d_H,†", duree_cte_sortie_j: "d_H,R", delai_inhumation_j: "1/κ₀", part_eds: "p_EDS", transmission_relative_detecte: "ρ_ID", transmission_relative_cte: "ρ_H", transmission_relative_funeraire: "ρ_D", effet_max_communautaire: "η₁", effet_max_pci: "η₅", efficacite_vaccin: "ε", effet_max_vaccination: "η₆", reduction_letalite_traitement: "e", capacite_vaccination_jour: "ν_max", vaccines_cumules: "V₀", lits_cte: "H_max", contacts_par_cas: "c", intervalle_seriel_j: "SI", R0_reference: "R0 réf." };
  const SEI_EXPL = {
    incubation_j: ["Temps moyen entre l’infection et l’apparition des symptômes ; fixe σ = 1/incubation (E → I_U). Une incubation longue retarde la réponse de l’épidémie aux interventions et élargit la fenêtre de vaccination des contacts.", "Mean time from infection to symptom onset; sets σ = 1/incubation (E → I_U). A long incubation delays the epidemic’s response to interventions and widens the contacts’ vaccination window."],
    delai_detection_j: ["Délai médian entre le début des symptômes et la notification ; fixe le taux de détection α₀ (I_U → I_D). Avec les sorties concurrentes γ + δ, il implique la part de cas détectés de leur vivant α₀/(α₀ + γ + δ).", "Median delay from symptom onset to notification; sets the detection rate α₀ (I_U → I_D). With competing exits γ + δ it implies the share of cases detected alive α₀/(α₀ + γ + δ)."],
    part_hospitalisee: ["Proportion des cas détectés admis en CTE ; détermine τ = p_H (γ + δ)/(1 − p_H), taux d’admission des détectés.", "Share of detected cases admitted to an ETC; sets τ = p_H (γ + δ)/(1 − p_H), admission rate of detected cases."],
    delai_admission_j: ["Délai médian symptômes → admission mesuré sur la liste linéaire ; affiché pour contrôle, le modèle retenant p_H et le délai implicite 1/(τ + γ + δ) après détection.", "Median onset → admission delay measured on the line list; shown for checking, the model keeping p_H and the implied delay 1/(τ + γ + δ) after detection."],
    duree_symptomes_deces_j: ["Durée moyenne symptômes → décès d’un malade non admis ; avec CFR_c, fixe δ.", "Mean onset → death for a non-admitted patient; with CFR_c sets δ."],
    duree_symptomes_guerison_j: ["Durée infectieuse moyenne d’un survivant non admis ; fixe γ (I_U et I_D).", "Mean infectious period of a non-admitted survivor; sets γ (I_U and I_D)."],
    letalite_communautaire: ["Proportion de décès parmi les cas non admis ; partage la sortie de I_U et I_D entre guérison γ et décès δ.", "Share of deaths among non-admitted cases; splits the exit of I_U and I_D between recovery γ and death δ."],
    letalite_cte: ["Proportion de décès parmi les patients admis (issues connues) ; partage la sortie de H ; réduite par le levier prise en charge.", "Share of deaths among admitted patients (known outcomes); splits the exit of H; reduced by the clinical-management lever."],
    duree_cte_deces_j: ["Durée moyenne admission → décès en CTE ; avec CFR_H fixe δ_H.", "Mean admission → death in ETC; with CFR_H sets δ_H."],
    duree_cte_sortie_j: ["Durée moyenne de séjour d’un patient guéri ; fixe γ_H et les lits occupés par admis.", "Mean length of stay of a recovered patient; sets γ_H and beds per admitted case."],
    delai_inhumation_j: ["Temps moyen pendant lequel un corps reste non inhumé ; fixe κ₀. Plus il est long, plus la transmission funéraire pèse.", "Mean time a body remains unburied; sets κ₀. The longer it is, the heavier funeral transmission weighs."],
    part_eds: ["Part des décès inhumés de façon sécurisée (SitRep). Les inhumations sécurisées suppriment l’exposition funéraire : le terme funéraire est multiplié par (1 − p_EDS)(1 − u₄).", "Share of deaths safely buried (SitRep). Safe burials remove funeral exposure: the funeral term is multiplied by (1 − p_EDS)(1 − u₄)."],
    transmission_relative_detecte: ["Infectiosité d’un cas détecté non admis par rapport à un cas inconnu (précautions, suivi). Paramètre le plus sensible du modèle : à confronter aux données de suivi.", "Infectiousness of a detected, non-admitted case relative to an unknown case (precautions, follow-up). The model’s most sensitive parameter: to be confronted with follow-up data."],
    transmission_relative_cte: ["Infectiosité d’un patient admis (β_H = ρ_H β) : risque nosocomial résiduel.", "Infectiousness of an admitted patient (β_H = ρ_H β): residual nosocomial risk."],
    transmission_relative_funeraire: ["Infectiosité d’un corps non inhumé (β_D = ρ_D β) lors d’une inhumation non sécurisée.", "Infectiousness of an unburied body (β_D = ρ_D β) during an unsafe burial."],
    effet_max_communautaire: ["Réduction maximale de la transmission communautaire obtenue par la communication des risques et l’engagement communautaire (levier u₁ = 1). Un levier à 1 ne signifie pas 100 % d’efficacité.", "Maximum reduction of community transmission achieved by risk communication and community engagement (lever u₁ = 1). A lever at 1 does not mean 100% effectiveness."],
    effet_max_pci: ["Réduction maximale de la transmission en CTE par la PCI (levier u₅ = 1).", "Maximum reduction of ETC transmission by IPC (lever u₅ = 1)."],
    efficacite_vaccin: ["Protection conférée par le vaccin (ε) : réduit la susceptibilité des vaccinés et l’effet de la vaccination ciblée.", "Protection conferred by the vaccine (ε): reduces susceptibility of the vaccinated and the effect of targeted vaccination."],
    effet_max_vaccination: ["Part de la transmission communautaire évitable par une vaccination en anneau complète et précoce des contacts (levier u₆ = 1) ; la transmission est réduite de ε·η₆·u₆. Les doses administrées alimentent V dans la limite de la capacité.", "Share of community transmission preventable by complete, early ring vaccination of contacts (lever u₆ = 1); transmission is reduced by ε·η₆·u₆. Administered doses feed V within capacity."],
    reduction_letalite_traitement: ["Réduction maximale de la létalité en CTE par le traitement (u₃ = 1) : δ_H′ = δ_H (1 − e·u₃), séjour inchangé.", "Maximum ETC CFR reduction by treatment (u₃ = 1): δ_H′ = δ_H (1 − e·u₃), stay unchanged."],
    capacite_vaccination_jour: ["Nombre maximal de personnes vaccinables par jour dans l’unité (levier u₆ = 1) ; borne le flux S → V.", "Maximum number of people that can be vaccinated per day in the unit (lever u₆ = 1); bounds the S → V flow."],
    vaccines_cumules: ["Personnes déjà vaccinées (compartiment V initial). Non disponible dans les exports : à saisir ; à 0, l’effet de la vaccination passée est absorbé par β calibré.", "People already vaccinated (initial V compartment). Not available in the exports: to be entered; at 0 the effect of past vaccination is absorbed by the calibrated β."],
    lits_cte: ["Capacité en lits ; si renseignée, le dépassement est pénalisé dans le coût du contrôle optimal (w_lits·max(0, H − H_max)²) et signalé.", "Bed capacity; if given, exceeding it is penalised in the optimal-control cost (w_lits·max(0, H − H_max)²) and flagged."],
    contacts_par_cas: ["Contacts listés par cas détecté : dimensionne le suivi et la vaccination en anneau.", "Contacts listed per detected case: sizes follow-up and ring vaccination."],
    intervalle_seriel_j: ["Délai entre débuts de symptômes de cas index et secondaires ; contrôle de cohérence avec le Rt du tableau de bord, hors équations.", "Delay between symptom onsets of index and secondary cases; consistency check with the dashboard’s Rt, outside the equations."],
    R0_reference: ["Valeurs publiées pour d’autres épidémies, à titre de comparaison.", "Published values for other epidemics, for comparison."]
  };
  function seiDiagram() {
    const c = { S: col("--good"), V: "#0e9aa7", E: "#e8b43a", IU: col("--critical"), ID: "#e06c3a", H: col("--s2"), D: "#7a1f2b", R: col("--brand-2"), B: "#8a8f98" };
    const box = (x, y, k, lab, w = 92) => `<rect x="${x}" y="${y}" width="${w}" height="56" rx="10" fill="${c[k]}" opacity=".92"/><text x="${x + w / 2}" y="${y + 25}" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">${k.replace("IU", "I_U").replace("ID", "I_D")}</text><text x="${x + w / 2}" y="${y + 45}" text-anchor="middle" font-size="10.5" fill="#fff">${lab}</text>`;
    const arrow = (d, lab, lx, ly, lever) => `<path d="${d}" fill="none" stroke="#4b5563" stroke-width="2.2" marker-end="url(#seiArr)"/><text x="${lx}" y="${ly}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1f2937">${lab}</text>${lever ? `<text x="${lx}" y="${ly + 14}" text-anchor="middle" font-size="11" fill="${col("--critical")}" font-weight="700">${lever}</text>` : ""}`;
    return `<svg viewBox="0 0 1060 360" style="width:100%;height:auto;display:block" role="img" aria-label="Schéma compartimental à neuf états">
      <defs><marker id="seiArr" viewBox="0 -5 10 10" refX="9" refY="0" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,-4L10,0L0,4" fill="#4b5563"/></marker></defs>
      ${box(16, 150, "S", seiL("susceptibles", "susceptible"))}${box(16, 262, "V", seiL("vaccinés (ε)", "vaccinated (ε)"))}${box(180, 150, "E", seiL("exposés", "exposed"))}${box(344, 150, "IU", seiL("non détectés", "undetected"))}${box(508, 150, "ID", seiL("détectés", "detected"))}
      ${box(690, 44, "H", seiL("admis en CTE", "in ETC"))}${box(690, 262, "D", seiL("non inhumés", "unburied"))}${box(940, 44, "R", seiL("guéris", "recovered"))}${box(940, 262, "B", seiL("inhumés", "buried"))}
      ${arrow("M62 206 L62 260", "ν(u₆)", 40, 238, "u₆")}${arrow("M108 178 L178 178", "λ", 143, 168, "u₁ u₅ u₄ u₆")}${arrow("M108 290 C150 290 160 215 178 192", "(1−ε)λ", 150, 262)}
      ${arrow("M272 178 L342 178", "σ", 307, 168)}${arrow("M436 178 L506 178", "α", 471, 168, "u₂")}
      ${arrow("M600 165 L688 84", "τ", 650, 112)}${arrow("M600 192 L688 280", "δ", 660, 250)}${arrow("M390 150 C390 20 690 20 938 60", "γ", 560, 24)}${arrow("M436 190 C470 240 560 280 688 300", "δ", 520, 262)}
      ${arrow("M554 150 C554 90 700 70 938 70", "γ", 760, 94)}
      ${arrow("M782 72 L938 72", "γ_H′", 860, 62, "u₃")}${arrow("M736 100 L736 260", "δ_H′", 758, 185, "u₃")}${arrow("M782 290 L938 290", "κ", 860, 280, "u₄")}
      <text x="16" y="348" font-size="11.5" fill="#4b5563">λ = β [ (1−η₁u₁)(1−εη₆u₆)(I_U + ρ_ID·I_D) + ρ_H(1−η₅u₅)·H + ρ_D(1−p_EDS)(1−u₄)·D ] / N_vivants &nbsp;·&nbsp; α = α₀ + u₂(αmax−α₀) &nbsp;·&nbsp; δ_H′ = δ_H(1−e·u₃) &nbsp;·&nbsp; κ = κ₀ + u₄(κmax−κ₀) &nbsp;·&nbsp; νS = min(u₆·ν_max, S)</text>
    </svg>`;
  }
  const seiEq = lines => `<div class="sei-eq">${lines.map(l => `<div>${l}</div>`).join("")}</div>`;
  function seiMethoView() {
    const Z = SEI(); if (!Z || !seiUnits().length) return `<div class="empty">${T("Modèle SEIHDR non calculé : lancez l’actualisation complète.")}</div>`;
    const u = seiUnit(), lib = Z.bibliotheque, vals = seiVals(u), tx = u.taux, cfg = Z.controle_config, cal = Z.calibration_config, cb = u.calibration;
    const sub = (fr, en) => `<p class="sei-p">${seiL(fr, en)}</p>`;
    const prow = k => { const sp = lib[k], pv = u.parametres[k] || {}, ex = SEI_EXPL[k] || ["", ""]; const unit = sp.unite === "proportion" ? "%" : sp.unite === "jours" ? seiL("jours", "days") : sp.unite === "rapport" ? "×" : sp.unite === "contacts" ? "contacts" : sp.unite === "personnes" ? seiL("pers.", "people") : sp.unite === "lits" ? seiL("lits", "beds") : "";
      return `<tr><td><b>${SEI_SYMB[k] || ""}</b></td><td>${esc(T(sp.libelle))}</td><td class="wrap">${seiL(ex[0], ex[1])}</td><td class="num"><b>${sp.unite === "proportion" ? nf(100 * vals[k], 1) : nf(vals[k], 2)}</b> ${unit}</td><td>${seiBadgeOrig(pv.origine)}${pv.n ? ` <span class="muted small">n = ${nf(pv.n)}</span>` : ""}</td></tr>`; };
    const levRows = [
      ["u₁", T(LEVIERS_FR_JS().communaute || "Communication et engagement communautaire"), "λ : (1 − η₁u₁) sur I_U, I_D", seiL("Sensibilisation, dialogue communautaire, changement de comportement : réduit les contacts à risque avec les malades vivants.", "Awareness, community dialogue, behaviour change: reduces risky contacts with living patients.")],
      ["u₂", T(LEVIERS_FR_JS().detection || "Surveillance active et recherche des contacts"), "α = α₀ + u₂(αmax − α₀)", seiL("Recherche active, alertes, suivi des contacts : les cas sont détectés plus tôt (I_U → I_D), donc moins infectieux et admis plus vite.", "Active case finding, alerts, contact tracing: cases are detected earlier (I_U → I_D), hence less infectious and admitted sooner.")],
      ["u₃", T(LEVIERS_FR_JS().traitement || "Prise en charge clinique"), "δ_H′ = δ_H(1 − e·u₃)", seiL("Anticorps monoclonaux précoces, soins de support : réduit la létalité en CTE.", "Early monoclonal antibodies, supportive care: reduces ETC case fatality.")],
      ["u₄", T(LEVIERS_FR_JS().inhumation || "Inhumation sécurisée et digne"), "κ = κ₀ + u₄(κmax − κ₀) ; (1−p_EDS)(1−u₄)", seiL("Équipes EDS et alerte des décès : inhumation plus rapide et suppression de l’exposition funéraire résiduelle.", "Safe burial teams and death alerts: faster burial and removal of residual funeral exposure.")],
      ["u₅", T(LEVIERS_FR_JS().pci || "Prévention et contrôle de l’infection"), "λ : ρ_H(1 − η₅u₅) sur H", seiL("PCI en CTE et structures de soins : réduit la transmission nosocomiale.", "IPC in ETCs and health facilities: reduces nosocomial transmission.")],
      ["u₆", T(LEVIERS_FR_JS().vaccination || "Vaccination"), "νS = min(u₆ν_max, S) ; λ : (1 − εη₆u₆)", seiL("Vaccination en anneau des contacts : doses administrées (S → V) et réduction de la transmission communautaire évitable.", "Ring vaccination of contacts: administered doses (S → V) and reduction of preventable community transmission.")]
    ];
    const sj = u.taux, aU = sj.a_U, aD = sj.a_D;
    return `${seiHeader(u, "sei-metho")}
    ${panel("Schéma compartimental", seiL("Neuf états (personnes) ; les compteurs M (décès), C (cas symptomatiques) et K (détections) servent à la calibration et aux résultats. Les leviers u₁ à u₆ sont indiqués en rouge sur les flux qu’ils modifient.", "Nine states (people); the counters M (deaths), C (symptomatic cases) and K (detections) serve calibration and outputs. Levers u₁ to u₆ are shown in red on the flows they modify."), `${seiDiagram()}
      <div class="statgrid" style="margin-top:12px">${[["S", seiL("Susceptibles non vaccinés.", "Unvaccinated susceptible.")], ["V", seiL("Vaccinés : susceptibilité réduite de ε.", "Vaccinated: susceptibility reduced by ε.")], ["E", seiL("Exposés en incubation, non infectieux.", "Exposed, incubating, not infectious.")], ["I_U", seiL("Infectieux non détectés : inconnus du système, pleinement infectieux.", "Undetected infectious: unknown to the system, fully infectious.")], ["I_D", seiL("Détectés non admis : notifiés, sous suivi, infectiosité ρ_ID.", "Detected not admitted: notified, under follow-up, infectiousness ρ_ID.")], ["H", seiL("Admis en CTE : isolés, transmission résiduelle ρ_H.", "Admitted to ETC: isolated, residual transmission ρ_H.")], ["D", seiL("Décédés non inhumés : infectieux (ρ_D) si inhumation non sécurisée.", "Dead not buried: infectious (ρ_D) if burial is unsafe.")], ["R", seiL("Guéris, immunisés.", "Recovered, immune.")], ["B", seiL("Inhumés, retirés.", "Buried, removed.")]].map(([k, t]) => `<div class="stat"><b>${k}</b><small>${t}</small></div>`).join("")}</div>`, { fold: false })}
    <div class="grid g2">
      ${panel("Équations d’état", seiL("Système d’équations différentielles ordinaires (RK4, pas de 0,5 j). N_vivants = S + V + E + I_U + I_D + H + R ; la somme des neuf états est constante (bilan de masse vérifié à 10⁻⁹).", "System of ordinary differential equations (RK4, 0.5-day step). N_living = S + V + E + I_U + I_D + H + R; the sum of the nine states is constant (mass balance checked to 10⁻⁹)."),
        seiEq(["S′ = −λS − νS", "V′ = νS − (1−ε)λV", "E′ = λS + (1−ε)λV − σE", "I_U′ = σE − (α + γ + δ)·I_U", "I_D′ = α·I_U − (τ + γ + δ)·I_D", "H′ = τ·I_D − (γ_H′ + δ_H′)·H", "D′ = δ(I_U + I_D) + δ_H′·H − κD", "R′ = γ(I_U + I_D) + γ_H′·H", "B′ = κD", "M′ = δ(I_U + I_D) + δ_H′H ; C′ = σE ; K′ = α·I_U"]) +
        sub("Les observations sont rapportées aux flux et non aux états : les cas notifiés par semaine sont l’intégrale du flux de détection α·I_U, les décès celle du flux de mortalité. Les flux sont intégrés sur chaque semaine de notification.", "Observations are mapped to flows, not states: weekly notified cases are the integral of the detection flow α·I_U, deaths that of the mortality flow. Flows are integrated over each notification week."), { fold: false })}
      ${panel("Des durées observées aux taux", seiL("Risques concurrents exponentiels : le temps moyen de séjour est l’inverse de la somme des taux ; la probabilité d’une issue est son taux divisé par la somme.", "Competing exponential hazards: mean sojourn time is the inverse of the sum of rates; an outcome’s probability is its rate divided by the sum."),
        seiEq(["σ = 1 / incubation ; α₀ = 1 / délai de détection ; κ₀ = 1 / délai d’inhumation", "r_c = 1 / [ CFR_c·d_† + (1−CFR_c)/γ ] → δ = CFR_c·r_c , γ = (1−CFR_c)·r_c", "τ = p_H (γ + δ) / (1 − p_H) ⇔ p_H = τ / (τ + γ + δ)", "r_H = 1 / [ CFR_H·d_H,† + (1−CFR_H)·d_H,R ] → δ_H = CFR_H·r_H , γ_H = (1−CFR_H)·r_H", "part détectée de son vivant = α₀ / (α₀ + γ + δ) = " + pc(100 * sj.part_detectee, 0), "αmax : détection en " + nf(cfg.delai_detection_min_j, 1) + " j ; κmax : inhumation en " + nf(cfg.delai_inhumation_min_j, 1) + " j"]) +
        `<div class="statgrid">${[["σ", nf(sj.sigma, 4)], ["α₀", nf(sj.alpha0, 4)], ["γ", nf(sj.gamma, 4)], ["δ", nf(sj.delta, 4)], ["τ", nf(sj.tau, 4)], ["γ_H", nf(sj.gamma_H, 4)], ["δ_H", nf(sj.delta_H, 4)], ["κ₀", nf(sj.kappa0, 3)], ["β", nf(cb.beta, 4)]].map(([s, v]) => `<div class="stat"><span>${s} (${esc(u.nom)})</span><b>${v}</b></div>`).join("")}</div>`, { fold: false })}
    </div>
    ${panel("Nombre de reproduction : matrice de nouvelle génération", seiL("Compartiments infectés (E, I_U, I_D, H, D) ; F = nouvelles infections, V = transitions ; R0 = rayon spectral de F·V⁻¹ (vérifié numériquement : R0 matriciel = " + nf(cb.R0_matriciel, 3) + ").", "Infected compartments (E, I_U, I_D, H, D); F = new infections, V = transitions; R0 = spectral radius of F·V⁻¹ (checked numerically: matrix R0 = " + nf(cb.R0_matriciel, 3) + ")."),
      seiEq(["F (ligne E) = β [ 0 , f_I , f_I ρ_ID , f_H , f_D ] &nbsp;;&nbsp; V = [ σ 0 0 0 0 ; −σ a_U 0 0 0 ; 0 −α a_D 0 0 ; 0 0 −τ r_H 0 ; 0 −δ −δ −δ_H κ ] , a_U = α + γ + δ , a_D = τ + γ + δ",
              "Temps par infecté (1ʳᵉ colonne de V⁻¹) : t_IU = 1/a_U ; t_ID = (α/a_U)/a_D ; t_H = (α/a_U)(τ/a_D)/r_H ; t_D = [ δ t_IU + δ t_ID + δ_H t_H ] / κ",
              "<b>R0 = β [ f_I (t_IU + ρ_ID t_ID) + f_H t_H + f_D t_D ]</b> , f_I = (1−η₁u₁)(1−εη₆u₆), f_H = ρ_H(1−η₅u₅), f_D = ρ_D(1−p_EDS)(1−u₄)",
              "R_eff(t) = R0 · [ S + (1−ε)V ] / N_vivants ; avec leviers : α(u₂), δ_H′(u₃), κ(u₄) dans a_U, t_D et r_H"]) +
      sub("Pour " + esc(u.nom) + " : t_IU = " + nf(1 / aU, 2) + " j, t_ID = " + nf((sj.alpha0 / aU) / aD, 2) + " j → R0 = " + nf(cb.R0, 2) + " dont " + pc(cb.contributions.pct.communaute, 0) + " communauté (non détectés et détectés), " + pc(cb.contributions.pct.cte, 0) + " CTE, " + pc(cb.contributions.pct.funerailles, 0) + " funérailles.",
          "For " + esc(u.nom) + ": t_IU = " + nf(1 / aU, 2) + " d, t_ID = " + nf((sj.alpha0 / aU) / aD, 2) + " d → R0 = " + nf(cb.R0, 2) + " of which " + pc(cb.contributions.pct.communaute, 0) + " community (undetected and detected), " + pc(cb.contributions.pct.cte, 0) + " ETC, " + pc(cb.contributions.pct.funerailles, 0) + " funerals."), { fold: false })}
    <div class="grid g2">
      ${panel("Calibration et validation", seiL("β, un facteur s sur l’état initial et la surdispersion k sont estimés sur les " + cal.semaines_ajustement + " dernières semaines complètes ; validation temporelle sur les " + (cal.semaines_validation || 3) + " dernières.", "β, a factor s on the initial state and the overdispersion k are estimated on the last " + cal.semaines_ajustement + " complete weeks; temporal validation on the last " + (cal.semaines_validation || 3) + "."),
        seiEq(["y_k = cas notifiés corrigés de la complétude, semaine k ; μ_k = K(7k) − K(7(k−1)) (détections du modèle)", "État initial (flux stationnaires) : a = détections/jour avant la fenêtre ; I_U₀ = s·a/α₀ ; E₀ = a_U I_U₀/σ ; I_D₀ = α₀I_U₀/a_D ; H₀ = τI_D₀/r_H ; D₀ = [δ(I_U₀+I_D₀)+δ_H H₀]/κ₀",
                "Binomiale négative : ℓ = Σ_k [ lnΓ(y_k+k) − lnΓ(k) − lnΓ(y_k+1) + k ln(k/(k+μ_k)) + y_k ln(μ_k/(k+μ_k)) ]", "(β̂, ŝ, k̂) = argmax ℓ (Nelder-Mead, 4 départs) ; IC 95 % : SE(ln β) = √[H⁻¹]₁₁ (hessienne numérique)",
                "Validation : ajustement sur les " + (cal.semaines_ajustement - (cal.semaines_validation || 3)) + " premières semaines → erreur de prédiction et couverture de l’intervalle prédictif à 95 % sur les " + (cal.semaines_validation || 3) + " dernières", "Identifiabilité : seuls β, s et k sont libres ; les taux sont fixés par les données ou la littérature (ρ_ID, ρ_H, ρ_D, η non identifiables sur une seule série)"]) +
        sub(cb.validation ? ("Pour " + esc(u.nom) + " : erreur de prédiction " + nf(cb.validation.erreur_pct, 0) + " %, couverture " + nf(cb.validation.couverture_pct, 0) + " % (observé " + cb.validation.observe.map(x => nf(x)).join(", ") + " ; prédit " + cb.validation.predit.map(x => nf(x, 0)).join(", ") + "), k = " + nf(cb.dispersion_k, 1) + ".") : "", cb.validation ? ("For " + esc(u.nom) + ": prediction error " + nf(cb.validation.erreur_pct, 0) + "%, coverage " + nf(cb.validation.couverture_pct, 0) + "% (observed " + cb.validation.observe.map(x => nf(x)).join(", ") + "; predicted " + cb.validation.predit.map(x => nf(x, 0)).join(", ") + "), k = " + nf(cb.dispersion_k, 1) + ".") : ""), { fold: false })}
      ${panel("Contrôle optimal (principe du maximum de Pontryagin)", seiL("Trajectoires u(t) ∈ [0,1]⁶ minimisant une fonction de coût sur " + nf(cal.horizon_controle_jours, 0) + " jours, avec pénalité de capacité en lits.", "Trajectories u(t) ∈ [0,1]⁶ minimising a cost functional over " + nf(cal.horizon_controle_jours, 0) + " days, with a bed-capacity penalty."),
        seiEq(["J(u) = ∫₀ᵀ [ w_inc·λ(S + (1−ε)V) + w_déc·(δ(I_U+I_D) + δ_H′H) + w_IU·I_U + w_lits·max(0, H − H_max)² + ½ Σ_j c_j u_j² ] dt", "ℋ = L(x,u) + λ·f(x,u) ; λ′ = −∂ℋ/∂x , λ(T) = 0 ; ∂ℋ/∂u_j = 0 → u_j* = clip( −∂(L + λ·f)/∂u_j / c_j , 0 , u_max )",
                "Gradients ∂ℋ/∂x et ∂ℋ/∂u calculés par différences centrées vectorisées (12 états) : pas de dérivation manuelle, donc pas d’erreur de signe", "Balayage avant-arrière : état RK4 → adjoints (Heun rétrograde) → contrôles projetés → relaxation α = " + cfg.relaxation + " ; arrêt quand max|Δu| < " + cfg.tolerance,
                "Stratégies « levier seul » : masque u_j = 0 sur les autres leviers ; coût en unités relatives (1 = une infection), pas une dépense financière"]) +
        sub("Poids : w_inc = " + cfg.w_incidence + ", w_déc = " + cfg.w_deces + ", w_IU = " + cfg.w_iu + ", w_lits = " + cfg.w_lits + " ; c = " + LEV_KEYS().map(k => (cfg.c || {})[k]).join(" / ") + ". Le solveur est local : convergence vérifiée, optimalité globale non garantie.", "Weights: w_inc = " + cfg.w_incidence + ", w_dec = " + cfg.w_deces + ", w_IU = " + cfg.w_iu + ", w_beds = " + cfg.w_lits + "; c = " + LEV_KEYS().map(k => (cfg.c || {})[k]).join(" / ") + ". The solver is local: convergence checked, global optimality not guaranteed."), { fold: false })}
    </div>
    ${panel("Paramètres : signification et rôle dans le modèle", seiL("Valeurs courantes pour " + esc(u.nom) + " ; l’origine indique si la valeur est mesurée sur les données du National, reprise de la littérature, posée comme hypothèse ou à saisir.", "Current values for " + esc(u.nom) + "; the origin says whether the value is measured on the National tool’s data, taken from the literature, set as an assumption or to be entered."),
      `<div class="table-wrap"><table><thead><tr><th>${seiL("Symbole", "Symbol")}</th><th>${seiL("Paramètre", "Parameter")}</th><th class="wrap">${seiL("Signification et rôle", "Meaning and role")}</th><th class="num">${seiL("Valeur", "Value")}</th><th>${seiL("Origine", "Origin")}</th></tr></thead><tbody>${Object.keys(lib).map(prow).join("")}</tbody></table></div>`, { fold: false })}
    <div class="grid g2">
      ${panel("Leviers de la riposte", seiL("Chaque levier est un effort supplémentaire par rapport à la situation calibrée (u = 0) ; 1 = effort maximal plausible, pas 100 % d’efficacité.", "Each lever is an additional effort relative to the calibrated situation (u = 0); 1 = maximum plausible effort, not 100% effectiveness."),
        `<div class="table-wrap"><table><thead><tr><th>u</th><th>${seiL("Levier", "Lever")}</th><th>${seiL("Terme modifié", "Modified term")}</th><th class="wrap">${seiL("Traduction opérationnelle", "Operational meaning")}</th></tr></thead><tbody>${levRows.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td><code>${r[2]}</code></td><td class="wrap">${r[3]}</td></tr>`).join("")}</tbody></table></div>`, { fold: false })}
      ${panel("Tests d’acceptation, sensibilité, ressources et limites", null,
        `<ul class="sei-read"><li>${seiL("Tests automatiques du module : bilan de masse constant (10⁻⁹), états positifs, formulation scalaire = vectorisée, R0 fermé = R0 matriciel, aucune infection sans infectieux ni sans susceptibles, β retrouvé sur données synthétiques, convergence du solveur, masques des stratégies, effet de la contrainte de lits.", "Automatic tests of the module: constant mass balance (10⁻⁹), positive states, scalar = vectorised formulation, closed-form R0 = matrix R0, no infection without infectious or without susceptibles, β recovered on synthetic data, solver convergence, strategy masks, bed-constraint effect.")}</li>
          <li>${seiL("Élasticité (décès à 90 j) : e_p = [ M(1,2p) − M(0,8p) ] / (2 × 0,2) / M(p). Ressources : lits = max H ; inhumations/j = κD ; contacts/j = détections/j × c ; contacts actifs = × 21 ; vaccinations/j = × facteur d’anneau.", "Elasticity (deaths at 90 d): e_p = [ M(1.2p) − M(0.8p) ] / (2 × 0.2) / M(p). Resources: beds = max H; burials/d = κD; contacts/d = detections/d × c; active contacts = × 21; vaccinations/d = × ring factor.")}</li>
          <li>${seiL("Modèle déterministe à mélange homogène, sans structure d’âge ni spatiale : à lire par province et par zone ; une extension en métapopulation (zones reliées par une matrice de mobilité) est possible si des données de mobilité documentées existent.", "Deterministic model with homogeneous mixing, no age or spatial structure: to be read by province and by zone; a metapopulation extension (zones linked by a mobility matrix) is possible if documented mobility data exist.")}</li>
          <li>${seiL("La sous-détection est explicite (I_U) mais la part détectée découle du délai de détection et des durées : elle n’est pas estimée sur les données. Les détections post-mortem ne sont pas distinguées.", "Under-detection is explicit (I_U) but the detected share follows from the detection delay and durations: it is not estimated from data. Post-mortem detections are not distinguished.")}</li>
          <li>${seiL("Non modélisés : voies funéraires séparées (décès communautaires / en CTE), délai de protection vaccinale, réinfection, transmission par les survivants, dynamique démographique.", "Not modelled: separate funeral pathways (community / ETC deaths), vaccine protection delay, reinfection, survivor transmission, demographic turnover.")}</li>
          <li>${seiL("Le contrôle optimal suppose un effort immédiatement mobilisable : borne supérieure du bénéfice atteignable ; les coûts quadratiques sont des proxys mathématiques, pas des dépenses.", "Optimal control assumes effort can be mobilised immediately: an upper bound of the achievable benefit; quadratic costs are mathematical proxies, not expenditure.")}</li></ul>`, { fold: false })}
    </div>`;
  }
  const VIEWS = { "sei-metho": [seiMethoView], "sei-param": [seiParamView, seiParamCharts], "sei-proj": [seiProjView, seiProjCharts], "sei-ctrl": [seiCtrlView, seiCtrlCharts], "tend-synthese": [tendSyntheseView], "tend-carte": [tendCarteView, tendCarteCharts], signaux: [signauxView], briefing: [briefingView, briefingCharts], incident: [imView, imCharts], pilotage: [pilotageView, pilotageCharts], overview: [overview, overviewCharts], territories: [territories, territoriesCharts], followup: [followup, followupCharts], index: [indexView, indexCharts], journey: [journey, journeyCharts], chains: [chainsView, chainsCharts], recon: [reconView, reconCharts], dynamics: [dynamicsView, dynamicsCharts], children: [kidsView, kidsCharts], vaccycles: [vcView, vcCharts], superspreading: [superView, superCharts], resurgence: [resurgenceView, resurgenceCharts], labs: [labsAllView, labsAllCharts], nowcast: [nowcastView, nowcastCharts], forecast: [forecastView, forecastCharts], tendances: [trendView, trendCharts], priority: [priorityView], rtm: [rtmView, rtmCharts], riskzones: [riskZonesView, riskZonesCharts], spatialrisk: [gsView, gsCharts], analysepath: [apView], pathcalc: [phView], rings: [ringsView, ringsCharts], alerts: [alertsView, alertsCharts], eds: [edsView, edsCharts], decescom: [decesComView, decesComCharts], clinic: [clinicView, clinicCharts], pec: [pecView, pecCharts], fusion: [fusionView], maps: [mapsView], ops: [opsView, opsCharts], ppl: [pplView, pplCharts], situation: [sitView], upload: [O.uploadView, O.uploadWire], presentation: [O.presView, O.presWire], indicateurs: [() => O.indView(D), O.indWire], comptes: [O.comptesView, O.comptesWire], publication: [O.pubView, O.pubWire], quality: [qualityView], method: [methodView], terms: [termsView] };
  /* menu « Courbes épidémiologiques » (2026-12-21) : le module reçoit les aides du tableau de bord et fournit ses huit vues */
  if (window.HubCourbes) {
    try {
      window.HubCourbes.install({ D, S, T, nf, pc, dfmt, dshort, days, addDays, weekStart, norm, col, esc, $, $$, panel, kpi, kpig, kpi2, table, legend, gsProse, render: () => render(), go, PER, REF, isPublic, Ch, lang: () => lang });
      Object.assign(VIEWS, window.HubCourbes.views());
    } catch (e) { console.error("Courbes épidémiologiques : installation impossible", e); }
  }
  /* Menu latéral en blocs dépliables : un bloc par thème, le bloc de la page ouverte est toujours déplié ;
     les blocs ouverts par l'utilisateur sont mémorisés (navigateur). */
  const NAV_G = {
    "Situation et risque": "M12 2 3 6v6c0 5 3.8 9.3 9 10 5.2-.7 9-5 9-10V6zm-1 14-4-4 1.4-1.4 2.6 2.6 5.6-5.6L18 9z",
    "Contact tracing": "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 13c-3.3 0-7 1.7-7 4.5V20h14v-2.5C16 14.7 12.3 13 9 13zm7 0c-.5 0-1 0-1.5.1 1.5 1 2.5 2.5 2.5 4.4V20h5v-2.5c0-2.8-3.4-4.5-6-4.5z",
    "Analyses": "M3 3h2v16h16v2H3zm4 10h3v5H7zm5-5h3v10h-3zm5 3h3v7h-3z",
    "Surveillance (Linelist lln)": "M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6V11a6 6 0 0 0-5-5.9V4h-2v1.1A6 6 0 0 0 6 11v5l-2 2v1h16v-1z",
    "Réunions": "M3 4h18v2H3zm1 3h16v10H4zm7 11h2v3h-2zm-4 3h10v1H7z",
    "Données et administration": "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9.4 5.5-1.9-1.1v-.8l1.9-1.1-2-3.5-2 1.1-.7-.4V5.5h-4v2.2l-.7.4-2-1.1-2 3.5 1.9 1.1v.8l-1.9 1.1 2 3.5 2-1.1.7.4v2.2h4v-2.2l.7-.4 2 1.1z",
  };
  const NAV_KEY = "hub-nav-ouverts";
  function navOpenSet() { try { return new Set(JSON.parse(localGet(NAV_KEY) || "[]")); } catch (e) { return new Set(); } }
  function buildNav() {
    const groups = [];
    TABS.forEach(t => { let g = groups.find(x => x.g === t.g); if (!g) groups.push(g = { g: t.g, items: [] }); g.items.push(t); });
    const nSig = (() => { try { return sigNew(); } catch (e) { return 0; } })();
    const item = t => `<button data-tab="${t.id}" class="${S.tab === t.id ? "active" : ""}" ${S.tab === t.id ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${t.i}"/></svg><span>${T(t.t)}</span>${t.id === "signaux" && nSig ? `<span class="nav-badge">${nSig}</span>` : ""}</button>`;
    $("#navigation").innerHTML = `<button class="nav-link ${S.tab === "briefing" ? "on" : ""}" data-tab="briefing" type="button">${T("Accueil")}</button>` + groups.map((g, i) => {
      const act = g.items.some(t => t.id === S.tab), id = `nm-${i}`;
      return `<div class="menu ${act ? "on" : ""}"><button class="menu-btn" type="button" data-ng="${esc(g.g)}" aria-haspopup="true" aria-expanded="false" aria-controls="${id}">${T(g.g)} ▾</button>
        <div class="menu-list" id="${id}">${g.items.map(item).join("")}</div></div>`;
    }).join("");
    $("#method-link")?.classList.toggle("on", S.tab === "method");
  }
  function toggleNavGroup(btn) {   // menus déroulants : un seul ouvert à la fois (clic ou toucher ; le survol est géré en CSS)
    const sec = btn.closest(".menu"), on = !sec.classList.contains("open");
    closeMenus(); sec.classList.toggle("open", on); btn.setAttribute("aria-expanded", on);
  }
  function closeMenus() { $$(".menu.open").forEach(m => { m.classList.remove("open"); m.querySelector(".menu-btn")?.setAttribute("aria-expanded", "false"); }); }
  window.__hubRender = () => render();
  /* Compactage des grilles de panneaux (2026-11-30) : une grille de panneaux à plusieurs rangées, ou plusieurs grilles
     voisines de même gabarit, sont réparties en colonnes indépendantes (gauche / droite) ; un panneau court ne laisse
     ainsi plus de vide sous lui. Les grilles de tuiles KPI (sans .panel) ne sont pas touchées. */
  const MAS_RE = /\bg(2|3|4|21|12)\b/;
  const panelEmpty = p => {
    const body = [...p.children].filter(x => !x.classList.contains("panel-head"));
    if (body.length !== 1) return false;
    const b = body[0];
    if (b.matches(".empty")) return true;
    if (b.children.length === 1 && b.firstElementChild.matches(".empty")) return true;
    const tb = b.matches(".table-wrap") && b.querySelector("tbody");
    return !!(tb && tb.children.length === 1 && tb.querySelector("td.muted"));
  };
  function compactGrids() {
    const root = $("#content"); if (!root) return;
    // panneaux sans contenu (« Aucune ligne », « Aucune donnée ») : sortis de leur rangée en bandeau compact
    [...root.querySelectorAll(".grid > .panel")].filter(panelEmpty).forEach(p => {
      const g = p.parentElement; p.classList.add("panel-empty"); g.after(p);
      if (g.children.length === 1) g.style.gridTemplateColumns = "minmax(0,1fr)"; else if (!g.children.length) g.remove();
    });
    const isMas = g => g.classList.contains("grid") && !g.classList.contains("mas") && MAS_RE.test(g.className) && g.children.length > 0 && [...g.children].every(c => c.classList.contains("panel"));
    const done = new Set();
    [...root.querySelectorAll(".grid")].filter(isMas).forEach(g => {
      if (done.has(g)) return;
      const run = [g]; let n = g.nextElementSibling;
      while (n && isMas(n) && n.className === g.className) { run.push(n); n = n.nextElementSibling; }
      run.forEach(x => done.add(x));
      const cls = (g.className.match(MAS_RE) || [])[0], ncol = cls === "g3" ? 3 : cls === "g4" ? 4 : 2;
      const items = run.flatMap(x => [...x.children]);
      if (items.length <= ncol) return;   // une seule rangée : rien à compacter
      const wrap = document.createElement("div"); wrap.className = `${g.className} mas`;
      const cols = Array.from({ length: ncol }, () => { const c = document.createElement("div"); c.className = "mas-col"; wrap.appendChild(c); return c; });
      items.forEach((it, i) => cols[i % ncol].appendChild(it));
      g.replaceWith(wrap); run.slice(1).forEach(x => x.remove());
    });
  }
  /* Équilibrage des rangées (2026-11-30) : pour chaque grille à deux colonnes affichées (rangée de deux panneaux, ou
     colonnes issues du compactage), la largeur des colonnes est choisie parmi quelques gabarits pour rapprocher les
     hauteurs (un texte long devient plus court en s'élargissant, un graphique devient plus haut) ; le dernier graphique
     de la colonne la plus courte est ensuite agrandi pour combler l'écart restant ; enfin les panneaux sont étirés à la
     même hauteur. Les rangées de trois panneaux ou plus sont seulement étirées si leurs hauteurs sont proches. */
  const BAL_TPL = [["1fr 1fr", .5], ["3fr 2fr", .4], ["2fr 3fr", .6], ["2fr 1fr", 1 / 3], ["1fr 2fr", 2 / 3]];   // gabarit, part de la colonne de droite
  const BAL_MIN_LOURD = .5;   // un panneau « lourd » (graphique, carte, tableau, réseau) garde au moins la moitié de la largeur
  const balLourd = c => !!c.querySelector("[data-xy], [data-map], .net-wrap, .chart-stack") || [...c.querySelectorAll("tbody")].some(b => b.children.length >= 3);
  let BAL_LOCK = false;   // second passage de rendu (lignes de tableau ajoutées) : ne plus toucher aux tableaux
  function balanceRows() {
    const root = $("#content"); if (!root) return false;
    let again = false;
    root.querySelectorAll(".grid").forEach(g => {
      const k = [...g.children];
      if (!k.length || !k.every(c => c.classList.contains("panel") || c.classList.contains("mas-col"))) return;
      g.classList.remove("eq"); g.style.gridTemplateColumns = "";
      g.querySelectorAll("[data-hplus]").forEach(c => { delete c.dataset.hplus; Ch.redraw(c); });
      const ncol = getComputedStyle(g).gridTemplateColumns.split(" ").length;
      const hs = () => k.map(c => c.getBoundingClientRect().height);
      if (ncol < 2 || k.length < 2) return;
      if (k.length > 2 || ncol > 2) { const h = hs(); if (Math.max(...h) - Math.min(...h) <= 80) g.classList.add("eq"); return; }
      if (k.some(c => c.classList.contains("folded"))) { g.classList.add("eq"); return; }   // panneau replié par l'utilisateur : rangée laissée telle quelle
      const base = g.classList.contains("g21") ? "2fr 1fr" : g.classList.contains("g12") ? "1fr 2fr" : "1fr 1fr";
      let h = hs(), best = { tpl: "", d: Math.abs(h[0] - h[1]) };
      if (best.d > 60) {
        const lourd = k.map(balLourd);
        for (const [tpl, fr] of BAL_TPL) {
          if (tpl === base) continue;
          if ((lourd[0] && 1 - fr < BAL_MIN_LOURD) || (lourd[1] && fr < BAL_MIN_LOURD)) continue;
          g.style.gridTemplateColumns = tpl; h = hs(); const d = Math.abs(h[0] - h[1]);
          if (d < best.d - 20) best = { tpl, d };
        }
        g.style.gridTemplateColumns = best.tpl;
      }
      h = hs();
      const si = h[0] < h[1] ? 0 : 1, diff = Math.abs(h[0] - h[1]);
      if (diff > 24) {
        // 1) tableau tronqué (« Afficher plus ») dans la colonne courte : montrer autant de lignes que l'écart le permet
        const more = [...k[si].querySelectorAll("[data-more]")].pop(), tr = more && more.closest(".panel")?.querySelector("tbody tr");
        const st = more && S.tables[more.dataset.more];
        const n = tr ? Math.floor(diff / (tr.getBoundingClientRect().height || 40)) : 0;
        const moreT = [...k[1 - si].querySelectorAll("[data-more]")].pop(), trT = moreT && moreT.closest(".panel")?.querySelector("tbody tr");
        const stT = moreT && S.tables[moreT.dataset.more], nT = trT && stT ? Math.min(Math.max(0, stT.limit - 5), Math.floor(diff / (trT.getBoundingClientRect().height || 40))) : 0;
        if (st && n >= 2 && !BAL_LOCK) { st.limit += n; again = true; }
        else if (nT >= 2 && !BAL_LOCK) { stT.limit -= nT; again = true; }   // tableau tronqué dans la colonne haute : moins de lignes (5 au minimum)
        else {
          // 2) sinon, agrandir le dernier graphique ou la dernière carte de la colonne courte
          const charts = [...k[si].querySelectorAll("[data-xy], [data-map]")].filter(c => c.clientWidth > 0 && !c.closest(".folded"));
          const c = charts[charts.length - 1];
          if (c) { c.dataset.hplus = Math.round(Math.min(diff, 420)); Ch.redraw(c); }
        }
      }
      g.classList.add("eq");
    });
    return again;
  }
  { let bt; addEventListener("resize", () => { clearTimeout(bt); bt = setTimeout(() => { if (balanceRows()) render(); }, 320); }); }
  /* ---- Tuiles KPI en dégradé sur toutes les pages (design demandé le 2026-12-17) : la couleur du dégradé est déduite de l'état
     de la tuile (alerte, bon, avertissement, non disponible) ou de la teinte du point de couleur du libellé ---- */
  const KG_CLASSES = ["kg-red", "kg-orange", "kg-green", "kg-teal", "kg-blue", "kg-purple", "kg-slate"];
  function kgFromColor(css) {
    const m = String(css || "").match(/(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:[,\s/]+(\d+(?:\.\d+)?))?/);
    if (!m) return "";
    if (m[4] !== undefined && Number(m[4]) === 0) return "kg-slate";
    const r = +m[1] / 255, g = +m[2] / 255, b = +m[3] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < .12) return "kg-slate";
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
    return h < 15 || h >= 345 ? "kg-red" : h < 60 ? "kg-orange" : h < 160 ? "kg-green" : h < 195 ? "kg-teal" : h < 240 ? "kg-blue" : "kg-purple";
  }
  function kpiGradients() {
    $$("#content .kpi").forEach(k => {
      if (KG_CLASSES.some(c => k.classList.contains(c))) return;
      let c = k.classList.contains("alert") || k.classList.contains("crit") ? "kg-red" : k.classList.contains("good") ? "kg-green" : k.classList.contains("warn") ? "kg-orange" : (k.classList.contains("nd") || k.classList.contains("pil-nd")) ? "kg-slate" : "";
      if (!c) { const dot = k.querySelector(".dot"); if (dot) c = kgFromColor(getComputedStyle(dot).backgroundColor); }
      if (!c) { const v = k.querySelector(".value"); if (v && v.style.color) c = kgFromColor(getComputedStyle(v).color); }
      k.classList.add("kg", c || "kg-blue");
    });
  }
  function render() {
    if (!VIEWS[S.tab]) S.tab = "briefing";
    window.HubLang = lang;
    document.documentElement.lang = lang;
    const tab = TABS.find(t => t.id === S.tab) || { t: S.tab };   // vue sans entrée de menu : ne pas planter
    $("#page-title").textContent = T(tab.t);
    $("#page-sub").innerHTML = PER ? `<span class="puce-date">${T("Période du")} ${dfmt(PER.debut)} ${T("au")} ${dfmt(PER.fin)}</span><span>${T("données extraites le")} ${dfmt(D.meta.donnees_jusqu_au || D.meta.extraction)}</span>`
      : `<span class="puce-date">${T("Situation au")} ${dfmt(D.meta.cutoff)}</span><span>${T("données extraites le")} ${dfmt(D.meta.extraction)}</span>`;
    buildNav();
    { const pb = $("#periodbar"); if (pb) pb.style.display = ((S.tab === "ops" && !PER) || ["comptes", "publication"].includes(S.tab)) ? "none" : ""; }   // le menu Opérations a son propre filtre de dates (instantané)
    Ch.clearRegistry(); Ch.hideTip();
    const [html, charts] = VIEWS[S.tab];
    const miss = partMissing(S.tab);
    if (miss) { $("#content").innerHTML = `<div class="empty"><div class="spinner" style="margin:0 auto 10px"></div>${T("Chargement des données détaillées…")}</div>`; setTimeout(() => loadPart(miss), 50); return; }
    $("#content").innerHTML = html();
    const ex = EXTRA_PANELS[S.tab]; if (ex) { try { $("#content").insertAdjacentHTML("beforeend", ex()); } catch (e) { console.warn("panneau ajouté", e); } }
    if (charts) charts();
    kpiGradients();
    enhancePanels();
    compactTexts();
    buildToc();
    placeLectures();
    compactGrids();
    if (balanceRows() && !BAL_LOCK) { BAL_LOCK = true; try { render(); } finally { BAL_LOCK = false; } return; }   // lignes de tableau ajoutées : second rendu
    closeMenus(); $("#menubar")?.classList.remove("open");
  }
  function rerenderTable(id) { render(); const el = document.querySelector(`[data-tsearch="${id}"]`); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }

  /* ================= Événements (délégation) ================= */
  document.addEventListener("click", e => {
    const t = e.target;
    const ngh = t.closest(".menu > .menu-btn"); if (ngh) { toggleNavGroup(ngh); return; }
    if (!t.closest(".menu")) closeMenus();
    const dl = t.closest("[data-lang]"); if (dl) { setLang(dl.dataset.lang); return; }
    if (t.closest("#method-link")) { go("method"); return; }
    const sbt = t.closest("[data-subtab]"); if (sbt && !sbt.disabled) { S[sbt.dataset.subtab] = sbt.dataset.v; render(); return; }
    const nav = t.closest("#navigation button[data-tab]"); if (nav) { go(nav.dataset.tab, nav.dataset.tab === "journey" ? S.caseKey : undefined); return; }
    const kg = t.closest(".kpi[data-go], .btn[data-go]"); if (kg) { go(kg.dataset.go); return; }
    const sf = t.closest("[data-subfold]"); if (sf) { const pn = sf.closest(".panel"); if (pn) pn.classList.toggle("sub-open"); if (sf.dataset.help) showHelp(sf, sf.dataset.help); return; }
    const hb = t.closest("[data-help]"); if (hb) { showHelp(hb, hb.dataset.help); return; }
    const cb = t.closest("[data-clamp]"); if (cb) { const el = cb.previousElementSibling; if (el) { el.classList.toggle("open"); cb.textContent = el.classList.contains("open") ? `${T("Réduire")} ▴` : `${T("Lire la suite")} ▾`; } return; }
    const sp = t.closest("[data-seipre]"); if (sp) { const v = sp.dataset.seipre, u = seiUnit(), lev = seiLev(); const opt = u && u.strategies ? u.strategies.find(s => s.id === "combinee") : null; LEV_KEYS().forEach((k, i) => { lev[k] = v === "max" ? 1 : v === "opt" && opt ? Number((opt.effort || [])[i]) || 0 : 0; }); render(); return; }
    if (t.closest("[data-seireset]")) { localSet("hub-seihdr-params", "{}"); render(); return; }
    const td = t.closest("[data-tdet]"); if (td) { e.preventDefault(); const u = (D.tendances?.unites || []).find(x => trKey(x) === td.dataset.tdet); if (u) { S.trNiv = u.niveau; S.trU = td.dataset.tdet; S.trF = S.tab === "tend-synthese" ? S.tsF : S.tcF; go("tendances"); } return; }
    const sgb = t.closest("[data-sig]"); if (sgb) { sigSet(sgb.dataset.sig, sgb.dataset.etat); render(); return; }
    const fb = t.closest("[data-fold]"); if (fb) { const sec = fb.closest(".panel, .prose-block"); sec.classList.toggle("folded"); const f = sec.classList.contains("folded"); fb.textContent = f ? `${T("Afficher")} ▾` : `${T("Masquer")} ▴`; if (!f) Ch.rerenderAll(); return; }
    const tc = t.closest("[data-toc]"); if (tc) { e.preventDefault(); const sec = document.getElementById(tc.dataset.toc); if (sec) { sec.classList.remove("folded"); const fb2 = sec.querySelector("[data-fold]"); if (fb2) fb2.textContent = `${T("Masquer")} ▴`; Ch.rerenderAll(); sec.scrollIntoView({ behavior: "smooth", block: "start" }); } return; }
    const oq = t.closest("[data-opq]");
    if (oq) { const G = D.operations?.lignes; const last = G?.sources?.derniere_notification || D.meta.cutoff; S.opD2 = last;
      S.opD1 = oq.dataset.opq === "all" ? (D.meta.plage_donnees?.[0] || addDays(last, -365)) : addDays(last, -(Number(oq.dataset.opq) - 1)); render(); return; }
    const jq = t.closest("[data-jlq]");
    if (jq) { const last = REF(); if (jq.dataset.jlq === "all") { S.jlD1 = ""; S.jlD2 = ""; } else { S.jlD2 = last; S.jlD1 = addDays(last, -(Number(jq.dataset.jlq) - 1)); } render(); document.getElementById("jr-all-panel")?.scrollIntoView({ block: "start" }); return; }
    const sg = t.closest(".seg[data-seg] button"); if (sg) { S[sg.parentElement.dataset.seg] = sg.dataset.v; render(); return; }
    const th = t.closest("th[data-sort]"); if (th) { const [id, k] = th.dataset.sort.split("|"); const st = S.tables[id]; if (st.sort === k) st.dir *= -1; else { st.sort = k; st.dir = -1; } rerenderTable(id); return; }
    const mr = t.closest("[data-more]"); if (mr) { S.tables[mr.dataset.more].limit += 100; render(); return; }
    const cv = t.closest("[data-csv]"); if (cv) { toCSV(cv.dataset.csv); return; }
    const xl = t.closest("[data-xlsx]"); if (xl) { downloadList(xl.dataset.xlsx); return; }
    const tg = t.closest("[data-tbl-toggle]"); if (tg) { toggleDataView(tg.closest(".panel")); return; }
    const ca = t.closest("[data-csv-any]"); if (ca) { panelCSV(ca.closest(".panel")); return; }
    const pa = t.closest("[data-png-any]"); if (pa) { const p = pa.closest(".panel"); Ch.downloadPanelPNG(p, (p.querySelector(".panel-head h2")?.textContent || "panneau").replace(/[^\w\-]+/g, "_")); return; }
    if (t.closest("[data-im-print]")) { window.print(); return; }
    if (t.closest("[data-zrlet]")) { S.zrLet = !S.zrLet; render(); return; }
    if (t.closest("[data-zrback]")) { S.zrZone = ""; S.zrAire = ""; render(); return; }
    const zc = t.closest("[data-zrcat]"); if (zc) { S.zrCat = S.zrCat === zc.dataset.zrcat ? "Toutes" : zc.dataset.zrcat; render(); return; }
    if (t.closest("[data-zr-report]")) { zrReportPNG(); return; }
    const gn = t.closest("[data-gsniv]"); if (gn) { S.gsNiv = gn.dataset.gsniv === "Déjà touchée" ? S.gsNiv : (S.gsNiv === gn.dataset.gsniv ? "Prioritaires" : gn.dataset.gsniv); if (gn.dataset.gsniv === "Déjà touchée") { render(); document.getElementById("gs-touched")?.scrollIntoView({ behavior: "smooth" }); return; } render(); return; }
    if (t.closest("[data-gs-report]")) { gsReportPNG(); return; }
    if (t.closest("[data-ap-xlsx]")) { apExcel(); return; }
    const pn = t.closest("[data-png]"); if (pn) { Ch.downloadPNG(pn.closest(".panel"), pn.dataset.png); return; }
    if (t.closest("[data-print]")) { print(); return; }
    if (t.closest("[data-pil-print]")) { pilPrint(); return; }
    if (t.closest("[data-reset-idx]")) { Object.assign(S, { idxZone: "Toutes", idxConf: "Toutes", idxActive: false, gen: "0", idxPeriod: "0" }); render(); return; }
    const gp = t.closest("[data-gen-pick]"); if (gp) { S.gen = gp.dataset.genPick; render(); return; }
    const oc = t.closest("[data-open-case]"); if (oc && !t.closest(".net-tools")) { go("journey", oc.dataset.openCase); return; }
    const nv = t.closest("[data-nav]"); if (nv) { const list = journeyList().map(x => x.index_key); if (!list.length) return; let i = list.indexOf(S.caseKey); i = nv.dataset.nav === "next" ? (i + 1) % list.length : (i - 1 + list.length) % list.length; go("journey", list[i]); return; }
    if (t.closest("a")) return;
    const tr = t.closest("tr[data-row]"); if (tr) {
      const [id, key] = tr.dataset.row.split(/\|(.+)/);
      if (id === "ov-zones") { S.zoneSel = key; go("territories"); }
      else if (id === "ter-zones") { S.zoneSel = key; render(); }
      else if (id === "idx") go("journey", key);
      else if (id === "ch") { S.chain = key; go("chains", key); }
      else if (id === "res") { S.resZone = key; render(); }
      else if (id === "brief-zones") { S.zoneSel = key; go("territories"); }
      else if (id === "tru") { S.trU = key; render(); scrollTo({ top: 0, behavior: "smooth" }); }
      else if (id === "sei-units") { S.seU = key; render(); scrollTo({ top: 0, behavior: "smooth" }); }
      else if (id === "rtm-geo") { S.rtmG = key; render(); }
      else if (id === "zr-rank" || id === "zr") { const zr_ = (zrData().zones || []).find(z => z.zone_sante === key); if (S.province !== "Toutes" && zr_ && zr_.categorie !== "Non touchée") { S.zrZone = key; S.zrAire = ""; } S.zrSel = key; render(); scrollTo({ top: 0, behavior: "smooth" }); }
      else if (id === "zr-aires") { S.zrAire = key; render(); }
      else if (id === "gs-z" || id === "gs-a" || id === "gs-c") { S.gsSel = key; render(); document.getElementById("c-gs-map")?.scrollIntoView({ behavior: "smooth", block: "center" }); }
      else if (id === "rg-a") { S.rgSel = key; render(); }
      else if (id === "gs-prov") { S.gsProv = S.gsProv === key ? "Toutes" : key; S.gsSel = ""; render(); }
      else if (id === "rtz-geo") { S.rtzG = key; render(); scrollTo({ top: 0, behavior: "smooth" }); }
      else if (id === "jr-all") { if (caseBy.has(key)) go("journey", key); }
      else if (id === "jr-ct") { S.nodeSel = key; $("#node-detail").innerHTML = nodeDetail(); $$("tr[data-row^='jr-ct|']").forEach(r => r.classList.toggle("selected", r === tr)); journeyCharts(); }
      return;
    }
    if (!t.closest(".search-box")) $("#case-results")?.classList.add("hide");
  });
  document.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset.state === "caseKey") { if (t.value) go("journey", t.value); return; }
    if (t.dataset.state === "zrZone") S.zrAire = "";
    if (t.dataset.state) { const v = t.value; S[t.dataset.state] = /^\d+$/.test(v) && ["netDepth", "nowH", "fH"].includes(t.dataset.state) ? Number(v) : v; if (t.dataset.state === "fLevel") { S.fTerr = ""; } if (t.dataset.state === "trNiv") { S.trU = ""; } if (t.dataset.state === "tsNiv") { S.tsZone = ""; } if (t.dataset.state === "tcNiv") { S.tcZone = ""; } if (t.dataset.state === "opProv") { S.opZone = "Toutes"; } if (t.dataset.state === "pilT") { S.pilZ = ""; S.pilA = ""; const gp = v === "National" ? "Toutes" : v; if ((D.provinces || []).some(x => x.province === gp) || gp === "Toutes") { S.province = gp; S._pilGP = gp; S.zoneSel = ""; S.follZone = "Toutes"; S.idxZone = "Toutes"; provSel.value = gp; } } if (t.dataset.state === "pilZ") { S.pilA = ""; } if (t.dataset.state === "gsProv" || t.dataset.state === "gsDate") { S.gsSel = ""; } if (t.dataset.state === "rtzProv") { S.rtzG = v === "Toutes" ? "National" : `P:${v}`; } render(); }
    if (t.dataset.check) { S[t.dataset.check] = t.checked; render(); }
    if (t.dataset.zrprov !== undefined) { S.province = t.value; S.zrZone = ""; S.zrAire = ""; S.zoneSel = ""; if (provSel) provSel.value = t.value; render(); }
  });
  let st; document.addEventListener("input", e => { const t = e.target; if (t.dataset.sei) { seiLev()[t.dataset.sei] = Number(t.value) / 100; seiSimUpdate(); return; } if (t.dataset.seip) { const o = seiOver(); const v = t.value === "" ? "" : (t.dataset.prop === "1" ? Number(t.value) / 100 : Number(t.value)); o[t.dataset.seip] = v; localSet("hub-seihdr-params", JSON.stringify(o)); t.closest(".sei-card")?.classList.add("edited"); return; } if (t.dataset.pil) { const o = pilSaved(); o[t.dataset.pil] = t.value; pilSave(o); return; } if (t.dataset.tsearch) { clearTimeout(st); st = setTimeout(() => { S.tables[t.dataset.tsearch].q = t.value; S.tables[t.dataset.tsearch].limit = 60; rerenderTable(t.dataset.tsearch); }, 250); } });

  /* ================= Initialisation ================= */
  const provSel = $("#province-filter");
  function fillProv() { provSel.innerHTML = ["Toutes", ...(D.provinces || []).map(x => x.province).filter(Boolean)].map(x => `<option value="${esc(x)}" ${x === S.province ? "selected" : ""}>${esc(T(x))}</option>`).join(""); }
  provSel.addEventListener("change", e => { S.province = e.target.value; S.zoneSel = ""; S.zrZone = ""; S.zrAire = ""; S.follZone = "Toutes"; S.idxZone = "Toutes"; render(); });
  function applyTheme(th) { document.documentElement.dataset.theme = th; $("#theme-toggle").textContent = `${th === "dark" ? "☀" : "◐"} ${T("Thème")}`; localSet("hub-theme", th); }
  $("#theme-toggle").addEventListener("click", () => { applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"); render(); });
  function setLang(l) { lang = l === "en" ? "en" : "fr"; localSet("hub-lang", lang); applyTextes(document.documentElement.classList.contains("explications")); applyReunion(document.documentElement.classList.contains("reunion")); $("#lang-toggle").textContent = `${lang.toUpperCase()} ▾`; applyTheme(document.documentElement.dataset.theme || "light"); fillProv(); translateStatic(); $("#user-chip")?.remove(); O.userChip(); render(); }
  $("#menu-toggle").addEventListener("click", () => $("#menubar").classList.toggle("open"));
  function translateStatic() { $$("[data-i18n]").forEach(el => { el.dataset.fr ??= el.textContent; el.textContent = T(el.dataset.fr); }); $("#privacy").textContent = T(D.meta.privacy || ""); $("#generated").textContent = `${T("Généré le")} ${D.meta.generated_at}`; const sd = $("#side-date"); if (sd) sd.textContent = `${T("Situation au")} ${dfmt(D.meta.cutoff)}`; }
  applyTheme(localGet("hub-theme") || "light");
  applyReunion(localGet("hub-reunion") === "1");
  applyTextes(localGet("hub-explications") === "1");
  $("#textes-toggle")?.addEventListener("click", () => applyTextes(!document.documentElement.classList.contains("explications")));
  $("#reunion-toggle")?.addEventListener("click", () => applyReunion(!document.documentElement.classList.contains("reunion")));
  $("#lang-toggle").textContent = `${lang.toUpperCase()} ▾`;

  /* ================= Période d’analyse (calendrier) ================= */
  const SERVED_P = location.protocol.startsWith("http") && !isPublic && !window.HUB_STATIC;
  const STATIC_P = (window.HUB_STATIC && window.HUB_STATIC.periodes) || [];
  const RANGE = D.meta.plage_donnees || [D.preprocessing?.fenetre_dates?.[0], D.meta.cutoff];
  const DMAX = RANGE[1] || D.meta.cutoff, DMIN = RANGE[0] || DMAX;
  const PRESETS = [["7", "7 j"], ["14", "14 j"], ["21", "21 j"], ["28", "28 j"], ["42", "42 j"], ["90", "90 j"], ["all", "Tout"]];
  function periodBar() {
    const el = $("#periodbar"); if (!el) return;
    if (isPublic && !STATIC_P.length) { el.remove(); return; }
    if (isPublic) {   // site public : périodes prédéfinies précalculées
      const cur = PER ? `${PER.debut}_${PER.fin}` : "";
      el.innerHTML = `<div class="pb-main"><span class="pb-title"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3zm12 8H5v9h14zM5 8h14V6H5z"/></svg>${T("Période d’analyse")}</span>
        <div class="seg pb-presets">${STATIC_P.map(x => `<button type="button" data-ps="${x.cle}" class="${cur === x.cle ? "on" : ""}">${x.jours} ${T("j")}</button>`).join("")}<button type="button" data-ps="" class="${PER ? "" : "on"}">${T("Tout")}</button></div>
        <span class="pb-state small">${T("Derniers jours jusqu’au")} ${dfmt(DMAX)}, ${T(pubParcours ? "version publique pseudonymisée" : "version publique agrégée")}</span></div>
        ${PER ? `<div class="pb-active"><b>${T("Résultats du")} ${dfmt(PER.debut)} ${T("au")} ${dfmt(PER.fin)}</b>, ${T("cas notifiés et contacts suivis pendant la période ; statuts de suivi et zones à risque à la date de fin ; Rt et prévisions estimés sur tout l’historique jusqu’à la date de fin, affichés sur la période.")}</div>` : ""}`;
      return;
    }
    const d0 = PER ? PER.debut : DMIN, d1 = PER ? PER.fin : DMAX;
    const presetOn = k => k === "all" ? !PER : (PER && PER.fin === DMAX && days(PER.debut, PER.fin) + 1 === Number(k));
    el.innerHTML = `
      <div class="pb-main">
        <span class="pb-title"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3zm12 8H5v9h14zM5 8h14V6H5z"/></svg>${T("Période d’analyse")}</span>
        <label class="pb-date">${T("Du")}<input type="date" id="pb-d0" value="${d0}" min="${DMIN}" max="${DMAX}" ${SERVED_P ? "" : "disabled"}></label>
        <label class="pb-date">${T("au")}<input type="date" id="pb-d1" value="${d1}" min="${DMIN}" max="${DMAX}" ${SERVED_P ? "" : "disabled"}></label>
        <div class="seg pb-presets">${PRESETS.map(([k, t]) => `<button type="button" data-pp="${k}" class="${presetOn(k) ? "on" : ""}" ${SERVED_P ? "" : "disabled"}>${T(t)}</button>`).join("")}</div>
        <label class="pb-date" title="${T("Nombre de jours jusqu’à la dernière date des données")}">${T("Derniers")}<input type="number" id="pb-n" min="1" max="${days(DMIN, DMAX) + 1}" step="1" value="${PER && PER.fin === DMAX ? days(PER.debut, PER.fin) + 1 : ""}" placeholder="${T("N")}" style="width:72px" ${SERVED_P ? "" : "disabled"}>${T("jours")}</label>
        <span class="pb-state small" id="pb-state">${SERVED_P ? T("Choisissez les dates : tous les menus se recalculent automatiquement.") : T("Pour recalculer par période, ouvrez l’outil avec 00_INTERFACE.")}</span>
      </div>
      ${PER ? `<div class="pb-active"><b>${T("Résultats du")} ${dfmt(PER.debut)} ${T("au")} ${dfmt(PER.fin)}</b>, ${T("cas notifiés et contacts suivis pendant la période ; statuts de suivi et zones à risque à la date de fin ; Rt et prévisions estimés sur tout l’historique jusqu’à la date de fin, affichés sur la période.")} <button class="btn sm" type="button" data-pp="all">✕ ${T("Revenir à toute la période")}</button>${pbLivrables()}</div>` : ""}`;
  }
  /* livrables de la période (rapport, présentation avec les KPI de la période, synthèse) : produits au recalcul de la période */
  function pbLivrables() {
    const L = D.livrables || {}, lb = L.base || "../reports/periodes/";
    if (!(L.rapport || L.presentation || L.synthese)) return "";
    const a = (f, fmt, t, sous) => f ? { href: `${lb}${encodeURIComponent(f)}${VQ()}`, nom: f, fmt, titre: T(t), sous: T(sous) } : null;
    return `<div class="flex" style="gap:6px;flex-wrap:wrap;margin-top:6px"><span class="small"><b>${T("Livrables de la période")} :</b></span>${menuRapport([a(L.presentation, "pptx", "Présentation", "PowerPoint, chiffres de la période"), a(L.rapport, "pdf", "Rapport", "PDF"), a(L.synthese, "xlsx", "Synthèse par zone", "Excel")], "Télécharger", { btn: "sm", cls: "gauche" })}</div>`;
  }
  function gotoPeriod(d0, d1) {
    const base = location.pathname + (d0 ? `?p=${d0}_${d1}` : "") + location.hash;
    location.href = base;
  }
  let pbTimer = null, pbPoll = null;
  function overlay(show, title, sub) {
    const o = $("#pb-overlay"); if (!o) return;
    o.classList.toggle("hide", !show);
    if (title !== undefined) $("#pb-ov-title").textContent = title;
    if (sub !== undefined) $("#pb-ov-sub").textContent = sub;
  }
  async function applyPeriod(d0, d1) {
    if (!SERVED_P) return;
    if (!d0 || !d1) return;
    if (d0 > d1) [d0, d1] = [d1, d0];
    if (d0 < DMIN) d0 = DMIN; if (d1 > DMAX) d1 = DMAX;
    if (d0 <= DMIN && d1 >= DMAX) { if (PER) gotoPeriod(); return; }
    if (PER && PER.debut === d0 && PER.fin === d1) return;
    overlay(true, `${T("Recalcul de toutes les analyses")} : ${dfmt(d0)} → ${dfmt(d1)}`, T("Données arrêtées à la date de fin, puis indicateurs, graphiques, zones à risque et modèles recalculés."));
    $("#pb-ov-log").textContent = "";
    try {
      const r = await fetch("/api/periode", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ debut: d0, fin: d1 }) });
      const j = await r.json();
      if (!j.ok) { overlay(true, T("Recalcul impossible"), j.error || ""); return; }
      const poll = async () => {
        const st = await (await fetch("/api/periode/status")).json();
        $("#pb-ov-log").textContent = st.log || ""; $("#pb-ov-sub").textContent = `${T("Temps écoulé")} : ${nf(st.elapsed || 0, 0)} s`;
        if (st.running) { pbPoll = setTimeout(poll, 600); return; }
        if (st.ok) { overlay(true, T("Période prête : affichage…")); gotoPeriod(d0, d1); }
        else overlay(true, T("Le recalcul a échoué"), st.error || "");
      };
      poll();
    } catch (e) { overlay(true, T("Serveur local injoignable"), T("Relancez 00_INTERFACE puis réessayez.")); }
  }
  document.addEventListener("change", e => {
    if (e.target.id === "pb-n") {
      const n = Math.round(Number(e.target.value));
      if (!(n >= 1)) return;
      clearTimeout(pbTimer);
      applyPeriod(addDays(DMAX, -(Math.min(n, days(DMIN, DMAX) + 1) - 1)), DMAX);
      return;
    }
    if (e.target.id === "pb-d0" || e.target.id === "pb-d1") {
      clearTimeout(pbTimer);
      const d0 = $("#pb-d0").value, d1 = $("#pb-d1").value;
      if (!d0 || !d1) return;
      $("#pb-state").textContent = `${T("Recalcul dans un instant")} : ${dfmt(d0 < d1 ? d0 : d1)} → ${dfmt(d0 < d1 ? d1 : d0)}…`;
      pbTimer = setTimeout(() => applyPeriod(d0, d1), 900);
    }
  });
  document.addEventListener("click", e => {
    const ps = e.target.closest("[data-ps]");
    if (ps) { const k = ps.dataset.ps; location.href = location.pathname + (k ? `?p=${k}` : "") + location.hash; return; }
    const b = e.target.closest("[data-pp]"); if (!b) return;
    e.preventDefault();
    const k = b.dataset.pp;
    if (k === "all") { if (PER) gotoPeriod(); return; }
    applyPeriod(addDays(DMAX, -(Number(k) - 1)), DMAX);
  });
  $("#pb-ov-close")?.addEventListener("click", () => { clearTimeout(pbPoll); overlay(false); });

  if (isPublic || !TABS.some(t => t.id === "upload")) $("#up-btn")?.remove(); else $("#up-btn")?.addEventListener("click", () => go("upload"));
  O.userChip();
  /* menus « Télécharger le rapport » : fermeture au clic en dehors ou sur une entrée */
  document.addEventListener("click", e => { document.querySelectorAll("details.menu-rapport[open]").forEach(d => { if (!d.contains(e.target) || e.target.closest("a")) d.removeAttribute("open"); }); });
  fillProv(); translateStatic(); readHash(); periodBar(); render();
})();
