# NEVS DIGITAL ACADEMY — App Android (Capacitor)

Lekòl anliy NEVS DIGITAL ACADEMY : elèv yo enskri, peye kou yo ak NatCash,
swiv leson videyo/dokiman, fè devwa ak egzamen final, epi telechaje sètifika yo.
Tout entèfas la an **kreyòl ayisyen**.

- **appId** : `com.ricks.nevsacademy` · **Vèsyon** : 1.0.57
- **Sèvè pa defo** : `https://nevs-academy-server.onrender.com`
  (ou ka chanje l nan app la : **Profil-Paramèt → Adrès sèvè a**)

## Sa app la genyen

### Elèv
- **Enskripsyon** : Non, Prenon, Telefòn (`+509` pa defo), Email → kòd verifikasyon
  6 chif sou email la. Si w kite app la pandan w ap tann kòd la, ekran kòd la
  rete la lè w retounen. **« Mwen gen kont deja »** pou konekte (telefòn/email + kòd).
  Bouton **🔄 Mise à jour** vizib sou paj enskripsyon/koneksyon an pou tcheke/aplike OTA san reenstale. Yon sèl kont pa nimewo telefòn ak pa email — erè yo parèt an kreyòl.
- **Sesyon an rete** : app la louvri dirèkteman sou Akèy si w deja konekte.
  Dekonekte nan Profil-Paramèt sèlman.
- **Akèy** : non elèv la anlè (Non Prenon), logo, lis kou yo youn anba lòt
  (tit, deskripsyon, pri HTG, eta : **Achte ✓ Peye / An atant validasyon / Poko peye**).
- **Kou ki poko peye** : pri a, enstriksyon peman **NatCash** (nimewo admin nan
  parèt si sèvè a voye l), voye **foto prèv peman an** soti nan galri telefòn ou,
  eta « An atant validasyon » jiskaske admin nan valide.
- **Kou ki peye** : lis leson yo — **videyo** an streaming ak kontwòl lekti
  (san bouton telechaje, san meni dwat), **dokiman** ki parèt anndan app la.
- **Devwa** ak **egzamen final** : kesyon chwa miltip (MCQ) ak repons tèks,
  nòt/pwen parèt apre w voye repons yo.
- **Sètifika** lè w pase egzamen final la : **Telechaje sètifika PDF** oswa
  **Telechaje sètifika imaj** (PNG), ak non w, kou a, nòt, dat ak kòd verifikasyon.
- **Navigasyon anba** : Akèy / Kou mwen / Admin (si w admin) / Profil-Paramèt.
  Bouton retou telefòn nan fèmen fenèt yo, retounen nan paj anvan an, epi soti
  nan app la sou Akèy — li pa janm dekonekte w.

### Admin (👑, si sèvè a di `isAdmin`)
- **Koneksyon Admin anndan panèl la** : si w poko konekte kòm Admin (oswa kont
  la se pa kont pwopriyetè a), Panèl Admin nan montre yon fòmilè koneksyon
  anndan l menm, ak telefòn/email pwopriyetè a deja ekri : **Voye kòd la sou
  email mwen** → ekri kòd 6 chif la → **Verifye epi antre nan Admin** debloke
  panèl la, epi sesyon an rete konekte pou tout tan.
- **Kreye yon kou** (tit, pri HTG, deskripsyon), **Modifye** / efase chak kou.
- Nan chak kou : **ajoute videyo** soti nan galri telefòn ou (ak ba pwogrè),
  **ajoute dokiman**, **kreye devwa** ak **egzamen final** (kesyon MCQ ak chwa +
  bon repons, oswa repons tèks yo atann, ak pwen chak kesyon).
- **Peman an atant** : wè foto prèv la an gwo, **Valide** oswa **Rejte**.
- **Lis elèv** chak kou ak eta peman yo ak nòt devwa/egzamen yo.

### Paramèt
Adrès sèvè a (konfigirab), vèsyon app la, tcheke aktyalizasyon (`/app-info`),
dekonekte, efase kont (si sèvè a sipòte l).

## Estrikti

```
www/index.html · www/app.js · www/style.css · www/logo.png   (app la)
resources/icon.png (1024) · resources/splash.png (2048)      (logo ofisyèl)
scripts/make_logo.py                                         (trete logo sous la ak PIL)
capacitor.config.json · package.json
.github/workflows/build-apk.yml                              (build APK sou GitHub)
test-app.js                                                  (tès : node test-app.js)
```

