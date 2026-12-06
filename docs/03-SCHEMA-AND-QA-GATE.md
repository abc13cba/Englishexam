# 데이터 스키마 및 자동 품질 검증 게이트 (`03-SCHEMA-AND-QA-GATE.md`)

> `/teamwork` 에이전트가 생성하는 모든 TypeScript/JSON 산출물은 아래 스키마와 자동 QA 검증 스크립트를 **0 오류(0 errors)**로 통과해야 합니다.

---

## 1. 파일 배치 구조 (`src/content/generated/`)

대규모 생성 시 파일 충돌을 막고 병렬 작업(`/teamwork`)을 최적화하기 위해 산출물을 영역별로 분할합니다.

```text
src/content/
├── mock2026SepG2.ts                 # 모의고사 21지문 원문 + 해석 + focus(grade, isKeyword)
├── textbookNeungyul2.ts             # 교과서 2·4과 원문 + 소제목 + 해석 + focus(grade, isKeyword)
└── generated/
    ├── types.ts                     # 공유 스키마 (VocabTransformEntry, TitleQuestion, LevelTestQuestion 등)
    ├── index.ts                     # 통합 re-export (vocabTransformsMock/Textbook, allVocabTransforms, titleBankMock/Textbook, allTitleQuestions, levelTestBank)
    ├── vocabTransformsMockA.ts      # 모의고사 18~31번 (11지문, 110+표현 × 9후보 = 990+후보)
    ├── vocabTransformsMockB.ts      # 모의고사 32~41~42번 (10지문, 119+표현 × 9후보 = 1,071+후보)
    ├── vocabTransformsTextbook.ts   # 교과서 2·4과 (7소제목, 110+표현 × 9후보 = 990+후보)
    ├── titleBankMockA.ts            # 모의고사 18~31번 제목·주장 (11 × [EN 5 + KO 5] = 110문항)
    ├── titleBankMockB.ts            # 모의고사 32~41~42번 제목·주장 (10 × [EN 5 + KO 5] = 100문항)
    ├── titleBankTextbook.ts         # 교과서 2·4과 제목·주장 (2 × [EN 2 + KO 2] = 8문항, 4:10 비율)
    └── levelTestBank.ts             # 1~5등급 × 각 20문항 = 100문항 적응형 진단 풀
    # (보류 / 선택 확장: arrangementCues.ts — 기존 무작위 배열 28단위 FSRS 유지)
```

---

## 2. TypeScript 스키마 정의 (`src/content/generated/types.ts`)

### 2.1 `FocusUnit` 확장 (`src/types.ts`)
```ts
export type VocabGrade = 1 | 2 | 3 | 4 | 5

export type FocusUnit = {
  id?: string
  phrase: string
  meaning: string
  level?: '최상' | '상' | '중' | '하'
  /** 1등급(최상) ~ 5등급(기초) — Phase 0에서 100% 명시 태깅 */
  grade?: VocabGrade
  /** 5등급 기초어라도 지문 핵심 반복 키워드이면 true → 어휘 변형에 반드시 포함 */
  isKeyword?: boolean
}
```

### 2.2 어휘 변형 뱅크 (`VocabTransformEntry`)
```ts
export type TransformKind = 'syn' | 'ant' | 'skew'

export type VocabTransformKey = `${string}:${number}:${string}`

export interface VocabTransformEntry {
  /** 문맥상 자연스러운 유의어/패러프레이징 (>= 3개, 품사·시제·관사·대소문자 일치) */
  syn: [string, string, string, ...string[]]
  /** 논리·의미를 반대로 뒤집는 반의어 (>= 3개) */
  ant: [string, string, string, ...string[]]
  /** 품사·문법은 일치하되 문맥과 무관한 꼬인어 (>= 3개, 전역 재사용 <= 4회) */
  skew: [string, string, string, ...string[]]
}

// 확정 조회 키(src/App.tsx, vocabTransforms.ts와 동일): `${passageId}:${sentenceIndex}:${phrase}`
// sentenceIndex는 passage.sentences 내 0-based 글로벌 인덱스(교과서도 과 전체 기준 0-based)
export type VocabTransformMap = Record<string, VocabTransformEntry>
```
- 배럴 re-export(`src/content/generated/index.ts`): `vocabTransformsMock`, `vocabTransformsTextbook`, `allVocabTransforms`.

### 2.3 제목·주장 5지선다 뱅크 (`TitleQuestion`)
> `제목(title)` · `주장(claim)` · `요지(gist)` 세 유형을 **`제목·주장`** 단일 유형으로 통합 출제합니다.

