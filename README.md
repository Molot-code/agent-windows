# Parental Control (agent-windows)

A parental-control system for Windows x64: per-user screen-time and internet limits by
schedule, manual lock/unlock, extra-time adjustments, full-screen screen lock, per-user
internet blocking, a web admin panel, a system-tray app and a CLI.

Русская версия: [README_ru.md](README_ru.md)

## Features

- **Schedule** — individual access windows (days/hours) per user.
- **Daily limits** — screen time and internet time per day, plus extra-time adjustments.
- **Manual control** — lock/unlock for N minutes or until end of day, return to schedule.
- **Screen lock** — full-screen overlay launched inside the user's session (`agent-cli.exe`).
- **Internet blocking** — per-user (per-SID) Windows Firewall rule.
- **Web panel** — status, users, schedule, activity log, settings, logs.
- **System tray** — mini status and quick actions in the tray.
- **PIN authorization** — protects the web panel and the admin API.

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Rust 2021 (Windows x64): `axum` 0.8 (HTTP API), `rusqlite` (SQLite, WAL), `minijinja` (templates), `tokio`, `tower-http`, `windows-service` (SCM), `windows` (Win32), `windows_firewall`, `tray-icon` + `tao` (tray) |
| Frontend | Alpine.js + Tailwind CSS v4; bundled with `esbuild` + `tailwindcss` CLI; deps managed with `pnpm` |
| Installer | Inno Setup 7 (`installer/setup.iss`) |

## Project layout

```
├── src/                  # Rust (backend only)
│   ├── bin/
│   │   ├── service.rs    # Windows service: SCM, main loop, apply_lock_state
│   │   ├── cli.rs        # agent-cli: lock / unlock / lock-system / check-pin
│   │   └── tray.rs       # agent-tray: system tray (tao + tray-icon)
│   ├── api/              # HTTP API (router, auth, dto, handlers)
│   ├── db/               # SQLite: schema.rs (DDL), impls/*
│   ├── policy.rs         # access policy (evaluate_access, should_lock)
│   ├── firewall.rs       # ParentalControl_BlockUser_<SID> rule
│   ├── native_lock.rs    # full-screen lock overlay
│   ├── session.rs        # Windows sessions, execute_in_user_session
│   ├── discovery.rs      # UDP discovery listener (port 9090)
│   └── ...               # types, config, error, logger, activity, mode, scheduler
├── web/
│   ├── src/              # frontend sources (app.js — entry point, state-*.js, input.css)
│   ├── static/           # BUILT artifacts (app.min.js, tailwind.css) + icons — do not edit by hand
│   └── templates/        # minijinja HTML templates (base.html, index.html, partials/)
├── installer/setup.iss   # Inno Setup script
├── Taskfile.yml          # go-task build tasks
├── config.toml           # configuration (ports, paths, default limits)
├── eslint.config.js      # ESLint v9 (flat config)
└── package.json          # pnpm frontend dependencies
```

## Binaries

| Binary | Role |
|---|---|
| `ParentalControlSvc.exe` | Windows service: HTTP API on port 8765, UDP discovery on 9090, main loop (1 s tick), applies locks, launches the CLI/tray inside the user session. |
| `agent-cli.exe` | Launched by the service inside the user session: `lock <sec>`, `unlock`, `lock-system`, `check-pin <pin>`. |
| `agent-tray.exe` | Tray app: polls `/api/status` every 5 s, shows status and quick actions. |

## Requirements

