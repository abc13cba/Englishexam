# Project: Englishexam (`read:on`)

## Architecture
`read:on` is a full-stack Korean high-school English exam-prep web service (React 19 + TypeScript + Vite 8 + `ts-fsrs` + **Cloudflare Workers + Cloudflare D1 SQLite**) auto-deploying from GitHub `main` via Cloudflare Workers Builds.

- **Single-Deployment Full-Stack Topology (`wrangler.jsonc`)**:
  - Static SPA assets (`./dist`) served from Cloudflare Workers Static Assets with `not_found_handling: "single-page-application"`.
  - Backend REST API (`worker/index.ts`) routed via `assets.run_worker_first: ["/api/*"]`.
  - Persistence via Cloudflare D1 (`binding: "DB"`, `database_name: "englishexam-db"`, `database_id` omitted for automatic Wrangler provisioning on deploy + zero-config local SQLite on `wrangler dev`). Idempotent `ensureSchema(db)` runs on cold start (mirroring `migrations/0001_init.sql`) so first deploy works with zero manual CLI steps.
- **~10-User Auth & Offline-First Sync**:
  - Invite Code + Username/Nickname + Password/PIN (min 4 chars, WebCrypto PBKDF2-SHA256 100k iter + 16B salt) + DB-backed SHA-256 opaque `HttpOnly; SameSite=Lax` session cookie (30-day TTL; `Secure` on HTTPS).
  - First registered account automatically receives `role = 'admin'` and can view/copy/rotate the group invite code, list members, and reset a friend's forgotten password directly in-app.
  - All 6 FSRS pipelines (`recall-meaning`, `recall-cloze`, `title-en`, `title-ko`, `vocab-transform`, `arrange`) plus user state (`userGrade`, `customFocus`, `trash`, `dailyNew`, `dailyActivity`, `uiPrefs`, `tutorialSeenVersion`, `seenTitleIds`) are stored offline-first in `localStorage` scoped by `user.id` and synced via debounced + `keepalive` `PUT /api/sync` with deterministic **per-card FSRS `last_review` timestamp merge** and one-time `local` guest-to-account migration.
- **Content & Mass Problem Bank (`src/content/generated/`)**:
  - Source passages: 21 Mock Exam passages (`src/content/mock2026SepG2.ts`, 164 sentences, 229 focus units) + 2 Textbook lessons (`src/content/textbookNeungyul2.ts`, 7 subheadings, 120 sentences, 110 focus units).
  - Generated banks:
    - **Vocab Transforms (Focus)**: 100% of focus expressions in Mock (≥229 × 9 = 2,061+) and Textbook (≥110 × 9 = 990+) = **3,051+ candidates** (`3 syn + 3 ant + 3 skew`), global `skew` reuse ≤ 4, verified by `scripts/validate-banks.mts`.
    - **`제목·주장` (Unified 제목/주장/요지, exact 4:10 ratio)**: Mock 21 passages × (5 EN + 5 KO = 10/passage) = **210 items**; Textbook 2 lessons × (2 EN + 2 KO = 4/lesson) = **8 items** → **218 items** (1,090 choices with 4 trap types + Korean reasons).
    - **Random Arrangement (`무작위 배열`)**: Kept as-is (working full-sentence shuffle + `arrange` FSRS across 28 units; `arrangementCues` deferred per user request).
    - **Adaptive Level Test Bank**: 100 curated questions (5 grades × 20, zero synonym overlap).
- **UI/UX Hard Constraints**:
  - Cobalt theme (`#1f2de6` accent, `#eef0f3` bg, `#ffffff` paper, `#e2e5ea` surface, `Pretendard Variable`).
  - 3-tab top header (`홈 / 지문 / 유형연습`), **no sidebar**.
  - Mobile 2-column reading preserved (`.sheet.lr` `1fr 1fr`).
  - Zero clipping / zero horizontal overflow at `360px` viewport.
  - Zero native `<select>` elements (horizontal `.pick` / `.pick.sec-pick` pill bars only).
  - Zero layout shift (0px CLS) in 체화 mode (`해석` / `빈칸`).
  - Full passage always shown in `제목·주장` (`…` truncation forbidden).

