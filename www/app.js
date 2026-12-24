'use strict';
/* NEVS DIGITAL ACADEMY v1.0.15 — lekòl anliy (Capacitor Android + web).
   Enskripsyon/koneksyon ak kòd email, kou videyo/dokiman, peman NatCash
   ak prèv foto, devwa, egzamen final, sètifika, panèl admin. UI an kreyòl. */
const APP_VERSION = '1.0.15';
const DEFAULT_SERVER_URL = 'https://nevs-academy-server.onrender.com';
const LS = { token: 'nevsacademy_token', user: 'nevsacademy_user', server: 'nevsacademy_server', pending: 'nevsacademy_pending_auth', tokenBackup: 'nevsacademy_token_backup', userBackup: 'nevsacademy_user_backup', sessionSavedAt: 'nevsacademy_session_saved_at', sessionRefreshAt: 'nevsacademy_session_refresh_at' };

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let token = localStorage.getItem(LS.token) || localStorage.getItem(LS.tokenBackup) || '';
if (token && !localStorage.getItem(LS.token)) { try { localStorage.setItem(LS.token, token); } catch (e) {} }
if (!localStorage.getItem(LS.user) && localStorage.getItem(LS.userBackup)) { try { localStorage.setItem(LS.user, localStorage.getItem(LS.userBackup)); } catch (e) {} }
let me = null;            // {user, isAdmin}
let courses = [];
let currentCourse = null; // detay kou ki louvri a
let currentPage = 'home';
let pageHistory = [];
let authMode = 'register'; // 'register' | 'login'
let pendingAuth = null;    // {mode, nom, prenom, phone, email} — rete sove si moun nan kite app la
try { pendingAuth = JSON.parse(localStorage.getItem(LS.pending) || 'null'); } catch (e) { pendingAuth = null; }

const serverUrl = () => (localStorage.getItem(LS.server) || DEFAULT_SERVER_URL).replace(/\/+$/, '');
const canonPhone = (raw) => { let d = String(raw || '').replace(/\D/g, ''); if (d.startsWith('011')) d = d.slice(3); if (d.startsWith('00')) d = d.slice(2); while (d.startsWith('509509') && d.length > 11) d = d.slice(3); if (d.length === 8) d = '509' + d; return d ? '+' + d : ''; };
/* [admin-identity-start] */
const OWNER_ADMIN_PHONE = '+50933257736';
const OWNER_ADMIN_EMAIL = 'noelerick7@gmail.com';
const canonEmail = (raw) => String(raw || '').trim().toLowerCase();
function normalizeSessionUser(user) {
  const u = { ...(user || {}) };
  if (u.phone) u.phone = canonPhone(u.phone) || u.phone;
  if (u.email) u.email = canonEmail(u.email);
  // 33257736 / +50933257736 and the owner email are ALWAYS admin, even if an
  // older cached/server session says role:'student'.
  if (canonPhone(u.phone) === OWNER_ADMIN_PHONE || canonEmail(u.email) === OWNER_ADMIN_EMAIL ||
      u.isAdmin || u.role === 'admin') {
    u.isAdmin = true; u.role = 'admin';
  } else if (u.role) { u.isAdmin = false; }
  return u;
}
const isAdmin = () => !!(me && normalizeSessionUser(me.user).isAdmin);
// 33257736 (admin) always lands directly on Admin; students land on Akèy.
function landingPageForUser(user) { return normalizeSessionUser(user || {}).isAdmin ? 'admin' : 'home'; }
/* [admin-identity-end] */
/* 1.0.13: Admin tab is ALWAYS visible in the bottom nav (screenshot fix:
   logged-in owner saw only Akèy/Kou mwen/Profil-Paramèt and a blank profile).
   Tapping it verifies /me + /me/activate-admin; server decides admin access. */
function ensureAdminNav() {
  let nav = $('#nav-admin');
  if (!nav) {
    const bar = $('#bottom-nav');
    if (!bar || !document.createElement) return null;
    nav = document.createElement('button');
    nav.type = 'button'; nav.id = 'nav-admin'; nav.dataset.nav = 'admin';
    nav.innerHTML = '<span class="nav-ico">👑</span>Admin';
    const profile = $('#bottom-nav [data-nav="profile"]');
    if (profile && bar.insertBefore) bar.insertBefore(nav, profile);
    else if (bar.appendChild) bar.appendChild(nav);
  }
  nav.classList.remove('hidden');
  nav.removeAttribute && nav.removeAttribute('hidden');
  if (nav.style) nav.style.display = '';
  nav.disabled = false;
  return nav;
}
/* 1.0.14: OTA app.js may run on an old native index.html. Repair a missing
   Admin page/nav instead of letting showPage() throw or silently bounce
   home. The Admin page opens immediately; server verification happens after
   it is visible, with a loading/error status and retry button on the page. */
let adminPageEl = null, adminStatusEl = null, adminRetryEl = null;
function ensureAdminPage() {
  let page = $('#page-admin') || adminPageEl;
  if (!page) {
    if (!document.createElement) return null;
    page = document.createElement('main');
    page.id = 'page-admin'; page.className = 'page hidden';
    page.innerHTML = '<h2>👑 Panèl Admin</h2>' +
      '<div id="admin-tab-courses"><div id="admin-courses" class="course-list"></div></div>' +
      '<div id="admin-tab-payments" class="hidden"><div id="admin-payments"></div></div>' +
      '<div id="admin-manage" class="hidden"></div>';
    const host = $('#screen-app') || document.body;
    const nav = $('#bottom-nav');
    if (host && nav && nav.parentNode === host && host.insertBefore) host.insertBefore(page, nav);
    else if (host && host.appendChild) host.appendChild(page);
  }
  adminPageEl = page;
  return page;
}
function ensureAdminStatus() {
  const page = ensureAdminPage();
  if (!page) return null;
  let status = $('#admin-open-status') || adminStatusEl;
  if (!status && document.createElement) {
    status = document.createElement('div');
    status.id = 'admin-open-status';
    status.className = 'card admin-open-status hidden';
    status.setAttribute && status.setAttribute('role', 'status');
    if (page.insertBefore && page.firstChild) page.insertBefore(status, page.firstChild.nextSibling || null);
    else if (page.appendChild) page.appendChild(status);
  }
  adminStatusEl = status;
  let retry = $('#admin-open-retry') || adminRetryEl;
  if (!retry && document.createElement) {
    retry = document.createElement('button');
    retry.type = 'button'; retry.id = 'admin-open-retry';
    retry.className = 'btn primary admin-open-retry hidden';
    retry.textContent = '🔄 Reeseye Admin nan';
    if (page.appendChild) page.appendChild(retry);
  }
  adminRetryEl = retry;
  return status;
}
function setAdminOpenStatus(text, showRetry) {
  const status = ensureAdminStatus();
  if (status) {
    status.textContent = text || '';
    status.classList.toggle('hidden', !text);
  }
  if (adminRetryEl) adminRetryEl.classList.toggle('hidden', !showRetry);
  return status;
}
function setAdminLocked(locked) {
  const page = ensureAdminPage();
  if (page && page.classList) page.classList.toggle('admin-locked', !!locked);
}
/* [ota-start] */
/* OTA (depi 1.0.6, bundle 1.0.15) : mise à jour anndan app la (san reenstale APK a).
   Sèvè a sèvi manifest + app.js/style.css ak SHA-256. App la tcheke lè l
   louvri epi lè admin nan antre, telechaje, verifye hash, sere bundle la
   nan IndexedDB, epi relanse. Sesyon an (token/user) rete nan localStorage,
   li pa janm efase. Chanjman natif Android sèlman mande nouvo APK. */
