<!-- 2026-12-06 20:13 KST -->

# 설계: 공정한 온라인 퀴즈 대회 웹 앱

## 0. 이 문서

- 기준: `docs/PRD.md`(커밋 `c2512c6`)와 공고 261204판. 셋이 다르면 공고, PRD, 이 문서 순서로 따른다.
- 이 문서는 「어떻게」를 정한다. 「무엇을」은 PRD에 있으므로 다시 적지 않고 PRD의 절(예: PRD 4.5.3)이나 결정 번호(예: D-07)로 가리킨다.
- 표기
  - 사용자 결정: 사용자가 대화에서 정한 것(날짜를 붙임)
  - 설계자 판단: 이 문서를 쓴 클로드가 정한 것. 사용자가 고칠 수 있다.
  - 구현자 재량: 구현하는 사람이 정해도 결과가 달라지지 않는 것
- 아직 확인하지 않은 것은 「확인하지 않음」으로 적는다. 특히 강의 노트 8.4~8.5절(Supabase, 깃허브 로그인, 접근 제한)을 읽지 못했다. 강의 방식과 다른 곳이 나오면 이 문서를 고친다.

## 1. 목적과 목표

- 목적: 공고 2장의 규칙을 지키는 퀴즈 대회 앱을 Vercel에 배포해, 채점 프로그램의 기본 기능 8가지와 규칙 시험을 통과하고 허점 점검에서 규칙을 어기는 요청을 막는다(PRD 2절).
- 목표
  - 규칙에서 금지한 요청은 화면이 아니라 서버 코드와 DB가 각각 막는다(D-01).
  - publishable 키와 Supabase 주소만 가진 사람이 DB로 직접 요청해도 규칙을 어길 수 없다(PRD H-20).
  - 정답은 정답 공개 시각 전에 그 대회의 출제자 말고는 누구도 읽을 수 없다. 직접 요청도 마찬가지다(5절).
- 목표가 아닌 것: 화면의 꾸밈, 문항 품질, 실시간 갱신, 모바일 전용 화면(PRD 10절).
- 실패로 보는 것: 기능은 되지만 표지(`data-testid`) 철자나 위치가 틀려 채점 프로그램이 멈추는 것(3.2절 5번), 정답이나 남의 답안이 응답에 섞여 나가는 것.

## 2. 만드는 방식(Approaches)

| 방식 | 내용 | 장단점 | 결과 |
| --- | --- | --- | --- |
| A | Supabase 로그인. 서버 코드가 사용자 세션으로 DB를 부르고, RLS와 DB 함수가 규칙을 다시 검사함 | D-01과 맞음, 직접 요청도 DB가 막음. 정책과 함수를 짜고 시험하는 품이 큼 | **골랐다**(사용자 결정 2026-12-06) |
| B | Supabase 로그인. 서버 코드가 secret 키로 DB를 부르고, RLS는 켜되 정책 없이 모두 거부 | 빠름. DB가 규칙을 다시 검사하지 않아 D-01의 까닭과 어긋남 | 고르지 않음 |
| C | 강의 5장 앱처럼 Auth.js와 `pg` | DB가 로그인한 사용자를 몰라 RLS 정책을 쓸 수 없음, D-01을 지킬 수 없음 | 후보에서 뺌 |

- 사용자 결정(2026-12-06)
  - 정답 열 `correct_choice`를 숨기는 방법을 이 문서에 확실하게 적는다. 정답 공개 시각 전에는 그 대회 출제자 말고는 다른 출제자, 응시자, 외부인 누구도 읽지 못하고, publishable 키로 직접 요청해도 마찬가지다.
  - DB 함수도 publishable 키로 직접 부를 수 있으므로, 함수 안에서 로그인한 사용자(`auth.uid()`)와 규칙을 전부 다시 검사한다.

## 3. 구성

### 3.1 기술(설계자 판단, 모두 강의 1~8장 범위)

| 쓰는 것 | 까닭 |
| --- | --- |
| Next.js 16(App Router), React 19, TypeScript | 강의 5장 앱과 같은 판, 공고 2.7.1항 |
| `@supabase/supabase-js`, `@supabase/ssr` | Supabase 로그인과 RLS(강의 8장 범위). 쿠키에 담긴 세션으로 서버 코드에서 Supabase를 부름 |
| 오픈라우터는 `fetch`로 직접 부름 | SDK를 더하지 않음 |
| Vitest | 강의 5장 앱에서 씀. 순수 함수(시각 변환, AI 응답 검사) 시험용 |
| CSS는 직접 씀 | 화면 꾸밈 라이브러리를 더하지 않음 |

- 이 밖의 라이브러리가 필요해 보이면 쓰기 전에 사용자에게 묻는다(`CLAUDE.md` 1절).
- 강의 8장 앱은 서버 코드 없이 브라우저의 supabase-js가 공개 키로 DB에 직접 접속하므로 `@supabase/ssr`는 강의 노트에 나오지 않는다(강의 8.6.1항 표). 8.6.1항은 서버 코드의 검사와 RLS를 두 겹으로 쓰려면 서버가 공개 키와 그 사용자의 로그인 토큰으로 DB에 요청해야 한다고 한다. `@supabase/ssr`는 Next.js 서버 코드가 쿠키에 담긴 로그인 토큰으로 그렇게 요청하게 하는 Supabase의 꾸러미다.
- 사용자 결정(2026-12-06): `@supabase/ssr`를 쓴다. 사용법은 구현할 때 Context7로 최신 문서를 확인한다(강의 8.4.3.1목과 같은 방식).

### 3.2 요청의 흐름

```
브라우저 ──(화면, 폼)──▶ Next.js 서버 코드(서버 액션, 라우트 핸들러)
                             │  ① 로그인과 규칙을 먼저 검사해 result 문구를 정함
                             │  ② 사용자 세션(publishable 키 + 로그인 토큰)으로 Supabase를 부름
                             ▼
                        Supabase(Postgres)
                             ③ 테이블 권한과 RLS 정책
                             ④ 쓰기는 모두 DB 함수(security definer): auth.uid()와 규칙을 다시 검사
```

- 서버 코드도 DB에 사용자 세션으로만 간다. 그래서 서버 코드에 실수가 있어도 ③, ④가 막는다(D-01의 까닭).
- secret 키는 앱 코드에서 쓰지 않는다. 앱에 필요한 환경 변수는 아래 4개뿐이다(설계자 판단).

