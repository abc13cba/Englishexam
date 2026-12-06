# read:on — 내신 영어 학습 서비스

고등 내신·모의고사 영어 정제 지문, FSRS 간격 반복 체화, 대규모 유형연습(어휘 변형 · `제목·주장` · 무작위 배열), 소규모 그룹 인증·동기화를 하나로 통합한 풀스택 웹 서비스입니다.

- **프런트엔드**: React 19 + TypeScript + Vite 8 + `ts-fsrs`
- **백엔드 & 배포**: **Cloudflare Workers + Static Assets + Cloudflare D1 SQLite** (단일 배포)
- **디자인 시스템**: Cobalt 테마(`#1f2de6`), 상단 3탭(`홈 / 지문 / 유형연습`, 사이드바 없음), 모바일 2열 보기(`.sheet.lr`) 유지 및 `360px` 화면 대응

---

## 시험 범위 및 핵심 기능

- **시험 범위**:
  - **모의고사**: 2026년 9월 고2 전국연합학력평가 21개 지문 (`18번`~`41~42번`, 164문장, 핵심 표현 229개)
  - **교과서**: 영어Ⅱ 능률(오선영) 2·4과 전문 (7개 소제목, 120문장, 핵심 표현 110개)
- **지문 읽기 & 체화 (`해석` / `빈칸`)**:
  - 4가지 배치(`좌우/상하` × `한개씩/한번에`), 문장 번호 토글, 문장별 TTS 음성 재생
  - 화면 배치 변동 없는(0px CLS) 체화 모드, 드래그 수동 어휘 추가·삭제·휴지통 복구(FSRS 기록 영구 보존)
- **유형연습 3종**:
  - **어휘 변형**: `grade <= max(4, userGrade) ∪ isKeyword` 합집합, 문장당 1개 변형, Beta(2.4, 4.8) 분포, **3,051+ 변형 후보**(유의어 3 · 반의어 3 · 꼬인어 3, 전역 꼬인어 재사용 ≤ 4회)
  - **`제목·주장` (제목·주장·요지 통합 5지선다)**: 영어(`title-en`)·한글(`title-ko`) 분리, 지문 전문 표시(`…` 생략 금지), 4가지 오답 함정(`too-narrow`, `too-broad`, `polarity-flip`, `topic-drift`) + 한국어 해설, 모의고사 지문당 10세트(EN 5 + KO 5) : 교과서 과당 4세트(EN 2 + KO 2) = **4:10 비율**, 총 **218문항**
  - **무작위 배열**: 모의고사 전체 지문 / 교과서 소제목별 전체 문장 셔플 + 독립 `arrange` FSRS
- **어휘 1~5등급 & 적응형 수준 테스트**:
  - 100문항 뱅크(`1~5등급` × 각 20문항) 기반 10~12문항 `4지선다 + 모름` 진단
  - 등급 상향 시 비파괴 숨김, 등급 하향 시 기존 복습 우선 + 신규 하루 15개(`DAILY_NEW_CAP`) 점진 유입
- **6개 독립 FSRS 파이프라인**: `recall-meaning`, `recall-cloze`, `title-en`, `title-ko`, `vocab-transform`, `arrange`
- **첫 방문·다시보기 튜토리얼**: 실제 화면과 번호로 조작 순서를 알려주는 5단계 안내. 상단 `?` 또는 계정 메뉴에서 다시 볼 수 있습니다.

---

## Cloudflare Workers + D1 아키텍처 & ~10명 인증·동기화

- **단일 배포 풀스택 (`wrangler.jsonc`)**:
  - 정적 SPA(`./dist`, `not_found_handling: "single-page-application"`)와 백엔드 REST API(`worker/index.ts`, `assets.run_worker_first: ["/api/*"]`)를 단일 Worker에서 서빙합니다.
  - Cloudflare D1 SQLite(`binding: "DB"`, `database_name: "englishexam-db"`)를 사용하며, 콜드 스타트 시 멱등 `ensureSchema(db)`가 `migrations/0001_init.sql`과 동일한 테이블을 자동 초기화합니다.
