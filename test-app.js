// Tès NEVS DIGITAL ACADEMY : ekran/tèks kle, kontra API, bouton retou, sètifika PDF.
'use strict';
const fs = require('fs'); const path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, p), 'utf8');
const app = read('www/app.js'), html = read('www/index.html'), css = read('www/style.css');
const pkg = JSON.parse(read('package.json')), cap = JSON.parse(read('capacitor.config.json'));
const wf = read('.github/workflows/build-apk.yml');
let pass = 0, fail = 0;
const ok = (name, cond) => { cond ? pass++ : fail++; console.log((cond ? 'PASS' : 'FAIL') + ' — ' + name); };

/* Konfigirasyon */
ok('appId com.ricks.nevsacademy', cap.appId === 'com.ricks.nevsacademy');
ok('appName NEVS DIGITAL ACADEMY', cap.appName === 'NEVS DIGITAL ACADEMY');
ok('vèsyon 1.0.37 (package + app + html + workflow + README)', pkg.version === '1.0.57' && app.includes("APP_VERSION = '1.0.57'") && html.includes('v1.0.57') && wf.includes('v1.0.57') && wf.includes('versionCode 10057'));
ok('DEFAULT_SERVER_URL railway', app.includes("DEFAULT_SERVER_URL = 'https://nevs-academy-server-production.up.railway.app'"));
ok('logo/icon/splash egziste', ['www/logo.png', 'resources/icon.png', 'resources/splash.png']
  .every(f => fs.statSync(path.join(__dirname, f)).size > 1000));
ok('workflow : fallback debug si pa gen sekrè siyati',
  wf.includes('assembleDebug') && wf.includes('assembleRelease') && wf.includes('NEVS_ACADEMY_KEYSTORE_B64'));

/* Auth */
for (const t of ['Enskripsyon', 'Non', 'Prenon', 'Nimewo telefòn', 'Email', 'Mwen gen kont deja', 'Kòd verifikasyon'])
  ok('auth : « ' + t + ' »', html.includes(t));
ok('telefòn +509 pa defo', app.includes("phone.value = '+509 '"));
ok('kòd 6 chif', app.includes('/^\\d{6}$/') && html.includes('maxlength="6"'));
ok('eta an atant rete sove (kite app la)', app.includes('nevsacademy_pending_auth') && app.includes('showCodeStep'));
ok('yon kont pa telefòn/email : erè kreyòl', app.includes('gen yon kont deja'));
ok('sesyon rete : enterApp si token (admin->Admin, elèv->Akèy)', app.includes('if (token) enterApp()'));

/* Elèv */
for (const t of ['Akèy', 'Kou mwen', 'Admin', 'Profil-Paramèt']) ok('nav : ' + t, html.includes(t));
for (const t of ['Achte ✓ Peye', 'An atant validasyon', 'Peman NatCash', '📤 Voye foto prèv la bay Admin nan',
  'Telechaje sètifika PDF', 'Telechaje sètifika imaj', 'Egzamen final', 'Devwa'])
  ok('elèv : « ' + t + ' »', app.includes(t));
ok('non elèv anlè a (Nom Prenom)', app.includes('topStudent.textContent = myName()') && app.includes('[u.nom, u.prenom]'));
ok('videyo streaming token, san telechaje, san meni dwat',
  app.includes("controlsList=\"nodownload\"") && app.includes('oncontextmenu') && app.includes("'/media/'") && app.includes("'?token='"));
ok('dokiman viewer anndan app la', app.includes('renderDocument'));
ok('sètifika canvas + PDF manyèl (DCTDecode)', app.includes('drawCertificate') && app.includes('DCTDecode') && app.includes('%PDF-1.4'));

/* Admin */
for (const t of ['Kreye yon kou', 'Modifye', 'Valide', 'Rejte', 'Ajoute yon videyo', 'Ajoute yon dokiman',
  'Ajoute yon kesyon', 'Chwa miltip (yon repons)', 'Repons kout (tèks)', 'Elèv kou a'])
  ok('admin : « ' + t + ' »', (app + html).includes(t));
ok('upload galri videyo/dokiman ak pwogrè', app.includes('accept="video/*"') && app.includes('apiUpload') && app.includes('onprogress'));
ok('1.0.36 onglè Admin sèlman 33257736: hidden pa defo, elèv/pa konekte pa wè l', html.includes('id="nav-admin" class="hidden"') && css.includes('#bottom-nav #nav-admin.hidden{display:none !important') && app.includes('function syncAdminVisibility()') && app.includes("nav.classList.toggle('hidden', !admin)") && app.includes("if (page === 'admin' && !isAdmin()) page = 'home'") && !app.includes('Admin tab is ALWAYS visible'));
ok('1.0.14 tape Admin -> louvri imedyatman + /me + activate-admin', app.includes('async function openAdminTab()') && app.includes("refreshSessionUser('activate', 15000)") && app.includes("api('/me/activate-admin'") && app.includes("closest('#nav-admin,#admin-open-retry')"));
ok('1.0.36 Admin pwopriyetè louvri touswit; elèv bloke anvan panèl la', (() => { const f = app.slice(app.indexOf('async function openAdminTab()')); return f.indexOf("if (!isAdmin())") > -1 && f.indexOf("if (!isAdmin())") < f.indexOf("showPage('admin')") && app.includes('function ensureAdminPage()') && app.includes('function ensureAdminStatus()'); })());

/* Kontra API — dwe matche server.js (nevs-academy-server) egzakteman */
for (const ep of ['/auth/register', '/auth/verify', '/auth/login', '/auth/login/verify', '/auth/logout', '/me',
  '/courses', '/payment', '/admin/payments?status=', '/validate', '/admin/courses/', '/students',
  '/submissions', '/assessments/', '/submit', '/certificate/', '/lessons', '/ota/manifest.json', '/my/submissions'])
  ok('API : ' + ep, app.includes(ep));
for (const bad of ["api('/register'", "api('/login'", "'/register/verify'", "'/login/verify'", "api('/logout'",
  '/pay`', 'cert.eligible', 'q.choices', 'q.text}', 'l.type', 'dataBase64'])
  ok('API : ansyen kontra retire ' + bad, !app.includes(bad));
