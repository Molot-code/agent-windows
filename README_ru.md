# Parental Control (agent-windows)

Система родительского контроля для Windows x64: ограничивает экранное время и интернет
для пользователей по расписанию, поддерживает ручные блокировки, поправки лимитов,
блокировку экрана и интернета, веб-панель управления, трей и CLI.

English version: [README.md](README.md)

## Возможности

- **Расписание** — индивидуальные окна доступа (день/время) для каждого пользователя.
- **Лимиты** — экранное время и интернет-время за день, поправки (extra time).
- **Ручное управление** — блокировка/разблокировка на N минут или до конца дня, возврат в режим расписания.
- **Блокировка экрана** — fullscreen-оверлей в сессии пользователя (через `agent-cli.exe`).
- **Блокировка интернета** — правило Windows Firewall на пользователя (per-SID).
- **Веб-панель** — статус, пользователи, расписание, activity log, настройки, логи.
- **Трей** — мини-статус и управление из системного трея.
- **PIN-авторизация** — защита веб-панели и админ-API.

## Стек

| Слой | Технология |
|---|---|
| Бэкенд | Rust 2021 (Windows x64): `axum` 0.8 (HTTP API), `rusqlite` (SQLite, WAL), `minijinja` (шаблоны), `tokio`, `tower-http`, `windows-service` (SCM), `windows` (Win32), `windows_firewall`, `tray-icon` + `tao` (трей) |
| Фронтенд | Alpine.js + Tailwind CSS v4; сборка `esbuild` + `tailwindcss` CLI; зависимости через `pnpm` |
| Установщик | Inno Setup 7 (`installer/setup.iss`) |

## Структура проекта

```
├── src/                  # Rust (только бэкенд)
│   ├── bin/
│   │   ├── service.rs    # служба (SCM, главный цикл, apply_lock_state)
│   │   ├── cli.rs        # agent-cli: lock / unlock / lock-system / check-pin
│   │   └── tray.rs       # agent-tray: трей (tao + tray-icon)
│   ├── api/              # HTTP API (router, auth, dto, handlers)
│   ├── db/               # SQLite: schema.rs (DDL), impls/*
│   ├── policy.rs         # политика доступа (evaluate_access, should_lock)
│   ├── firewall.rs       # правило ParentalControl_BlockUser_<SID>
│   ├── native_lock.rs    # fullscreen-блокировка экрана
│   ├── session.rs        # сессии Windows, execute_in_user_session
│   ├── discovery.rs      # UDP-обнаружение (порт 9090)
│   └── ...               # types, config, error, logger, activity, mode, scheduler
├── web/
│   ├── src/              # исходники фронта (app.js — точка входа, state-*.js, input.css)
│   ├── static/           # АРТЕФАКТЫ (app.min.js, tailwind.css) + иконки — руками не править
│   └── templates/        # HTML-шаблоны minijinja (base.html, index.html, partials/)
├── installer/setup.iss   # Inno Setup
├── Taskfile.yml          # task-задачи сборки
├── config.toml           # конфигурация (порт, пути, дефолтные лимиты)
├── eslint.config.js      # ESLint v9 (flat config)
└── package.json          # pnpm-зависимости фронта
```

## Тройка бинарников

| Бинарник | Назначение |
|---|---|
| `ParentalControlSvc.exe` | Служба Windows: API на порту 8765, UDP-обнаружение на 9090, главный цикл (тик 1 с), блокировки, запуск CLI/трея в сессии пользователя. |
| `agent-cli.exe` | Запускается службой в сессии пользователя: `lock <sec>`, `unlock`, `lock-system`, `check-pin <pin>`. |
| `agent-tray.exe` | Трей: опрашивает `/api/status` раз в 5 с, показывает статус и кнопки управления. |

## Требования