## Code Layout
```
/home/antigravity/abc13cba/Englishexam/
├── PROJECT.md                        # Global architecture, milestones, contracts
├── TEST_INFRA.md                     # E2E testing track architecture & coverage plan
├── TEST_READY.md                     # E2E test suite completion signal
├── README.md                         # Project & deployment/setup documentation
├── index.html                        # Entry HTML (lang="ko", viewport-fit=cover, Cobalt theme)
├── package.json                      # Dependencies & scripts
├── wrangler.jsonc                    # Cloudflare Worker + Static Assets + D1 binding
├── vite.config.ts                    # Vite build + /api dev proxy to wrangler dev
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json / tsconfig.worker.json
├── docs/                             # Design specs (00..04, updated for 제목·주장 & 4:10 ratio)
├── migrations/
│   └── 0001_init.sql                 # D1 SQLite schema (mirrors worker ensureSchema)
├── worker/
│   ├── index.ts                      # Cloudflare Worker fetch entrypoint (/api/*)
│   ├── db.ts                         # D1 schema bootstrap (ensureSchema) & config helpers
│   ├── crypto.ts                     # WebCrypto PBKDF2-SHA256, SHA-256, constant-time compare
│   ├── auth.ts                       # Auth & Admin route handlers + rate limiting
│   ├── sync.ts                       # GET/PUT /api/sync + deterministic FSRS merge logic
│   └── types.ts                      # Worker Env & API payload types
├── scripts/
│   └── validate-banks.mts            # Automated QA Gate validator (0 errors required)
├── src/
│   ├── main.tsx                      # React root
│   ├── App.tsx                       # Main 3-tab app shell & state coordination
│   ├── styles.css                    # Cobalt design system + mobile-first responsive CSS
│   ├── types.ts                      # Core passage/focus/grade types
│   ├── content/
│   │   ├── mock2026SepG2.ts          # 21 mock passages (explicit grade 1..5 + isKeyword)
│   │   ├── textbookNeungyul2.ts      # 2 textbook lessons (7 subheadings, explicit grade + isKeyword)
│   │   └── generated/
│   │       ├── types.ts              # Shared schemas (VocabTransformEntry, TitleQuestion, LevelTestQuestion)
│   │       ├── vocabTransformsMockA.ts    # Mock 18–31번 (≥118 expr × 9)
│   │       ├── vocabTransformsMockB.ts    # Mock 32–41~42번 (≥111 expr × 9)
│   │       ├── vocabTransformsTextbook.ts # Textbook 2·4과 (≥110 expr × 9)
│   │       ├── titleBankMockA.ts          # Mock 18–31번 (11 × 10 = 110 items)
│   │       ├── titleBankMockB.ts          # Mock 32–41~42번 (10 × 10 = 100 items)
│   │       ├── titleBankTextbook.ts       # Textbook 2·4과 (2 × 4 = 8 items, 4:10 ratio)
│   │       ├── levelTestBank.ts           # 5 grades × 20 = 100 items
│   │       └── index.ts                   # Unified barrel exports
│   ├── lib/
│   │   ├── fsrsScheduler.ts          # FSRS serialized card types
│   │   ├── fsrsPipelines.ts          # 6 independent FSRS pipelines + ownerId scoping + snapshot helpers
│   │   ├── apiClient.ts              # Typed fetch client for /api/*
│   │   ├── authStore.ts              # Auth session state & guest mode helpers
│   │   └── syncEngine.ts             # Offline-first localStorage + debounced/keepalive cloud sync + per-card merge
│   └── components/
│       ├── VocabManagerModal.tsx     # Active vocab, Trash, 10-Q adaptive Level Test
│       ├── AuthScreen.tsx            # Cobalt Invite-Code + Username/PIN login/register (+ guest option)
│       ├── AccountSheet.tsx          # User profile, sync status, tutorial replay, admin controls
│       ├── TutorialModal.tsx         # First-visit & replayable 5-step interactive mobile bottom-sheet tutorial
│       └── Toast.tsx                 # Lightweight undo/status toast notifications
└── tests/
    ├── worker-api.test.mts           # Unit & integration tests for Worker API, auth, rate-limit, FSRS merge
    └── e2e/                          # Opaque-box 4-tier E2E suite (owned by E2E Testing Track)
```

