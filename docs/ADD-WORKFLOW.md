# GitHub Actions workflow-ды қосу (1 минут)

## Неге қолмен?

Берілген Personal Access Token-де тек **`repo`** скоупы бар, **`workflow`** скоупы жоқ.
GitHub қауіпсіздік ережесі бойынша `workflow` скоупы жоқ токен
`.github/workflows/` ішіндегі файлдарды жасай да, өзгерте де алмайды:

```
! [remote rejected] main -> main
  (refusing to allow a Personal Access Token to create or update
   workflow `.github/workflows/deploy.yml` without `workflow` scope)
```

Бұл — GitHub жағындағы шектеу, кодтағы қате емес.
Сайттың өзі қазір **тірі жұмыс істеп тұр** (gh-pages бранчынан деплой жасалды).

---

## Нұсқа A — Браузер арқылы қосу (ең оңай)

1. Ашыңыз: https://github.com/zhalgasbaevaaaa-create/01010/new/main
2. Файл атына дәл былай жазыңыз:
   ```
   .github/workflows/deploy.yml
   ```
   (`/` таңбасын терген сайын GitHub автоматты түрде қалта жасайды)
3. Осы репозиторийдегі **[`deploy.yml.txt`](../deploy.yml.txt)** файлының мазмұнын
   толығымен көшіріп, редакторға қойыңыз
4. **Commit changes** басыңыз

Содан кейін:

5. https://github.com/zhalgasbaevaaaa-create/01010/settings/pages ашыңыз
6. **Source** мәнін `Deploy from a branch` орнына **`GitHub Actions`** етіп ауыстырыңыз
7. https://github.com/zhalgasbaevaaaa-create/01010/actions → workflow-ды **Run workflow**

---

## Нұсқа B — Токенге `workflow` скоупын беру

1. https://github.com/settings/tokens ашыңыз
2. Токенді таңдап, **`workflow`** құсбелгісін қосыңыз → **Update token**
3. Жаңа токенмен қайта push жасауды сұраңыз — мен қалғанын автоматты бітіремін

---

## Қазіргі күй (workflow-сыз да жұмыс істейді)

| | |
|---|---|
| Сайт | ✅ https://zhalgasbaevaaaa-create.github.io/01010/ |
| Деплой көзі | `gh-pages` бранчы (қолмен билдтелген production build) |
| Workflow қосылғаннан кейін | Әр push-та автоматты lint → typecheck → test → build → deploy |

> Ескерту: `GitHub Actions` көзіне ауысқаннан кейін `gh-pages` бранчы енді
> қолданылмайды — деплой workflow арқылы жүреді.
