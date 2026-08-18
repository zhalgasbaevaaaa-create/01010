# Деплой және баптау нұсқаулығы

Бұл құжат жүйені толық іске қосу үшін не істеу керегін қадаммен түсіндіреді.

---

## 0. Қысқаша жағдай

| Бөлік | Күйі |
|---|---|
| Код репозиторийде | ✅ автоматты |
| GitHub Actions workflow | ✅ автоматты |
| GitHub Pages | ⚠️ **бір рет қолмен қосу керек** (1-қадам) |
| Firebase (Google OAuth) | ⚠️ сіздің Google аккаунтыңызбен жасалады (2-қадам) |
| Backend + PostgreSQL | ⚠️ хостинг таңдап орналастыру керек (3-қадам) |
| Google Sheets қолжетімділігі | ⚠️ кестені service account-қа ашу керек (4-қадам) |

PWA GitHub Pages-те статикалық түрде жұмыс істейді. Google OAuth, дерекқор және
Sheets жазуы **backend талап етеді** — оларды статикалық хостингте қауіпсіз
істеуге болмайды (құпия кілттер браузерге түсіп кетер еді).

---

## 1. GitHub Pages қосу (қолмен, 30 секунд)

1. https://github.com/zhalgasbaevaaaa-create/01010/settings/pages ашыңыз
2. **Build and deployment → Source** бөлімінде **GitHub Actions** таңдаңыз
3. Сақтаңыз

Содан кейін:

4. https://github.com/zhalgasbaevaaaa-create/01010/actions ашыңыз
5. **Build, test and deploy to GitHub Pages** → **Run workflow** → `main`

Соңғы URL: **https://zhalgasbaevaaaa-create.github.io/01010/**

---

## 2. Firebase Authentication (Google OAuth)

1. https://console.firebase.google.com → **Add project**
2. **Build → Authentication → Get started → Sign-in method → Google → Enable**
3. **Authentication → Settings → Authorized domains** тізіміне қосыңыз:
   ```
   zhalgasbaevaaaa-create.github.io
   ```
4. **Project settings → General → Your apps → Web app (`</>`)** құрыңыз
5. Көрсетілген `firebaseConfig` мәндерін көшіріп алыңыз

### Repository variables (ашық мәндер)

`Settings → Secrets and variables → Actions → Variables → New repository variable`:

| Аты | Мәні |
|---|---|
| `FIREBASE_API_KEY` | `AIza…` |
| `FIREBASE_AUTH_DOMAIN` | `<project>.firebaseapp.com` |
| `FIREBASE_PROJECT_ID` | `<project-id>` |
| `FIREBASE_APP_ID` | `1:…:web:…` |
| `API_BASE_URL` | backend URL (3-қадамнан кейін) |
| `ASSIGNMENTS_URL` | қосымша тапсырмалар сілтемесі |

> Бұлар **Variables**, Secrets емес — Firebase web config дизайны бойынша ашық
> дерек. Нақты қорғаныс backend жағында ID token тексеру арқылы жүреді.

---

## 3. Backend орналастыру

Кез келген Node.js хостингі жарайды (Render, Railway, Fly.io, VPS).

### 3.1 PostgreSQL

Басқарылатын PostgreSQL алыңыз (Neon, Supabase, Render Postgres, RDS).
`DATABASE_URL` мәнін алыңыз.

### 3.2 Firebase Admin service account

Firebase Console → **Project settings → Service accounts → Generate new private key**.
Жүктелген JSON файлдың **бүкіл мазмұнын** бір жол ретінде `FIREBASE_SERVICE_ACCOUNT_JSON`
айнымалысына қойыңыз.

> ⚠️ Бұл файлды репозиторийге **ешқашан** қоспаңыз.

### 3.3 QR қолтаңба кілті

```bash
openssl rand -hex 32
```

Нәтижені `QR_SIGNING_SECRET` айнымалысына қойыңыз.

### 3.4 Backend env айнымалылары

```
NODE_ENV=production
PORT=8080
DATABASE_URL=postgresql://…
DATABASE_SSL=true
ALLOWED_ORIGINS=https://zhalgasbaevaaaa-create.github.io
FIREBASE_PROJECT_ID=…
FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account",…}
QR_SIGNING_SECRET=…
GOOGLE_SHEETS_ID=15TkwRkG7WAMdzsZTFvV1RqeyATJF1hCB9_1XFwhfDk8
GOOGLE_SERVICE_ACCOUNT_JSON={"type":"service_account",…}
ADMIN_EMAILS=sizdin-emailiniz@gmail.com
ASSIGNMENTS_URL=https://classroom.google.com/
```

### 3.5 Іске қосу

```bash
cd server
npm ci
npm run build
npm run migrate
npm start
```

Тексеру: `curl https://<backend>/health` → `{"status":"ok"}`

### 3.6 Frontend-ті backend-ке қосу

`API_BASE_URL` repository variable мәнін backend URL-іне қойып, workflow-ды
қайта іске қосыңыз.

---

## 4. Google Sheets қолжетімділігі

1. Google Cloud Console → **APIs & Services → Enable APIs → Google Sheets API** қосыңыз
2. **Credentials → Create credentials → Service account** құрыңыз
3. Кілт жасаңыз (JSON) → мазмұнын `GOOGLE_SERVICE_ACCOUNT_JSON` айнымалысына қойыңыз
4. Кестені ашыңыз:
   https://docs.google.com/spreadsheets/d/15TkwRkG7WAMdzsZTFvV1RqeyATJF1hCB9_1XFwhfDk8/edit
5. **Share** → service account поштасын (`…@….iam.gserviceaccount.com`) қосып,
   **Editor** құқығын беріңіз

---

## 5. Студенттер мен оқытушыларды енгізу

`ADMIN_EMAILS` тізіміндегі поштамен кірсеңіз, **Әкімші панелі** ашылады.

API арқылы да қосуға болады:

```bash
curl -X POST https://<backend>/api/admin/students \
  -H "Authorization: Bearer <firebase-id-token>" \
  -H "Content-Type: application/json" \
  -d '{"studentId":"S-001","fullName":"Аты Жөні","email":"student@gmail.com","groupName":"ИС-21","status":"active"}'
```

Тек `status = active` студенттер сабаққа тіркеле алады.
Тізімде жоқ адам «Сіз студенттер тізімінде жоқсыз. Оқытушыға хабарласыңыз.» хабарын көреді.

---

## 6. Телефонға орнату

1. https://zhalgasbaevaaaa-create.github.io/01010/#/install ашыңыз
2. **Android / Chrome**: «Қосымшаны орнату» түймесі нақты орнату сұрауын шығарады
3. **iPhone / Safari**: Safari → Бөлісу → Басты экранға қосу (қолмен, Apple шектеуі)

---

## 7. Ақаулықтарды жою

| Мәселе | Шешім |
|---|---|
| Pages 404 қайтарады | 1-қадам орындалмаған — Source = GitHub Actions |
| «Сервер бапталмаған» | `API_BASE_URL` variable бос |
| Google кіру ашылмайды | Firebase Authorized domains-ке Pages доменін қосыңыз |
| CORS қатесі | Backend `ALLOWED_ORIGINS` мәнін тексеріңіз |
| Sheets жаңармайды | Кестені service account поштасына Editor етіп ашыңыз |
| Камера қосылмайды | HTTPS қажет + браузер параметрлерінен рұқсат беріңіз |
