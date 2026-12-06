# Test Infrastructure (`TEST_INFRA.md`) — Englishexam (`read:on`)

## 1. Architecture & Tech Stack
- **Design Philosophy**: 100% **requirement-driven, opaque-box E2E testing** derived strictly from `.agents/teamwork/ORIGINAL_REQUEST.md`, `PROJECT.md`, and `docs/00..04` user-facing contracts (HTTP `/api/*`, rendered Chromium DOM & viewport geometry, and public CLI/content exports).
- **Runtime Stack (Zero `package.json` Modifications, Zero Installs)**:
  - **Test Runner**: Python 3.12 (`/opt/pyenv/shims/python3`) standard library `unittest` orchestrated via `tests/e2e/run-e2e.py`.
  - **Browser Automation**: Python Playwright Sync API (`playwright==1.65.2`) driving pre-installed headless Chromium (`/opt/ms-playwright/chromium-1255/chrome-linux64/chrome`, `PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright`).
  - **HTTP/Cookie Client**: Pure stdlib `urllib.request` + `http.cookiejar.CookieJar` capturing raw status codes, headers, multiple `Set-Cookie` headers, and JSON error envelopes `{ error: { code, message } }`.
  - **CLI / Content / Build Probes**: Subprocess invocation of Node `v22.23.5` (`node --experimental-strip-types`) and `npm run lint` / `npm run build` / `scripts/validate-banks.mts`.
- **Why Python 3.12 `unittest` instead of `pytest` or Node Playwright**:
  - `/opt/pipx/bin/pytest` runs in an isolated pipx virtualenv without `playwright`, while `/opt/pyenv/shims/python3` has `playwright==1.65.2` pre-installed. Node does not have `playwright` or `tsx` installed, and `package.json` is exclusively owned by the Implementation Track.

## 2. Server Lifecycle & State Isolation (`tests/e2e/harness.py`)
- **Local Full-Stack Server (`WranglerServer`)**:
  - Launches `./node_modules/.bin/wrangler dev --local --ip 127.0.0.1 --port <free> --inspector-port <free> --persist-to <tmp_d1_dir> --show-interactive-dev-session=false` with `CI=true` and `WRANGLER_SEND_METRICS=false`.
  - Streams logs to `<tmp_d1_dir>/wrangler.log` (preventing 64KB pipe deadlocks) and surfaces log tails on failure.
  - Supports external target override via `--base-url <URL>` or `E2E_BASE_URL` environment variable (skipping local `wrangler dev` startup).
  - **Two-Level Readiness Probe**:
    1. `spa_ready`: `GET /` returns `200 text/html` containing `<div id="root">`.
    2. `api_ready`: `GET /api/health` returns `200 application/json` with `{"ok": true, "db": "ok"}` (explicitly rejecting SPA HTML fallback so unimplemented API endpoints never produce false greens).
  - **Guaranteed Teardown**: Process-group launch (`start_new_session=True`), `os.killpg(SIGTERM)` → `SIGKILL` fallback, and `shutil.rmtree(tmp_d1_dir)` via `try/finally`, `atexit`, and signal handlers — zero orphan `wrangler`/`workerd` processes and zero repo directory pollution.
- **Cross-Test Isolation**:
  - **D1 Database**: Fresh `WranglerServer` with isolated `--persist-to <mkdtemp>` per tier, PLUS `WranglerServer.ephemeral()` for destructive/global-state tests (first-user auto-admin `hasAdmin: false → true`, invite-code rotation, 30-user soft cap, user disable/re-enable, rate-limit exhaustion).
  - **Browser State**: Shared Chromium `Browser` per tier, brand-new `BrowserContext` (`locale="ko-KR"`, `timezone_id="Asia/Seoul"`) created and closed per test. Multi-device sync tests open two independent contexts simultaneously.
  - **HTTP Cookies**: Dedicated `CookieJar` per `ApiClient` instance.
  - **Rate-Limit Isolation**: Dedicated per-test usernames (`rl_<hex>`) for `(ip, username)` lockout verification.
  - **Diagnostics**: Automatic attachment of `pageerror`, `console` error, and HTTP `5xx` listeners on every page (strict assertion in `tearDown()` unless explicitly opted out for negative tests).