- Windows 10/11 x64, **права администратора** для установки/удаления и dev-задач.
- Rust — stable, x64 (edition 2021; `axum` 0.8 требует свежий стабильный тулчейн).
- Node.js 20+ с `pnpm` 9+ (сборка фронта: esbuild, tailwindcss, eslint).
- [go-task](https://taskfile.dev) (`task`) для задач сборки.
- Inno Setup 7 — только для сборки установщика (`task installer`).

## Сборка

```powershell
pnpm install        # зависимости фронта
task                # полный цикл: фронт + cargo build --release + Inno Setup
```

Результат: `installer\output\ParentalControlSetup.exe`.

### Повседневная разработка

Предусловие для `dev-*` задач: служба **уже установлена** (установщик запущен один раз,
или `ParentalControlSvc.exe install`) и shell запущен **от администратора** — задачи
копируют файлы в `C:\Program Files\ParentalControl` и перезапускают службу.

| Команда | Что делает |
|---|---|
| `task dev-frontend` | **Основная команда после правок UI**: сборка фронта (стили + JS; JS-сборка включает `pnpm run lint`), копирование артефактов в `C:\Program Files\ParentalControl`, перезапуск службы. Rust **не пересобирается**. |
| `task dev` | То же, но дополнительно пересобирает Rust (`cargo build --release`). Использовать, если менялись `.rs`. |
| `task dev-watch` | Watch-режим: пересборка фронта и перезапуск службы при изменениях в `web/src/**`, `web/templates/**`. |
| `task styles` | `web/src/input.css` → `web/static/tailwind.css`. |
| `task js` | Только сборка `web/src/app.js` → `web/static/app.min.js` (перед ней `pnpm run lint`). Не доставляет файлы и не перезапускает службу. |
| `pnpm run lint` | ESLint-проверка JS и HTML (шаблонов). |
| `cargo check` | Быстрая проверка Rust. |
| `cargo test template_tests` | Проверка шаблонов minijinja в строгом режиме (запускать после правок `web/templates/**`). |

## Локальный запуск (без установки службы)

Бинарник службы работает и как обычный консольный процесс:

```powershell
# из target/release (или любой папки, где рядом config.toml + static/ + templates/)
.\ParentalControlSvc.exe
```

- `config.toml` читается из **текущей рабочей директории**; если его нет — используются
  встроенные дефолты (`C:\ProgramData\ParentalControl` для данных/логов).
- `static/` и `templates/` ищутся **рядом с exe** (`current_exe()`), поэтому для работы
  веб-панели скопируйте их рядом с бинарником.
- Права администратора для старта не нужны, но блокировка экрана, правила брандмауэра и
  запуск трея работают только при наличии пользовательской сессии и правах на создание
  правил брандмауэра (админ).
- Чтобы сбросить все данные: остановите службу и удалите `C:\ProgramData\ParentalControl`
  (база, токены, логи). Токены пересоздадутся при следующем старте.

## Установка

1. `task` (или `task installer`) — соберёт `installer\output\ParentalControlSetup.exe`.
2. Запустить установщик (нужны права администратора). Он:
   - копирует бинарники, `config.toml`, `static/`, `templates/` в `C:\Program Files\ParentalControl`;
   - создаёт `C:\ProgramData\ParentalControl` с полными правами для пользователей;
   - открывает в брандмауэре TCP 8765 (API) и UDP 9090 (обнаружение);
   - регистрирует и запускает службу `ParentalControlSvc` (автозапуск).
3. Веб-панель откроется на `http://localhost:8765/`.

### Ключевые пути

| Путь | Содержимое |
|---|---|
| `C:\Program Files\ParentalControl\` | бинарники, `config.toml`, `static/`, `templates/` |
| `C:\ProgramData\ParentalControl\data.db` | SQLite-база (WAL) |
| `C:\ProgramData\ParentalControl\api_token.txt` | API-токен (уровень Admin) |
| `C:\ProgramData\ParentalControl\tray_token.txt` | Токен трея |
| `C:\ProgramData\ParentalControl\logs\YYYY-MM-DD\` | логи: `service`, `agent_cli`, `agent_tray`, `debug`, `error` |

### Удаление

Деинсталлятор (нужны права администратора) запрашивает PIN родителя (до 3 попыток,
проверка через `agent-cli.exe check-pin`), затем:

- останавливает и удаляет службу `ParentalControlSvc` (`ParentalControlSvc.exe uninstall`);
- удаляет три правила брандмауэра (API, Discovery UDP, API TCP);
- удаляет файлы из `C:\Program Files\ParentalControl`.

**НЕ удаляется:** `C:\ProgramData\ParentalControl` (база, токены, логи) и созданные
правила брандмауэра на пользователей (`ParentalControl_BlockUser_<SID>`). Для полной
очистки удалите папку `ProgramData` и правила вручную.

## Конфигурация (`config.toml`)

```toml
[service]
name = "ParentalControlSvc"
api_port = 8765            # порт HTTP API
tick_duration_secs = 1     # период главного цикла
log_level = "debug"

[tray]
host = "127.0.0.1"
update_interval_sec = 5    # период опроса /api/status

[paths]
data_dir = "C:\\ProgramData\\ParentalControl"
log_dir  = "C:\\ProgramData\\ParentalControl\\logs"
static_dir = "static"

[limits]
default_limit_sec  = 7200  # дефолтный лимит экранного времени (сек)
default_start_time = "08:00"
default_end_time   = "20:00"
```

Примечания:

- Файл читается из **текущей рабочей директории** (для установленной службы — каталог
  установки). Если файла нет — встроенные дефолты, переменных окружения не поддерживается.
- `tick_duration_secs` — период оценки политики, а не точность блокировки: fullscreen-оверлей
  живёт в сессии пользователя и остаётся до разблокировки.
- `agent_mode` (`local` / `hybrid`) — рантайм-настройка в БД (веб-панель → Настройки),
  а не ключ `config.toml`.

## Токены

- `api_token` (формат `agent_xxxxxxxx`) — генерируется при первом старте, хранится в БД
  (`settings`, `is_secret=1`) и пишется в `C:\ProgramData\ParentalControl\api_token.txt`.
- `tray_token` (формат `tray_<uuid>`) — генерируется при первом старте, хранится в БД и
  пишется в `tray_token.txt`.
- Оба — **плейнтекст**. Чтобы перевыпустить: остановите службу, удалите соответствующую
  строку из `settings` в `data.db` (или удалите `data.db` целиком для полного сброса),
  запустите службу — будут сгенерированы новые токены.

## Веб-панель и PIN

- Панель на `http://localhost:8765/` защищена PIN. PIN устанавливается при первом
  использовании через `POST /api/set_pin` (с `old_pin: null`).
- **Забыли PIN?** Остановите службу и очистите `admin_pin` в
  `C:\ProgramData\ParentalControl\data.db`:

  ```sql
  UPDATE settings SET value = '' WHERE key = 'admin_pin';
  ```

  (или удалите `data.db` для полного сброса). Следующий `POST /api/set_pin` без
  `old_pin` установит новый PIN.

## API

Базовый URL: `http://localhost:8765`. Авторизация: `Authorization: Bearer <token>`.

- `api_token` или admin PIN → уровень **Admin** (все эндпоинты).
- `tray_token` → уровень **Tray** (только чтение статуса + пауза интернета).
- Авторизация проверяется middleware; хендлеры токен не проверяют.

### Эндпоинты

| Метод и путь | Auth | Описание |
|---|---|---|
| `GET /` | — | Веб-панель (SPA, рендер minijinja). |
| `GET /health` | — | Health-check. |
| `GET /api/status` | Tray+ | Статус системы: режим, блокировки, интернет, следующий event, использование. |
| `GET /api/users` | Tray+ | Список пользователей (`sid`, `username`). |
| `GET /api/schedule/{sid}` | Tray+ | Расписание на неделю для пользователя. |
| `POST /api/schedule/{sid}` | Tray+ | Сохранить расписание: `{"schedule": [{day_of_week, enabled, limit_sec, internet_limit_sec, start_time, end_time}, ...]}`. |
| `GET /api/today/{sid}` | Tray+ | Лимиты на сегодня и текущее использование. |
| `POST /api/today/{sid}` | Tray+ | Сохранить лимиты на сегодня: `{"limit_sec", "internet_limit_sec", "extra_time_min", "extra_internet_time_min", "start_time", "end_time"}`. |
| `GET /api/settings` | Tray+ | Список настроек (секретные значения очищаются). |
| `POST /api/set_param` | Admin | Установить настройку: `{"key": "...", "value": "..."}`. |
| `POST /api/manual_action` | Admin | `{"action": "lock" \| "unlock" \| "auto", "until": "YYYY-MM-DD HH:MM:SS" \| "-1"}`. `"-1"` = до конца дня (23:59:59 локального времени). `"auto"` = возврат в расписание (`until` игнорируется). |
| `POST /api/extra_time` | Admin | **Добавить** время: `{"sid", "screen_minutes"?, "internet_minutes"?}` (хотя бы одно поле). |
| `POST /api/set_extra_time` | Admin | **Задать** время абсолютным значением: то же тело. |
| `POST /api/users/toggle_control` | Admin | `{"sid", "enabled": bool}` — включить/выключить контроль для пользователя. |
| `POST /api/users/return_to_scheduled` | Admin | `{"sid"}` — вернуть пользователя в режим расписания. |
| `GET /api/internet/status` | Tray+ | `{"paused": bool, "blocked": bool}` для активного пользователя. |
| `POST /api/internet/pause` | Tray+ | Пауза интернета (source `manual`, действие ребёнка). |
| `POST /api/internet/resume` | Tray+ | Возобновить интернет. |
| `POST /api/internet/block` | Admin | Заблокировать интернет (source `admin`). |
| `POST /api/internet/unblock` | Admin | Разблокировать интернет. |
| `GET /api/activity_log/{sid}?date=YYYY-MM-DD` | Tray+ | Журнал событий (до 1000 за локальную дату; `date` по умолчанию — сегодня). `created_at` — **UTC**, конвертируйте на клиенте. |
| `GET /api/daily_usage/{sid}?date=YYYY-MM-DD` | Tray+ | Использование экрана/интернета за день. |
| `GET /api/logs` | Tray+ | Список дат логов. |
| `GET /api/logs/{date}?source=service&level=info&limit=500` | Tray+ | Строки лога за дату. |
| `GET /api/defaults` | — | Дефолты для UI (источник правды фронта). |
| `POST /api/check_pin` | — | `{"pin": "..."}` — проверка admin PIN. |
| `POST /api/set_pin` | — | `{"old_pin": "..." \| null, "new_pin": "..."}` — установить/сменить PIN. **Намеренно без авторизации**, чтобы трей мог залогиниться до получения токена; `old_pin` должен совпадать с сохранённым PIN, если он уже установлен. |
| `GET /api/is_pin_set` | — | `{"is_set": bool}`. |

### UDP-обнаружение (порт 9090)

`src/discovery.rs` слушает UDP 9090, чтобы удалённый клиент (например, мобильное
приложение) мог найти устройство в локальной сети. Запрос: `AGENT_DISCOVER_REQ`
(старый текстовый формат) или JSON `{"type": "discover", "service": "parental-control"}`.
Ответ: JSON с `device_id` (hostname), `device_name` (из настроек), `ip`, `port`
(порт API) и `version`.

## Правила разработки (коротко)

- **Схема БД** — только `src/db/schema.rs` (+ `ensure_column`).
- **Новый эндпоинт** — `src/api/handlers/*.rs` + регистрация в `src/api/router.rs`.
- **Авторизация** — только middleware `require_auth` / `require_admin`; в хендлерах не проверять.
- **Фронт**: исходники — `web/src/` (ES-модули, точка входа `app.js`), шаблоны — `web/templates/`,
  артефакты `web/static/app.min.js` и `web/static/tailwind.css` руками не править.
- После правок в `web/src/**` или `web/templates/**` — `task dev-frontend` (не `task js`).
- `activity_log.created_at` — всегда **UTC**; конвертация в локальное — на клиенте.
- Детальная карта «куда лезть» и запреты — в `AGENTS.md`.

## Лицензия

Проприетарный проект, все права защищены.