Logo a se logo ofisyèl pwopriyetè a bay (NEVS DIGITAL ACADEMY, « Aprann •
Aplike • Reyisi »). Li parèt nan ikòn app la, splash la, ekran koneksyon an,
header a, pwofil la ak sou sètifika a. Pou rejenere fichye yo soti nan logo
sous la : `python3 scripts/make_logo.py <chemen-logo-sous>`.

## Build APK

Workflow GitHub Actions la (`.github/workflows/build-apk.yml`, deklanche manyèlman)
enstale Capacitor, ajoute platfòm Android la, jenere ikòn yo soti nan logo a,
epi build APK a (`NevsDigitalAcademy.apk`, release `v1.0.57`).

- Si sekrè siyati yo la (`NEVS_ACADEMY_KEYSTORE_B64`, `NEVS_ACADEMY_KEYSTORE_PASSWORD`,
  `NEVS_ACADEMY_KEY_ALIAS`, `NEVS_ACADEMY_KEY_PASSWORD` nan
  Settings → Secrets and variables → Actions), APK a siyen an **release** ak menm
  kle a chak fwa — aktyalizasyon yo enstale sou ansyen vèsyon an.
- Si sekrè yo pa la, workflow la fè yon **build debug** (fallback) pou app la ka
  soti kanmenm. ⚠️ APK debug la pa ka aktyalize sou yon APK release siyen :
  mete sekrè yo anvan w distribiye app la bay elèv yo.

## Kontra API (sèvè a)

App la pale ak sèvè a konsa (token `Authorization: Bearer …`) :

| Aksyon | Endpoint |
|---|---|
| Enskripsyon / verifikasyon | `POST /register` `{nom,prenom,phone,email}` → `POST /register/verify` `{phone,email,code}` → `{token,user}` |
| Koneksyon / verifikasyon | `POST /login` `{phone,email}` → `POST /login/verify` `{phone,email,code}` → `{token,user}` |
| Sesyon | `POST /logout` · `GET /me` → `{user,isAdmin}` · `DELETE /me` (efase kont, si sipòte) |
| Kou | `GET /courses` → `{courses:[{id,title,description,price,cover,myStatus}]}` · `GET /courses/:id` (detay + leson + devwa/egzamen + aksè + nimewo NatCash si genyen) |
| Kou (admin) | `POST /courses` · `PUT /courses/:id` · `DELETE /courses/:id` |
| Leson (admin) | `POST /courses/:id/lessons` `{title,type:'video'\|'document',dataBase64,mime,name}` |
| Medya | `GET /media/:lessonId?token=…` (streaming videyo/dokiman) |
| Peman | `POST /courses/:id/pay` `{proofBase64,mime}` |
| Peman (admin) | `GET /admin/payments` · `POST /admin/payments/:id/validate` `{approve:true/false}` |
| Elèv (admin) | `GET /admin/courses/:id/students` |
| Devwa / egzamen | `POST /courses/:id/devoir` (admin) `{title,questions:[{text,type:'mcq'\|'text',choices,correct,points}]}` · `GET /courses/:id/devoir` · `POST /courses/:id/devoir/submit` `{answers}` → `{score,total,points}` — menm bagay pou `/exam` |
| Sètifika | `GET /courses/:id/certificate` → `{eligible,studentName,courseTitle,score,date,code}` |
| Aktyalizasyon | `GET /app-info` → `{version, apkUrl?}` |

Repons devwa/egzamen yo voye kòm `answers: [{index, questionId, choiceIndex?, answer}]`
(pou MCQ, `answer` = tèks chwa a epi `choiceIndex` = pozisyon l).
Kesyon MCQ yo sove ak `correct` = tèks bon repons lan + `correctIndex`.

## Tès

```bash
node --check www/app.js
node test-app.js
```
## Mise à jour OTA (1.0.6)
Depi 1.0.6, modifikasyon www (app.js/style.css) rive anndan app la san reenstale APK a : app la tcheke `/ota/manifest.json` lè l louvri epi lè admin nan antre, verifye SHA-256, sere bundle la, relanse, sesyon an rete. Sèlman chanjman natif Android (minNativeVersion pi wo) mande nouvo APK. Chak nouvo vèsyon OTA : monte vèsyon an, mete www/app.js+style.css nan `www-ota/` depo sèvè a, epi pibliye sèvè a.