## Feature Inventory
Every Survey feature assigned a milestone (none unassigned).

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F-01 | Docs & UI Rename (`제목` → `제목·주장`) + Ratio Spec | Unify 제목/주장/요지 as `제목·주장` in `docs/00..04`, `README.md`, and all 6 UI/ARIA sites in `src/App.tsx` (preserving `소제목`/`대제목` and `title-en`/`title-ko` FSRS keys); update ratio spec (mock 10/unit : textbook 4/unit) & mark Module C deferred | M1 (docs), M4 (UI) | ORIGINAL_REQUEST.md, survey |
| F-02 | Phase 0 Focus Enrichment (`grade` & `isKeyword`) | Tag all 229 focus units in `mock2026SepG2.ts` with explicit `grade: 1..5` and `isKeyword` (and verify all 110 in `textbookNeungyul2.ts`), 0 substring misses | M1 | docs/01, docs/04, survey |
| F-03 | Automated QA Gate (`scripts/validate-banks.mts`) | Validate all content & generated banks: substring match, union coverage (`grade <= 4 ∪ isKeyword`), 3×3×3 candidates, phonetic `a`/`an`, casing, global `skew <= 4`, `제목·주장` 5+5 mock / 2+2 textbook counts + 5-choice/trap integrity, levelTest 20/grade, simulated vocab runs | M1 | docs/03, docs/04, survey |
| F-04 | Mass Gen — Vocab Transform Banks (Mock + Textbook) | Generate full `3 syn + 3 ant + 3 skew` = 9 candidates for 100% of mock (≥229 × 9 = 2,061+) and textbook (≥110 × 9 = 990+) expressions (`3,051+` total), global `skew <= 4`, 0 QA errors | M2 | ORIGINAL_REQUEST.md, docs/02, survey |
| F-05 | Mass Gen — `제목·주장` Banks (4:10 Ratio) | Generate 5-choice unified 제목/주장/요지 questions with 4 trap types & Korean reasons: Mock 21 × (5 EN + 5 KO) = 210 items, Textbook 2 × (2 EN + 2 KO) = 8 items (exact 4:10 per-unit ratio) | M2 | ORIGINAL_REQUEST.md, docs/02, survey |
| F-06 | Mass Gen — Adaptive Level Test Bank | Generate 100 curated 4-choice + `모름` items (5 grades × 20) with zero synonym overlap | M2 | docs/02, docs/03, survey |
| F-07 | App Integration of Generated Banks & Preserve Arrange | Wire `generated/index.ts` into `App.tsx` & `VocabManagerModal.tsx` (unseen `제목·주장` rotation + trap explanations, upgraded vocab transforms, curated level test); keep `무작위 배열` FSRS intact | M4 | ORIGINAL_REQUEST.md, docs/04, survey |
| F-08 | Full Backend + Cloudflare D1 + ~10-User Auth + 6-Pipeline FSRS Sync | Cloudflare Worker `/api/*` + auto-provisioned D1 + PBKDF2-SHA256 Invite-Code/Username/PIN auth + HttpOnly session cookie + first-user Admin panel + offline-first `user.id`-scoped `localStorage` + debounced/`keepalive` sync with per-card FSRS `last_review` merge + guest migration; clean up legacy Supabase dead code | M3 (API/DB/sync), M4 (UI) | ORIGINAL_REQUEST.md, survey |
| F-09 | First-Visit & Replayable Tutorial (`TutorialModal`) | 5-step Cobalt tutorial auto-shown once on first visit (after auth resolves), persisted in `localStorage` + D1 `user_state`, replayable anytime from header `?` + Home + Account sheet | M4 | ORIGINAL_REQUEST.md, survey |
| F-10 | Final Mobile-First UI/UX Audit & Polish (4 Design Skills) | Audit & polish with `ui-ux-pro-max`, `unslop`, `gemini-frontend-design`, `web-app-development`: 0px CLS in 체화 mode, `<Fragment>` `.pair-row` fix, auto-scroll active sentence, collapse 27 arrange slots, 360px header/dock budget, ≥44px tap targets, `safe-area-inset-bottom`, long-passage UX, `lucide-react` icons, visual Playwright verification at 360/390/1280px | M5 | ORIGINAL_REQUEST.md, survey |
| F-11 | Full E2E Suite (Tiers 1–4) + Tier 5 Hardening + Release Readiness | Opaque-box 4-tier E2E suite (`TEST_READY.md`), 100% pass across Tiers 1–4, white-box Tier 5 adversarial hardening, clean lint/build/QA gate, production deployment readiness notes | E2E Track, M6 | ORIGINAL_REQUEST.md, survey |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|--------------|--------|
| M1 | Foundation: Docs Rename, Focus Tagging & QA Gate | F-01 (docs), F-02, F-03 + `src/content/generated/types.ts` | none | DONE (`sub_orch_m1_resumed` PASS 5/5) |
| M2 | Mass Problem Generation (Banks A, B, D) | F-04 (3,051+ vocab), F-05 (218 `제목·주장`, 4:10 ratio), F-06 (100 level test) | M1 | DONE (`sub_orch_m2_gen3` Wave 2 PASS 5/5: Aud CLEAN, Rev1/2 APPROVE, Chal1/2 PASS) |
| M3 | Full Backend, Cloudflare D1 & ~10-User Auth/Sync API | F-08 (Worker `/api/*`, D1 schema, Auth/Admin/Sync, client `apiClient`/`syncEngine`/`authStore`/`fsrsPipelines` ownerId, dead Supabase cleanup) | none (parallel with M1/M2) | DONE (`sub_orch_m3b_fix` PASS 5/5; checkpoint commit `c182e4f`) |
| M4 | App Integration: Banks, Auth UI, Tutorial & Sync | F-01 (UI), F-07, F-08 (UI), F-09 + functional P0 fixes | M2, M3 | DONE (`sub_orch_m4` Wave 2 PASS 5/5; checkpoint commit `296a0be`) |
| M5 | Final Mobile-First UI/UX Design Audit & Polish | F-10 (all 4 design skills + mobile ergonomics + 0px CLS + 360/390/1280px visual verification) | M4 | IN_PROGRESS (`sub_orch_m5`) |
| M6 | Final Milestone: E2E Pass (Tiers 1–4) & Tier 5 Hardening | F-11 (Phase 1 sequential Tiers 1→4 pass, Phase 2 Tier 5 adversarial hardening, whole-project Forensic Audit) | M5, E2E Track (`TEST_READY.md`) | PLANNED |
| E2E | E2E Testing Track (Parallel) | Opaque-box 4-tier E2E suite (`TEST_INFRA.md`, `tests/e2e/*`, `TEST_READY.md`) | none (parallel from start) | DONE (`e2e_orch_4` PASS 5/5; `TEST_READY.md` published, 142 tests) |

