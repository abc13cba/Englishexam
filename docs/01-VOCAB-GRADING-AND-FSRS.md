# 어휘 1~5등급 체계, 수준 테스트, FSRS 파이프라인 및 휴지통 명세 (`01-VOCAB-GRADING-AND-FSRS.md`)

---

## 1. 어휘 난이도 5등급 체계 (`VocabGrade = 1 | 2 | 3 | 4 | 5`)

연속 1~100점 척도 대신 한국 고등학생의 모의고사·내신 체감과 정확히 일치하는 **5등급 체계**를 사용합니다.  
등급은 **누적 포함(Cumulative)** 구조입니다: 사용자가 `G등급`을 설정하면 체화 대상 어휘는 `grade <= G`인 모든 표현이 됩니다.

| 등급 | 수준 정의 (모의고사 체감) | 대표 예시 (모의고사·교과서) | 체화 포함 범위 |
|---:|---|---|---|
| **1등급** | 고급 학술·추상·고난도 변별 어휘 | `ambiguity`, `transience`, `skepticism`, `perpetuating`, `exclusively`, `invaluable`, `disassemble` | `1등급`만 |
| **2등급** | 상위권 핵심 독해·서술형 변별 어휘 | `circulated`, `diverted`, `credibility`, `fragmentation`, `subtle`, `domain`, `discarded`, `prohibited` | `1~2등급` |
| **3등급** | 중상위권 필수 내신·수능 어휘 | `priority`, `restore`, `lack`, `performance`, `evolution`, `classify`, `hesitating`, `sustainable` | `1~3등급` |
| **4등급** | 모의고사 4등급 수준 기본 내신 어휘 | `overall`, `budget`, `assistance`, `individually`, `brief`, `features`, `annually`, `practical` | `1~4등급` |
| **5등급** | 기초 어휘 (중학~고1 기본) | `ordinary`, `complained`, `participate`, `notice`, `remained`, `gather`, `available`, `replace` | `1~5등급` 전체 |

### 1.1 반복 핵심 키워드 플래그 (`isKeyword: boolean`)
- **정의**: 어휘 자체 난이도는 `5등급`(기초 어휘)이더라도, 해당 지문/소제목의 **핵심 주제를 이루며 반복·대조되는 중심어**이면 `isKeyword: true`를 부여합니다.
  - 예: 2과의 `ordinary`, `participate`, `science`, `aurora`, `phenomenon`; 4과의 `repair`, `devices`, `e-waste`, `available`, `replace`; 모의고사 38번의 `density`, `crowding`, 39번의 `exclusion`, `performance` 등.
- **사용처**: 체화 필터에서는 사용자 등급을 따르되, **어휘 변형 파이프라인**에서는 아래 합집합 규칙에 따라 반드시 포함됩니다.

### 1.2 어휘 변형 대상 표현 합집합 규칙 (핵심)
체화 등급이 `1~3등급`으로 높게 판정된 학생이라도, **4등급 수준의 단어를 반의어/유의어/꼬인어로 변형해 놓으면 변형된 표현 자체는 충분히 어려울 수 있습니다.** 또한 기초 단어라도 지문의 핵심 키워드가 반의어로 바뀌면 내신 핵심 함정이 됩니다.

따라서 **어휘 변형(Vocab Transformation)** 대상 표현 집합 $V_{\text{transform}}$은 다음 **합집합**으로 정의합니다:

$$
V_{\text{transform}} = \{\, u \mid u.\text{grade} \le \max(4,\; G_{\text{user}}) \,\} \;\cup\; \{\, u \mid u.\text{isKeyword} = \text{true} \,\}
$$

- 사용자가 `1, 2, 3, 4등급` 중 무엇을 선택하든: **`1~4등급` 어휘 ∪ `반복 핵심 키워드(5등급 포함)`** 전부 반영.
- 사용자가 `5등급`을 선택한 경우: **`1~5등급` 전체** 반영.
- 사용자가 수동으로 **휴지통**에 보낸 표현은 체화 큐에서는 제외되지만, 어휘 변형에서는 지문 문맥 학습을 위해 위 합집합 규칙을 유지합니다(선택적 설정으로 추후 분리 가능).

---

## 2. 적응형 어휘 수준 테스트 (10~12문항)

