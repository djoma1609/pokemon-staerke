"use strict";
/* Die Stärke der Pokémon – eigenständige Web-App.
   Daten liegen zuerst auf dem Gerät (localStorage + IndexedDB) und werden mit dem OneDrive-App-Ordner abgeglichen. */

const CFG = Object.assign({ msClientId: "", msTenant: "consumers", model: "claude-opus-5-5" }, window.APP_CONFIG || {});
const LS = { cards: "sdp.cards", deleted: "sdp.deleted", dirty: "sdp.dirty", pending: "sdp.pending", pendDel: "sdp.pendDel", key: "sdp.apiKey", client: "sdp.msClientId", err: "sdp.lastErr" };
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
function persist(dirty) {
  lsSet(LS.cards, cards); lsSet(LS.deleted, deleted);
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

/* ---------- Claude ---------- */
const LEVEL = ["niedrig", "mittel", "hoch"];
const S = { type: "string" }, I = { type: "integer" }, N = { type: "number" }, B = { type: "boolean" };
const obj = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const SCHEMA = obj({
  ist_karte: B, name: S, name_de: S, name_en: S, sprache: S, set: S, set_en: S, nummer: S, jahr: I,
  seltenheit: S, variante: S, kartenart: S, typ: S, kp: I, uebersetzung: S,
  zustand: obj({ note: I, zentrierung: I, ecken: I, kanten: I, oberflaeche: I, hinweis: S, foto_ok: B }),
  wert: obj({ von: N, bis: N, sicherheit: { type: "string", enum: LEVEL }, begruendung: S }),
  erkennung_sicherheit: { type: "string", enum: LEVEL },
});
const PROMPT = `Du bist Experte für Pokémon-Sammelkarten (alle Sprachen). Bild 1 zeigt die Vorderseite einer Karte, Bild 2 (falls vorhanden) die Rückseite.
Aufgaben:
1. Erkenne die Karte genau. name = Name wie aufgedruckt, name_de = deutscher Kartenname, name_en = englischer Kartenname. set = Set wie es zur Kartensprache gehört, set_en = englischer Name des Sets. nummer = Kartennummer wie aufgedruckt (z. B. 045/198). seltenheit und variante (Normal, Holo, Reverse Holo, Full Art usw.) auf Deutsch. sprache = Sprache der Karte auf Deutsch. Unbekanntes: leerer Text oder 0.
2. uebersetzung: Übersetze Fähigkeiten, Attacken und Kartentext knapp ins Deutsche, eine Zeile pro Attacke. Ist die Karte schon deutsch, fasse den Text kurz zusammen.
3. zustand: Bewerte streng und ehrlich nur, was sichtbar ist: zentrierung, ecken, kanten, oberflaeche jeweils 1 (sehr schlecht) bis 10 (perfekt), dazu die Gesamtnote note von 1 bis 10. Ohne Rückseitenfoto und bei unscharfen oder spiegelnden Fotos sei vorsichtig und setze foto_ok auf false.
4. wert: Üblicher Marktpreis in Euro für ein ungegradetes Exemplar in Near Mint (europäischer Markt, Cardmarket-Niveau) als Spanne von/bis. Wenn du Karte oder Preis nicht sicher kennst, wähle eine breite Spanne und sicherheit "niedrig". Erfinde keine Genauigkeit.
Schreibe zustand.hinweis und wert.begruendung in ein bis zwei kurzen deutschen Sätzen, die ein neunjähriges Kind versteht.
Ist auf dem Bild keine Pokémon-Karte, setze ist_karte auf false und fülle den Rest mit leeren Werten.
Antworte nur mit einem JSON-Objekt mit genau diesen Feldern: ist_karte, name, name_de, name_en, sprache, set, set_en, nummer, jahr, seltenheit, variante, kartenart, typ, kp, uebersetzung, zustand{note, zentrierung, ecken, kanten, oberflaeche, hinweis, foto_ok}, wert{von, bis, sicherheit, begruendung}, erkennung_sicherheit (niedrig, mittel oder hoch).`;

const toB64 = (blob) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(String(fr.result).split(",")[1]); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob);
});
function parseJson(text) {
  try { return JSON.parse(text); } catch (e) {}
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b <= a) throw { code: "badjson" };
  try { return JSON.parse(text.slice(a, b + 1)); } catch (e) { throw { code: "badjson" }; }
}
async function analyze(blobs, signal) {
  const key = lsGet(LS.key, "");
  if (!key) throw { code: "nokey" };
  const { Anthropic } = AnthropicSDK;
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 });
  const content = [];
  for (const b of blobs) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: await toB64(b) } });
  content.push({ type: "text", text: PROMPT + (blobs.length > 1 ? "" : "\nEs gibt nur ein Foto der Vorderseite.") });
  const base = { model: CFG.model, max_tokens: 16000, messages: [{ role: "user", content }] };
  let msg;
  try {
    // Strukturierte Ausgabe plus serverseitiger Ersatz, falls das Modell eine Anfrage ablehnt.
    msg = await client.beta.messages.create({
      ...base,
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    }, { signal });
  } catch (e) {
    if (!(e instanceof Anthropic.BadRequestError)) throw e;
    noteErr("Claude (erster Versuch)", e);
    msg = await client.messages.create(base, { signal });
  }
  if (msg.stop_reason === "refusal") throw { code: "refusal" };
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return parseJson(text);
}
function claudeErrText(e) {
  const A = AnthropicSDK.Anthropic;
  if (e && e.code === "nokey") return "Der Claude-Schlüssel fehlt noch. Bitte hol Mama oder Papa für den Eltern-Bereich.";
  if (e && e.code === "refusal") return "Dieses Foto konnte nicht bewertet werden. Versuch es mit einem anderen Foto.";
  if (e && e.code === "badjson") return "Die Antwort war unvollständig. Tippe noch einmal auf Bewerten.";
  if (e instanceof A.AuthenticationError || e instanceof A.PermissionDeniedError) return "Der Claude-Schlüssel stimmt nicht. Bitte im Eltern-Bereich prüfen.";
  if (e instanceof A.RateLimitError) return "Gerade sind es zu viele Anfragen. Warte kurz und versuch es noch einmal.";
  if (e instanceof A.BadRequestError) return "Claude hat die Anfrage abgelehnt. Die Eltern finden den Grund im Eltern-Bereich.";
  if (e instanceof A.APIConnectionError) return "Keine Verbindung zum Internet. Prüfe das WLAN und versuch es noch einmal.";
  return "Das hat gerade nicht geklappt. Versuch es gleich noch einmal.";
}
const str = (v, max = 120) => (v == null ? "" : String(v).trim().slice(0, max));
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const lvl = (v) => (LEVEL.includes(v) ? v : "niedrig");
function normalize(r) {
  const z = r.zustand || {}, w = r.wert || {};
  let von = num(w.von, 0, 1e6, 0), bis = num(w.bis, 0, 1e6, von);
  if (bis < von) [von, bis] = [bis, von];
  const g = (k) => Math.round(num(z[k], 1, 10, 5));
  return {
    name: str(r.name), nameDe: str(r.name_de) || str(r.name), nameEn: str(r.name_en) || str(r.name),
    sprache: str(r.sprache, 40), set: str(r.set), setEn: str(r.set_en) || str(r.set), nummer: str(r.nummer, 30),
    jahr: num(r.jahr, 0, 2100, 0) >= 1996 ? Math.round(Number(r.jahr)) : 0,
    seltenheit: str(r.seltenheit, 60), variante: str(r.variante, 60), kartenart: str(r.kartenart, 40), typ: str(r.typ, 40),
    kp: Math.round(num(r.kp, 0, 999, 0)), uebersetzung: str(r.uebersetzung, 1500),
    zustand: { note: g("note"), zentrierung: g("zentrierung"), ecken: g("ecken"), kanten: g("kanten"), oberflaeche: g("oberflaeche"), hinweis: str(z.hinweis, 400), fotoOk: z.foto_ok !== false },
    wert: { von, bis, sicherheit: lvl(w.sicherheit), begruendung: str(w.begruendung, 400) },
    erkennung: lvl(r.erkennung_sicherheit),
  };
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
  const c = cards[id], name = c && (side === "v" ? c.dateiV : c.dateiH);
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
    if (!c || !c.zustand || !c.wert) continue;
    const mine = cards[id];
    if (!mine || (c.geaendert || 0) > (mine.geaendert || 0)) cards[id] = c;
  }
  for (const id of Object.keys(cards)) if (deleted[id] >= (cards[id].geaendert || 0)) delete cards[id];
}
function csv() {
  const esc = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const rows = [["Name", "Originalname", "Set", "Nummer", "Sprache", "Seltenheit", "Variante", "Zustand", "Wert von (EUR)", "Wert bis (EUR)", "Preisquelle", "Anzahl", "Foto"]];
  for (const c of Object.values(cards)) {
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
      if (b) await driveUpload(p.name, b, "image/jpeg");
      pend = pend.filter((x) => x.key !== p.key); lsSet(LS.pending, pend);
      idb.del(p.key).catch(() => {});
    }
    let dels = lsGet(LS.pendDel, []);
    for (const name of dels.slice()) { await driveDelete(name); dels = dels.filter((x) => x !== name); lsSet(LS.pendDel, dels); }
    const text = JSON.stringify({ version: 1, cards, deleted });
    if (text !== remoteText) {
      await driveUpload("sammlung.json", text, "application/json");
      await driveUpload("sammlung.csv", csv(), "text/csv");
    }
    lsSet(LS.dirty, false); persist(false); setSync("ok");
  } catch (e) {
    noteErr("OneDrive", e); setSync(auth.needLogin ? "login" : "fehler");
  } finally { syncing = false; }
}
window.addEventListener("online", scheduleSync);
document.addEventListener("visibilitychange", () => { if (!document.hidden && auth.account) scheduleSync(); });