## Interface Contracts

### 1. Generated Content Bank Contracts (`src/content/generated/types.ts` ↔ M2 ↔ M4)
```ts
export type TrapType = 'too-narrow' | 'too-broad' | 'polarity-flip' | 'topic-drift';

export interface VocabTransformEntry {
  syn: [string, string, string, ...string[]];   // >= 3 contextual synonyms (exact grammatical/case fit)
  ant: [string, string, string, ...string[]];   // >= 3 contextual antonyms
  skew: [string, string, string, ...string[]];  // >= 3 unrelated same-POS distractors (global reuse <= 4)
}

export interface TitleOption {
  text: string;
  isCorrect: boolean;
  trapType?: TrapType; // required when isCorrect === false
  reason: string;      // concise Korean explanation (why correct or which trap)
}

export interface TitleQuestion {
  id: string;          // e.g. 'mock-2026-09-18:en:1' or 'tb-neungyul-2-l2:ko:2'
  passageId: string;   // matches Passage.id
  lang: 'en' | 'ko';
  style: 'title' | 'claim' | 'gist'; // 제목·주장·요지 unified type flavor
  options: [TitleOption, TitleOption, TitleOption, TitleOption, TitleOption]; // exact 5, exact 1 isCorrect
}

export interface LevelTestQuestion {
  id: string;          // e.g. 'lt-g1-01'
  grade: 1 | 2 | 3 | 4 | 5;
  phrase: string;
  answer: string;      // Korean meaning
  distractors: [string, string, string]; // exact 3 non-synonymous Korean meanings
  sourcePassageId?: string;
}
```
Barrel export (`src/content/generated/index.ts`):
- `vocabTransformsMock: Record<string, VocabTransformEntry>` (key: `${passageId}:${sentenceIndex}:${phrase}` — matching existing lookup convention OR normalized phrase key; M1 must inspect existing `vocabTransforms.ts` & `App.tsx` lookup key format and lock the exact key format in `src/content/generated/types.ts`!)
- `vocabTransformsTextbook: Record<string, VocabTransformEntry>`
- `allVocabTransforms: Record<string, VocabTransformEntry>`
- `titleBankMock: TitleQuestion[]` (210 items: 21 passages × [5 EN + 5 KO])
- `titleBankTextbook: TitleQuestion[]` (8 items: 2 lessons × [2 EN + 2 KO])
- `allTitleQuestions: TitleQuestion[]` (218 items)
- `levelTestBank: LevelTestQuestion[]` (100 items: 5 grades × 20)

### 2. Worker REST API Contract (`worker/index.ts` ↔ `src/lib/apiClient.ts` ↔ E2E Track)
All JSON responses use `Content-Type: application/json; charset=utf-8` and standard error shape `{ error: { code: string, message: string } }`.

