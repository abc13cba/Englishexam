# `/teamwork` 병렬 문제 생성 및 앱 통합 실행 플레이북 (`04-TEAMWORK-EXECUTION-PLAYBOOK.md`)

> 다음 턴에서 사용자가 `/teamwork`로 문제 수백 개 생성 및 앱 통합을 지시할 때, 오케스트레이터가 이 문서 순서대로 워커 에이전트를 병렬 분배하고 QA 게이트를 통과시킵니다.

---

## 1. 사전 준비 단계 (Phase 0 — 기준 데이터 확정)

1. **`mock2026SepG2.ts` 등급·키워드 보강**:
   - 21개 지문 229개 표현에 `grade: 1 | 2 | 3 | 4 | 5`와 `isKeyword?: boolean`을 전수 태깅.
   - 필요 시 반복되는 핵심 주제어(5등급 기초어 포함)를 `focus`에 추가해 `isKeyword: true` 부여.
2. **`textbookNeungyul2.ts` 키워드 보강**:
   - 이미 수록된 2과(60문장)·4과(60문장)의 `focus` 표현에 반복 핵심 키워드(`isKeyword: true`) 보강 (예: `ordinary`, `participate`, `galaxy`, `aurora`, `repair`, `devices`, `e-waste`, `sustainable`, `community` 등).
3. **`scripts/validate-banks.mts` 검증 스크립트 작성**:
   - `03-SCHEMA-AND-QA-GATE.md`의 10가지 QA 규칙을 자동 검사하는 CLI 스크립트 구축.

---

## 2. 병렬 문제 뱅크 생성 (Phase 1 — 6개 워커 샤드)

충돌을 방지하기 위해 워커별로 **독립된 출력 파일**을 할당해 병렬 실행합니다.

| 워커 | 담당 범위 | 출력 파일 | 목표 산출량 |
|---|---|---|---|
| **Worker 1** | 모의고사 앞부분 (18~31번, 11개 지문) 어휘 변형 | `src/content/generated/vocabTransformsMockA.ts` | ~110표현 × 9후보 = ~990후보 |
| **Worker 2** | 모의고사 뒷부분 (32~41~42번, 10개 지문) 어휘 변형 | `src/content/generated/vocabTransformsMockB.ts` | ~120표현 × 9후보 = ~1,080후보 |
| **Worker 3** | 교과서 2과·4과 (7개 소제목) 어휘 변형 | `src/content/generated/vocabTransformsTextbook.ts` | ~120표현 × 9후보 = ~1,080후보 |
| **Worker 4** | 모의고사 18~31번 제목 판단 (EN 4 + KO 4) + 배열 단서 | `src/content/generated/titleMockA.ts`, `arrangementCuesMockA.ts` | 제목 88문항 + 배열 11지문 |
| **Worker 5** | 모의고사 32~41~42번 제목 판단 (EN 4 + KO 4) + 배열 단서 | `src/content/generated/titleMockB.ts`, `arrangementCuesMockB.ts` | 제목 80문항 + 배열 10지문 |
| **Worker 6** | 교과서 2·4과 제목 판단 (EN 4 + KO 4) + 배열 단서 + 수준 테스트 100문항 | `src/content/generated/titleTextbook.ts`, `arrangementCuesTextbook.ts`, `levelTestBank.ts` | 제목 16문항 + 배열 7소제목 + 수준 테스트 100문항 |

- 모든 워커는 생성 직후 자신의 샤드에 대해 `node --experimental-strip-types scripts/validate-banks.mts`를 실행해 에러 0건을 확인합니다.
- 오케스트레이터가 `src/content/generated/index.ts`로 전체 병합하고 **전체 뱅크 통합 QA 게이트**(꼬인어 전역 중복 상한 포함)를 최종 실행합니다.

---

## 3. 앱 통합 구현 (Phase 2 — UI 및 FSRS 연결)

문제 뱅크 QA 통과 후 아래 기능을 앱(`src/App.tsx`, `src/lib/fsrsPipelines.ts`, `src/styles.css`)에 연결합니다.

1. **출처 선택 (`모의고사` \| `교과서`)**:
   - 지문·유형연습 상단 전환 + 홈 `시험 범위` 양쪽 동시 표시.
   - 지문 보기에서 교과서 소제목(`subheading`)을 `한개씩` / `한번에` 모두 깔끔히 렌더링.
2. **유형연습 3종 고도화**:
   - **무작위 배열**: 모의고사 전체 지문 / 교과서 소제목별 전체 문장 + 채점 후 `ArrangementCue` 논리 단서 펼치기.
   - **제목 판단**: 영어/한글 5지선다를 생성된 다중 세트(`titleBank`)에서 회독마다 새 세트로 출제 + 채점 후 오답 함정 해설 표시.
   - **어휘 변형**: `grade <= max(4, userGrade) ∪ isKeyword` 합집합 + 문장당 1개 + Beta(2.4, 4.8) 분포 + 교과서 소제목별 출제.
3. **체화 어휘 목록 · 삭제 · 휴지통 복구**:
   - 체화 독 빠른 `삭제` 버튼 + 지문 상단 `어휘 목록` 모달(`활성 목록` / `휴지통` / `수준 테스트` 탭).
   - 수동 추가·삭제·복구 전용 (FSRS 기록 영구 보존).
4. **어휘 1~5등급 & 적응형 수준 테스트 + FSRS 등급 하향 점진 유입**:
   - 10~12문항 적응형 테스트(`4지선다 + 모름`) → 등급 자동 판정 및 적용.
   - 등급 상향 시 비파괴 숨김, 등급 하향 시 **기존 복습 우선 + 신규 하루 15개 점진 유입** 적용.

---

## 4. 최종 검증 및 배포 (Phase 3)

1. `node --experimental-strip-types scripts/validate-banks.mts` → **0 errors**
2. `npm run lint && npm run build` → **0 errors**
3. 헤드리스 브라우저 데스크톱 + 모바일(390px) 스크린샷 검증(홈, 교과서 지문 소제목, 체화 어휘 목록·휴지통, 수준 테스트, 유형연습 3종)
4. `git push origin main` → Cloudflare Workers 자동 배포 완료 확인.
