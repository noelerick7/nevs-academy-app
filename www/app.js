'use strict';
/* NEVS DIGITAL ACADEMY v1.0.57 — lekòl anliy (Capacitor Android + web).
   Enskripsyon/koneksyon ak kòd email, kou videyo/dokiman, peman NatCash
   ak prèv foto, devwa, egzamen final, sètifika, panèl admin. UI an kreyòl. */
const APP_VERSION = '1.0.57';
const DEFAULT_SERVER_URL = 'https://nevs-academy-server-production.up.railway.app';
/* 1.0.56: sèvè a deplase sou Railway (Render sispann). */
try { if ((localStorage.getItem('nevsacademy_server')||'').replace(/\/+$/,'') === 'https://nevs-academy-server.onrender.com') localStorage.setItem('nevsacademy_server', DEFAULT_SERVER_URL); } catch (e) {}
const LS = { token: 'nevsacademy_token', user: 'nevsacademy_user', server: 'nevsacademy_server', pending: 'nevsacademy_pending_auth', tokenBackup: 'nevsacademy_token_backup', tokenHistory: 'nevsacademy_token_history', userBackup: 'nevsacademy_user_backup', sessionSavedAt: 'nevsacademy_session_saved_at', sessionRefreshAt: 'nevsacademy_session_refresh_at' };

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
  // 1.0.34: ONLY 33257736 / +50933257736 or the owner email is Admin.
  // A cached/stale role:'admin' or isAdmin:true on any other account is
  // ignored, so students never see the Admin tab/button/panel.
  if (canonPhone(u.phone) === OWNER_ADMIN_PHONE || canonEmail(u.email) === OWNER_ADMIN_EMAIL) {
    u.isAdmin = true; u.role = 'admin';
  } else { u.isAdmin = false; if (u.role === 'admin') u.role = 'student'; }
  return u;
}
const isAdmin = () => !!(me && normalizeSessionUser(me.user).isAdmin);
// 33257736 (admin) always lands directly on Admin; students land on Akèy.
function landingPageForUser(user) { return normalizeSessionUser(user || {}).isAdmin ? 'admin' : 'home'; }
/* [admin-identity-end] */
/* 1.0.34: Admin tab/panel ONLY for 33257736 / noelerick7@gmail.com.
   Students and no-account sessions never see Admin nav, badge, activate
   button, or panel. The owner logs in normally; Admin then appears. */
function syncAdminVisibility() {
  const admin = isAdmin();
  let nav = $('#nav-admin');
  if (admin && !nav) {
    const bar = $('#bottom-nav');
    if (bar && document.createElement) {
      nav = document.createElement('button');
      nav.type = 'button'; nav.id = 'nav-admin'; nav.dataset.nav = 'admin';
      nav.innerHTML = '<span class="nav-ico">👑</span>Admin';
      const profile = $('#bottom-nav [data-nav="profile"]');
      if (profile && bar.insertBefore) bar.insertBefore(nav, profile);
      else if (bar.appendChild) bar.appendChild(nav);
    }
  }
  if (nav) {
    nav.classList.toggle('hidden', !admin);
    if (admin) { nav.removeAttribute && nav.removeAttribute('hidden'); }
    else if (nav.setAttribute) nav.setAttribute('hidden', '');
    if (nav.style) nav.style.display = admin ? '' : 'none';
    nav.disabled = !admin;
    if (nav.setAttribute) nav.setAttribute('aria-hidden', admin ? 'false' : 'true');
  }
  const badge = $('#top-admin-badge');
  if (badge) badge.classList.toggle('hidden', !admin);
  const zone = $('#admin-activate-zone');
  if (zone) { zone.classList.add('hidden'); zone.innerHTML = ''; if (zone.style) zone.style.display = 'none'; }
  if (!admin) {
    const page = $('#page-admin') || adminPageEl;
    if (page && page.classList) page.classList.add('hidden');
    hideAdminLogin();
  }
  return nav;
}
function ensureAdminNav() { return syncAdminVisibility(); }
/* 1.0.14: OTA app.js may run on an old native index.html. Repair a missing
   Admin page/nav instead of letting showPage() throw or silently bounce
   home. The Admin page opens immediately; server verification happens after
   it is visible, with a loading/error status and retry button on the page. */
let adminPageEl = null, adminStatusEl = null, adminRetryEl = null;
function ensureAdminPage() {
  if (!isAdmin()) {
    const existing = $('#page-admin') || adminPageEl;
    if (existing && existing.classList) existing.classList.add('hidden');
    return existing || null;
  }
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
  if (!isAdmin()) return null;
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

/* 1.0.16: inline Admin login INSIDE the Admin panel. Reported bug: panel
   showed 'Ou pa konekte...' with every control disabled and no way in.
   When not connected / not the owner, a prefilled owner login form appears
   in the panel itself (phone +50933257736 / owner email): send email code,
   enter code, land on Admin unlocked, session permanent (saveSession
   mirrors token+user in localStorage + IndexedDB). The form lives OUTSIDE
   the locked tabs/courses/payments/manage zones, so admin-locked CSS can
   never disable it. Created by app.js so OTA reaches old native shells. */
let adminLoginEl = null, adminLoginMode = 'login', adminLoginBusy = false;
function ensureAdminLogin() {
  if (!isAdmin()) { hideAdminLogin(); return null; }
  const page = ensureAdminPage();
  if (!page) return null;
  let box = $('#admin-login') || adminLoginEl;
  if (!box && document.createElement) {
    box = document.createElement('div');
    box.id = 'admin-login'; box.className = 'card admin-login hidden';
    const title = document.createElement('h3');
    title.textContent = '👑 Konekte kòm Admin';
    const intro = document.createElement('p');
    intro.className = 'muted';
    intro.textContent = 'Ou poko konekte kòm Admin. Telefòn ak email ou deja ekri anba a : peze bouton an, n ap voye yon kòd 6 chif sou email ou, ekri kòd la, epi Panèl Admin nan ap debloke. Sesyon an ap rete konekte pou tout tan.';
    const phoneLabel = document.createElement('label');
    phoneLabel.textContent = 'Nimewo telefòn Admin nan';
    const phone = document.createElement('input');
    phone.id = 'admin-login-phone'; phone.type = 'tel';
    phone.setAttribute && phone.setAttribute('inputmode', 'tel');
    phone.setAttribute && phone.setAttribute('autocomplete', 'tel');
    phone.value = OWNER_ADMIN_PHONE;
    phoneLabel.appendChild && phoneLabel.appendChild(phone);
    const emailLabel = document.createElement('label');
    emailLabel.textContent = 'Email Admin nan';
    const emailInput = document.createElement('input');
    emailInput.id = 'admin-login-email'; emailInput.type = 'email';
    emailInput.setAttribute && emailInput.setAttribute('inputmode', 'email');
    emailInput.setAttribute && emailInput.setAttribute('autocomplete', 'email');
    emailInput.value = OWNER_ADMIN_EMAIL;
    emailLabel.appendChild && emailLabel.appendChild(emailInput);
    const send = document.createElement('button');
    send.type = 'button'; send.id = 'admin-login-send';
    send.className = 'btn gold big';
    send.textContent = '📧 Voye kòd la sou email mwen';
    const codeWrap = document.createElement('div');
    codeWrap.id = 'admin-login-code-wrap'; codeWrap.className = 'hidden';
    const msg = document.createElement('p');
    msg.id = 'admin-login-msg'; msg.className = 'muted';
    const codeLabel = document.createElement('label');
    codeLabel.textContent = 'Kòd 6 chif la (gade email ou)';
    const code = document.createElement('input');
    code.id = 'admin-login-code'; code.className = 'code-input';
    code.setAttribute && code.setAttribute('inputmode', 'numeric');
    code.setAttribute && code.setAttribute('autocomplete', 'one-time-code');
    code.setAttribute && code.setAttribute('maxlength', '6');
    code.setAttribute && code.setAttribute('placeholder', '------');
    codeLabel.appendChild && codeLabel.appendChild(code);
    const verify = document.createElement('button');
    verify.type = 'button'; verify.id = 'admin-login-verify';
    verify.className = 'btn primary big';
    verify.textContent = '👑 Verifye epi antre nan Admin';
    if (codeWrap.appendChild) { codeWrap.appendChild(msg); codeWrap.appendChild(codeLabel); codeWrap.appendChild(verify); }
    const err = document.createElement('p');
    err.id = 'admin-login-error'; err.className = 'error hidden';
    if (box.appendChild) {
      box.appendChild(title); box.appendChild(intro);
      box.appendChild(phoneLabel); box.appendChild(emailLabel);
      box.appendChild(send); box.appendChild(codeWrap); box.appendChild(err);
    }
    const status = ensureAdminStatus();
    if (status && status.parentNode === page && page.insertBefore) page.insertBefore(box, status.nextSibling || null);
    else if (page.appendChild) page.appendChild(box);
  }
  adminLoginEl = box;
  // Prefill owner identity (never overwrite what the person just typed).
  const phoneEl = $('#admin-login-phone'), emailEl = $('#admin-login-email');
  if (phoneEl && !phoneEl.value) phoneEl.value = OWNER_ADMIN_PHONE;
  if (emailEl && !emailEl.value) emailEl.value = OWNER_ADMIN_EMAIL;
  return box;
}
function showAdminLogin() {
  if (!isAdmin()) { hideAdminLogin(); return null; }
  const box = ensureAdminLogin();
  if (box && box.classList) box.classList.remove('hidden');
  return box;
}
function hideAdminLogin() {
  const box = $('#admin-login') || adminLoginEl;
  if (box && box.classList) box.classList.add('hidden');
}
function adminLoginError(text) { showError($('#admin-login-error'), text || ''); }
function readAdminLoginForm() {
  return {
    phone: canonPhone(($('#admin-login-phone') || {}).value || OWNER_ADMIN_PHONE),
    email: canonEmail(($('#admin-login-email') || {}).value || OWNER_ADMIN_EMAIL)
  };
}
async function sendAdminLoginCode() {
  if (adminLoginBusy) return;
  showAdminLogin();
  const f = readAdminLoginForm();
  if (f.phone !== OWNER_ADMIN_PHONE || f.email !== OWNER_ADMIN_EMAIL)
    return adminLoginError('Fòmilè sa a se pou kont Admin nan sèlman : ' + OWNER_ADMIN_PHONE + ' / ' + OWNER_ADMIN_EMAIL + '. Korije yo epi reeseye.');
  adminLoginError('');
  adminLoginBusy = true;
  const send = $('#admin-login-send');
  if (send) { send.disabled = true; send.textContent = '📧 N ap voye kòd la...'; }
  try {
    try {
      await api('/auth/login', { method: 'POST', body: { identifier: f.email, email: f.email, phone: f.phone } });
      adminLoginMode = 'login';
    } catch (e) {
      // Owner account does not exist yet (e.g. after an account reset):
      // registering the owner phone/email creates the Admin account directly.
      if (!/account_not_found/.test(String((e && e.message) || e))) throw e;
      await api('/auth/register', { method: 'POST', body: { nom: 'RICKS', prenom: 'Noel', phone: f.phone, email: f.email } });
      adminLoginMode = 'register';
    }
    const wrap = $('#admin-login-code-wrap');
    if (wrap && wrap.classList) wrap.classList.remove('hidden');
    const msg = $('#admin-login-msg');
    if (msg) msg.textContent = 'Nou voye yon kòd 6 chif sou email ' + f.email + '. Ekri l anba a :';
    if (send) send.textContent = '📧 Voye kòd la ankò';
    const code = $('#admin-login-code'); if (code) { code.value = ''; if (code.focus) code.focus(); }
    toast('Kòd la voye sou email ou 📧');
  } catch (e) { adminLoginError(creoleError(e)); }
  finally {
    adminLoginBusy = false;
    if (send) { send.disabled = false; if (!send.textContent || /N ap voye/.test(send.textContent)) send.textContent = '📧 Voye kòd la sou email mwen'; }
  }
}
async function verifyAdminLoginCode() {
  if (adminLoginBusy) return;
  showAdminLogin();
  const f = readAdminLoginForm();
  const code = String(($('#admin-login-code') || {}).value || '').trim();
  if (!/^\d{6}$/.test(code)) return adminLoginError('Kòd la dwe gen 6 chif. Gade email ou epi ekri l.');
  adminLoginError('');
  adminLoginBusy = true;
  const verify = $('#admin-login-verify');
  if (verify) { verify.disabled = true; verify.textContent = '👑 N ap verifye kòd la...'; }
  try {
    const path = adminLoginMode === 'register' ? '/auth/verify' : '/auth/login/verify';
    const data = await api(path, { method: 'POST', body: { identifier: f.email, email: f.email, phone: f.phone, code } });
    if (!data.token) throw new Error('Sèvè a pa voye sesyon an. Reeseye.');
    // Permanent session: mirrored in localStorage (primary+backup)+IndexedDB.
    saveSession(data.token, data.user || { phone: f.phone, email: f.email, role: 'admin', isAdmin: true });
    persistSessionBackup(data.user);
    applySessionUser(data.user || { phone: f.phone, email: f.email }, true);
    try {
      const act = await api('/me/activate-admin', { method: 'POST', body: {}, timeoutMs: 30000, retryNetwork: true });
      applySessionUser(act.user || act, true);
    } catch (e) { /* owner token already unlocks Admin; activation retries on next open */ }
    hideAdminLogin();
    setAdminLocked(false);
    setAdminOpenStatus('👑 Kont Admin aktive ✅', false);
    setTimeout(() => { if (currentPage === 'admin' && isAdmin()) setAdminOpenStatus('', false); }, 2500);
    const auth = $('#screen-auth'); if (auth) auth.classList.add('hidden');
    const app = $('#screen-app'); if (app) app.classList.remove('hidden');
    document.documentElement.classList.add('has-session');
    pageHistory = []; showPage('admin', false);
    try { closeManage(); } catch (e) {}
    toast('👑 Byenveni, RICKS ! Panèl Admin nan debloke ✅');
    loadCourses().catch(() => {}); loadAdminPayments().catch(() => {});
  } catch (e) { adminLoginError(creoleError(e)); }
  finally {
    adminLoginBusy = false;
    if (verify) { verify.disabled = false; verify.textContent = '👑 Verifye epi antre nan Admin'; }
  }
}
/* [ota-start] */
/* OTA (depi 1.0.6, bundle 1.0.55) : mise à jour anndan app la (san reenstale APK a).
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
function otaDecision(manifest, running, native, bad, pending, badHash) {
  if (!manifest || !validVersion(manifest.version) || !manifest.files) return 'invalid';
  if (manifest.minNativeVersion && !validVersion(manifest.minNativeVersion)) return 'invalid';
  if (compareVersions(manifest.version, running) <= 0) return 'current';
  if (manifest.minNativeVersion && compareVersions(manifest.minNativeVersion, native) > 0) return 'apk';
  if (pending === manifest.version) return 'pending';
  const a = manifest.files['app.js'], c = manifest.files['style.css'];
  if (!a || !c || !a.url || !c.url || !/^[a-f0-9]{64}$/i.test(a.sha256 || '') || !/^[a-f0-9]{64}$/i.test(c.sha256 || '')) return 'invalid';
  if ((a.size && a.size > OTA_MAX_APP_JS) || (c.size && c.size > OTA_MAX_STYLE)) return 'invalid';
  // 1.0.26: yon vèsyon make « bad » pa bloke pou tout tan. Si hash fichye a
  // chanje (bundle korije/repibliye) oswa pa gen hash anrejistre (ansyen
  // anpwazònman lè manifest/fichye pa t matche pandan piblikasyon), reeseye
  // yon fwa; hash tantativ la anrejistre anvan telechajman, kidonk menm
  // bundle ki kraze a pa janm boukle.
  if ((bad || []).includes(manifest.version) && badHash &&
      String(badHash).toLowerCase() === String(a.sha256).toLowerCase()) return 'bad';
  return 'download';
}
/* [ota-end] */
let otaBusy = false, otaLastCheck = 0, otaApkInfo = null, otaLatestVersion = null, otaLastResult = null;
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
// 1.0.26: fetch ak timeout — yon sèvè k ap dòmi pa dwe kite otaBusy kole
// pou tout tan an silans (se sa ki te bloke mizajou a sou 1.0.22).
async function otaFetch(url, ms) {
  if (typeof AbortController === 'undefined') return fetch(url, { cache: 'no-store' });
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms || 25000);
  try { return await fetch(url, { cache: 'no-store', signal: ctl.signal }); }
  finally { clearTimeout(t); }
}
function otaMessage(r) {
  const latest = otaLatestVersion || '?';
  if (r === 'downloaded' || r === 'pending') return 'Mise à jour ' + latest + ' telechaje ✅ App la ap relanse, sesyon ou rete, ou pa bezwen reenstale.';
  if (r === 'current') return 'Ou gen dènye vèsyon an (' + APP_VERSION + ') ✅';
  if (r === 'apk') return 'Nouvo vèsyon ' + latest + ' mande yon nouvo APK (chanjman natif sèlman).';
  if (r === 'busy') return 'Mise à jour la deja ap tcheke... tann yon ti moman.';
  if (r === 'bad') return 'Vèsyon ' + latest + ' la te echwe sou telefòn sa a. N ap tann yon vèsyon korije; ou rete sou ' + APP_VERSION + '.';
  if (r === 'hash-mismatch') return 'Fichye mise à jour ' + latest + ' la pa t rive konplè. Reeseye ak bon entènèt.';
  if (r === 'invalid') return 'Sèvè a voye yon mise à jour ki pa valid. Reeseye pita.';
  if (r === 'retrying') return 'Sèvè a poko reponn (li ka ap reveye). N ap reeseye otomatikman...';
  return 'Nou pa ka tcheke mise à jour la kounye a (sèvè a pa reponn). Reeseye.';
}
async function otaCheck(manual, attempt) {
  attempt = attempt || 0;
  if (otaBusy) return 'busy';
  // Throttle sèlman apre yon rezilta pwòp; apre erè/bad/hash, chak ouvèti
  // oswa retou sou app la reeseye touswit.
  if (!manual && attempt === 0 && Date.now() - otaLastCheck < 5 * 60 * 1000 &&
      (otaLastResult === 'current' || otaLastResult === 'downloaded')) return 'throttled';
  otaLastCheck = Date.now(); otaBusy = true;
  let result = 'error';
  try {
    const res = await otaFetch(serverUrl() + '/ota/manifest.json?t=' + Date.now(), 25000);
    if (!res.ok) throw new Error('manifest ' + res.status);
    const manifest = await res.json();
    otaLatestVersion = manifest && manifest.version;
    const pending = otaLsJson('ota_pending_version', null);
    const bad = otaLsJson('ota_bad_versions', []);
    const attemptHashes = otaLsJson('ota_attempt_hashes', {}) || {};
    const decision = otaDecision(manifest, APP_VERSION, NATIVE_VERSION,
      Array.isArray(bad) ? bad : [], pending, attemptHashes[manifest && manifest.version]);
    if (decision === 'apk') {
      otaApkInfo = manifest;
      if (manual || isAdmin()) toast(otaMessage('apk'));
      result = decision; return result;
    }
    if (decision === 'pending') { persistSessionBackup(); location.reload(); result = decision; return result; }
    if (decision !== 'download') {
      if (decision === 'bad' && (manual || isAdmin())) toast(otaMessage('bad'));
      result = decision; return result;
    }
    toast('🔄 Nouvo vèsyon ' + manifest.version + ' disponib (ou sou ' + APP_VERSION + '). N ap telechaje l...');
    const texts = {};
    for (const name of ['app.js', 'style.css']) {
      const f = manifest.files[name];
      const base = /^https?:\/\//.test(f.url) ? f.url : serverUrl() + (f.url.startsWith('/') ? f.url : '/' + f.url);
      const url = base + (base.includes('?') ? '&' : '?') + 'v=' + manifest.version + '&t=' + Date.now();
      const r = await otaFetch(url, 60000);
      if (!r.ok) throw new Error(name + ' ' + r.status);
      const text = await r.text();
      const max = name === 'app.js' ? OTA_MAX_APP_JS : OTA_MAX_STYLE;
      if (!text || text.length > max) { result = 'invalid'; return result; }
      if (await otaSha256(text) !== String(f.sha256).toLowerCase()) { result = 'hash-mismatch'; return result; }
      texts[name] = text;
    }
    // Anrejistre hash tantativ la + retire ansyen mak « bad » pou vèsyon sa a
    // anvan relanse, pou loader a ka aplike bundle la.
    attemptHashes[manifest.version] = String(manifest.files['app.js'].sha256).toLowerCase();
    try {
      localStorage.setItem('nevsacademy_ota_attempt_hashes', JSON.stringify(attemptHashes));
      const cleanBad = (Array.isArray(bad) ? bad : []).filter(v => v !== manifest.version);
      localStorage.setItem('nevsacademy_ota_bad_versions', JSON.stringify(cleanBad));
    } catch (e) {}
    await otaIdbPut('bundle:' + manifest.version, { version: manifest.version, appJs: texts['app.js'], styleCss: texts['style.css'], downloadedAt: Date.now() });
    localStorage.setItem('nevsacademy_ota_pending_version', JSON.stringify(manifest.version));
    toast(otaMessage('downloaded'));
    persistSessionBackup(); setTimeout(() => location.reload(), 700);
    result = 'downloaded'; return result;
  } catch (e) {
    result = 'error'; return result;
  } finally {
    otaBusy = false; otaLastResult = result;
    // 1.0.26: reeseye otomatikman lè sèvè a ap reveye / fichye a koupe,
    // olye yon sèl tantativ an silans lè app la louvri.
    if ((result === 'error' || result === 'hash-mismatch' || result === 'invalid') && attempt < 3) {
      const delay = [8000, 20000, 45000][attempt];
      setTimeout(() => otaCheck(false, attempt + 1), delay);
      if (manual) toast(otaMessage('retrying'));
    }
  }
}
try {
  const otaAttempt = localStorage.getItem('nevsacademy_ota_boot_attempt');
  localStorage.setItem('nevsacademy_ota_boot_ok',
    (otaAttempt && validVersion(otaAttempt)) ? otaAttempt : APP_VERSION);
} catch (e) {}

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
// 1.0.25: dokiman yo toujou anvan videyo yo nan chak sesyon, menm si
// admin nan voye dokiman an apre videyo yo. Lòd anndan chak kalite rete
// jan li te ye a (sortOrder, apre lòd sèvè a bay la). Tèks rete nan mitan.
function orderLessons(lessons) {
  const rank = l => (l && l.kind === 'document') ? 0 : (l && l.kind === 'video') ? 2 : 1;
  return (Array.isArray(lessons) ? lessons : []).map((l, i) => [l, i])
    .sort((a, b) => (rank(a[0]) - rank(b[0])) ||
      (((a[0] && a[0].sortOrder) != null ? a[0].sortOrder : a[1]) -
       ((b[0] && b[0].sortOrder) != null ? b[0].sortOrder : b[1])) ||
      (a[1] - b[1]))
    .map(x => x[0]);
}
function normalizeSessions(rawSessions, fallbackLessons, fallbackAssignments) {
  const lessons = fallbackLessons || [];
  const assignments = fallbackAssignments || [];
  if (!Array.isArray(rawSessions) || !rawSessions.length) {
    return [{ id: null, title: '', number: 1, sortOrder: 1, lessons: orderLessons(lessons), assignments, isFallback: true }];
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
  sessions.forEach(s => { s.lessons = orderLessons(s.lessons); });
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
  if (/server_waking/.test(low)) return 'Sèvè a ap reveye, tann yon ti moman epi reeseye.';
  if (/server_error/.test(low)) return 'Sèvè a gen yon pwoblèm tanporè. Reeseye nan kèk minit.';
  if (/already|exists|duplicate|deja|dej[àa]|unique/.test(low) && /phone|telef|telf/.test(low))
    return 'Nimewo telefòn sa a gen yon kont deja. Peze « Mwen gen kont deja » pou w konekte.';
  if (/already|exists|duplicate|deja|dej[àa]|unique/.test(low) && /email|mail/.test(low))
    return 'Email sa a gen yon kont deja. Peze « Mwen gen kont deja » pou w konekte.';
  if (/already|exists|duplicate/.test(low)) return 'Kont sa a egziste deja. Peze « Mwen gen kont deja » pou w konekte.';
  if (/code|kòd/.test(low) && /invalid|wrong|incorrect|pa bon|expire|expired/.test(low))
    return 'Kòd la pa bon oswa li ekspire. Tcheke email ou epi reeseye, oswa mande yon nouvo kòd.';
  if (/account_not_found|not found|pa jwenn|no account|aucun/.test(low)) return 'Nou pa jwenn kont sa a. Tcheke nimewo telefòn ak email la.';
  if (/duplicate_proof/.test(low)) return 'Foto prèv sa a deja itilize pou yon peman. Voye foto konfimasyon NatCash kou sa a.';
  if (/amount_mismatch/.test(low)) return 'Montan an pa koresponn ak pri kou a. Verifye pri a epi reeseye.';
  if (/payment_already_reviewed/.test(low)) return 'Peman sa a deja valide oswa rejte.';
  if (/invalid_natcash_number/.test(low)) return 'Nimewo NatCash la pa valab. Tcheke l epi reeseye.';
  if (/payment_already_pending/.test(low)) return 'Ou deja voye yon prèv peman pou kou sa a. Li an atant validasyon.';
  if (/already_has_access/.test(low)) return 'Ou deja gen aksè nan kou sa a ✅';
  if (/course_locked/.test(low)) return 'Kou sa a poko louvri pou ou. Peye l epi tann admin nan valide peman an.';
  if (/too_many/.test(low)) return 'Twòp tantativ. Tann kèk minit epi reeseye.';
  if (/invalid_phone/.test(low)) return 'Nimewo telefòn la pa valab. Egzanp : +509 3325 7736.';
  if (/invalid_email/.test(low)) return 'Email la pa valab.';
  if (/nom_prenom_required/.test(low)) return 'Ekri Non ou ak Prenon ou.';
  if (/proof_must_be_image|invalid_or_too_large_proof/.test(low)) return 'Prèv peman an dwe yon foto (imaj) ki pa twò gwo. Chwazi yon lòt foto.';
  if (/certificate_not_available/.test(low)) return 'Sètifika a ap disponib lè w pase egzamen final la.';
  if (/admin_only|forbidden|403/.test(low)) return 'Kont sa a pa gen aksè Admin sou sèvè a. Verifye kont la epi reeseye.';
  if (/unauthorized|login_required|401/.test(low)) return 'Sesyon an bezwen verifye ankò sou sèvè a. Ou rete konekte nan app la; n ap reeseye otomatikman.';
  if (/invalid_or_too_large_file|too (large|big)|file_too_large|413|body_too_large/.test(low)) return 'Fichye a twò gwo (limit videyo : 200 MB).';
  if (/unsupported_video_type/.test(low)) return 'Fòma videyo sa a pa sipòte.';
  if (/unsupported_document_type/.test(low)) return 'Fòma dokiman sa a pa sipòte. Voye fichye devwa/egzamen an an PDF, imaj oswa tèks.';
  if (/answer_file_format_unsupported/.test(low)) return 'Fichye repons lan dwe yon fichye tèks (.txt) oswa Word (.docx) ak yon repons pa liy. Egzanp : 1. B / 2. Pòtoprens.';
  if (/question_count_mismatch/.test(low)) return 'Kantite kesyon ou mete a pa matche ak vrè kantite kesyon ki nan devwa/egzamen an. Ajoute oswa retire kesyon, oswa korije kantite a.';
  if (/question_count_invalid/.test(low)) return 'Kantite kesyon elèv la ap konpoze sou li dwe yon nonb antye ant 1 ak 200 (egzanp : 20).';
  if (/answer_key_no_match|answer_file_empty/.test(low)) return 'Nou pa jwenn repons nan fichye a. Ekri yon repons pa liy, egzanp : 1. B / 2. Pòtoprens.';
  if (/file_required/.test(low)) return 'Chwazi fichye a anvan w voye l.';
  if (/failed to fetch|network|load failed/.test(low)) return 'Pa gen koneksyon ak sèvè a. Tcheke entènèt ou epi reeseye.';
  // Kòd erè sèvè an anglè (snake_case) pa dwe parèt jan l ye a bay elèv la.
  if (/^[a-z0-9_]+$/.test(raw)) return fallback || 'Gen yon pwoblèm. Reeseye ankò.';
  return raw && raw.length < 180 ? raw : (fallback || 'Gen yon pwoblèm. Reeseye ankò.');
}

/* ---------- API ---------- */
/* 1.0.53: sèvè gratis la ka ap reveye (Render + restore Turso). Olye yon
   sèl tantativ 45s ki echwe ak « sèvè a pa reponn », nou reeseye
   otomatikman: GET yo sou erè rezo/503, lòt metòd yo sèlman lè sèvè a
   reponn 503 server_waking (demann lan pa t trete, li an sekirite pou
   revoye l — egzanp valide yon peman pandan sèvè a ap reveye). */
let wakingToastAt = 0;
function noteServerWaking() {
  const t = Date.now();
  if (t - wakingToastAt > 30000) {
    wakingToastAt = t;
    try { toast('⏳ Sèvè a ap reveye, n ap tann li…'); } catch (e) {}
  }
}
const apiSleep = ms => new Promise(r => setTimeout(r, ms));
async function wakeServer() {
  // Ti ping /health pou reveye sèvè a depi app la louvri / retounen.
  try {
    const ctrl = window.AbortController ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 60000) : null;
    try { await fetch(serverUrl() + '/health', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined }); }
    finally { if (timer) clearTimeout(timer); }
  } catch (e) { /* api() ap reeseye kanmenm */ }
}
async function apiOnce(path, opts) {
  const headers = { 'Content-Type': 'application/json' };
  const useToken = opts.token !== undefined ? opts.token : token;
  if (useToken) headers.Authorization = 'Bearer ' + useToken;
  let res;
  const ctrl = window.AbortController ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), opts.timeoutMs || 30000) : null;
  try {
    res = await fetch(serverUrl() + path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctrl ? ctrl.signal : undefined });
  } catch (e) { const err = new Error('network'); err.network = true; throw err; }
  finally { if (timer) clearTimeout(timer); }
  let data = {};
  try { data = await res.json(); } catch (e) { /* repons vid */ }
  if (res.status === 401 && useToken && !path.startsWith('/auth/login') && !path.startsWith('/auth/register') && !path.startsWith('/auth/verify')) {
    // 1.0.53: a 401 NEVER logs the person out locally. api() first tries
    // session recovery (current token, previous tokens kept in history,
    // /me + activate-admin + /auth/refresh) and only then surfaces it.
    const e401 = new Error(data.error || 'unauthorized'); e401.status = 401; e401.data = data; throw e401;
  }
  if (!res.ok || data.ok === false) { const err = new Error(data.error || data.message || ('Erè sèvè (' + res.status + ')')); err.data = data; err.status = res.status; throw err; }
  return data;
}
/* 1.0.53 sesyon recovery: foto 26 desanm nan (Admin→Peman « sèvè a poko
   reponn pou sesyon an ») te yon 401/403, pa yon timeout: health reponn,
   men /admin/payments rejte token an. Kòz posib: token rafrechi a te kreye
   sou ansyen instance la, snapshot Turso a restore yon baz ki poko gen
   token sa a, epi ansyen token an te deja efase sou telefòn nan (backup =
   menm nouvo token an). Kounye a nou kenbe istwa token yo, nou reeseye
   chak token ak /me pandan sèvè a ap reveye, nou aktive Admin, nou
   rafrechi sesyon an san dekonekte, epi nou reprann demann orijinal la. */
