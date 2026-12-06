# E2E Test Suite Ready (`TEST_READY.md`) — Englishexam (`read:on`)

> **Status**: **READY FOR M6 VERIFICATION**
> Independently verified by the 5-agent Verification Wave (Forensic Auditor `CLEAN`, 2 Reviewers `APPROVE`, 2 Challengers `PASS`).

## Run Commands
- **Full 4-Tier Suite**: `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier all`
- **Tier-Scoped Execution**:
  - Tier 1 (Isolated Feature Happy Paths): `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier 1`
  - Tier 2 (Boundary, Corner & Negative Cases): `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier 2`
  - Tier 3 (Cross-Feature Pairwise Interactions): `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier 3`
  - Tier 4 (Real-World End-User Journeys): `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier 4`
- **Test Discovery**: `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --list`
- **Build & Run (M6 Full Gate)**: `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --build --tier all`
- **Expected Exit Code**: `0` (all 142 tests pass, 0 failures, 0 errors, 0 unexpected `pageerror`/`console` error/5xx/failed assets)

## Coverage Summary

| Tier | Scope | Minimum Required | Implemented & Verified | Command |
|---|---|---:|---:|---|
| **Tier 1** | Isolated Feature Happy Paths (≥5/feature) | ≥55 | **60** | `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier 1` |
| **Tier 2** | Boundary, Corner & Negative Cases (≥5/feature) | ≥55 | **60** | `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier 2` |
| **Tier 3** | Cross-Feature Pairwise Interactions | ≥11 | **14** | `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier 3` |
| **Tier 4** | Real-World End-User Journeys (`360/390/1280px`) | ≥6 | **8** | `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier 4` |
| **Total** | **Full 4-Tier Opaque-Box E2E Suite** | **≥127** | **142** | `/opt/pyenv/shims/python3 tests/e2e/run-e2e.py --tier all` |

## Feature Checklist (`F-01` – `F-11`)

| Feature | Description | Tier 1 | Tier 2 | Tier 3 Pairwise | Tier 4 Journeys | Status |
|---|---|---:|---:|---|---|---|
| **F-01** | Docs & UI Rename (`제목` → `제목·주장`) + 4:10 Ratio Spec (`소제목` & `title-en`/`title-ko` preserved) | 5 | 5 | T3-05 | T4-04, T4-08 | Ready |
| **F-02** | Phase 0 Focus Enrichment (`grade: 1..5` & `isKeyword` across 229 mock + 110 textbook units) | 5 | 5 | T3-01 | T4-02, T4-07 | Ready |
| **F-03** | Automated QA Gate (`scripts/validate-banks.mts`, 0 errors) | 5 | 5 | T3-13 | — | Ready |
| **F-04** | Vocab Transform Banks (Mock ≥229×9 + Textbook ≥110×9 = 3,051+, phonetic `a`/`an`, `skew <= 4`) | 5 | 5 | T3-01, T3-02, T3-13 | T4-04 | Ready |
| **F-05** | `제목·주장` Banks (210 mock + 8 textbook = 218 items, exact 4:10 ratio, 5 options, 4 trap types + Korean reasons) | 5 | 5 | T3-03, T3-13 | T4-04 | Ready |
| **F-06** | 100-Item Adaptive Level Test Bank (5 grades × 20, zero synonym overlap, 10-Q adaptive UI) | 5 | 5 | T3-04, T3-13 | T4-02, T4-07 | Ready |
| **F-07** | App Integration of Generated Banks & `무작위 배열` FSRS Preserved Intact | 5 | 5 | T3-02..06, T3-08, T3-12 | T4-02..05, T4-07, T4-08 | Ready |
| **F-08** | Cloudflare Worker + D1 + ~10-User Invite/Nickname/PIN Auth + Admin + 6-Pipeline FSRS Sync | 10 | 10 | T3-06..10, T3-14 | T4-01..03, T4-05..08 | Ready |
| **F-09** | First-Visit & Replayable 5-Step Tutorial (`TutorialModal`, localStorage + D1 sync) | 5 | 5 | T3-07, T3-11 | T4-01..03, T4-08 | Ready |
| **F-10** | Cobalt Mobile-First UX (`#1f2de6`, 3-tab no-sidebar, `.sheet.lr` 1fr 1fr at 360px, 0px CLS, zero `<select>`, ≥44px tap targets) | 5 | 5 | T3-11, T3-12, T3-14 | T4-01, T4-02, T4-04, T4-06, T4-08 | Ready |
| **F-11** | Release Readiness (`npm run lint`, `npm run build`, SPA/Worker routing, zero console/5xx errors, `tests/worker-api.test.mts`) | 5 | 5 | — | T4-01, T4-08 | Ready |

## Infrastructure Notes
- **Architecture & Isolation Details**: See [`TEST_INFRA.md`](./TEST_INFRA.md).
- **Runtime**: `/opt/pyenv/shims/python3` (Python 3.12 stdlib `unittest` + Playwright `1.65.2` headless Chromium + `wrangler dev --local` with isolated `--persist-to` temp D1 + Node `v22` `--experimental-strip-types`).
- **Strict Non-Softening**: Zero `assert True`, zero local skips, zero private React/`data-testid` selectors, and guaranteed process-group/temp-dir teardown.
