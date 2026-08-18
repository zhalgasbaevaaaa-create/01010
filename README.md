# Студенттік қатысу жүйесі (Kazakh Student Attendance PWA)

QR код арқылы сабаққа тіркелуге арналған **Progressive Web Application**.
Интерфейс толығымен қазақ тілінде (Ә Ғ Қ Ң Ө Ұ Ү Һ І).

| | |
|---|---|
| **Frontend** | React 18 + TypeScript + Vite, PWA (manifest + service worker) |
| **Auth** | Firebase Authentication (нақты Google OAuth) |
| **Backend** | Node.js 20 + Express + PostgreSQL |
| **Sync** | Google Sheets (күн бойынша жеке парақтар) |
| **CI/CD** | GitHub Actions → GitHub Pages |

---

## 1. Жоба құрылымы

```
.
├── web/                    # PWA (GitHub Pages-ке шығады)
│   ├── public/
│   │   ├── manifest.webmanifest
│   │   ├── sw.js           # offline application shell
│   │   ├── offline.html
│   │   ├── config.json     # ТЕК ашық мәндер (runtime конфигурация)
│   │   └── icons/
│   └── src/
│       ├── auth.tsx        # Firebase Google OAuth
│       ├── api.ts          # Bearer-token API клиенті
│       ├── pages/          # Кіру, Басты бет, Сканер, Күнтізбе, ...
│       └── components/
├── server/                 # Backend API (бөлек хостинг)
│   └── src/
│       ├── db/schema.sql   # PostgreSQL схемасы
│       ├── lib/qr.ts       # HMAC-қолтаңбалы QR токендер
│       ├── lib/sheets.ts   # Google Sheets синхронизациясы
│       ├── middleware/     # Аутентификация + RBAC
│       └── routes/         # student / teacher / admin
├── scripts/
│   ├── write-config.mjs    # Ашық конфигурацияны жазады (секрет сканері бар)
│   └── verify-pwa.mjs      # PWA валидациясы + секрет сканері
└── .github/workflows/deploy.yml
```

---

## 2. Қауіпсіздік принциптері

> **Ешқандай құпия кілт репозиторийде, frontend кодта немесе GitHub Pages-те сақталмайды.**

| Дерек | Орны |
|---|---|
| GitHub PAT | Тек GitHub Actions Secrets (кодта жоқ) |
| Firebase service account | Backend env айнымалысы |
| Google Sheets service account | Backend env айнымалысы |
| PostgreSQL құпия сөзі | Backend env айнымалысы |
| QR қолтаңба кілті | Backend env айнымалысы |
| Firebase **web** config | `config.json` — бұл дизайн бойынша ашық дерек |

Қосымша қорғаныс:

- `scripts/write-config.mjs` — құпия ұқсас мән табылса, билд құлайды
- `scripts/verify-pwa.mjs` — билд шығысын private key / `ghp_…` / DB URL үлгілеріне сканерлейді
- `.gitignore` — `.env`, `*.pem`, `*-service-account*.json` т.б. бұғатталған

Backend қауіпсіздігі: HTTPS, Firebase ID token тексеру, RBAC, `helmet` (CSP, HSTS,
`frame-ancestors: none`), қатаң CORS allow-list, rate limiting, Zod валидациясы,
параметрленген SQL сұраулары, аудит журналы, replay және дубликат қорғанысы.

---

## 3. QR логикасы (нақты, жалған емес)

1. Оқытушы **«Жаңа QR код жасау»** түймесін басады.
2. Backend жаңа сессия жасайды: `sessionId`, `lessonId`, `teacherId`,
   криптографиялық кездейсоқ `nonce`, `iat`, `exp = iat + 900с` (**дәл 15 минут**).
3. Payload HMAC-SHA256 арқылы қолтаңбаланады; токеннің SHA-256 хэші ғана дерекқорда сақталады.
4. Ескі белсенді QR автоматты түрде `revoked` болады (`WHERE status='active'` бойынша
   partial unique index бір сабаққа бір ғана белсенді QR кепілдейді).
5. Кері санақ **сервер уақытымен** жүреді — әр 20 секунд сайын серверден қайта синхрондалады.
6. Студент сканерлегенде backend тексереді: қолтаңба → токен хэші → сессия күйі →
   мерзімі (`expires_at <= now()`) → топ сәйкестігі → дубликат.

QR кодта **ешқандай студент дерегі жоқ**.

---

## 4. Google Sheets

- Қатысу **алдымен PostgreSQL-ге** жазылады (`sync_status = 'pending'`).
- Содан кейін Sheets-ке синхрондалады: әр күн үшін `ДД.ММ.ЖЖЖЖ` атты жеке парақ.
- Парақ бар болса — жаңа жолдар қосылады (дубликат жасалмайды).
- Жолдар уақыт → топ → пән → студент аты бойынша сұрыпталады.
- Sheets қолжетімсіз болса, жазба `pending`/`failed` күйінде қалады және
  фондық воркер оны әр минут сайын қайта синхрондауға тырысады.

---

## 5. Локалды іске қосу

### Frontend

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

`web/public/config.json` файлын толтырыңыз:

```json
{
  "apiBaseUrl": "https://api.example.com",
  "assignmentsUrl": "https://classroom.google.com/",
  "firebase": {
    "apiKey": "…", "authDomain": "…", "projectId": "…", "appId": "…"
  }
}
```

### Backend

```bash
cd server
cp .env.example .env     # мәндерді толтырыңыз (.env коммитке кірмейді)
npm install
npm run migrate
npm run seed -- --teacher-email teacher@example.com --teacher-name "Аты Жөні"
npm run dev
```

---

## 6. Деплой

`main` бранчына push жасалғанда `.github/workflows/deploy.yml` автоматты іске қосылады:

`checkout → install → lint → typecheck → test → build → PWA валидация → artifact → Pages deploy → URL тексеру`

Толық баптау нұсқаулығы: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**

---

## 7. Пәрмендер

| Пәрмен | Web | Server |
|---|---|---|
| `npm run lint` | ✅ | ✅ |
| `npm run typecheck` | ✅ | ✅ |
| `npm test` | ✅ | ✅ |
| `npm run build` | ✅ | ✅ |
| `npm run migrate` | — | ✅ |
| `npm run seed` | — | ✅ |

---

## 8. Ағымдағы деплой күйі

| | |
|---|---|
| **Тірі URL** | https://zhalgasbaevaaaa-create.github.io/01010/ |
| **Орнату беті** | https://zhalgasbaevaaaa-create.github.io/01010/#/install |
| Деплой көзі | `gh-pages` бранчы (production build) |
| GitHub Actions workflow | ⚠️ қолмен қосу керек → [docs/ADD-WORKFLOW.md](docs/ADD-WORKFLOW.md) |
| Backend + Firebase | ⚠️ баптау керек → [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
