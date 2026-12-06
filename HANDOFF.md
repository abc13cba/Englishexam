# HANDOFF — read:on (Englishexam) → Codex

> 작성: 2026-12-06. 이전 담당(Antigravity/teamwork)이 쿼터 소진으로 중단. 아래 상태에서 이어서 작업.
> 저장소: https://github.com/abc13cba/Englishexam (branch `main`, Cloudflare Workers Static Assets 자동배포)
> 사용자 응답 언어: **한국어, 간결하게**.

## 1. 제품 개요
고2 내신 영어 학습 웹앱 `read:on`. 모바일 중심, Cobalt 테마, 3탭 구조. FSRS(ts-fsrs) 6개 파이프라인:
`recall-meaning`, `recall-cloze`, `title-en`, `title-ko`, `vocab-transform`, `arrange`.
콘텐츠: 모의고사 21지문 + 교과서(NE능률 오선영) 2·4과. 자세한 스펙은 `docs/00~04`, 설계/계약은 `PROJECT.md`, E2E는 `TEST_INFRA.md`·`TEST_READY.md`.

## 2. 현재 상태 (마일스톤)
| 마일스톤 | 상태 |
|---|---|
| M1 문서·태깅·validate-banks 게이트 | 완료 |
| M2 문제 대량 생성 (어휘변형 후보 3,051 / 제목·주장 218 = 모의 210 + 교과서 8 / 레벨테스트 100) | 완료, 5인 검증 통과 |
| M3 백엔드 (Cloudflare Worker + D1, 인증·동기화) | 완료, 테스트 24/24 |
| M4 앱 연동 (로그인/가입 UI, 관리자, 동기화, 튜토리얼) | 완료, 5인 검증 통과 (`296a0be`) |
| M5 모바일 UI/UX 디자인 검수 | **구현 완료·로컬 검증 통과, 5인 검증 게이트는 미완료** (커밋 `M5 wip`) |
| M6 E2E 142개 실행·하드닝·최종 감사 | **미착수** |
| 배포 (push, D1 생성/바인딩, 초기 관리자) | **미착수** — 아직 원격에 push 안 됨 |

검증 완료 명령(마지막 실행 시 모두 통과): `npm run lint`, `npm run build`, `npm run test:worker`(24 pass), `npm run validate:banks -- --full`(errors=0).

## 3. 남은 작업 (순서대로)
1. **M5 마무리 검증**: 360×800, 390×844, 1280×800에서 가로 스크롤 없음, 터치 타겟 ≥44px, 모달/시트(AuthScreen, AccountSheet, TutorialModal, VocabManagerModal, Toast) 겹침·잘림 확인. 이상 시 `src/styles.css`/컴포넌트 수정.
2. **M6 E2E 실행**: `python3 tests/e2e/run-e2e.py --build --tier all` (142개, Python Playwright). 실패 항목 수정. (Playwright 브라우저 설치 필요할 수 있음: `python3 -m playwright install chromium`)
3. **push to main** → Cloudflare 자동배포. 단, 현재 `wrangler.jsonc`에 D1 `database_id`가 없음.
4. **D1 프로비저닝** (아래 §5). 외부 가입은 Cloudflare 외 불필요.
5. 최종 확인 후 사용자에게: 첫 가입자=관리자, 초대코드 발급/공유 방법 안내.

## 4. 아키텍처 요약
- 프론트: Vite + React + TS (`src/App.tsx`, `src/components/*`, `src/lib/*`, `src/content/*`, `src/content/generated/*`).
- 백엔드: `worker/index.ts`(라우팅, `/api/*`만 Worker 우선), `auth.ts`, `crypto.ts`(PBKDF2-SHA256), `sync.ts`(서버 병합), D1 스키마 `migrations/0001_init.sql`.
- 인증: **초대코드 + 닉네임 + 비밀번호/PIN(≥4자)**, 30일 HttpOnly 세션 쿠키, 로그인 레이트리밋. **첫 가입자가 admin**(초대코드 발급·비밀번호 재설정·계정 비활성).
- 동기화: 오프라인 우선 localStorage, 3초 디바운스 + `visibilitychange/pagehide`에 `PUT /api/sync`. 서버 병합은 카드별 FSRS `last_review`(동률 시 reps→lapses), 일일 카운터 max, 합집합/LWW. 게스트(`local`) 데이터는 첫 로그인 시 무손실 병합. API 계약 전문은 `PROJECT.md`.
- 게스트 모드 가능(로그인 없이 시작).

## 5. 배포(D1) 절차
```
npx wrangler d1 create englishexam-db        # 출력된 database_id를 wrangler.jsonc의 d1_databases[0]에 추가
npx wrangler d1 migrations apply englishexam-db --remote
```
이후 push → Cloudflare 빌드. 빌드 명령 `npm run build`, 출력 `dist`. Cloudflare 대시보드 Workers 프로젝트(`englishexam`)의 D1 binding `DB` 확인. wrangler 로그인이 VM에 없으면 사용자에게 `wrangler login`/API 토큰 설정을 요청(토큰을 채팅에 붙여넣게 하지 말 것). 최초 접속 시 가입 → 관리자 → 초대코드 확인(관리 시트).

## 6. 반드시 지킬 제약
- 네이티브 `<select>` 금지(Android 다크 팝업 문제). 필 바(pill) 사용.
- Cobalt 테마, 3탭 구조 유지. 모바일 `.sheet.lr`는 `1fr 1fr` 유지. 360px에서 가로 스크롤 금지.
- `무작위 배열`(arrange)은 현행 유지.
- 문제 유형명은 **`제목·주장`**(제목/주장/요지 통합). 교과서 제목·주장은 다른 유형 10개당 4개 비율.
- 어휘변형 대상: `grade <= max(4, userGrade) || isKeyword`.
- 교과서 2과 한국어 해석은 공식 해설본 사용(적용됨). **4과 해석은 공식본이 아님**(공식 텍스트 입수 시 교체; 사용자에게 투명하게 고지).
- 문제 추가/삭제(휴지통)는 사용자 수동만. LLM 자동 삽입 파이프라인은 현재 비활성.
- 콘텐츠 변경 시 항상 `npm run validate:banks -- --full` 통과.
- 비밀값(토큰 등) 출력·공유 금지.
- YouTube는 VM에서 재생 불가(403) — 재시도 금지.

## 7. 참고 파일
- 요구 원문: `.agents/teamwork/ORIGINAL_REQUEST.md` (`.agents/`는 git 제외, 작업 로그용).
- 테스트: `tests/worker-api.test.mts`, `tests/e2e/{tier1..4}`.
- QA 게이트: `scripts/validate-banks.mts`.
