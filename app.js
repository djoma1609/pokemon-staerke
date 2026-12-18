"use strict";
/* Die Stärke der Pokémon – eigenständige Web-App.
   Daten liegen zuerst auf dem Gerät (localStorage + IndexedDB) und werden mit dem OneDrive-App-Ordner abgeglichen.
   Bewertet wird am Laptop (laptop/bewerten.ps1 mit Claude Code), nicht im Browser. */
// Fenster (<dialog>) gibt es auf dem iPhone erst ab iOS 15.4
if (typeof HTMLDialogElement !== "function") {
  const w = document.createElement("p"); w.className = "err";
  w.textContent = "Dieses Handy braucht ein Update, damit alle Knöpfe gehen: Einstellungen → Allgemein → Softwareupdate.";
  document.querySelector(".wrap").prepend(w);
}

const CFG = Object.assign({ msClientId: "", msTenant: "consumers" }, window.APP_CONFIG || {});
const LS = { cards: "sdp.cards", deleted: "sdp.deleted", dirty: "sdp.dirty", pending: "sdp.pending", pendDel: "sdp.pendDel", client: "sdp.msClientId", err: "sdp.lastErr", ideen: "sdp.ideen" };
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const $ = (s) => document.querySelector(s);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
const eur2 = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const eur0 = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const money = (n) => (n >= 10 ? eur0 : eur2).format(n);
function noteErr(where, e) {
  const t = where + ": " + String((e && (e.errorMessage || e.message || e.code)) || e).slice(0, 300);
  lsSet(LS.err, new Date().toLocaleString("de-DE") + " – " + t);
}

/* ---------- Blob-Speicher auf dem Gerät ---------- */
const idb = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open("sdp", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("blobs");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction("blobs", mode); const rq = fn(t.objectStore("blobs"));
      t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  };
  return { get: (k) => tx("readonly", (s) => s.get(k)), set: (k, v) => tx("readwrite", (s) => s.put(v, k)), del: (k) => tx("readwrite", (s) => s.delete(k)) };
})();

/* ---------- Sammlung ---------- */
let cards = lsGet(LS.cards, {});
let deleted = lsGet(LS.deleted, {});
let ideen = lsGet(LS.ideen, {}); // Ideen des Kindes für die App, Gespräch mit dem Ideen-Helfer am Laptop
function persist(dirty) {
  lsSet(LS.cards, cards); lsSet(LS.deleted, deleted); lsSet(LS.ideen, ideen);
  if (dirty) { lsSet(LS.dirty, true); scheduleSync(); }
  renderAlbum();
}

/* ---------- Bewertung ---------- */
const GRADES = [
  { min: 10, label: "Mint (wie neu)", cls: "good", mult: 1 },
  { min: 8, label: "Near Mint (fast wie neu)", cls: "good", mult: 0.95 },
  { min: 7, label: "Excellent (sehr gut)", cls: "good", mult: 0.75 },
  { min: 6, label: "Good (gut)", cls: "warn", mult: 0.6 },
  { min: 5, label: "Light Played (leicht bespielt)", cls: "warn", mult: 0.45 },
  { min: 3, label: "Played (bespielt)", cls: "bad", mult: 0.3 },
  { min: 0, label: "Poor (stark beschädigt)", cls: "bad", mult: 0.15 },
];
const TIERS = ["Alltagskarte", "Guter Fund", "Starke Karte", "Schatz!", "Mega-Schatz!"];
const gradeOf = (note) => GRADES.find((g) => note >= g.min) || GRADES[GRADES.length - 1];
function cardValue(c) {
  if (typeof c.eigenerPreis === "number") return { lo: c.eigenerPreis, hi: c.eigenerPreis, src: "eigen" };
  const m = gradeOf(c.zustand.note).mult;
  const base = c.markt || c.wert;
  return { lo: base.von * m, hi: base.bis * m, src: c.markt ? "markt" : "schaetzung" };
}
const mid = (c) => { const v = cardValue(c); return (v.lo + v.hi) / 2; };
function valueText(c) {
  const v = cardValue(c);
  return v.hi - v.lo < 0.01 ? money(v.lo) : money(v.lo) + " – " + money(v.hi);
}
const tier = (c) => { const m = mid(c); return m >= 100 ? 5 : m >= 20 ? 4 : m >= 5 ? 3 : m >= 1 ? 2 : 1; };
function stars(c) {
  const n = tier(c);
  return h("span", { class: "stars", role: "img", "aria-label": n + " von 5 Sternen" }, "★".repeat(n), h("i", { text: "★".repeat(5 - n) }));
}

/* ---------- Ergebnis vom Laptop ----------
   Das Handy bewertet nicht selbst. Es legt Fotos und einen Auftrag in OneDrive ab (eingang/<id>.json),
   der Laptop bewertet mit Claude Code und schreibt ergebnisse/<id>.json zurück. */
const LEVEL = ["niedrig", "mittel", "hoch"];
const str = (v, max = 120) => (v == null ? "" : String(v).trim().slice(0, max));
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const lvl = (v) => (LEVEL.includes(v) ? v : "niedrig");
const isDone = (c) => !!(c && c.zustand && c.wert);
const photoPath = (v) => { const t = str(v, 200); return /^fotos\/[A-Za-z0-9_.-]+\.jpg$/.test(t) ? t : ""; };
function fromLaptop(k) {
  if (!k || typeof k !== "object") return null;
  const z = k.zustand || {}, w = k.wert || {};
  let von = num(w.von, 0, 1e6, 0), bis = num(w.bis, 0, 1e6, von);
  if (bis < von) [von, bis] = [bis, von];
  const g = (x) => Math.round(num(z[x], 1, 10, 5));
  const c = {
    name: str(k.name), nameDe: str(k.nameDe) || str(k.name), nameEn: str(k.nameEn) || str(k.name),
    sprache: str(k.sprache, 40), set: str(k.set), setEn: str(k.setEn) || str(k.set), nummer: str(k.nummer, 30),
    jahr: num(k.jahr, 0, 2100, 0) >= 1996 ? Math.round(Number(k.jahr)) : 0,
    seltenheit: str(k.seltenheit, 60), variante: str(k.variante, 60), kartenart: str(k.kartenart, 40), typ: str(k.typ, 40),
    kp: Math.round(num(k.kp, 0, 999, 0)), uebersetzung: str(k.uebersetzung, 1500),
    zustand: { note: g("note"), zentrierung: g("zentrierung"), ecken: g("ecken"), kanten: g("kanten"), oberflaeche: g("oberflaeche"), hinweis: str(z.hinweis, 400), fotoOk: z.fotoOk !== false },
    wert: { von, bis, sicherheit: lvl(w.sicherheit), begruendung: str(w.begruendung, 400) },
    erkennung: lvl(k.erkennung),
  };
  const m = k.markt;
  if (m && Number(m.von) > 0) {
    const mv = num(m.von, 0, 1e6, 0), mb = num(m.bis, mv, 1e6, mv);
    c.markt = { von: mv, bis: mb, stand: str(m.stand, 20), url: typeof m.url === "string" && m.url.startsWith("https://") ? m.url : "", set: str(m.set) };
  }
  return c;
}