let sessionRecoveryPromise = null;
async function recoverSession(onProgress) {
  if (!token) return false;
  if (sessionRecoveryPromise) return sessionRecoveryPromise;
  sessionRecoveryPromise = (async () => {
    const candidates = allSessionTokens();
    const started = Date.now();
    for (let ci = 0; ci < candidates.length; ci++) {
      const candidate = candidates[ci];
      for (let attempt = 1; attempt <= 24; attempt++) {
        try {
          if (onProgress) onProgress({ phase: 'session', attempt, candidate: ci + 1, candidates: candidates.length,
            elapsedMs: Date.now() - started });
          const data = await apiOnce('/me', { token: candidate, timeoutMs: 45000 });
          const serverUser = data.user || data;
          const merged = { ...serverUser, phone: serverUser.phone || data.phone,
            email: serverUser.email || data.email, role: serverUser.role || data.role };
          if (candidate !== token) saveSession(candidate, merged); // ansyen token an mache ankò
          applySessionUser(merged, !!(data.isAdmin || serverUser.isAdmin));
          // Owner identity but server role not admin yet: activate, then refresh.
          if (isAdmin() && !data.isAdmin && !serverUser.isAdmin) {
            try {
              const act = await apiOnce('/me/activate-admin',
                { method: 'POST', body: {}, token: candidate, timeoutMs: 45000 });
              applySessionUser(act.user || act, true);
            } catch (e) { if (e.status === 403) return false; throw e; }
          }
          try {
            const refreshed = await apiOnce('/auth/refresh',
              { method: 'POST', body: {}, token: candidate, timeoutMs: 45000 });
            if (refreshed && refreshed.token && refreshed.token !== candidate) {
              saveSession(refreshed.token, refreshed.user || merged);
              try { localStorage.setItem(LS.sessionRefreshAt, String(Date.now())); } catch (e) {}
              applySessionUser(refreshed.user || merged, !!(refreshed.isAdmin || data.isAdmin));
            }
          } catch (e) { /* token aktyèl la valab: kenbe l, pa dekonekte */ }
          return true;
        } catch (e) {
          if (e.status === 401 || e.status === 403) break; // token sa a pa valab: eseye pwochen an
          const waking = e.status === 503 && e.data && e.data.error === 'server_waking';
          if (!waking && !e.network) break;
          if (attempt === 24) throw e;
          noteServerWaking();
          const wait = Math.min(10000, 2000 + attempt * 1000);
          if (onProgress) onProgress({ phase: 'waking', attempt, waitMs: wait, elapsedMs: Date.now() - started });
          await apiSleep(wait);
        }
      }
    }
    return false;
  })().finally(() => { sessionRecoveryPromise = null; });
  return sessionRecoveryPromise;
}
async function api(path, opts = {}) {
  const method = (opts.method || 'GET').toUpperCase();
  // 1.0.53: bidjè reeseye long (pa sèlman ~70s): reveye Render + restore
  // Turso ka pran ~3 minit. GET 5 minit pa defo, Peman mande 10 minit.
  const budgetMs = opts.retryBudgetMs || (method === 'GET' ? 5 * 60 * 1000 : 5 * 60 * 1000);
  const started = Date.now();
  let recovered = false;
  for (let attempt = 1; ; attempt++) {
    try { return await apiOnce(path, opts); } catch (e) {
      const waking = e.status === 503 && e.data && e.data.error === 'server_waking';
      const retryable = waking || (e.network && (method === 'GET' || opts.retryNetwork));
      const elapsed = Date.now() - started;
      if (retryable && elapsed < budgetMs) {
        noteServerWaking();
        const wait = waking && e.data.retryAfterSeconds
          ? Math.min(10000, Math.max(2000, e.data.retryAfterSeconds * 1000))
          : Math.min(10000, 2000 + attempt * 1000);
        if (opts.onRetry) opts.onRetry({ phase: 'waking', attempt, waitMs: wait, elapsedMs: elapsed, error: e });
        await apiSleep(Math.min(wait, Math.max(0, budgetMs - elapsed)));
        continue;
      }
      if ((e.status === 401 || e.status === 403) && token && !recovered &&
          !opts.noSessionRecovery && !path.startsWith('/auth/')) {
        recovered = true;
        if (opts.onRetry) opts.onRetry({ phase: 'session', attempt, elapsedMs: elapsed, error: e });
        let ok = false;
        try { ok = await recoverSession(opts.onRetry); } catch (e2) {
          if (Date.now() - started < budgetMs) { await apiSleep(5000); continue; }
          throw e2;
        }
        if (ok) continue; // reprann demann orijinal la ak sesyon repare a
        e.sessionRecoveryFailed = true;
      }
      throw e;
    }
  }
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
      else { const e = new Error(data.error || data.message || ('Erè sèvè (' + xhr.status + ')')); e.status = xhr.status; reject(e); }
    };
    xhr.timeout = 10 * 60 * 1000;
    xhr.ontimeout = () => reject(new Error('network_timeout'));
    xhr.onerror = () => reject(new Error('network'));
    xhr.send(JSON.stringify(body));
  });
}
/* 1.0.23: videyo/dokiman monte an multipart/form-data. File la pase dirèkteman
   nan FormData (WebView li l sou disk an streaming) — PA gen FileReader,
   PA gen base64 an memwa, ki te fè 'Nou pa ka li fichye a' sou videyo ~26 MB.
   Chak tantativ kreye yon nouvo FormData sou menm File la (retry san relí). */
function apiUploadMultipart(path, fields, file, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    Object.entries(fields || {}).forEach(([k, v]) => { if (v !== undefined && v !== null) form.append(k, String(v)); });
    form.append('file', file, file.name);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', serverUrl() + path);
    // Pa mete Content-Type manyèlman: navigatè a mete boundary multipart la.
    if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(Math.min(99, Math.round(e.loaded / e.total * 100))); };
    xhr.onload = () => {
      let data = {}; try { data = JSON.parse(xhr.responseText); } catch (e) {}
      if (xhr.status >= 200 && xhr.status < 300 && data.ok !== false) { if (onProgress) onProgress(100); resolve(data); }
      else { const e = new Error(data.error || data.message || ('Erè sèvè (' + xhr.status + ')')); e.status = xhr.status; reject(e); }
    };
    xhr.timeout = 30 * 60 * 1000;
    xhr.ontimeout = () => reject(new Error('network_timeout'));
    xhr.onerror = () => reject(new Error('network'));
    xhr.send(form);
  });
}

/* 1.0.34: upload an ti moso 2 MB ki ka reprann. Si koneksyon koupe, nou
   reeseye menm moso a anpil fwa; sèvè a di konbyen byte li deja resevwa. */