| 변수 | 쓰는 곳 | 브라우저로 가도 되나 |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | 서버, 브라우저 | 됨 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 서버, 브라우저 | 됨(4.1절 3번) |
| `OPENROUTER_API_KEY` | 서버만 | 안 됨. `NEXT_PUBLIC_`를 붙이지 않음(2.7.1항) |
| `OPENROUTER_MODEL` | 서버만 | 이름만이라 비밀은 아니나 서버에만 둠 |

- `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA`는 Vercel이 넣는다(2.6.9항).
- 오픈라우터 키를 쓰는 파일 맨 위에 `import "server-only"`를 두어 브라우저 묶음에 들어가면 빌드가 실패하게 한다(설계자 판단. `server-only`는 Next.js가 안내하는 표준 꾸러미이나 따로 설치해야 하는지는 확인하지 않음. 설치가 필요하면 쓰기 전에 묻는다).

### 3.3 시각

- 모든 시각 판정은 DB의 `now()`로 한다(2.2절 5번 「서버 시각」). 서버 코드의 사전 검사도 판정의 근거로 삼지 않고, 최종 판정은 DB 함수가 한다.
- 시각은 `timestamptz`로 저장한다.
- 입력: `contest-starts`, `contest-ends`는 `<input type="datetime-local">`이다(D-19). 서버 코드는 받은 값을 아래처럼 읽는다.
  - `YYYY-MM-DDTHH:mm` 형식이면 끝에 `:00+09:00`을 붙여 한국 시각으로 읽는다.
  - 이미 `+09:00` 같은 시간대가 붙어 있으면 그대로 읽는다(2.6.10항의 글 칸 형식).
  - 그 밖의 형식은 「막힘: 시각 형식이 맞지 않습니다.」로 거부한다.
  - 이 변환은 순수 함수로 두고 Vitest로 시험한다. 배포 서버의 시간대(Vercel은 UTC)에 기대지 않는다.
- 표시: 서버에서 `Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul' })`로 그린다.
- 정답 공개 시각 = `ends_at + interval '300 seconds'`(2.3절 1번). 제한 시간 300초는 DB 함수 안의 상수 하나로 둔다.

## 4. DB 설계

### 4.1 테이블(필수 열은 2.7.3항 이름 그대로, 나머지는 D-10, D-10-b, D-07)

```
qz_profiles
  user_id        uuid  PK, auth.users(id) 참조(on delete cascade)
  display_name   text  not null, 앞뒤 공백 제거 뒤 1~30자
  role           text  not null, check (role in ('setter','player'))
  created_at     timestamptz default now()

qz_contests
  id             uuid  PK default gen_random_uuid()
  setter_id      uuid  not null, qz_profiles(user_id) 참조
  title          text  not null, 1~100자
  starts_at      timestamptz not null
  ends_at        timestamptz not null
  source_text    text  not null default '', 20,000자 이하   ← 대회의 자료(D-10)
  created_at     timestamptz default now()
  check (ends_at - starts_at between interval '6 minutes' and interval '24 hours')

qz_questions
  id             uuid  PK default gen_random_uuid()
  contest_id     uuid  not null, qz_contests(id) 참조(on delete cascade)
  body           text  not null, 1~1,000자
  choices        text[] not null, check (array_length(choices,1) = 4), 각 선택지 1~200자
  correct_choice int   not null, check (correct_choice between 1 and 4)  ← 섞기 전 번호
  approved       boolean not null default false
  criterion      text  not null default '', 500자 이하     ← 판단 기준(D-10)
  evidence       text  not null default '', 1,000자 이하   ← 근거 문장(D-10)
  evidence_source text not null default '', 200자 이하    ← 근거의 출처(D-10)
  origin         text  not null default 'manual', check (origin in ('manual','ai'))
  created_at     timestamptz default now()

qz_attempts
  id             uuid  PK default gen_random_uuid()
  contest_id     uuid  not null, qz_contests(id) 참조
  player_id      uuid  not null, qz_profiles(user_id) 참조
  started_at     timestamptz not null default now()
  submitted_at   timestamptz null              ← null이면 미제출
  score          int   null, check (score >= 0)
  leave_count    int   not null default 0, check (leave_count >= 0)   ← D-10-b
  question_order jsonb not null                ← D-07, 아래 형식
  unique (contest_id, player_id)               ← 한 대회에 한 번(2.2절 4번, H-10)

qz_responses
  attempt_id     uuid  qz_attempts(id) 참조(on delete cascade)
  question_id    uuid  qz_questions(id) 참조
  choice         int   not null, check (choice between 1 and 4)   ← 섞기 전 번호
  primary key (attempt_id, question_id)
```

- `question_order` 형식: `[{"q": "<문항 id>", "c": [3,1,4,2]}, …]`. 배열 순서가 보이는 문항 순서, `c`는 그 문항의 선택지를 보이는 순서대로 적은 섞기 전 번호다.
- 지각 여부는 열로 두지 않고 `submitted_at - started_at > interval '300 seconds'`로 계산한다(D-28, H-12).
- 답하지 않은 문항은 `qz_responses`에 행을 만들지 않는다(D-08-b).
- 2.7.3항에 없는 열을 더했으므로 `README.md`에 더한 열을 적는다(2.7.2항).
- 글자 수 상한은 설계자 판단이다(PRD 8.2 「길이에 상한」).
  - 선택지, 판단 기준, 근거 문장, 근거의 출처의 상한은 초안(`dd0beb2`)에서 빠뜨렸다가 더했다(사용자 결정 2026-12-07). 같은 값을 테이블 제약, DB 함수(4.5), AI 응답 검사(6.4)에 모두 쓴다.

### 4.2 관계

```
auth.users 1─1 qz_profiles 1─N qz_contests 1─N qz_questions
                    │                 │
                    └──1─N qz_attempts N─1┘
                              │
                              1─N qz_responses N─1 qz_questions
```

### 4.3 권한의 기본 원칙(설계자 판단)

Supabase는 `public`의 테이블과 함수에 `anon`, `authenticated` 역할의 권한을 기본으로 넓게 준다. 그래서 아래를 마이그레이션 맨 앞에 둔다.