const NATIVE_VERSION = window.__NEVS_ACADEMY_NATIVE_VERSION__ || APP_VERSION;
const OTA_MAX_APP_JS = 2000000, OTA_MAX_STYLE = 600000;
function validVersion(v) { return typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v); }
function compareVersions(a, b) {
  const pa = String(a || '0').split('.'), pb = String(b || '0').split('.');
  for (let i = 0; i < 3; i++) { const d = (parseInt(pa[i], 10) || 0) - (parseInt(pb[i], 10) || 0); if (d) return d < 0 ? -1 : 1; }
  return 0;
}
function otaDecision(manifest, running, native, bad, pending) {
  if (!manifest || !validVersion(manifest.version) || !manifest.files) return 'invalid';
  if (manifest.minNativeVersion && !validVersion(manifest.minNativeVersion)) return 'invalid';
  if (compareVersions(manifest.version, running) <= 0) return 'current';
  if ((bad || []).includes(manifest.version)) return 'bad';
  if (manifest.minNativeVersion && compareVersions(manifest.minNativeVersion, native) > 0) return 'apk';
  if (pending === manifest.version) return 'pending';
  const a = manifest.files['app.js'], c = manifest.files['style.css'];
  if (!a || !c || !a.url || !c.url || !/^[a-f0-9]{64}$/i.test(a.sha256 || '') || !/^[a-f0-9]{64}$/i.test(c.sha256 || '')) return 'invalid';
  if ((a.size && a.size > OTA_MAX_APP_JS) || (c.size && c.size > OTA_MAX_STYLE)) return 'invalid';
  return 'download';
}
/* [ota-end] */
let otaBusy = false, otaLastCheck = 0, otaApkInfo = null;
const otaLsJson = (k, d) => { try { const v = localStorage.getItem('nevsacademy_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
function otaDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('no idb'));
    const req = indexedDB.open('nevs_academy_ota', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('bundles');
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
async function otaIdbPut(key, value) {
  const db = await otaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('bundles', 'readwrite');
    tx.objectStore('bundles').put(value, key);
    tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
async function otaSha256(text) {
  if (!window.crypto || !crypto.subtle) throw new Error('crypto unavailable');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function otaCheck(manual) {
  if (otaBusy) return 'busy';
  if (!manual && Date.now() - otaLastCheck < 5 * 60 * 1000) return 'throttled';
  otaLastCheck = Date.now(); otaBusy = true;
  try {
    const res = await fetch(serverUrl() + '/ota/manifest.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return 'error';
    const manifest = await res.json();
    const pending = otaLsJson('ota_pending_version', null);
    const bad = otaLsJson('ota_bad_versions', []);
    const decision = otaDecision(manifest, APP_VERSION, NATIVE_VERSION, Array.isArray(bad) ? bad : [], pending);
    if (decision === 'apk') {
      otaApkInfo = manifest;
      if (manual || isAdmin()) toast('Nouvo vèsyon ' + manifest.version + ' mande yon nouvo APK (chanjman natif).');
      return decision;
    }
    if (decision === 'pending') { persistSessionBackup(); location.reload(); return decision; }
    if (decision !== 'download') return decision;
    const texts = {};
    for (const name of ['app.js', 'style.css']) {
      const f = manifest.files[name];
      const url = /^https?:\/\//.test(f.url) ? f.url : serverUrl() + (f.url.startsWith('/') ? f.url : '/' + f.url);
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) return 'error';
      const text = await r.text();
      const max = name === 'app.js' ? OTA_MAX_APP_JS : OTA_MAX_STYLE;
      if (!text || text.length > max) return 'invalid';
      if (await otaSha256(text) !== String(f.sha256).toLowerCase()) return 'hash-mismatch';
      texts[name] = text;
    }
    await otaIdbPut('bundle:' + manifest.version, { version: manifest.version, appJs: texts['app.js'], styleCss: texts['style.css'], downloadedAt: Date.now() });
    localStorage.setItem('nevsacademy_ota_pending_version', JSON.stringify(manifest.version));
    toast('🔄 Mise à jour ' + manifest.version + ' telechaje. App la ap relanse, sesyon ou rete.');
    persistSessionBackup(); setTimeout(() => location.reload(), 700);
    return 'downloaded';
  } catch (e) { return 'error'; }
  finally { otaBusy = false; }
}
try { localStorage.setItem('nevsacademy_ota_boot_ok', APP_VERSION); } catch (e) {}

const myName = () => { const u = (me && me.user) || {}; return [u.nom, u.prenom].filter(Boolean).join(' ') || u.name || ''; };

/* [sessions-start] */
// Sesyon kou a : chak sesyon gen videyo/dokiman (lessons) + devwa/egzamen
// (assignments). Sèvè a bay sessions[] {id,title,number,sortOrder,lessons,assignments}.
// Si pa gen sesyon, tout kontni an groupe anba « Session 1 » (fallback).
function sessionLabel(session, index) {
  const n = session && session.number != null ? session.number : (index + 1);
  const title = session && session.title ? String(session.title).trim() : '';
  if (!title || new RegExp('^session\\s*' + n + '$', 'i').test(title)) return 'Session ' + n;
  return 'Session ' + n + ' — ' + title;
}
function normalizeSessions(rawSessions, fallbackLessons, fallbackAssignments) {
  const lessons = fallbackLessons || [];
  const assignments = fallbackAssignments || [];
  if (!Array.isArray(rawSessions) || !rawSessions.length) {
    return [{ id: null, title: '', number: 1, sortOrder: 1, lessons, assignments, isFallback: true }];
  }
  const sessions = rawSessions.map((s, i) => ({
    id: s.id != null ? s.id : null, title: s.title || '',
    number: s.number != null ? s.number : i + 1,
    sortOrder: s.sortOrder != null ? s.sortOrder : (s.number != null ? s.number : i + 1),
    lessons: Array.isArray(s.lessons) ? [...s.lessons] : [],
    assignments: Array.isArray(s.assignments) ? [...s.assignments]
      : (Array.isArray(s.assessments) ? [...s.assessments] : []),
    isFallback: false, _idx: i
  })).sort((a, b) => (a.sortOrder - b.sortOrder) || (a.number - b.number) || (a._idx - b._idx));
  sessions.forEach(s => delete s._idx);
  // Kontni ki pa nan okenn sesyon (ansyen leson/devwa) pa dwe disparèt :
  // leson yo ale nan premye sesyon an, egzamen an nan dènye sesyon an.
  const keyOf = x => x && x.id != null ? 'id:' + x.id : 't:' + ((x && x.kind) || '') + ':' + ((x && x.title) || '');
  const inSessions = new Set();
  sessions.forEach(s => {
    s.lessons.forEach(l => inSessions.add(keyOf(l)));
    s.assignments.forEach(a => inSessions.add(keyOf(a)));
  });
  lessons.filter(l => !inSessions.has(keyOf(l))).forEach(l => sessions[0].lessons.push(l));
  assignments.filter(a => !inSessions.has(keyOf(a))).forEach(a =>
    (a.kind === 'exam' ? sessions[sessions.length - 1] : sessions[0]).assignments.push(a));
  return sessions;
}
// Egzamen final la : dènye egzamen nan dènye sesyon an (oswa dènye egzamen kou a).
function findFinalExam(sessions) {
  if (!Array.isArray(sessions) || !sessions.length) return null;
  const examsIn = s => (s.assignments || []).filter(a => a.kind === 'exam');
  const inLast = examsIn(sessions[sessions.length - 1]);
  if (inLast.length) return inLast[inLast.length - 1];
  for (let i = sessions.length - 1; i >= 0; i--) {
    const e = examsIn(sessions[i]);
    if (e.length) return e[e.length - 1];
  }
  return null;
}
/* [sessions-end] */

/* ---------- mesaj / busy ---------- */
let toastTimer = null;
function toast(msg) {
  const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 3800);
}
function busy(on, msg) {
  const box = $('#busy'); if (box) box.classList.toggle('hidden', !on);
  const label = $('#busy-msg'); if (msg && label) label.textContent = msg;
}
function showError(el, msg) { if (!el) return; el.textContent = msg || ''; el.classList.toggle('hidden', !msg); }

/* Erè sèvè -> mesaj kreyòl klè (yon kont pa telefòn/email, kòd, elatriye). */
function creoleError(err, fallback) {
  const raw = String((err && (err.message || err.error)) || err || '');
  const low = raw.toLowerCase();
  if (/email_delivery_failed/.test(low)) return 'Nou pa t ka voye kòd la sou email ou. Tcheke email la epi reeseye nan kèk minit.';
  if (/email_not_configured/.test(low)) return 'Sèvis email la poko konfigire. Kontakte admin nan.';
  if (/account_conflict/.test(low)) return 'Telefòn ak email sa yo pa sou menm kont. Tcheke yo epi reeseye.';
  if (/server_error/.test(low)) return 'Sèvè a gen yon pwoblèm tanporè. Reeseye nan kèk minit.';
  if (/already|exists|duplicate|deja|dej[àa]|unique/.test(low) && /phone|telef|telf/.test(low))
    return 'Nimewo telefòn sa a gen yon kont deja. Peze « Mwen gen kont deja » pou w konekte.';
  if (/already|exists|duplicate|deja|dej[àa]|unique/.test(low) && /email|mail/.test(low))
    return 'Email sa a gen yon kont deja. Peze « Mwen gen kont deja » pou w konekte.';
  if (/already|exists|duplicate/.test(low)) return 'Kont sa a egziste deja. Peze « Mwen gen kont deja » pou w konekte.';
  if (/code|kòd/.test(low) && /invalid|wrong|incorrect|pa bon|expire|expired/.test(low))
    return 'Kòd la pa bon oswa li ekspire. Tcheke email ou epi reeseye, oswa mande yon nouvo kòd.';
  if (/account_not_found|not found|pa jwenn|no account|aucun/.test(low)) return 'Nou pa jwenn kont sa a. Tcheke nimewo telefòn ak email la.';
  if (/payment_already_pending/.test(low)) return 'Ou deja voye yon prèv peman pou kou sa a. Li an atant validasyon.';
  if (/already_has_access/.test(low)) return 'Ou deja gen aksè nan kou sa a ✅';
  if (/course_locked/.test(low)) return 'Kou sa a poko louvri pou ou. Peye l epi tann admin nan valide peman an.';
  if (/too_many/.test(low)) return 'Twòp tantativ. Tann kèk minit epi reeseye.';
  if (/invalid_phone/.test(low)) return 'Nimewo telefòn la pa valab. Egzanp : +509 3325 7736.';
  if (/invalid_email/.test(low)) return 'Email la pa valab.';
  if (/nom_prenom_required/.test(low)) return 'Ekri Non ou ak Prenon ou.';
  if (/proof_must_be_image|invalid_or_too_large_proof/.test(low)) return 'Prèv peman an dwe yon foto (imaj) ki pa twò gwo. Chwazi yon lòt foto.';
  if (/certificate_not_available/.test(low)) return 'Sètifika a ap disponib lè w pase egzamen final la.';
  if (/unauthorized|login_required|admin_only|forbidden|401|403/.test(low)) return 'Sèvè a poko reponn pou sesyon an. Ou rete konekte; reeseye nan yon ti moman.';
  if (/too (large|big)|file_too_large|413/.test(low)) return 'Fichye a twò gwo. Eseye yon fichye ki pi piti.';
  if (/failed to fetch|network|load failed/.test(low)) return 'Pa gen koneksyon ak sèvè a. Tcheke entènèt ou epi reeseye.';
  // Kòd erè sèvè an anglè (snake_case) pa dwe parèt jan l ye a bay elèv la.
  if (/^[a-z0-9_]+$/.test(raw)) return fallback || 'Gen yon pwoblèm. Reeseye ankò.';
  return raw && raw.length < 180 ? raw : (fallback || 'Gen yon pwoblèm. Reeseye ankò.');
}

/* ---------- API ---------- */
async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  let res;
  const ctrl = window.AbortController ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), opts.timeoutMs || 45000) : null;
  try {
    res = await fetch(serverUrl() + path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctrl ? ctrl.signal : undefined });
  } catch (e) { throw new Error('network'); }
  finally { if (timer) clearTimeout(timer); }
  let data = {};
  try { data = await res.json(); } catch (e) { /* repons vid */ }
  if (res.status === 401 && token && !path.startsWith('/auth/login') && !path.startsWith('/auth/register') && !path.startsWith('/auth/verify')) {
    // 1.0.15: a 401 NEVER logs the person out locally. The session is
    // permanent; keep token+identity, stay in the app, and let the caller
    // retry /me + /auth/refresh. Only explicit Dekonekte/delete clears it.
    const e401 = new Error('unauthorized'); e401.status = 401; e401.data = data; throw e401;
  }
  if (!res.ok || data.ok === false) { const err = new Error(data.error || data.message || ('Erè sèvè (' + res.status + ')')); err.data = data; err.status = res.status; throw err; }
  return data;
}
/* Upload ak pwogrè (videyo/dokiman/prèv) : XHR paske fetch pa bay pwogrè upload. */
function apiUpload(path, body, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', serverUrl() + path);
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(Math.round(e.loaded / e.total * 100)); };
    xhr.onload = () => {
      let data = {}; try { data = JSON.parse(xhr.responseText); } catch (e) {}
      if (xhr.status >= 200 && xhr.status < 300 && data.ok !== false) resolve(data);
      else reject(new Error(data.error || data.message || ('Erè sèvè (' + xhr.status + ')')));
    };
    xhr.onerror = () => reject(new Error('network'));
    xhr.send(JSON.stringify(body));
  });
}
/* Sèvè a bay lesson.streamUrl = '/media/<mediaId>' (oswa mediaId) — se pa id leson an.
   Token an pase nan ?token= paske <video>/<iframe> pa ka voye header Authorization. */
const mediaUrl = lesson => {
  const rel = (lesson && lesson.streamUrl) || ('/media/' + encodeURIComponent((lesson && lesson.mediaId) || lesson || ''));
  return serverUrl() + rel + '?token=' + encodeURIComponent(token);
};
const absUrl = rel => !rel ? '' : (/^https?:\/\//.test(rel) ? rel : serverUrl() + rel);

function fileToBase64(file, onProgress) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(Math.round(e.loaded / e.total * 50)); };
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new Error('Nou pa ka li fichye a.'));
    r.readAsDataURL(file);
  });
}