const sleepMs = ms => new Promise(r => setTimeout(r, ms));
async function uploadRetry(label, fn, onRetry) {
  let lastErr;
  for (let attempt = 1; attempt <= 8; attempt++) {
    try { return await fn(); } catch (e) {
      lastErr = e;
      if (/invalid_or_too_large|unsupported_|title_required|session_not|invalid_upload/.test(String(e.message||e))) throw e;
      if (attempt === 8) break;
      if (onRetry) onRetry(attempt);
      await sleepMs(Math.min(30000, 2000 * attempt * attempt));
      try { await fetch(serverUrl() + '/health', { cache: 'no-store' }); } catch {}
    }
  }
  throw lastErr;
}
function apiUploadChunk(path, blob) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(); xhr.open('POST', serverUrl() + path);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.onload = () => { let d={}; try{d=JSON.parse(xhr.responseText)}catch{}
      if (xhr.status>=200&&xhr.status<300&&d.ok!==false) resolve(d);
      else { const e=new Error(d.error||('Erè sèvè ('+xhr.status+')')); e.data=d; e.status=xhr.status; reject(e); } };
    xhr.timeout = 5*60*1000; xhr.ontimeout=()=>reject(new Error('network_timeout'));
    xhr.onerror=()=>reject(new Error('network')); xhr.send(blob);
  });
}
async function apiUploadResumable(courseId, fields, file, onProgress, onRetry) {
  const base = `/admin/courses/${encodeURIComponent(courseId)}/lessons`;
  const init = await uploadRetry('init', () => api(base + '/upload-init', { method:'POST', timeoutMs:120000,
    body:{...fields, filename:file.name, size:file.size, mime:file.type||fields.mime,
      uploadKey:[file.name,file.size,file.lastModified||0].join('|')} }), onRetry);
  if (init.duplicate) return init;
  let offset = Number(init.received||0); const chunkSize = Number(init.chunkSize||2*1024*1024);
  while (offset < file.size) {
    const end = Math.min(file.size, offset + chunkSize);
    try {
      const r = await uploadRetry('chunk', () => apiUploadChunk(
        `${base}/upload-chunk?uploadId=${init.uploadId}&offset=${offset}`, file.slice(offset,end)), onRetry);
      offset = Number(r.received); if (onProgress) onProgress(Math.min(99, Math.round(offset/file.size*100)));
    } catch (e) {
      if (e.data && Number.isInteger(e.data.received)) { offset=e.data.received; continue; }
      throw e;
    }
  }
  const done = await uploadRetry('finalize', () => api(base + '/upload-finalize',
    { method:'POST', timeoutMs:180000, body:{uploadId:init.uploadId} }), onRetry);
  if (onProgress) onProgress(100); return done;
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
function readTokenHistory() {
  try {
    const arr = JSON.parse(localStorage.getItem(LS.tokenHistory) || '[]');
    return Array.isArray(arr) ? arr.filter(t => typeof t === 'string' && t) : [];
  } catch (e) { return []; }
}
function writeTokenHistory(arr) {
  const clean = [...new Set((arr || []).filter(t => typeof t === 'string' && t && t !== token))].slice(0, 5);
  try { localStorage.setItem(LS.tokenHistory, JSON.stringify(clean)); } catch (e) {}
  return clean;
}
function allSessionTokens() {
  return [...new Set([token, localStorage.getItem(LS.tokenBackup), ...readTokenHistory()]
    .filter(t => typeof t === 'string' && t))];
}
function persistSessionBackup(user) {
  if (!token) return;
  const u = normalizeSessionUser(user || (me && me.user) || {});
  try {
    localStorage.setItem(LS.token, token); localStorage.setItem(LS.tokenBackup, token);
    writeTokenHistory(readTokenHistory());
    if (u && (u.phone || u.email || u.nom || u.prenom)) {
      localStorage.setItem(LS.user, JSON.stringify(u)); localStorage.setItem(LS.userBackup, JSON.stringify(u));
    }
    localStorage.setItem(LS.sessionSavedAt, String(Date.now()));
  } catch (e) {}
  sessionIdbPut({ token, tokenHistory: readTokenHistory(), user: u, savedAt: Date.now() }).catch(() => {});
}
async function restoreSessionBackup() {
  if (token) { persistSessionBackup(); return true; }
  try {
    const saved = await sessionIdbGet();
    if (saved && saved.token) {
      token = saved.token;
      try {
        localStorage.setItem(LS.token, token); localStorage.setItem(LS.tokenBackup, token);
        if (Array.isArray(saved.tokenHistory)) writeTokenHistory(saved.tokenHistory);
        if (saved.user) { localStorage.setItem(LS.user, JSON.stringify(saved.user)); localStorage.setItem(LS.userBackup, JSON.stringify(saved.user)); }
      } catch (e) {}
      return true;
    }
  } catch (e) {}
  return false;
}
function saveSession(tok, user) {
  // 1.0.53: pa janm efase ansyen token an lè yon nouvo rive. Si snapshot
  // sèvè a restore yon baz ki poko konnen nouvo token an, ansyen an (ki
  // toujou valab sou sèvè a) pèmèt recovery san kòd email, san dekonekte.
  const previous = token;
  token = tok;
  if (previous && previous !== tok) writeTokenHistory([previous, ...readTokenHistory()]);
  if (user) { try { localStorage.setItem(LS.user, JSON.stringify(normalizeSessionUser(user))); } catch (e) {} }
  persistSessionBackup(user);
}
function clearSession() {
  // Explicit logout/delete ONLY. Never call this for 401/network/OTA/close.
  token = ''; me = null;
  try {
    localStorage.removeItem(LS.token); localStorage.removeItem(LS.user);
    localStorage.removeItem(LS.tokenBackup); localStorage.removeItem(LS.tokenHistory); localStorage.removeItem(LS.userBackup);
    localStorage.removeItem(LS.sessionSavedAt); localStorage.removeItem(LS.sessionRefreshAt);
  } catch (e) {}
  sessionIdbPut(null).catch(() => {});
  document.documentElement.classList.remove('has-session');
  try { syncAdminVisibility(); } catch (e) {}
}
/* [permanent-session-end] */

/* ---------- navigasyon paj ---------- */
const PAGES = ['home', 'mycourses', 'course', 'admin', 'profile'];
function showPage(page, push = true) {
  ensureAdminNav();
  if (!PAGES.includes(page)) page = 'home';
  if (page === 'admin' && !isAdmin()) page = 'home';
  if (page === 'admin') { ensureAdminPage(); ensureAdminStatus(); }
  if (push && page !== currentPage) pageHistory.push(currentPage);
  currentPage = page;
  PAGES.forEach(p => {
    const el = p === 'admin' ? (isAdmin() ? ensureAdminPage() : ($('#page-admin') || adminPageEl)) : $('#page-' + p);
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
    const text = otaMessage(r);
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
  // 1.0.57: detay kou a sou kat Akèy la — sesyon, videyo, sètifika.
  const details = [];
  if (c.sessionsCount) details.push('📚 ' + c.sessionsCount + ' sesyon');
  if (c.videosCount) details.push('🎬 ' + c.videosCount + ' videyo');
  if (c.certificateMinAverage) details.push('🎓 Sètifika: minimòm ' + c.certificateMinAverage + '%');
  return `<div class="course-card" data-course="${esc(c.id)}" role="button" tabindex="0">
    ${c.coverUrl ? `<img class="course-cover" src="${esc(absUrl(c.coverUrl))}" alt="${esc(c.title)}" loading="lazy">` : ''}
    <h3>${esc(c.title)}</h3>
    <p>${esc(c.description || '')}</p>
    ${details.length ? `<div class="course-details">${details.map(esc).join(' • ')}</div>` : ''}
    <div class="course-meta"><span class="price">${priceHTG(c.priceHtg ?? c.price)}</span>
    <span class="status ${st.key}">${st.label}</span></div>
    ${adminActions || ''}
    ${!adminActions && (st.key==='unpaid'||st.key==='rejected') ? '<button type="button" class="btn gold big proof-cta" data-proof-course="'+esc(c.id)+'">📸 Telechaje foto prèv peman an</button>' : ''}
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
    // 1.0.31: nimewo/non NatCash pa defo si sèvè a poko bay yo;
    // kontak la se menm nimewo a.
    natcashNumber: data.natcashNumber || c.natcashNumber || '+50933257736',
    natcashAccountName: data.natcashAccountName || c.natcashAccountName || 'Noel Erick',
    paymentContactNumber: data.paymentContactNumber || c.paymentContactNumber || data.natcashNumber || c.natcashNumber || '+50933257736',
    paymentContactName: data.paymentContactName || c.paymentContactName || data.natcashAccountName || c.natcashAccountName || 'Noel Erick',
    paymentInstructions: data.paymentInstructions || c.paymentInstructions || '',
    payment: c.payment || data.payment || null,
    progress: data.progress || c.progress || null,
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
  else { if (isAdmin()) html += `<div class="card proof-admin-preview"><h3>📸 Kote elèv yo telechaje foto prèv peman an</h3><p>Elèv ki poko peye kou sa a wè gwo bouton <b>📸 Telechaje foto prèv peman an</b> sou kat kou a epi anndan kou a, anvan yo gen aksè. Yo chwazi foto a, yo wè l parèt, epi yo peze <b>📤 Voye foto prèv la bay Admin nan</b>. Ou menm kòm Admin ou deja gen aksè, kidonk bouton an pa parèt pou w voye prèv sou pwòp kou w.</p></div>`; html += sessionsHtml(c); }
  $('#course-detail').innerHTML = html;
  bindCourseDetail(c, st);
}

function fmtDate(iso) {
  if (!iso) return '';
  try { return new Date(iso).toLocaleString('fr-FR'); } catch (e) { return String(iso); }
}
function paymentHtml(c, st) {
  const price = priceHTG(c.priceHtg ?? c.price);
  const pay = c.payment || {};
  if (st.key === 'pending') return `<div class="card"><h3>⏳ Peman an atant validasyon</h3>
    <p>Nou resevwa prèv peman ou a pou <b>${esc(c.title)}</b> — <b>${priceHTG(pay.amountHtg ?? (c.priceHtg ?? c.price))}</b>${pay.createdAt ? ' • ' + esc(fmtDate(pay.createdAt)) : ''}.</p>
    <p>Admin nan ap verifye l. Depi li valide, leson <b>kou sa a sèlman</b> ap louvri otomatikman.</p>
    ${c.paymentContactNumber ? `<p>Kontakte nou sou menm nimewo a : <a href="tel:${esc(String(c.paymentContactNumber).replace(/[^+\d]/g, ''))}"><b>${esc(c.paymentContactNumber)}</b></a>${c.paymentContactName ? ' (' + esc(c.paymentContactName) + ')' : ''}</p>` : ''}
    <button class="btn" id="pay-recheck">Tcheke ankò</button></div>`;
  const rejected = st.key === 'rejected'
    ? `<p class="error">❌ Peman an te rejte${pay.reviewNote ? ' : ' + esc(pay.reviewNote) : ''}. Verifye montan an (${price}) epi voye yon <b>nouvo foto prèv</b> konfimasyon NatCash la.</p>` : '';
  return `<div class="card"><h3>Peye kou a — ${esc(c.title)}</h3>
    <p>Pri kou sa a : <b>${price}</b>. Peman an valab pou kou sa a sèlman.</p>
    ${rejected}
    <div class="natcash"><b>Peman NatCash</b>
      ${c.natcashNumber
        ? `<p>Voye pri kou a, <b>${price}</b>, sou nimewo NatCash sa a :</p><p class="num">${esc(c.natcashNumber)}</p>
           ${c.natcashAccountName ? `<p>Non kont la : <b>${esc(c.natcashAccountName)}</b></p>` : ''}
           <p>Kontakte nou sou menm nimewo a : <a href="tel:${esc(String(c.paymentContactNumber || c.natcashNumber).replace(/[^+\d]/g, ''))}"><b>${esc(c.paymentContactNumber || c.natcashNumber)}</b></a>${(c.paymentContactName || c.natcashAccountName) ? ' (' + esc(c.paymentContactName || c.natcashAccountName) + ')' : ''}</p>
           <button type="button" class="btn small" id="pay-copy-number">📋 Kopye nimewo a</button>`
        : `<p class="error">Admin nan poko mete nimewo NatCash la. Mande admin nan nimewo a anvan w peye <b>${price}</b> pou kou sa a.</p>`}
      <p class="deposit-fee-alert" role="alert">⚠️ <b>Sonje peye frè depo a tou, anplis pri kou a.</b> Ajoute frè depo NatCash la sou <b>${price}</b> la pou pri kou a ka rive konplè sou kont la.</p>
      <p class="muted">${esc(c.paymentInstructions || 'Apre peman an, pran yon foto prèv la (captures d’écran konfimasyon NatCash la, ak montan an byen vizib) epi voye l anba a. Yon foto prèv pa ka sèvi de fwa.')}</p>
    </div>
    <div class="proof-upload" id="proof-upload">
      <h3>📸 Foto prèv peman an</h3>
      <p>Peze gwo bouton an, chwazi foto konfimasyon NatCash la nan galri telefòn ou, verifye foto a parèt, epi voye l bay Admin nan.</p>
      <label class="proof-upload-btn" for="pay-proof">📸 Telechaje foto prèv peman an</label>
      <input id="pay-proof" class="proof-file-input" type="file" accept="image/*">
      <p id="pay-proof-name" class="proof-name">Poko chwazi foto prèv la.</p>
      <img id="pay-proof-preview" class="proof-preview hidden" alt="Foto prèv peman ou chwazi a">
    </div>
    <label>Referans / nòt peman an (si w genyen l)<input id="pay-note" placeholder="Egzanp : referans tranzaksyon NatCash la"></label>
    <progress id="pay-progress" class="hidden" max="100" value="0"></progress>
    <p id="pay-error" class="error hidden"></p>
    <button id="pay-submit" class="btn gold big proof-send">📤 Voye foto prèv la bay Admin nan</button></div>`;
}

/* Kou elèv la groupe pa sesyon : Session 1, Session 2... Chak sesyon gen
   videyo/dokiman li, devwa li ak egzamen li. Nòt sètifika a parèt apre
   egzamen final la, nan dènye sesyon an. */
function sessionsHtml(c) {
  const finalExam = findFinalExam(c.sessions);
  let certificatePlaced = false;
  const prog = c.progress || { completed: c.lessons.filter(l => l.kind === 'video' && l.completed).length, total: c.lessons.filter(l => l.kind === 'video').length };
  const header = `<div class="card seq-progress"><h3>📈 Pwogrè videyo yo : ${prog.completed}/${prog.total} videyo fini</h3>
    <progress max="${Math.max(1, prog.total)}" value="${prog.completed}"></progress>
    <p class="muted">Dokiman yo <b>lib</b> : ou ka louvri yo nenpòt lè, yo pa obligatwa. Chak videyo debloke sèlman apre w fin videyo anvan an. Egzamen final la debloke apre w fin <b>tout videyo yo</b> (${prog.completed}/${prog.total}).</p></div>`;
  return header + c.sessions.map((s, si) => {
    const lessons = s.lessons.map(l => `
      <button class="lesson-item${l.locked ? ' lesson-locked' : ''}${l.completed ? ' lesson-done' : ''}" data-lesson="${c.lessons.indexOf(l)}" data-session="${si}" ${l.locked ? 'disabled aria-disabled="true"' : ''}>
        <span class="lesson-ico">${l.locked ? '🔒' : l.completed ? '✅' : l.kind === 'document' ? '📄' : l.kind === 'text' ? '📝' : '🎬'}</span>
        <span>${esc(l.title || l.name || 'Leson')}${l.locked ? '<br><small>Fini videyo ki anvan an anvan w louvri sa a.</small>' : l.completed ? '<br><small>Fini ✅</small>' : l.kind === 'document' ? '<br><small>Dokiman lib — ou ka louvri l nenpòt lè.</small>' : ''}</span>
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

/* 1.0.23: Android WebView has no PDF plugin, so <iframe src=*.pdf> stays
   blank. Fetch the document with Authorization and render it in-app:
   PDF pages -> canvas via PDF.js, images -> <img>, text -> <pre>. */
let pdfJsPromise = null;
function loadScriptOnce(src, timeoutMs) {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    const timer = setTimeout(() => reject(new Error('pdfjs_timeout')), timeoutMs || 20000);
    el.src = src;
    el.onload = () => { clearTimeout(timer); resolve(); };
    el.onerror = () => { clearTimeout(timer); reject(new Error('pdfjs_load')); };
    document.head.appendChild(el);
  });
}
function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!pdfJsPromise) {
    // 1.0.23: PDF.js soti sou pwòp sèvè nou an anvan (WebView a deja ka
    // pale ak li; worker a menm orijin), CDN an rezèv. Echèk pa rete
    // kole nan cache: bouton Reeseye a ka vrèman reeseye.
    pdfJsPromise = (async () => {
      const bases = [serverUrl() + '/pdfjs/', 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/'];
      let lastErr = null;
      for (const base of bases) {
        try {
          await loadScriptOnce(base + 'pdf.min.js');
          if (!window.pdfjsLib) throw new Error('pdfjs_missing');
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
          return window.pdfjsLib;
        } catch (e) { lastErr = e; }
      }
      throw lastErr || new Error('pdfjs');
    })().catch(e => { pdfJsPromise = null; throw e; });
  }
  return pdfJsPromise;
}
/* 1.0.23: zoom dokiman — bouton +/-, reset, pinch ak double-tap.
   PDF paj canvas, imaj ak tèks tout pase nan menm viewer a (elèv + admin). */
function setupDocZoom(v) {
  const viewport = v.querySelector('.doc-zoom-viewport');
  const pages = v.querySelector('.doc-pages');
  const label = v.querySelector('.doc-zoom-label');
  let zoom = 1;
  const apply = () => {
    zoom = Math.min(4, Math.max(0.5, zoom));
    pages.style.width = (zoom * 100) + '%';
    const pre = pages.querySelector('.doc-text');
    if (pre) pre.style.fontSize = (15 * zoom) + 'px';
    if (label) label.textContent = Math.round(zoom * 100) + '%';
  };
  v.querySelector('.doc-zoom-in').addEventListener('click', () => { zoom = Math.round((zoom + 0.25) * 100) / 100; apply(); });
  v.querySelector('.doc-zoom-out').addEventListener('click', () => { zoom = Math.round((zoom - 0.25) * 100) / 100; apply(); });
  v.querySelector('.doc-zoom-reset').addEventListener('click', () => { zoom = 1; apply(); viewport.scrollTo({ left: 0, top: 0 }); });
  v.querySelector('.doc-zoom-close').addEventListener('click', () => v.querySelector('.doc-zoom-bar').remove());
  // Pinch: de dwèt sou dokiman an agrandi/rapetisi l.
  let pinchDist = 0, pinchZoom = 1, lastTap = 0;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  viewport.addEventListener('touchstart', e => {
    if (e.touches.length === 2) { pinchDist = dist(e.touches); pinchZoom = zoom; }
    else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTap < 350) { zoom = zoom > 1 ? 1 : 2; apply(); }
      lastTap = now;
    }
  }, { passive: true });
  viewport.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && pinchDist > 0) {
      e.preventDefault();
      zoom = pinchZoom * (dist(e.touches) / pinchDist); apply();
    }
  }, { passive: false });
  viewport.addEventListener('touchend', e => { if (e.touches.length < 2) pinchDist = 0; }, { passive: true });
  apply();
  return apply;
}
/* 1.0.55: videyo sekansyèl, dokiman lib — sèvè a deside. */
async function reportLessonProgress(l, payload) {
  if (!l || !l.id || isAdmin()) return null;
  try {
    const r = await api('/lessons/' + encodeURIComponent(l.id) + '/progress',
      { method: 'POST', body: payload || {} });
    if (r && r.completed && !l.completed) {
      l.completed = true;
      if (l.kind === 'video') toast('✅ Videyo a fini! ' + (r.progress.examUnlocked ? 'Tout videyo yo fini — egzamen final la debloke.' : 'Videyo apre a debloke') + ' (' + r.progress.completed + '/' + r.progress.total + ' videyo).');
    }
    return r;
  } catch (e) { return null; }
}
function lessonContinueButton(v) {
  if (!v || v.querySelector('.lesson-continue')) return;
  const b = document.createElement('button');
  b.className = 'btn gold big lesson-continue'; b.textContent = '▶ Kontinye — videyo apre a';
  b.addEventListener('click', () => { if (currentCourse) openCourse(currentCourse.id); });
  v.appendChild(b);
}
async function renderDocument(l, v) {
  document.querySelectorAll('.doc-zoom-bar').forEach(b => b.remove());
  const title = esc(l.title || l.name || 'Dokiman');
  v.innerHTML = `<h3>📄 ${title}</h3><p class="muted doc-status">N ap chaje dokiman an...</p>
    <div class="doc-zoom-bar" role="toolbar" aria-label="Zoom dokiman">
      <span class="doc-zoom-title">🔍 ZOOM</span>
      <button class="doc-zoom-btn doc-zoom-out" aria-label="Rapetisi dokiman">−</button>
      <span class="doc-zoom-label">100%</span>
      <button class="doc-zoom-btn doc-zoom-in" aria-label="Agrandi dokiman">+</button>
      <button class="doc-zoom-btn doc-zoom-reset" aria-label="Remete zoom 100%">100%</button>
      <button class="doc-zoom-btn doc-zoom-close" aria-label="Fèmen ba zoom">✕</button>
    </div>
    <div class="doc-zoom-viewport"><div class="doc-pages"></div></div>`;
  v.scrollIntoView({ behavior: 'smooth' });
  const status = v.querySelector('.doc-status');
  const pages = v.querySelector('.doc-pages');
  const applyZoom = setupDocZoom(v);
  try {
    const res = await fetch(serverUrl() + (l.streamUrl || ('/media/' + encodeURIComponent(l.mediaId || ''))),
      { headers: token ? { Authorization: 'Bearer ' + token } : {} });
    if (!res.ok) throw new Error('http_' + res.status);
    const blob = await res.blob();
    const mime = (l.mime || blob.type || '').toLowerCase();
    const name = String(l.filename || '').toLowerCase();
    if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(name)) {
      const img = document.createElement('img');
      img.className = 'doc-image'; img.alt = l.title || 'Dokiman';
      img.src = URL.createObjectURL(blob);
      pages.appendChild(img); status.textContent = '';
      reportLessonProgress(l, { opened: true, pageCount: 1, pagesViewed: [1] });
      return;
    }
    if (mime === 'text/plain' || name.endsWith('.txt')) {
      const pre = document.createElement('pre'); pre.className = 'doc-text';
      pre.textContent = await blob.text(); pages.appendChild(pre); applyZoom(); status.textContent = '';
      reportLessonProgress(l, { opened: true, pageCount: 1, pagesViewed: [1] });
      return;
    }
    if (mime === 'application/pdf' || name.endsWith('.pdf') || !mime) {
      const pdfjs = await loadPdfJs();
      const data = await blob.arrayBuffer();
      let pdf;
      try { pdf = await pdfjs.getDocument({ data }).promise; }
      catch (e) { pdf = await pdfjs.getDocument({ data: data.slice(0), disableWorker: true }).promise; }
      status.textContent = 'Dokiman an gen ' + pdf.numPages + ' paj.';
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const width = Math.min(v.clientWidth || 360, 900);
        const viewport = page.getViewport({ scale: (width / base.width) * 2 });
        const canvas = document.createElement('canvas');
        canvas.className = 'doc-page'; canvas.dataset.page = n; canvas.width = viewport.width; canvas.height = viewport.height;
        pages.appendChild(canvas);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        status.textContent = 'Paj ' + n + ' / ' + pdf.numPages;
      }
      status.textContent = '📄 Dokiman an louvri — ' + pdf.numPages + ' paj. Dokiman an lib : ou pa oblije li l pou egzamen an.';
      // Paj wè yo anrejistre pou enfòmasyon sèlman: dokiman an pa obligatwa (1.0.55).
      const seen = new Set(Array.isArray(l.pagesViewed) ? l.pagesViewed : []);
      const sendPages = () => reportLessonProgress(l, { pageCount: pdf.numPages, pagesViewed: [...seen] })
        .then(r => { if (r && r.completed) { status.textContent = '✅ Ou wè tout ' + pdf.numPages + ' paj dokiman an.'; } });
      if (window.IntersectionObserver) {
        const io = new IntersectionObserver(entries => {
          let changed = false;
          entries.forEach(en => { if (en.isIntersecting && !seen.has(Number(en.target.dataset.page))) { seen.add(Number(en.target.dataset.page)); changed = true; } });
          if (changed) { status.textContent = '📄 Paj wè : ' + seen.size + '/' + pdf.numPages; sendPages(); }
        }, { threshold: 0.35 });
        pages.querySelectorAll('.doc-page').forEach(cv => io.observe(cv));
      } else { for (let n = 1; n <= pdf.numPages; n++) seen.add(n); sendPages(); }
      return;
    }
    status.innerHTML = 'Fòma dokiman sa a pa ka parèt anndan app la. Admin nan dwe voye l an <b>PDF</b> oswa <b>imaj</b> pou elèv yo ka li l.';
  } catch (e) {
    status.innerHTML = 'Dokiman an pa ka louvri kounye a. Verifye entènèt ou epi ';
    const btn = document.createElement('button');
    btn.className = 'btn small'; btn.textContent = '🔄 Reeseye';
    btn.addEventListener('click', () => renderDocument(l, v));
    status.appendChild(btn);
  }
}
function openLesson(l, viewer) {
  const v = viewer || $('#lesson-viewer-0'); if (!v || !l) return;
  if (l.locked && !isAdmin()) { toast('🔒 Fini videyo ki anvan an anvan w louvri sa a.'); return; }
  if (l.kind === 'text') {
    v.innerHTML = `<h3>📝 ${esc(l.title || 'Leson')}</h3><p>${esc(l.textContent || '')}</p>`;
    v.scrollIntoView({ behavior: 'smooth' });
    reportLessonProgress(l, { opened: true, percent: 100 });
    return;
  }
  const src = mediaUrl(l); // streamUrl/mediaId sèvè a, ak ?token=
  if (l.kind === 'document') {
    // Dokiman an parèt anndan app la sèlman — pa gen bouton telechaje.
    renderDocument(l, v);
  } else {
    // Videyo an streaming ak token — kontwòl lekti, san bouton telechaje, san meni dwat.
    v.innerHTML = `<h3>🎬 ${esc(l.title || l.name || 'Videyo')}</h3>
      <video class="player" src="${esc(src)}" controls controlsList="nodownload" disablePictureInPicture
        playsinline preload="metadata" oncontextmenu="return false"></video>`;
    const vid = v.querySelector('video');
    vid.addEventListener('contextmenu', e => e.preventDefault());
    // Videyo a fini lè li rive nan fen an oswa omwen 95% gade.
    let lastSent = 0;
    const sendVideo = ended => {
      if (!vid.duration || !isFinite(vid.duration)) return;
      const percent = Math.min(100, vid.currentTime / vid.duration * 100);
      reportLessonProgress(l, { percent, ended: !!ended }).then(r => {
        if (r && r.completed) lessonContinueButton(v);
      });
    };
    vid.addEventListener('timeupdate', () => {
      const nowMs = Date.now();
      if (nowMs - lastSent > 10000) { lastSent = nowMs; sendVideo(false); }
    });
    vid.addEventListener('pause', () => sendVideo(false));
    vid.addEventListener('ended', () => sendVideo(true));
  }
  v.scrollIntoView({ behavior: 'smooth' });
}