1. 모든 `qz_` 테이블에 RLS를 켠다(`enable row level security`).
2. 모든 `qz_` 테이블에서 `anon`, `authenticated`의 권한을 모두 거둔다(`revoke all … from anon, authenticated`).
3. 읽기에 필요한 것만 열 이름을 적어 다시 준다(4.4).
4. 쓰기 권한은 어떤 테이블에도 주지 않는다. 쓰기는 모두 DB 함수로만 한다(4.5).
   - 강의와 다른 점: 강의 8.5.3.1목은 테이블 권한을 거두지 않고 RLS 정책(`with check`, 기본값 `auth.uid()`)으로 쓰기를 막는다. 권한까지 거두면 요청이 권한 단계(42501 오류)에서 막혀 정책이 막는지 확인할 수 없기 때문이다.
   - 이 설계는 쓰기 권한을 주지 않고 DB 함수로만 쓰므로, 쓰기는 RLS 정책이 아니라 테이블 권한과 함수 안의 검사가 막는다(사용자 결정 2026-12-06). 공고 2.7.1항: 「어느 방식이 가장 좋은지는 학생이 고민해서 결정해야 하며, 어느 방식이든 2장의 규칙을 어떻게 지킬지 스스로 정해야 함」
5. 함수는 만든 뒤 `revoke execute … from public, anon, authenticated`를 하고, 필요한 역할에만 `grant execute`를 준다. Postgres는 새 함수의 실행 권한을 `public`에 기본으로 주기 때문이다.
6. 함수는 모두 `security definer`, `set search_path = ''`로 만들고, 안에서 테이블은 `public.qz_…`처럼 스키마를 붙여 쓴다.

### 4.4 읽기 권한과 RLS 정책

| 테이블 | 주는 권한(열) | 정책(using) | 까닭 |
| --- | --- | --- | --- |
| `qz_contests` | `anon`에 `select (id, title, starts_at, ends_at)`, `authenticated`에 `select (id, setter_id, title, starts_at, ends_at)` | `true` | 외부인도 대회 목록과 대회 화면을 봄(2.1절). `source_text`는 열 권한에서 빠짐. 외부인의 `setter_id`는 화면에 쓰지 않아 뺌(사용자 결정 2026-12-09, 작업 17 리뷰 지적 3) |
| `qz_profiles` | `authenticated`에 `select (user_id, display_name, role)` | `user_id = auth.uid()` | 자기 행만. 남의 이름은 함수로만(순위표, 응시 목록) |
| `qz_attempts` | `authenticated`에 `select (id, contest_id, player_id, started_at, submitted_at, score, leave_count)` | `player_id = auth.uid()` | 자기 응시만(2.3절 3번). `question_order`는 빠짐. `player_id`는 `qz_responses` 정책의 하위 질의가 읽으므로 넣음(자기 행만 보이므로 남의 번호는 나가지 않음) |
| `qz_questions` | `authenticated`에만 `select`(모든 열). `anon`에는 주지 않음 | 그 대회의 주인만: `exists (select 1 from public.qz_contests c where c.id = contest_id and c.setter_id = auth.uid())` | 출제자가 자기 문항을 테이블에서 읽는 정당한 요청을 받음(사용자 결정 2026-12-06). 다른 사람에게는 행이 하나도 나가지 않음(5절) |
| `qz_responses` | `authenticated`에만 `select (attempt_id, question_id, choice)` | 자기 응시의 행만: `exists (select 1 from public.qz_attempts a where a.id = attempt_id and a.player_id = auth.uid())` | 응시자가 자기 답안을 테이블에서 읽는 정당한 요청을 받음(사용자 결정 2026-12-06). 고른 번호만 있고 정답은 없음. 남의 답안은 나가지 않음(2.3절 3번) |

- 쓰기(`insert`, `update`, `delete`) 정책은 두지 않는다. 권한이 없으므로 정책이 없어도 거부되고, 권한을 실수로 주더라도 RLS가 정책 없음으로 거부한다.
- 사용자 결정(2026-12-06): 채점 쪽이 publishable 키와 채점용 계정으로 테이블을 직접 읽을 수 있으므로(4.1절 3번, 3.1.3항), 위 표의 두 가지 정당한 읽기(출제자의 자기 대회 문항, 응시자의 자기 답안)만 행 제한 정책으로 연다.
- 정책의 하위 질의는 부르는 사용자의 권한으로 돌아 `qz_contests.setter_id`, `qz_attempts.player_id`의 열 권한이 필요하다고 보고 두 열을 권한에 넣었다. 실제로 그런지는 확인하지 않음. 구현 때 직접 요청으로 확인한다.

### 4.5 DB 함수

- 겹치는 요청(사용자 결정 2026-12-09, 작업 17 리뷰 지적 1, 2): 시작 전에만 하는 주인의 변경(자료 저장, 문항 저장, 승인, 고치기, 지우기, 승인 취소, 시각 고치기)은 `qz_require_owner(…, true)`에서 대회 행을 `for update`로 잠근 뒤 검사한다. 응시 시작은 대회 행을 `for share`로 잠근 뒤 검사한다. 잠금을 기다린 뒤에도 맞게 판단하도록 두 곳의 시각은 `clock_timestamp()`로 본다. 잠금 순서는 문항 행, 대회 행 차례다.

모든 함수의 첫머리에서 공통으로 검사한다.
- `auth.uid()`가 null이면 거부(로그인하지 않은 요청). 단 `qz_leaderboard`는 외부인도 부른다.
- 역할이 필요하면 `qz_profiles`에서 `auth.uid()`의 역할을 읽어 확인한다. 인자로 사용자 번호나 역할을 받지 않는다(`CLAUDE.md` 5절).
- 대회의 주인인지는 `qz_contests.setter_id = auth.uid()`로 확인한다.
- 「시작 전」은 `now() < starts_at`이다.

거부는 `raise exception 'QZ_BLOCKED: <이유>'`로 한다. 서버 코드는 이 접두사를 보고 `result`에 「막힘: <이유>」를 보인다(6.3).