- Windows 10/11 x64, **administrator** rights for install/uninstall and dev tasks.
- Rust — stable, x64 (edition 2021; `axum` 0.8 requires a recent stable toolchain).
- Node.js 20+ with `pnpm` 9+ (frontend build: esbuild, tailwindcss, eslint).
- [go-task](https://taskfile.dev) (`task`) for build tasks.
- Inno Setup 7 — only to build the installer (`task installer`).

## Building

```powershell
pnpm install        # frontend dependencies
task                # full pipeline: frontend + cargo build --release + Inno Setup installer
```

Output: `installer\output\ParentalControlSetup.exe`.

### Day-to-day development

Prerequisite for the `dev-*` tasks: the service is **already installed** (run the
installer once, or `ParentalControlSvc.exe install`) and you run the shell as
**administrator** — the tasks copy files into `C:\Program Files\ParentalControl` and
restart the service.

| Command | What it does |
|---|---|
| `task dev-frontend` | **Main command after UI changes**: builds the frontend (styles + JS, JS build includes `pnpm run lint`), copies artifacts into `C:\Program Files\ParentalControl`, restarts the service. Does **not** recompile Rust. |
| `task dev` | Same, but also rebuilds Rust (`cargo build --release`). Use when `.rs` files changed. |
| `task dev-watch` | Watch mode: rebuilds the frontend and restarts the service on changes in `web/src/**`, `web/templates/**`. |
| `task styles` | `web/src/input.css` → `web/static/tailwind.css`. |
| `task js` | Builds `web/src/app.js` → `web/static/app.min.js` (runs `pnpm run lint` first). Does not copy files or restart the service. |
| `pnpm run lint` | ESLint check of JS and HTML (templates). |
| `cargo check` | Quick Rust check. |
| `cargo test template_tests` | Strict-mode minijinja template check (run after editing `web/templates/**`). |

## Running locally (without installing the service)

The service binary doubles as a plain console process:

```powershell
# from target/release (or any dir that contains config.toml + static/ + templates/)
.\ParentalControlSvc.exe
```

- `config.toml` is read from the **current working directory**; if absent, built-in
  defaults are used (`C:\ProgramData\ParentalControl` for data/logs).
- `static/` and `templates/` are looked up **next to the exe** (`current_exe()`), so
  copy them next to the binary for the web UI to work.
- Admin rights are not needed to start it, but the screen lock, firewall rules and
  tray launch only work when a user session is present and the process can create
  firewall rules (admin).
- To reset all data: stop the service and delete `C:\ProgramData\ParentalControl`
  (database, tokens, logs). Tokens are regenerated on next start.

## Installation

1. `task` (or `task installer`) — builds `installer\output\ParentalControlSetup.exe`.
2. Run the installer (admin required). It:
   - copies binaries, `config.toml`, `static/`, `templates/` to `C:\Program Files\ParentalControl`;
   - creates `C:\ProgramData\ParentalControl` with full permissions for users;
   - adds firewall rules: TCP 8765 (API) and UDP 9090 (discovery);
   - registers and starts the `ParentalControlSvc` service (auto-start).
3. The web panel opens at `http://localhost:8765/`.

### Key paths

| Path | Contents |
|---|---|
| `C:\Program Files\ParentalControl\` | binaries, `config.toml`, `static/`, `templates/` |
| `C:\ProgramData\ParentalControl\data.db` | SQLite database (WAL) |
| `C:\ProgramData\ParentalControl\api_token.txt` | API token (Admin level) |
| `C:\ProgramData\ParentalControl\tray_token.txt` | Tray token |
| `C:\ProgramData\ParentalControl\logs\YYYY-MM-DD\` | logs: `service`, `agent_cli`, `agent_tray`, `debug`, `error` |

### Uninstallation

The uninstaller (admin required) asks for the parent PIN (up to 3 attempts, checked via
`agent-cli.exe check-pin`), then:

- stops and deletes the `ParentalControlSvc` service (`ParentalControlSvc.exe uninstall`);
- removes the three firewall rules (API, Discovery UDP, API TCP);
- removes the files from `C:\Program Files\ParentalControl`.

**What is NOT removed:** `C:\ProgramData\ParentalControl` (database, tokens, logs) and
any per-user firewall rules (`ParentalControl_BlockUser_<SID>`) that were created. Delete
the `ProgramData` folder and the firewall rules manually if you want a full cleanup.

## Configuration (`config.toml`)

```toml
[service]
name = "ParentalControlSvc"
api_port = 8765            # HTTP API port
tick_duration_secs = 1     # main-loop period
log_level = "debug"

[tray]
host = "127.0.0.1"
update_interval_sec = 5    # /api/status poll interval

[paths]
data_dir = "C:\\ProgramData\\ParentalControl"
log_dir  = "C:\\ProgramData\\ParentalControl\\logs"
static_dir = "static"

[limits]
default_limit_sec  = 7200  # default daily screen-time limit (sec)
default_start_time = "08:00"
default_end_time   = "20:00"
```

Notes:

- The file is read from the **current working directory** (for the installed service
  that is the install directory). Missing file → built-in defaults, no env overrides.
- `tick_duration_secs` is the policy-evaluation period, not the lock granularity: the
  full-screen overlay lives in the user session and stays up until unlock.
- `agent_mode` (`local` / `hybrid`) is a runtime setting in the database (web panel →
  Settings), not a `config.toml` key.

## Tokens

- `api_token` (format `agent_xxxxxxxx`) — generated on first start, stored in the DB
  (`settings`, `is_secret=1`) and written to `C:\ProgramData\ParentalControl\api_token.txt`.
- `tray_token` (format `tray_<uuid>`) — generated on first start, stored in the DB and
  written to `tray_token.txt`.
- Both are **plaintext**. To rotate: stop the service, delete the corresponding
  `settings` row in `data.db` (or delete `data.db` entirely to reset everything), start
  the service — new tokens are generated.

## Web panel & PIN

- The panel at `http://localhost:8765/` is protected by a PIN. The PIN is set on first
  use via `POST /api/set_pin` (with `old_pin: null`).
- **Forgot the PIN?** Stop the service and clear the `admin_pin` setting in
  `C:\ProgramData\ParentalControl\data.db`:

  ```sql
  UPDATE settings SET value = '' WHERE key = 'admin_pin';
  ```

  (or delete `data.db` for a full reset). The next `POST /api/set_pin` call without
  `old_pin` will set a new PIN.

## API

Base URL: `http://localhost:8765`. Authorization: `Authorization: Bearer <token>`.

- `api_token` or the admin PIN → **Admin** level (all endpoints).
- `tray_token` → **Tray** level (read-only status + internet pause).
- Auth is enforced by middleware; handlers do not check tokens.

### Endpoints

| Method & path | Auth | Description |
|---|---|---|
| `GET /` | — | Web panel (minijinja-rendered SPA). |
| `GET /health` | — | Health check. |
| `GET /api/status` | Tray+ | System status: mode, lock state, internet, next event, usage. |
| `GET /api/users` | Tray+ | List of users (`sid`, `username`). |
| `GET /api/schedule/{sid}` | Tray+ | Weekly schedule for a user. |
| `POST /api/schedule/{sid}` | Tray+ | Save weekly schedule: `{"schedule": [{day_of_week, enabled, limit_sec, internet_limit_sec, start_time, end_time}, ...]}`. |
| `GET /api/today/{sid}` | Tray+ | Today's limits and current usage. |
| `POST /api/today/{sid}` | Tray+ | Save today's limits: `{"limit_sec", "internet_limit_sec", "extra_time_min", "extra_internet_time_min", "start_time", "end_time"}`. |
| `GET /api/settings` | Tray+ | Settings list (secret values are blanked). |
| `POST /api/set_param` | Admin | Set a setting: `{"key": "...", "value": "..."}`. |
| `POST /api/manual_action` | Admin | `{"action": "lock" \| "unlock" \| "auto", "until": "YYYY-MM-DD HH:MM:SS" \| "-1"}`. `"-1"` = until end of day (23:59:59 local). `"auto"` = return to schedule (then `until` is ignored). |
| `POST /api/extra_time` | Admin | **Add** extra time: `{"sid", "screen_minutes"?, "internet_minutes"?}` (at least one field). |
| `POST /api/set_extra_time` | Admin | **Set** extra time to an absolute value: same body. |
| `POST /api/users/toggle_control` | Admin | `{"sid", "enabled": bool}` — enable/disable control for a user. |
| `POST /api/users/return_to_scheduled` | Admin | `{"sid"}` — return a user to schedule mode. |
| `GET /api/internet/status` | Tray+ | `{"paused": bool, "blocked": bool}` for the active user. |
| `POST /api/internet/pause` | Tray+ | Pause internet (source `manual`, child action). |
| `POST /api/internet/resume` | Tray+ | Resume internet. |
| `POST /api/internet/block` | Admin | Block internet (source `admin`). |
| `POST /api/internet/unblock` | Admin | Unblock internet. |
| `GET /api/activity_log/{sid}?date=YYYY-MM-DD` | Tray+ | Activity log (up to 1000 events for the local date; `date` defaults to today). `created_at` is **UTC** — convert on the client. |
| `GET /api/daily_usage/{sid}?date=YYYY-MM-DD` | Tray+ | Screen/internet usage for a day. |
| `GET /api/logs` | Tray+ | List of log dates. |
| `GET /api/logs/{date}?source=service&level=info&limit=500` | Tray+ | Log lines for a date. |
| `GET /api/defaults` | — | UI defaults (single source of truth for the frontend). |
| `POST /api/check_pin` | — | `{"pin": "..."}` — verify the admin PIN. |
| `POST /api/set_pin` | — | `{"old_pin": "..." \| null, "new_pin": "..."}` — set/change the admin PIN. **Intentionally unauthenticated** so the tray can log in before it has a token; `old_pin` must match the stored PIN when one is set. |
| `GET /api/is_pin_set` | — | `{"is_set": bool}`. |

### UDP discovery (port 9090)

`src/discovery.rs` listens on UDP 9090 so that a remote client (e.g. a mobile app) can
find the device on the LAN. Request: `AGENT_DISCOVER_REQ` (legacy text) or JSON
`{"type": "discover", "service": "parental-control"}`. Response: JSON with
`device_id` (hostname), `device_name` (from settings), `ip`, `port` (API port) and
`version`.

## Development rules (short version)

- **DB schema** — only `src/db/schema.rs` (+ `ensure_column`).
- **New endpoint** — `src/api/handlers/*.rs` + registration in `src/api/router.rs`.
- **Auth** — only `require_auth` / `require_admin` middleware; never in handlers.
- **Frontend** — sources in `web/src/` (ES modules, entry `app.js`), templates in
  `web/templates/`; never hand-edit `web/static/app.min.js` or `web/static/tailwind.css`.
- After changes in `web/src/**` or `web/templates/**` run `task dev-frontend` (not `task js`).
- `activity_log.created_at` is always **UTC**; convert to local time on the client.
- Full map of "where to look" and hard rules — see `AGENTS.md`.

## License

Proprietary — all rights reserved.