/* ---------- Marktpreis (Cardmarket-Daten über die Pokémon-TCG-API) ---------- */
async function lookupPrice(c) {
  if (/japan|korea|chines|thai|indones/i.test(c.sprache)) return null; // andere Sets und Nummern
  const name = (c.nameEn || c.name || "").replace(/["\\]/g, "").trim();
  if (!name) return null;
  const [rawNum, rawTotal] = c.nummer.split("/").map((s) => s.trim());
  const n = /^\d+$/.test(rawNum || "") ? String(parseInt(rawNum, 10)) : (rawNum || "").replace(/[^A-Za-z0-9]/g, "");
  const total = /^\d+$/.test(rawTotal || "") ? parseInt(rawTotal, 10) : null;
  const q = `name:"${name}"` + (n ? ` number:${n}` : "");
  const url = "https://api.pokemontcg.io/v2/cards?pageSize=30&select=id,name,number,set,cardmarket&q=" + encodeURIComponent(q);
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) return null;
    const list = ((await r.json()).data || []).filter((d) => d && d.cardmarket && d.cardmarket.prices);
    const setName = (c.setEn || "").toLowerCase();
    const score = (d) => {
      const sn = ((d.set && d.set.name) || "").toLowerCase();
      return (total && d.set && d.set.printedTotal === total ? 2 : 0) + (setName && sn === setName ? 3 : setName && (sn.includes(setName) || setName.includes(sn)) ? 1 : 0);
    };
    list.sort((a, b) => score(b) - score(a));
    const best = list[0];
    if (!best || (list.length > 1 && score(best) === 0) || (!n && score(best) < 3)) return null;
    const p = best.cardmarket.prices;
    const keys = /reverse/i.test(c.variante) ? ["reverseHoloTrend", "reverseHoloAvg30", "reverseHoloSell"] : ["trendPrice", "avg30", "averageSellPrice"];
    const vals = keys.map((k) => Number(p[k])).filter((v) => v > 0);
    if (!vals.length) return null;
    const link = typeof best.cardmarket.url === "string" && best.cardmarket.url.startsWith("https://") ? best.cardmarket.url : "";
    return { von: Math.min(...vals), bis: Math.max(...vals), stand: str(best.cardmarket.updatedAt, 20), url: link, set: str(best.set && best.set.name) };
  } catch (e) { return null; } finally { clearTimeout(timer); }
}

/* ---------- Fotos ---------- */
async function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  try { const img = new Image(); img.src = url; await img.decode(); return img; }
  finally { setTimeout(() => URL.revokeObjectURL(url), 4000); }
}
async function resize(blob, maxSide, q) {
  const img = await loadImage(blob);
  const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const out = await new Promise((res) => c.toBlob(res, "image/jpeg", q));
  if (!out) throw new Error("Bild konnte nicht umgewandelt werden");
  return out;
}
const thumbUrls = new Map();
let dlChain = Promise.resolve();
async function fullPhoto(id, side) {
  const local = await idb.get(side + ":" + id).catch(() => null);
  if (local) return local;
  const c = cards[id];
  if (side === "v" && c && c.dateiK) { // zugeschnittenes Bild vom Laptop, einmal laden und merken
    const k = await idb.get("k:" + id).catch(() => null);
    if (k) return k;
    if (auth.account && navigator.onLine) {
      const job = dlChain.then(() => driveDownload(c.dateiK)).catch(() => null); dlChain = job;
      const b = await job; if (b) { idb.set("k:" + id, b).catch(() => {}); return b; }
    }
  }
  const name = c && (side === "v" ? c.dateiV : c.dateiH);
  if (!name || !auth.account || !navigator.onLine) return null;
  const job = dlChain.then(() => driveDownload(name)).catch(() => null);
  dlChain = job; return job;
}
async function thumbFor(id) {
  if (thumbUrls.has(id)) return thumbUrls.get(id);
  let b = await idb.get("t:" + id).catch(() => null);
  if (!b) {
    const full = await fullPhoto(id, "v");
    if (full) { b = await resize(full, 320, 0.72).catch(() => null); if (b) idb.set("t:" + id, b).catch(() => {}); }
  }
  if (!b) return "";
  const u = URL.createObjectURL(b); thumbUrls.set(id, u); return u;
}