| 함수 | 부르는 역할 | 하는 일과 검사 | 근거 |
| --- | --- | --- | --- |
| `qz_choose_role(p_role, p_display_name)` | authenticated | 프로필이 없을 때만 `user_id = auth.uid()`로 한 행을 만듦. 이미 있으면 거부. 역할은 두 값만, 이름은 1~30자 | 2.1절, D-04, D-05 |
| `qz_create_contest(p_title, p_starts, p_ends)` | authenticated | 출제자만. `setter_id = auth.uid()`. `p_starts >= now()`(PRD H-03, H-21. 여유 시간은 두지 않음, 설계자 판단), 길이 6분~24시간 | 2.2절 1, 3번 |
| `qz_update_contest_times(p_contest, p_starts, p_ends)` | authenticated | 주인만, 저장된 `starts_at > now()`일 때만. 새 값도 `p_starts >= now()`와 길이 조건 | D-24 |
| `qz_save_source(p_contest, p_text)` | authenticated | 주인만, 시작 전만, 앞뒤 공백 뺀 글이 비어 있으면 거부. 승인한 문항의 근거 문장이 새 자료에 모두 들어 있어야 함(비교는 승인 조건 2와 같음, 같은 자료를 다시 저장하면 통과, 사용자 결정 2026-12-08) | D-09, D-09-b |
| `qz_contest_source(p_contest)` | authenticated | 주인만 자료를 돌려줌 | 4.6 |
| `qz_save_question(p_contest, p_body, p_choices, p_correct, p_criterion, p_evidence, p_evidence_source, p_origin)` | authenticated | 주인만, 시작 전만. `approved = false`로 새 초안을 만듦. 형식(선택지 4개, 정답 1~4, 글자 수: 본문 1~1,000자, 선택지 각 1~200자, 판단 기준 500자, 근거 문장 1,000자, 근거의 출처 200자 이하)만 검사하고 승인 조건은 검사하지 않음 | 2.2절 2번, 2.6.4항 |
| `qz_update_question(p_question, …같은 칸)` | authenticated | 주인만, 시작 전만, 승인하지 않은 문항만. 형식 검사는 `qz_save_question`과 같음 | D-12 |
| `qz_delete_question(p_question)` | authenticated | 주인만, 시작 전만 | D-12 |
| `qz_approve_question(p_question)` | authenticated | 주인만, 시작 전만, 아직 승인하지 않은 것만, 아래 승인 조건 4가지 | 2.5절 3번 |
| `qz_unapprove_question(p_question)` | authenticated | 주인만, 시작 전만, 승인한 것만 | D-12 |
| `qz_setter_questions(p_contest)` | authenticated | 주인만. 그 대회의 모든 문항을 정답과 판단 기준, 근거와 함께 돌려줌 | 5절 |
| `qz_start_attempt(p_contest)` | authenticated | 응시자만, `starts_at <= now() < ends_at`, 승인한 문항 5~20개, 그 대회에 응시가 없을 때만. 승인한 문항과 선택지 순서를 섞어 `question_order`에 넣고 행을 만듦. 동시 요청은 `unique`에 걸려 거부 | 2.2절 3, 4, 7번, H-10 |
| `qz_attempt_questions(p_contest)` | authenticated | 자기 응시가 있고 미제출일 때만. `question_order` 순서대로 본문과 선택지(각 선택지의 섞기 전 번호 포함)를 돌려줌. 정답은 담지 않음. 제한 시간이 지나도 미제출이면 돌려줌 | 2.2절 4번, 5번 [12/04] |
| `qz_record_leave(p_contest)` | authenticated | 자기 응시가 미제출일 때만 `leave_count`를 1 늘리고 새 값을 돌려줌. 값을 인자로 받지 않음 | 2.2절 8번, PRD 4.8 |
| `qz_submit_attempt(p_contest, p_answers)` | authenticated | 아래 「제출」 | 2.2절 4~6번 |
| `qz_my_answers(p_contest)` | authenticated | 자기 응시가 제출되었을 때만. 점수, 지각 여부, 문항마다 본문, 보이는 순서의 선택지, 내가 고른 번호를 돌려줌. 정답 번호는 `now() >= ends_at + 300초`일 때만 담고, 그 전에는 null | 2.3절 1~3번 |
| `qz_leaderboard(p_contest)` | anon, authenticated | 제한 시간 안에 제출한 응시만. 순위, 이름, 점수, 걸린 시간만 돌려줌 | 2.3절 4번 |
| `qz_contest_attempts(p_contest)` | authenticated | 주인만. 응시마다 이름, 상태(진행 중, 제출, 지각), 시작 시각, 화면을 벗어난 횟수. 이메일과 사용자 번호는 담지 않음 | 2.2절 8번, PRD 8.2 예외 |
| `qz_my_contest_state(p_contest)` | authenticated | 화면을 고르는 데 쓸 상태 하나를 돌려줌: 외부인 화면, 주인, 응시 전, 응시 중, 제출함 | 6.2 |

**승인 조건(`qz_approve_question`, 2.5절 3번, D-11, H-04~H-06)**
1. 본문과 선택지 4개를 이은 글에 「가장」, 「최초」, 「최고」, 「제일」, 「최대」, 「최소」 가운데 하나라도 있으면 `criterion`의 앞뒤 공백을 뺀 글이 비어 있지 않아야 한다.
2. `evidence`의 앞뒤 공백을 뺀 글이 비어 있지 않고, 대회의 `source_text`에 들어 있어야 한다. 비교 전에 두 글 모두 연속된 공백(줄바꿈 포함)을 한 칸으로 줄이고 앞뒤 공백을 뺀다. 문장 부호와 대소문자는 그대로 둔다. `source_text`가 비어 있으면 거부한다.
3. `evidence_source`의 앞뒤 공백을 뺀 글이 비어 있지 않아야 한다.
4. 선택지 4개는 앞뒤 공백을 뺀 뒤 모두 달라야 하고, 빈 선택지가 없어야 한다(앞뒤 공백 처리는 설계자 판단).
- 거부할 때는 어긋난 조건을 이유로 적는다. 예: `QZ_BLOCKED: 근거 문장이 자료에 없습니다.`

**제출(`qz_submit_attempt`)**
- `p_answers`는 `[{"q": "<문항 id>", "c": <섞기 전 번호>}, …]`이다.
- 자기 응시이고 `submitted_at is null`인 행을 `update … where … and submitted_at is null returning`으로 한 번에 잡는다. 잡히지 않으면 「이미 냈음」으로 거부한다(동시에 두 번 내도 한 번만 접수).
- 응시의 `question_order`에 없는 문항, 1~4가 아닌 번호, 같은 문항이 두 번 든 답은 거부한다.
- `submitted_at = now()`. 지각이면 `score = 0`, 아니면 맞힌 수를 DB의 `correct_choice`로 센다(2.2절 5, 6번). 브라우저가 보낸 점수는 받지 않는다.
- 응답 행을 넣고 `'submitted'` 또는 `'late'`를 돌려준다.
- 종료 시각이 지나도, 제한 시간이 지나도 미제출이면 접수한다(2.2절 5번).