- **공개 회원가입과 비밀번호(PIN) 인증**:
  - 아이디와 비밀번호/PIN(4자 이상, WebCrypto `PBKDF2-SHA256` 100k iter + 16B salt) + D1 세션 기반 `HttpOnly; SameSite=Lax` 쿠키(30일 TTL, HTTPS `Secure`) + 로그인 레이트 리밋.
  - 최초 가입 계정에 자동으로 `admin` 권한을 부여해 앱 내 계정 시트에서 사용자 정보 확인, 계정 비활성화, 비밀번호 초기화를 바로 처리할 수 있습니다.
  - 비로그인 게스트(`local`) 모드를 지원하며, 첫 로그인 시 `local` 학습 기록을 계정으로 1회 무손실 자동 병합합니다.
- **오프라인 우선 동기화**:
  - 모든 6개 FSRS 파이프라인과 사용자 상태를 `ownerId`(`user.id` 또는 `'local'`) 단위로 `localStorage`에 우선 저장하고, 3초 디바운스 및 페이지 종료(`keepalive`) `PUT /api/sync`로 서버와 카드별 `last_review` 타임스탬프 기준 결정적 병합을 수행합니다.

---

## 로컬 실행 · QA 게이트 검증 · 배포

```bash
# 의존성 설치
npm install

# 프런트엔드 개발 서버 (Vite)
npm run dev

# 풀스택 로컬 실행 (Cloudflare Worker + 로컬 D1 SQLite)
npx wrangler dev

# 자동 QA 게이트 검증 (Phase 0 기준 데이터 / 전체 문제 뱅크)
node --experimental-strip-types scripts/validate-banks.mts --phase0
node --experimental-strip-types scripts/validate-banks.mts

# 타입 검사 및 프로덕션 빌드
npm run lint && npm run build
```

- **프로덕션 배포**: `git push origin main` → Cloudflare Workers Builds 자동 배포 (D1 자동 프로비저닝 + 콜드 스타트 스키마 자동 초기화; 필요 시 선택적으로 `INVITE_CODE` 환경변수/시크릿 설정 가능).

---

## 설계 문서 (`docs/`)

| 문서 | 내용 |
|---|---|
| [`docs/00-ARCHITECTURE.md`](docs/00-ARCHITECTURE.md) | 3탭 제품 구조, 시험 범위(모의 21 + 교과 2·4과), 수동/자동 경계, Cloudflare Workers + D1 인증·동기화 |
| [`docs/01-VOCAB-GRADING-AND-FSRS.md`](docs/01-VOCAB-GRADING-AND-FSRS.md) | 어휘 1~5등급, 키워드 합집합 규칙, 적응형 수준 테스트, 6개 독립 FSRS 파이프라인, 휴지통 |
| [`docs/02-PROBLEM-GENERATION-SPEC.md`](docs/02-PROBLEM-GENERATION-SPEC.md) | 어휘 변형(`3,051+`), `제목·주장`(4:10 비율 218문항), 무작위 배열(현행 유지), 수준 테스트(100문항) 생성 규격 |
| [`docs/03-SCHEMA-AND-QA-GATE.md`](docs/03-SCHEMA-AND-QA-GATE.md) | `src/content/generated/types.ts` 스키마 및 `scripts/validate-banks.mts` 자동 QA 게이트(`RULE-1`~`RULE-9`) |
| [`docs/04-TEAMWORK-EXECUTION-PLAYBOOK.md`](docs/04-TEAMWORK-EXECUTION-PLAYBOOK.md) | Phase 0~3 병렬 문제 생성 샤드 분배, 앱 통합, 모바일/데스크톱 검증 및 배포 플레이북 |
- **뜻 추천**은 지문의 기존 한국어 뜻을 우선 사용하고, 일부 단어에는 미리 생성한 문맥 후보를 보여줍니다. 지문 데이터 변경 후 `python scripts/build-meaning-index.py <모델 폴더>`로 후보를 갱신할 수 있습니다. 모델과 실행 조건은 스크립트 상단에 있습니다.
- **복습 방식**은 시험 직전(기존 복습 날짜 유지), 시험 대비(이후 평가부터 최대 14일), 장기 학습으로 고를 수 있습니다.
- **이용 현황**은 날짜·테마·복습 버튼 버전별 합계만 D1에 기록합니다. 관리자만 최근 14일 집계를 볼 수 있고, 홈에서 집계를 끌 수 있습니다.