/* ---------- Microsoft-Anmeldung und OneDrive ---------- */
const SCOPES = ["Files.ReadWrite.AppFolder"];
const REDIRECT = location.origin + location.pathname.replace(/index\.html$/, "");
const GRAPH = "https://graph.microsoft.com/v1.0/me/drive/special/approot";
const auth = {
  pca: null, account: null, needLogin: false,
  clientId() { return lsGet(LS.client, "") || CFG.msClientId; },
  async init() {
    const id = this.clientId();
    if (!id || !window.msal) return;
    try {
      this.pca = await msal.PublicClientApplication.createPublicClientApplication({
        auth: { clientId: id, authority: "https://login.microsoftonline.com/" + CFG.msTenant, redirectUri: REDIRECT },
        cache: { cacheLocation: "localStorage" },
      });
      const r = await this.pca.handleRedirectPromise();
      this.account = (r && r.account) || this.pca.getAllAccounts()[0] || null;
    } catch (e) { noteErr("Microsoft-Anmeldung", e); }
  },
  login() { return this.pca.loginRedirect({ scopes: SCOPES, prompt: "select_account" }); },
  logout() { const a = this.account; this.account = null; return this.pca.logoutRedirect({ account: a, postLogoutRedirectUri: REDIRECT }); },
  async token() {
    try { const r = await this.pca.acquireTokenSilent({ scopes: SCOPES, account: this.account }); this.needLogin = false; return r.accessToken; }
    catch (e) { if (e instanceof msal.InteractionRequiredAuthError) this.needLogin = true; throw e; }
  },
};
async function graph(path, opts) {
  const t = await auth.token();
  const o = opts || {};
  return fetch(GRAPH + path, { ...o, headers: { Authorization: "Bearer " + t, ...(o.headers || {}) } });
}
const enc = (name) => name.split("/").map(encodeURIComponent).join("/");
async function driveDownload(name) {
  const r = await graph(":/" + enc(name) + "?select=id,@microsoft.graph.downloadUrl");
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("OneDrive antwortet mit " + r.status);
  const j = await r.json();
  const u = j["@microsoft.graph.downloadUrl"] || j["@content.downloadUrl"];
  if (!u) throw new Error("OneDrive liefert keinen Download-Link");
  const d = await fetch(u);
  if (!d.ok) throw new Error("Download fehlgeschlagen: " + d.status);
  return d.blob();
}
async function driveUpload(name, body, type) {
  const r = await graph(":/" + enc(name) + ":/content", { method: "PUT", headers: { "Content-Type": type }, body });
  if (!r.ok) throw new Error("OneDrive-Upload fehlgeschlagen: " + r.status);
}
async function driveDelete(name) {
  const r = await graph(":/" + enc(name), { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw new Error("OneDrive-Löschen fehlgeschlagen: " + r.status);
}

function merge(remote) {
  const rc = remote.cards || {}, rd = remote.deleted || {};
  for (const [id, ts] of Object.entries(rd)) if (!(deleted[id] >= ts)) deleted[id] = ts;
  for (const [id, c] of Object.entries(rc)) {
    if (!c || typeof c !== "object" || (!isDone(c) && c.status !== "wartet" && c.status !== "fehler")) continue;
    const mine = cards[id];
    if (!mine || (c.geaendert || 0) > (mine.geaendert || 0)) cards[id] = c;
  }
  for (const id of Object.keys(cards)) if (deleted[id] >= (cards[id].geaendert || 0)) delete cards[id];
  for (const [id, i] of Object.entries(remote.ideen || {})) {
    if (!i || typeof i !== "object" || !Array.isArray(i.verlauf)) continue;
    if (!ideen[id] || (i.geaendert || 0) > (ideen[id].geaendert || 0)) ideen[id] = i;
  }
}
function csv() {
  const esc = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const rows = [["Name", "Originalname", "Set", "Nummer", "Sprache", "Seltenheit", "Variante", "Zustand", "Wert von (EUR)", "Wert bis (EUR)", "Preisquelle", "Anzahl", "Foto"]];
  for (const c of Object.values(cards).filter(isDone)) {
    const v = cardValue(c);
    rows.push([c.nameDe, c.name, c.set, c.nummer, c.sprache, c.seltenheit, c.variante, c.zustand.note, v.lo.toFixed(2).replace(".", ","), v.hi.toFixed(2).replace(".", ","), { eigen: "eigener Preis", markt: "Cardmarket", schaetzung: "Schätzung" }[v.src], c.anzahl || 1, c.dateiV || ""]);
  }
  return "\ufeff" + rows.map((r) => r.map(esc).join(";")).join("\r\n");
}
let syncing = false, syncTimer = null, syncState = "";
function setSync(state) {
  syncState = state;
  const chip = $("#syncChip");
  const map = {
    lokal: ["Nur auf diesem Gerät", ""], ok: ["In OneDrive gesichert", "ok"], busy: ["Sichert …", "busy"],
    offline: ["Offline – sichert später", ""], login: ["OneDrive neu verbinden", "bad"], fehler: ["OneDrive-Fehler", "bad"],
  };
  const [text, cls] = map[state] || map.lokal;
  chip.textContent = text; chip.className = "chip " + cls;
}
function scheduleSync() { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 1200); }
async function sync() {
  if (syncing) { scheduleSync(); return; }
  if (!auth.account) { setSync("lokal"); return; }
  if (!navigator.onLine) { setSync("offline"); return; }
  syncing = true; setSync("busy");
  try {
    const blob = await driveDownload("sammlung.json");
    let remoteText = "";
    if (blob) {
      remoteText = await blob.text();
      let remote;
      try { remote = JSON.parse(remoteText); } catch (e) { throw new Error("sammlung.json in OneDrive ist unlesbar – nichts wird überschrieben"); }
      merge(remote);
    }
    let pend = lsGet(LS.pending, []);
    for (const p of pend.slice()) {
      const b = await idb.get(p.key).catch(() => null);
      if (b) await driveUpload(p.name, b, p.type || "image/jpeg");
      pend = pend.filter((x) => x.key !== p.key); lsSet(LS.pending, pend);
      idb.del(p.key).catch(() => {});
    }
    let dels = lsGet(LS.pendDel, []);
    for (const name of dels.slice()) { await driveDelete(name); dels = dels.filter((x) => x !== name); lsSet(LS.pendDel, dels); }
    await checkLaptop();
    const text = JSON.stringify({ version: 1, cards, deleted, ideen });
    if (text !== remoteText) {
      await driveUpload("sammlung.json", text, "application/json");
      await driveUpload("sammlung.csv", csv(), "text/csv");
    }
    lsSet(LS.dirty, false); persist(false); setSync("ok");
  } catch (e) {
    noteErr("OneDrive", e); setSync(auth.needLogin ? "login" : "fehler");
  } finally { syncing = false; }
}
let laptop = null; // letzter Stand aus laptop-status.json
const waitingIds = () => Object.keys(cards).filter((id) => cards[id].status === "wartet");
const waitingIdeas = () => Object.keys(ideen).filter((id) => ideen[id].status === "wartet");
async function checkLaptop() {
  const pend = lsGet(LS.pending, []);
  const ids = waitingIds().filter((id) => !pend.some((p) => p.key === "m:" + id));
  const iids = waitingIdeas().filter((id) => !pend.some((p) => p.key === "m:" + id));
  if (!ids.length && !iids.length) return;
  for (const id of iids) {
    const blob = await driveDownload("ergebnisse/" + id + ".json");
    if (!blob) continue;
    let r; try { r = JSON.parse(await blob.text()); } catch (e) { continue; }
    const i = ideen[id];
    if (!r || !i || Number(r.versuch) !== i.versuch) continue;
    const n = Object.assign({}, i, { geaendert: Date.now() });
    if (r.status === "fertig" && r.idee && str(r.idee.antwort)) {
      n.verlauf = i.verlauf.concat([{ von: "helfer", text: str(r.idee.antwort, 800), zeit: Date.now() }]);
      n.status = "bereit"; n.fertig = r.idee.fertig === true; n.neu = true;
      if (str(r.idee.titel)) n.titel = str(r.idee.titel, 60);
      if (str(r.idee.zusammenfassung)) n.zusammenfassung = str(r.idee.zusammenfassung, 1200);
      delete n.fehler;
    } else {
      n.status = "fehler"; n.fehler = str(r.fehler, 200) || "Das hat nicht geklappt. Schick deine Nachricht gleich noch einmal.";
    }
    ideen[id] = n;
  }
  if (iids.length) renderIdea();
  for (const id of ids) {
    const blob = await driveDownload("ergebnisse/" + id + ".json");
    if (!blob) continue;
    let r; try { r = JSON.parse(await blob.text()); } catch (e) { continue; }
    const c = cards[id];
    if (!r || !c || Number(r.versuch) !== (c.versuch || 1)) continue;
    const k = r.status === "fertig" ? fromLaptop(r.karte) : null;
    if (k) {
      k.dateiV = photoPath(r.karte.dateiV) || c.dateiV; k.dateiH = photoPath(r.karte.dateiH) || c.dateiH;
      if (!k.dateiH) delete k.dateiH;
      const kk = photoPath(r.karte.dateiK); if (kk) k.dateiK = kk;
      if (kk) { idb.del("t:" + id).catch(() => {}); const u = thumbUrls.get(id); if (u) { URL.revokeObjectURL(u); thumbUrls.delete(id); } }
      cards[id] = Object.assign(k, { status: "fertig", neu: true, anzahl: c.anzahl || 1, erstellt: c.erstellt, geaendert: Date.now() });
    } else {
      cards[id] = Object.assign({}, c, { status: "fehler", fehler: str(r.fehler, 200) || "Die Karte konnte nicht bewertet werden.", geaendert: Date.now() });
    }
  }
  try {
    const s = await driveDownload("laptop-status.json");
    if (s) { const j = JSON.parse(await s.text()); laptop = { zuletzt: Date.parse(j.zuletzt) || 0, zustand: str(j.zustand, 20), hinweis: str(j.hinweis, 200) }; }
  } catch (e) {}
}
// Nachsehen: alle 20 s, solange eine Karte frisch unterwegs ist (unter 1 Stunde), sonst alle 2 Minuten.
let tick = 0;
setInterval(() => {
  tick++;
  if (document.hidden || !auth.account || syncing) return;
  const ids = waitingIds(), iids = waitingIdeas(); if (!ids.length && !iids.length) return;
  const fresh = ids.some((id) => Date.now() - (cards[id].geaendert || 0) < 3600e3) || iids.some((id) => Date.now() - (ideen[id].geaendert || 0) < 3600e3);
  if (fresh || tick % 6 === 0) sync();
}, 20000);
window.addEventListener("online", scheduleSync);
document.addEventListener("visibilitychange", () => { if (!document.hidden && auth.account) scheduleSync(); });

/* ---------- Album ---------- */
let sortBy = "neu";
let authReady = false;
function laptopText(nWait, seit) {
  // wie bei Verträge: Der Wächter am Laptop startet die Bewertung, sobald die Karte in OneDrive ankommt.
  if (!nWait) return "";
  const k = nWait === 1 ? "Deine Karte wartet" : "Deine " + nWait + " Karten warten";
  if (!auth.account) return k + " darauf, dass OneDrive verbunden wird.";
  const l = laptop || {}, alt = Date.now() - (l.zuletzt || 0);
  if (l.zustand === "arbeitet" && alt < 45 * 60000) return "Der Laptop schaut sich deine Karte gerade an!";
  if (l.hinweis && l.zuletzt > seit) return l.hinweis;
  if (Date.now() - seit < 5 * 60000) return "Deine Karte ist unterwegs zum Laptop. Gleich geht es los!";
  return "Der Laptop schläft gerade. " + k + ", bis er wieder an ist.";
}
function pendingTile(id, c) {
  const img = h("img", { alt: "" });
  thumbFor(id).then((u) => { if (u) img.src = u; });
  const err = c.status === "fehler";
  return h("button", { class: "tile wait" + (err ? " oops" : ""), type: "button", onclick: () => openPending(id) },
    h("span", { class: "in" }, img,
      h("b", { text: err ? "Hat nicht geklappt" : "Unterwegs …" }),
      h("span", { class: "sub", text: err ? "Tippe hier" : "Der Laptop bewertet sie" }),
      h("span", { class: "pill " + (err ? "bad" : "warn"), text: err ? "Fehler" : "Wartet" })));
}
function renderAlbum() {
  const all = Object.entries(cards).map(([id, c]) => ({ id, c }));
  const list = all.filter(({ c }) => isDone(c)), waiting = all.filter(({ c }) => !isDone(c));
  let count = 0, total = 0, top = null;
  for (const { c } of list) { const n = c.anzahl || 1; count += n; total += mid(c) * n; if (!top || mid(c) > mid(top)) top = c; }
  $("#stCount").textContent = String(count);
  $("#stValue").textContent = "ca. " + eur0.format(total);
  $("#stTop").textContent = top ? top.nameDe + " · " + valueText(top) : "Noch keine";
  const q = $("#q").value.trim().toLowerCase();
  let shown = q ? list.filter(({ c }) => [c.nameDe, c.name, c.nameEn, c.set, c.nummer, c.typ, c.seltenheit, c.variante, c.sprache].join(" ").toLowerCase().includes(q)) : list;
  const by = {
    neu: (a, b) => (b.c.erstellt || 0) - (a.c.erstellt || 0), wert: (a, b) => mid(b.c) - mid(a.c),
    zustand: (a, b) => b.c.zustand.note - a.c.zustand.note, name: (a, b) => (a.c.nameDe || "").localeCompare(b.c.nameDe || "", "de"),
  };
  shown.sort(by[sortBy]);
  waiting.sort((a, b) => (b.c.erstellt || 0) - (a.c.erstellt || 0));
  $("#grid").replaceChildren(...(q ? [] : waiting).map(({ id, c }) => pendingTile(id, c)), ...shown.map(({ id, c }) => {
    const g = gradeOf(c.zustand.note), img = h("img", { alt: "", loading: "lazy" });
    thumbFor(id).then((u) => { if (u) img.src = u; });
    return h("button", { class: "tile t" + tier(c), type: "button", onclick: () => openDetail(id) },
      h("span", { class: "in" }, img,
        h("b", { text: c.nameDe || "Unbekannte Karte" }),
        h("span", { class: "sub", text: [c.set, c.nummer].filter(Boolean).join(" · ") }),
        stars(c), h("span", { class: "val", text: valueText(c) }),
        h("span", { class: "pill " + g.cls, text: "Zustand " + c.zustand.note + "/10" })),
      c.neu ? h("span", { class: "count neu", text: "NEU!" }) : (c.anzahl || 1) > 1 && h("span", { class: "count", text: "×" + c.anzahl }));
  }));
  const nShown = shown.length + (q ? 0 : waiting.length);
  $("#empty").hidden = nShown > 0;
  $("#emptyH").textContent = all.length ? "Keine Karte passt zur Suche" : "Dein Album ist noch leer";
  $("#emptyP").hidden = all.length > 0;
  const wait = waiting.filter(({ c }) => c.status === "wartet");
  const lt = laptopText(wait.length, Math.max(0, ...wait.map(({ c }) => c.geaendert || c.erstellt || 0)));
  $("#laptopBox").hidden = !lt; $("#laptopText").textContent = lt;
  $("#setupBox").hidden = !authReady || !!auth.account;
}
$("#q").addEventListener("input", renderAlbum);
document.querySelectorAll("[data-sort]").forEach((b) => b.addEventListener("click", () => {
  sortBy = b.dataset.sort;
  document.querySelectorAll("[data-sort]").forEach((x) => x.classList.toggle("on", x === b));
  renderAlbum();
}));

/* ---------- Kartenblatt ---------- */
const cardDlg = $("#cardDlg"), cardSheet = $("#cardSheet");
const fillSheet = (...k) => cardSheet.replaceChildren(...k.flat().filter((x) => x != null && x !== false && x !== ""));
function meter(label, n) {
  const fill = h("i", {}); fill.style.width = n * 10 + "%";
  return h("div", { class: "meter" }, h("span", { text: label }), h("span", { class: "barm" }, fill), h("span", { text: String(n) }));
}
const fact = (k, v) => (v ? h("div", {}, h("dt", { text: k }), h("dd", { text: String(v) })) : null);
function sheetBody(c, img, reveal) {
  const g = gradeOf(c.zustand.note), v = cardValue(c);
  const search = "https://www.cardmarket.com/de/Pokemon/Products/Search?searchString=" + encodeURIComponent([c.nameEn || c.name, c.nummer.split("/")[0]].filter(Boolean).join(" "));
  const src = {
    eigen: "Das ist euer selbst eingetragener Preis.",
    markt: "Cardmarket-Preis" + (c.markt && c.markt.stand ? " vom " + c.markt.stand : "") + ", angepasst an den Zustand. Fast neu wäre die Karte " + (c.markt ? money(c.markt.von) + " – " + money(c.markt.bis) : "") + " wert.",
    schaetzung: "Schätzung von Claude (Sicherheit: " + c.wert.sicherheit + "), kein Marktpreis. Angepasst an den Zustand.",
  }[v.src];
  return [
    h("div", { class: "hero" },
      h("div", { class: "pic" + (reveal ? " reveal" : "") }, img),
      h("div", {},
        h("h2", { id: "dlgTitle", text: c.nameDe || "Unbekannte Karte" }),
        c.name && c.name !== c.nameDe && h("span", { class: "hint", text: "Auf der Karte steht: " + c.name }),
        stars(c), h("span", { class: "tier", text: TIERS[tier(c) - 1] }),
        c.erkennung !== "hoch" && h("span", { class: "pill warn", text: "Bitte prüfen, ob alles stimmt" }))),
    h("div", { class: "box" }, h("h3", { text: "So viel ist sie wert" }),
      h("div", { class: "bigv", text: valueText(c) }),
      h("p", { class: "hint", text: src }),
      v.src === "schaetzung" && c.wert.begruendung && h("p", { class: "hint", text: c.wert.begruendung }),
      h("a", { class: "btn ghostbtn small", href: (c.markt && c.markt.url) || search, target: "_blank", rel: "noopener", text: "Bei Cardmarket ansehen" })),
    h("div", { class: "box" }, h("h3", { text: "Zustand" }),
      h("div", { class: "row" }, h("span", { class: "bigv", text: c.zustand.note + "/10" }), h("span", { class: "pill " + g.cls, text: g.label })),
      meter("Zentrierung", c.zustand.zentrierung), meter("Ecken", c.zustand.ecken), meter("Kanten", c.zustand.kanten), meter("Oberfläche", c.zustand.oberflaeche),
      c.zustand.hinweis && h("p", { class: "hint", text: c.zustand.hinweis }),
      h("p", { class: "hint", text: (c.zustand.fotoOk ? "" : "Das Foto reicht für eine genaue Note nicht ganz. ") + "Die Note kommt aus dem Foto und ersetzt kein echtes Grading." })),
    h("dl", { class: "facts" }, fact("Set", c.set), fact("Nummer", c.nummer), fact("Jahr", c.jahr), fact("Sprache", c.sprache),
      fact("Seltenheit", c.seltenheit), fact("Variante", c.variante), fact("Typ", c.typ || c.kartenart), fact("KP", c.kp)),
    c.uebersetzung && h("div", { class: "box" }, h("h3", { text: "Das steht auf der Karte" }), h("p", { class: "trans", text: c.uebersetzung })),
  ];
}
const field = (id, label, value, attrs) => h("label", { for: id }, label, h("input", Object.assign({ class: "field", id, value: value == null ? "" : value }, attrs || {})));
const safeName = (s) => (s || "Karte").normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "Karte";

function dropCard(id, c) {
  const names = [c.dateiV, c.dateiH, c.dateiK].filter(Boolean);
  lsSet(LS.pending, lsGet(LS.pending, []).filter((p) => !names.includes(p.name) && p.key !== "m:" + id));
  lsSet(LS.pendDel, lsGet(LS.pendDel, []).concat(names, c.status === "wartet" ? ["eingang/" + id + ".json"] : []));
  ["v:", "h:", "t:", "m:", "k:"].forEach((k) => idb.del(k + id).catch(() => {}));
  delete cards[id]; deleted[id] = Date.now(); persist(true); cardDlg.close();
}
function deleteBtn(id, c) {
  // bewusst weit weg von „Schließen“ und mit zweitem Tipp zur Bestätigung
  const del = h("button", { class: "btn danger small", type: "button", text: "Karte löschen" });
  let armed = false, t = 0;
  del.addEventListener("click", () => {
    if (!armed) { armed = true; t = Date.now(); del.textContent = "Wirklich löschen? Noch einmal tippen"; return; }
    if (Date.now() - t < 800) return; // versehentlicher Doppeltipp
    dropCard(id, c);
  });
  return h("details", { class: "dangerzone" }, h("summary", { text: "Karte aus dem Album entfernen …" }), del);
}
async function sendJob(id, c) {
  // Auftrag für den Laptop: kommt in die Warteschlange NACH den Fotos, damit der Laptop nie ein halbes Paket sieht.
  const job = { id, dateiV: c.dateiV, dateiH: c.dateiH || "", erstellt: new Date(c.erstellt).toISOString(), versuch: c.versuch };
  await idb.set("m:" + id, new Blob([JSON.stringify(job)], { type: "application/json" }));
  const pend = lsGet(LS.pending, []).filter((p) => p.key !== "m:" + id);
  pend.push({ key: "m:" + id, name: "eingang/" + id + ".json", type: "application/json" });
  lsSet(LS.pending, pend);
}
function openPending(id) {
  const c = cards[id]; if (!c) return;
  const img = h("img", { alt: "Foto der Karte" });
  thumbFor(id).then((u) => { if (u) img.src = u; });
  const err = c.status === "fehler";
  const retry = err && h("button", { class: "btn big", type: "button", text: "Noch mal versuchen" });
  if (retry) retry.addEventListener("click", async () => {
    retry.disabled = true;
    const n = Object.assign({}, c, { status: "wartet", versuch: (c.versuch || 1) + 1, geaendert: Date.now() });
    delete n.fehler;
    try { await sendJob(id, n); cards[id] = n; persist(true); cardDlg.close(); }
    catch (e) { noteErr("Speichern", e); retry.disabled = false; }
  });
  fillSheet(
    h("div", { class: "hero" }, h("div", { class: "pic" }, img),
      h("div", {}, h("h2", { id: "dlgTitle", text: err ? "Das hat nicht geklappt" : "Deine Karte ist unterwegs!" }),
        h("p", { class: "hint", text: err ? c.fehler : laptopText(1, c.geaendert || c.erstellt || 0) }))),
    !err && h("p", { class: "hint", text: "Du musst nichts tun. Sobald der Laptop fertig ist, steht hier „NEU!“ und du kannst sie aufdecken." }),
    h("div", { class: "actions" }, retry, h("button", { class: "btn ghostbtn", type: "button", text: "Schließen", onclick: () => cardDlg.close() })),
    deleteBtn(id, c));
  cardDlg.showModal(); cardDlg.scrollTop = 0;
}
function openDetail(id) {
  if (!cards[id]) return;
  if (!isDone(cards[id])) { openPending(id); return; }
  const c = JSON.parse(JSON.stringify(cards[id]));
  const reveal = !!c.neu;
  if (reveal) { delete c.neu; const saved = JSON.parse(JSON.stringify(c)); saved.geaendert = Date.now(); cards[id] = saved; persist(true); }
  const img = h("img", { alt: "Foto der Karte" });
  thumbFor(id).then((u) => { if (u && !img.src) img.src = u; });
  fullPhoto(id, "v").then((b) => { if (b) img.src = URL.createObjectURL(b); });
  const out = h("output", { text: String(c.anzahl || 1) });
  const err = h("p", { class: "err", hidden: true, role: "alert" });
  const step = (d) => { c.anzahl = Math.max(1, Math.min(999, (c.anzahl || 1) + d)); out.textContent = String(c.anzahl); };
  // Zustand selbst einstellen: Die Note bestimmt den Wert stark mit. Claudes Note bleibt gemerkt.
  if (c.zustand.vonClaude == null) c.zustand.vonClaude = c.zustand.note;
  const zOut = h("output", {}), zInfo = h("p", { class: "hint" });
  const zShow = () => {
    const g = gradeOf(c.zustand.note);
    zOut.textContent = c.zustand.note + "/10";
    zInfo.textContent = g.label + " · Wert damit: " + valueText(c) + (c.zustand.note !== c.zustand.vonClaude ? " · Claude meinte " + c.zustand.vonClaude + "/10" : "");
  };
  const zStep = (d) => { c.zustand.note = Math.max(1, Math.min(10, c.zustand.note + d)); zShow(); };
  zShow();
  const commit = () => { c.geaendert = Date.now(); cards[id] = c; persist(true); };
  const save = () => {
    c.nameDe = str($("#eName").value) || c.nameDe; c.set = str($("#eSet").value); c.nummer = str($("#eNum").value, 30);
    const raw = $("#ePrice").value.trim().replace(",", ".");
    if (raw === "") delete c.eigenerPreis;
    else { const n = Number(raw); if (!Number.isFinite(n) || n < 0) { err.textContent = "Der Preis muss eine Zahl sein, zum Beispiel 4,50."; err.hidden = false; return; } c.eigenerPreis = n; }
    commit(); cardDlg.close();
  };
  const refresh = h("button", { class: "btn alt small", type: "button", text: "Preis neu nachschlagen" });
  refresh.addEventListener("click", async () => {
    refresh.disabled = true; refresh.textContent = "Suche …";
    const m = await lookupPrice(c);
    if (m) { c.markt = m; commit(); cardDlg.close(); openDetail(id); }
    else { refresh.textContent = "Kein Marktpreis gefunden"; }
  });
  fillSheet(...sheetBody(c, img, reveal),
    h("div", { class: "box" }, h("h3", { text: reveal ? "Stimmt alles? Du kannst es ändern." : "Meine Angaben" }),
      h("div", { class: "form" }, field("eName", "Name", c.nameDe), field("eSet", "Set", c.set), field("eNum", "Nummer", c.nummer)),
      h("div", { class: "stepper" }, h("span", { text: "Anzahl" }),
        h("button", { class: "btn ghostbtn small", type: "button", "aria-label": "Eine weniger", text: "−", onclick: () => step(-1) }), out,
        h("button", { class: "btn ghostbtn small", type: "button", "aria-label": "Eine mehr", text: "+", onclick: () => step(1) })),
      h("div", { class: "stepper" }, h("span", { text: "Zustand" }),
        h("button", { class: "btn ghostbtn small", type: "button", "aria-label": "Zustand schlechter", text: "−", onclick: () => zStep(-1) }), zOut,
        h("button", { class: "btn ghostbtn small", type: "button", "aria-label": "Zustand besser", text: "+", onclick: () => zStep(1) })),
      zInfo,
      field("ePrice", "Eigener Preis in Euro (leer = automatisch)", typeof c.eigenerPreis === "number" ? String(c.eigenerPreis).replace(".", ",") : "", { inputmode: "decimal", placeholder: "z. B. 4,50" }),
      refresh),
    err,
    h("div", { class: "actions" }, h("button", { class: "btn", type: "button", text: "Speichern", onclick: save }),
      h("button", { class: "btn ghostbtn", type: "button", text: "Schließen", onclick: () => cardDlg.close() })),
    deleteBtn(id, c));
  cardDlg.showModal(); cardDlg.scrollTop = 0;
  if (reveal && tier(c) >= 4) confetti();
}
cardDlg.addEventListener("click", (e) => { if (e.target === cardDlg) cardDlg.close(); });

/* ---------- Scannen ---------- */
const scanDlg = $("#scanDlg");
let shots = [];
function scanErr(t) { const e = $("#scanErr"); e.textContent = t || ""; e.hidden = !t; }
function renderShots() {
  $("#shots").replaceChildren(...shots.map((s, i) => h("div", { class: "shot" }, h("img", { src: s.url, alt: "" }), i === 0 ? "Vorderseite" : "Rückseite")));
  $("#pickFront").hidden = shots.length > 0; $("#pickNext").hidden = shots.length === 0;
  $("#backLabel").hidden = $("#backHint").hidden = shots.length > 1;
}
function setBusy(on) {
  $("#stepPick").hidden = on; $("#stepBusy").hidden = !on; $("#scanClose").hidden = on;
  if (on) $("#busyImg").src = shots[0].url;
}
function openScan() {
  shots = []; setBusy(false); renderShots();
  scanErr(auth.account ? "" : "Zuerst muss Mama oder Papa im Eltern-Bereich OneDrive verbinden. Du kannst trotzdem schon fotografieren.");
  scanDlg.showModal();
}
async function addShot(input, index) {
  const file = input.files && input.files[0]; input.value = "";
  if (!file) return;
  scanErr("");
  try { const blob = await resize(file, 1600, 0.88); shots[index] = { blob, url: URL.createObjectURL(blob) }; renderShots(); }
  catch (e) { scanErr("Dieses Foto konnte nicht geöffnet werden. Mach bitte ein neues."); }
}
$("#camFront").addEventListener("change", (e) => addShot(e.target, 0));
$("#fileFront").addEventListener("change", (e) => addShot(e.target, 0));
$("#camBack").addEventListener("change", (e) => addShot(e.target, 1));
$("#scanClose").addEventListener("click", () => scanDlg.close());
$("#goBtn").addEventListener("click", async () => {
  if (!shots.length) return;
  scanErr(""); setBusy(true);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const now = Date.now();
  const c = { status: "wartet", versuch: 1, anzahl: 1, erstellt: now, geaendert: now, dateiV: "fotos/" + id + "_vorne.jpg" };
  if (shots[1]) c.dateiH = "fotos/" + id + "_hinten.jpg";
  try {
    await idb.set("v:" + id, shots[0].blob);
    await idb.set("t:" + id, await resize(shots[0].blob, 320, 0.72));
    const pend = lsGet(LS.pending, []); pend.push({ key: "v:" + id, name: c.dateiV });
    if (shots[1]) { await idb.set("h:" + id, shots[1].blob); pend.push({ key: "h:" + id, name: c.dateiH }); }
    lsSet(LS.pending, pend);
    await sendJob(id, c);
    cards[id] = c; persist(true);
    await new Promise((r) => setTimeout(r, 1400)); // kurz die Scan-Animation zeigen
    scanDlg.close();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (e) {
    noteErr("Speichern", e); setBusy(false);
    scanErr("Speichern hat nicht geklappt. Vielleicht ist der Speicher des Geräts voll.");
  }
});

/* ---------- Eltern-Bereich ---------- */
const parentDlg = $("#parentDlg");
let gateAnswer = 0;
function renderParents() {
  $("#clientIn").value = auth.clientId();
  $("#redirectOut").textContent = REDIRECT;
  const on = !!auth.account;
  $("#odStatus").textContent = on ? "Verbunden als " + (auth.account.username || auth.account.name || "Microsoft-Konto") + "." : auth.pca ? "Noch nicht verbunden." : "Erst die Client-ID eintragen und speichern.";
  $("#odLogin").hidden = on || !auth.pca; $("#odSync").hidden = $("#odLogout").hidden = !on;
  $("#lastErr").textContent = lsGet(LS.err, "") ? "Letzte Fehlermeldung: " + lsGet(LS.err, "") : "";
  $("#csvLink").href = URL.createObjectURL(new Blob([csv()], { type: "text/csv" }));
  renderParentIdeas();
}
function openParents() {
  const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 4);
  gateAnswer = a * b; $("#gateQ").textContent = a + " × " + b + " = ?"; $("#gateIn").value = ""; $("#gateErr").hidden = true;
  $("#gate").hidden = false; $("#parentBody").hidden = true; parentDlg.showModal();
}
$("#gate").addEventListener("submit", (e) => {
  e.preventDefault();
  if (Number($("#gateIn").value) !== gateAnswer) { $("#gateErr").hidden = false; return; }
  $("#gate").hidden = true; $("#parentBody").hidden = false; renderParents();
});
$("#parSave").addEventListener("click", async () => {
  const id = $("#clientIn").value.trim(), changed = id !== auth.clientId();
  lsSet(LS.client, id);
  if (changed) { auth.pca = null; auth.account = null; await auth.init(); }
  renderParents(); renderAlbum();
  $("#parSave").textContent = "Gespeichert"; setTimeout(() => { $("#parSave").textContent = "Speichern"; }, 2000);
});
$("#odLogin").addEventListener("click", () => auth.login().catch((e) => { noteErr("Microsoft-Anmeldung", e); renderParents(); }));
$("#odLogout").addEventListener("click", () => auth.logout().catch(() => {}));
$("#odSync").addEventListener("click", async () => { await sync(); renderParents(); });
$("#parClose").addEventListener("click", () => parentDlg.close());
$("#navParents").addEventListener("click", openParents);
$("#setupBtn").addEventListener("click", openParents);
$("#syncChip").addEventListener("click", () => { if (auth.account && syncState !== "login") sync(); else openParents(); });
$("#navScan").addEventListener("click", openScan);
$("#navAlbum").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

/* ---------- Ideen-Helfer: nach unten wischen, Idee schreiben oder diktieren ----------
   Der Laptop beantwortet die Nachrichten mit Claude Code (ohne Werkzeuge). Ist die Idee fertig,
   holt das Kind Mama oder Papa; die Zusammenfassung steht im Eltern-Bereich. */
const ideaDlg = $("#ideaDlg");
let ideaId = "";
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function ideaList() { return Object.entries(ideen).sort((a, b) => (b[1].geaendert || 0) - (a[1].geaendert || 0)); }
function renderIdea() {
  if (!ideaDlg.open) return;
  const i = ideen[ideaId];
  const chips = ideaList().slice(0, 8).map(([id, x]) => h("button", { class: "chip" + (id === ideaId ? " on" : "") + (x.neu ? " neu" : ""), type: "button", text: (x.fertig ? "★ " : "") + (x.titel || "Idee"), onclick: () => { ideaId = id; renderIdea(); } }));
  $("#ideaChips").replaceChildren(h("button", { class: "chip alt", type: "button", text: "+ Neue Idee", onclick: () => { ideaId = ""; renderIdea(); $("#ideaText").focus(); } }), ...chips);
  const log = $("#ideaLog");
  const bubbles = [h("div", { class: "bubble helfer", text: "Hallo! Ich bin dein Ideen-Helfer. Hast du eine Idee, wie die App noch cooler wird? Schreib sie hier rein oder tipp auf das Mikrofon und sag sie mir." })];
  if (i) {
    for (const m of i.verlauf) bubbles.push(h("div", { class: "bubble " + (m.von === "kind" ? "kind" : "helfer"), text: m.text }));
    if (i.status === "wartet") bubbles.push(h("div", { class: "bubble helfer denkt", text: auth.account ? "Ich denke nach … (das dauert eine kleine Weile)" : "Erst muss Mama oder Papa OneDrive verbinden." }));
    if (i.status === "fehler") bubbles.push(h("div", { class: "bubble helfer fehler", text: i.fehler }));
    if (i.fertig && i.status !== "wartet") bubbles.push(h("div", { class: "bubble papa", text: "Super Plan! Hol jetzt Mama oder Papa – dann baut ihr deine Idee zusammen. 🛠️" }));
    if (i.neu) { i.neu = false; lsSet(LS.ideen, ideen); }
  }
  log.replaceChildren(...bubbles);
  log.scrollTop = log.scrollHeight;
  $("#ideaSend").disabled = !!(i && i.status === "wartet");
}
function openIdea() {
  if (!ideaDlg.open) ideaDlg.showModal();
  const last = ideaList()[0];
  ideaId = last && !last[1].fertig ? last[0] : "";
  renderIdea();
}
async function sendIdea() {
  const t = str($("#ideaText").value, 1000);
  if (!t) { $("#ideaText").focus(); return; }
  stopMic();
  const id = ideaId || "i" + newId();
  const old = ideen[id] || { id, titel: "", verlauf: [], erstellt: Date.now(), versuch: 0 };
  if (old.status === "wartet") return;
  const n = Object.assign({}, old, { status: "wartet", versuch: (old.versuch || 0) + 1, geaendert: Date.now(), verlauf: old.verlauf.concat([{ von: "kind", text: t, zeit: Date.now() }]) });
  delete n.fehler;
  const job = { typ: "idee", id, versuch: n.versuch, verlauf: n.verlauf.slice(-20).map((m) => ({ von: m.von, text: m.text })) };
  try {
    await idb.set("m:" + id, new Blob([JSON.stringify(job)], { type: "application/json" }));
    const pend = lsGet(LS.pending, []).filter((p) => p.key !== "m:" + id);
    pend.push({ key: "m:" + id, name: "eingang/" + id + ".json", type: "application/json" });
    lsSet(LS.pending, pend);
    ideen[id] = n; ideaId = id; $("#ideaText").value = ""; persist(true); renderIdea();
  } catch (e) { noteErr("Idee", e); }
}
// Diktieren: Auf iPhone und iPad ist die Spracherkennung im Browser unzuverlässig (bricht unter iOS 15 oft stumm ab,
// besonders als App vom Home-Bildschirm). Dort nutzen wir das Mikrofon der Handy-Tastatur, sonst die Spracherkennung.
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const SR = IOS ? null : (window.SpeechRecognition || window.webkitSpeechRecognition);
let rec = null;
function stopMic() { if (rec) { try { rec.stop(); } catch (e) {} } }
function tastaturTipp(extra) {
  const ta = $("#ideaText"); ta.focus();
  $("#ideaHint").textContent = (extra ? extra + " " : "") + "Tipp auf der Tastatur neben der Leertaste auf das Mikrofon 🎤 und sprich. Kein Mikrofon da? Frag Mama oder Papa.";
  $("#ideaHint").hidden = false;
}
$("#ideaMic").addEventListener("click", () => {
  const ta = $("#ideaText"), mic = $("#ideaMic");
  if (rec) { stopMic(); return; }
  if (!SR) { tastaturTipp(); return; }
  const start = ta.value ? ta.value.trim() + " " : "";
  let gehoert = false, fehler = "";
  rec = new SR(); rec.lang = "de-DE"; rec.interimResults = true; rec.continuous = false;
  rec.onresult = (e) => { let s = ""; for (const r of e.results) s += r[0].transcript; if (s) gehoert = true; ta.value = start + s; };
  rec.onerror = (e) => { fehler = e.error || "x"; };
  rec.onend = () => {
    rec = null; mic.classList.remove("hoert"); mic.setAttribute("aria-label", "Idee diktieren");
    if (!gehoert && fehler !== "aborted") tastaturTipp(fehler === "no-speech" ? "Ich habe nichts gehört." : "Das Zuhören hat nicht geklappt.");
  };
  mic.classList.add("hoert"); mic.setAttribute("aria-label", "Zuhören beenden"); $("#ideaHint").hidden = true;
  try { rec.start(); } catch (e) { rec = null; mic.classList.remove("hoert"); tastaturTipp(); }
});
$("#ideaSend").addEventListener("click", sendIdea);
$("#ideaClose").addEventListener("click", () => { stopMic(); ideaDlg.close(); });
ideaDlg.addEventListener("close", stopMic);
$("#ideaBtn").addEventListener("click", openIdea);
// Wie bei Verträge: oben auf der Startseite nach unten wischen öffnet den Ideen-Helfer
(() => {
  let y0 = null;
  document.addEventListener("touchstart", (e) => { y0 = (window.scrollY <= 0 && !document.querySelector("dialog[open]")) ? e.touches[0].clientY : null; }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0;
    $("#pullHint").style.transform = "translateY(" + Math.min(70, Math.max(0, dy / 2)) + "px)";
    $("#pullHint").classList.toggle("bereit", dy > 110);
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0; y0 = null;
    $("#pullHint").style.transform = ""; $("#pullHint").classList.remove("bereit");
    if (dy > 110) openIdea();
  }, { passive: true });
})();
function renderParentIdeas() {
  const list = ideaList();
  $("#parIdeas").replaceChildren(...(list.length ? list.map(([, x]) => h("div", { class: "idea" },
    h("b", { text: (x.fertig ? "★ " : "") + (x.titel || "Idee ohne Namen") }),
    h("p", { class: "hint", text: x.zusammenfassung || (x.verlauf.find((m) => m.von === "kind") || {}).text || "" }),
    h("small", { class: "hint", text: new Date(x.geaendert || 0).toLocaleDateString("de-DE") + " · " + x.verlauf.length + " Nachrichten" + (x.fertig ? " · bereit zum Bauen" : "") }))) : [h("p", { class: "hint", text: "Noch keine Ideen." })]));
}