**순위표(`qz_leaderboard`)**
- 대상: `submitted_at is not null`이고 지각이 아닌 응시
- `elapsed = floor(extract(epoch from submitted_at - started_at))::int`
- `rank() over (order by score desc, elapsed asc)`. 같은 순위 사이는 `submitted_at` 오름차순(D-25)
- 돌려주는 열: `rank`, `display_name`, `score`, `elapsed`

### 4.6 자료(`source_text`)를 숨기는 까닭

- 자료에는 근거 문장, 곧 정답의 실마리가 들어 있다. 대회 전에 자료가 보이면 응시자가 미리 찾아볼 수 있다(1.2절 공정성).
- 그래서 `qz_contests`의 `select` 열 권한에서 `source_text`를 빼고, 주인만 `qz_contest_source`로 읽는다.
- 공고와 PRD는 자료를 누가 볼 수 있는지 정하지 않았다(설계자 판단).

## 5. 정답(`correct_choice`) 숨기기

사용자 결정(2026-12-06): 정답 공개 시각 전에는 그 대회의 출제자 말고는 다른 출제자, 응시자, 외부인 누구도 정답을 읽지 못한다. publishable 키로 DB에 직접 요청해도 마찬가지다.

### 5.1 막는 겹

| 겹 | 내용 | 막는 요청 |
| --- | --- | --- |
| ① 테이블 권한 | `qz_questions`에 `anon`의 `select` 권한이 하나도 없다. `authenticated`에만 `select`를 준다 | 로그인하지 않은 직접 요청(`GET /rest/v1/qz_questions?select=correct_choice`)은 권한 오류 |
| ② RLS | `qz_questions`의 `select` 정책은 그 대회의 주인(`qz_contests.setter_id = auth.uid()`)인 행만 내준다 | 로그인한 다른 출제자와 응시자의 직접 요청은 빈 결과. ①이 실수로 `anon`에 풀려도 `auth.uid()`가 null이라 행이 나가지 않음 |
| ③ 함수 | 정답을 담는 함수는 둘뿐이다. `qz_setter_questions`는 `auth.uid()`가 그 대회의 `setter_id`일 때만, `qz_my_answers`는 자기 응시가 제출되었고 `now() >= ends_at + 300초`일 때만 정답 번호를 담는다 | 다른 출제자, 응시자, 외부인이 함수를 직접 불러도 정답이 나가지 않음 |
| ④ 다른 길 | `qz_attempt_questions`, `qz_leaderboard`, `qz_contest_attempts`, `qz_my_contest_state`는 정답 열을 담지 않는다. `qz_responses`, `qz_attempts.question_order`는 정답을 담지 않는다 | 응시 화면, 순위표 응답에 정답이 섞이는 것 |
| ⑤ 서버 코드 | 정답은 `qz_setter_questions`의 결과를 주인 화면에 그릴 때와, `qz_my_answers`가 돌려준 정답을 그릴 때만 화면으로 간다 | 화면 코드의 실수 |

### 5.2 누가 언제 읽나

| 누가 | 정답 공개 전 | 정답 공개 뒤 |
| --- | --- | --- |
| 그 대회의 출제자 | 읽음(`qz_setter_questions` 또는 `qz_questions` 직접 읽기) | 읽음 |
| 다른 출제자 | 못 읽음 | 못 읽음(응시가 없으므로 `qz_my_answers`도 빈 결과) |
| 응시자 본인 | 못 읽음(점수만, 2.3절 2번) | 자기 답안과 함께 읽음(`qz_my_answers`) |
| 그 대회에 응시하지 않은 응시자 | 못 읽음 | 못 읽음(H-14) |
| 외부인 | 못 읽음 | 못 읽음 |

### 5.3 확인할 것(시험 계획에 넣음)

- 그 대회의 출제자 계정으로 `qz_questions`를 직접 읽으면 자기 대회의 문항만 정답과 함께 나오는지 본다(정당한 읽기).
- 응시자 계정으로 `qz_responses`를 직접 읽으면 자기 답안만 나오는지 본다(정당한 읽기).
- 응시자 계정, 다른 출제자 계정, 로그인하지 않은 상태 각각에서 publishable 키로 아래를 보내 모두 거부되거나 정답이 비는지 본다.
  - `qz_questions`를 `select=*`, `select=correct_choice`로 읽기
  - `qz_setter_questions`, `qz_my_answers`를 정답 공개 전과 뒤에 부르기
- Supabase MCP로 `qz_questions`의 테이블 권한과 RLS 정책을 조회해 화면을 남긴다(3.3절 4번).
- 위는 설계이며, 실제로 막히는지는 확인하지 않음. 구현 뒤에 실행해 확인한다.

## 6. 서버 코드와 화면

### 6.1 경로

| 경로 | 내용 |
| --- | --- |
| `/` | 첫 화면. 로그인 칸(로그인하지 않았을 때, D-17), 로그아웃 단추, 출제자의 대회 개최 칸(D-16), 대회 목록(모든 대회, 쪽 나누기 없음, 2.6.1항 [12/04]) |
| `/onboarding` | 역할과 표시 이름을 고르는 화면. 로그인했으나 프로필이 없는 사용자만(PRD 3.2, H-02). 깃허브 사용자는 표시 이름의 처음 값으로 깃허브 사용자 이름을 채움(D-04) |
| `/contests/[id]` | 대회 화면. 대회 정보, 순위표, 그리고 상태에 따라 출제자 칸, 응시 화면, 내 답안 |
| `/auth/callback` | 깃허브 로그인에서 돌아오는 라우트 핸들러. 받은 코드를 세션으로 바꾸고, 프로필이 없으면 `/onboarding`, 있으면 `/`로 보냄 |