/* ---------- devwa / egzamen final ---------- */
/* 1.0.37 — 3 paramèt pwen devwa/egzamen yo, parèt klè bay elèv + admin :
   1) konbyen pwen chak kesyon vo, 2) konbyen pwen elèv la fè apre
   koreksyon an, 3) sou konbyen pwen total devwa/egzamen an ye. */
function fmtPoints(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  return String(Math.round(n * 100) / 100).replace('.', ',');
}
function assessmentQuestionPoints(a) {
  if (Array.isArray(a && a.questionPoints) && a.questionPoints.length)
    return a.questionPoints.map(Number);
  if (Array.isArray(a && a.questions) && a.questions.length)
    return a.questions.map(q => Number(q.points ?? 1));
  return [];
}
function assessmentTotalPoints(a) {
  const pts = assessmentQuestionPoints(a);
  if (pts.length) return pts.reduce((sum, p) => sum + (Number.isFinite(p) ? p : 0), 0);
  return Number((a && (a.totalPoints ?? a.maxScore)) || 0);
}
function assessmentPointsPerQuestion(a) {
  if (a && a.pointsPerQuestion != null && Number.isFinite(Number(a.pointsPerQuestion)))
    return Number(a.pointsPerQuestion);
  const pts = assessmentQuestionPoints(a);
  return pts.length && pts.every(p => p === pts[0]) ? pts[0] : null;
}
function assessmentComposeQuestionCount(a) {
  const n = Number(a && (a.composeQuestionCount ?? a.questionCount ?? a.actualQuestionCount));
  if (Number.isInteger(n) && n > 0) return n;
  const pts = assessmentQuestionPoints(a);
  return pts.length || Number((a && a.questions && a.questions.length) || 0);
}
function assessmentPointsSummaryHtml(a, kind) {
  const label = kind === 'exam' ? 'egzamen an' : 'devwa a';
  const pts = assessmentQuestionPoints(a);
  const total = assessmentTotalPoints(a);
  const per = assessmentPointsPerQuestion(a);
  const count = assessmentComposeQuestionCount(a);
  const perText = per != null
    ? `Chak kesyon vo <b>${esc(fmtPoints(per))} pwen</b>`
    : `Pwen chak kesyon parèt bò kesyon an${pts.length ? ' (' + pts.map(p => esc(fmtPoints(p))).join(' + ') + ' pwen)' : ''}`;
  return `<p class="points-summary">🧮 <b>Pwen ${label} :</b>${count ? ` Ou ap konpoze sou <b>${esc(count)} kesyon</b> •` : ''} ${perText} • Total ${label} : <b>${esc(fmtPoints(total))} pwen</b>.</p>`;
}
function resultPointsText(r) {
  const earned = r && (r.pointsEarned ?? r.score ?? 0);
  const total = r && (r.totalPoints ?? r.maxScore ?? '');
  return `Pwen ou fè : ${fmtPoints(earned)} / ${fmtPoints(total)} pwen`;
}

function assignmentHtml(a, result) {
  const kind = a.kind === 'exam' ? 'exam' : 'devoir';
  const title = kind === 'exam' ? '🏆 Egzamen final' : '📝 Devwa';
  const seqLocked = kind === 'exam' && a.locked && !isAdmin();
  let html = `<div class="assessment-block"><h4>${seqLocked ? '🔒 ' : ''}${title}${a.title ? ' — ' + esc(a.title) : ''}</h4>`;
  if (seqLocked) html += `<p class="error">🔒 Egzamen final la bloke : fini tout videyo kou a anvan${a.progress ? ' (' + a.progress.completed + '/' + a.progress.total + ' videyo fini)' : ''}.</p>`;
  // 1.0.36 Paramèt 1: fichye devwa/egzamen an elèv la li anndan app la.
  if (a.file && a.file.mediaId && !seqLocked) html += `<p><button class="btn primary assessment-file-btn" data-assessment-file="${esc(a.id)}">📄 Louvri fichye ${kind === 'exam' ? 'egzamen' : 'devwa'} a${a.file.filename ? ' — ' + esc(a.file.filename) : ''}</button></p>
    <div class="assessment-file-zone" data-assessment-file-zone="${esc(a.id)}"></div>`;
  html += assessmentPointsSummaryHtml(a, kind);
  html += `<p class="muted">Mwayèn yo mande pou pase : <b>${esc(a.requiredAverage ?? a.passPercent ?? 50)}%</b>. Koreksyon an otomatik : w ap resevwa pwen ou touswit apre w voye repons yo.${kind === 'exam'
    ? ' Se sèlman egzamen final sa a ki konte pou sètifika a : si mwayèn ou rive nan minimòm kou a, sètifika a ap disponib otomatikman 🎓'
    : ' Pwen devwa yo parèt apa : yo pa konte pou sètifika a.'}</p>`;
  if (result) html += `<p class="score">✅ Apre koreksyon an — ${esc(resultPointsText(result))} (${esc(result.percent ?? '')}%)${result.passed ? ' — Ou pase ✅' : ''}</p>`;
  html += `<div class="assessment-zone" data-assessment-zone="${esc(a.id)}" data-kind="${kind}">
    <button class="btn ${kind === 'exam' ? 'gold' : 'primary'}" data-assessment-start="${esc(a.id)}" data-kind="${kind}" ${seqLocked ? 'disabled aria-disabled="true"' : ''}>${seqLocked ? '🔒 Bloke' : result ? 'Refè l' : 'Kòmanse'}</button>
    </div></div>`;
  return html;
}
/* 1.0.43: A/B/C/D devan chak repons chwa miltip elèv la. Si chwa a te
   deja ekri ak menm lèt la (egzanp « A. ... »), nou pa double l. */
function choiceLetter(j) { return String.fromCharCode(65 + j); }
function cleanQuestionText(v) {
  // 1.0.47: retire antèt/pye paj « NEVS DIGITAL ACADEMY » ki te kole
  // nan kesyon/repons ekstrè yo (kou ki deja kreye yo tou).
  return String(v ?? '')
    .replace(/NEVS\s+DIGITAL\s+ACADEMY/gi, ' ')
    .replace(/Ensemble vers la r[ée]ussite/gi, ' ')
    .replace(/\s*[—–\-|•·]\s*(?=$)/g, '')
    .replace(/^\s*[—–\-|•·]\s*/g, '')
    .replace(/\s{2,}/g, ' ').trim();
}
function choiceText(ch, j) {
  const letter = choiceLetter(j);
  return cleanQuestionText(String(ch ?? '').replace(new RegExp('^\\s*' + letter + '\\s*[.)\\-]\\s*', 'i'), ''));
}
function studentChoiceHtml(ch, j, inputHtml) {
  return `<label class="choice">${inputHtml}<span><b class="choice-letter">${choiceLetter(j)}.</b> ${esc(choiceText(ch, j))}</span></label>`;
}
/* 1.0.45: menm sou egzamen ki deja kreye yo, kalite a soti nan
   requiredChoices/maxChoices sèvè a tou: 2 = de repons (checkbox,
   maksimòm de), 1 = yon sèl repons (radio). */