```ts
export type TrapType = 'too-narrow' | 'too-broad' | 'polarity-flip' | 'topic-drift'

export type TitleLang = 'en' | 'ko'

export type TitleStyle = 'title' | 'claim' | 'gist'

export interface TitleOption {
  text: string
  isCorrect: boolean
  /** isCorrect === false일 때 필수, isCorrect === true일 때 생략 */
  trapType?: TrapType
  /** 간결한 한국어 해설 (정답 근거 또는 함정 설명) */
  reason: string
}

export interface TitleQuestion {
  /** 전역 고유 ID (예: 'mock-2026-09-18:en:1' 또는 'tb-neungyul-2-l2:ko:2') */
  id: string
  /** Passage.id와 일치 */
  passageId: string
  lang: TitleLang
  /** 제목·주장·요지 통합 유형 스타일 */
  style: TitleStyle
  /** 정확히 5개 선지, isCorrect === true 정확히 1개 */
  options: [TitleOption, TitleOption, TitleOption, TitleOption, TitleOption]
}
```
- 배럴 re-export(`src/content/generated/index.ts`): `titleBankMock`(210문항), `titleBankTextbook`(8문항), `allTitleQuestions`(218문항).

### 2.4 무작위 배열 연결 단서 (`ArrangementCueMap`) — 보류 / 선택 확장 (Deferred)
> `무작위 배열`은 이미 원문 전체 문장 셔플과 `arrange` FSRS가 28개 단위에서 정상 동작하므로 그대로 유지합니다. `ArrangementCueMap`은 본 배치 생성 범위에서 보류(선택 확장) 처리하며, QA 게이트 필수 요건이 아닙니다.

```ts
export type SentenceRole = '도입' | '문제제기' | '부연' | '예시' | '반전' | '인과' | '근거' | '결론'

export type ArrangementCue = {
  sentenceIndex: number // 해당 단위(지문 또는 소제목 섹션) 내 0-based 인덱스
  role: SentenceRole
  cue: string           // 예: 'However로 앞 문장의 통념을 뒤집음'
}

// Key: passageId (모의고사) 또는 `${passageId}::${sectionKey}` (교과서 소제목)
export type ArrangementCueMap = Record<string, ArrangementCue[]>
```

### 2.5 적응형 어휘 수준 테스트 뱅크 (`LevelTestQuestion`)
```ts
export interface LevelTestQuestion {
  /** 전역 고유 ID (예: 'lt-g1-01') */
  id: string
  grade: VocabGrade
  phrase: string
  /** 정확한 한국어 뜻 */
  answer: string
  /** 정답과 중복·유의 관계 금지 (정확히 3개 한국어 뜻) */
  distractors: [string, string, string]
  sourcePassageId?: string
}
```
- 배럴 re-export(`src/content/generated/index.ts`): `levelTestBank`(100문항 = `1~5등급` × 각 20문항).

---

## 3. 자동 품질 검증 게이트 (QA Gate — `scripts/validate-banks.mts`, 필수 0 에러)

`scripts/validate-banks.mts`는 아래 **9개 자동 규칙(`RULE-1` ~ `RULE-9`)**을 1:1 규칙 ID로 검사하며, 모든 실패를 `[RULE-X] <file> <key>: <message>` 형식으로 출력하고 1건이라도 오류가 있으면 비정상 종료(`exit 1`)합니다.

- Phase 0 기준 데이터 검증(`RULE-1`): `node --experimental-strip-types scripts/validate-banks.mts --phase0`
- 전체 문제 뱅크 통합 QA 검증(`RULE-1` ~ `RULE-9`): `node --experimental-strip-types scripts/validate-banks.mts`

1. **`RULE-1` — 원문 부분문자열 일치, 고유 키 및 명시적 `grade` (1..5)** *(`--phase0` & 전체)*:
   - 모든 `passage.id` 전역 고유 및 비어 있지 않은 `sentences` 확인.
   - 모든 `focus.phrase`와 `focus.meaning`이 공백 정리된 비어 있지 않은 문자열이며 `sentence.en.includes(focus.phrase)` 100% 일치.
   - 동일 문장 내 `${passageId}:${sentenceIndex}:${phrase}` 중복 없음 및 `parseVocabTransformKey` 왕복 무결성 확인.
   - 100% 모든 focus 항목이 명시적 정수 `grade ∈ {1, 2, 3, 4, 5}`를 가지며 `isKeyword`는 제공 시 `boolean`.
2. **`RULE-2` — 어휘 변형 100% 커버리지 및 키 정합성**:
   - `grade <= 4 || isKeyword === true` 합집합을 포함한 모의고사·교과서 **전체 focus 표현 100%**가 해당 버킷(`vocabTransformsMock` / `vocabTransformsTextbook`)과 `allVocabTransforms`에 빠짐없이 존재할 것.
   - 모든 키가 `${passageId}:${sentenceIndex}:${phrase}` 형식으로 파싱되고 실제 코퍼스 표현과 1:1 일치하며 고아(orphan) 키나 버킷 불일치가 없을 것.