- 로그인했고 프로필이 없는 사용자가 `/onboarding` 말고 다른 곳에 오면 `/onboarding`으로 보낸다. 외부인과 같은 것은 볼 수 있게 할지 고민했으나, 단순하게 보내는 쪽을 골랐다(설계자 판단, H-02와 어긋나지 않음).
- 모든 화면 아래에 공통 바닥글: `build-sha`(`NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 앞 7자리, 없으면 `local`)와 `submitter`(사용자에게 받을 값, PRD 0절). 로그인하지 않은 첫 화면에도 보인다(2.6.9항, H-19).

### 6.2 대회 화면 `/contests/[id]`

서버에서 `qz_my_contest_state`로 상태를 정하고 그에 맞는 부분을 그린다.

```
┌ 대회 이름, 시작 시각, 종료 시각(한국 시각) ─────────────┐
│ [result]  ← 이 화면의 결과 안내는 이 한 곳뿐               │
├ 상태별 부분 ───────────────────────────────────────────┤
│ 주인(출제자):  자료 칸, 자료 저장, AI 초안                  │
│               문항 양식(본문, 선택지 1~4, 정답, 판단 기준,  │
│                         근거 문장, 근거의 출처, 저장)       │
│               초안 카드 목록 / 승인한 문항 카드 목록         │
│               시각 고치기(표지 없음) / 응시 목록             │
│ 응시 전:       [start-attempt]                             │
│ 응시 중:       「응시 화면을 N번 벗어났습니다. …」           │
│               [attempt-question] × 문항 수(1개 화면에 전부) │
│                   본문 + [answer-choice] × 4               │
│               [submit-answers]                             │
│ 제출함:        [my-answers] my-score, my-answer-row …       │
├ 순위표(모두에게) ──────────────────────────────────────┤
│ [leaderboard-row] rank, name, score, elapsed               │
└──────────────────────────────────────────────────────┘
```

- 응시 중이면 들어오자마자 문항이 보인다. 「이어 풀기」 단추는 없다. 제한 시간이 지나도 미제출이면 같다(PRD 4.5.1 사용자 결정).
- `start-attempt`는 그 대회에 응시가 없는 로그인 사용자에게 보인다. 응시 시각 밖이거나, 문항 수가 맞지 않거나, 출제자이면 눌렀을 때 서버가 막고 「막힘」을 보인다(D-20). 응시가 이미 있으면 보이지 않는다(PRD 4.5.1).
- 외부인에게는 대회 정보와 순위표만 보인다(2.1절).
- 문항 본문은 주인과 응시를 시작한 응시자에게만 간다(D-22). 다른 사람에게는 문항을 불러오는 함수 자체가 빈 결과를 낸다.
- 내 답안, 순위표, 응시 목록은 대회 화면 안에 있으므로 `my-answers-link`, `leaderboard-link`, 「응시 목록」 링크는 두지 않는다(D-14, D-15).

### 6.3 서버 액션과 `result`

| 서버 액션 | 부르는 함수 | 성공 때 `result` | 실패 때 |
| --- | --- | --- | --- |
| 로그인(이메일) | `auth.signInWithPassword` | 화면 이동 | 「막힘: 이메일 또는 비밀번호가 맞지 않습니다.」 |
| 깃허브 로그인 | `auth.signInWithOAuth({ provider: 'github', redirectTo: <배포 주소>/auth/callback })` | 깃허브 인증 화면으로 이동 | |
| 역할 고르기 | `qz_choose_role` | `/`로 이동 | 「막힘: …」 |
| 대회 개최 | `qz_create_contest` | 그 대회 화면으로 이동 | 「막힘: …」 |
| 시각 고치기 | `qz_update_contest_times` | 「저장: …」 | 「막힘: …」 |
| 자료 저장 | `qz_save_source` | 「저장: …」 | 「막힘: …」 |
| 문항 저장, 고치기, 지우기 | `qz_save_question` 등 | 「저장: …」 | 「막힘: …」 |
| 승인, 승인 취소 | `qz_approve_question` 등 | 「저장: …」 | 「막힘: <어긋난 조건>」 |
| AI 초안 | 6.4 | 「저장: 초안 N개를 만들었습니다.」 | 「실패: …」 |
| 응시 시작 | `qz_start_attempt` | 같은 화면을 다시 그림(문항이 보임) | 「막힘: …」 |
| 제출 | `qz_submit_attempt` | 「제출: …」 또는 「지각: …」 | 「막힘: 이미 냈음」 등 |
| 화면 이탈 기록 | `qz_record_leave` | 화면의 횟수만 바꿈 | 조용히 무시 |

- `result` 첫 낱말은 2.6.6항의 네 낱말(「제출」, 「지각」, 「막힘」, 「실패」)만 정해져 있다. 그 밖의 성공 안내는 「저장」으로 시작한다(설계자 판단. 채점에서 확인하지 않는 낱말).
- 서버 코드는 DB 함수를 부르기 전에 로그인, 역할, 주인 여부를 먼저 검사해 같은 「막힘」 문구를 낸다. 최종 판정은 DB 함수다.
- DB 오류 원문(테이블 이름, SQL)은 화면에 보이지 않는다. `QZ_BLOCKED:` 뒤의 이유만 보인다.
- 처리 중에 칸에 들어온 값은 지우지 않는다(2026-12-10 고침, `app/useKeepEdits.ts`). `<form action>`은 처리가 끝나면 React가 칸을 비워, 처리 중에 쓴 값까지 지웠다. 그래서 개최, 시각 고치기, 자료, 문항 넣기, 문항 고치기 양식은 `onSubmit`에서 직접 보낸다.
  - 개최와 문항 넣기: 처리가 끝났을 때 칸이 보낸 그대로일 때만 비운다.
  - 시각 고치기, 자료, 문항 고치기: 비우지 않고 넣은 값을 그대로 둔다. 「막힘」 뒤에도 넣은 값이 남는다(예전에는 저장된 값으로 돌아갔다).

### 6.4 AI 초안(PRD 4.4)

1. `qz_save_source`로 자료 칸의 글을 저장한다(PRD 4.4 사용자 결정). 칸이 비었거나 저장이 막히면 AI를 부르지 않고 「실패: 자료를 먼저 넣어 주세요.」 또는 「막힘: …」을 보인다.
2. `qz_contest_source`로 저장된 자료를 다시 읽는다. 이 글로만 AI를 부른다.
3. 오픈라우터 `chat/completions`를 `fetch`로 부른다. 모델은 `OPENROUTER_MODEL`. 응답은 JSON 배열 하나만 내라고 요청한다. 초안 3개, 각각 본문, 선택지 4개, 정답 번호, 자료에서 그대로 따온 근거 문장(D-03).
4. 시간 제한을 둔다(`AbortController`). 값은 Vercel 함수의 최대 실행 시간보다 짧게 잡는다. Vercel의 실제 제한 시간은 확인하지 않음. 배포 뒤에 확인한다(전역 `CLAUDE.md` 5절).
5. 응답을 검사한다: 배열, 원소마다 본문 1~1,000자, 선택지 4개(각 1~200자), 정답 1~4, 근거 문장 1,000자 이하(4.1과 같은 값). 하나라도 맞지 않으면 전체를 실패로 본다(H-09). 이 검사는 순수 함수로 두고 Vitest로 시험한다.
6. 통과한 초안을 `qz_save_question(…, p_origin => 'ai')`로 저장한다. 판단 기준과 근거의 출처는 비워 둔다(D-03). 승인할 때 4.5의 조건이 그대로 걸린다.
7. 네트워크 오류, 시간 초과, 오픈라우터의 오류 응답, 형식 오류는 모두 「실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.」로 알린다(2.5절 2번, 2.6.4항). 오류 원문과 키는 화면과 로그에 남기지 않는다.

### 6.5 화면 이탈(D-06)

- 응시 중 화면에서만 동작하는 브라우저 코드다.
- `visibilitychange`로 숨겨지거나 `blur`가 일어나면 「벗어남」 상태로 바꾸고 그때 한 번만 `qz_record_leave`를 부른다. 화면이 보이는 상태에서 `focus`나 `visibilitychange`가 오면 상태를 되돌린다(규칙은 `lib/leave.ts`). 처음에는 「다시 보이고 포커스도 얻으면」으로 했다. 2026-12-10에 크롬에서 첫 1번만 세진다고 보고 바꿨으나, 그 시험은 Playwright 자동화 창이었고 진짜 크롬에서는 아직 확인하지 않았다(PLAN 작업 14). 그래서 탭 전환으로 두 사건이 함께 일어나도 1번으로 센다.
- 돌려받은 횟수를 「응시 화면을 N번 벗어났습니다. 이 횟수는 출제자에게 보입니다.」로 보인다(2.2절 8번).
- 브라우저는 횟수 값을 보내지 않는다. 늘리는 요청만 보낸다.

### 6.6 표지 붙이는 곳

PRD 6.2의 표를 따른다. 이 설계에서 정한 위치는 아래와 같다.

| 표지 | 위치 |
| --- | --- |
| `login-email`, `login-password`, `login-submit`, `login-github` | `/`의 로그인 칸(로그인하지 않았을 때) |
| `logout` | 로그인했을 때 모든 화면의 머리글 |
| `contest-title`, `contest-starts`, `contest-ends`, `contest-save` | `/`의 개최 칸(출제자일 때). `contest-new`는 쓰지 않음 |
| `contest-link` | `/`의 대회 목록, 대회마다 하나 |
| `source-text`, `source-save`, `ai-draft` | 대회 화면, 주인 부분 |
| `question-body`, `question-choice-1`~`4`, `question-correct`, `question-criterion`, `question-evidence`, `question-evidence-source`, `question-save` | 대회 화면, 주인 부분의 문항 양식 하나 |
| `question-approve` | 초안 카드마다 하나. 카드 안에 그 초안의 본문을 글자로 둠(2.6.10항 [12/04]) |
| `question-unapprove` | 승인한 문항 카드마다 하나(D-12) |
| `start-attempt` | 대회 화면, 응시가 없을 때 |
| `attempt-question`, `answer-choice`, `submit-answers` | 대회 화면, 응시 중 부분. `answer-choice`는 그 문항의 `attempt-question` 안에 4개(2.6.6항 [12/04]) |
| `result` | 각 화면에 하나 |
| `leave-count` | 대회 화면, 주인 부분의 응시 목록에서 응시마다 하나 |
| `my-answers`, `my-score`, `my-answer-row`, `my-choice`, `correct-choice` | 대회 화면, 제출함 부분. `correct-choice`는 정답 공개 뒤에만 |
| `leaderboard-row`, `rank`, `name`, `score`, `elapsed` | 대회 화면의 순위표. `rank`, `score`, `elapsed`에는 숫자만 |
| `build-sha`, `submitter` | 모든 화면의 바닥글 |

- 시각 고치기 칸, 문항 고치기 칸, 지우기 단추에는 표지를 붙이지 않는다. 같은 표지가 한 화면에 둘이면 채점 프로그램이 헷갈린다(PRD D-24).
- `answer-choice`는 라디오 단추와 그 글을 감싼 `label`에 붙인다. 채점 프로그램이 누르면 그 선택지가 골라져야 한다(설계자 판단).
- 정답 공개 전에는 `my-answer-row` 안에 「정답」, 「오답」, 「맞음」, 「틀림」, ✓ 같은 글을 두지 않는다(2.6.7항). 함수가 정답을 null로 주므로 그릴 것도 없다.

## 7. 계정과 배포

- 채점용 계정 5개(4.2절 1번): Supabase 화면의 Authentication에서 이메일, 비밀번호로 만들고 「자동 확인」을 켠다. 이어 `qz_profiles` 행(표시 이름, 역할)을 SQL로 넣는다. 비밀번호는 사용자가 직접 넣고 저장소 어디에도 적지 않는다(`CLAUDE.md` 6절). 계정 만들기 스크립트는 두지 않는다(secret 키를 쓰지 않기 위해, 설계자 판단).
- Supabase 로그인 설정: 이메일 로그인의 가입 확인 메일 끄기, 깃허브 공급자 켜기, Site URL과 돌아올 주소에 배포 주소를 넣기(2.6.2항). 깃허브 OAuth 앱의 콜백 주소는 Supabase가 알려 주는 주소를 쓴다. 이 과정은 보고서에 넣을 화면이므로 할 때 사용자에게 알린다(3.3절 7번).
  - 깃허브 OAuth App의 Client secret은 사용자가 깃허브 화면에서 Supabase 화면으로 직접 붙여 넣는다. 클로드와의 대화, 파일, 커밋에는 남기지 않는다(강의 8.5.2.1목).
- 공개 가입 화면은 두지 않는다(D-26). Supabase의 새 사용자 가입은 켜 둔다(설계자 판단).
  - 까닭: 처음 들어오는 깃허브 사용자도 가입으로 처리되므로, 가입을 끄면 깃허브 로그인으로 앱을 쓰는 화면(3.3절 7번)을 만들 수 없다. Supabase에 이메일만 가입을 끄는 설정이 따로 있는지는 확인하지 않음.
  - 그래서 publishable 키로 `signUp`을 직접 불러 이메일 계정을 만드는 길은 열려 있다. 이렇게 만든 계정도 역할을 고른 뒤 규칙의 제한을 똑같이 받으므로, 깃허브로 가입한 사용자 이상의 일은 할 수 없다.
- Supabase 프로젝트(사용자 결정 2026-12-06): 이 앱만을 위한 새 프로젝트를 하나 만들어 개발과 채점에 함께 쓴다. 프로젝트는 사용자가 직접 만든다. 그래서 마이그레이션은 채점에 쓸 DB에 바로 적용된다. 시험에 쓴 다른 계정의 대회를 마감 전에 지울지는 구현 계획에서 정한다(채점용 계정으로 개최한 대회는 남아도 됨, 4.2절 1번).
- Vercel: 깃허브 저장소를 연결해 `main`을 Production으로 배포하고, 3.2절의 환경 변수를 넣는다.
- DB 정의는 마이그레이션 SQL 파일로 저장소에 두고 Supabase MCP로 적용한다. 마감 판은 Supabase MCP로 내보내 `db/schema.sql`에 둔다(2.7.2항).
  - 마이그레이션 SQL 파일은 `supabase/migrations/`에 날짜와 시각을 붙여 둔다(강의 8.5.3.1목). Supabase MCP 적용이 거절되면 사용자가 Supabase의 SQL Editor에서 그 파일을 실행하고, 파일을 실제로 실행한 내용과 같게 맞춘다(강의 8.5.3.1목 b.2)).
  - `supabase/`는 공고가 문서로 보는 폴더(「저장소 맨 위의 docs/, report/, .claude/, tests/ 폴더」, 3.2절 1번)가 아니므로 앱 코드로 다룬다.

## 8. 시험의 큰 틀(자세한 것은 `docs/TEST-PLAN.md`)

- 순수 함수(시각 변환, AI 응답 검사, 근거 문장 정규화 비교의 서버 쪽 사전 검사): Vitest
- DB 규칙: 역할별 계정으로 publishable 키를 써서 테이블과 함수에 직접 요청을 보낸다. 정상 요청, 금지 요청(PRD 5.3 표의 줄마다), 로그인하지 않은 요청을 모두 보낸다.
  - Supabase MCP는 관리자 권한으로 작동해 RLS를 거치지 않으므로, 거절 확인은 MCP로 하지 않고 공개 키와 로그인 상태로 보낸 실제 요청으로 한다(강의 8.5.1항, 8.5.3.2목).
  - 시험에 쓰는 계정은 채점용 계정 5개다. 시험용 계정은 따로 만들지 않는다(사용자 결정 2026-12-06, 근거: 4.2절 1번 「채점용 계정으로 미리 개최한 대회와 응시는 남아 있어도 됨」).
  - 채점용 비밀번호는 `.env.local`에서만 읽는다. 시험 코드는 비밀번호를 화면, 로그, 오류 문구, 시험 결과에 내지 않는다. 값이 없으면 변수 이름만 적어 멈춘다. 저장소와 커밋 어디에도 적지 않는다(`CLAUDE.md` 6절).
  - 클로드는 배포 앱이든 로컬 앱이든 비밀번호를 넣어 로그인하지 않고, 채점용 계정으로 로그인하는 시험도 직접 실행하지 않는다. 로그인이 필요한 시험(`tests/db`의 로그인 시험, 화면에서 로그인한 흐름)은 사용자가 자기 터미널이나 브라우저에서 실행하고, 클로드는 그 출력을 읽는다. 로그인하지 않은 요청의 시험은 클로드가 직접 실행한다.
  - 로그인한 사용자의 직접 요청은 배포 앱의 브라우저 콘솔 대신 `tests/db`(publishable 키와 채점용 계정)로 확인한다(사용자 결정 2026-12-09). 근거: 공고에 콘솔로 시험하라는 요구가 없고(콘솔 화면은 1.2절 3번, 3.3절 5번 나.의 증거 종류 가운데 하나), 채점의 허점 점검도 publishable 키로 Supabase에 바로 보내는 요청이다(3.1.1항, 4.1절 3번). 두 길 모두 같은 Supabase에 같은 사용자의 토큰으로 가고, DB는 `auth.uid()`와 권한, RLS로만 판단하므로 결과가 같다.
- 배포 앱: Playwright MCP로 기본 기능 8가지와 2.6.11항 표지 점검을 한다. 표지 점검 코드는 사용자가 자기 브라우저 콘솔에서 돌린다(`CLAUDE.md` 5절).
- 시각이 걸린 시험(시작 전, 진행 중, 제한 시간 뒤, 정답 공개 뒤)은 대회 길이 6분짜리를 만들어 실제 시각으로 확인한다. DB 시각을 바꾸는 시험용 장치는 두지 않는다(허점이 될 수 있어서, 설계자 판단).

## 9. 구현자 재량

- 폴더 구조, 컴포넌트 나누기, CSS
- 서버 액션과 라우트 핸들러의 이름
- 함수 인자의 이름(위 이름은 예시). 단 4.5의 검사 내용은 바꾸지 않는다.
- 오픈라우터에 보내는 지시문의 문구

## 10. 열어 둔 것과 확인하지 않은 것

- 강의 노트는 8.4절, 8.5절, 8.6.1항만 읽었다(2026-12-06). `@supabase/ssr`는 강의 노트에 나오지 않으며 사용자 결정으로 쓴다(3.1). 쓰기를 RLS 정책이 아니라 DB 함수로 막는 것은 강의와 다르다(4.3).
- D-02 모델 이름: 구현 때 오픈라우터로 실제로 불러 본 뒤 `OPENROUTER_MODEL`에 정한다.
- Vercel 함수의 최대 실행 시간: 확인하지 않음.
- `server-only` 꾸러미를 따로 설치해야 하는지: 확인하지 않음.
- `submitter` 값(학번 끝 4자리와 이름): 사용자에게 받을 값.
- `CLAUDE.md` 1절의 「접근 제한 방식: 미정」은 이 설계가 승인되면 「2가지 방식을 함께 씀」(D-01)으로 고친다. `README.md`에도 같은 내용을 적는다(4.2절 2번).