for (const f of ['priceHtg', 'paymentStatus', 'hasAccess', 'coverUrl', 'streamUrl', 'mediaId', 'kind',
  'prompt', 'options', 'expectedAnswer', 'correctIndex', 'choiceIndex', 'amountHtg', 'natcashNumber', 'natcashAccountName', 'paymentInstructions', 'reviewNote',
  'scorePercent', 'templateUrl', 'studentName', 'courseTitle', "action: approve ? 'approve' : 'reject'",
  'identifier: f.email', 'identifier: pendingAuth.email', 'maxScore', 'percent', 'pendingManual'])
  ok('API chan : ' + f, app.includes(f));
ok('paramèt : sèvè konfigirab + dekonekte + efase kont',
  app.includes('settings-save-server') && app.includes('btn-logout') && app.includes('btn-delete-account'));


/* Sesyon (1.0.3) : Session 1, Session 2... pa sesyon videyo/dokiman/devwa/egzamen */
for (const t of ['Sesyon kou a (Session 1, Session 2...)', 'Kreye sesyon an', 'Sove sesyon an',
  '⬆ Monte', '⬇ Desann', 'Efase sesyon an ?', 'Poko gen sesyon kreye',
  'ou ka chwazi plizyè an menm tan', 'yo ap monte youn apre lòt', 'Voye videyo yo',
  'sètifika a ap disponib otomatikman apre w pase egzamen final la, nan dènye sesyon an'])
  ok('sesyon : « ' + t + ' »', app.includes(t));
ok('videyo : input multiple', app.includes('accept="video/*" multiple'));
ok('videyo : upload youn apre lòt (sequential) ak pwogrè pa fichye',
  /for \(let i = 0; i < files\.length; i\+\+\)/.test(app) &&
  app.includes('${i + 1}/${files.length}') && app.includes('lesson-video-status'));
ok('admin : bouton efase sou chak videyo/dokiman + konfimasyon',
  app.includes('data-delete-lesson') && app.includes('🗑 Efase') &&
  app.includes('confirmOverlay(`Efase ${label} a ?`') && app.includes("'Wi, efase l'"));
ok('admin : sesyon kreye/modifye/efase/monte/desann',
  ['data-session-up', 'data-session-down', 'data-session-edit', 'data-session-delete',
   'function saveSession', 'function editSession', 'function deleteSession', 'function moveSession']
    .every(x => app.includes(x)));
ok('elèv : kou groupe pa sesyon (videyo/dokiman/devwa/egzamen anndan sesyon an)',
  app.includes('function sessionsHtml') && app.includes('session-card') &&
  app.includes('sessionLabel(s, si)') && app.includes('data-assessment-start') &&
  app.includes('resultsByAssessment'));
ok('sètifika : nòt apre egzamen final la nan dènye sesyon an',
  app.includes('findFinalExam(c.sessions)') && app.includes('cert-note'));
for (const ep of ['/sessions', '/admin/sessions/', '/sessions/reorder', '/admin/lessons/'])
  ok('API sesyon : ' + ep, app.includes(ep));
ok('API sesyon : POST kreye, PATCH modifye, DELETE efase, reorder {ids}',
  app.includes('`/admin/courses/${encodeURIComponent(manageCourseId)}/sessions`') &&
  app.includes("'/admin/sessions/' + encodeURIComponent(editing), { method: 'PATCH'") &&
  app.includes("'/admin/sessions/' + encodeURIComponent(id), { method: 'DELETE'") &&
  app.includes("'/admin/lessons/' + encodeURIComponent(id), { method: 'DELETE'") &&
  app.includes('/sessions/reorder') && app.includes('body: { ids }'));
ok('API sesyon : lesson + assignment create voye sessionId (select pa sesyon)',
  (app.match(/sessionId/g) || []).length >= 3 &&
  app.includes('lesson-video-session') && app.includes('lesson-doc-session') &&
  app.includes('${kind}-session') && app.includes("selectedSessionId(kind + '-session')"));