## 3. Directory Layout
```text
tests/e2e/
├── __init__.py
├── run-e2e.py                                    # Unified CLI runner (--tier 1|2|3|4|all, --list, --base-url, --json, -k, --build)
├── harness.py                                    # WranglerServer, ApiClient, NodeRunner, BrowserManager, CLS/overflow/viewport helpers
├── conftest.py                                   # Pure-Python E2EContext, E2ETestCase base class, resilient UI/API fixtures
├── tier1/                                        # Tier 1: Isolated Feature Happy Paths (60 tests)
│   ├── __init__.py
│   ├── test_f01_to_f03_docs_focus_qa.py          # F-01 (5), F-02 (5), F-03 (5) = 15 tests
│   ├── test_f04_to_f06_banks.py                  # F-04 (5), F-05 (5), F-06 (5) = 15 tests
│   ├── test_f07_app_integration.py               # F-07 (5) = 5 tests
│   ├── test_f08_backend_auth_sync.py             # F-08 (10) = 10 tests
│   └── test_f09_to_f11_tutorial_ux_release.py    # F-09 (5), F-10 (5), F-11 (5) = 15 tests
├── tier2/                                        # Tier 2: Boundary, Corner & Negative Cases (60 tests)
│   ├── __init__.py
│   ├── test_f01_to_f03_boundary.py               # F-01 (5), F-02 (5), F-03 (5) = 15 tests
│   ├── test_f04_to_f06_boundary.py               # F-04 (5), F-05 (5), F-06 (5) = 15 tests
│   ├── test_f07_boundary.py                      # F-07 (5) = 5 tests
│   ├── test_f08_backend_negative.py              # F-08 (10) = 10 tests
│   └── test_f09_to_f11_boundary.py               # F-09 (5), F-10 (5), F-11 (5) = 15 tests
├── tier3/                                        # Tier 3: Cross-Feature Pairwise Interactions (14 tests)
│   ├── __init__.py
│   ├── test_pairwise_content_and_ui.py           # T3-01..T3-05, T3-11..T3-13 (8 tests)
│   └── test_pairwise_auth_sync_ux.py             # T3-06..T3-10, T3-14 (6 tests)
└── tier4/                                        # Tier 4: Real-World End-User Journeys (8 journeys)
    ├── __init__.py
    ├── test_journeys_onboarding_and_study.py     # T4-01..T4-04 (4 journeys)
    └── test_journeys_sync_admin_mobile.py        # T4-05..T4-08 (4 journeys)
```

## 4. 4-Tier Coverage Plan (N = 11 Features: F-01 through F-11)

| Tier | Scope | Minimum Required | Planned Count | Runner Command |
|---|---|---:|---:|---|
| **Tier 1** | Isolated Feature Happy Paths (≥5/feature) | ≥55 | **60** | `python3 tests/e2e/run-e2e.py --tier 1` |
| **Tier 2** | Boundary, Corner & Negative Cases (≥5/feature) | ≥55 | **60** | `python3 tests/e2e/run-e2e.py --tier 2` |
| **Tier 3** | Cross-Feature Pairwise Combinations | ≥11 | **14** | `python3 tests/e2e/run-e2e.py --tier 3` |
| **Tier 4** | Real-World End-User Journeys (360/390/1280px) | ≥6 | **8** | `python3 tests/e2e/run-e2e.py --tier 4` |
| **All** | Full 4-Tier Suite | **≥127** | **142** | `python3 tests/e2e/run-e2e.py --tier all` |

### Feature-to-Tier Traceability
| Feature | Tier 1 | Tier 2 | Tier 3 Pairwise | Tier 4 Journeys |
|---|---:|---:|---|---|
| **F-01** (`제목·주장` rename & 4:10 ratio) | 5 | 5 | T3-05 | T4-04, T4-08 |
| **F-02** (Focus `grade` & `isKeyword` enrichment) | 5 | 5 | T3-01 | T4-02, T4-07 |
| **F-03** (`scripts/validate-banks.mts` QA Gate) | 5 | 5 | T3-13 | — |
| **F-04** (Vocab Transform 3×3×3 banks, skew ≤ 4) | 5 | 5 | T3-01, T3-02, T3-13 | T4-04 |
| **F-05** (`제목·주장` 210 mock + 8 textbook banks) | 5 | 5 | T3-03, T3-13 | T4-04 |
| **F-06** (100-item Adaptive Level Test bank) | 5 | 5 | T3-04, T3-13 | T4-02, T4-07 |
| **F-07** (App integration & `무작위 배열` intact) | 5 | 5 | T3-02..06, T3-08, T3-12 | T4-02..05, T4-07, T4-08 |
| **F-08** (Worker + D1 + ~10-user Auth + 6-FSRS Sync) | 10 | 10 | T3-06..10, T3-14 | T4-01..03, T4-05..08 |
| **F-09** (First-visit & replayable Tutorial) | 5 | 5 | T3-07, T3-11 | T4-01..03, T4-08 |
| **F-10** (Cobalt Mobile-First UX, 0px CLS, 360px) | 5 | 5 | T3-11, T3-12, T3-14 | T4-01, T4-02, T4-04, T4-06, T4-08 |
| **F-11** (Lint/Build/SPA/Worker Release Readiness) | 5 | 5 | — | T4-01, T4-08 |

## 5. Strict Assertion & Non-Softening Policy
- Every test strictly enforces the contracts in `ORIGINAL_REQUEST.md` and `PROJECT.md`.
- Tests **NEVER** swallow exceptions, fall back to `assert True`, or skip unimplemented features during local runs. While Implementation Track milestones M1–M5 are in progress, unimplemented features MUST fail clearly with requirement-oriented diagnostic messages; once M1–M5 complete, all 142 tests must pass 100% in M6.
- Locators strictly use user-facing ARIA roles, accessible names, visible text, CSS computed styles, and bounding-box geometry (`360×740`, `390×844`, `1280×800`) — never private React internals or unrequested `data-testid` attributes.