### 2.1 출제 형식
- **문항 수**: 기본 **10문항** (경계선 점수 시 최대 12문항까지 연장 가능)
- **UI**: 영어 표현 제시(선택적으로 짧은 문맥 힌트) → **한국어 뜻 4지선다 + `모름` 버튼**
- **출제 풀**: 모의고사·교과서 전체 표현 중 `1~5등급`별로 변별력이 명확하고 뜻이 겹치지 않는 대표 문항 풀(등급당 20문항, 총 100문항 확보).

### 2.2 적응형 난이도 조절 알고리즘 (Staircase / CAT-lite)
1. 시작 등급: `currentGrade = 3` (중간 난이도부터 시작)
2. 각 문항 응답 후 갱신:
   - **정답**: `currentGrade = max(1, currentGrade - 1)` (더 어려운 등급으로 이동)
   - **오답 또는 `모름`**: `currentGrade = min(5, currentGrade + 1)` (더 쉬운 등급으로 이동)
   - 연속 2회 같은 방향이면 보폭 유지, 경계 진동 시 마지막 4문항 평균으로 수렴.
3. **최종 등급 판정**:
   - 각 등급 $g \in \{1..5\}$별 정답률을 집계하거나, 마지막 5문항의 평균 통과 등급 + 전체 가중 점수로 최종 `recommendedGrade ∈ {1, 2, 3, 4, 5}` 산출.
   - 구체 규칙:
     - 각 문항 점수: `1등급 정답 +5`, `2등급 +4`, `3등급 +3`, `4등급 +2`, `5등급 +1`, 오답/`모름` `0`.
     - 더 직관적인 **구간 수렴 방식**: 10문항 종료 후 **정답률 ≥ 60%를 유지한 가장 높은 난이도 등급** (단, 해당 등급 출제 문항이 2문항 이상일 것)으로 확정. 미충족 시 `5등급`.
4. **결과 화면**:
   - 판정된 등급(`예: 2등급`)과 함께:
     - 체화 학습 범위: `1~2등급 표현 집중 체화`
     - 어휘 변형 범위: `1~4등급 + 핵심 키워드 전체 반영`
   - 사용자가 원하면 결과 화면이나 어휘 목록에서 언제든 수동으로 등급 재조정 가능.

---

## 3. 독립 FSRS 파이프라인 (6개 완전 분리)

모든 학습 모드는 **스케줄러 인스턴스·저장소 키·카드 생성 파이프라인·복습 큐**를 완전히 분리합니다.

| 파이프라인 ID | 대상 | 저장소 키 (`localStorage`) | 카드 ID 단위 |
|---|---|---|---|
| `recall-meaning` | 지문 체화 · 해석 | `readon-fsrs:recall-meaning:{owner}:{passageId}` | 표현 단위 (`focus` + 해석 전용 내 표현) |
| `recall-cloze` | 지문 체화 · 빈칸 | `readon-fsrs:recall-cloze:{owner}:{passageId}` | 표현 단위 (`focus` + 빈칸 전용 내 표현) |
| `title-en` | 제목·주장 · 영어 | `readon-fsrs:title-en:{owner}` | 지문/과 ID |
| `title-ko` | 제목·주장 · 한글 | `readon-fsrs:title-ko:{owner}` | 지문/과 ID |
| `vocab-transform` | 어휘 변형 | `readon-fsrs:vocab-transform:{owner}` | 모의고사 지문 ID / 교과서 소제목 ID |
| `arrange` | 무작위 배열 | `readon-fsrs:arrange:{owner}` | 모의고사 지문 ID / 교과서 소제목 ID |

- **개별 지문/소제목 집중 연습 연동**: `무작위 배열`과 `어휘 변형`에서 `전체` 대신 특정 지문/소제목을 골라 연습해도 해당 단위의 FSRS 스케줄이 정상 갱신되므로, 다시 `전체`로 돌아오면 이미 연습한 단위는 FSRS에 따라 자동으로 후순위로 밀립니다.

- **FSRS 파라미터**: `fsrs-v6-default` (`request_retention: 0.9`, `maximum_interval: 365`, `enable_fuzz: true`, `learning_steps: ['1m', '10m']`, `relearning_steps: ['10m']`).

- **멀티유저 네임스페이스 & D1 동기화**: `{owner}`는 로그인 시 `user.id`, 게스트 모드 시 `'local'`을 사용합니다. 6개 파이프라인 상태는 오프라인 우선으로 저장되며 `/api/sync`에서 카드별 `last_review` 타임스탬프(동률 시 `reps` → `lapses`) 기준으로 결정적 병합됩니다.

---

## 4. 중간 등급 변경 시 FSRS "가중치 빵꾸" 해결 규칙