3. **`RULE-3` — 후보 개수(`>= 3`), 비어 있음/중복/원문 동일 금지**:
   - 모든 항목의 `syn`, `ant`, `skew`가 각각 **3개 이상**이며, 각 후보는 앞뒤 공백이 없는 비어 있지 않은 문자열.
   - 원문 `phrase`와 대소문자 무시 비교 시 동일하지 않고, 항목 내 모든 후보(`syn`/`ant`/`skew` 전체) 간 중복이 없을 것.
4. **`RULE-4` — 발음 기반 부정관사(`a`/`an`) 정합성**:
   - 원문 첫 등장 위치(`sentence.indexOf(phrase)`) 바로 앞이 `a`/`an`인 경우 이중 관사 금지 및 발음 기반 모음/자음 일치 검증(`honest`/`hour`/`honor`/`heir`/`herb`, `unique`/`useful`/`European`/`one`, 약어 `MBA`/`FBI`/`EU`/`AI` vs `URL`/`USB`/`NASA`/`UNESCO`, 서수 `8th`/`11th`/`18th` 화이트리스트 포함).
   - 후보 문자열 내부에 포함된 `a`/`an` 표현도 동일하게 검사.
5. **`RULE-5` — 대소문자 보존 정합성**:
   - 원문 표현이 대문자로 시작하면 치환 후보도 대문자로 시작할 것.
   - 원문 표현이 소문자로 시작하면 치환 후보도 소문자로 시작할 것(두문자어 `AI`/`NASA`, 하이픈 단문자 `X-ray`, 대명사 `I`, 고유명사 화이트리스트 예외 허용).
6. **`RULE-6` — 전역 꼬인어(`skew`) 재사용 상한 (`<= 4`)**:
   - `allVocabTransforms` 전체에서 정규화된 동일 꼬인어 문자열이 **최대 4회 이하**로만 등장할 것.
7. **`RULE-7` — `제목·주장` 5지선다 무결성 및 4:10 비율 강제**:
   - 모든 `TitleQuestion`은 전역 고유 `id`, 유효한 `passageId`, `lang ∈ {'en', 'ko'}`, `style ∈ {'title', 'claim', 'gist'}`, `options.length === 5`.
   - `isCorrect === true`인 항목이 정확히 1개(`trapType` 생략), `isCorrect === false` 4개 모두 유효한 `trapType`(`TrapType`) 보유, 5개 선지 모두 비어 있지 않은 한국어 `reason` 보유.
   - 문항 내 선지 중복, 동일 `(passageId, lang)` 내 정답 중복 및 5선지 지문 복제 금지; 영어/한글 언어 정상성 검사 통과.
   - **모의고사 (21지문)**: 각 지문당 `en >= 5` AND `ko >= 5` (총 210문항+).
   - **교과서 (2과)**: 각 과당 `en >= 2` AND `ko >= 2` (총 8문항+, 모의고사 대비 **정확한 4:10 비율**).
   - `titleBankMock` + `titleBankTextbook`과 `allTitleQuestions` 간 버킷·ID 100% 일치.
8. **`RULE-8` — `levelTestBank` 등급 균형 및 한국어 뜻 무결성**:
   - `1~5등급` 각 **20문항 이상**(총 100문항+), `id`·`phrase` 전역 고유, 유효한 `sourcePassageId`(지정 시).
   - `answer`와 3개 `distractors` 모두 비어 있지 않은 한국어 뜻이며 정답-오답 및 오답 간 중복 금지.
9. **`RULE-9` — 전체 28개 단위 결정적 어휘 변형 시뮬레이션 검증**:
   - 모의고사 21지문 + 교과서 7소제목 = **28개 단위**에 대해 단위당 5회(총 140회) 결정적 PRNG(Mulberry32)로 `grade <= 4 || isKeyword` 합집합 문장당 1개 치환을 시뮬레이션(`syn`/`ant`/`skew` 전 유형 순환).
   - 모든 단위에서 치환 슬롯 `>= 1`, 원문 정상 치환, 이중 공백 미발생, 관사(`RULE-4`)·대소문자(`RULE-5`) 정합성 100% 통과.

> **참고 (모듈 C 보류 & 빌드 게이트)**: `arrangementCues`(모듈 C)는 기존 `무작위 배열` + `arrange` FSRS 28단위를 유지하므로 본 QA 게이트에서 **보류/선택 확장**으로 처리합니다. QA 게이트 0 에러 통과 후 최종적으로 `npm run lint && npm run build` 종료 코드 `0`을 함께 확인합니다.