/* ---------- Deko: schwebende Karten und Konfetti ---------- */
const SYMBOLS = [
  "M13 2 4 14h6l-1 8 9-12h-6z", "M12 2l3 7 7 .6-5.4 4.6 1.8 7.3L12 17.5 5.6 21.5l1.8-7.3L2 9.6 9 9z",
  "M12 2c4 5 7 8.5 7 12a7 7 0 0 1-14 0c0-3.5 3-7 7-12z", "M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 0-4 1-7 2-10z",
  "M4 20C4 9 10 4 20 4c0 10-5 16-16 16z", "M16 3a9 9 0 1 0 5 13A8 8 0 0 1 16 3z",
];
function buildSky() {
  const spots = [[4, 6], [70, 3], [38, 22], [82, 34], [8, 44], [55, 52], [24, 70], [76, 72], [44, 88], [2, 86]];
  const hues = [48, 190, 330, 130, 270, 20, 210, 300, 160, 55];
  $("#sky").replaceChildren(...spots.map(([x, y], i) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", SYMBOLS[i % SYMBOLS.length]); svg.append(path);
    const el = h("div", { class: "fc" }, h("div", { class: "in" }, h("div", { class: "bar" }), h("div", { class: "art" }, svg), h("div", { class: "bar s" })));
    el.style.cssText = `--x:${x}%;--y:${y}%;--h:${hues[i]};--rot:${(i % 2 ? 1 : -1) * (6 + (i * 5) % 14)}deg;--s:${0.75 + (i % 4) * 0.14};--d:${5 + (i % 5)}s;--delay:${-i * 0.7}s`;
    return el;
  }));
}
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = $("#confetti"), ctx = cv.getContext("2d");
  cv.width = innerWidth; cv.height = innerHeight;
  const colors = ["#ffd23f", "#3ee6ff", "#ff5fa2", "#5fe39a", "#ffffff"];
  const parts = Array.from({ length: 90 }, (_, i) => ({ x: innerWidth / 2, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 3, r: 4 + Math.random() * 5, c: colors[i % colors.length], a: Math.random() * 6 }));
  let frame = 0;
  (function tick() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of parts) { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.a += 0.2; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); }
    if (++frame < 130) requestAnimationFrame(tick); else ctx.clearRect(0, 0, cv.width, cv.height);
  })();
}

/* ---------- Start ---------- */
buildSky();
renderAlbum();
auth.init().then(() => { authReady = true; renderAlbum(); setSync(auth.account ? "busy" : "lokal"); if (auth.account) sync(); });
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