### 4.1 등급 상향 (예: `3등급` → `1등급`) — 비파괴 필터링
- `grade > 1`인 아랫단계(`2, 3등급`) 카드를 체화 큐에서 **숨기기만** 합니다.
- 해당 카드의 FSRS 상태(`stability`, `difficulty`, `reps`, `due`)는 **절대 삭제하지 않고 저장소에 영구 보존**합니다.
- `1등급` 카드는 기존 FSRS 상태 그대로 연속 학습됩니다.

### 4.2 등급 하향 (예: `1등급` → `3등급`) — 기존 복습 우선 + 하루 15개 점진 유입
등급을 낮추면 미학습(New) 상태인 `2, 3등급` 카드가 수십~수백 개 새로 열립니다. 이를 한꺼번에 `오늘 복습`에 쏟아붓지 않도록 다음 **2단계 우선순위 큐**를 적용합니다.

1. **1순위 — 기존 복습(Review) 카드 전부 우선 처리**:
   - 이미 FSRS 기록이 존재하고 복습 시기가 도래한 카드(`card !== undefined && isCardDue(card)`)를 **제한 없이 최우선**으로 배치합니다.
   - 과거에 등급을 올리기 전 학습해 두었던 카드가 있다면 보존된 FSRS 기록 그대로 복원되어 자연스럽게 이 풀에 합류합니다.
2. **2순위 — 신규(New) 카드 하루 상한 `DAILY_NEW_CAP = 15` (파이프라인별)**:
   - FSRS 기록이 없는 신규 카드(`card === undefined`)는 **캘린더 날짜(`YYYY-MM-DD`)당 파이프라인별 최대 15개**까지만 오늘의 체화 큐에 유입합니다.
   - 오늘 이미 첫 평가를 완료한 신규 카드 수(`dailyNewCount[pipeline][YYYY-MM-DD]`)가 15에 도달하면, 나머지 신규 카드는 `대기 중(내일 유입)` 상태로 분리되어 기존 복습 리듬을 깨지 않습니다.
   - 지문 단위 체화 시, 사용자가 해당 지문의 `오늘 신규 유입분`을 다 끝냈는데도 더 하고 싶을 때만 명시적으로 `신규 +10개 더 열기` 버튼을 누를 수 있게 확장 가능합니다.

---

## 5. 수동 체화 어휘 목록 · 삭제 · 어휘 휴지통 상태 머신

LLM 미연동 상태에서 어휘의 **추가 / 삭제 / 복구**는 100% 사용자 수동 조작입니다.

### 5.1 데이터 구조 (파이프라인별 독립 저장)
- 수동 추가 표현: `readon-custom:{owner}:{pipeline}` → `Record<passageId, CustomFocusUnit[]>` (`/api/sync`의 `userState.customFocus`에 포함되어 동기화)
- 휴지통 카드 ID 목록: `readon-trash:{owner}:{pipeline}` → `Record<passageId, TrashedEntry[]>` (`/api/sync`의 `userState.trash`에 포함되어 동기화)
  ```ts
  type TrashedEntry = {
    cardId: string
    phrase: string
    meaning: string
    sentenceIndex: number
    grade: VocabGrade
    custom?: boolean
    trashedAt: string // ISO timestamp
  }
  ```

### 5.2 동작 규칙
1. **삭제 (활성 → 휴지통)**:
   - 진입 경로 2곳: ① 체화 모드 하단 독의 `삭제` 버튼(현재 카드 즉시 제외 후 다음 카드로 이동), ② 지문 상단의 `어휘 목록` 화면에서 각 표현 옆 `삭제` 버튼.
   - 삭제 시 해당 `cardId`를 `trashed` 목록에 추가하고 활성 체화 큐에서 즉시 제외합니다.
   - **FSRS 기록은 삭제하지 않고 보존**합니다.
2. **복구 (휴지통 → 활성)**:
   - `어휘 목록` 내 **휴지통 탭**에서 개별 `복구` 또는 `전체 복구` 버튼 클릭.
   - `trashed` 목록에서 제거되며, 기존 FSRS 기록이 그대로 복원되어 활성 체화 큐에 다시 합류합니다.
3. **영구 삭제 (수동 추가 표현 한정)**:
   - 기본 내장 표현은 휴지통 보관만 가능(언제든 복구 가능). 사용자가 직접 드래그해 추가한 표현(`custom: true`)은 휴지통에서 `완전 삭제` 가능.