/* ---------- sesyon ---------- */
/* [permanent-session-start] */
// 1.0.15: once connected, the session stays open forever. It is mirrored in
// localStorage (primary + backup) AND IndexedDB, so closing the app, an OTA
// reload, or clearing one store never asks the person to reconnect. Only an
// explicit Dekonekte / delete-account clears every copy.
function sessionDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('no idb'));
    const req = indexedDB.open('nevs_academy_session', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('session');
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
async function sessionIdbPut(value) {
  const db = await sessionDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('session', 'readwrite');
    if (value) tx.objectStore('session').put(value, 'current'); else tx.objectStore('session').delete('current');
    tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
async function sessionIdbGet() {
  const db = await sessionDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('session', 'readonly').objectStore('session').get('current');
    req.onsuccess = () => { db.close(); resolve(req.result || null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}
function persistSessionBackup(user) {
  if (!token) return;
  const u = normalizeSessionUser(user || (me && me.user) || {});
  try {
    localStorage.setItem(LS.token, token); localStorage.setItem(LS.tokenBackup, token);
    if (u && (u.phone || u.email || u.nom || u.prenom)) {
      localStorage.setItem(LS.user, JSON.stringify(u)); localStorage.setItem(LS.userBackup, JSON.stringify(u));
    }
    localStorage.setItem(LS.sessionSavedAt, String(Date.now()));
  } catch (e) {}
  sessionIdbPut({ token, user: u, savedAt: Date.now() }).catch(() => {});
}
async function restoreSessionBackup() {
  if (token) { persistSessionBackup(); return true; }
  try {
    const saved = await sessionIdbGet();
    if (saved && saved.token) {
      token = saved.token;
      try {
        localStorage.setItem(LS.token, token); localStorage.setItem(LS.tokenBackup, token);
        if (saved.user) { localStorage.setItem(LS.user, JSON.stringify(saved.user)); localStorage.setItem(LS.userBackup, JSON.stringify(saved.user)); }
      } catch (e) {}
      return true;
    }
  } catch (e) {}
  return false;
}
function saveSession(tok, user) {
  token = tok;
  if (user) { try { localStorage.setItem(LS.user, JSON.stringify(normalizeSessionUser(user))); } catch (e) {} }
  persistSessionBackup(user);
}
function clearSession() {
  // Explicit logout/delete ONLY. Never call this for 401/network/OTA/close.
  token = ''; me = null;
  try {
    localStorage.removeItem(LS.token); localStorage.removeItem(LS.user);
    localStorage.removeItem(LS.tokenBackup); localStorage.removeItem(LS.userBackup);
    localStorage.removeItem(LS.sessionSavedAt); localStorage.removeItem(LS.sessionRefreshAt);
  } catch (e) {}
  sessionIdbPut(null).catch(() => {});
  document.documentElement.classList.remove('has-session');
}
/* [permanent-session-end] */

/* ---------- navigasyon paj ---------- */
const PAGES = ['home', 'mycourses', 'course', 'admin', 'profile'];
function showPage(page, push = true) {
  ensureAdminNav();
  if (page === 'admin') { ensureAdminPage(); ensureAdminStatus(); }
  if (!PAGES.includes(page)) page = 'home';
  if (push && page !== currentPage) pageHistory.push(currentPage);
  currentPage = page;
  PAGES.forEach(p => {
    const el = p === 'admin' ? ensureAdminPage() : $('#page-' + p);
    if (el && el.classList) el.classList.toggle('hidden', p !== page);
  });
  $$('#bottom-nav button').forEach(b => b.classList && b.classList.toggle('active',
    b.dataset && (b.dataset.nav === page || (page === 'course' && b.dataset.nav === 'home'))));
  window.scrollTo(0, 0);
  // 1.0.13: opening Profil always re-reads /me so an empty/stale cached
  // user (Telf — / Email —) is replaced by the server identity.
  if (page === 'profile' && token) refreshSessionUser('profile').catch(() => {});
}
function goBackPage() {
  const prev = pageHistory.pop();
  showPage(prev && PAGES.includes(prev) ? prev : 'home', false);
}

/* [back-decision-start] */
// Desizyon bouton retou telefòn nan (fonksyon pi, teste nan test-app.js) :
// overlay -> fèmen l ; ekran kòd -> retounen fòmilè ; paj anndan -> paj anvan ;
// onglè -> Akèy ; Akèy rasin -> soti nan app la. Li PA janm dekonekte moun nan.
function backDecision(s) {
  if (s.overlayOpen) return 'close-overlay';
  if (s.authVisible) return s.codeStep ? 'auth-form' : 'exit';
  if (s.historyLength > 0) return 'history';
  const root = s.rootPage || 'home';
  if (s.page !== root) return 'tab:' + root;
  return 'exit';
}
/* [back-decision-end] */

function setupBackButton() {
  const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (!App || !App.addListener) return;
  App.addListener('backButton', () => {
    const d = backDecision({
      overlayOpen: !$('#overlay').classList.contains('hidden'),
      authVisible: !$('#screen-auth').classList.contains('hidden'),
      codeStep: !$('#auth-code').classList.contains('hidden'),
      historyLength: pageHistory.length,
      page: currentPage,
      rootPage: isAdmin() ? 'admin' : 'home'
    });
    if (d === 'close-overlay') closeOverlay();
    else if (d === 'auth-form') showAuthForm();
    else if (d === 'history') goBackPage();
    else if (d.startsWith('tab:')) showPage(d.slice(4), false);
    else if (App.exitApp) App.exitApp();
  });
}

/* ---------- overlay ---------- */
function openOverlay(html) { $('#overlay-content').innerHTML = html; $('#overlay').classList.remove('hidden'); }
function closeOverlay() { const o = $('#overlay'); if (o) o.classList.add('hidden'); const c = $('#overlay-content'); if (c) c.innerHTML = ''; }

/* ================= AUTH ================= */
/* 1.0.12: visible Mise à jour button on inscription/login page. Created by
   app.js so OTA reaches phones whose native index.html predates it. */
function ensureAuthUpdateButton() {
  let btn = $('#auth-update');
  if (!btn) {
    const box = document.querySelector('.auth-box');
    if (!box || !document.createElement) return null;
    btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'auth-update'; btn.className = 'btn gold auth-update';
    btn.textContent = '🔄 Mise à jour';
    const msg = document.createElement('p');
    msg.id = 'auth-update-msg'; msg.className = 'auth-update-msg hidden';
    const version = document.querySelector('.auth-box .version');
    if (version && box.insertBefore) { box.insertBefore(btn, version); box.insertBefore(msg, version); }
    else if (box.appendChild) { box.appendChild(btn); box.appendChild(msg); }
  }
  if (!$('#auth-update-msg')) {
    const box = document.querySelector('.auth-box');
    if (box && document.createElement) {
      const msg = document.createElement('p');
      msg.id = 'auth-update-msg'; msg.className = 'auth-update-msg hidden';
      if (btn.parentNode && btn.parentNode.insertBefore) btn.parentNode.insertBefore(msg, btn.nextSibling || null);
      else if (box.appendChild) box.appendChild(msg);
    }
  }
  return btn;
}
let authUpdateBusy = false;
async function checkAuthUpdate() {
  if (authUpdateBusy) return;
  ensureAuthUpdateButton();
  const btn = $('#auth-update'), msg = $('#auth-update-msg');
  authUpdateBusy = true;
  if (btn) { btn.disabled = true; btn.textContent = '🔄 N ap tcheke mise à jour...'; }
  if (msg) { msg.textContent = 'N ap tcheke mise à jour anndan app la...'; msg.classList.remove('hidden'); }
  try {
    const r = await otaCheck(true);
    let text;
    if (r === 'downloaded' || r === 'pending') text = 'Mise à jour telechaje ✅ App la ap relanse, ou pa bezwen reenstale.';
    else if (r === 'current') text = 'Ou gen dènye vèsyon an (' + APP_VERSION + ') ✅';
    else if (r === 'apk') text = 'Nouvo vèsyon an mande yon nouvo APK (chanjman natif sèlman).';
    else if (r === 'busy') text = 'Mise à jour la deja ap tcheke...';
    else text = 'Nou pa ka tcheke mise à jour la kounye a (sèvè a pa reponn). Reeseye.';
    if (msg) { msg.textContent = text; msg.classList.remove('hidden'); }
    toast(text);
  } finally {
    authUpdateBusy = false;
    if (btn) { btn.disabled = false; btn.textContent = '🔄 Mise à jour'; }
  }
}
function showAuth(mode) {
  ensureAuthUpdateButton();
  $('#screen-app').classList.add('hidden');
  $('#screen-auth').classList.remove('hidden');
  authMode = mode || authMode;
  // Si yon verifikasyon te an atant (moun nan te kite app la), remete ekran kòd la.
  if (pendingAuth && pendingAuth.email) { showCodeStep(); return; }
  showAuthForm();
}
function showAuthForm() {
  $('#auth-code').classList.add('hidden');
  $('#auth-form').classList.remove('hidden');
  const reg = authMode === 'register';
  $('#auth-title').textContent = reg ? 'Enskripsyon' : 'Koneksyon';
  $('#auth-register-fields').classList.toggle('hidden', !reg);
  $('#auth-submit').textContent = reg ? 'Enskri' : 'Konekte';
  $('#auth-toggle').textContent = reg ? 'Mwen gen kont deja' : 'Mwen poko gen kont — Enskri';
  showError($('#auth-error'), '');
  const phone = $('#auth-phone');
  if (!phone.value) phone.value = '+509 ';
}
function showCodeStep() {
  $('#auth-form').classList.add('hidden');
  $('#auth-code').classList.remove('hidden');
  $('#auth-code-msg').textContent = 'Nou voye yon kòd 6 chif sou email ' + (pendingAuth.email || 'ou') + '. Ekri l la :';
  showError($('#auth-code-error'), '');
  $('#auth-code-input').value = '';
}
function readAuthForm() {
  return {
    nom: $('#auth-nom').value.trim(),
    prenom: $('#auth-prenom').value.trim(),
    phone: $('#auth-phone').value.replace(/[\s()-]/g, ''),
    email: $('#auth-email').value.trim().toLowerCase()
  };
}
let authBusy = false;
function toggleAuthMode() {
  authMode = authMode === 'register' ? 'login' : 'register';
  pendingAuth = null; try { localStorage.removeItem(LS.pending); } catch (e) {}
  showAuthForm();
}
async function submitAuth() {
  if (authBusy) return;
  const f = readAuthForm();
  if (authMode === 'register' && (!f.nom || !f.prenom)) return showError($('#auth-error'), 'Ekri Non ou ak Prenon ou.');
  if (!f.phone || f.phone === '+509' || f.phone.length < 8) return showError($('#auth-error'), 'Ekri nimewo telefòn ou (egzanp : +509 3325 7736).');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return showError($('#auth-error'), 'Ekri yon email ki valab.');
  authBusy = true; busy(true, 'N ap voye kòd la sou email ou...');
  try {
    if (authMode === 'register') await api('/auth/register', { method: 'POST', body: f });
    else await api('/auth/login', { method: 'POST', body: { identifier: f.email, email: f.email, phone: f.phone } });
    pendingAuth = { mode: authMode, ...f };
    localStorage.setItem(LS.pending, JSON.stringify(pendingAuth)); // rete si moun nan kite app la
    showCodeStep();
    toast('Kòd la voye sou email ou 📧');
  } catch (e) { showError($('#auth-error'), creoleError(e)); }
  finally { authBusy = false; busy(false); }
}
async function verifyCode() {
  const code = $('#auth-code-input').value.trim();
  if (!/^\d{6}$/.test(code)) return showError($('#auth-code-error'), 'Kòd la dwe gen 6 chif.');
  if (!pendingAuth) { showAuthForm(); return; }
  busy(true, 'N ap verifye kòd la...');
  try {
    const path = pendingAuth.mode === 'register' ? '/auth/verify' : '/auth/login/verify';
    const data = await api(path, { method: 'POST', body: { identifier: pendingAuth.email, email: pendingAuth.email, phone: pendingAuth.phone, code } });
    if (!data.token) throw new Error('Sèvè a pa voye sesyon an. Reeseye.');
    saveSession(data.token, data.user);
    pendingAuth = null; localStorage.removeItem(LS.pending);
    await enterApp();
    toast('Byenvini nan NEVS DIGITAL ACADEMY 🎓');
  } catch (e) { showError($('#auth-code-error'), creoleError(e)); }
  finally { busy(false); }
}
async function resendCode() {
  if (!pendingAuth) return showAuthForm();
  busy(true, 'N ap revoye kòd la...');
  try {
    if (pendingAuth.mode === 'register')
      await api('/auth/register', { method: 'POST', body: { nom: pendingAuth.nom, prenom: pendingAuth.prenom, phone: pendingAuth.phone, email: pendingAuth.email } });
    else await api('/auth/login', { method: 'POST', body: { identifier: pendingAuth.email, email: pendingAuth.email, phone: pendingAuth.phone } });
    toast('Nouvo kòd voye sou email ou 📧');
  } catch (e) { showError($('#auth-code-error'), creoleError(e)); }
  finally { busy(false); }
}

/* ================= KOU (elèv) ================= */
function statusInfo(c) {
  // Sèvè a : course.paymentStatus ('pending'|'approved'|'rejected'|null) + hasAccess/locked.
  const s = String(c.paymentStatus || c.myStatus || c.status || '').toLowerCase();
  if (['paid', 'approved', 'active', 'achete', 'peye', 'valide'].includes(s) || c.hasAccess || c.access)
    return { key: 'paid', label: 'Achte ✓ Peye' };
  if (['pending', 'an_atant', 'waiting'].includes(s)) return { key: 'pending', label: 'An atant validasyon' };
  if (['rejected', 'rejte'].includes(s)) return { key: 'rejected', label: 'Peman rejte — reeseye' };
  return { key: 'unpaid', label: 'Poko peye' };
}
const priceHTG = p => (Number(p) || 0).toLocaleString('fr-FR') + ' HTG';

function courseCard(c, adminActions) {
  const st = statusInfo(c);
  return `<div class="course-card" data-course="${esc(c.id)}" role="button" tabindex="0">
    ${c.coverUrl ? `<img class="course-cover" src="${esc(absUrl(c.coverUrl))}" alt="">` : ''}
    <h3>${esc(c.title)}</h3>
    <p>${esc(c.description || '')}</p>
    <div class="course-meta"><span class="price">${priceHTG(c.priceHtg ?? c.price)}</span>
    <span class="status ${st.key}">${st.label}</span></div>
    ${adminActions || ''}
  </div>`;
}
function renderCourses() {
  $('#home-courses').innerHTML = courses.map(c => courseCard(c)).join('');
  $('#home-empty').classList.toggle('hidden', courses.length > 0);
  const mine = courses.filter(c => statusInfo(c).key !== 'unpaid');
  $('#my-courses').innerHTML = mine.map(c => courseCard(c)).join('');
  $('#my-empty').classList.toggle('hidden', mine.length > 0);
  $$('#home-courses .course-card, #my-courses .course-card').forEach(el =>
    el.addEventListener('click', () => openCourse(el.dataset.course)));
}
async function loadCourses() {
  const data = await api('/courses');
  courses = data.courses || data || [];
  renderCourses();
  if (isAdmin()) renderAdminCourses();
}

/* ---------- detay kou ---------- */
async function openCourse(id) {
  busy(true, 'N ap chaje kou a...');
  try {
    const data = await api('/courses/' + encodeURIComponent(id));
    currentCourse = normalizeCourseDetail(data, id);
    if (currentCourse.hasAccess) {
      // Dènye nòt devwa/egzamen elèv la (sèvè : GET /my/submissions?courseId=)
      try {
        const mine = await api('/my/submissions?courseId=' + encodeURIComponent(id));
        const subs = mine.submissions || [];
        const latest = aid => subs.find(x => String(x.assessmentId) === String(aid)) || null;
        currentCourse.resultsByAssessment = {};
        currentCourse.sessions.forEach(s => s.assignments.forEach(a => {
          const r = latest(a.id);
          if (r) currentCourse.resultsByAssessment[String(a.id)] = r;
        }));
        if (currentCourse.devoir) currentCourse.devoirResult = latest(currentCourse.devoir.id);
        if (currentCourse.exam) currentCourse.examResult = latest(currentCourse.exam.id);
      } catch (e) { /* nòt yo pa anpeche kou a louvri */ }
    }
    renderCourseDetail();
    showPage('course');
  } catch (e) { toast(creoleError(e, 'Nou pa ka chaje kou a.')); }
  finally { busy(false); }
}
function normalizeCourseDetail(data, id) {
  const c = data.course || data;
  // Sèvè a : {course, sessions:[{id,title,number,sortOrder,lessons,assignments}],
  // lessons, assessments:[{id,kind,title,passPercent,maxScore,questionCount}]}
  // (vid si kou a poko peye). Si pa gen sesyon, tout bagay groupe anba Session 1.
  const summaries = data.assessments || c.assessments || [];
  const sessions = normalizeSessions(data.sessions || c.sessions,
    data.lessons || c.lessons || [], summaries);
  const allAssignments = sessions.flatMap(s => s.assignments);
  const ofKind = kind => allAssignments.filter(a => a.kind === kind).pop() || null;
  return {
    ...c, id: c.id || id,
    price: c.priceHtg ?? c.price,
    sessions,
    lessons: sessions.flatMap(s => s.lessons),
    devoir: ofKind('devoir'),
    exam: ofKind('exam'),
    paymentStatus: c.paymentStatus ?? data.paymentStatus ?? null,
    hasAccess: c.hasAccess ?? data.hasAccess ?? c.access ?? data.access,
    locked: c.locked,
    // Sèvè a pa bay nimewo NatCash la : tèks la mande elèv la mande admin nan.
    natcashNumber: data.natcashNumber || c.natcashNumber || '',
    paymentInstructions: data.paymentInstructions || c.paymentInstructions || '',
    certificate: null,
    devoirResult: null,
    examResult: null,
    resultsByAssessment: {}
  };
}
function renderCourseDetail() {
  const c = currentCourse; if (!c) return;
  const st = statusInfo(c);
  let html = `<h2>${esc(c.title)}</h2><p class="muted">${esc(c.description || '')}</p>
    <div class="course-meta"><span class="price">${priceHTG(c.priceHtg ?? c.price)}</span>
    <span class="status ${st.key}">${st.label}</span></div>`;
  if (st.key !== 'paid') html += paymentHtml(c, st);
  else html += sessionsHtml(c);
  $('#course-detail').innerHTML = html;
  bindCourseDetail(c, st);
}

function paymentHtml(c, st) {
  if (st.key === 'pending') return `<div class="card"><h3>⏳ Peman an atant validasyon</h3>
    <p>Nou resevwa prèv peman ou a. Admin nan ap verifye l. Depi li valide, leson yo ap louvri otomatikman.</p>
    <button class="btn" id="pay-recheck">Tcheke ankò</button></div>`;
  return `<div class="card"><h3>Peye kou a — ${priceHTG(c.priceHtg ?? c.price)}</h3>
    <div class="natcash"><b>Peman NatCash</b>
      ${c.natcashNumber
        ? `<p>Voye <b>${priceHTG(c.priceHtg ?? c.price)}</b> sou nimewo NatCash sa a :</p><p class="num">${esc(c.natcashNumber)}</p>`
        : `<p>Voye <b>${priceHTG(c.priceHtg ?? c.price)}</b> sou nimewo NatCash admin nan (mande admin nan nimewo a si w poko genyen l).</p>`}
      <p class="muted">${esc(c.paymentInstructions || 'Apre peman an, pran yon foto prèv la (captures d\u2019écran konfimasyon NatCash la) epi voye l anba a.')}</p>
    </div>
    <label>Foto prèv peman an (soti nan galri telefòn ou)
      <input id="pay-proof" type="file" accept="image/*"></label>
    <img id="pay-proof-preview" class="proof-preview hidden" alt="Prèv peman">
    <progress id="pay-progress" class="hidden" max="100" value="0"></progress>
    <p id="pay-error" class="error hidden"></p>
    <button id="pay-submit" class="btn gold big">Voye prèv peman an</button></div>`;
}

/* Kou elèv la groupe pa sesyon : Session 1, Session 2... Chak sesyon gen
   videyo/dokiman li, devwa li ak egzamen li. Nòt sètifika a parèt apre
   egzamen final la, nan dènye sesyon an. */
function sessionsHtml(c) {
  const finalExam = findFinalExam(c.sessions);
  let certificatePlaced = false;
  return c.sessions.map((s, si) => {
    const lessons = s.lessons.map(l => `
      <button class="lesson-item" data-lesson="${c.lessons.indexOf(l)}" data-session="${si}">
        <span class="lesson-ico">${l.kind === 'document' ? '📄' : l.kind === 'text' ? '📝' : '🎬'}</span>
        <span>${esc(l.title || l.name || 'Leson')}</span>
      </button>`).join('');
    const assignments = s.assignments.map(a => {
      let h = assignmentHtml(a, c.resultsByAssessment[String(a.id)] || null);
      if (finalExam && String(a.id) === String(finalExam.id) && !certificatePlaced) {
        h += certificateHtml(c); certificatePlaced = true;
      }
      return h;
    }).join('');
    let certificate = '';
    if (si === c.sessions.length - 1 && !certificatePlaced) {
      certificate = certificateHtml(c); certificatePlaced = true;
    }
    return `<section class="card session-card">
      <h3 class="session-title">${esc(sessionLabel(s, si))}</h3>
      ${s.lessons.length ? lessons : '<p class="muted">Poko gen videyo oswa dokiman nan sesyon sa a.</p>'}
      <div class="lesson-viewer" id="lesson-viewer-${si}"></div>
      ${assignments}${certificate}</section>`;
  }).join('');
}
function openLesson(l, viewer) {
  const v = viewer || $('#lesson-viewer-0'); if (!v || !l) return;
  if (l.kind === 'text') {
    v.innerHTML = `<h3>📝 ${esc(l.title || 'Leson')}</h3><p>${esc(l.textContent || '')}</p>`;
    v.scrollIntoView({ behavior: 'smooth' });
    return;
  }
  const src = mediaUrl(l); // streamUrl/mediaId sèvè a, ak ?token=
  if (l.kind === 'document') {
    // Dokiman an parèt anndan app la sèlman — pa gen bouton telechaje.
    v.innerHTML = `<h3>📄 ${esc(l.title || l.name || 'Dokiman')}</h3>
      <iframe class="doc" src="${esc(src)}" title="Dokiman"></iframe>`;
  } else {
    // Videyo an streaming ak token — kontwòl lekti, san bouton telechaje, san meni dwat.
    v.innerHTML = `<h3>🎬 ${esc(l.title || l.name || 'Videyo')}</h3>
      <video class="player" src="${esc(src)}" controls controlsList="nodownload" disablePictureInPicture
        playsinline preload="metadata" oncontextmenu="return false"></video>`;
    const vid = v.querySelector('video');
    vid.addEventListener('contextmenu', e => e.preventDefault());
  }
  v.scrollIntoView({ behavior: 'smooth' });
}

/* ---------- devwa / egzamen final ---------- */
function assignmentHtml(a, result) {
  const kind = a.kind === 'exam' ? 'exam' : 'devoir';
  const title = kind === 'exam' ? '🏆 Egzamen final' : '📝 Devwa';
  let html = `<div class="assessment-block"><h4>${title}${a.title ? ' — ' + esc(a.title) : ''}</h4>`;
  if (result) html += `<p class="score">Nòt ou : ${esc(result.score ?? '')} / ${esc(result.maxScore ?? '')} pwen (${esc(result.percent ?? '')}%)${result.passed ? ' — Ou pase ✅' : ''}</p>`;
  html += `<div class="assessment-zone" data-assessment-zone="${esc(a.id)}" data-kind="${kind}">
    <button class="btn ${kind === 'exam' ? 'gold' : 'primary'}" data-assessment-start="${esc(a.id)}" data-kind="${kind}">${result ? 'Refè l' : 'Kòmanse'}</button>
    </div></div>`;
  return html;
}
async function startAssessment(zone) {
  if (!zone) return;
  const kind = zone.dataset.kind;
  busy(true, 'N ap chaje kesyon yo...');
  try {
    const data = await api('/assessments/' + encodeURIComponent(zone.dataset.assessmentZone));
    const assessment = data.assessment || {};
    const questions = assessment.questions || [];
    if (!questions.length) { zone.innerHTML = '<p class="muted">Poko gen kesyon.</p>'; return; }
    zone.innerHTML = questions.map((q, i) => `
      <div class="question" data-q="${i}">
        <div class="q-text">${i + 1}. ${esc(q.prompt)} <span class="q-points">(${esc(q.points ?? 1)} pwen)</span></div>
        ${q.type === 'mcq'
          ? (q.options || []).map((ch, j) => `<label class="choice"><input type="radio" name="a-${esc(zone.dataset.assessmentZone)}-q${i}" value="${j}"><span>${esc(ch)}</span></label>`).join('')
          : `<textarea class="answer-text" rows="3" placeholder="Ekri repons ou la..."></textarea>`}
      </div>`).join('') +
      `<p class="error assessment-error hidden"></p>
       <button class="btn gold big assessment-submit">Voye repons yo</button>`;
    zone.dataset.assessmentId = assessment.id || zone.dataset.assessmentZone;
    zone.dataset.questions = JSON.stringify(questions.map(q => ({ id: q.id, type: q.type })));
    zone.querySelector('.assessment-submit').addEventListener('click', () => submitAssessment(zone));
  } catch (e) { toast(creoleError(e, 'Nou pa ka chaje kesyon yo.')); }
  finally { busy(false); }
}
async function submitAssessment(zone) {
  const kind = zone.dataset.kind;
  const questions = JSON.parse(zone.dataset.questions || '[]');
  const rows = zone.querySelectorAll('.question');
  const answers = [];
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    if (q.type === 'mcq') {
      const sel = rows[i] && rows[i].querySelector('input[type="radio"]:checked');
      if (!sel) return showError(zone.querySelector('.assessment-error'), 'Reponn tout kesyon yo anvan w voye (kesyon ' + (i + 1) + ').');
      answers.push({ questionId: q.id, choiceIndex: Number(sel.value) });
    } else {
      const val = (rows[i] && rows[i].querySelector('.answer-text') || {}).value || '';
      if (!val.trim()) return showError(zone.querySelector('.assessment-error'), 'Reponn tout kesyon yo anvan w voye (kesyon ' + (i + 1) + ').');
      answers.push({ questionId: q.id, text: val.trim() });
    }
  }
  busy(true, 'N ap korije repons ou yo...');
  try {
    const data = await api('/assessments/' + encodeURIComponent(zone.dataset.assessmentId) + '/submit',
      { method: 'POST', body: { answers } });
    const r = data.result || {};
    zone.innerHTML = `<p class="score">🎉 Nòt ou : ${esc(r.score ?? 0)} / ${esc(r.maxScore ?? '')} pwen (${esc(r.percent ?? '')}%)</p>
      ${r.pendingManual ? '<p>Gen repons tèks admin nan dwe korije manyèlman.</p>' : ''}
      ${r.passed === true ? '<p>Ou pase ! ✅</p>' : r.passed === false ? '<p>Ou poko pase. Revize leson yo epi reeseye.</p>' : ''}
      <button class="btn assessment-again">Refè l</button>`;
    zone.querySelector('.assessment-again').addEventListener('click', () => startAssessment(zone));
    if (kind === 'exam') refreshCertificate();
  } catch (e) { showError(zone.querySelector('.assessment-error'), creoleError(e)); }
  finally { busy(false); }
}

/* ---------- sètifika ---------- */
function certificateHtml(c) {
  const lastIdx = c.sessions.length - 1;
  const lastLabel = sessionLabel(c.sessions[lastIdx], lastIdx);
  return `<div class="assessment-block" id="certificate-card"><h4><img src="logo.png" alt="" style="width:44px;height:44px;border-radius:50%;object-fit:cover;vertical-align:middle"> Sètifika</h4>
    <p class="cert-note">🎓 Nòt : sètifika a ap disponib apre w pase egzamen final la, nan dènye sesyon an (${esc(lastLabel)}).</p>
    <div id="certificate-zone"><p class="muted">N ap tcheke si w ka resevwa sètifika a...</p></div></div>`;
}
async function refreshCertificate() {
  const zone = $('#certificate-zone'); if (!zone || !currentCourse) return;
  try {
    const data = await api('/certificate/' + encodeURIComponent(currentCourse.id));
    const cert = data.certificate || data;
    if (!cert || !cert.code) {
      zone.innerHTML = '<p class="muted">Sètifika a ap disponib lè w pase egzamen final la.</p>';
      return;
    }
    currentCourse.certificateData = cert;
    zone.innerHTML = `<p>🎉 Felisitasyon <b>${esc(cert.studentName || myName())}</b> ! Ou pase kou
      <b>${esc(cert.courseTitle || currentCourse.title)}</b>${cert.scorePercent != null ? ' ak nòt ' + esc(cert.scorePercent) + '%' : ''}.</p>
      <div class="row">
        <button class="btn gold" id="cert-pdf">Telechaje sètifika PDF</button>
        <button class="btn primary" id="cert-png">Telechaje sètifika imaj</button>
      </div>`;
    $('#cert-pdf').addEventListener('click', () => downloadCertificate('pdf'));
    $('#cert-png').addEventListener('click', () => downloadCertificate('png'));
  } catch (e) { zone.innerHTML = '<p class="muted">Sètifika a poko disponib.</p>'; }
}
function loadLogoImage() {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = 'logo.png';
  });
}
async function drawCertificate(cert) {
  const W = 1600, H = 1131; // A4 paysage
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  x.fillStyle = '#fdfaf0'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#0a1940'; x.lineWidth = 10; x.strokeRect(36, 36, W - 72, H - 72);
  x.strokeStyle = '#d4a020'; x.lineWidth = 4; x.strokeRect(58, 58, W - 116, H - 116);
  // Logo ofisyèl NEVS DIGITAL ACADEMY anlè nan mitan (sèk)
  const logo = await loadLogoImage();
  if (logo) {
    const d = 205, cx = W / 2, cy = 185;
    x.save();
    x.beginPath(); x.arc(cx, cy, d / 2, 0, Math.PI * 2); x.closePath(); x.clip();
    x.drawImage(logo, cx - d / 2, cy - d / 2, d, d);
    x.restore();
    x.strokeStyle = '#d4a020'; x.lineWidth = 5;
    x.beginPath(); x.arc(cx, cy, d / 2, 0, Math.PI * 2); x.stroke();
  }
  x.textAlign = 'center';
  x.fillStyle = '#0a1940'; x.font = 'bold 50px Georgia, serif';
  x.fillText('NEVS DIGITAL ACADEMY', W / 2, 355);
  x.fillStyle = '#d4a020'; x.fillRect(W / 2 - 220, 378, 440, 5);
  x.fillStyle = '#14203c'; x.font = 'bold 80px Georgia, serif';
  x.fillText('SÈTIFIKA', W / 2, 478);
  x.font = '34px Georgia, serif'; x.fillStyle = '#5b6a8a';
  x.fillText('Nou sètifye ke', W / 2, 552);
  x.fillStyle = '#0a1940'; x.font = 'bold 70px Georgia, serif';
  x.fillText(String(cert.studentName || myName() || ''), W / 2, 640);
  x.strokeStyle = '#d4a020'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(W / 2 - 420, 668); x.lineTo(W / 2 + 420, 668); x.stroke();
  x.fillStyle = '#14203c'; x.font = '36px Georgia, serif';
  x.fillText('te swiv epi pase avèk siksè kou', W / 2, 732);
  x.font = 'bold 50px Georgia, serif'; x.fillStyle = '#12306e';
  x.fillText(String(cert.courseTitle || (currentCourse && currentCourse.title) || ''), W / 2, 808);
  x.font = '33px Georgia, serif'; x.fillStyle = '#5b6a8a';
  const bits = [];
  if (cert.scorePercent != null) bits.push('Nòt : ' + cert.scorePercent + '%');
  const issued = cert.issuedAt || cert.date;
  if (issued) bits.push('Dat : ' + String(issued).slice(0, 10));
  x.fillText(bits.join('    •    '), W / 2, 878);
  x.textAlign = 'left'; x.font = '30px Georgia, serif'; x.fillStyle = '#14203c';
  x.fillText('Direksyon NEVS DIGITAL ACADEMY', 130, 990);
  x.strokeStyle = '#0a1940'; x.beginPath(); x.moveTo(130, 950); x.lineTo(560, 950); x.stroke();
  x.textAlign = 'right';
  if (cert.code) x.fillText('Kòd verifikasyon : ' + cert.code, W - 130, 990);
  return cv;
}
function triggerDownload(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
/* PDF senp san bibliyotèk : yon paj A4 paysage ak imaj sètifika a (JPEG) anndan. */
function canvasToPdfBlob(cv) {
  const jpegB64 = cv.toDataURL('image/jpeg', 0.92).split(',')[1];
  const bin = atob(jpegB64); const img = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) img[i] = bin.charCodeAt(i);
  const enc = new TextEncoder();
  const parts = []; let offset = 0; const offsets = [0];
  const push = data => { const b = typeof data === 'string' ? enc.encode(data) : data; parts.push(b); offset += b.length; };
  push('%PDF-1.4\n');
  const obj = (n, body) => { offsets[n] = offset; push(n + ' 0 obj\n'); push(body); push('\nendobj\n'); };
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>');
  offsets[4] = offset;
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`);
  push(img); push('\nendstream\nendobj\n');
  const content = 'q 842 0 0 595 0 0 cm /Im1 Do Q';
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const xrefPos = offset;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  push(xref + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF');
  return new Blob(parts, { type: 'application/pdf' });
}
async function downloadCertificate(kind) {
  const cert = (currentCourse && currentCourse.certificateData) || {};
  const cv = await drawCertificate(cert);
  const base = 'Setifika-' + String(cert.courseTitle || 'NEVS').replace(/[^\wÀ-ÿ-]+/g, '-');
  if (kind === 'png') cv.toBlob(b => { triggerDownload(b, base + '.png'); toast('Sètifika imaj la telechaje 🎓'); }, 'image/png');
  else { triggerDownload(canvasToPdfBlob(cv), base + '.pdf'); toast('Sètifika PDF la telechaje 🎓'); }
}

function bindCourseDetail(c, st) {
  $$('#course-detail .lesson-item').forEach(el =>
    el.addEventListener('click', () =>
      openLesson(c.lessons[Number(el.dataset.lesson)], $('#lesson-viewer-' + el.dataset.session))));
  $$('#course-detail [data-assessment-start]').forEach(b =>
    b.addEventListener('click', () => startAssessment(b.closest('.assessment-zone'))));
  if (st.key === 'paid') refreshCertificate();
  const recheck = $('#pay-recheck');
  if (recheck) recheck.addEventListener('click', async () => { await loadCourses(); openCourse(c.id); });
  const proof = $('#pay-proof');
  if (proof) proof.addEventListener('change', () => {
    const f = proof.files[0]; const img = $('#pay-proof-preview');
    if (f) { img.src = URL.createObjectURL(f); img.classList.remove('hidden'); }
  });
  const submit = $('#pay-submit');
  if (submit) submit.addEventListener('click', async () => {
    const f = proof && proof.files[0];
    if (!f) return showError($('#pay-error'), 'Chwazi foto prèv peman an nan galri ou anvan.');
    const bar = $('#pay-progress'); bar.classList.remove('hidden'); bar.value = 0;
    submit.disabled = true;
    try {
      const proofBase64 = await fileToBase64(f, p => { bar.value = p; });
      await apiUpload(`/courses/${encodeURIComponent(c.id)}/payment`,
        { proofBase64, mime: f.type || 'image/jpeg', amountHtg: c.priceHtg ?? c.price },
        p => { bar.value = 50 + Math.round(p / 2); });
      toast('Prèv peman an voye ! An atant validasyon ⏳');
      await loadCourses(); openCourse(c.id);
    } catch (e) { showError($('#pay-error'), creoleError(e)); submit.disabled = false; }
  });
}

/* ================= ADMIN ================= */
let editingCourseId = null;
let manageCourseId = null;
let manageSessions = [];
let editingSessionId = null;

function renderAdminCourses() {
  const zone = $('#admin-courses'); if (!zone) return;
  zone.innerHTML = courses.map(c => courseCard(c, `
    <div class="course-actions">
      <button class="btn small primary" data-manage="${esc(c.id)}">Jere leson / devwa / egzamen</button>
      <button class="btn small" data-edit="${esc(c.id)}">Modifye</button>
      <button class="btn small danger" data-delete="${esc(c.id)}">Efase</button>
    </div>`)).join('') || '<p class="center-msg">Poko gen kou. Kreye premye kou a anwo a.</p>';
  zone.querySelectorAll('[data-manage]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openManage(b.dataset.manage); }));
  zone.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); startEditCourse(b.dataset.edit); }));
  zone.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); deleteCourse(b.dataset.delete); }));
  zone.querySelectorAll('.course-card').forEach(el => el.addEventListener('click', () => openManage(el.dataset.course)));
}
function startEditCourse(id) {
  const c = courses.find(x => String(x.id) === String(id)); if (!c) return;
  editingCourseId = id;
  $('#admin-course-form-title').textContent = 'Modifye kou a';
  $('#admin-course-title').value = c.title || '';
  $('#admin-course-price').value = c.priceHtg ?? c.price ?? '';
  $('#admin-course-desc').value = c.description || '';
  $('#admin-course-save').textContent = 'Sove modifikasyon yo';
  $('#admin-course-cancel').classList.remove('hidden');
  window.scrollTo(0, 0);
}
function resetCourseForm() {
  editingCourseId = null;
  $('#admin-course-form-title').textContent = 'Kreye yon kou';
  $('#admin-course-title').value = ''; $('#admin-course-price').value = ''; $('#admin-course-desc').value = '';
  $('#admin-course-save').textContent = 'Kreye kou a';
  $('#admin-course-cancel').classList.add('hidden');
  showError($('#admin-course-error'), '');
}
async function saveCourse() {
  const title = $('#admin-course-title').value.trim();
  const price = Number($('#admin-course-price').value);
  const description = $('#admin-course-desc').value.trim();
  if (!title) return showError($('#admin-course-error'), 'Ekri tit kou a.');
  if (!(price >= 0)) return showError($('#admin-course-error'), 'Ekri pri kou a an HTG (egzanp : 1500).');
  busy(true, editingCourseId ? 'N ap sove modifikasyon yo...' : 'N ap kreye kou a...');
  try {
    if (editingCourseId) await api('/admin/courses/' + encodeURIComponent(editingCourseId), { method: 'PUT', body: { title, description, priceHtg: price } });
    else await api('/admin/courses', { method: 'POST', body: { title, description, priceHtg: price } });
    toast(editingCourseId ? 'Kou a modifye ✅' : 'Kou a kreye ✅');
    resetCourseForm(); await loadCourses();
  } catch (e) { showError($('#admin-course-error'), creoleError(e)); }
  finally { busy(false); }
}
function deleteCourse(id) {
  const c = courses.find(x => String(x.id) === String(id));
  openOverlay(`<h3>Efase kou a ?</h3><p>Ou vle efase kou <b>${esc(c ? c.title : '')}</b> nèt ? Aksyon sa a pa ka defèt.</p>
    <div class="row"><button class="btn" id="del-cancel">Non, kenbe l</button>
    <button class="btn danger" id="del-confirm">Wi, efase l</button></div>`);
  $('#del-cancel').addEventListener('click', closeOverlay);
  $('#del-confirm').addEventListener('click', async () => {
    closeOverlay(); busy(true, 'N ap efase kou a...');
    try {
      await api('/admin/courses/' + encodeURIComponent(id), { method: 'DELETE' });
      toast('Kou a efase.');
      if (String(manageCourseId) === String(id)) { manageCourseId = null; $('#admin-manage').classList.add('hidden'); }
      await loadCourses();
    } catch (e) { toast(creoleError(e)); }
    finally { busy(false); }
  });
}

/* ---------- jere yon kou (leson, devwa, egzamen, elèv) ---------- */
async function openManage(id) {
  manageCourseId = id;
  manageSessions = [];
  editingSessionId = null;
  const c = courses.find(x => String(x.id) === String(id)) || {};
  const zone = $('#admin-manage');
  zone.classList.remove('hidden');
  $('#admin-tab-courses').classList.add('hidden');
  $('#admin-tab-payments').classList.add('hidden');
  zone.innerHTML = `
    <button class="btn ghost back-btn" id="manage-back">← Retounen nan kou yo</button>
    <h3>Jere : ${esc(c.title || '')}</h3>
    <div class="card"><h3>📚 Sesyon kou a (Session 1, Session 2...)</h3>
      <p class="muted">Chak sesyon gen videyo, dokiman, devwa ak egzamen pa l.
        Egzamen final la ale nan dènye sesyon an ; sètifika a vini apre l.</p>
      <label>Tit sesyon an (opsyonèl)<input id="session-title" placeholder="Egzanp : Entwodiksyon"></label>
      <div class="row">
        <button class="btn primary" id="session-save">Kreye sesyon an</button>
        <button class="btn hidden" id="session-cancel">Anile</button>
      </div>
      <div id="manage-sessions"><p class="muted">N ap chaje sesyon yo...</p></div></div>
    <div class="card"><h3>🎬 Ajoute yon videyo oswa plizyè videyo (soti nan galri telefòn ou)</h3>
      <label>Sesyon an<select id="lesson-video-session" class="session-select"></select></label>
      <label>Tit leson an<input id="lesson-video-title" placeholder="Egzanp : Leson (si w chwazi plizyè videyo, nimewo ap ajoute : Leson 1, Leson 2...)"></label>
      <label>Videyo yo — ou ka chwazi plizyè an menm tan<input id="lesson-video-file" type="file" accept="video/*" multiple></label>
      <p class="muted">Si w chwazi plizyè videyo, yo ap monte youn apre lòt, ak pwogrè chak videyo.</p>
      <progress id="lesson-video-progress" class="hidden" max="100" value="0"></progress>
      <p id="lesson-video-status" class="upload-status"></p>
      <button class="btn primary" id="lesson-video-add">Voye videyo yo</button></div>
    <div class="card"><h3>📄 Ajoute yon dokiman (soti nan telefòn ou)</h3>
      <label>Sesyon an<select id="lesson-doc-session" class="session-select"></select></label>
      <label>Tit dokiman an<input id="lesson-doc-title" placeholder="Egzanp : Sipò kou — Chapit 1"></label>
      <label>Dokiman an (PDF, imaj...)<input id="lesson-doc-file" type="file" accept=".pdf,image/*,.doc,.docx,.ppt,.pptx"></label>
      <progress id="lesson-doc-progress" class="hidden" max="100" value="0"></progress>
      <p id="lesson-doc-status" class="upload-status"></p>
      <button class="btn primary" id="lesson-doc-add">Voye dokiman an</button></div>
    <div class="card"><h3>Leson ki deja nan kou a (pa sesyon)</h3><div id="manage-lessons"><p class="muted">N ap chaje...</p></div></div>
    <div class="card" id="builder-devoir"></div>
    <div class="card" id="builder-exam"></div>
    <div class="card"><h3>🎓 Elèv kou a (peman + nòt)</h3><div id="manage-students"><p class="muted">N ap chaje...</p></div></div>`;
  $('#manage-back').addEventListener('click', closeManage);
  $('#session-save').addEventListener('click', saveSession);
  $('#session-cancel').addEventListener('click', resetSessionForm);
  $('#lesson-video-add').addEventListener('click', () => addLesson('video'));
  $('#lesson-doc-add').addEventListener('click', () => addLesson('document'));
  renderQuestionBuilder('devoir', '📝 Kreye / modifye devwa a');
  renderQuestionBuilder('exam', '🏆 Kreye / modifye egzamen final la');
  window.scrollTo(0, 0);
  loadManageCourse(id); loadManageStudents(id);
}
function closeManage() {
  manageCourseId = null;
  manageSessions = [];
  editingSessionId = null;
  const manage = $('#admin-manage'); if (manage) manage.classList.add('hidden');
  const coursesTab = $('#admin-tab-courses'); if (coursesTab) coursesTab.classList.remove('hidden');
}
/* Chaje detay kou a (sesyon + leson + devwa/egzamen) pou panèl admin nan. */
async function loadManageCourse(id, preferredSelects) {
  try {
    const data = await api('/courses/' + encodeURIComponent(id));
    const course = data.course || data;
    manageSessions = normalizeSessions(data.sessions || course.sessions,
      data.lessons || course.lessons || [], data.assessments || course.assessments || []);
    renderManageSessions(preferredSelects);
    renderManageLessonsGrouped();
  } catch (e) {
    const msg = '<p class="muted">' + esc(creoleError(e)) + '</p>';
    const s = $('#manage-sessions'), l = $('#manage-lessons');
    if (s) s.innerHTML = msg;
    if (l) l.innerHTML = msg;
  }
}
const realSessions = () => manageSessions.filter(s => !s.isFallback);
/* Mete lis sesyon an nan tout select « Sesyon an » (videyo/dokiman/devwa/egzamen),
   san efase chwa admin nan te deja fè a. Egzamen an chwazi dènye sesyon an pa defo. */
function updateSessionSelects(preferred) {
  const real = realSessions();
  $$('.session-select').forEach(sel => {
    const want = (preferred && preferred[sel.id]) ?? sel.value;
    sel.innerHTML = real.length
      ? real.map((s, i) => `<option value="${esc(s.id)}">${esc(sessionLabel(s, i))}</option>`).join('')
      : '<option value="">Session 1 (poko gen sesyon kreye)</option>';
    if (want && real.some(s => String(s.id) === String(want))) sel.value = String(want);
    else if (sel.dataset.prefer === 'last' && real.length) sel.value = String(real[real.length - 1].id);
  });
}
function selectedSessionId(selectId) {
  const el = document.getElementById(selectId);
  if (!el || !el.value) return null;
  const s = manageSessions.find(x => String(x.id) === String(el.value));
  return s ? s.id : el.value;
}
function renderManageSessions(preferredSelects) {
  const zone = $('#manage-sessions'); if (!zone) return;
  const real = realSessions();
  if (!real.length) {
    zone.innerHTML = '<p class="muted">Poko gen sesyon kreye nan kou sa a. Kontni ki la deja a parèt anba Session 1. Kreye premye sesyon an anwo a.</p>';
  } else {
    zone.innerHTML = real.map((s, i) => {
      const kinds = s.assignments.map(a => a.kind === 'exam' ? 'egzamen' : 'devwa').join(', ');
      return `<div class="admin-session-row">
        <span><b>${esc(sessionLabel(s, i))}</b><br>
          <span class="muted">${s.lessons.length} leson${kinds ? ' • ' + esc(kinds) : ''}</span></span>
        <span class="session-actions">
          <button class="btn small" data-session-up="${esc(s.id)}" ${i === 0 ? 'disabled' : ''} aria-label="Monte sesyon an">⬆ Monte</button>
          <button class="btn small" data-session-down="${esc(s.id)}" ${i === real.length - 1 ? 'disabled' : ''} aria-label="Desann sesyon an">⬇ Desann</button>
          <button class="btn small" data-session-edit="${esc(s.id)}">Modifye</button>
          <button class="btn small danger" data-session-delete="${esc(s.id)}">Efase</button>
        </span></div>`;
    }).join('');
    zone.querySelectorAll('[data-session-up]').forEach(b =>
      b.addEventListener('click', () => moveSession(b.dataset.sessionUp, -1)));
    zone.querySelectorAll('[data-session-down]').forEach(b =>
      b.addEventListener('click', () => moveSession(b.dataset.sessionDown, 1)));
    zone.querySelectorAll('[data-session-edit]').forEach(b =>
      b.addEventListener('click', () => editSession(b.dataset.sessionEdit)));
    zone.querySelectorAll('[data-session-delete]').forEach(b =>
      b.addEventListener('click', () => deleteSession(b.dataset.sessionDelete)));
  }
  updateSessionSelects(preferredSelects);
}
function renderManageLessonsGrouped() {
  const zone = $('#manage-lessons'); if (!zone) return;
  zone.innerHTML = manageSessions.map((s, si) => `
    <h4 class="session-group-title">${esc(sessionLabel(s, si))}</h4>
    ${s.lessons.length ? s.lessons.map(l => `
      <div class="admin-lesson-row">
        <span>${l.kind === 'document' ? '📄' : l.kind === 'text' ? '📝' : '🎬'} ${esc(l.title || '')}</span>
        ${l.id != null ? `<button class="btn small danger" data-delete-lesson="${esc(l.id)}">🗑 Efase</button>` : ''}
      </div>`).join('') : '<p class="muted">Poko gen leson nan sesyon sa a.</p>'}
    ${s.assignments.map(a => `
      <div class="admin-lesson-row"><span>${a.kind === 'exam' ? '🏆 Egzamen final' : '📝 Devwa'}${a.title ? ' — ' + esc(a.title) : ''}</span></div>`).join('')}
  `).join('');
  zone.querySelectorAll('[data-delete-lesson]').forEach(b =>
    b.addEventListener('click', () => deleteLesson(b.dataset.deleteLesson)));
}
/* Konfimasyon an kreyòl anvan yon efasman (sesyon, videyo, dokiman). */
function confirmOverlay(title, bodyHtml, confirmLabel, onConfirm) {
  openOverlay(`<h3>${esc(title)}</h3><p>${bodyHtml}</p>
    <div class="row"><button class="btn" id="confirm-cancel">Non, kenbe l</button>
    <button class="btn danger" id="confirm-ok">${esc(confirmLabel)}</button></div>`);
  $('#confirm-cancel').addEventListener('click', closeOverlay);
  $('#confirm-ok').addEventListener('click', async () => { closeOverlay(); await onConfirm(); });
}
function resetSessionForm() {
  editingSessionId = null;
  const title = $('#session-title'); if (title) title.value = '';
  const save = $('#session-save'); if (save) save.textContent = 'Kreye sesyon an';
  const cancel = $('#session-cancel'); if (cancel) cancel.classList.add('hidden');
}
function editSession(id) {
  const s = manageSessions.find(x => String(x.id) === String(id)); if (!s) return;
  editingSessionId = s.id;
  $('#session-title').value = s.title || '';
  $('#session-save').textContent = 'Sove sesyon an';
  $('#session-cancel').classList.remove('hidden');
  $('#session-title').scrollIntoView({ behavior: 'smooth' });
}
async function saveSession() {
  const title = $('#session-title').value.trim();
  const editing = editingSessionId;
  busy(true, editing ? 'N ap sove sesyon an...' : 'N ap kreye sesyon an...');
  try {
    if (editing) {
      await api('/admin/sessions/' + encodeURIComponent(editing), { method: 'PATCH', body: { title } });
      toast('Sesyon an modifye ✅');
    } else {
      const n = realSessions().length + 1;
      await api(`/admin/courses/${encodeURIComponent(manageCourseId)}/sessions`,
        { method: 'POST', body: { title, number: n, sortOrder: n } });
      toast('Sesyon an kreye ✅');
    }
    resetSessionForm();
    await loadManageCourse(manageCourseId);
    if (!editing) {
      // Nouvo sesyon an vin sesyon pa defo pou videyo/dokiman yo.
      const real = realSessions();
      if (real.length) updateSessionSelects({
        'lesson-video-session': real[real.length - 1].id,
        'lesson-doc-session': real[real.length - 1].id
      });
    }
  } catch (e) { toast(creoleError(e)); }
  finally { busy(false); }
}
function deleteSession(id) {
  const idx = manageSessions.findIndex(x => String(x.id) === String(id));
  const s = manageSessions[idx]; if (!s) return;
  confirmOverlay('Efase sesyon an ?',
    `Ou vle efase <b>${esc(sessionLabel(s, idx))}</b> ? Aksyon sa a pa ka defèt.`,
    'Wi, efase l', async () => {
      busy(true, 'N ap efase sesyon an...');
      try {
        await api('/admin/sessions/' + encodeURIComponent(id), { method: 'DELETE' });
        toast('Sesyon an efase.');
        if (String(editingSessionId) === String(id)) resetSessionForm();
        await loadManageCourse(manageCourseId);
      } catch (e) { toast(creoleError(e)); }
      finally { busy(false); }
    });
}
async function moveSession(id, dir) {
  const real = realSessions();
  const idx = real.findIndex(x => String(x.id) === String(id));
  const target = idx + dir;
  if (idx < 0 || target < 0 || target >= real.length) return;
  [real[idx], real[target]] = [real[target], real[idx]];
  real.forEach((s, i) => { s.number = i + 1; s.sortOrder = i + 1; });
  manageSessions = real;
  renderManageSessions();
  renderManageLessonsGrouped();
  const ids = real.map(s => s.id);
  try {
    try {
      await api(`/admin/courses/${encodeURIComponent(manageCourseId)}/sessions/reorder`,
        { method: 'POST', body: { ids } });
    } catch (e) {
      if (!/404|not.?found|pa jwenn/i.test(String((e && e.message) || e))) throw e;
      await api('/admin/sessions/reorder', { method: 'POST', body: { ids } });
    }
    toast('Lòd sesyon yo chanje ✅');
    await loadManageCourse(manageCourseId);
  } catch (e) {
    toast(creoleError(e));
    await loadManageCourse(manageCourseId);
  }
}
function deleteLesson(id) {
  let lesson = null, session = null, sessionIdx = 0;
  manageSessions.forEach((s, si) => s.lessons.forEach(l => {
    if (String(l.id) === String(id)) { lesson = l; session = s; sessionIdx = si; }
  }));
  const label = lesson && lesson.kind === 'document' ? 'dokiman'
    : lesson && lesson.kind === 'text' ? 'leson' : 'videyo';
  confirmOverlay(`Efase ${label} a ?`,
    `Ou vle efase ${label} <b>${esc(lesson ? lesson.title || '' : '')}</b>${session ? ' nan <b>' + esc(sessionLabel(session, sessionIdx)) + '</b>' : ''} ? Aksyon sa a pa ka defèt.`,
    'Wi, efase l', async () => {
      busy(true, `N ap efase ${label} a...`);
      try {
        await api('/admin/lessons/' + encodeURIComponent(id), { method: 'DELETE' });
        toast(label === 'videyo' ? 'Videyo a efase.' : label === 'dokiman' ? 'Dokiman an efase.' : 'Leson an efase.');
        await loadManageCourse(manageCourseId);
      } catch (e) { toast(creoleError(e)); }
      finally { busy(false); }
    });
}
/* Ajoute leson : videyo yo ka plizyè, yo monte youn apre lòt (sequential)
   ak pwogrè chak fichye + pwogrè total la. sessionId = sesyon admin nan chwazi a. */
async function addLesson(type) {
  const isVideo = type === 'video';
  const titleEl = $(isVideo ? '#lesson-video-title' : '#lesson-doc-title');
  const fileEl = $(isVideo ? '#lesson-video-file' : '#lesson-doc-file');
  const bar = $(isVideo ? '#lesson-video-progress' : '#lesson-doc-progress');
  const statusEl = $(isVideo ? '#lesson-video-status' : '#lesson-doc-status');
  const btn = $(isVideo ? '#lesson-video-add' : '#lesson-doc-add');
  const sessionId = selectedSessionId(isVideo ? 'lesson-video-session' : 'lesson-doc-session');
  const files = [...fileEl.files];
  if (!files.length) return toast(isVideo ? 'Chwazi omwen yon videyo nan galri ou anvan.' : 'Chwazi yon dokiman anvan.');
  btn.disabled = true;
  bar.classList.remove('hidden'); bar.value = 0;
  let okCount = 0;
  const failures = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const typed = titleEl.value.trim();
    const base = file.name.replace(/\.[^.]+$/, '');
    const title = files.length > 1 ? (typed ? typed + ' ' + (i + 1) : base) : (typed || base);
    const setProgress = p => {
      bar.value = Math.round(((i + p / 100) / files.length) * 100);
      if (statusEl) statusEl.textContent = files.length > 1
        ? `Videyo ${i + 1} sou ${files.length} : ${file.name} — ${p}%`
        : `${file.name} — ${p}%`;
    };
    try {
      setProgress(0);
      const base64 = await fileToBase64(file, setProgress);
      await apiUpload(`/admin/courses/${encodeURIComponent(manageCourseId)}/lessons`,
        { title, kind: type, sessionId: sessionId != null ? sessionId : undefined,
          base64, mime: file.type || (isVideo ? 'video/mp4' : 'application/pdf'), filename: file.name },
        p => setProgress(50 + Math.round(p / 2)));
      setProgress(100);
      okCount++;
    } catch (e) { failures.push(file.name); }
  }
  btn.disabled = false;
  if (okCount) {
    toast(isVideo
      ? (files.length > 1 ? okCount + ' videyo ajoute nan kou a 🎬' : 'Videyo a ajoute nan kou a 🎬')
      : 'Dokiman an ajoute nan kou a 📄');
    titleEl.value = ''; fileEl.value = '';
    if (statusEl) statusEl.textContent = '';
    loadManageCourse(manageCourseId);
  }
  if (failures.length)
    toast('Gen ' + failures.length + ' fichye ki pa monte : ' + failures.join(', ') + '. Reeseye yo.');
}
async function loadManageStudents(id) {
  const zone = $('#manage-students'); if (!zone) return;
  try {
    // Sèvè a : students = [{student:{name,phone,email}, paymentStatus, enrolled,
    // amountHtg, submissions:[{assessmentId,score,maxScore,percent,passed}], certificate}]
    // /submissions bay kind (devoir/exam) pou chak nòt.
    const [data, subsData] = await Promise.all([
      api(`/admin/courses/${encodeURIComponent(id)}/students`),
      api(`/admin/courses/${encodeURIComponent(id)}/submissions`).catch(() => ({ submissions: [] }))
    ]);
    const kindBySubmission = {};
    (subsData.submissions || []).forEach(x => { kindBySubmission[x.id] = x.kind; });
    const students = data.students || [];
    zone.innerHTML = students.length ? students.map(entry => {
      const st = statusInfo(entry);
      const who = entry.student || {};
      const scores = (entry.submissions || []).map(sub =>
        (kindBySubmission[sub.id] === 'exam' ? 'Egzamen' : kindBySubmission[sub.id] === 'devoir' ? 'Devwa' : 'Nòt') +
        ' : ' + sub.score + '/' + sub.maxScore + ' (' + sub.percent + '%)').join(' • ');
      const cert = entry.certificate ? ' • 🎓 ' + entry.certificate.code : '';
      return `<div class="student-row"><span><b>${esc(who.name || who.email || '')}</b>
        <br><span class="muted">${esc(who.email || '')}${who.phone ? ' • ' + esc(who.phone) : ''}${scores ? '<br>' + esc(scores) : ''}${esc(cert)}</span></span>
        <span class="status ${st.key}">${st.label}</span></div>`;
    }).join('') : '<p class="muted">Poko gen elèv nan kou sa a.</p>';
  } catch (e) { zone.innerHTML = '<p class="muted">' + esc(creoleError(e)) + '</p>'; }
}

/* ---------- konstriktè kesyon (devwa / egzamen) ---------- */
function renderQuestionBuilder(kind, heading) {
  const zone = $('#builder-' + kind); if (!zone) return;
  zone.innerHTML = `<h3>${heading}</h3>
    <label>Sesyon an<select id="${kind}-session" class="session-select" ${kind === 'exam' ? 'data-prefer="last"' : ''}></select></label>
    <label>Tit<input id="${kind}-title" placeholder="${kind === 'devoir' ? 'Egzanp : Devwa chapit 1' : 'Egzanp : Egzamen final'}"></label>
    <div id="${kind}-questions"></div>
    <button class="btn" id="${kind}-add-q">➕ Ajoute yon kesyon</button>
    <p id="${kind}-builder-error" class="error hidden"></p>
    <button class="btn gold big" id="${kind}-save">Sove ${kind === 'devoir' ? 'devwa a' : 'egzamen an'}</button>`;
  addQuestionRow(kind);
  $('#' + kind + '-add-q').addEventListener('click', () => addQuestionRow(kind));
  $('#' + kind + '-save').addEventListener('click', () => saveAssessment(kind));
}
function addQuestionRow(kind) {
  const wrap = $('#' + kind + '-questions');
  const row = document.createElement('div');
  row.className = 'q-builder';
  row.innerHTML = `
    <label>Kesyon an<textarea class="q-text-in" rows="2" placeholder="Ekri kesyon an..."></textarea></label>
    <div class="row">
      <label>Kalite<select class="q-type-in">
        <option value="mcq">Chwa miltip (MCQ)</option>
        <option value="text">Repons tèks</option></select></label>
      <label>Pwen<input class="q-points-in" inputmode="decimal" value="1"></label>
    </div>
    <div class="q-mcq">
      <label>Chwa yo (youn pa liy)<textarea class="q-choices-in" rows="4" placeholder="Chwa 1&#10;Chwa 2&#10;Chwa 3&#10;Chwa 4"></textarea></label>
      <label>Nimewo bon repons lan (1 = premye chwa a)<input class="q-correct-in" inputmode="numeric" value="1"></label>
    </div>
    <div class="q-textans hidden">
      <label>Bon repons yo atann nan<input class="q-expected-in" placeholder="Egzanp : Pòtoprens"></label>
    </div>
    <button class="btn small danger q-remove">Retire kesyon sa a</button>`;
  row.querySelector('.q-type-in').addEventListener('change', e => {
    const mcq = e.target.value === 'mcq';
    row.querySelector('.q-mcq').classList.toggle('hidden', !mcq);
    row.querySelector('.q-textans').classList.toggle('hidden', mcq);
  });
  row.querySelector('.q-remove').addEventListener('click', () => row.remove());
  wrap.appendChild(row);
}
async function saveAssessment(kind) {
  const rows = $$('#' + kind + '-questions .q-builder');
  const questions = [];
  for (const row of rows) {
    const text = row.querySelector('.q-text-in').value.trim();
    if (!text) continue;
    const type = row.querySelector('.q-type-in').value;
    const points = Number(row.querySelector('.q-points-in').value) || 1;
    if (type === 'mcq') {
      const choices = row.querySelector('.q-choices-in').value.split('\n').map(s => s.trim()).filter(Boolean);
      const correctIdx = Number(row.querySelector('.q-correct-in').value) - 1;
      if (choices.length < 2) return showError($('#' + kind + '-builder-error'), 'Kesyon « ' + text.slice(0, 40) + ' » dwe gen omwen 2 chwa.');
      if (!(correctIdx >= 0 && correctIdx < choices.length)) return showError($('#' + kind + '-builder-error'), 'Nimewo bon repons lan pa bon pou kesyon « ' + text.slice(0, 40) + ' ».');
      questions.push({ prompt: text, type, options: choices, correctIndex: correctIdx, points });
    } else {
      const expectedAnswer = row.querySelector('.q-expected-in').value.trim();
      if (!expectedAnswer) return showError($('#' + kind + '-builder-error'), 'Ekri bon repons yo atann nan pou kesyon « ' + text.slice(0, 40) + ' ».');
      questions.push({ prompt: text, type, expectedAnswer, points });
    }
  }
  if (!questions.length) return showError($('#' + kind + '-builder-error'), 'Ajoute omwen yon kesyon.');
  showError($('#' + kind + '-builder-error'), '');
  busy(true, 'N ap sove...');
  try {
    await api(`/admin/courses/${encodeURIComponent(manageCourseId)}/assessments`, {
      method: 'POST',
      body: { kind, sessionId: selectedSessionId(kind + '-session') ?? undefined,
        title: $('#' + kind + '-title').value.trim() || (kind === 'exam' ? 'Egzamen final' : 'Devwa'), passPercent: 50, questions }
    });
    toast(kind === 'devoir' ? 'Devwa a sove 📝' : 'Egzamen final la sove 🏆');
    loadManageCourse(manageCourseId);
  } catch (e) { showError($('#' + kind + '-builder-error'), creoleError(e)); }
  finally { busy(false); }
}

/* ---------- peman admin ---------- */
async function loadAdminPayments() {
  const zone = $('#admin-payments');
  zone.innerHTML = '<p class="muted">N ap chaje peman yo...</p>';
  try {
    const data = await api('/admin/payments?status=pending');
    const payments = data.payments || [];
    const badge = $('#admin-pay-badge');
    badge.textContent = payments.length; badge.classList.toggle('hidden', !payments.length);
    zone.innerHTML = payments.length ? payments.map(p => {
      // proofUrl se '/admin/payments/<id>/proof' : li mande otorizasyon, token an pase nan ?token=
      const proof = p.proofUrl ? absUrl(p.proofUrl) + '?token=' + encodeURIComponent(token) : '';
      const who = (p.student && p.student.name) || 'Elèv';
      return `<div class="card payment-card">
        <h3>${esc(who)}</h3>
        <p class="muted">Kou : <b>${esc(p.courseTitle || '')}</b>${p.amountHtg != null ? ' • ' + priceHTG(p.amountHtg) : ''}<br>${esc((p.student && p.student.email) || '')} ${esc((p.student && p.student.phone) || '')}</p>
        ${proof ? `<img class="proof" src="${esc(proof)}" alt="Prèv peman" data-proof="${esc(p.id)}">` : '<p class="muted">Pa gen foto prèv.</p>'}
        <div class="row" style="margin-top:12px">
          <button class="btn primary" data-validate="${esc(p.id)}">✅ Valide</button>
          <button class="btn danger" data-reject="${esc(p.id)}">❌ Rejte</button>
        </div></div>`;
    }).join('') : '<p class="center-msg">Pa gen peman an atant. Tout bagay ajou ✅</p>';
    zone.querySelectorAll('[data-validate]').forEach(b => b.addEventListener('click', () => decidePayment(b.dataset.validate, true)));
    zone.querySelectorAll('[data-reject]').forEach(b => b.addEventListener('click', () => decidePayment(b.dataset.reject, false)));
    zone.querySelectorAll('img.proof').forEach(img => img.addEventListener('click', () =>
      openOverlay('<h3>Prèv peman an</h3><img src="' + img.src + '" alt="Prèv peman">')));
  } catch (e) { zone.innerHTML = '<p class="error">' + esc(creoleError(e)) + '</p>'; }
}
async function decidePayment(id, approve) {
  busy(true, approve ? 'N ap valide peman an...' : 'N ap rejte peman an...');
  try {
    await api('/admin/payments/' + encodeURIComponent(id) + '/validate', { method: 'POST', body: { action: approve ? 'approve' : 'reject' } });
    toast(approve ? 'Peman an valide ✅ Elèv la ka antre nan kou a.' : 'Peman an rejte.');
    loadAdminPayments(); loadCourses();
  } catch (e) { toast(creoleError(e)); }
  finally { busy(false); }
}

/* ================= PWOFL / PARAMÈT ================= */
function renderProfile() {
  ensureAdminNav();
  const u = normalizeSessionUser((me && me.user) || {});
  const identityMissing = !u.phone || !u.email;
  // 1.0.13: profile identity is mandatory from /me. Never render a blank
  // identity card (screenshot): show loading/error text and refresh /me.
  if (token && identityMissing && !sessionRefreshPromise && Date.now() - lastSessionRefreshAt > 2000)
    refreshSessionUser('profile-render').then(() => { if (currentPage === 'profile') renderProfile(); })
      .catch(() => { if (currentPage === 'profile') renderProfile(); });
  $('#profile-name').textContent = myName() || (identityMissing ? 'N ap chaje kont ou...' : 'Elèv');
  $('#profile-contact').innerHTML = identityMissing
    ? '<div><strong>N ap chaje idantite kont la...</strong></div>' +
      '<div>Si l pa parèt, peze Admin anba a oswa dekonekte epi rekonekte.</div>'
    : '<div>Telf : <strong>' + esc(u.phone) + '</strong></div>' +
      '<div>Email : <strong>' + esc(u.email) + '</strong></div>';
  $('#profile-role').innerHTML = identityMissing
    ? 'NEVS DIGITAL ACADEMY'
    : (isAdmin() ? '<span class="admin-badge">👑 Admin</span> NEVS DIGITAL ACADEMY' : '🎓 Elèv NEVS DIGITAL ACADEMY');
  const badge = $('#top-admin-badge'); if (badge) badge.classList.toggle('hidden', !isAdmin());
  ensureAdminNav();
  // 'Aktive kont Admin' (created by OTA app.js, no index.html change needed):
  // shown to non-admin sessions; server promotes only canonical owner phone/email.
  let zone = $('#admin-activate-zone');
  if (!zone) {
    zone = document.createElement('div'); zone.id = 'admin-activate-zone'; zone.className = 'card';
    const card = $('#profile-role') && $('#profile-role').closest('.card');
    if (card && card.parentNode) card.parentNode.insertBefore(zone, card.nextSibling);
    else { const page = $('#page-profile'); if (page) page.appendChild(zone); }
  }
  if (isAdmin()) { zone.classList.add('hidden'); zone.innerHTML = ''; }
  else {
    zone.classList.remove('hidden');
    zone.innerHTML = '<h3>👑 Kont Admin</h3>' +
      '<p class="muted">Si kont sa a se kont pwopriyetè a (33257736), peze bouton an pou aktive Admin nan.</p>' +
      '<button type="button" class="btn primary" id="btn-activate-admin">Aktive kont Admin</button>' +
      '<p id="admin-activate-msg" class="error hidden"></p>';
    const btn = $('#btn-activate-admin');
    if (btn) btn.addEventListener('click', activateAdmin);
  }
  const settingsServer = $('#settings-server'); if (settingsServer) settingsServer.value = serverUrl();
  const settingsVersion = $('#settings-version'); if (settingsVersion) settingsVersion.textContent = APP_VERSION;
}
let adminOpenPromise = null;
async function activateAdmin() { return openAdminTab(); }
async function openAdminTab() {
  // 1.0.14: open Admin FIRST, synchronously. Previously this awaited /me and
  // activate-admin behind a full-screen busy overlay (up to 45s each), so a
  // slow/sleeping server made the Admin tab look dead while other tabs opened.
  ensureAdminNav(); ensureAdminPage(); ensureAdminStatus();
  try { closeOverlay(); } catch (e) {}
  busy(false);
  const alreadyAdmin = isAdmin();
  setAdminLocked(!alreadyAdmin);
  setAdminOpenStatus(alreadyAdmin
    ? '👑 Panèl Admin louvri. N ap verifye kont la...'
    : '👑 Panèl Admin louvri. N ap verifye si kont sa a se kont Admin nan...', false);
  showPage('admin');
  if (adminOpenPromise) return adminOpenPromise;
  adminOpenPromise = (async () => {
    try {
      if (!token) {
        setAdminLocked(true);
        setAdminOpenStatus('Ou pa konekte. Konekte ak 33257736 / ' + OWNER_ADMIN_EMAIL + ' pou w antre nan Admin.', true);
        toast('Konekte ak kont Admin nan anvan.');
        return;
      }
      await refreshSessionUser('activate', 15000);
      if (!token) {
        setAdminLocked(true);
        setAdminOpenStatus('Ou rete konekte. Sèvè a poko reponn; peze Reeseye Admin nan.', true);
        return;
      }
      const data = await api('/me/activate-admin', { method: 'POST', body: {}, timeoutMs: 15000 });
      applySessionUser(data.user || data, true);
      setAdminLocked(false);
      setAdminOpenStatus('👑 Kont Admin aktive ✅', false);
      setTimeout(() => { if (currentPage === 'admin' && isAdmin()) setAdminOpenStatus('', false); }, 2500);
      toast('👑 Kont Admin aktive ! Byenveni, RICKS.');
      pageHistory = []; showPage('admin', false);
      try { closeManage(); } catch (e) {}
      loadAdminPayments().catch(() => {}); loadCourses().catch(() => {});
    } catch (e) {
      if (e && e.status === 401) {
        // Keep the permanent session; server may be restarting/sleeping.
        setAdminLocked(!(alreadyAdmin || isAdmin()));
        setAdminOpenStatus('Ou rete konekte. Sèvè a poko reponn pou verifikasyon Admin nan; peze Reeseye Admin nan.', true);
        toast('Ou rete konekte. Reeseye Admin nan nan yon ti moman.');
        return;
      }
      let acct = (e && e.data && (e.data.user || e.data.account)) || null;
      if ((!acct || (!acct.phone && !acct.email)) && token) {
        try { await refreshSessionUser('activate-error', 10000); acct = (me && me.user) || acct; } catch (e2) { if (!token) return; }
      }
      acct = acct || {};
      const text = (e && e.status === 403)
        ? 'Kont sa a pa kont Admin nan. Telf kont la : ' + (acct.phone || 'pa parèt') +
          ' • Email kont la : ' + (acct.email || 'pa parèt') +
          '. Dekonekte epi konekte ak 33257736 / ' + OWNER_ADMIN_EMAIL + '.'
        : (alreadyAdmin || isAdmin())
          ? 'Panèl Admin nan louvri, men sèvè a pa reponn pou verifikasyon an. Tcheke entènèt ou epi peze Reeseye.'
          : 'Nou pa ka verifye kont Admin nan kounye a. Sèvè a ka ap dòmi oswa entènèt la fèb. Peze Reeseye Admin nan.';
      setAdminLocked(!(alreadyAdmin || isAdmin()));
      setAdminOpenStatus(text, true);
      const msg = $('#admin-activate-msg');
      if (msg) { msg.textContent = text; msg.classList.remove('hidden'); }
      toast(text);
      // Stay on the Admin page with the visible message/retry: never bounce
      // silently to Akèy/Profil (that was the reported "Admin pa ouvri").
      if (currentPage !== 'admin') showPage('admin', false);
      try { renderProfile(); } catch (e3) {}
      const msg2 = $('#admin-activate-msg');
      if (msg2) { msg2.textContent = text; msg2.classList.remove('hidden'); }
    } finally { busy(false); adminOpenPromise = null; }
  })();
  return adminOpenPromise;
}
async function checkUpdate() {
  const msg = $('#settings-update-msg');
  msg.textContent = 'N ap tcheke mise à jour anndan app la...';
  const r = await otaCheck(true);
  if (r === 'downloaded' || r === 'pending') msg.textContent = 'Mise à jour telechaje ✅ App la ap relanse, ou pa bezwen reenstale.';
  else if (r === 'apk') msg.innerHTML = 'Vèsyon ' + esc(otaApkInfo.version) + ' mande yon nouvo APK (chanjman natif sèlman).' +
    (otaApkInfo.apkUrl ? ' <a href="' + esc(otaApkInfo.apkUrl) + '">Telechaje APK a</a>' : '');
  else if (r === 'current') msg.textContent = 'Ou gen dènye vèsyon an (' + APP_VERSION + ') ✅';
  else msg.textContent = 'Nou pa ka tcheke mise à jour la kounye a (sèvè a pa reponn).';
}
async function logout() {
  busy(true, 'N ap dekonekte...');
  try { await api('/auth/logout', { method: 'POST', body: {} }); } catch (e) { /* dekonekte lokal kanmenm */ }
  busy(false);
  clearSession(); courses = []; currentCourse = null; pageHistory = [];
  showAuth('login');
  toast('Ou dekonekte. A byento 👋');
}
function deleteAccount() {
  openOverlay(`<h3>Efase kont ou ?</h3>
    <p>Si w efase kont ou, w ap pèdi aksè nan kou w yo ak sètifika w yo. Aksyon sa a pa ka defèt.</p>
    <div class="row"><button class="btn" id="delacc-cancel">Non, kenbe kont mwen</button>
    <button class="btn danger" id="delacc-confirm">Wi, efase l</button></div>`);
  $('#delacc-cancel').addEventListener('click', closeOverlay);
  $('#delacc-confirm').addEventListener('click', async () => {
    closeOverlay(); busy(true, 'N ap efase kont la...');
    try {
      await api('/me', { method: 'DELETE' });
      clearSession(); showAuth('register');
      toast('Kont ou efase.');
    } catch (e) { toast(creoleError(e, 'Sèvè a poko pèmèt efase kont nan app la. Kontakte admin nan.')); }
    finally { busy(false); }
  });
}

/* ================= DEMARAJ ================= */
function applySessionUser(user, serverIsAdmin) {
  const u = normalizeSessionUser(user || {});
  if (serverIsAdmin) { u.isAdmin = true; u.role = 'admin'; }
  me = { user: u, isAdmin: !!u.isAdmin };
  try { localStorage.setItem(LS.user, JSON.stringify(u)); } catch (e) {}
  persistSessionBackup(u);
  const topStudent = $('#top-student'); if (topStudent) topStudent.textContent = myName();
  ensureAdminNav();
  const badge = $('#top-admin-badge'); if (badge) badge.classList.toggle('hidden', !isAdmin());
  renderProfile();
  return me;
}
/* [session-refresh-start] */
// 1.0.13: the cached user can be empty/stale (profile showed Elèv,
// Telf — / Email — and activate-admin answered from that empty cache).
// refreshSessionUser ALWAYS GETs /me with the token and REPLACES the
// session user with the server identity. 1.0.15: 401/network NEVER clears
// the permanent session or returns to login; only explicit logout does.
let sessionRefreshPromise = null, lastSessionRefreshAt = 0;
async function refreshSessionUser(reason, timeoutMs) {
  if (!token) return null;
  if (sessionRefreshPromise) return sessionRefreshPromise;
  lastSessionRefreshAt = Date.now();
  sessionRefreshPromise = (async () => {
    try {
      const data = await api('/me', { timeoutMs: timeoutMs || 45000 });
      const serverUser = data.user || data;
      // Replace, don't merge with the empty cache; top-level phone/email/
      // role from the server win if user object is partial.
      const merged = { ...serverUser,
        phone: serverUser.phone || data.phone, email: serverUser.email || data.email,
        role: serverUser.role || data.role };
      applySessionUser(merged, !!(data.isAdmin || serverUser.isAdmin));
      // Long-lived refresh: rotate at most once/day. Server keeps the old
      // token valid too, so a lost refresh response can never log anyone out.
      const lastRefresh = Number(localStorage.getItem(LS.sessionRefreshAt) || 0);
      if (Date.now() - lastRefresh > 24 * 60 * 60 * 1000) {
        try {
          const refreshed = await api('/auth/refresh', { method: 'POST', body: {}, timeoutMs: timeoutMs || 45000 });
          if (refreshed && refreshed.token) {
            saveSession(refreshed.token, refreshed.user || merged);
            localStorage.setItem(LS.sessionRefreshAt, String(Date.now()));
            applySessionUser(refreshed.user || merged, !!(refreshed.isAdmin || data.isAdmin));
          }
        } catch (e2) { /* keep current permanent token */ }
      }
      return me;
    } catch (e) {
      if (e && e.status === 401) {
        // Permanent session: do not clear, do not show login. Keep cached
        // identity in the app and retry on next open/Admin/profile.
        persistSessionBackup();
        return me;
      }
      throw e;
    } finally { sessionRefreshPromise = null; }
  })();
  return sessionRefreshPromise;
}
/* [session-refresh-end] */
async function enterApp() {
  ensureAdminNav();
  $('#screen-auth').classList.add('hidden');
  $('#screen-app').classList.remove('hidden');
  document.documentElement.classList.add('has-session');
  // Show the cached owner session immediately (Admin tab + badge), then
  // ALWAYS refresh /me and replace it (empty cache -> real identity).
  let cached = null; try { cached = JSON.parse(localStorage.getItem(LS.user) || 'null'); } catch (err) {}
  if (cached) applySessionUser(cached);
  pageHistory = [];
  if (cached) showPage(landingPageForUser(cached), false);
  try {
    await refreshSessionUser('boot');
  } catch (e) {
    if (!cached) applySessionUser({});
    if (token) toast('Ou rete konekte. Sèvè a pa reponn kounye a; n ap reeseye.');
  }
  if (!token) return; // no saved session at all
  renderProfile();
  pageHistory = [];
  showPage(landingPageForUser(me && me.user), false);
  try { await loadCourses(); } catch (e) { /* mesaj deja montre */ }
  if (isAdmin()) { closeManage(); loadAdminPayments().catch(() => {}); otaCheck(true); }
}

/* Branche bouton yo yon fason solid (1.0.7).
   Kòz bug la : loader OTA a chaje app.js an reta (script dinamik / eval
   apre IndexedDB), kidonk DOMContentLoaded te ka deja pase anvan app.js
   kouri — bouton Enskri / « Mwen gen kont deja » yo pa t janm branche.
   Kounye a : boot() kouri touswit si DOM la pare, sinon sou
   DOMContentLoaded, ak yon delegasyon klik sou document kòm sekou. */
let uiBound = false, appBooted = false;
function on(el, ev, fn) {
  if (!el || el.dataset['bound_' + ev]) return;
  el.dataset['bound_' + ev] = '1';
  el.addEventListener(ev, fn);
}
function handleAuthClick(id) {
  if (id === 'auth-toggle') toggleAuthMode();
  else if (id === 'auth-submit') submitAuth();
  else if (id === 'auth-verify') verifyCode();
  else if (id === 'auth-resend') resendCode();
  else if (id === 'auth-update') checkAuthUpdate();
  else if (id === 'auth-back') {
    pendingAuth = null; try { localStorage.removeItem(LS.pending); } catch (e) {}
    showAuthForm();
  } else return false;
  return true;
}
function bindUI() {
  ensureAuthUpdateButton();
  if (uiBound) return;
  uiBound = true;
  // Sekou : delegasyon sou document (capture) pou bouton auth yo, menm si
  // branche dirèk la ta rate. preventDefault evite doub aksyon.
  document.addEventListener('click', e => {
    const adminNav = e.target && e.target.closest ? e.target.closest('#nav-admin,#admin-open-retry') : null;
    if (adminNav) {
      e.preventDefault(); e.stopPropagation();
      ensureAdminNav();
      openAdminTab();
      return;
    }
    const t = e.target && e.target.closest ? e.target.closest('#auth-toggle,#auth-submit,#auth-verify,#auth-resend,#auth-back,#auth-update') : null;
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    handleAuthClick(t.id);
  }, true);
  on($('#auth-code-input'), 'keydown', e => { if (e.key === 'Enter') verifyCode(); });
  ensureAdminNav(); ensureAdminPage(); ensureAdminStatus();
  $$('#bottom-nav button').forEach(b => on(b, 'click', () => {
    const page = b.dataset.nav;
    if (page === 'admin') { openAdminTab(); return; }
    showPage(page);
  }));
  on($('#course-back'), 'click', goBackPage);
  on($('#btn-refresh'), 'click', async () => {
    busy(true, 'N ap aktyalize...');
    try { await loadCourses(); if (currentPage === 'course' && currentCourse) await openCourse(currentCourse.id); toast('Aktyalize ✅'); }
    catch (e) { toast(creoleError(e)); }
    finally { busy(false); }
  });
  $$('.admin-tabs button').forEach(b => on(b, 'click', () => {
    $$('.admin-tabs button').forEach(x => x.classList.toggle('active', x === b));
    const tab = b.dataset.adminTab;
    const manage = $('#admin-manage'); if (manage) manage.classList.add('hidden');
    const coursesTab = $('#admin-tab-courses'); if (coursesTab) coursesTab.classList.toggle('hidden', tab !== 'courses');
    const paymentsTab = $('#admin-tab-payments'); if (paymentsTab) paymentsTab.classList.toggle('hidden', tab !== 'payments');
    if (tab === 'payments') loadAdminPayments();
  }));
  on($('#admin-course-save'), 'click', saveCourse);
  on($('#admin-course-cancel'), 'click', resetCourseForm);
  on($('#settings-save-server'), 'click', () => {
    const v = $('#settings-server').value.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(v)) return toast('Ekri yon adrès sèvè ki valab (https://...).');
    localStorage.setItem(LS.server, v); toast('Sèvè a sove ✅');
  });
  on($('#settings-reset-server'), 'click', () => {
    localStorage.removeItem(LS.server); $('#settings-server').value = DEFAULT_SERVER_URL;
    toast('Sèvè pa defo a remèt ✅');
  });
  on($('#settings-update'), 'click', checkUpdate);
  on($('#btn-logout'), 'click', logout);
  on($('#btn-delete-account'), 'click', deleteAccount);
  on($('#overlay-close'), 'click', closeOverlay);
  on($('#overlay'), 'click', e => { if (e.target.id === 'overlay') closeOverlay(); });
  document.addEventListener('contextmenu', e => {
    if (e.target.closest && e.target.closest('video')) e.preventDefault();
  });
}

function bootApp() {
  if (appBooted) return;
  if (!document.getElementById('auth-submit')) return; // DOM poko pare
  appBooted = true;
  ensureAdminNav(); ensureAdminPage(); ensureAdminStatus();
  try { bindUI(); } catch (e) { uiBound = false; try { bindUI(); } catch (e2) {} }
  try { setupBackButton(); } catch (e) {}
  // Overlay/busy pa dwe janm bloke ekran auth la lè app la louvri.
  try { closeOverlay(); busy(false); } catch (e) {}
  setTimeout(() => otaCheck(false), 1200); // tcheke mise à jour lè app la louvri
  if (token) enterApp();       // sesyon pèmanan : admin -> Admin, elèv -> Akèy
  else {
    showAuth(pendingAuth ? pendingAuth.mode : 'register');
    restoreSessionBackup().then(restored => { if (restored && token) enterApp(); }).catch(() => {});
  }
}
/* [boot-start] */
if (document.readyState === 'loading' && !document.getElementById('auth-submit')) {
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp(); // DOM deja pare (ka OTA / script an reta) : pa tann DOMContentLoaded
}
window.addEventListener('load', bootApp);
/* [boot-end] */
