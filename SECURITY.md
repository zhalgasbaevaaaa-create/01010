# Қауіпсіздік саясаты / Security policy

## Құпия деректерді басқару

Бұл репозиторийде **ешқандай** құпия дерек сақталмайды.

| Дерек түрі | Қайда сақталады | Репозиторийде бар ма? |
|---|---|---|
| GitHub Personal Access Token | GitHub Actions Secrets | ❌ жоқ |
| Firebase service-account private key | Backend env secret | ❌ жоқ |
| Google Sheets service-account key | Backend env secret | ❌ жоқ |
| PostgreSQL құпия сөзі | Backend env secret | ❌ жоқ |
| QR HMAC signing secret | Backend env secret | ❌ жоқ |
| Firebase web config (apiKey, appId) | `web/public/config.json` | ✅ (дизайн бойынша ашық) |

### Firebase web apiKey неге ашық?

Firebase web `apiKey` — құпия кілт емес, жоба идентификаторы. Google оны ашық
деп құжаттайды. Нақты қорғаныс:

- Firebase **Authorized domains** allow-list
- Backend жағында ID token-ды Admin SDK арқылы тексеру (`verifyIdToken`, `checkRevoked: true`)
- Студенттің авторизациялық дерекқорда `active` күйде болуын тексеру

## Автоматты қорғаныс механизмдері

1. **`scripts/write-config.mjs`** — жазылатын конфигурацияда құпияға ұқсас мән
   (private key, `ghp_…`, DB URL) болса, билд құлайды.
2. **`scripts/verify-pwa.mjs`** — бүкіл билд шығысын құпия үлгілеріне сканерлейді.
3. **`.gitignore`** — `.env`, `*.pem`, `*.key`, `*-service-account*.json`,
   `credentials.json`, `.netrc`, `.git-credentials` бұғатталған.
4. **CI логтары** — токен ешқашан `echo`/`print` етілмейді.

## Backend қауіпсіздік бақылаулары

| Бақылау | Іске асыру |
|---|---|
| HTTPS | Хостинг деңгейінде + HSTS (`helmet`) |
| Аутентификация | Firebase ID token, `verifyIdToken(..., true)` |
| Авторизация / RBAC | `requireRole('student' \| 'teacher' \| 'admin')` |
| SQL injection | Барлық сұраулар параметрленген (`$1, $2, …`) |
| XSS | React авто-escaping; `dangerouslySetInnerHTML` қолданылмайды |
| CSRF | Cookie қолданылмайды — тек `Authorization: Bearer` |
| CORS | Қатаң allow-list, wildcard жоқ, `credentials: false` |
| Rate limiting | Глобалды 120/мин, check-in 12/мин, QR жасау 30/мин |
| Input валидация | Zod схемалары барлық body/params үшін |
| Security headers | `helmet`: CSP, HSTS, `frame-ancestors: none`, `no-referrer` |
| Body size limit | 32 KB |
| Audit logging | `audit_logs` кестесі (actor, action, outcome, IP) |
| Replay protection | Токен хэші + `nonce` + бір сабаққа бір белсенді сессия |
| Duplicate protection | `UNIQUE (lesson_id, student_id)` дерекқор деңгейінде |
| Error leakage | Тек тұрақты кодтар қайтарылады, стек трейс жоқ |

## Тексерілген шабуыл сценарийлері

`server/src/test/qr.test.ts` (13 тест) келесілерді тексереді:

- ✅ Басқа кілтпен қолтаңбаланған токен қабылданбайды (forgery)
- ✅ Payload өзгертілсе (lesson / teacher / timestamp) қабылданбайды
- ✅ Бұзылған/бос/шамадан тыс үлкен токендер қабылданбайды
- ✅ Мерзімі өткен токен сервер уақыты бойынша қабылданбайды
- ✅ QR өмір сүру уақыты дәл 900 секунд
- ✅ Әр токен бірегей (nonce + hash)
- ✅ Ротациядан кейін ескі токен хэші сәйкес келмейді (replay)

Дерекқор/маршрут деңгейіндегі қорғаныс (SQL injection, RBAC, дубликат, топ
сәйкестігі) кодта іске асырылған, бірақ **тірі PostgreSQL инстансын талап
ететін интеграциялық тестілер бұл ортада орындалмады** — оларды backend
орналастырылғаннан кейін жүргізу керек.

## Осалдық туралы хабарлау

Осалдық тапсаңыз, оны публикалық issue ретінде **жарияламаңыз** —
репозиторий иесіне тікелей хабарласыңыз.
