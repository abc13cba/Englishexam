# `/teamwork` 병렬 문제 생성 및 앱 통합 실행 플레이북 (`04-TEAMWORK-EXECUTION-PLAYBOOK.md`)

> 다음 턴에서 사용자가 `/teamwork`로 문제 수백 개 생성 및 앱 통합을 지시할 때, 오케스트레이터가 이 문서 순서대로 워커 에이전트를 병렬 분배하고 QA 게이트를 통과시킵니다.

---

## 1. 사전 준비 단계 (Phase 0 — 기준 데이터 확정)

1. **`mock2026SepG2.ts` 등급·키워드 보강**:
   - 21개 지문 229개 표현에 `grade: 1 | 2 | 3 | 4 | 5`와 `isKeyword?: boolean`을 전수 태깅.
   - 필요 시 반복되는 핵심 주제어(5등급 기초어 포함)를 `focus`에 추가해 `isKeyword: true` 부여.
2. **`textbookNeungyul2.ts` 키워드 보강**:
   - 이미 수록된 2과(60문장)·4과(60문장)의 `focus` 표현에 반복 핵심 키워드(`isKeyword: true`) 보강 (예: `ordinary`, `participate`, `galaxy`, `aurora`, `repair`, `devices`, `e-waste`, `sustainable`, `community` 등).
3. **`src/content/generated/types.ts` 및 `scripts/validate-banks.mts` 구축**:
   - `src/content/generated/types.ts`에 `VocabTransformEntry`, `TitleQuestion`, `LevelTestQuestion` 및 조회 키 헬퍼(`makeVocabTransformKey`, `parseVocabTransformKey`) 확정.
   - `scripts/validate-banks.mts`에 `--phase0` 검증(`RULE-1`)과 전체 QA 게이트(`RULE-1` ~ `RULE-9`: 모의 `>= 5 EN / >= 5 KO` · 교과 `>= 2 EN / >= 2 KO` 4:10 비율 강제, 모듈 C `arrangementCues` 보류/선택 처리) 구현.

---

## 2. 병렬 문제 뱅크 생성 (Phase 1 — 6개 워커 샤드)

충돌을 방지하기 위해 워커별로 **독립된 출력 파일**을 할당해 병렬 실행합니다.

| 워커 | 담당 범위 | 출력 파일 | 목표 산출량 |
|---|---|---|---|
| **Worker 1** | 모의고사 앞부분 (18~31번, 11개 지문) 어휘 변형 | `src/content/generated/vocabTransformsMockA.ts` | 110+표현 × 9후보 = 990+후보 |
| **Worker 2** | 모의고사 뒷부분 (32~41~42번, 10개 지문) 어휘 변형 | `src/content/generated/vocabTransformsMockB.ts` | 119+표현 × 9후보 = 1,071+후보 |
| **Worker 3** | 교과서 2과·4과 (7개 소제목) 어휘 변형 | `src/content/generated/vocabTransformsTextbook.ts` | 110+표현 × 9후보 = 990+후보 |
| **Worker 4** | 모의고사 18~31번 제목·주장 (EN 5 + KO 5) | `src/content/generated/titleBankMockA.ts` | 제목·주장 110문항 |
| **Worker 5** | 모의고사 32~41~42번 제목·주장 (EN 5 + KO 5) | `src/content/generated/titleBankMockB.ts` | 제목·주장 100문항 |
| **Worker 6** | 교과서 2·4과 제목·주장 (EN 2 + KO 2, 4:10 비율) + 수준 테스트 100문항 | `src/content/generated/titleBankTextbook.ts`, `src/content/generated/levelTestBank.ts` | 제목·주장 8문항 + 수준 테스트 100문항 |

> ※ 모듈 C(`arrangementCues*`)는 기존 `무작위 배열`(`arrange` FSRS 28단위)이 이미 정상 동작하므로 본 배치 생성에서 **보류(선택 확장)**합니다.

- 모든 워커는 생성 직후 자신의 샤드에 대해 `node --experimental-strip-types scripts/validate-banks.mts`를 실행해 에러 0건을 확인합니다.
- 오케스트레이터가 `src/content/generated/index.ts`로 전체 병합하고 **전체 뱅크 통합 QA 게이트**(`RULE-1` ~ `RULE-9`, 꼬인어 전역 재사용 ≤ 4 포함)를 최종 실행합니다.

---

## 3. 앱 통합 구현 (Phase 2 — UI 및 FSRS 연결)

문제 뱅크 QA 통과 후 아래 기능을 앱(`src/App.tsx`, `src/lib/fsrsPipelines.ts`, `src/styles.css`)에 연결합니다.

1. **출처 선택 (`모의고사` \| `교과서`)**:
   - 지문·유형연습 상단 전환 + 홈 `시험 범위` 양쪽 동시 표시.
   - 지문 보기에서 교과서 소제목(`subheading`)을 `한개씩` / `한번에` 모두 깔끔히 렌더링.
2. **유형연습 3종 고도화**:
   - **무작위 배열**: 모의고사 전체 지문 / 교과서 소제목별 전체 문장 셔플 + 기존 `arrange` FSRS 그대로 유지 (`ArrangementCue` 해설은 보류/선택 확장).
   - **제목·주장**: 제목·주장·요지 통합 영어/한글 5지선다를 생성된 다중 세트(`allTitleQuestions`, 모의 10세트/지문 : 교과 4세트/과 = 4:10 비율)에서 미출제 세트 우선 로테이션 출제 + 채점 후 오답 함정(`trapType`, `reason`) 해설 표시.
   - **어휘 변형**: `grade <= max(4, userGrade) ∪ isKeyword` 합집합 + 문장당 1개 + Beta(2.4, 4.8) 분포 + 교과서 소제목별 출제.
3. **체화 어휘 목록 · 삭제 · 휴지통 복구**:
   - 체화 독 빠른 `삭제` 버튼 + 지문 상단 `어휘 목록` 모달(`활성 목록` / `휴지통` / `수준 테스트` 탭).
   - 수동 추가·삭제·복구 전용 (FSRS 기록 영구 보존).
4. **어휘 1~5등급 & 적응형 수준 테스트 + FSRS 등급 하향 점진 유입**:
   - 10~12문항 적응형 테스트(`4지선다 + 모름`) → 등급 자동 판정 및 적용.
   - 등급 상향 시 비파괴 숨김, 등급 하향 시 **기존 복습 우선 + 신규 하루 15개 점진 유입** 적용.
5. **백엔드 · 인증 · 6-파이프라인 동기화 (Cloudflare Workers + D1)**:
   - `worker/index.ts` + D1 `ensureSchema`, 초대코드 + 아이디/비밀번호(PIN) 인증, 최초 가입자 관리자 패널, `user.id` 네임스페이스 오프라인 우선 `PUT /api/sync` (카드별 `last_review` 병합).
6. **첫 방문·다시보기 튜토리얼 (`TutorialModal`)**:
   - 최초 방문 시 1회 자동 노출 + 헤더 `?` / 홈 / 계정 시트에서 언제든 다시보기.

---

## 4. 최종 검증 및 배포 (Phase 3)

1. `node --experimental-strip-types scripts/validate-banks.mts` → **0 errors**
2. `npm run lint && npm run build` → **0 errors**
3. 헤드리스 브라우저 데스크톱(1280px) + 모바일(360px/390px) 스크린샷 검증(홈, 교과서 지문 소제목, 체화 어휘 목록·휴지통, 수준 테스트, 유형연습 3종, 튜토리얼, 인증·계정 시트)
4. `git push origin main` → Cloudflare Workers + D1 자동 배포 완료 확인.