/* ---------- Album ---------- */
let sortBy = "neu";
function renderAlbum() {
  const list = Object.entries(cards).map(([id, c]) => ({ id, c }));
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
  $("#grid").replaceChildren(...shown.map(({ id, c }) => {
    const g = gradeOf(c.zustand.note), img = h("img", { alt: "", loading: "lazy" });
    thumbFor(id).then((u) => { if (u) img.src = u; });
    return h("button", { class: "tile t" + tier(c), type: "button", onclick: () => openDetail(id) },
      h("span", { class: "in" }, img,
        h("b", { text: c.nameDe || "Unbekannte Karte" }),
        h("span", { class: "sub", text: [c.set, c.nummer].filter(Boolean).join(" · ") }),
        stars(c), h("span", { class: "val", text: valueText(c) }),
        h("span", { class: "pill " + g.cls, text: "Zustand " + c.zustand.note + "/10" })),
      (c.anzahl || 1) > 1 && h("span", { class: "count", text: "×" + c.anzahl }));
  }));
  $("#empty").hidden = shown.length > 0;
  $("#emptyH").textContent = list.length ? "Keine Karte passt zur Suche" : "Dein Album ist noch leer";
  $("#emptyP").hidden = list.length > 0;
  $("#setupBox").hidden = !!lsGet(LS.key, "");
}
$("#q").addEventListener("input", renderAlbum);
document.querySelectorAll("[data-sort]").forEach((b) => b.addEventListener("click", () => {
  sortBy = b.dataset.sort;
  document.querySelectorAll("[data-sort]").forEach((x) => x.classList.toggle("on", x === b));
  renderAlbum();
}));

