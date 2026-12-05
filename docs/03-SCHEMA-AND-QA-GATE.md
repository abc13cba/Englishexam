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
    ├── index.ts                     # 모든 생성 뱅크 통합 re-export
    ├── vocabTransformsMock.ts       # 모의고사 21지문 전체 표현 유의어·반의어·꼬인어 (각 3후보)
    ├── vocabTransformsTextbook.ts   # 교과서 2·4과 전체 표현 유의어·반의어·꼬인어 (각 3후보)
    ├── titleBankMock.ts             # 모의고사 21지문 × (영어 4세트 + 한글 4세트) = 168문항
    ├── titleBankTextbook.ts         # 교과서 2·4과 × (영어 4세트 + 한글 4세트) = 16문항 (+ 소제목 확장 가능)
    ├── arrangementCues.ts           # 모의21 + 교과7소제목 전체 문장 연결 단서/역할 메타데이터
    └── levelTestBank.ts             # 1~5등급 × 각 20문항 = 100문항 적응형 진단 풀
```

---

## 2. TypeScript 스키마 정의

### 2.1 `FocusUnit` 확장 (`src/types.ts`)
```ts
export type VocabGrade = 1 | 2 | 3 | 4 | 5

export type FocusUnit = {
  id?: string
  phrase: string
  meaning: string
  level?: '최상' | '상' | '중' | '하'
  /** 1등급(최상) ~ 5등급(기초) */
  grade: VocabGrade
  /** 5등급 기초어라도 지문 핵심 반복 키워드이면 true → 어휘 변형에 반드시 포함 */
  isKeyword?: boolean
}
```

### 2.2 어휘 변형 뱅크 (`VocabTransformEntry`)
```ts
export type TransformKind = 'syn' | 'ant' | 'skew'

export type VocabTransformEntry = {
  /** 문맥상 자연스러운 유의어/패러프레이징 3개 */
  syn: [string, string, string]
  /** 논리·의미를 반대로 뒤집는 반의어 3개 */
  ant: [string, string, string]
  /** 품사·문법은 일치하되 문맥과 무관한 꼬인어 3개 (고등 어휘 수준, 반복 금지) */
  skew: [string, string, string]
}

// Key: `${passageId}:${sentenceIndex}:${phrase}`
export type VocabTransformMap = Record<string, VocabTransformEntry>
```

### 2.3 제목 판단 5지선다 뱅크 (`TitleQuestionItem`)
```ts
export type TitleTrapType = 'too-narrow' | 'too-broad' | 'polarity-flip' | 'topic-drift'

export type TitleOption = {
  text: string
  correct: boolean
  trapType?: TitleTrapType
  reason: string // 한국어 짧은 해설 (1문장)
}

export type TitleQuestionItem = {
  id: string               // 예: 'ttl-en:mock-2026-09-30:1'
  passageId: string        // 예: 'mock-2026-09-30' | 'tb-neungyul-2-l2'
  lang: 'en' | 'ko'
  options: [TitleOption, TitleOption, TitleOption, TitleOption, TitleOption] // 정확히 5개
}
```

### 2.4 무작위 배열 연결 단서 (`ArrangementCueMap`)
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
export type LevelTestQuestion = {
  id: string
  grade: VocabGrade
  source: '모의고사' | '교과서'
  passageId: string
  phrase: string
  correctMeaning: string
  distractors: [string, string, string] // 정답과 중복·유의 관계 금지
}
```

---

## 3. 자동 품질 검증 게이트 (QA Checks — 필수 0 에러)

문제 생성 완료 후 아래 10개 검증 항목을 Node 스크립트(`scripts/validate-banks.mts`)로 전수 검사합니다.

1. **원문 부분문자열 100% 일치**: 모든 `focus.phrase`가 `sentence.en.includes(phrase)`를 만족할 것.
2. **어휘 변형 합집합 100% 커버리지**: `grade <= 4 || isKeyword === true`인 모든 표현이 `vocabTransforms`에 빠짐없이 존재할 것 (누락 0).
3. **후보 개수 및 중복 검사**: 각 표현의 `syn`, `ant`, `skew`가 모두 3개 이상이며, 원문 표현과 대소문자 무시 비교 시 동일하지 않고, 9개 후보 간 중복이 없을 것.
4. **관사(`a`/`an`) 충돌 0건**: 원문에서 표현 바로 앞이 `a `이면 자음 발음 시작, `an `이면 모음 발음 시작(예외 발음 단어 `honest/hour/unique/user/European` 등 화이트리스트 처리).
5. **대소문자 일치 100%**: 원문 표현이 대문자로 시작하면 모든 치환 후보도 대문자로 시작할 것(고유명사 예외 제외).
6. **꼬인어 다양성 검증**: 동일한 꼬인어 문자열이 전체 뱅크에서 **최대 4회 이하**로만 등장할 것 (`umbrella`, `sandwich` 같은 도배 원천 차단!).
7. **제목 판단 5지선다 무결성**:
   - 모든 `TitleQuestionItem`의 `options.length === 5`
   - `correct === true`인 항목이 정확히 1개
   - 4개 오답 모두 `trapType`과 `reason`이 비어 있지 않고 중복 텍스트가 없을 것
   - 각 지문/과당 `lang: 'en'` 4개 이상, `lang: 'ko'` 4개 이상 존재할 것
8. **무작위 배열 해설 정합성**: 28개 단위(모의21 + 교과7)의 모든 문장 수와 `ArrangementCue[]` 길이가 100% 일치할 것.
9. **수준 테스트 균형 검증**: `1~5등급` 각 20문항 이상(총 100문항+), 정답과 오답 3개 간 중복 없음.
10. **TypeScript & 프로덕션 빌드 통과**: `npm run lint && npm run build` 종료 코드 `0`.
