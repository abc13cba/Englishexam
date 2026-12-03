# read:on 내신 영어 학습

첨부 설계 문서를 바탕으로 만든 반응형 프런트엔드 MVP입니다. 정제 지문, 내용 체화 회독, 유형별 표적 회독, 음성 학습을 하나의 흐름으로 연결했습니다.

## 실행

```bash
npm install
npm run dev
```

프로덕션 빌드는 `npm run build`, 타입 검사는 `npm run lint`로 실행합니다.

## 구현된 주요 기능

- 정제 지문: 교과서/모의고사 필터, 문장 번호, 영한 좌우·우좌·상하·하상 배치
- 내용 체화: FSRS 간격 반복, 문맥 속 문장/표현 강조, 뜻 확인, 4단계 기억 평가, 사용자 드래그 표현 추가
- 유형 회독: 무작위 배열, 복수 제목 판단, 유의어·반의어·꼬인어 훈련
- 음성 학습: 폴더/트랙 구조, 문장 자막, 이전·다음 문장, 재생 위치 제어
- 사용자 설정: 난이도 진단과 카드별 FSRS 회독 상태를 브라우저 로컬 저장소에 저장
- 데스크톱/모바일 반응형 레이아웃

학습 지문과 문제 샘플은 `src/data.ts`에 분리되어 있으며, Supabase를 연결하지 않은 로컬 개발 환경에서는 이 예시 자료를 표시합니다.

## Supabase + Vercel 운영 연결

운영 환경에서는 Supabase가 지문 데이터와 학습 상태의 원본입니다. 승인된 학생은 공개된 지문과 본인의 학습 기록만 읽고 쓸 수 있으며, 자료 관리는 Supabase 대시보드에서 합니다.

1. Supabase에서 새 프로젝트를 만들고 SQL Editor를 엽니다.
2. [첫 번째 마이그레이션](supabase/migrations/202609160001_content_and_roles.sql), [가입 승인·학습 상태 마이그레이션](supabase/migrations/202609160002_membership_and_progress.sql)을 순서대로 각각 한 번 실행합니다.
3. Supabase Auth에서 운영자 계정을 하나 만든 뒤, 아래 SQL의 이메일을 본인 이메일로 바꿔 실행합니다. 가입한 학생은 기본적으로 `pending` 상태이며, 입금 확인 후 Table Editor에서 `profiles.status`를 `active`로 변경하면 즉시 학습을 이용할 수 있습니다.

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'admin@example.com');
```

4. Supabase 프로젝트의 Connect 화면에서 Project URL과 Publishable key를 복사해 `.env.local`에 넣습니다.

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
VITE_PAYMENT_ACCOUNT_NOTICE=입금 계좌와 안내 문구
```

`VITE_PAYMENT_ACCOUNT_NOTICE`에는 실제 안내할 계좌 정보와 입금 안내 문구를 넣습니다. 이 값은 승인 대기 화면에 표시됩니다.

5. Supabase Auth의 URL Configuration에서 Vercel 운영 도메인을 Site URL과 Redirect URLs에 등록하고, Email 공급자의 가입 허용 여부와 이메일 인증 정책을 정합니다.
6. Vercel 프로젝트 설정의 Environment Variables에 같은 세 값을 Production·Preview·Development 환경에 등록한 뒤 다시 배포합니다. Vite에서는 브라우저에 읽혀야 하는 변수 이름이 `VITE_`로 시작해야 합니다.

`service_role` 키는 RLS를 우회하므로 `.env.local`, Vercel의 `VITE_` 변수, 브라우저 코드에 절대 넣지 않습니다. Vercel에는 공개 키만 넣습니다.

Supabase를 연결하면 회원가입 시 `profiles`에 `pending` 상태의 레코드가 자동 생성됩니다. 학생은 입금자명을 제출할 수 있지만, 실제 학습 화면은 운영자가 Supabase Table Editor에서 `profiles.status`를 `active`로 바꾼 뒤에만 열립니다. 학생의 Anki 회독 상태는 브라우저에 먼저 저장되고, 45초마다 또는 화면을 닫을 때 `study_progress`에 묶음 저장됩니다. 같은 계정으로 다른 기기에서 접속하면 서버 상태를 먼저 불러옵니다.

회독 스케줄러는 FSRS 기본 파라미터(기억 유지율 90%, 학습 단계 1분·10분, 재학습 10분, 최대 간격 365일)를 사용합니다. 난이도를 다시 진단해도 카드 상태는 삭제하지 않고, 해당 난이도에서 보여 줄 표현 집합만 바뀝니다. 개인별 FSRS 파라미터 최적화는 충분한 리뷰 이력이 쌓인 뒤에 별도로 도입합니다.

오디오는 Supabase Storage에 업로드하지 않습니다. 기기 로컬 파일 선택과 브라우저 캐싱은 파일명 규칙을 정한 뒤 별도로 연결합니다.