/* ---------- Kartenblatt ---------- */
const cardDlg = $("#cardDlg"), cardSheet = $("#cardSheet");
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

function openResult(c, shots) {
  const err = h("p", { class: "err", hidden: true, role: "alert" });
  const save = h("button", { class: "btn big", type: "button", text: "Ab ins Album!" });
  save.addEventListener("click", async () => {
    save.disabled = true;
    c.nameDe = str($("#eName").value) || c.nameDe; c.set = str($("#eSet").value); c.nummer = str($("#eNum").value, 30);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const stem = "fotos/" + safeName(c.nameDe) + "_" + safeName(c.nummer.replace("/", "-")) + "_" + id;
    c.anzahl = 1; c.erstellt = c.geaendert = Date.now(); c.dateiV = stem + "_vorne.jpg";
    if (shots[1]) c.dateiH = stem + "_hinten.jpg";
    try {
      await idb.set("v:" + id, shots[0].blob);
      await idb.set("t:" + id, await resize(shots[0].blob, 320, 0.72));
      const pend = lsGet(LS.pending, []); pend.push({ key: "v:" + id, name: c.dateiV });
      if (shots[1]) { await idb.set("h:" + id, shots[1].blob); pend.push({ key: "h:" + id, name: c.dateiH }); }
      lsSet(LS.pending, pend);
      cards[id] = c; persist(true);
      cardDlg.close();
    } catch (e) {
      noteErr("Speichern", e); err.textContent = "Speichern hat nicht geklappt. Vielleicht ist der Speicher des Geräts voll."; err.hidden = false; save.disabled = false;
    }
  });
  cardSheet.replaceChildren(...sheetBody(c, h("img", { src: shots[0].url, alt: "Foto der Karte" }), true),
    h("div", { class: "box" }, h("h3", { text: "Stimmt alles? Du kannst es ändern." }),
      h("div", { class: "form" }, field("eName", "Name", c.nameDe), field("eSet", "Set", c.set), field("eNum", "Nummer", c.nummer))),
    err,
    h("div", { class: "actions" }, save, h("button", { class: "btn ghostbtn", type: "button", text: "Nicht speichern", onclick: () => cardDlg.close() })));
  cardDlg.showModal(); cardDlg.scrollTop = 0;
  if (tier(c) >= 4) confetti();
}
function openDetail(id) {
  if (!cards[id]) return;
  const c = JSON.parse(JSON.stringify(cards[id]));
  const img = h("img", { alt: "Foto der Karte" });
  thumbFor(id).then((u) => { if (u && !img.src) img.src = u; });
  fullPhoto(id, "v").then((b) => { if (b) img.src = URL.createObjectURL(b); });
  const out = h("output", { text: String(c.anzahl || 1) });
  const err = h("p", { class: "err", hidden: true, role: "alert" });
  const step = (d) => { c.anzahl = Math.max(1, Math.min(999, (c.anzahl || 1) + d)); out.textContent = String(c.anzahl); };
  const commit = () => { c.geaendert = Date.now(); cards[id] = c; persist(true); };
  const save = () => {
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
  const del = h("button", { class: "btn danger", type: "button", text: "Karte löschen" });
  let armed = false;
  del.addEventListener("click", () => {
    if (!armed) { armed = true; del.textContent = "Wirklich löschen?"; return; }
    const names = [c.dateiV, c.dateiH].filter(Boolean);
    lsSet(LS.pending, lsGet(LS.pending, []).filter((p) => !names.includes(p.name)));
    lsSet(LS.pendDel, lsGet(LS.pendDel, []).concat(names));
    ["v:", "h:", "t:"].forEach((k) => idb.del(k + id).catch(() => {}));
    delete cards[id]; deleted[id] = Date.now(); persist(true); cardDlg.close();
  });
  cardSheet.replaceChildren(...sheetBody(c, img, false),
    h("div", { class: "box" }, h("h3", { text: "Meine Angaben" }),
      h("div", { class: "stepper" }, h("span", { text: "Anzahl" }),
        h("button", { class: "btn ghostbtn small", type: "button", "aria-label": "Eine weniger", text: "−", onclick: () => step(-1) }), out,
        h("button", { class: "btn ghostbtn small", type: "button", "aria-label": "Eine mehr", text: "+", onclick: () => step(1) })),
      field("ePrice", "Eigener Preis in Euro (leer = automatisch)", typeof c.eigenerPreis === "number" ? String(c.eigenerPreis).replace(".", ",") : "", { inputmode: "decimal", placeholder: "z. B. 4,50" }),
      refresh),
    err,
    h("div", { class: "actions" }, h("button", { class: "btn", type: "button", text: "Speichern", onclick: save }),
      h("button", { class: "btn ghostbtn", type: "button", text: "Schließen", onclick: () => cardDlg.close() })),
    del);
  cardDlg.showModal(); cardDlg.scrollTop = 0;
}
cardDlg.addEventListener("click", (e) => { if (e.target === cardDlg) cardDlg.close(); });

/* ---------- Scannen ---------- */
const scanDlg = $("#scanDlg");
let shots = [], ctl = null, busyTimer = null;
const BUSY = ["Ich schaue mir die Karte an …", "Ich lese den Namen …", "Ich prüfe Ecken und Kanten …", "Ich übersetze den Text …", "Ich suche den Preis …", "Gleich fertig …"];
function scanErr(t) { const e = $("#scanErr"); e.textContent = t || ""; e.hidden = !t; }
function renderShots() {
  $("#shots").replaceChildren(...shots.map((s, i) => h("div", { class: "shot" }, h("img", { src: s.url, alt: "" }), i === 0 ? "Vorderseite" : "Rückseite")));
  $("#pickFront").hidden = shots.length > 0; $("#pickNext").hidden = shots.length === 0;
  $("#backLabel").hidden = $("#backHint").hidden = shots.length > 1;
}
function setBusy(on) {
  $("#stepPick").hidden = on; $("#stepBusy").hidden = !on; $("#scanClose").hidden = on;
  clearInterval(busyTimer);
  if (on) { let i = 0; $("#busyText").textContent = BUSY[0]; $("#busyImg").src = shots[0].url; busyTimer = setInterval(() => { i = Math.min(i + 1, BUSY.length - 1); $("#busyText").textContent = BUSY[i]; }, 5000); }
}
function openScan() { shots = []; scanErr(""); setBusy(false); renderShots(); scanDlg.showModal(); }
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
$("#stopBtn").addEventListener("click", () => ctl && ctl.abort());
$("#goBtn").addEventListener("click", async () => {
  if (!shots.length) return;
  scanErr(""); setBusy(true); ctl = new AbortController();
  try {
    const raw = await analyze(shots.map((s) => s.blob), ctl.signal);
    if (!raw || raw.ist_karte === false) { scanErr("Ich habe keine Pokémon-Karte erkannt. Versuch es mit einem neuen Foto."); shots = []; renderShots(); return; }
    const c = normalize(raw);
    const m = await lookupPrice(c);
    if (m) c.markt = m;
    const done = shots.slice();
    scanDlg.close(); openResult(c, done);
  } catch (e) {
    if (!(e instanceof AnthropicSDK.Anthropic.APIUserAbortError)) { noteErr("Claude", e); scanErr(claudeErrText(e)); }
  } finally { setBusy(false); }
});

/* ---------- Eltern-Bereich ---------- */
const parentDlg = $("#parentDlg");
let gateAnswer = 0;
function renderParents() {
  $("#keyIn").value = lsGet(LS.key, ""); $("#clientIn").value = auth.clientId();
  $("#redirectOut").textContent = REDIRECT;
  const on = !!auth.account;
  $("#odStatus").textContent = on ? "Verbunden als " + (auth.account.username || auth.account.name || "Microsoft-Konto") + "." : auth.pca ? "Noch nicht verbunden." : "Erst die Client-ID eintragen und speichern.";
  $("#odLogin").hidden = on || !auth.pca; $("#odSync").hidden = $("#odLogout").hidden = !on;
  $("#lastErr").textContent = lsGet(LS.err, "") ? "Letzte Fehlermeldung: " + lsGet(LS.err, "") : "";
  $("#csvLink").href = URL.createObjectURL(new Blob([csv()], { type: "text/csv" }));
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
  lsSet(LS.key, $("#keyIn").value.trim());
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
auth.init().then(() => { setSync(auth.account ? "busy" : "lokal"); if (auth.account) sync(); });
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