- `GET /api/health` → `200 { ok: true, db: 'ok', hasAdmin: boolean }`
- `POST /api/auth/register`
  - Body: `{ username: string, displayName?: string, password: string, inviteCode?: string }`
  - Rules: `username` 2–20 chars (letters/Korean/digits/`_`/`-`, normalized lowercase); `password` min 4 chars; `inviteCode` optional ONLY when 0 users exist (first user automatically becomes `role: 'admin'`); required for all subsequent users (matches `env.INVITE_CODE` or D1 `app_config.invite_code`, case-insensitive trim); soft cap 30 users.
  - Response: `201 { user: AuthUser, inviteCode?: string }` + `Set-Cookie: readon_session=...; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` (+ `; Secure` on HTTPS).
- `POST /api/auth/login`
  - Body: `{ username: string, password: string }`
  - Rate limit: max 10 failed attempts per `(ip, username)` per 15 min → `429`.
  - Response: `200 { user: AuthUser }` + `Set-Cookie`.
- `POST /api/auth/logout` → `200 { ok: true }` + expires `readon_session` cookie + deletes D1 session row.
- `GET /api/auth/me` → `200 { user: AuthUser }` or `401 { error: { code: 'UNAUTHORIZED', message: '...' } }`.
- `POST /api/auth/change-password` → Body `{ currentPassword: string, newPassword: string }` → `200 { ok: true }`.
- Admin routes (require `user.role === 'admin'`, else `403`):
  - `GET /api/admin/users` → `200 { users: AdminUserSummary[], inviteCode: string }`
  - `POST /api/admin/invite-code` → Body `{ customCode?: string }` (if omitted, generates clean 8-char code) → `200 { inviteCode: string }`
  - `POST /api/admin/reset-password` → Body `{ userId: string, newPassword: string }` → `200 { ok: true }` (also revokes target user's sessions)
  - `PATCH /api/admin/users/:id` → Body `{ disabled: boolean }` → `200 { user: AdminUserSummary }`
- Sync routes (require authenticated session, else `401`):
  - `GET /api/sync` → `200 SyncSnapshot`
  - `PUT /api/sync` → Body `SyncSnapshot` → merges server-side using deterministic per-card FSRS `last_review` (tie-break `reps`, then `lapses`), monotonic `Math.max` for `dailyActivity`/`dailyNew`, union for `customFocus`/`seenTitleIds`, and timestamp LWW for scalar prefs/grade/trash/tutorialSeenVersion → returns `200 { merged: SyncSnapshot, syncedAt: string }`.

```ts
export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'member';
  createdAt: string;
}

export interface SyncSnapshot {
  updatedAt: string;
  userState: {
    userGrade: 1 | 2 | 3 | 4 | 5;
    tutorialSeenVersion: number;
    uiPrefs: {
      lastPassageId?: string;
      source?: '모의고사' | '교과서';
      layout?: 'lr' | 'tb';
      grouping?: 'paired' | 'separate';
      recallStyle?: 'meaning' | 'cloze';
      titleLang?: 'en' | 'ko';
      showNumbers?: boolean;
      ttsRate?: number;
    };
    customFocus: {
      'recall-meaning': Record<string, Array<{ id: string; sentenceIndex: number; phrase: string; meaning: string }>>;
      'recall-cloze': Record<string, Array<{ id: string; sentenceIndex: number; phrase: string; meaning: string }>>;
    };
    trash: {
      'recall-meaning': Record<string, string[]>;
      'recall-cloze': Record<string, string[]>;
    };
    dailyNew: {
      'recall-meaning': Record<string, number>;
      'recall-cloze': Record<string, number>;
    };
    dailyActivity: Record<string, number>;
    seenTitleIds: string[];
  };
  fsrsStates: Array<{
    pipeline: 'recall-meaning' | 'recall-cloze' | 'title-en' | 'title-ko' | 'vocab-transform' | 'arrange';
    scopeId: string; // passageId for recall-*, 'global' for others
    updatedAt: string;
    cards: Record<string, SerializedFsrsCard>;
  }>;
}
```

### 3. Client Storage & Guest Migration Contract (`src/lib/fsrsPipelines.ts` ↔ `src/lib/syncEngine.ts` ↔ `src/App.tsx`)
- All 6 FSRS pipelines AND all user state keys (`userGrade`, `customFocus`, `trash`, `dailyNew`, `dailyActivity`, `uiPrefs`, `tutorialSeenVersion`, `seenTitleIds`) are scoped by active `ownerId` (`user.id` when authenticated, `'local'` in guest mode).
- On first login when `local` namespace contains study data, `syncEngine` merges `local` snapshot into the authenticated user's snapshot and syncs to `/api/sync`, preserving existing study progress losslessly.
- Debounced sync (3s) + immediate `fetch('/api/sync', { method: 'PUT', keepalive: true, ... })` on `visibilitychange === 'hidden'` and `pagehide`.