const sm = app.match(/\/\* \[sessions-start\] \*\/([\s\S]*?)\/\* \[sessions-end\] \*\//);
ok('normalizeSessions/sessionLabel/findFinalExam jwenn', !!sm);
if (sm) {
  const { normalizeSessions, sessionLabel, findFinalExam } =
    eval(sm[1] + '; ({ normalizeSessions, sessionLabel, findFinalExam });');
  const fb = normalizeSessions(null, [{ id: 1, kind: 'video', title: 'V1' }],
    [{ id: 9, kind: 'devoir' }, { id: 10, kind: 'exam' }]);
  ok('fallback san sesyon : tout anba Session 1',
    fb.length === 1 && fb[0].isFallback && sessionLabel(fb[0], 0) === 'Session 1' &&
    fb[0].lessons.length === 1 && fb[0].assignments.length === 2);
  const ss = normalizeSessions([
    { id: 2, title: 'Pratik', number: 2, sortOrder: 2, lessons: [{ id: 3, kind: 'document' }],
      assignments: [{ id: 20, kind: 'exam' }] },
    { id: 1, title: 'Entwodiksyon', number: 1, sortOrder: 1, lessons: [{ id: 1, kind: 'video' }],
      assignments: [{ id: 11, kind: 'devoir' }, { id: 12, kind: 'exam' }] }
  ], [{ id: 1, kind: 'video' }, { id: 99, kind: 'video', title: 'Ansyen' }],
     [{ id: 11, kind: 'devoir' }, { id: 77, kind: 'exam' }]);
  ok('sesyon trie pa sortOrder + nimewo Session 1, Session 2',
    ss.map(s => s.id).join(',') === '1,2' &&
    sessionLabel(ss[0], 0) === 'Session 1 — Entwodiksyon' &&
    sessionLabel(ss[1], 1) === 'Session 2 — Pratik');
  ok('kontni òfelen pa disparèt, pa double : leson -> Session 1, egzamen -> dènye sesyon',
    ss[0].lessons.map(l => l.id).join(',') === '1,99' &&
    ss[1].assignments.map(a => a.id).join(',') === '20,77');
  ok('egzamen final = dènye egzamen dènye sesyon an', findFinalExam(ss).id === 77);
  ok('pa gen egzamen -> findFinalExam null',
    findFinalExam(normalizeSessions([], [], [{ id: 1, kind: 'devoir' }])) === null);
  // 1.0.25: dokiman toujou anvan videyo (elèv + admin itilize normalizeSessions)
  const ord = normalizeSessions([
    { id: 1, number: 1, sortOrder: 1, assignments: [], lessons: [
      { id: 'v1', kind: 'video', sortOrder: 1 }, { id: 'v2', kind: 'video', sortOrder: 2 },
      { id: 'd1', kind: 'document', sortOrder: 3 }, { id: 't1', kind: 'text', sortOrder: 4 },
      { id: 'd2', kind: 'document', sortOrder: 5 }] },
    { id: 2, number: 2, sortOrder: 2, assignments: [], lessons: [
      { id: 'v3', kind: 'video', sortOrder: 6 }, { id: 'd3', kind: 'document', sortOrder: 7 }] }
  ], [{ id: 'd0', kind: 'document', sortOrder: 8 }], []);
  ok('1.0.25 dokiman anvan videyo chak sesyon, lòd anndan kalite rete',
    ord[0].lessons.map(l => l.id).join(',') === 'd1,d2,d0,t1,v1,v2' &&
    ord[1].lessons.map(l => l.id).join(',') === 'd3,v3');
  const fbOrd = normalizeSessions(null, [
    { id: 'v1', kind: 'video', sortOrder: 1 }, { id: 'd1', kind: 'document', sortOrder: 2 }], []);
  ok('1.0.25 fallback san sesyon: dokiman anvan videyo',
    fbOrd[0].lessons.map(l => l.id).join(',') === 'd1,v1');
}

/* Bouton retou */
const m = app.match(/\/\* \[back-decision-start\] \*\/([\s\S]*?)\/\* \[back-decision-end\] \*\//);
ok('backDecision jwenn', !!m);
if (m) {
  const backDecision = eval(m[1] + '; backDecision;');
  const base = { overlayOpen: false, authVisible: false, codeStep: false, historyLength: 0, page: 'home' };
  const d = over => backDecision({ ...base, ...over });
  ok('retou : overlay louvri -> fèmen l', d({ overlayOpen: true }) === 'close-overlay');
  ok('retou : ekran kòd -> fòmilè', d({ authVisible: true, codeStep: true }) === 'auth-form');
  ok('retou : ekran koneksyon -> soti', d({ authVisible: true }) === 'exit');
  ok('retou : paj anndan -> paj anvan', d({ historyLength: 1, page: 'course' }) === 'history');
  ok('retou : onglè -> Akèy', d({ page: 'profile' }) === 'tab:home');
  ok('retou : Akèy rasin -> soti (pa dekonekte)', d({}) === 'exit');
  ok('retou : Admin rasin admin nan -> soti', d({ page: 'admin', rootPage: 'admin' }) === 'exit');
  ok('retou : Akèy admin nan -> retounen Admin', d({ page: 'home', rootPage: 'admin' }) === 'tab:admin');
  ok('retou : Capacitor backButton + exitApp branche',
    app.includes("addListener('backButton'") && app.includes('exitApp()'));
  ok('retou pa janm rele logout', !/backButton[\s\S]{0,600}logout\(\)/.test(app));
}
/* Admin identity (1.0.6): existing student/cache 33257736 always admin */
const am = app.match(/\/\* \[admin-identity-start\] \*\/([\s\S]*?)\/\* \[admin-identity-end\] \*\//);
ok('normalizeSessionUser jwenn', !!am);
if (am) {
  const canonPhone = (raw) => { let d = String(raw || '').replace(/\D/g, ''); if (d.startsWith('011')) d = d.slice(3); if (d.startsWith('00')) d = d.slice(2); while (d.startsWith('509509') && d.length > 11) d = d.slice(3); if (d.length === 8) d = '509' + d; return d ? '+' + d : ''; };
  const { normalizeSessionUser, landingPageForUser } = eval('const canonPhone=' + canonPhone.toString() + ';' + am[1] + '; ({ normalizeSessionUser, landingPageForUser });');
  for (const phone of ['33257736','+50933257736','+509 3325 7736','0050933257736']) {
    const u = normalizeSessionUser({ phone, email: 'x@example.com', role: 'student', isAdmin: false });
    ok('kont elèv ' + phone + ' vin admin', u.isAdmin === true && u.role === 'admin' && u.phone === '+50933257736');
  }
  const ue = normalizeSessionUser({ phone: '37000000', email: 'NOELERICK7@gmail.com', role: 'student' });
  ok('email pwopriyetè a vin admin', ue.isAdmin === true && ue.role === 'admin');
  const us = normalizeSessionUser({ phone: '37000000', email: 'elev@example.com', role: 'student', isAdmin: false });
  ok('elèv òdinè rete elèv', us.isAdmin === false && us.role === 'student');
  const uf = normalizeSessionUser({ phone: '37000000', email: 'elev@example.com', role: 'admin', isAdmin: true });
  ok('1.0.36 fo role admin elèv ignore (sèlman 33257736)', uf.isAdmin === false && uf.role === 'student' && landingPageForUser(uf) === 'home');
  ok('1.0.36 pa gen kont -> pa admin, Akèy', normalizeSessionUser({}).isAdmin === false && landingPageForUser(null) === 'home');
  for (const phone of ['33257736','+50933257736','+509 3325 7736'])
    ok('koneksyon/sesyon ' + phone + ' louvri dirèk Admin', landingPageForUser({ phone, role: 'student' }) === 'admin');
  ok('elèv louvri Akèy nòmal', landingPageForUser({ phone: '37000000', email: 'elev@example.com', role: 'student' }) === 'home');
}
ok('refresh /me lè app louvri + cache admin imedyat', app.includes('applySessionUser(cached)') && app.includes("refreshSessionUser('boot')") && app.includes("api('/me', { timeoutMs:"));
ok('1.0.13 cache vid ranplase pa /me (boot/profil/aktive)', app.includes('async function refreshSessionUser') &&
  app.includes("refreshSessionUser('profile')") && app.includes("refreshSessionUser('activate', 15000)") &&
  app.includes('applySessionUser(merged'));
ok('1.0.15 sesyon pèmanan: backup LS+IndexedDB, restore, refresh', app.includes('nevsacademy_token_backup') && app.includes("indexedDB.open('nevs_academy_session'") && app.includes('restoreSessionBackup') && app.includes("api('/auth/refresh'"));
ok('1.0.15 401 pa janm efase sesyon / pa montre login', (() => { const clears=(app.match(/clearSession\(\);/g)||[]).length; return clears===2 && app.includes('401 NEVER logs') && !app.includes('Sesyon an ekspire'); })());
ok('onglè Admin + badge 👑 Admin', html.includes('id="nav-admin"') && html.includes('id="top-admin-badge"') && html.includes('👑 Admin') && app.includes("badge.classList.toggle('hidden', !isAdmin())") && css.includes('.admin-badge'));
ok('enterApp : Admin imedyatman ak cache, apre /me tou', app.includes('showPage(landingPageForUser(cached), false)') && app.includes('showPage(landingPageForUser(me && me.user), false)'));

/* OTA 1.0.6 : mise à jour anndan app la, san reenstale */
const om = app.match(/\/\* \[ota-start\] \*\/([\s\S]*?)\/\* \[ota-end\] \*\//);
ok('otaDecision jwenn', !!om);
if (om) {
  const { otaDecision, compareVersions } = eval("const window={}; const APP_VERSION='1.0.6';" + om[1] + '; ({ otaDecision, compareVersions });');
  const h = 'a'.repeat(64);
  const man = v => ({ version: v, minNativeVersion: '1.0.6', files: { 'app.js': { url: '/ota/files/app.js', sha256: h, size: 10 }, 'style.css': { url: '/ota/files/style.css', sha256: h, size: 10 } } });
  ok('OTA : menm vèsyon -> current', otaDecision(man('1.0.6'), '1.0.6', '1.0.6', [], null) === 'current');
  ok('OTA : nouvo vèsyon -> download', otaDecision(man('1.0.7'), '1.0.6', '1.0.6', [], null) === 'download');
  ok('OTA : minNative pi wo -> apk sèlman', otaDecision({ ...man('1.1.0'), minNativeVersion: '1.1.0' }, '1.0.6', '1.0.6', [], null) === 'apk');
  ok('OTA : vèsyon bad menm hash -> bad (pa boukle)', otaDecision(man('1.0.7'), '1.0.6', '1.0.6', ['1.0.7'], null, h) === 'bad');
  ok('OTA 1.0.26 : bad san hash anrejistre -> reeseye (ansyen anpwazònman)', otaDecision(man('1.0.7'), '1.0.6', '1.0.6', ['1.0.7'], null, null) === 'download');
  ok('OTA 1.0.26 : bad ak lòt hash (bundle korije) -> download', otaDecision(man('1.0.7'), '1.0.6', '1.0.6', ['1.0.7'], null, 'b'.repeat(64)) === 'download');
  ok('OTA 1.0.26 : stuck 1.0.22 -> 1.0.26 download', otaDecision(man('1.0.26'), '1.0.22', '1.0.6', ['1.0.23','1.0.24','1.0.25'], null, null) === 'download');
  ok('OTA : pending -> pending', otaDecision(man('1.0.7'), '1.0.6', '1.0.6', [], '1.0.7') === 'pending');
  ok('OTA : hash envalid -> invalid', otaDecision({ version: '1.0.7', files: { 'app.js': { url: '/x', sha256: 'zz' }, 'style.css': { url: '/y', sha256: h } } }, '1.0.6', '1.0.6', [], null) === 'invalid');
  ok('compareVersions', compareVersions('1.0.7', '1.0.6') === 1 && compareVersions('1.0.6', '1.0.6') === 0);
}
ok('OTA : tcheke lè app louvri + lè admin antre', app.includes('otaCheck(false)') && app.includes('otaCheck(true)'));
ok('OTA 1.0.26 : fòse tcheke sou ouvèti + retou foreground + reeseye otomatik', app.includes('setTimeout(() => otaCheck(false), 300)') && app.includes('visibilitychange') && app.includes('attempt < 3') && app.includes('[8000, 20000, 45000]'));
ok('OTA 1.0.26 : fetch timeout + cache-bust fichye + mesaj klè', app.includes('AbortController') && app.includes("'v=' + manifest.version") && app.includes('function otaMessage') && app.includes('Nouvo vèsyon '));
ok('OTA 1.0.26 : hash tantativ anrejistre + mak bad netwaye anvan relanse', app.includes('ota_attempt_hashes') && app.includes("filter(v => v !== manifest.version)"));
ok('OTA 1.0.26 : boot_ok aksepte kandida loader a (label mismatch)', app.includes('nevsacademy_ota_boot_attempt') && app.includes('validVersion(otaAttempt)'));
ok('OTA : manifest + hash verifye + IndexedDB + relanse', app.includes('/ota/manifest.json') && app.includes('crypto.subtle.digest') && app.includes("indexedDB.open('nevs_academy_ota'") && app.includes('location.reload()'));
ok('OTA : sesyon pa efase (pa gen clearSession nan otaCheck)', !/async function otaCheck[\s\S]*?clearSession/.test(app.split('async function checkUpdate')[0].split('async function otaCheck')[1] || ''));
ok('OTA loader nan index (native 1.0.6, bad rollback, bundled fallback)',
  html.includes('__NEVS_ACADEMY_NATIVE_VERSION__') && html.includes("BUNDLED_VERSION = '1.0.6'") &&
  html.includes('ota_bad_versions') && html.includes('nevs_academy_ota') && !html.includes('<script src="app.js"></script>'));

/* 1.0.7 : bouton auth yo mache menm si app.js rive apre DOMContentLoaded */
ok('boot san tann DOMContentLoaded (readyState/DOM pare)', app.includes('function bootApp()') && app.includes("document.readyState === 'loading'") && app.includes('bootApp(); // DOM deja pare'));
ok('delegasyon klik auth sou document (sekou)', app.includes("closest('#auth-toggle,#auth-submit") && app.includes('function handleAuthClick'));
ok('bouton auth type=button + CSS pointer-events', html.includes('type="button" id="auth-submit"') && html.includes('type="button" id="auth-toggle"') && css.includes('#auth-submit,#auth-toggle') && css.includes('.busy.hidden'));
ok('api timeout (busy pa bloke pou tout tan)', app.includes('AbortController') && app.includes('45000'));

ok('Profil montre Telf + Email egzak kont la, janm vid', app.includes('Telf : <strong>') && app.includes('Email : <strong>') && app.includes('N ap chaje idantite kont la'));
ok('1.0.36 pa gen bouton Aktive kont Admin pou elèv', !app.includes('btn-activate-admin') && app.includes("api('/me/activate-admin'") && css.includes('#admin-activate-zone{display:none !important}'));
ok('activate mismatch montre kont la', app.includes('Kont sa a pa kont Admin nan') && app.includes('e.data'));
ok('activate success -> Admin dirèk', app.includes("showPage('admin', false)") && app.includes('applySessionUser(data.user || data, true)'));

ok('1.0.12 login voye telefòn+email', app.includes('phone: f.phone') && app.includes('phone: pendingAuth.phone'));
ok('1.0.12 erè email_delivery_failed an kreyòl', app.includes('email_delivery_failed') && app.includes('Nou pa t ka voye kòd la'));

ok('1.0.12 bouton Mise à jour sou paj enskripsyon/koneksyon', html.includes('id="auth-update"') && html.includes('Mise à jour') && app.includes('ensureAuthUpdateButton') && app.includes('checkAuthUpdate') && app.includes("id === 'auth-update'"));
ok('1.0.12 bouton kreye pa OTA si index ansyen', app.includes("document.createElement('button')") && app.includes("btn.id = 'auth-update'") && css.includes('.auth-update'));

/* 1.0.16 : koneksyon Admin anndan panèl la (pa konekte / pa pwopriyetè) */
{
  const readme = read('README.md');
  ok('1.0.16 README vèsyon + koneksyon Admin anndan panèl', readme.includes('1.0.57') && readme.includes('Koneksyon Admin anndan panèl la'));
  ok('1.0.16 fòmilè Admin nan index, prefilled pwopriyetè', html.includes('id="admin-login"') &&
    html.includes('id="admin-login-phone"') && html.includes('value="+50933257736"') &&
    html.includes('id="admin-login-email"') && html.includes('value="noelerick7@gmail.com"') &&
    html.includes('id="admin-login-send"') && html.includes('Voye kòd la sou email mwen') &&
    html.includes('id="admin-login-code"') && html.includes('id="admin-login-verify"') &&
    html.includes('Verifye epi antre nan Admin'));
  ok('1.0.16 fòmilè kreye pa OTA si index ansyen + prefill', app.includes('function ensureAdminLogin') &&
    app.includes("phone.value = OWNER_ADMIN_PHONE") && app.includes("emailInput.value = OWNER_ADMIN_EMAIL") &&
    app.includes('function showAdminLogin') && app.includes('function hideAdminLogin'));
  ok('1.0.16 voye kòd: /auth/login pwopriyetè, fallback register si kont pa egziste', app.includes('async function sendAdminLoginCode') &&
    app.includes("api('/auth/login', { method: 'POST', body: { identifier: f.email, email: f.email, phone: f.phone } })") &&
    app.includes('account_not_found') && app.includes("adminLoginMode = 'register'"));
  ok('1.0.16 verifye kòd -> sesyon pèmanan + Admin debloke', app.includes('async function verifyAdminLoginCode') &&
    app.includes("'/auth/login/verify'") && app.includes('saveSession(data.token') &&
    app.includes('persistSessionBackup(data.user)') && app.includes('hideAdminLogin();\n    setAdminLocked(false);'));
  ok('1.0.36 pa konekte/elèv -> fòmilè Admin pa parèt ditou', app.includes('if (!isAdmin()) { hideAdminLogin(); return null; }') && app.includes('function showAdminLogin()'));
  ok('1.0.16 CSS: fòmilè klike menm lè panèl la locked', css.includes('#page-admin.admin-locked #admin-login{opacity:1;pointer-events:auto}') &&
    css.includes('.admin-login'));
  ok('1.0.16 delegasyon klik bouton Admin login', app.includes("closest('#admin-login-send,#admin-login-verify')"));
  ok('1.0.16 saveSession auth pa shadow ankò (saveCourseSession separe)', (app.match(/function saveSession\(/g) || []).length === 1 &&
    app.includes('async function saveCourseSession()') && app.includes("addEventListener('click', saveCourseSession)"));
}
ok('1.0.23 upload: per-file lines + retry + 200MB', app.includes('reeseye') && app.includes('(isVideo ? 200 : 20) * 1024 * 1024') && app.includes('monte') && app.includes('xhr.timeout'));
ok('1.0.23 multipart: FormData streaming, no FileReader/base64 for lessons',
  app.includes('apiUploadMultipart') && app.includes('new FormData()') &&
  app.includes("form.append('file', file, file.name)") &&
  !app.slice(app.indexOf('async function addLesson'), app.indexOf('async function loadManageStudents')).includes('fileToBase64') &&
  app.includes('xhr.timeout = 30 * 60 * 1000'));
ok('1.0.23 dokiman: PDF rann an paj canvas (pa iframe vid Android)', app.includes('renderDocument') && app.includes('pdfjsLib') && app.includes('doc-page') && !app.includes('<iframe class="doc"'));
ok('1.0.23 dokiman imaj/tèks + reeseye', app.includes('doc-image') && app.includes('doc-text') && app.includes('Reeseye'));
// 1.0.23 admin dokiman
ok('1.0.23 admin: ranje leson klike pou louvri (data-open-lesson + viewer admin)', app.includes('data-open-lesson') && app.includes('manage-lesson-viewer') && app.includes('peze pou louvri'));
ok('1.0.23 PDF.js: pwòp sèvè anvan CDN, echèk pa kole, disableWorker rezèv', app.includes("'/pdfjs/'") && app.includes('pdfJsPromise = null') && app.includes('disableWorker'));
ok('1.0.23 zoom dokiman: bouton +/-, reset, pinch, double-tap (PDF/imaj/tèks)', app.includes('setupDocZoom') && app.includes('doc-zoom-in') && app.includes('doc-zoom-out') && app.includes('doc-zoom-reset') && app.includes('doc-zoom-viewport') && app.includes('e.touches.length === 2') && app.includes('applyZoom()') && css.includes('.doc-zoom-bar{position:fixed') && css.includes('bottom:86px') && css.includes('z-index:45') && css.includes('height:58px') && app.includes('🔍 ZOOM') && app.includes('doc-zoom-close') && css.includes('touch-action:pan-x pan-y'));
ok('1.0.31 NatCash pa defo +50933257736 / Noel Erick + kontak menm nimewo', app.includes("'+50933257736'") && app.includes("'Noel Erick'") && app.includes('paymentContactNumber') && app.includes('Kontakte nou sou menm nimewo a') && app.includes('pay-settings-number'));
ok('1.0.31 frè depo anplis pri kou a parèt byen vizib sou ekran peman elèv la', app.includes('deposit-fee-alert') && app.includes('Sonje peye frè depo a tou, anplis pri kou a') && app.includes('pri kou a ka rive konplè') && css.includes('.deposit-fee-alert'));
ok('1.0.32 sètifika modèl egzak: fon modèl la, sèlman non elèv la chanje', app.includes("CERTIFICATE_TEMPLATE_PATH = '/certificate-template.jpg?v=1.0.55'") && app.includes('loadCertificateTemplate') && app.includes('Pinyon Script') && app.includes('x.drawImage(template, 0, 0, W, H)') && app.includes('strokeText(studentName, 821, 490)') && app.includes('fillText(studentName, 821, 490)') && !app.includes('CERTIFICATE_SECRETARY') && !app.includes('courseTitle, 1175') && !app.includes('Code de vérification')); 
ok('1.0.32 sètifika PDF+imaj apre egzamen final', app.includes("downloadCertificate('pdf')") && app.includes("downloadCertificate('png')") && app.includes('/MediaBox [0 0 842 561]'));
ok('1.0.36 upload chunk/resume/retry + doublon sote', app.includes('apiUploadResumable') && app.includes('upload-init') && app.includes('upload-chunk') && app.includes('reeseye ${attempt}/8') && app.includes('Doublon retire otomatikman'));
ok('1.0.36 Paramèt 1 fichye devwa/egzamen + kesyon elèv reponn', app.includes('Paramèt 1 — Fichye') && app.includes('-file\" accept=') && app.includes('Kesyon elèv yo ap reponn') && app.includes('/file`, {}, devoirFile') && app.includes('Louvri fichye') && app.includes('data-assessment-file'));
ok('1.0.36 Paramèt 2 fichye repons koreksyon otomatik, elèv pa wè l', app.includes('Paramèt 2 — Fichye repons yo (koreksyon otomatik)') && app.includes('-answer-file\" accept=') && app.includes('/answer-file`, {}, answerFile') && app.includes('Elèv yo pa janm wè fichye repons sa a') && app.includes('1. B'));
ok('1.0.36 mwayèn yo mande + pwen touswit + sètifika otomatik', app.includes('Mwayèn yo mande pou pase (%)') && app.includes('requiredAverage') && app.includes('averagePercent') && app.includes('Sètifika ou pare otomatikman') && app.includes('passPercent, composeQuestionCount, pointsPerQuestion, totalPoints,'));
ok('1.0.36 mwayèn minimòm sètifika pa kou, 70% (14/20) pa defo, admin chanje l', html.includes('admin-course-cert-min') && html.includes('Mwayèn minimòm pou sètifika') && app.includes('certificateMinAverage') && app.includes('certificateMinAverage20'));
ok('1.0.36 devwa pa konte pou sètifika, sèlman egzamen final + minimòm kou a', app.includes('Pwen devwa yo parèt apa : yo pa konte pou sètifika a') && app.includes('Se sèlman egzamen final sa a ki konte pou sètifika a'));
ok('1.0.36 paramèt sètifika parèt nan kou ki deja la yo (lis + Jere + sove san touche rès la)', app.includes('Mwayèn minimòm pou sètifika : <b>') && app.includes('Paramèt sètifika kou sa a') && app.includes('id="manage-cert-min"') && app.includes('saveManageCertMin') && app.includes("body: { certificateMinAverage }") && app.includes('menm sa ki te kreye anvan yo'));
ok('1.0.36 Paramèt 1/2 sou devwa/egzamen ki deja kreye yo (eta + mete/chanje fichye)', app.includes('existing-assessment') && app.includes('data-existing-file-input') && app.includes('data-existing-answer') && app.includes('uploadExistingAssessmentParam') && app.includes('poko gen fichye — ajoute l isit la') && app.includes('poko gen fichye repons — ajoute l isit la') && app.includes('answerFileName') && app.includes('hasAnswerKey'));

ok('1.0.37 pwen: admin mete pwen pou chak kesyon + total an dirèk nan konstriktè a', app.includes('Pwen pou chak kesyon') && app.includes('-points-per-question') && app.includes('updateBuilderPointsTotal') && app.includes('Pwen kesyon sa a') && app.includes('composeQuestionCount, pointsPerQuestion, totalPoints,'));
ok('1.0.37 pwen: elèv wè chak kesyon + total anvan li kòmanse', app.includes('assessmentPointsSummaryHtml') && app.includes('Chak kesyon vo') && app.includes('kesyon sa a vo') && app.includes('questionPoints') && app.includes('totalPoints'));
ok('1.0.37 pwen: apre koreksyon elèv wè pwen li fè sou total la', app.includes('Apre koreksyon an') && app.includes('resultPointsText') && app.includes('pointsEarned') && app.includes('Pwen ou fè'));
ok('1.0.37 pwen: admin chanje pwen sou devwa/egzamen ki deja kreye + wè pwen elèv yo', app.includes('data-existing-points') && app.includes('saveExistingAssessmentPoints') && app.includes('/points') && app.includes('pwen fè') && app.includes('total '));
ok('1.0.38 fichye repons: gwo bouton + accept */* pou PDF sou Android', app.includes('answer-upload-btn') && app.includes('Chwazi fichye repons yo') && app.includes('accept="*/*"') && app.includes('PDF, TXT oswa DOCX') && app.includes('data-existing-answer-input'));
ok('1.0.40 tout paramèt parèt nan kou ki deja kreye yo (lis verifikasyon + sesyon san devwa/egzamen)', app.includes('manage-params-checklist') && app.includes('renderManageParamsChecklist') && app.includes('Tout paramèt kou sa a (kou ki deja kreye yo tou)') && app.includes('missingAssessmentHtml') && app.includes('poko kreye nan sesyon sa a') && app.includes('data-create-assessment') && app.includes('gotoAssessmentBuilder'));
ok('1.0.40 Paramèt 1 gwo bouton + accept */* + monte otomatikman (ki deja kreye + konstriktè)', app.includes('param1-upload-btn') && app.includes('data-existing-file-input') && app.includes("-file-name") && (app.match(/accept="\*\/\*"/g)||[]).length >= 4);
ok('1.0.40 kantite kesyon: admin mete l nan konstriktè a, espas yo swiv otomatikman', app.includes('Kantite kesyon elèv la ap konpoze sou li') && app.includes('-question-count') && app.includes('syncBuilderQuestionCount') && app.includes('composeQuestionCount, pointsPerQuestion, totalPoints,') && app.includes('pa matche ak kesyon ou ranpli yo'));
ok('1.0.40 kantite kesyon + pwen parèt otomatikman bay elèv (devwa + egzamen)', app.includes('assessmentComposeQuestionCount') && app.includes('Ou ap konpoze sou') && app.includes('Chak kesyon vo') && app.includes('assessmentPointsSummaryHtml(a, kind)'));
ok('1.0.40 kantite kesyon parèt nan kou ki deja kreye yo (lis + edite + sove)', app.includes('existing-count-') && app.includes('Sove kantite kesyon + pwen yo') && app.includes('body: { pointsPerQuestion, composeQuestionCount }') && app.includes('elèv la konpoze sou <b>'));
ok('1.0.40 ekstraksyon otomatik kesyon nan fichye a (PDF/TXT/DOCX) + revizyon admin si pa klè', app.includes('ekstrè kesyon yo otomatikman') && app.includes('kesyon ekstrè otomatikman nan fichye a epi kreye pou elèv yo') && app.includes('admin dwe revize') && app.includes('fromFile: !questions.length'));
ok('1.0.40 elèv: choix multiple + vrai/faux + repons kout + de repons egzak', app.includes("q.type === 'multi'") && app.includes('multi-choice') && app.includes('egzakteman de (2) repons') && app.includes('choiceIndexes') && app.includes("truefalse"));
ok('1.0.40 konstriktè: kalite de repons/vrai-faux/repons kout manyèl tou', app.includes('Chwa miltip a de repons') && app.includes('Vrai ou faux') && app.includes('correctIndexes: idxs'));
ok('1.0.42 re-ekstrè kesyon yo nan fichye ki deja monte a + estati kesyon ranpli', app.includes('data-re-extract') && app.includes('Re-ekstrè kesyon yo nan fichye a') && app.includes('/re-extract') && app.includes('kesyon ranpli') && app.includes('chan kesyon elèv yo ranpli'));
ok('1.0.42 Admin preview kesyon elèv yo (lis/chwa/kalite/pwen/kantite)', app.includes('👁️ Wè kesyon elèv yo ap jwenn') && app.includes('data-preview-questions') && app.includes('/preview') && app.includes('previewAssessmentQuestions') && app.includes('QUESTION_TYPE_LABELS') && app.includes('kesyon elèv yo ap jwenn'));
ok('1.0.42 kesyon ekstrè/sove ranpli chan konstriktè a dirèkteman (tèks/chwa/kalite/pwen/bon repons)', app.includes('populateBuilderQuestions') && app.includes('extractFileIntoBuilder') && app.includes('/admin/extract-questions') && app.includes('extractAnswersIntoBuilder') && app.includes('populateExistingIntoBuilders') && app.includes('data-load-builder') && app.includes('kesyon ranpli nan chan yo'));
ok('1.0.42 relouvri kou a: chan yo chaje fòse + estati vizib ak kantite kesyon an', app.includes('loadExistingIntoBuilder') && app.includes('builder-load-status') && app.includes('kesyon chaje nan chan yo') && app.includes('Ou pa bezwen rekreye l') && app.includes('await populateExistingIntoBuilders()'));
ok('1.0.42 chan vid + fichye la: re-ekstraksyon otomatik san peze bouton, san re-telechaje', app.includes('Chan yo vid men fichye a la') && app.includes("'/re-extract'") && app.includes('findExistingAssessment'));
ok('1.0.42 sove modifye menm egzamen an (PUT), pa kreye yon lòt ankò', app.includes("method: 'PUT', body: payload") && app.includes('existingId') && app.includes('Sove modifikasyon'));
ok('1.0.42 chanje sesyon chaje egzamen sesyon an nan chan yo', app.includes('loadBuilderForSession'));
ok('1.0.43 elèv: A/B/C/D devan chak repons chwa miltip', app.includes('choiceLetter') && app.includes('studentChoiceHtml') && app.includes('choice-letter') && app.includes("choiceLetter(j)}.</b>") && app.includes('Chwazi <b>yon sèl repons</b> : A, B, C oswa D'));
ok('1.0.43 yon sèl repons = radio (yon sèl seleksyon)', app.includes('type="radio" class="single-choice"') && app.includes('name="a-${esc(zone.dataset.assessmentZone)}-q${i}-${esc(q.id || i)}"'));
ok('1.0.43 de repons = checkbox maksimòm de, lòt yo dezaktive', app.includes('type="checkbox" class="multi-choice" data-max-choices="2"') && app.includes('checked.length > 2') && app.includes('x.disabled = !x.checked && checked.length >= 2') && app.includes('/2 repons chwazi') && app.includes('Ou ka chwazi sèlman de (2) repons'));
ok('1.0.45 egzamen ki deja kreye: kalite soti nan requiredChoices (2=de repons, 1=yon repons)', app.includes('normalizedQuestionType') && app.includes('Number(q.requiredChoices) === 2') && app.includes('Number(q.requiredChoices) === 1') && app.includes('type: normalizedQuestionType(q)'));
ok('1.0.45 Admin preview: A/B/C/D + radio yon repons / checkbox de repons dezaktive, san korije', (() => { const s = app.slice(app.indexOf('async function previewAssessmentQuestions'), app.indexOf('async function reExtractAssessmentQuestions')); return s.includes('studentChoiceHtml') && s.includes('type="radio" class="single-choice"') && s.includes('type="checkbox" class="multi-choice" data-max-choices="2"') && s.includes('disabled') && s.includes('questionChoiceInstruction(q)') && !s.includes('correctIndex') && !s.includes('expectedAnswer'); })());
ok('1.0.45 vrai/faux elèv: A. Vrai / B. Faux, yon sèl repons', app.includes('A. Vrai oswa B. Faux'));
ok('1.0.43 elèv pa wè korije a nan ekran kesyon yo', !app.slice(app.indexOf('async function startAssessment'), app.indexOf('async function submitAssessment')).includes('correctIndex') && !app.slice(app.indexOf('async function startAssessment'), app.indexOf('async function submitAssessment')).includes('expectedAnswer'));
ok('1.0.45 Admin builder: A/B/C/D devan chak chwa nan chan pa yo', app.includes('renderBuilderChoiceFields') && app.includes('q-choice-letter') && app.includes('choiceLetter(i)') && app.includes('Chwa yo — A. B. C. D. devan chak repons') && !app.includes('q-choices-in') && css.includes('.q-choice-row'));
ok('1.0.45 egzamen ki deja la: chwa yo ranpli ak lèt, done san lèt, bon repons an lèt', app.includes('renderBuilderChoiceFields(row, q.options') && app.includes('readBuilderChoices(row)') && app.includes('stripChoicePrefix') && app.includes('idxs.map(x => choiceLetter(x))') && app.includes('parseCorrectLetters'));
ok('1.0.47 chak kesyon pwòp gwoup radio li (non inik pa kesyon, seleksyon pa deseleksyone lòt kesyon)', app.includes('name="a-${esc(zone.dataset.assessmentZone)}-q${i}-${esc(q.id || i)}"') && app.includes('name="preview-${esc(assessmentId)}-q${i}-${esc(q.id || i)}"'));
ok('1.0.47 repons elèv yo rete sove pandan l ap chwazi (state persistence)', app.includes('nevs-assessment-answers-') && app.includes('persistAnswers') && app.includes('sessionStorage.setItem(stateKey') && app.includes('saved.choice') && app.includes('sessionStorage.removeItem'));
ok('1.0.47 NEVS DIGITAL ACADEMY retire nan kesyon/repons yo (elèv + preview + builder)', app.includes('cleanQuestionText') && app.includes('NEVS\\s+DIGITAL\\s+ACADEMY') && app.includes('esc(cleanQuestionText(q.prompt))') && app.includes('cleanQuestionText(q.prompt'));
ok('1.0.55 sètifika: siyati Directeur Général + sele NEVS nan modèl la, sèlman non elèv la chanje', app.includes('/certificate-template.jpg?v=1.0.55') && app.includes('siyati') && app.includes('sele NEVS') && app.includes('Directeur Général') && app.includes('strokeText(studentName, 821, 490)'));
ok('1.0.55 sèvè ap reveye: api reeseye otomatikman (503 server_waking + GET rezo), wake ping lè app louvri', app.includes('server_waking') && app.includes('noteServerWaking') && app.includes('wakeServer()') && app.includes('retryNetwork: true') && app.includes("window.addEventListener('online'"));
ok('1.0.55 Admin Peman: lis enskripsyon/peman an premye, paramèt NatCash anba, tout peman chaje, pending an premye', app.includes('Enskripsyon ak peman pou valide') && app.includes("/admin/payments?status=all") && app.includes('normalizePaymentStatus') && app.includes('data-pay-refresh') && app.includes('Valide enskripsyon an') && app.includes('tab.appendChild(card)') && !app.includes('tab.insertBefore(card, tab.firstChild)'));
ok('1.0.55 Admin Peman: enskripsyon elèv yo + kantite nan filtè yo + reeseye si sèvè ap reveye', app.includes('Enskripsyon elèv yo') && app.includes('counts.pending') && app.includes('Reeseye chaje lis la'));
ok('1.0.55 Admin Peman 401: recovery sesyon (istwa token + /me + activate-admin + refresh) san dekonekte', app.includes('recoverSession') && app.includes('allSessionTokens') && app.includes('tokenHistory') && app.includes('sessionRecoveryFailed') && app.includes("apiOnce('/me/activate-admin'") && app.includes("apiOnce('/auth/refresh'") && !app.includes('Sèvè a poko reponn pou sesyon an'));
ok('1.0.55 api reeseye lontan ak backoff + pwogrè (Peman 10 minit, tantativ + segonn parèt)', app.includes('retryBudgetMs: 10 * 60 * 1000') && app.includes('pay-load-progress') && app.includes('Sèvè a ap reveye… tantativ') && app.includes('onRetry: progress'));
ok('1.0.55 si okenn token pa valab: fòmilè kòd Admin anndan panèl la, pa dekoneksyon', app.includes('data-pay-login-code') && app.includes('nouvo kòd email yon sèl fwa') && app.includes('showAdminLogin()'));
ok('1.0.55 sekans: dokiman lib + videyo sekansyèl + pwogrè videyo x/y', app.includes('lesson-locked') && app.includes('Pwogrè videyo yo') && app.includes('Fini videyo ki anvan an anvan w louvri sa a') && app.includes('Dokiman lib') && app.includes('yo pa obligatwa'));
ok('1.0.55 videyo fini nan fen/95% + dokiman lib (paj wè opsyonèl, IntersectionObserver)', app.includes("addEventListener('ended'") && app.includes('95%') && app.includes('IntersectionObserver') && app.includes('/progress') && app.includes('ou pa oblije li l pou egzamen an'));
ok('1.0.55 egzamen final bloke jiskaske tout videyo fini (dokiman pa konte)', app.includes('Egzamen final la bloke') && app.includes('fini tout videyo kou a anvan') && app.includes('seqLocked') && !app.includes('tout videyo ak dokiman'));
ok('1.0.57 kat kou Akèy: imaj kouvèti + detay sesyon/videyo/sètifika', app.includes('course-cover') && app.includes('sessionsCount') && app.includes('videosCount') && app.includes('course-details') && app.includes('Sètifika: minimòm'));
console.log(`\n${pass}/${pass + fail} PASS`);
process.exit(fail ? 1 : 0);

/* Peman 1.0.27 */
ok('1.0.27 admin mete nimewo NatCash + elèv wè l', app.includes('/admin/payment-settings') && app.includes('pay-settings-number') && app.includes('Sove nimewo NatCash la') && app.includes('pay-copy-number'));
ok('1.0.27 prèv multipart + montan/pri kou + nòt referans', app.includes("apiUploadMultipart(`/courses/${encodeURIComponent(c.id)}/payment`") && app.includes('pay-note') && app.includes('Peman an valab pou kou sa a sèlman'));
ok('1.0.27 status peman klè + rezon rejte + filtè admin', app.includes('paymentStatusLabel') && app.includes('data-pay-filter') && app.includes('data-reject-note') && app.includes('duplicate_proof'));

ok('1.0.31 gwo bouton foto prèv + preview + voye bay Admin vizib anvan aksè', app.includes('📸 Telechaje foto prèv peman an') && app.includes('proof-upload-btn') && app.includes('pay-proof-preview') && app.includes('📤 Voye foto prèv la bay Admin nan') && app.includes('proof-cta') && css.includes('.proof-upload-btn'));