function normalizedQuestionType(q) {
  if (!q) return 'text';
  if (q.type === 'multi' || Number(q.requiredChoices) === 2 || Number(q.maxChoices) === 2) return 'multi';
  if (q.type === 'truefalse') return 'truefalse';
  if (q.type === 'mcq' || Number(q.requiredChoices) === 1 || (q.options || []).length >= 2) return 'mcq';
  return 'text';
}
function questionChoiceInstruction(q) {
  const type = normalizedQuestionType(q);
  if (type === 'multi') return 'Chwazi egzakteman <b>de (2) repons</b> — ou pa ka chwazi plis pase de.';
  if (type === 'truefalse') return 'Chwazi <b>yon sèl repons</b> : A. Vrai oswa B. Faux.';
  if (type === 'mcq') return 'Chwazi <b>yon sèl repons</b> : A, B, C oswa D.';
  return '';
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
    zone.innerHTML = assessmentPointsSummaryHtml(assessment, kind) + questions.map((q, i) => {
      const qType = normalizedQuestionType(q);
      return `
      <div class="question" data-q="${i}">
        <div class="q-text">${i + 1}. ${esc(cleanQuestionText(q.prompt))} <span class="q-points">(kesyon sa a vo ${esc(fmtPoints(q.points ?? 1))} pwen)</span></div>
        ${qType === 'multi' ? '<p class="muted">' + questionChoiceInstruction(q) + ' <span class="multi-count">0/2 repons chwazi</span></p>' : qType === 'mcq' || qType === 'truefalse' ? '<p class="muted">' + questionChoiceInstruction(q) + '</p>' : ''}
        ${qType === 'mcq' || qType === 'truefalse'
          ? (q.options || []).map((ch, j) => studentChoiceHtml(ch, j,
              `<input type="radio" class="single-choice" name="a-${esc(zone.dataset.assessmentZone)}-q${i}-${esc(q.id || i)}" value="${j}">`)).join('')
          : qType === 'multi'
          ? (q.options || []).map((ch, j) => studentChoiceHtml(ch, j,
              `<input type="checkbox" class="multi-choice" data-max-choices="2" value="${j}">`)).join('')
          : `<textarea class="answer-text" rows="3" placeholder="Ekri repons ou la..."></textarea>`}
      </div>`;
    }).join('') +
      `<p class="error assessment-error hidden"></p>
       <button class="btn gold big assessment-submit">Voye repons yo</button>`;
    zone.dataset.assessmentId = assessment.id || zone.dataset.assessmentZone;
    zone.dataset.questions = JSON.stringify(questions.map(q => ({ id: q.id, type: normalizedQuestionType(q) })));
    // 1.0.47: seleksyon yo rete — chak kesyon gen pwòp gwoup radio li
    // (non inik pa kesyon), epi repons yo sove pandan elèv la ap chwazi
    // pou yon re-rann/rafrechisman pa deseleksyone sa l te chwazi anvan.
    const stateKey = 'nevs-assessment-answers-' + zone.dataset.assessmentId;
    const savedAnswers = (() => { try { return JSON.parse(sessionStorage.getItem(stateKey) || '{}'); } catch (e) { return {}; } })();
    const persistAnswers = () => {
      const state = {};
      zone.querySelectorAll('.question').forEach((row, i) => {
        const radio = row.querySelector('input[type="radio"]:checked');
        const boxes = [...row.querySelectorAll('.multi-choice:checked')].map(x => Number(x.value));
        const text = row.querySelector('.answer-text');
        state[i] = { choice: radio ? Number(radio.value) : null, choices: boxes, text: text ? text.value : '' };
      });
      try { sessionStorage.setItem(stateKey, JSON.stringify(state)); } catch (e) {}
    };
    zone.querySelectorAll('.question').forEach((row, i) => {
      const saved = savedAnswers[i];
      if (saved) {
        if (saved.choice != null) { const r = row.querySelector(`input[type="radio"][value="${saved.choice}"]`); if (r) r.checked = true; }
        (saved.choices || []).forEach(v => { const b = row.querySelector(`.multi-choice[value="${v}"]`); if (b) b.checked = true; });
        const text = row.querySelector('.answer-text');
        if (text && saved.text) text.value = saved.text;
      }
      row.querySelectorAll('input, textarea').forEach(el => el.addEventListener('change', persistAnswers));
      const text = row.querySelector('.answer-text');
      if (text) text.addEventListener('input', persistAnswers);
    });
    // 1.0.43: kesyon a de repons — maksimòm de (2) chwa. Lè de chwazi,
    // lòt kaz yo dezaktive; si yon twazyèm ta pase kanmenm, nou retire l.
    zone.querySelectorAll('.question').forEach(row => {
      const boxes = [...row.querySelectorAll('.multi-choice')];
      if (!boxes.length) return;
      const refreshMultiLimit = (changed) => {
        let checked = boxes.filter(x => x.checked);
        if (checked.length > 2 && changed) {
          changed.checked = false;
          checked = boxes.filter(x => x.checked);
          showError(zone.querySelector('.assessment-error'),
            'Ou ka chwazi sèlman de (2) repons pou kesyon sa a.');
        }
        boxes.forEach(x => { x.disabled = !x.checked && checked.length >= 2; });
        const counter = row.querySelector('.multi-count');
        if (counter) counter.textContent = checked.length + '/2 repons chwazi';
      };
      boxes.forEach(box => box.addEventListener('change', () => refreshMultiLimit(box)));
      refreshMultiLimit(null);
    });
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
    if (q.type === 'multi') {
      const sels = rows[i] ? [...rows[i].querySelectorAll('.multi-choice:checked')] : [];
      if (sels.length !== 2) return showError(zone.querySelector('.assessment-error'),
        'Kesyon ' + (i + 1) + ' : chwazi egzakteman de (2) repons.');
      answers.push({ questionId: q.id, choiceIndexes: sels.map(x => Number(x.value)) });
    } else if (q.type === 'mcq' || q.type === 'truefalse') {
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
    try { sessionStorage.removeItem('nevs-assessment-answers-' + zone.dataset.assessmentId); } catch (e) {}
    zone.innerHTML = `<p class="score">🎉 Apre koreksyon an — ${esc(resultPointsText(r))}</p>
      <p class="points-summary">🧮 Total ${kind === 'exam' ? 'egzamen an' : 'devwa a'} te <b>${esc(fmtPoints(r.totalPoints ?? r.maxScore ?? 0))} pwen</b> • Mwayèn ou : <b>${esc(r.averagePercent ?? r.percent ?? '')}%</b> (yo te mande ${esc(r.requiredAverage ?? r.passPercent ?? 50)}%)</p>
      ${r.pendingManual ? '<p>Gen repons tèks admin nan dwe korije manyèlman.</p>' : ''}
      ${r.passed === true ? '<p>Ou pase ! ✅ Ou fè mwayèn yo te mande a.</p>' : r.passed === false ? '<p>Ou poko fè mwayèn yo mande a. Revize leson yo epi reeseye.</p>' : ''}
      ${kind === 'devoir' ? '<p class="muted">Pwen devwa sa yo parèt apa — yo pa konte pou sètifika a. Se sèlman egzamen final la ki konte.</p>' : ''}
      ${data.certificate ? '<p>🎓 Felisitasyon ! Sètifika ou pare otomatikman — desann nan pati Sètifika a pou w telechaje l.</p>' : ''}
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
    <p class="cert-note">🎓 Nòt : sètifika a ap disponib otomatikman apre w pase egzamen final la, nan dènye sesyon an (${esc(lastLabel)}), si mwayèn final ou rive omwen ${esc(c.certificateMinAverage ?? 70)}% (${esc(c.certificateMinAverage20 ?? 14)}/20).</p>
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
const CERTIFICATE_TEMPLATE_PATH = '/certificate-template.jpg?v=1.0.55';
let certificateFontPromise = null;
function loadCertificateFont() {
  if (certificateFontPromise) return certificateFontPromise;
  certificateFontPromise = (async () => {
    try {
      if (!document.querySelector('link[data-certificate-font]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet'; link.dataset.certificateFont = '1';
        link.href = 'https://fonts.googleapis.com/css2?family=Pinyon+Script&display=swap';
        document.head.appendChild(link);
      }
      if (document.fonts && document.fonts.load) {
        await Promise.race([
          document.fonts.load('140px "Pinyon Script"'),
          new Promise(resolve => setTimeout(resolve, 3500)),
        ]);
      }
    } catch (e) { /* police cursive telefòn nan rete rezèv */ }
  })();
  return certificateFontPromise;
}
async function loadCertificateTemplate(templateUrl) {
  const res = await fetch(serverUrl() + (templateUrl || CERTIFICATE_TEMPLATE_PATH), { cache: 'force-cache' });
  if (!res.ok) throw new Error('certificate_template_unavailable');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
async function drawCertificate(cert) {
  // 1.0.50: modèl egzak RICKS la kòm fon (1536×1024), ak siyati
  // Directeur Général la anwo ba orizontal la epi sele NEVS la ant siyati yo.
  // SÈLMAN non elèv la chanje; tout rès modèl la rete jan l ye a.
  const [template] = await Promise.all([loadCertificateTemplate(cert.templateUrl), loadCertificateFont()]);
  const W = 1536, H = 1024;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  x.drawImage(template, 0, 0, W, H);
  const studentName = String(cert.studentName || myName() || '').trim();
  const family = '"Pinyon Script", "Brush Script MT", "Segoe Script", cursive';
  let size = 148;
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.font = `${size}px ${family}`;
  while (size > 52 && x.measureText(studentName).width > 780) {
    size -= 2; x.font = `${size}px ${family}`;
  }
  x.fillStyle = '#052068'; x.strokeStyle = '#052068';
  x.lineWidth = Math.max(1, size / 58); x.lineJoin = 'round';
  // Menm pozisyon ak « David Eliot » nan modèl la: sant x=821, baz y=490.
  x.strokeText(studentName, 821, 490);
  x.fillText(studentName, 821, 490);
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
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 561] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>');
  offsets[4] = offset;
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`);
  push(img); push('\nendstream\nendobj\n');
  const content = 'q 842 0 0 561 0 0 cm /Im1 Do Q';
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const xrefPos = offset;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  push(xref + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF');
  return new Blob(parts, { type: 'application/pdf' });
}
async function downloadCertificate(kind) {
  const cert = (currentCourse && currentCourse.certificateData) || {};
  try {
    const cv = await drawCertificate(cert);
    const base = 'Setifika-' + String(cert.studentName || 'NEVS').replace(/[^\wÀ-ÿ-]+/g, '-');
    if (kind === 'png') cv.toBlob(b => { triggerDownload(b, base + '.png'); toast('Sètifika imaj la telechaje 🎓'); }, 'image/png');
    else { triggerDownload(canvasToPdfBlob(cv), base + '.pdf'); toast('Sètifika PDF la telechaje 🎓'); }
  } catch (e) { toast('Nou pa ka prepare sètifika a kounye a. Verifye entènèt la epi reeseye.'); }
}

function bindCourseDetail(c, st) {
  $$('#course-detail .lesson-item').forEach(el =>
    el.addEventListener('click', () =>
      openLesson(c.lessons[Number(el.dataset.lesson)], $('#lesson-viewer-' + el.dataset.session))));
  $$('#course-detail [data-assessment-start]').forEach(b =>
    b.addEventListener('click', () => startAssessment(b.closest('.assessment-zone'))));
  // 1.0.36 Paramèt 1: louvri fichye devwa/egzamen an nan viewer dokiman an.
  $$('#course-detail [data-assessment-file]').forEach(b =>
    b.addEventListener('click', () => {
      const all = (c.sessions || []).flatMap(x => x.assignments || []);
      const a = all.find(x => String(x.id) === String(b.dataset.assessmentFile));
      const zone = document.querySelector('[data-assessment-file-zone="' + b.dataset.assessmentFile + '"]');
      if (a && a.file && zone) renderDocument(
        { title: a.file.filename || a.title, filename: a.file.filename,
          mime: a.file.mime, mediaId: a.file.mediaId, streamUrl: a.file.streamUrl }, zone);
    }));
  if (st.key === 'paid') refreshCertificate();
  const recheck = $('#pay-recheck');
  if (recheck) recheck.addEventListener('click', async () => { await loadCourses(); openCourse(c.id); });
  const copyBtn = $('#pay-copy-number');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(String(c.natcashNumber || '')); toast('Nimewo NatCash la kopye 📋'); }
    catch (e) { toast('Nimewo NatCash la : ' + (c.natcashNumber || '')); }
  });
  const proof = $('#pay-proof');
  if (proof) proof.addEventListener('change', () => {
    const f = proof.files[0]; const img = $('#pay-proof-preview');
    if (f) { img.src = URL.createObjectURL(f); img.classList.remove('hidden'); const n=$('#pay-proof-name'); if(n)n.textContent='✅ Foto prèv chwazi : '+f.name+' — kounye a peze 📤 Voye foto prèv la bay Admin nan.'; }
  });
  const submit = $('#pay-submit');
  if (submit) submit.addEventListener('click', async () => {
    const f = proof && proof.files[0];
    if (!f) { const pu=$('#proof-upload'); if(pu)pu.scrollIntoView({behavior:'smooth',block:'center'}); return showError($('#pay-error'), 'Peze gwo bouton 📸 Telechaje foto prèv peman an epi chwazi foto a anvan.'); }
    if (f.type && !/^image\//.test(f.type)) return showError($('#pay-error'), 'Prèv peman an dwe yon foto (imaj). Chwazi yon lòt foto.');
    if (f.size > 5 * 1024 * 1024) return showError($('#pay-error'), 'Foto prèv la twò gwo (limit 5 MB). Chwazi yon lòt foto.');
    const bar = $('#pay-progress'); bar.classList.remove('hidden'); bar.value = 0;
    submit.disabled = true;
    try {
      // 1.0.31: multipart streaming (pa base64/FileReader), montan = pri kou a.
      await apiUploadMultipart(`/courses/${encodeURIComponent(c.id)}/payment`,
        { mime: f.type || 'image/jpeg', amountHtg: c.priceHtg ?? c.price,
          note: ($('#pay-note') && $('#pay-note').value.trim()) || '' },
        f, p => { bar.value = p; });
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

/* 1.0.36: chan mwayèn minimòm sètifika a kreye nan app.js tou, paske OTA
   pa ka chanje index.html ansyen APK yo — admin nan dwe wè l san reenstale. */
function ensureCertMinInput() {
  if ($('#admin-course-cert-min')) return;
  const price = $('#admin-course-price'); if (!price) return;
  const label = document.createElement('label');
  label.innerHTML = 'Mwayèn minimòm pou sètifika (%)' +
    '<input id="admin-course-cert-min" inputmode="numeric" value="70" placeholder="Egzanp : 70 (= 14/20)">';
  const note = document.createElement('p');
  note.className = 'muted';
  note.textContent = 'Sètifika a ap soti otomatikman sèlman si mwayèn final elèv la rive nan nivo sa a (70% = 14/20 pa defo). Ou ka chanje l nenpòt lè.';
  const anchor = price.closest('label') || price;
  anchor.after(label); label.after(note);
}
function renderAdminCourses() {
  ensureCertMinInput();
  const zone = $('#admin-courses'); if (!zone) return;
  zone.innerHTML = courses.map(c => courseCard(c, `
    <p class="muted">🎓 Mwayèn minimòm pou sètifika : <b>${esc(c.certificateMinAverage ?? 70)}%</b> (${esc(c.certificateMinAverage20 ?? 14)}/20) — chanje l nan « Jere leson / devwa / egzamen » oswa « Modifye ».</p>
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
  ensureCertMinInput(); $('#admin-course-cert-min').value = c.certificateMinAverage ?? 70;
  $('#admin-course-desc').value = c.description || '';
  $('#admin-course-save').textContent = 'Sove modifikasyon yo';
  $('#admin-course-cancel').classList.remove('hidden');
  window.scrollTo(0, 0);
}
function resetCourseForm() {
  editingCourseId = null;
  $('#admin-course-form-title').textContent = 'Kreye yon kou';
  $('#admin-course-title').value = ''; $('#admin-course-price').value = ''; $('#admin-course-desc').value = '';
  ensureCertMinInput(); if ($('#admin-course-cert-min')) $('#admin-course-cert-min').value = 70;
  $('#admin-course-save').textContent = 'Kreye kou a';
  $('#admin-course-cancel').classList.add('hidden');
  showError($('#admin-course-error'), '');
}
async function saveCourse() {
  const title = $('#admin-course-title').value.trim();
  const price = Number($('#admin-course-price').value);
  const description = $('#admin-course-desc').value.trim();
  ensureCertMinInput();
  const certificateMinAverage = Math.round(Number(($('#admin-course-cert-min') || {}).value ?? 70));
  if (!(certificateMinAverage >= 1 && certificateMinAverage <= 100))
    return showError($('#admin-course-error'), 'Mwayèn minimòm pou sètifika a dwe ant 1 ak 100 (egzanp : 70 = 14/20).');
  if (!title) return showError($('#admin-course-error'), 'Ekri tit kou a.');
  if (!(price >= 0)) return showError($('#admin-course-error'), 'Ekri pri kou a an HTG (egzanp : 1500).');
  busy(true, editingCourseId ? 'N ap sove modifikasyon yo...' : 'N ap kreye kou a...');
  try {
    if (editingCourseId) await api('/admin/courses/' + encodeURIComponent(editingCourseId), { method: 'PUT', body: { title, description, priceHtg: price, certificateMinAverage } });
    else await api('/admin/courses', { method: 'POST', body: { title, description, priceHtg: price, certificateMinAverage } });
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
    <div class="card" id="manage-params-checklist"><h3>✅ Tout paramèt kou sa a</h3><p class="muted">N ap chaje paramèt yo...</p></div>
    <div class="card"><h3>🎓 Paramèt sètifika kou sa a</h3>
      <p class="muted">Paramèt sa a parèt nan tout kou, menm sa ki te kreye anvan yo.
        Sètifika a ap soti otomatikman sèlman si mwayèn egzamen final elèv la rive nan nivo sa a.
        Nòt devwa yo pa konte pou sètifika a.</p>
      <label>Mwayèn minimòm pou sètifika (%)<input id="manage-cert-min" inputmode="numeric" value="${esc(c.certificateMinAverage ?? 70)}" placeholder="Egzanp : 70 (= 14/20)"></label>
      <p id="manage-cert-min-error" class="error hidden"></p>
      <button class="btn gold" id="manage-cert-min-save">Sove mwayèn minimòm nan</button></div>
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
  $('#manage-cert-min-save').addEventListener('click', saveManageCertMin);
  $('#session-save').addEventListener('click', saveCourseSession);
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
    // 1.0.36: paramèt sètifika a soti nan sèvè a pou kou ki deja la yo tou.
    const certMinEl = $('#manage-cert-min');
    if (certMinEl && document.activeElement !== certMinEl)
      certMinEl.value = course.certificateMinAverage ?? 70;
    const known = courses.find(x => String(x.id) === String(id));
    if (known && course.certificateMinAverage != null) {
      known.certificateMinAverage = course.certificateMinAverage;
      known.certificateMinAverage20 = course.certificateMinAverage20;
    }
    renderManageSessions(preferredSelects);
    renderManageParamsChecklist(course);
    renderManageLessonsGrouped();
    // 1.0.42: tann chajman kesyon yo nan chan yo (ak re-ekstraksyon si
    // chan yo te vid) anvan nou fini — konsa chan yo pa janm rete vid
    // lè egzamen an deja sove.
    const extractedNow = await populateExistingIntoBuilders();
    if (extractedNow && String(manageCourseId) === String(id)) {
      try {
        const fresh = await api('/courses/' + encodeURIComponent(id));
        const fc = fresh.course || fresh;
        manageSessions = normalizeSessions(fresh.sessions || fc.sessions,
          fresh.lessons || fc.lessons || [], fresh.assessments || fc.assessments || []);
        renderManageSessions(preferredSelects);
        renderManageParamsChecklist(fc);
        renderManageLessonsGrouped();
      } catch (e) { /* lis yo rete jan yo ye */ }
    }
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
/* 1.0.39: TOUT paramèt yo parèt nan kou ki deja kreye yo, menm nan sesyon
   ki poko gen devwa/egzamen: kat Paramèt 1 + Paramèt 2 + pwen yo, ak
   bouton ki mennen admin nan dirèk nan konstriktè a pou sesyon sa a. */
function missingAssessmentHtml(s, si) {
  const hasDevoir = s.assignments.some(a => a.kind !== 'exam');
  const hasExam = s.assignments.some(a => a.kind === 'exam');
  const isLast = si === manageSessions.length - 1;
  const card = (kind) => `
      <div class="card existing-assessment missing-assessment">
        <p><b>${kind === 'exam' ? '🏆 Egzamen final' : '📝 Devwa'} — poko kreye nan sesyon sa a</b></p>
        <p class="muted">📄 Paramèt 1 — Fichye ${kind === 'exam' ? 'egzamen' : 'devwa'} a : poko gen fichye — kreye l anba a epi telechaje fichye a.</p>
        <p class="muted">🔑 Paramèt 2 — Fichye repons yo (koreksyon otomatik) : poko gen fichye repons — telechaje l nan konstriktè a. Elèv yo pa janm wè fichye repons sa a.</p>
        <p class="points-summary">🧮 <b>Pwen ${kind === 'exam' ? 'egzamen an' : 'devwa a'} :</b> ou ap mete kantite kesyon elèv la ap konpoze sou li ak pwen pou chak kesyon nan konstriktè a, total la ap kalkile otomatikman, epi apre koreksyon an elèv la ap wè pwen li fè sou total la.</p>
        <button class="btn gold big" data-create-assessment="${kind}" data-session-id="${esc(s.id ?? '')}">➕ Kreye ${kind === 'exam' ? 'egzamen final la' : 'devwa a'} pou sesyon sa a</button>
      </div>`;
  return (hasDevoir ? '' : card('devoir')) + (isLast && !hasExam ? card('exam') : '');
}
function gotoAssessmentBuilder(kind, sessionId) {
  const sel = document.getElementById(kind + '-session');
  if (sel && sessionId) sel.value = String(sessionId);
  const zone = document.getElementById('builder-' + kind);
  if (zone) zone.scrollIntoView({ behavior: 'smooth', block: 'start' });
  toast(kind === 'exam'
    ? '🏆 Kreye egzamen final la isit la : Paramèt 1 (fichye), kesyon yo, pwen yo, Paramèt 2 (fichye repons).'
    : '📝 Kreye devwa a isit la : Paramèt 1 (fichye), kesyon yo, pwen yo, Paramèt 2 (fichye repons).');
}
/* 1.0.39: lis verifikasyon tout paramèt kou a, anwo nan « Jere », pou
   admin nan wè tout bagay san l pa bezwen chèche nan chak sesyon. */
function renderManageParamsChecklist(course) {
  const zone = document.getElementById('manage-params-checklist'); if (!zone) return;
  const c = course || courses.find(x => String(x.id) === String(manageCourseId)) || {};
  const lines = [`<p>🎓 <b>Mwayèn minimòm pou sètifika : ${esc(c.certificateMinAverage ?? 70)}% (${esc(c.certificateMinAverage20 ?? 14)}/20)</b> — chanje l nan kat anba a. Nòt devwa yo pa konte; se sèlman egzamen final la.</p>`];
  manageSessions.forEach((s, si) => {
    const kinds = [['devoir', '📝 Devwa'], ['exam', '🏆 Egzamen final']];
    kinds.forEach(([kind, label]) => {
      const a = s.assignments.find(x => (x.kind === 'exam') === (kind === 'exam'));
      if (!a) {
        if (kind === 'devoir' || si === manageSessions.length - 1)
          lines.push(`<p>${label} (${esc(sessionLabel(s, si))}) : <b>poko kreye</b> — Paramèt 1, Paramèt 2 ak pwen yo ap parèt lè w kreye l anba a.</p>`);
        return;
      }
      const per = assessmentPointsPerQuestion(a);
      const composeCount = assessmentComposeQuestionCount(a);
      lines.push(`<p>${label} (${esc(sessionLabel(s, si))}) : ❓ elèv la konpoze sou <b>${esc(composeCount)} kesyon</b> • 📄 Paramèt 1 ${a.hasFile ? '✅ ' + esc(a.fileName || (a.file && a.file.filename) || 'fichye') : '❌ poko gen fichye'} • 🔑 Paramèt 2 ${a.answerFileName ? '✅ ' + esc(a.answerFileName) : a.hasAnswerKey ? '✅ repons anrejistre' : '❌ poko gen fichye repons'} • 🧮 ${per != null ? 'chak kesyon ' + esc(fmtPoints(per)) + ' pwen • ' : ''}total <b>${esc(fmtPoints(assessmentTotalPoints(a)))} pwen</b>${a.extraction ? ' • 📥 ekstraksyon fichye a : ' + (a.extraction.extractedCount ? '✅ ' + esc(a.extraction.extractedCount) + ' kesyon kreye otomatikman' : '⚠️ pa ekstrè — admin dwe revize') : ''}</p>`);
    });
  });
  zone.innerHTML = '<h3>✅ Tout paramèt kou sa a (kou ki deja kreye yo tou)</h3>' + lines.join('') +
    '<p class="muted">Desann nan sesyon yo anba a pou w mete/chanje chak paramèt : kantite kesyon elèv la konpoze sou li, fichye devwa/egzamen an, fichye repons yo, pwen chak kesyon.</p>';
}
function renderManageLessonsGrouped() {
  const zone = $('#manage-lessons'); if (!zone) return;
  // 1.0.23: admin nan ka klike leson/dokiman an pou l louvri (anvan, ranje
  // admin yo pa t gen okenn handler — klike pa t fè anyen, kontrèman ak
  // paj elèv la). Viewer a rete anba lis la nan panèl Admin nan.
  zone.innerHTML = manageSessions.map((s, si) => `
    <h4 class="session-group-title">${esc(sessionLabel(s, si))}</h4>
    ${s.lessons.length ? s.lessons.map((l, li) => `
      <div class="admin-lesson-row">
        <button class="admin-lesson-open" data-open-lesson="${si}:${li}">${l.kind === 'document' ? '📄' : l.kind === 'text' ? '📝' : '🎬'} ${esc(l.title || '')} <span class="muted">— peze pou louvri</span></button>
        ${l.id != null ? `<button class="btn small danger" data-delete-lesson="${esc(l.id)}">🗑 Efase</button>` : ''}
      </div>`).join('') : '<p class="muted">Poko gen leson nan sesyon sa a.</p>'}
    ${missingAssessmentHtml(s, si)}
    ${s.assignments.map(a => `
      <div class="card existing-assessment">
        <p><b>${a.kind === 'exam' ? '🏆 Egzamen final' : '📝 Devwa'}${a.title ? ' — ' + esc(a.title) : ''}</b>
          <span class="muted">• mwayèn yo mande : ${esc(a.passPercent ?? a.requiredAverage ?? 50)}%</span></p>
        ${assessmentPointsSummaryHtml(a, a.kind)}
        <div class="points-editor">
          <label>Kantite kesyon elèv la ap konpoze sou li<input id="existing-count-${esc(a.id)}" inputmode="numeric" value="${esc(assessmentComposeQuestionCount(a))}" placeholder="Egzanp : 20"></label>
          <label>Pwen pou chak kesyon<input id="existing-points-${esc(a.id)}" inputmode="decimal" value="${assessmentPointsPerQuestion(a) != null ? esc(fmtPoints(assessmentPointsPerQuestion(a)).replace(',', '.')) : ''}" placeholder="Egzanp : 1"></label>
          <button class="btn small primary" data-existing-points="${esc(a.id)}" data-kind="${esc(a.kind)}" data-actual-count="${esc(a.actualQuestionCount ?? a.questionCount ?? assessmentComposeQuestionCount(a))}">🧮 Sove kantite kesyon + pwen yo</button>
          <p class="muted">Kantite kesyon an dwe matche ak vrè kantite kesyon ki nan ${a.kind === 'exam' ? 'egzamen' : 'devwa'} sa a (${esc(a.actualQuestionCount ?? a.questionCount ?? assessmentComposeQuestionCount(a))} kesyon). Si w chanje pwen an, tout kesyon yo ap vo menm kantite pwen, epi total la ap rekalkile otomatikman. Elèv la ap wè kantite kesyon an + pwen yo otomatikman.</p>
        </div>
        <p class="muted">📄 Paramèt 1 — Fichye ${a.kind === 'exam' ? 'egzamen' : 'devwa'} a : ${a.hasFile ? '<b>' + esc(a.fileName || (a.file && a.file.filename) || 'fichye') + '</b>' : 'poko gen fichye — ajoute l isit la, menm si ' + (a.kind === 'exam' ? 'egzamen' : 'devwa') + ' an te kreye anvan.'}</p>
        <label class="answer-upload-btn param1-upload-btn" for="existing-file-${esc(a.id)}">📄 ${a.hasFile ? 'Chanje' : 'Chwazi'} fichye ${a.kind === 'exam' ? 'egzamen' : 'devwa'} a (Paramèt 1)<br><span>PDF, imaj oswa tèks — peze isit la pou pran l sou telefòn ou, li ap monte otomatikman</span></label>
        <input class="answer-file-input" type="file" id="existing-file-${esc(a.id)}" accept="*/*" data-existing-file-input="${esc(a.id)}" data-kind="${esc(a.kind)}">
        <p class="answer-selected hidden" id="existing-file-name-${esc(a.id)}"></p>
        <p class="muted">❓ Kesyon elèv yo ap reponn : <b>${esc(a.actualQuestionCount ?? a.questionCount ?? 0)} kesyon ranpli</b>${a.extraction ? (a.extraction.extractedCount ? ' • ✅ ' + esc(a.extraction.extractedCount) + ' kesyon ekstrè nan fichye a' : ' • ⚠️ kesyon yo poko ekstrè nan fichye a') : (a.hasFile ? ' • ⚠️ fichye a monte anvan ekstraksyon an — peze bouton anba a' : '')}</p>
        ${a.hasFile ? `<button class="btn small primary" data-re-extract="${esc(a.id)}" data-kind="${esc(a.kind)}">📥 Re-ekstrè kesyon yo nan fichye a</button>` : ''}
        <button class="btn small" data-load-builder="${esc(a.id)}" data-kind="${esc(a.kind)}">✏️ Louvri kesyon yo nan chan yo</button>
        <button class="btn small primary" data-preview-questions="${esc(a.id)}" data-kind="${esc(a.kind)}">👁️ Wè kesyon elèv yo ap jwenn (${esc(a.actualQuestionCount ?? a.questionCount ?? 0)} kesyon)</button>
        <div class="assessment-preview hidden" id="preview-${esc(a.id)}"></div>
        <p class="muted">🔑 Paramèt 2 — Fichye repons yo (koreksyon otomatik) : ${a.answerFileName ? '<b>' + esc(a.answerFileName) + '</b>' : a.hasAnswerKey ? 'repons yo anrejistre' : 'poko gen fichye repons — ajoute l isit la pou koreksyon an fèt otomatikman.'} Elèv yo pa janm wè fichye repons sa a.</p>
        <label class="answer-upload-btn" for="existing-answer-${esc(a.id)}">🔑 ${a.answerFileName || a.hasAnswerKey ? 'Chanje' : 'Chwazi'} fichye repons yo<br><span>PDF, TXT oswa DOCX — peze isit la pou pran l sou telefòn ou</span></label>
        <input class="answer-file-input" type="file" id="existing-answer-${esc(a.id)}" accept="*/*" data-existing-answer-input="${esc(a.id)}" data-kind="${esc(a.kind)}">
        <p class="answer-selected hidden" id="existing-answer-name-${esc(a.id)}"></p>
      </div>`).join('')}
  `).join('') + '<div class="lesson-viewer" id="manage-lesson-viewer"></div>';
  zone.querySelectorAll('[data-open-lesson]').forEach(b =>
    b.addEventListener('click', () => {
      const [si, li] = String(b.dataset.openLesson).split(':').map(Number);
      const lesson = manageSessions[si] && manageSessions[si].lessons[li];
      if (lesson) openLesson(lesson, $('#manage-lesson-viewer'));
    }));
  zone.querySelectorAll('[data-delete-lesson]').forEach(b =>
    b.addEventListener('click', () => deleteLesson(b.dataset.deleteLesson)));
  zone.querySelectorAll('[data-existing-file-input]').forEach(inp =>
    inp.addEventListener('change', () => {
      const nameEl = document.getElementById('existing-file-name-' + inp.dataset.existingFileInput);
      if (nameEl && inp.files && inp.files[0]) { nameEl.textContent = '📄 ' + inp.files[0].name + ' — n ap voye l...'; nameEl.classList.remove('hidden'); }
      if (inp.files && inp.files[0]) uploadExistingAssessmentParam(inp.dataset.existingFileInput, inp.dataset.kind, 'file');
    }));
  zone.querySelectorAll('[data-create-assessment]').forEach(b =>
    b.addEventListener('click', () => gotoAssessmentBuilder(b.dataset.createAssessment, b.dataset.sessionId)));
  zone.querySelectorAll('[data-existing-answer-input]').forEach(inp =>
    inp.addEventListener('change', () => {
      const nameEl = document.getElementById('existing-answer-name-' + inp.dataset.existingAnswerInput);
      if (nameEl && inp.files && inp.files[0]) { nameEl.textContent = '📄 ' + inp.files[0].name + ' — n ap voye l...'; nameEl.classList.remove('hidden'); }
      if (inp.files && inp.files[0]) uploadExistingAssessmentParam(inp.dataset.existingAnswerInput, inp.dataset.kind, 'answer');
    }));
  zone.querySelectorAll('[data-load-builder]').forEach(b =>
    b.addEventListener('click', async () => {
      try {
        const data = await api('/admin/assessments/' + encodeURIComponent(b.dataset.loadBuilder) + '/builder');
        const a = data.assessment || {};
        const n = populateBuilderQuestions(b.dataset.kind, a.questions || [],
          { title: a.title, passPercent: a.passPercent, sessionId: a.sessionId, assessmentId: a.id });
        toast(n ? '✅ ' + n + ' kesyon ranpli nan chan yo anba a.' : '⚠️ Poko gen kesyon sove.');
        const zone2 = document.getElementById('builder-' + b.dataset.kind);
        if (zone2) zone2.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (e) { toast(creoleError(e)); }
    }));
  zone.querySelectorAll('[data-preview-questions]').forEach(b =>
    b.addEventListener('click', () => previewAssessmentQuestions(b.dataset.previewQuestions, b.dataset.kind, b)));
  zone.querySelectorAll('[data-re-extract]').forEach(b =>
    b.addEventListener('click', () => reExtractAssessmentQuestions(b.dataset.reExtract, b.dataset.kind)));
  zone.querySelectorAll('[data-existing-points]').forEach(b =>
    b.addEventListener('click', () => saveExistingAssessmentPoints(b.dataset.existingPoints, b.dataset.kind, b.dataset.actualCount)));
}
/* 1.0.36: paramèt yo nan kou ki deja kreye yo — sove mwayèn minimòm
   sètifika a depi nan « Jere » kou a, san touche tit/pri/deskripsyon an. */
async function saveManageCertMin() {
  const el = $('#manage-cert-min');
  const certificateMinAverage = Math.round(Number(el && el.value));
  if (!(certificateMinAverage >= 1 && certificateMinAverage <= 100))
    return showError($('#manage-cert-min-error'), 'Mwayèn minimòm pou sètifika a dwe ant 1 ak 100 (egzanp : 70 = 14/20).');
  showError($('#manage-cert-min-error'), '');
  busy(true, 'N ap sove mwayèn minimòm nan...');
  try {
    const data = await api('/admin/courses/' + encodeURIComponent(manageCourseId),
      { method: 'PUT', body: { certificateMinAverage } });
    const saved = (data.course && data.course.certificateMinAverage) ?? certificateMinAverage;
    const known = courses.find(x => String(x.id) === String(manageCourseId));
    if (known) { known.certificateMinAverage = saved;
      known.certificateMinAverage20 = data.course && data.course.certificateMinAverage20; }
    if (el) el.value = saved;
    toast('Mwayèn minimòm sètifika a sove : ' + saved + '% 🎓');
  } catch (e) { showError($('#manage-cert-min-error'), creoleError(e)); }
  finally { busy(false); }
}
/* 1.0.36: ajoute/chanje Paramèt 1 (fichye) oswa Paramèt 2 (repons) sou yon
   devwa/egzamen ki deja kreye nan yon kou ki deja la, san rekreyel. */
async function uploadExistingAssessmentParam(assessmentId, kind, which) {
  const input = document.getElementById((which === 'answer' ? 'existing-answer-' : 'existing-file-') + assessmentId);
  const file = input && input.files && input.files[0];
  if (!file) return toast(which === 'answer'
    ? 'Chwazi fichye repons yo anvan (PDF, .txt oswa .docx, yon repons pa liy).'
    : 'Chwazi fichye ' + (kind === 'exam' ? 'egzamen' : 'devwa') + ' a anvan.');
  busy(true, 'N ap voye fichye a...');
  try {
    if (which === 'answer') {
      const key = await apiUploadMultipart(`/admin/assessments/${encodeURIComponent(assessmentId)}/answer-file`, {}, file);
      toast('Repons yo anrejistre : ' + key.applied + '/' + key.total + ' kesyon — koreksyon otomatik pare 🔑' +
        (key.unmatched && key.unmatched.length ? ' (kesyon san repons : ' + key.unmatched.join(', ') + ')' : ''));
    } else {
      const up = await apiUploadMultipart(`/admin/assessments/${encodeURIComponent(assessmentId)}/file`, {}, file);
      const ex = up.extraction || {};
      toast(ex.extractedCount
        ? '✅ ' + ex.extractedCount + ' kesyon ekstrè otomatikman nan fichye a epi kreye pou elèv yo.' +
          (ex.needsReview ? ' ⚠️ Admin dwe revize : ' + (ex.warnings || []).join(' ') : '')
        : '⚠️ Fichye a monte, men kesyon yo pa t ka ekstrè otomatikman — admin dwe revize. ' +
          ((ex.warnings || []).join(' ') || 'Mete kesyon nimewote ak chwa A. B. C. D., oswa kreye yo manyèlman.'));
    }
    await loadManageCourse(manageCourseId);
  } catch (e) { toast(creoleError(e)); }
  finally { busy(false); }
}



/* 1.0.42: Admin preview — lis tout kesyon yo egzakteman jan elèv la ap
   jwenn yo (chwa, kalite, pwen), san repons yo. */
const QUESTION_TYPE_LABELS = { mcq: 'Chwa miltip (yon repons)', multi: 'Chwa miltip a de repons',
  truefalse: 'Vrai ou faux', text: 'Repons kout (tèks)' };
async function previewAssessmentQuestions(assessmentId, kind, btn) {
  const zone = document.getElementById('preview-' + assessmentId);
  if (!zone) return;
  if (!zone.classList.contains('hidden') && zone.innerHTML) {
    zone.classList.add('hidden');
    if (btn) btn.textContent = btn.textContent.replace('🙈 Kache', '👁️ Wè');
    return;
  }
  busy(true, 'N ap chaje kesyon elèv yo...');
  try {
    const data = await api('/admin/assessments/' + encodeURIComponent(assessmentId) + '/preview');
    const a = data.assessment || {};
    const qs = a.questions || [];
    zone.innerHTML = `<div class="card">
      <h4>👁️ Kesyon elèv yo ap jwenn — ${esc(qs.length)} kesyon • Total : ${esc(fmtPoints(a.totalPoints ?? a.maxScore ?? 0))} pwen</h4>
      <p class="muted">Se konsa elèv la wè ${kind === 'exam' ? 'egzamen' : 'devwa'} an lè l louvri l. Repons yo pa parèt isit la.</p>
      ${qs.length ? qs.map((q, i) => {
        const qType = normalizedQuestionType(q);
        return `
        <div class="preview-question">
          <p><b>${i + 1}. ${esc(cleanQuestionText(q.prompt))}</b></p>
          <p class="muted">${esc(QUESTION_TYPE_LABELS[qType] || qType)} • kesyon sa a vo ${esc(fmtPoints(q.points))} pwen</p>
          ${questionChoiceInstruction(q) ? '<p class="muted">' + questionChoiceInstruction(q) + (qType === 'multi' ? ' <span class="multi-count">0/2 repons chwazi</span>' : '') + '</p>' : ''}
          ${qType === 'mcq' || qType === 'truefalse'
            ? (q.options || []).map((ch, j) => studentChoiceHtml(ch, j,
                `<input type="radio" class="single-choice" name="preview-${esc(assessmentId)}-q${i}-${esc(q.id || i)}" value="${j}" disabled>`)).join('')
            : qType === 'multi'
            ? (q.options || []).map((ch, j) => studentChoiceHtml(ch, j,
                `<input type="checkbox" class="multi-choice" data-max-choices="2" value="${j}" disabled>`)).join('')
            : '<p class="muted">✍️ Elèv la ekri repons kout li a isit la.</p>'}
        </div>`;
      }).join('')
        : '<p>⚠️ Poko gen kesyon ranpli. Telechaje fichye a (Paramèt 1) oswa peze « 📥 Re-ekstrè kesyon yo nan fichye a ».</p>'}
    </div>`;
    zone.classList.remove('hidden');
    if (btn) btn.textContent = btn.textContent.replace('👁️ Wè', '🙈 Kache');
    zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (e) { toast(creoleError(e)); }
  finally { busy(false); }
}

/* 1.0.42: re-ekstrè kesyon yo nan fichye Paramèt 1 ki deja monte a,
   san re-telechaje — chan kesyon elèv yo ranpli otomatikman. */
async function reExtractAssessmentQuestions(assessmentId, kind) {
  busy(true, 'N ap ekstrè kesyon yo nan fichye a...');
  try {
    const up = await api('/admin/assessments/' + encodeURIComponent(assessmentId) + '/re-extract',
      { method: 'POST', body: {} });
    const ex = up.extraction || {};
    toast(ex.extractedCount
      ? '✅ ' + ex.extractedCount + ' kesyon ekstrè nan fichye a — chan kesyon elèv yo ranpli kounye a.' +
        (ex.needsReview ? ' ⚠️ Admin dwe revize : ' + (ex.warnings || []).join(' ') : '')
      : '⚠️ Nou pa rekonèt kesyon estriktire nan fichye a — admin dwe revize. ' +
        ((ex.warnings || []).join(' ') || 'Mete kesyon nimewote ak chwa A. B. C. D.'));
    await loadManageCourse(manageCourseId);
  } catch (e) { toast(creoleError(e)); }
  finally { busy(false); }
}

/* 1.0.37: admin chanje pwen chak kesyon sou yon devwa/egzamen ki deja
   kreye; total la rekalkile epi elèv/admin wè l touswit. */
async function saveExistingAssessmentPoints(assessmentId, kind, actualCount) {
  const input = document.getElementById('existing-points-' + assessmentId);
  const countInput = document.getElementById('existing-count-' + assessmentId);
  const composeQuestionCount = Number(countInput && countInput.value);
  if (!(Number.isInteger(composeQuestionCount) && composeQuestionCount >= 1 && composeQuestionCount <= 200))
    return toast('Kantite kesyon elèv la ap konpoze sou li dwe yon nonb antye ant 1 ak 200 (egzanp : 20).');
  if (Number(actualCount) && composeQuestionCount !== Number(actualCount))
    return toast('Kantite kesyon ou mete a (' + composeQuestionCount + ') pa matche ak vrè kantite kesyon ki nan ' +
      (kind === 'exam' ? 'egzamen' : 'devwa') + ' sa a (' + actualCount + ' kesyon). Korije kantite a.');
  const pointsPerQuestion = Number(String((input && input.value) || '').replace(',', '.'));
  if (!(pointsPerQuestion > 0 && pointsPerQuestion <= 1000))
    return toast('Pwen pou chak kesyon dwe pi gran pase 0 (egzanp : 1, 2 oswa 0,5).');
  busy(true, 'N ap sove pwen yo...');
  try {
    const data = await api('/admin/assessments/' + encodeURIComponent(assessmentId) + '/points',
      { method: 'PATCH', body: { pointsPerQuestion, composeQuestionCount } });
    const a = data.assessment || {};
    toast('Paramèt yo sove 🧮 Elèv la konpoze sou ' + (a.composeQuestionCount ?? composeQuestionCount) +
      ' kesyon • Chak kesyon vo ' + fmtPoints(a.pointsPerQuestion ?? pointsPerQuestion) +
      ' pwen • Total ' + (kind === 'exam' ? 'egzamen an' : 'devwa a') + ' : ' +
      fmtPoints(a.totalPoints ?? a.maxScore ?? 0) + ' pwen.');
    await loadManageCourse(manageCourseId);
  } catch (e) { toast(creoleError(e)); }
  finally { busy(false); }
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
/* Named saveCourseSession (NOT saveSession): a second saveSession here
   shadowed the auth saveSession(tok,user) above, so the login token was
   never saved and the Admin panel said 'Ou pa konekte...'. */
async function saveCourseSession() {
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
  const selectedFiles = [...fileEl.files];
  const seenFiles = new Set(); const files = [];
  for (const f of selectedFiles) { const k=f.name.toLowerCase()+'|'+f.size;
    if (seenFiles.has(k)) toast('♻️ Doublon retire otomatikman : ' + f.name); else {seenFiles.add(k);files.push(f);} }
  if (!files.length) return toast(isVideo ? 'Chwazi omwen yon videyo nan galri ou anvan.' : 'Chwazi yon dokiman anvan.');
  btn.disabled = true;
  bar.classList.remove('hidden'); bar.value = 0;
  let okCount = 0;
  const failures = [];
  const lines = files.map((f, idx) => `${idx + 1}/${files.length} ${f.name} (${(f.size/1048576).toFixed(1)} MB) : ap tann…`);
  const renderLines = () => { if (statusEl) statusEl.innerHTML = lines.map(x => esc(x)).join('<br>'); };
  renderLines();
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const typed = titleEl.value.trim();
    const base = file.name.replace(/\.[^.]+$/, '');
    const title = files.length > 1 ? (typed ? typed + ' ' + (i + 1) : base) : (typed || base);
    const setProgress = p => {
      bar.value = Math.round(((i + p / 100) / files.length) * 100);
      lines[i] = `${i + 1}/${files.length} ${file.name} — ${p}%`;
      renderLines();
    };
    let lastErr = null, done = false, duplicate = false;
    try {
      if (file.size > (isVideo ? 200 : 20) * 1024 * 1024) throw new Error('invalid_or_too_large_file');
      setProgress(0);
      const result = await apiUploadResumable(manageCourseId,
        { title, kind: type, sessionId: sessionId != null ? sessionId : undefined,
          mime: file.type || (isVideo ? 'video/mp4' : 'application/pdf') },
        file, setProgress, attempt => {
          lines[i] = `${i + 1}/${files.length} ${file.name} — koneksyon koupe, n ap reprann (reeseye ${attempt}/8)…`; renderLines();
        });
      duplicate = !!result.duplicate; done = true;
    } catch (e) { lastErr = e; }
    if (done && duplicate) { okCount++; lines[i] = `♻️ ${i + 1}/${files.length} ${file.name} — doublon, li deja nan sesyon an, nou sote l`; }
    else if (done) { okCount++; lines[i] = `✅ ${i + 1}/${files.length} ${file.name} — monte`; }
    else { failures.push(file.name); lines[i] = `❌ ${i + 1}/${files.length} ${file.name} — ${creoleError(lastErr)}`; }
    renderLines();
  }
  btn.disabled = false;
  bar.value = 100;
  if (okCount) {
    toast(isVideo ? okCount + '/' + files.length + ' videyo monte 🎬' : 'Dokiman an ajoute 📄');
    titleEl.value = '';
    if (!failures.length) fileEl.value = '';
    loadManageCourse(manageCourseId);
  }
  if (failures.length)
    toast(failures.length + ' fichye pa monte — gade rezon an anba bouton an, epi reeseye yo.');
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
        ' : pwen fè ' + fmtPoints(sub.pointsEarned ?? sub.score) + ' / total ' +
        fmtPoints(sub.totalPoints ?? sub.maxScore) + ' pwen (' + sub.percent + '%)').join(' • ');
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
    <label>Mwayèn yo mande pou pase (%)<input id="${kind}-pass" inputmode="numeric" value="50"></label>
    <div class="card points-builder">
      <h4>🧮 Kantite kesyon + pwen ${kind === 'exam' ? 'egzamen an' : 'devwa a'}</h4>
      <label>Kantite kesyon elèv la ap konpoze sou li<input id="${kind}-question-count" inputmode="numeric" value="1"></label>
      <label>Pwen pou chak kesyon<input id="${kind}-points-per-question" inputmode="decimal" value="1"></label>
      <p class="points-summary" id="${kind}-points-total">Elèv la ap konpoze sou <b>1 kesyon</b> • Total ${kind === 'exam' ? 'egzamen an' : 'devwa a'} : <b>1 pwen</b></p>
      <p class="muted">Lè w mete kantite kesyon an, app la kreye menm kantite espas kesyon anba a otomatikman. Lè w chanje pwen pou chak kesyon an, tout kesyon yo pran valè sa a. Ou ka toujou ajiste pwen yon kesyon apa anba a. Elèv la ap wè kantite kesyon an + pwen yo otomatikman, epi apre koreksyon an konbyen pwen li fè sou total la.</p>
    </div>
    <div class="card">
      <h4>📄 Paramèt 1 — Fichye ${kind === 'exam' ? 'egzamen' : 'devwa'} a</h4>
      <p class="muted">Telechaje fichye ${kind === 'exam' ? 'egzamen' : 'devwa'} a (PDF, TXT oswa DOCX) : app la ap <b>ekstrè kesyon yo otomatikman</b> (choix multiple, vrai/faux, repons kout, de repons) epi kreye chan elèv yo. Ou ka kite kesyon manyèl yo vid si fichye a gen kesyon yo. Elèv yo ap li fichye a anndan app la tou.</p>
      <label class="answer-upload-btn param1-upload-btn" for="${kind}-file">📄 Chwazi fichye ${kind === 'exam' ? 'egzamen' : 'devwa'} a (Paramèt 1)<br><span>PDF, TXT oswa DOCX — kesyon yo ap kreye otomatikman, peze isit la pou pran l sou telefòn ou</span></label>
      <input class="answer-file-input" type="file" id="${kind}-file" accept="*/*">
      <p class="answer-selected hidden" id="${kind}-file-name"></p>
    </div>
    <h4>❓ Kesyon elèv yo ap reponn</h4>
    <p class="builder-load-status" id="${kind}-builder-status">⏳ N ap chaje kesyon ${kind === 'exam' ? 'egzamen' : 'devwa'} ki deja sove a nan chan yo...</p>
    <div id="${kind}-questions"></div>
    <button class="btn" id="${kind}-add-q">➕ Ajoute yon kesyon</button>
    <div class="card">
      <h4>🔑 Paramèt 2 — Fichye repons yo (koreksyon otomatik)</h4>
      <p class="muted">Telechaje fichye repons yo (PDF, .txt oswa .docx), yon repons pa liy nan lòd kesyon yo. Egzanp :<br>
      <b>1. B</b> (chwa miltip : lèt bon chwa a)<br><b>2. Pòtoprens</b> (kesyon tèks : bon repons lan)<br>
      App la ap korije ${kind === 'exam' ? 'egzamen' : 'devwa'} chak elèv otomatikman epi ba li pwen li touswit. Elèv yo pa janm wè fichye repons sa a.</p>
      <label class="answer-upload-btn" for="${kind}-answer-file">🔑 Chwazi fichye repons yo<br><span>PDF, TXT oswa DOCX — peze isit la pou pran l sou telefòn ou</span></label>
      <input class="answer-file-input" type="file" id="${kind}-answer-file" accept="*/*">
      <p class="answer-selected hidden" id="${kind}-answer-name"></p>
    </div>
    <p id="${kind}-builder-error" class="error hidden"></p>
    <button class="btn gold big" id="${kind}-save">Sove ${kind === 'devoir' ? 'devwa a' : 'egzamen an'}</button>`;
  addQuestionRow(kind);
  updateBuilderPointsTotal(kind);
  $('#' + kind + '-points-per-question').addEventListener('input', e => {
    const v = e.target.value;
    $$('#' + kind + '-questions .q-points-in').forEach(inp => { inp.value = v; });
    updateBuilderPointsTotal(kind);
  });
  $('#' + kind + '-question-count').addEventListener('input', e => syncBuilderQuestionCount(kind, e.target.value));
  $('#' + kind + '-add-q').addEventListener('click', () => addQuestionRow(kind));
  $('#' + kind + '-file').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; const n = $('#' + kind + '-file-name');
    if (n && f) { n.textContent = '📄 ' + f.name + ' — n ap ekstrè kesyon yo nan chan yo...'; n.classList.remove('hidden'); }
    if (f) extractFileIntoBuilder(kind, f);
  });
  $('#' + kind + '-answer-file').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; const n = $('#' + kind + '-answer-name');
    if (n && f) { n.textContent = '📄 ' + f.name + ' — n ap mete bon repons yo nan chan yo...'; n.classList.remove('hidden'); }
    if (f) extractAnswersIntoBuilder(kind, f);
  });
  $('#' + kind + '-save').addEventListener('click', () => saveAssessment(kind));
  // 1.0.42: chanje sesyon an chaje devwa/egzamen sesyon sa a nan chan yo;
  // tape nan chan yo make yo "dirty" pou yon rafrechisman pa efase sa admin nan ap ekri.
  const sessSel = document.getElementById(kind + '-session');
  if (sessSel) sessSel.addEventListener('change', () => loadBuilderForSession(kind));
  const qwrap = $('#' + kind + '-questions');
  if (qwrap) qwrap.addEventListener('input', () => { qwrap.dataset.dirty = '1'; });
}

/* 1.0.42: ranpli chan konstriktè a dirèkteman ak kesyon ekstrè/sove yo —
   tèks, chwa, kalite, pwen ak bon repons, nan menm chan yo. */

/* 1.0.45: nan chan Admin nan tou, chak chwa parèt ak lèt li devan l
   (A. B. C. D.) nan pwòp chan li — menm jan elèv la wè l — pou seleksyon
   bon repons lan klè. Done yo rete menm jan (options san lèt). */
function stripChoicePrefix(text, index) {
  const letter = choiceLetter(index);
  return cleanQuestionText(String(text || '').trim().replace(new RegExp('^' + letter + '\\s*[.)\\-:]+\\s*', 'i'), ''));
}
function renderBuilderChoiceFields(row, options) {
  const wrap = row.querySelector('.q-choices-fields'); if (!wrap) return;
  const opts = (options && options.length ? options : ['', '', '', '']);
  wrap.innerHTML = opts.map((opt, i) =>
    '<label class="q-choice-row"><span class="q-choice-letter">' + choiceLetter(i) + '.</span>' +
    '<input class="q-choice-in" data-choice-index="' + i + '" value="' + esc(stripChoicePrefix(opt, i)) +
    '" placeholder="Repons ' + choiceLetter(i) + '"></label>').join('');
}
function readBuilderChoices(row) {
  return [...row.querySelectorAll('.q-choice-in')]
    .map((input, i) => stripChoicePrefix(input.value, i)).filter(Boolean);
}
function parseCorrectLetters(value, count) {
  const out = [];
  String(value || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).forEach(tok => {
    const idx = /^[A-Z]$/.test(tok) ? tok.charCodeAt(0) - 65 : Number(tok) - 1;
    if (Number.isInteger(idx) && idx >= 0 && idx < count && !out.includes(idx)) out.push(idx);
  });
  return out;
}
function populateBuilderQuestions(kind, questions, meta) {
  const wrap = $('#' + kind + '-questions'); if (!wrap || !questions || !questions.length) return 0;
  wrap.innerHTML = '';
  questions.forEach(q => {
    addQuestionRow(kind);
    const row = wrap.querySelectorAll('.q-builder')[wrap.querySelectorAll('.q-builder').length - 1];
    row.querySelector('.q-text-in').value = cleanQuestionText(q.prompt || '');
    const type = ['mcq', 'multi', 'truefalse', 'text'].includes(q.type) ? q.type : 'mcq';
    const typeSel = row.querySelector('.q-type-in');
    typeSel.value = type;
    typeSel.dispatchEvent(new Event('change'));
    if (type !== 'text') {
      renderBuilderChoiceFields(row, q.options && q.options.length ? q.options : ['Vrai', 'Faux']);
      const idxs = (q.correctIndexes && q.correctIndexes.length) ? q.correctIndexes
        : (Number.isInteger(q.correctIndex) ? [q.correctIndex] : [0]);
      row.querySelector('.q-correct-in').value = idxs.map(x => choiceLetter(x)).join(',');
    } else {
      row.querySelector('.q-expected-in').value = q.expectedAnswer || '';
    }
    if (q.points > 0) row.querySelector('.q-points-in').value = String(q.points).replace('.', ',');
  });
  const countInput = document.getElementById(kind + '-question-count');
  if (countInput) countInput.value = questions.length;
  if (meta) {
    if (meta.title) { const t = $('#' + kind + '-title'); if (t) t.value = meta.title; }
    if (meta.passPercent) { const p = $('#' + kind + '-pass'); if (p) p.value = meta.passPercent; }
    if (meta.sessionId) { const sel = document.getElementById(kind + '-session');
      if (sel) sel.value = String(meta.sessionId); }
    if (meta.assessmentId) wrap.dataset.populatedFor = String(meta.assessmentId);
  }
  delete wrap.dataset.dirty;
  setBuilderStatus(kind, '✅ ' + questions.length + ' kesyon chaje nan chan yo' +
    (meta && meta.title ? ' — « ' + meta.title + ' »' : '') +
    '. Ou pa bezwen rekreye l : modifye si w vle, epi sove.');
  updateBuilderPointsTotal(kind);
  return questions.length;
}
function builderQuestionsSnapshot(kind) {
  return $$('#' + kind + '-questions .q-builder').map(row => ({
    prompt: row.querySelector('.q-text-in').value.trim(),
    type: row.querySelector('.q-type-in').value,
    options: readBuilderChoices(row),
  })).filter(q => q.prompt);
}
async function extractFileIntoBuilder(kind, file) {
  busy(true, 'N ap ekstrè kesyon yo nan fichye a...');
  try {
    const data = await apiUploadMultipart('/admin/extract-questions', {}, file);
    const n = populateBuilderQuestions(kind, data.questions || []);
    const nameEl = $('#' + kind + '-file-name');
    if (nameEl) nameEl.textContent = '📄 ' + file.name + (n
      ? ' — ✅ ' + n + ' kesyon ranpli nan chan yo anba a. Verifye yo, epi sove.'
      : ' — ⚠️ nou pa rekonèt kesyon estriktire ladan l, admin dwe revize.');
    toast(n ? '✅ ' + n + ' kesyon ekstrè epi ranpli nan chan yo.'
      : '⚠️ Kesyon yo pa t ka ekstrè otomatikman — admin dwe revize. ' + ((data.warnings || []).join(' ')));
    const answerFile = ($('#' + kind + '-answer-file') || {}).files?.[0];
    if (n && answerFile) await extractAnswersIntoBuilder(kind, answerFile);
  } catch (e) { toast(creoleError(e)); }
  finally { busy(false); }
}
async function extractAnswersIntoBuilder(kind, file) {
  const qs = builderQuestionsSnapshot(kind);
  if (!qs.length) return;
  try {
    const data = await apiUploadMultipart('/admin/extract-answers',
      { questions: JSON.stringify(qs) }, file);
    const rows = $$('#' + kind + '-questions .q-builder');
    (data.answers || []).forEach(ans => {
      const row = rows[ans.index]; if (!row) return;
      if (ans.expectedAnswer) row.querySelector('.q-expected-in').value = ans.expectedAnswer;
      const idxs = (ans.correctIndexes && ans.correctIndexes.length) ? ans.correctIndexes
        : (Number.isInteger(ans.correctIndex) ? [ans.correctIndex] : []);
      if (idxs.length) row.querySelector('.q-correct-in').value = idxs.map(x => choiceLetter(x)).join(',');
    });
    const nameEl = $('#' + kind + '-answer-name');
    if (nameEl) nameEl.textContent = '📄 ' + file.name + ' — ✅ ' + (data.applied || 0) +
      '/' + (data.total || qs.length) + ' bon repons ranpli nan chan yo.';
    toast('🔑 ' + (data.applied || 0) + '/' + (data.total || qs.length) + ' bon repons ranpli nan chan yo.');
  } catch (e) { toast(creoleError(e)); }
}
/* 1.0.42: lè admin louvri « Jere » yon kou ki deja kreye, kesyon
   devwa/egzamen ki deja sove a ranpli chan konstriktè a OTOMATIKMAN —
   menm si rezime a di 0 kesyon (fichye monte anvan ekstraksyon an):
   lè sa a nou re-ekstrè fichye a otomatikman epi nou rechaje chan yo.
   Admin nan pa bezwen rekreye anyen, ni peze okenn bouton. */
function setBuilderStatus(kind, text, isError) {
  const el = document.getElementById(kind + '-builder-status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('error', !!isError);
}
function findExistingAssessment(kind, sessionId) {
  let found = null, fallback = null;
  manageSessions.forEach(s => (s.assignments || []).forEach(a => {
    if ((a.kind === 'exam') !== (kind === 'exam')) return;
    fallback = { a, s };
    if (sessionId && String(s.id) === String(sessionId)) found = { a, s };
    if (sessionId && a.sessionId && String(a.sessionId) === String(sessionId)) found = { a, s };
  }));
  return found || (sessionId ? null : fallback);
}
async function loadExistingIntoBuilder(kind, sessionId, force) {
  const wrap = $('#' + kind + '-questions'); if (!wrap) return 0;
  const found = findExistingAssessment(kind, sessionId);
  if (!found) {
    setBuilderStatus(kind, 'Poko gen ' + (kind === 'exam' ? 'egzamen final' : 'devwa') +
      ' sove nan sesyon sa a — kreye l isit la (Paramèt 1, kesyon yo, Paramèt 2).');
    return 0;
  }
  const a = found.a;
  // Pa efase sa admin nan ap ekri si se menm egzamen an ki deja nan chan yo.
  if (!force && wrap.dataset.dirty === '1' &&
      wrap.dataset.populatedFor === String(a.id)) return -1;
  setBuilderStatus(kind, '⏳ N ap chaje kesyon « ' + (a.title || '') + ' » yo nan chan yo...');
  try {
    let data = await api('/admin/assessments/' + encodeURIComponent(a.id) + '/builder');
    let view = data.assessment || {};
    let qs = view.questions || [];
    if (!qs.length && (a.hasFile || view.hasFile)) {
      // Fichye a la men chan yo vid: re-ekstrè otomatikman, san re-telechaje.
      setBuilderStatus(kind, '⏳ Chan yo vid men fichye a la — n ap ekstrè kesyon yo nan fichye a otomatikman...');
      const up = await api('/admin/assessments/' + encodeURIComponent(a.id) + '/re-extract',
        { method: 'POST', body: {} });
      view = up.assessment || view;
      qs = view.questions || [];
      if (!qs.length) {
        data = await api('/admin/assessments/' + encodeURIComponent(a.id) + '/builder');
        view = data.assessment || view; qs = view.questions || [];
      }
      if (qs.length) toast('✅ ' + qs.length + ' kesyon ekstrè nan fichye a epi ranpli nan chan yo.');
    }
    if (!qs.length) {
      wrap.dataset.populatedFor = String(a.id);
      setBuilderStatus(kind, '⚠️ « ' + (a.title || '') + ' » sove, men poko gen kesyon ladan l' +
        ((a.hasFile || view.hasFile)
          ? ' epi nou pa rekonèt kesyon estriktire nan fichye a — verifye fichye Paramèt 1 a (kesyon nimewote, chwa A. B. C. D.).'
          : ' — telechaje fichye Paramèt 1 a oswa ekri kesyon yo isit la, epi sove (li ap modifye menm ' +
            (kind === 'exam' ? 'egzamen' : 'devwa') + ' an, san rekreye).'), true);
      const t = $('#' + kind + '-title'); if (t && view.title) t.value = view.title;
      return 0;
    }
    const n = populateBuilderQuestions(kind, qs,
      { title: view.title, passPercent: view.passPercent,
        sessionId: view.sessionId || found.s.id, assessmentId: view.id || a.id });
    const saveBtn = $('#' + kind + '-save');
    if (saveBtn) saveBtn.textContent = 'Sove modifikasyon ' + (kind === 'exam' ? 'egzamen an' : 'devwa a') +
      ' (' + n + ' kesyon)';
    return n;
  } catch (e) {
    setBuilderStatus(kind, '⚠️ Nou pa ka chaje kesyon yo : ' + creoleError(e) +
      ' — fèmen epi relouvri kou a, oswa peze « ✏️ Louvri kesyon yo nan chan yo » anwo a.', true);
    return 0;
  }
}
async function loadBuilderForSession(kind) {
  const sel = document.getElementById(kind + '-session');
  const wrap = $('#' + kind + '-questions');
  if (wrap) { delete wrap.dataset.dirty; delete wrap.dataset.populatedFor; }
  await loadExistingIntoBuilder(kind, sel && sel.value, true);
}
async function populateExistingIntoBuilders() {
  let changed = false;
  for (const kind of ['devoir', 'exam']) {
    const sel = document.getElementById(kind + '-session');
    const before = findExistingAssessment(kind, sel && sel.value) ||
      findExistingAssessment(kind, null);
    const beforeCount = before ? (before.a.actualQuestionCount ?? before.a.questionCount ?? 0) : 0;
    const n = await loadExistingIntoBuilder(kind, sel && sel.value, false);
    if (n > 0 && beforeCount !== n) changed = true;
    if (n === 0 && before && !(before.a.actualQuestionCount ?? before.a.questionCount)) {
      // dènye chans: nenpòt sesyon, si seleksyon sesyon an pa t matche
      const n2 = await loadExistingIntoBuilder(kind, null, false);
      if (n2 > 0) changed = true;
    }
  }
  return changed;
}

function updateBuilderPointsTotal(kind) {
  const el = document.getElementById(kind + '-points-total');
  const rows = $$('#' + kind + '-questions .q-builder');
  const countInput = document.getElementById(kind + '-question-count');
  if (countInput && document.activeElement !== countInput) countInput.value = rows.length || 1;
  if (!el) return;
  const total = rows.reduce((sum, row) => {
    const v = Number(String(row.querySelector('.q-points-in').value || '').replace(',', '.'));
    return sum + (Number.isFinite(v) && v > 0 ? v : 0);
  }, 0);
  const per = Number(String((document.getElementById(kind + '-points-per-question') || {}).value || '').replace(',', '.'));
  el.innerHTML = 'Elèv la ap konpoze sou <b>' + rows.length + ' kesyon</b>' +
    (per > 0 ? ' • Chak kesyon vo <b>' + esc(fmtPoints(per)) + ' pwen</b>' : '') +
    ' • Total ' + (kind === 'exam' ? 'egzamen an' : 'devwa a') + ' : <b>' +
    esc(fmtPoints(total)) + ' pwen</b>';
}
/* 1.0.40: admin mete kantite kesyon an, espas kesyon yo swiv otomatikman. */
function syncBuilderQuestionCount(kind, rawValue) {
  const wanted = Number(rawValue);
  if (!(Number.isInteger(wanted) && wanted >= 1 && wanted <= 200)) return;
  let rows = $$('#' + kind + '-questions .q-builder');
  while (rows.length < wanted) { addQuestionRow(kind); rows = $$('#' + kind + '-questions .q-builder'); }
  while (rows.length > wanted) { rows[rows.length - 1].remove(); rows = $$('#' + kind + '-questions .q-builder'); }
  updateBuilderPointsTotal(kind);
}
function addQuestionRow(kind) {
  const wrap = $('#' + kind + '-questions');
  const defaultPoints = (document.getElementById(kind + '-points-per-question') || {}).value || '1';
  const row = document.createElement('div');
  row.className = 'q-builder';
  row.innerHTML = `
    <label>Kesyon an<textarea class="q-text-in" rows="2" placeholder="Ekri kesyon an..."></textarea></label>
    <div class="row">
      <label>Kalite<select class="q-type-in">
        <option value="mcq">Chwa miltip (yon repons)</option>
        <option value="multi">Chwa miltip a de repons</option>
        <option value="truefalse">Vrai ou faux</option>
        <option value="text">Repons kout (tèks)</option></select></label>
      <label>Pwen kesyon sa a<input class="q-points-in" inputmode="decimal" value="${esc(defaultPoints)}"></label>
    </div>
    <div class="q-mcq">
      <div class="q-choices-label">Chwa yo — A. B. C. D. devan chak repons, menm jan elèv la ap wè yo</div>
      <div class="q-choices-fields"></div>
      <button type="button" class="btn small q-add-choice">➕ Ajoute yon chwa</button>
      <label>Lèt bon repons lan (egzanp : A; pou de repons : egzanp A,C)<input class="q-correct-in" value="A"></label>
    </div>
    <div class="q-textans hidden">
      <label>Bon repons yo atann nan<input class="q-expected-in" placeholder="Egzanp : Pòtoprens"></label>
    </div>
    <button class="btn small danger q-remove">Retire kesyon sa a</button>`;
  row.querySelector('.q-type-in').addEventListener('change', e => {
    const mcq = e.target.value !== 'text';
    row.querySelector('.q-mcq').classList.toggle('hidden', !mcq);
    row.querySelector('.q-textans').classList.toggle('hidden', mcq);
    if (e.target.value === 'truefalse') renderBuilderChoiceFields(row, ['Vrai', 'Faux']);
  });
  row.querySelector('.q-points-in').addEventListener('input', () => updateBuilderPointsTotal(kind));
  row.querySelector('.q-remove').addEventListener('click', () => { row.remove(); updateBuilderPointsTotal(kind); });
  renderBuilderChoiceFields(row, ['', '', '', '']);
  row.querySelector('.q-add-choice').addEventListener('click', () => {
    const current = [...row.querySelectorAll('.q-choice-in')].map(x => x.value);
    renderBuilderChoiceFields(row, [...current, '']);
  });
  wrap.appendChild(row);
  updateBuilderPointsTotal(kind);
}
async function saveAssessment(kind) {
  const rows = $$('#' + kind + '-questions .q-builder');
  const questions = [];
  for (const row of rows) {
    const text = row.querySelector('.q-text-in').value.trim();
    if (!text) continue;
    const type = row.querySelector('.q-type-in').value;
    const points = Number(String(row.querySelector('.q-points-in').value || '').replace(',', '.'));
    if (!(points > 0 && points <= 1000))
      return showError($('#' + kind + '-builder-error'), 'Pwen chak kesyon dwe pi gran pase 0 (egzanp : 1, 2 oswa 0,5).');
    if (type === 'mcq' || type === 'multi' || type === 'truefalse') {
      const choices = type === 'truefalse' ? ['Vrai', 'Faux'] : readBuilderChoices(row);
      if (choices.length < 2) return showError($('#' + kind + '-builder-error'), 'Kesyon « ' + text.slice(0, 40) + ' » dwe gen omwen 2 chwa.');
      if (type === 'multi') {
        const idxs = parseCorrectLetters(row.querySelector('.q-correct-in').value, choices.length);
        if (idxs.length !== 2 || idxs.some(x => !(x >= 0 && x < choices.length)))
          return showError($('#' + kind + '-builder-error'), 'Pou kesyon a de repons « ' + text.slice(0, 40) + ' », ekri de lèt bon repons yo, egzanp : A,C.');
        questions.push({ prompt: text, type, options: choices, correctIndexes: idxs, correctIndex: idxs[0], points });
      } else {
        const correctIdx = parseCorrectLetters(row.querySelector('.q-correct-in').value, choices.length)[0] ?? -1;
        if (!(correctIdx >= 0 && correctIdx < choices.length)) return showError($('#' + kind + '-builder-error'), 'Lèt bon repons lan pa bon pou kesyon « ' + text.slice(0, 40) + ' ».');
        questions.push({ prompt: text, type, options: choices, correctIndex: correctIdx, points });
      }
    } else {
      const expectedAnswer = row.querySelector('.q-expected-in').value.trim();
      if (!expectedAnswer) return showError($('#' + kind + '-builder-error'), 'Ekri bon repons yo atann nan pou kesyon « ' + text.slice(0, 40) + ' ».');
      questions.push({ prompt: text, type, expectedAnswer, points });
    }
  }
  const devoirFileEarly = ($('#' + kind + '-file') || {}).files?.[0] || null;
  if (!questions.length && !devoirFileEarly)
    return showError($('#' + kind + '-builder-error'), 'Ajoute omwen yon kesyon, oswa chwazi fichye ' + (kind === 'exam' ? 'egzamen' : 'devwa') + ' a pou kesyon yo kreye otomatikman.');
  const composeQuestionCount = Number((($('#' + kind + '-question-count') || {}).value));
  if (!(Number.isInteger(composeQuestionCount) && composeQuestionCount >= 1 && composeQuestionCount <= 200))
    return showError($('#' + kind + '-builder-error'), 'Kantite kesyon elèv la ap konpoze sou li dwe yon nonb antye ant 1 ak 200 (egzanp : 20).');
  if (questions.length && composeQuestionCount !== questions.length)
    return showError($('#' + kind + '-builder-error'), 'Kantite kesyon ou mete a (' + composeQuestionCount +
      ') pa matche ak kesyon ou ranpli yo (' + questions.length + '). Ranpli tout espas kesyon yo oswa korije kantite a.');
  showError($('#' + kind + '-builder-error'), '');
  const passPercent = Math.min(100, Math.max(1,
    Math.round(Number(($('#' + kind + '-pass') || {}).value)) || 50));
  const pointsPerQuestion = Number(String((($('#' + kind + '-points-per-question') || {}).value || '1')).replace(',', '.'));
  if (!(pointsPerQuestion > 0 && pointsPerQuestion <= 1000))
    return showError($('#' + kind + '-builder-error'), 'Pwen pou chak kesyon dwe pi gran pase 0 (egzanp : 1, 2 oswa 0,5).');
  const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);
  const devoirFile = ($('#' + kind + '-file') || {}).files?.[0] || null;
  const answerFile = ($('#' + kind + '-answer-file') || {}).files?.[0] || null;
  busy(true, 'N ap sove...');
  try {
    // 1.0.42: si chan yo te chaje depi yon devwa/egzamen ki deja sove,
    // sove a MODIFYE menm egzamen an — li pa kreye yon lòt ankò.
    const wrapEl = $('#' + kind + '-questions');
    const existingId = wrapEl && wrapEl.dataset.populatedFor;
    const payload = { kind, sessionId: selectedSessionId(kind + '-session') ?? undefined,
      title: $('#' + kind + '-title').value.trim() || (kind === 'exam' ? 'Egzamen final' : 'Devwa'),
      passPercent, composeQuestionCount, pointsPerQuestion, totalPoints,
      fromFile: !questions.length && !!devoirFile, questions };
    const created = existingId
      ? await api('/admin/assessments/' + encodeURIComponent(existingId),
          { method: 'PUT', body: payload })
      : await api(`/admin/courses/${encodeURIComponent(manageCourseId)}/assessments`,
          { method: 'POST', body: payload });
    const assessmentId = created.assessment && created.assessment.id;
    let extra = '';
    let extractedCount = 0;
    if (assessmentId && devoirFile) {
      const up = await apiUploadMultipart(`/admin/assessments/${encodeURIComponent(assessmentId)}/file`, {}, devoirFile);
      const ex = up.extraction || {};
      extractedCount = ex.extractedCount || 0;
      extra += extractedCount
        ? ' ✅ ' + extractedCount + ' kesyon ekstrè otomatikman nan fichye a epi kreye pou elèv yo.' +
          (ex.needsReview ? ' ⚠️ Admin dwe revize : ' + (ex.warnings || []).join(' ') : '')
        : ' ⚠️ Fichye a monte men kesyon yo pa t ka ekstrè otomatikman — admin dwe revize. ' + ((ex.warnings || []).join(' '));
    }
    if (assessmentId && answerFile) {
      const key = await apiUploadMultipart(`/admin/assessments/${encodeURIComponent(assessmentId)}/answer-file`, {}, answerFile);
      extra += ` Repons yo anrejistre : ${key.applied}/${key.total} kesyon — koreksyon otomatik pare 🔑`;
      if (key.unmatched && key.unmatched.length)
        extra += ' (kesyon san repons nan fichye a : ' + key.unmatched.join(', ') + ')';
    }
    toast((kind === 'devoir' ? 'Devwa a sove 📝' : 'Egzamen final la sove 🏆') +
      ' Elèv la konpoze sou ' + (extractedCount || composeQuestionCount) + ' kesyon.' + extra);
    loadManageCourse(manageCourseId);
  } catch (e) { showError($('#' + kind + '-builder-error'), creoleError(e)); }
  finally { busy(false); }
}

/* ---------- peman admin ---------- */
let adminPaymentFilter = 'pending';
let adminPaymentsLoadGen = 0;
function ensurePaymentSettingsCard() {
  const tab = $('#admin-tab-payments'); if (!tab) return null;
  let card = $('#admin-payment-settings');
  if (!card) {
    card = document.createElement('div');
    card.id = 'admin-payment-settings'; card.className = 'card';
    card.innerHTML = `<h3>💳 Nimewo NatCash pou peman kou yo</h3>
      <p class="muted">Pa defo : +50933257736 — Noel Erick. Elèv yo ap wè nimewo sa a, non mèt la ak pri chak kou anvan yo voye foto prèv peman an; yo ka kontakte w sou menm nimewo a. Ou ka chanje l isit la.</p>
      <label>Nimewo NatCash la<input id="pay-settings-number" inputmode="tel" autocomplete="tel" placeholder="+50933257736"></label>
      <label>Non kont NatCash la<input id="pay-settings-name" placeholder="Noel Erick"></label>
      <label>Enstriksyon pou elèv yo<textarea id="pay-settings-instructions" rows="3" placeholder="Egzanp : Voye montan egzak kou a, apre voye foto konfimasyon an."></textarea></label>
      <p id="pay-settings-error" class="error hidden"></p>
      <button type="button" id="pay-settings-save" class="btn gold big">Sove nimewo NatCash la</button>`;
    tab.appendChild(card); // 1.0.53: lis enskripsyon/peman an anvan paramèt NatCash yo
    card.querySelector('#pay-settings-save').addEventListener('click', savePaymentSettings);
  }
  return card;
}
async function loadPaymentSettings() {
  ensurePaymentSettingsCard();
  try {
    const data = await api('/admin/payment-settings');
    const st = data.settings || data;
    const num = $('#pay-settings-number'), name = $('#pay-settings-name'), ins = $('#pay-settings-instructions');
    if (num && document.activeElement !== num) num.value = st.natcashNumber || '';
    if (name && document.activeElement !== name) name.value = st.natcashAccountName || '';
    if (ins && document.activeElement !== ins) ins.value = st.paymentInstructions || '';
  } catch (e) { /* lis peman an ap montre erè a */ }
}
async function savePaymentSettings() {
  const btn = $('#pay-settings-save');
  if (btn) btn.disabled = true;
  try {
    await api('/admin/payment-settings', { method: 'POST', body: {
      natcashNumber: $('#pay-settings-number').value.trim(),
      natcashAccountName: $('#pay-settings-name').value.trim(),
      paymentInstructions: $('#pay-settings-instructions').value.trim(),
    } });
    showError($('#pay-settings-error'), '');
    toast('Nimewo NatCash la sove ✅ Elèv yo ap wè l nan chak kou.');
    loadCourses().catch(() => {});
  } catch (e) { showError($('#pay-settings-error'), creoleError(e)); }
  finally { if (btn) btn.disabled = false; }
}
function normalizePaymentStatus(status) {
  const v = String(status || '').trim().toLowerCase();
  if (['approved','approve','validated','valide','paid','paye'].includes(v)) return 'approved';
  if (['rejected','reject','refused','rejte'].includes(v)) return 'rejected';
  return 'pending'; // pending/waiting/submitted/ansyen valè yo = an atant
}
function paymentStatusLabel(status) {
  const v = normalizePaymentStatus(status);
  return v === 'approved' ? '✅ Valide — aksè louvri'
    : v === 'rejected' ? '❌ Rejte' : '⏳ An atant validasyon';
}
async function loadAdminPayments() {
  const zone = $('#admin-payments'); if (!zone) return;
  const gen = ++adminPaymentsLoadGen;
  ensurePaymentSettingsCard();
  loadPaymentSettings().catch(() => {});
  const started = Date.now();
  const progress = (info) => {
    if (gen !== adminPaymentsLoadGen) return;
    const el = $('#pay-load-progress'); if (!el) return;
    const secs = Math.round((Date.now() - started) / 1000);
    el.textContent = info && info.phase === 'session'
      ? '🔐 N ap verifye sesyon Admin nan sou sèvè a… (' + secs + 's) Ou rete konekte, pa fèmen app la.'
      : '⏳ Sèvè a ap reveye… tantativ ' + ((info && info.attempt) || 1) +
        ' (' + secs + 's). Lis la ap parèt otomatikman lè sèvè a reponn.';
  };
  zone.innerHTML = '<div class="card"><h3>⏳ Enskripsyon ak peman pou valide</h3>' +
    '<p class="muted" id="pay-load-progress">N ap chaje lis la…</p>' +
    '<progress class="pay-load-bar"></progress></div>';
  try {
    // 1.0.53: toujou chaje TOUT peman yo, filtre sou telefòn nan. Konsa
    // okenn enskripsyon pa kache paske filtè a te sou yon lòt kategori.
    const data = await api('/admin/payments?status=all',
      { timeoutMs: 45000, retryBudgetMs: 10 * 60 * 1000, onRetry: progress });
    if (gen !== adminPaymentsLoadGen) return;
    const all = (data.payments || []).map(p => ({ ...p, status: normalizePaymentStatus(p.status) }))
      .sort((a,b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) ||
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const counts = { pending: all.filter(p => p.status === 'pending').length,
      approved: all.filter(p => p.status === 'approved').length,
      rejected: all.filter(p => p.status === 'rejected').length, all: all.length };
    const payments = adminPaymentFilter === 'all' ? all : all.filter(p => p.status === adminPaymentFilter);
    const badge = $('#admin-pay-badge');
    if (badge) { badge.textContent = counts.pending; badge.classList.toggle('hidden', !counts.pending); }
    const filters = [['pending', '⏳ An atant (' + counts.pending + ')'], ['all', 'Tout (' + counts.all + ')'],
      ['approved', '✅ Valide (' + counts.approved + ')'], ['rejected', '❌ Rejte (' + counts.rejected + ')']]
      .map(([k, label]) => `<button type="button" class="btn small${adminPaymentFilter === k ? ' primary' : ''}" data-pay-filter="${k}">${label}</button>`).join(' ');
    const regs = (data.registrations || []).filter(r => !r.hasApprovedPayment);
    const regsHtml = regs.length ? `<div class="card"><h3>📝 Enskripsyon elèv yo (${regs.length})</h3>` +
      regs.map(r => `<p><b>${esc(r.student?.name || 'Elèv')}</b><br><span class="muted">${esc(r.student?.phone || '')} ${esc(r.student?.email || '')}<br>` +
        `${r.pendingCount ? '⏳ ' + r.pendingCount + ' peman an atant validasyon' : 'Poko voye prèv peman'}${r.createdAt ? ' • Enskri : ' + esc(fmtDate(r.createdAt)) : ''}</span></p>`).join('') + '</div>' : '';
    zone.innerHTML = `<div class="card"><h3>⏳ Enskripsyon ak peman pou valide : ${counts.pending}</h3>
      <p class="muted">Peman an atant yo parèt an premye, ak non elèv la, kou a, foto prèv la ak bouton Valide a.</p>
      <button type="button" class="btn gold big" data-pay-refresh>🔄 Aktyalize lis la</button></div>
      <div class="row pay-filters">${filters}</div>` +
      (payments.length ? payments.map(p => {
      const proof = p.proofUrl ? absUrl(p.proofUrl) + '?token=' + encodeURIComponent(token) : '';
      const who = (p.student && p.student.name) || 'Elèv';
      const amountOk = p.expectedAmountHtg == null || Number(p.amountHtg) === Number(p.expectedAmountHtg);
      return `<div class="card payment-card">
        <h3>${esc(who)}</h3>
        <p><span class="status ${esc(p.status)}">${paymentStatusLabel(p.status)}</span></p>
        <p class="muted">Kou : <b>${esc(p.courseTitle || '')}</b><br>
        Montan : <b>${priceHTG(p.amountHtg)}</b>${amountOk ? '' : ' ⚠️ pri kou a se ' + priceHTG(p.expectedAmountHtg)}<br>
        ${esc((p.student && p.student.email) || '')} ${esc((p.student && p.student.phone) || '')}<br>
        ${p.createdAt ? 'Voye : ' + esc(fmtDate(p.createdAt)) : ''}${p.reviewedAt ? '<br>Revize : ' + esc(fmtDate(p.reviewedAt)) : ''}
        ${p.note ? '<br>Nòt elèv la : ' + esc(p.note) : ''}${p.reviewNote ? '<br>Nòt admin : ' + esc(p.reviewNote) : ''}</p>
        ${proof ? `<img class="proof" src="${esc(proof)}" alt="Prèv peman" data-proof="${esc(p.id)}">` : '<p class="muted">Pa gen foto prèv.</p>'}
        ${p.status === 'pending' ? `<label>Rezon si w rejte l (elèv la ap wè l)<input data-reject-note="${esc(p.id)}" placeholder="Egzanp : montan an pa konplè"></label>
        <div class="row" style="margin-top:12px">
          <button class="btn primary big" data-validate="${esc(p.id)}">✅ Valide enskripsyon an</button>
          <button class="btn danger" data-reject="${esc(p.id)}">❌ Rejte</button>
        </div>` : ''}
      </div>`;
    }).join('') : `<div class="card"><p class="center-msg">${counts.all
      ? 'Pa gen peman nan kategori sa a. Peze « Tout (' + counts.all + ') » pou w wè tout enskripsyon yo.'
      : 'Pa gen okenn prèv peman ki rive sou sèvè a ankò. Lè yon elèv voye foto prèv li, li ap parèt isit la an premye.'}</p></div>`) + regsHtml;
    zone.querySelectorAll('[data-pay-filter]').forEach(b => b.addEventListener('click', () => {
      adminPaymentFilter = b.dataset.payFilter; loadAdminPayments();
    }));
    zone.querySelectorAll('[data-pay-refresh]').forEach(b => b.addEventListener('click', loadAdminPayments));
    zone.querySelectorAll('[data-validate]').forEach(b => b.addEventListener('click', () => decidePayment(b.dataset.validate, true)));
    zone.querySelectorAll('[data-reject]').forEach(b => b.addEventListener('click', () => {
      const input = zone.querySelector(`[data-reject-note="${CSS.escape(b.dataset.reject)}"]`);
      decidePayment(b.dataset.reject, false, input ? input.value.trim() : '');
    }));
    zone.querySelectorAll('img.proof').forEach(img => img.addEventListener('click', () =>
      openOverlay('<h3>Prèv peman an</h3><img src="' + img.src + '" alt="Prèv peman">')));
  } catch (e) {
    if (gen !== adminPaymentsLoadGen) return;
    if (e && e.sessionRecoveryFailed) {
      // Okenn token sove pa valab sou sèvè a ankò (egzanp snapshot restore
      // anvan token an te kreye, epi pa gen ansyen token nan istwa a).
      // Pa dekonekte: montre fòmilè kòd Admin nan anndan panèl la.
      zone.innerHTML = '<div class="card"><h3>⏳ Enskripsyon ak peman pou valide</h3>' +
        '<p class="error">Sesyon Admin nan bezwen yon nouvo kòd email yon sèl fwa pou sèvè a rekonèt li ankò. ' +
        'Ou rete konekte nan app la; peze bouton an, ekri kòd 6 chif la, epi lis la ap chaje.</p>' +
        '<button type="button" class="btn gold big" data-pay-login-code>📧 Voye kòd Admin nan sou email mwen</button>' +
        '<button type="button" class="btn big" data-pay-refresh>🔄 Reeseye chaje lis la</button></div>';
      showAdminLogin();
      zone.querySelectorAll('[data-pay-login-code]').forEach(b => b.addEventListener('click', () => {
        showAdminLogin(); sendAdminLoginCode();
        const box = $('#admin-login'); if (box && box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth' });
      }));
    } else {
      zone.innerHTML = '<div class="card"><h3>⏳ Enskripsyon ak peman pou valide</h3><p class="error">' +
        esc(creoleError(e)) + '</p><button type="button" class="btn gold big" data-pay-refresh>🔄 Reeseye chaje lis la</button></div>';
    }
    zone.querySelectorAll('[data-pay-refresh]').forEach(b => b.addEventListener('click', loadAdminPayments));
  }
}
async function decidePayment(id, approve, reviewNote) {
  busy(true, approve ? 'N ap valide peman an...' : 'N ap rejte peman an...');
  try {
    await api('/admin/payments/' + encodeURIComponent(id) + '/validate',
      { method: 'POST', body: { action: approve ? 'approve' : 'reject', reviewNote: reviewNote || '' } });
    toast(approve ? 'Peman an valide ✅ Elèv la ka antre nan kou a.' : 'Peman an rejte. Elèv la ka voye yon nouvo prèv.');
    loadAdminPayments(); loadCourses();
  } catch (e) { toast(creoleError(e)); loadAdminPayments(); }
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
      '<div>Si l pa parèt, fèmen epi relouvri app la.</div>'
    : '<div>Telf : <strong>' + esc(u.phone) + '</strong></div>' +
      '<div>Email : <strong>' + esc(u.email) + '</strong></div>';
  $('#profile-role').innerHTML = identityMissing
    ? 'NEVS DIGITAL ACADEMY'
    : (isAdmin() ? '<span class="admin-badge">👑 Admin</span> NEVS DIGITAL ACADEMY' : '🎓 Elèv NEVS DIGITAL ACADEMY');
  const badge = $('#top-admin-badge'); if (badge) badge.classList.toggle('hidden', !isAdmin());
  ensureAdminNav();
  // 1.0.34: no 'Aktive kont Admin' button for students (or anyone):
  // Admin appears automatically only on the 33257736 owner account.
  syncAdminVisibility();
  const settingsServer = $('#settings-server'); if (settingsServer) settingsServer.value = serverUrl();
  const settingsVersion = $('#settings-version'); if (settingsVersion) settingsVersion.textContent = APP_VERSION;
}
let adminOpenPromise = null;
async function activateAdmin() { return openAdminTab(); }
async function openAdminTab() {
  if (!isAdmin()) { syncAdminVisibility(); if (currentPage === 'admin') showPage('home', false); return; }
  // 1.0.14: open Admin FIRST, synchronously. Previously this awaited /me and
  // activate-admin behind a full-screen busy overlay (up to 45s each), so a
  // slow/sleeping server made the Admin tab look dead while other tabs opened.
  syncAdminVisibility(); if (isAdmin()) { ensureAdminPage(); ensureAdminStatus(); }
  try { closeOverlay(); } catch (e) {}
  busy(false);
  const alreadyAdmin = isAdmin();
  setAdminLocked(!alreadyAdmin);
  if (alreadyAdmin) hideAdminLogin();
  else if (!token) showAdminLogin(); // not connected: login form right away, no dead panel
  setAdminOpenStatus(alreadyAdmin
    ? '👑 Panèl Admin louvri. N ap verifye kont la...'
    : !token
      ? 'Ou pa konekte kòm Admin. Konekte anba a ak ' + OWNER_ADMIN_PHONE + ' / ' + OWNER_ADMIN_EMAIL + ' : voye kòd la, ekri kòd la, epi Admin nan ap debloke.'
      : '👑 Panèl Admin louvri. N ap verifye si kont sa a se kont Admin nan...', false);
  showPage('admin');
  if (adminOpenPromise) return adminOpenPromise;
  adminOpenPromise = (async () => {
    try {
      if (!token) {
        setAdminLocked(true);
        showAdminLogin();
        setAdminOpenStatus('Ou pa konekte kòm Admin. Konekte anba a ak ' + OWNER_ADMIN_PHONE + ' / ' + OWNER_ADMIN_EMAIL + ' : voye kòd la, ekri kòd la, epi Admin nan ap debloke.', false);
        return;
      }
      await refreshSessionUser('activate', 15000);
      if (!token) {
        setAdminLocked(true);
        showAdminLogin();
        setAdminOpenStatus('Ou pa konekte kòm Admin. Konekte anba a : voye kòd la sou email ou, ekri kòd la, epi Admin nan ap debloke.', false);
        return;
      }
      const data = await api('/me/activate-admin', { method: 'POST', body: {}, timeoutMs: 30000, retryNetwork: true });
      applySessionUser(data.user || data, true);
      hideAdminLogin();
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
        // Owner already known locally: retry only. Otherwise offer the
        // inline Admin login so the panel is never a dead end.
        setAdminLocked(!(alreadyAdmin || isAdmin()));
        if (alreadyAdmin || isAdmin()) {
          if (e.sessionRecoveryFailed) showAdminLogin(); else hideAdminLogin();
          setAdminOpenStatus(e.sessionRecoveryFailed
            ? 'Sesyon Admin nan bezwen yon nouvo kòd email yon sèl fwa. Ekri kòd la anba a; ou rete konekte nan app la.'
            : 'Ou rete konekte. Sèvè a poko reponn pou verifikasyon Admin nan; peze Reeseye Admin nan.', true);
          toast('Ou rete konekte. Reeseye Admin nan nan yon ti moman.');
        } else {
          showAdminLogin();
          setAdminOpenStatus('Ou pa konekte kòm Admin. Konekte anba a : voye kòd la sou email ou, ekri kòd la, epi Admin nan ap debloke.', false);
        }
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
          '. Konekte kòm Admin anba a ak ' + OWNER_ADMIN_PHONE + ' / ' + OWNER_ADMIN_EMAIL + '.'
        : (alreadyAdmin || isAdmin())
          ? 'Panèl Admin nan louvri, men sèvè a pa reponn pou verifikasyon an. Tcheke entènèt ou epi peze Reeseye.'
          : 'Nou pa ka verifye kont Admin nan kounye a. Sèvè a ka ap dòmi oswa entènèt la fèb. Ou ka konekte kòm Admin anba a, oswa peze Reeseye Admin nan.';
      setAdminLocked(!(alreadyAdmin || isAdmin()));
      if (alreadyAdmin || isAdmin()) hideAdminLogin(); else showAdminLogin();
      setAdminOpenStatus(text, !!(alreadyAdmin || isAdmin()) || !(e && e.status === 403));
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
  if (r === 'apk') msg.innerHTML = esc(otaMessage('apk')) +
    (otaApkInfo.apkUrl ? ' <a href="' + esc(otaApkInfo.apkUrl) + '">Telechaje APK a</a>' : '');
  else msg.textContent = otaMessage(r);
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
  const raw = { ...(user || {}) };
  // Server only reports isAdmin for the owner; fill a missing identity field
  // from that confirmation, but never promote a known non-owner account.
  if (serverIsAdmin && !raw.phone && !raw.email) { raw.phone = OWNER_ADMIN_PHONE; raw.email = OWNER_ADMIN_EMAIL; }
  const u = normalizeSessionUser(raw);
  me = { user: u, isAdmin: !!u.isAdmin };
  try { localStorage.setItem(LS.user, JSON.stringify(u)); } catch (e) {}
  persistSessionBackup(u);
  const topStudent = $('#top-student'); if (topStudent) topStudent.textContent = myName();
  syncAdminVisibility();
  renderProfile();
  syncAdminVisibility();
  if (!isAdmin() && currentPage === 'admin') showPage('home', false);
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
            const rotated = refreshed.token !== token;
            saveSession(refreshed.token, refreshed.user || merged);
            if (rotated) localStorage.setItem(LS.sessionRefreshAt, String(Date.now()));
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
      if (!isAdmin()) { syncAdminVisibility(); return; }
      openAdminTab();
      return;
    }
    const adminLoginBtn = e.target && e.target.closest ? e.target.closest('#admin-login-send,#admin-login-verify') : null;
    if (adminLoginBtn) {
      e.preventDefault(); e.stopPropagation();
      if (!isAdmin()) { syncAdminVisibility(); return; }
      if (adminLoginBtn.id === 'admin-login-send') sendAdminLoginCode();
      else verifyAdminLoginCode();
      return;
    }
    const t = e.target && e.target.closest ? e.target.closest('#auth-toggle,#auth-submit,#auth-verify,#auth-resend,#auth-back,#auth-update') : null;
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    handleAuthClick(t.id);
  }, true);
  on($('#auth-code-input'), 'keydown', e => { if (e.key === 'Enter') verifyCode(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target && e.target.id === 'admin-login-code') verifyAdminLoginCode();
  });
  syncAdminVisibility(); if (isAdmin()) { ensureAdminPage(); ensureAdminStatus(); }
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
  syncAdminVisibility(); if (isAdmin()) { ensureAdminPage(); ensureAdminStatus(); }
  try { bindUI(); } catch (e) { uiBound = false; try { bindUI(); } catch (e2) {} }
  try { setupBackButton(); } catch (e) {}
  // Overlay/busy pa dwe janm bloke ekran auth la lè app la louvri.
  try { closeOverlay(); busy(false); } catch (e) {}
  wakeServer(); // 1.0.53: reveye sèvè a depi app la louvri
  setTimeout(() => otaCheck(false), 300); // 1.0.26: fòse tcheke mise à jour depi app la louvri (ak reeseye otomatik)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { wakeServer(); otaCheck(false); } });
  window.addEventListener('online', () => wakeServer());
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
