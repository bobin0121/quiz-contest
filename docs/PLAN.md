<!-- 2026-12-06 21:32 KST -->

# 구현 계획: 공정한 온라인 퀴즈 대회 웹 앱

> 구현하는 세션은 이 계획을 작업 단위로 따라간다. 단계마다 `- [ ]`를 체크한다.

- **목표:** `docs/DESIGN.md`(커밋 `3238d4a`, 사용자 승인 2026-12-06)대로 앱을 만들어 Vercel에 배포한다. 기본 흐름을 먼저 배포하고, 나머지는 그 위에 더한다.
- **구성:** Next.js 서버 코드가 사용자 세션(publishable 키와 로그인 토큰)으로 Supabase를 부른다. 쓰기는 모두 DB 함수(`security definer`)가 맡고, 읽기는 열 권한과 RLS로 제한한다(DESIGN 3.2, 4.3).
- **기술:** Next.js 16(App Router), React 19, TypeScript, `@supabase/supabase-js`, `@supabase/ssr`, Vitest, 오픈라우터(`fetch`)(DESIGN 3.1)
- **기준 문서:** 공고 261204판, `docs/PRD.md`, `docs/DESIGN.md`. 서로 다르면 공고, PRD, 설계, 이 문서 순서로 따른다.

## 0. 표기

- 사용자 결정(날짜): 사용자가 대화에서 정한 것
- 계획자 판단: 이 문서를 쓴 클로드가 정한 것. 사용자가 고칠 수 있다.
- 결정 필요: 사용자에게 물어야 하는 것. 11절에 모았다.
- 함수 이름, 인자, 검사 내용은 DESIGN 4.5를 따르고 여기서 다시 적지 않는다.

## 1. 단계(사용자 결정 2026-12-06)

| 단계 | 내용 | 끝나는 조건 | 목표일 |
| --- | --- | --- | --- |
| 준비 | 시험 계획, MCP 등록, 계정과 환경 변수 | 작업 0을 마침 | 12/07(월) |
| 1단계 | 이메일 로그인, 대회 개최, 자료와 문항 승인, 응시와 제출, 순위표 | Vercel 배포 앱에서 이 흐름을 Playwright MCP로 시험함 | 12/09(수) |
| 2단계 | 깃허브 로그인과 역할 선택, 내 답안, 고치기, 지우기, 승인 취소, 시각 고치기, 화면 이탈과 응시 목록, AI 초안 | 배포 앱에서 기본 기능 8가지(PRD 2.1)를 Playwright MCP로 시험함 | 12/11(금) |
| 3단계 | 금지 요청 전체 시험, 채점용 계정, 표지 점검, README, `db/schema.sql`, 보고서 | 9절의 마감 점검표를 모두 체크함 | 12/13(일) |
| 마감 | 태그 `final`, 푸시, zip | 4.1절 순서대로 제출함 | 12/14(월) 23:59 전 |

- 「내 답안」(기본 기능 ④)은 요청한 1단계 목록에 없어서 2단계에 넣었다. 1단계의 응시는 제출해 `result`에 「제출」이 보이는 데까지다.
- 하루 작업을 마칠 때, 배포할 때, 마감 전에는 푸시할지 먼저 묻는다(`CLAUDE.md` 2절).

## 2. 공통 제약(모든 작업에 적용)

- 테이블, 열 이름은 2.7.3항 그대로. 더한 열은 DESIGN 4.1 그대로이고, `README.md`에 적는다(2.7.2항).
- `data-testid`는 공고 2.6절 철자 그대로. 위치는 DESIGN 6.6. 같은 표지를 한 화면에 두 번 쓰지 않는다.
- `result`의 첫 낱말: 「제출」, 「지각」, 「막힘」, 「실패」, 그 밖의 성공은 「저장」(DESIGN 6.3).
- 앱 코드에서 secret 키를 쓰지 않는다. 환경 변수는 DESIGN 3.2의 4개뿐이다. 오픈라우터 키에 `NEXT_PUBLIC_`를 붙이지 않는다.
- 브라우저가 보낸 사용자 번호, 역할, 점수, 시각은 받지 않는다. DB 함수가 `auth.uid()`와 `now()`로 정한다.
- 새로 쓰는 라이브러리는 DESIGN 3.1의 표에 있는 것뿐이다. `server-only`를 따로 설치해야 하면 쓰기 전에 묻는다(DESIGN 10절).
- 구현은 단계마다 새 브랜치에서 한다. `main`에는 `git merge --no-ff`로 넣는다. amend, rebase, squash, force push는 쓰지 않는다.
- 커밋은 사용자가 요청할 때만 한다. 커밋 전에 `CLAUDE.md` 6절의 두 검사를 돌려 개수만 본다.
- 「확인했다」, 「통과했다」, 「막았다」는 그 응답에서 실행한 도구의 출력이 있을 때만 쓴다.
- 틀린 곳을 찾으면 고치지 말고 멈춘다(`CLAUDE.md` 3절). 근거를 알리고, 수정 전 상태를 커밋하고, 캡처를 기다린다.
- 시험 데이터의 이름은 가상의 이름만 쓴다(3.2절 4번).
- 채점용 계정으로 로그인하는 시험(`signIn`을 쓰는 시험, 화면에서 로그인한 흐름)은 사용자가 자기 터미널이나 브라우저에서 실행하고, 클로드는 그 출력을 읽는다. 로그인하지 않은 요청의 시험은 `tests/db/anon/`에 따로 두어 클로드가 돌린다(TEST-PLAN 1, 2절). 채점용 비밀번호는 `.env.local`에서만 읽고 화면, 로그, 오류 문구, 커밋에 내지 않는다(DESIGN 8절).

## 3. 파일 구조(계획자 판단, 폴더 이름은 구현자 재량)

```
app/
  layout.tsx                 머리글(logout), 바닥글(build-sha, submitter)
  page.tsx                   / : 로그인 칸, 개최 칸, 대회 목록
  actions.ts                 로그인, 로그아웃, 대회 개최 서버 액션
  contests/[id]/page.tsx     대회 화면(DESIGN 6.2), 상태별 부분을 고름
  contests/[id]/actions.ts   자료, 문항, 승인, 응시, 제출 등 서버 액션
  contests/[id]/LeaveTracker.tsx   화면 이탈 브라우저 코드(2단계)
  onboarding/page.tsx        역할 선택(2단계)
  auth/callback/route.ts     깃허브 로그인 복귀(2단계)
lib/
  supabase/server.ts         createClient(): 쿠키 세션을 쓰는 서버용 Supabase 클라이언트
  time.ts                    parseContestTime, formatKst
  result.ts                  toBlockedMessage
  ai/drafts.ts               parseDrafts(2단계)
  ai/openrouter.ts           requestDrafts, 맨 위 import "server-only"(2단계)
supabase/migrations/         날짜와 시각을 붙인 SQL(DESIGN 7절)
tests/unit/                  Vitest: 순수 함수
tests/db/                    Vitest: publishable 키로 보내는 직접 요청 시험
.claude/commands/secret-check.md   커스텀 명령어
.claude/skills/qz-rule-test/SKILL.md   스킬
.env.example                 변수 이름만
```

- `tests/`는 공고가 문서로 보는 폴더라 마감 뒤에 바뀌어도 앱 코드 변경이 아니다(PRD 부록 B). 그래도 마감 뒤에는 바꾸지 않는다.
- 서버 코드는 미들웨어나 프록시로 세션을 갱신한다. Next.js 16에서 파일 이름과 방식은 Context7로 `@supabase/ssr` 최신 문서를 보고 정한다(DESIGN 3.1).

### 3.1 TypeScript 인터페이스(뒤 작업이 기대는 이름)

```ts
// lib/time.ts
parseContestTime(input: string): string | null   // ISO(UTC) 문자열, 형식이 틀리면 null
formatKst(iso: string): string                   // Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul' })
// lib/result.ts
toBlockedMessage(error: { message?: string } | null): string
// lib/supabase/server.ts
createClient(): Promise<SupabaseClient>
// lib/ai/drafts.ts (2단계)
type Draft = { body: string; choices: [string, string, string, string]; correct: 1 | 2 | 3 | 4; evidence: string }
parseDrafts(text: string): Draft[] | null
// lib/ai/openrouter.ts (2단계)
requestDrafts(source: string): Promise<Draft[]>   // 실패하면 throw. 오류 원문은 밖으로 내지 않음
// tests/db/helpers.ts
anonClient(): SupabaseClient
signIn(who: 'setter1' | 'setter2' | 'player1' | 'player2' | 'player3'): Promise<SupabaseClient>
// 채점용 계정 5개로 로그인. 이메일은 공고 4.2절 1번 표, 비밀번호는 .env.local
```

## 4. 준비

### 작업 0: 시험 계획과 작업 환경

- [x] `CLAUDE.md` 1절의 「접근 제한 방식: 미정」을 「2가지 방식을 함께 씀(D-01, DESIGN 2절)」으로 고친다. DESIGN 10절 마지막 줄의 약속이다.
- [x] `docs/TEST-PLAN.md`를 쓴다. PRD 5.3의 금지 동작마다 「누가, 무엇을 보내, 무엇이 나와야 하나」를 한 줄로 적고, 아래 작업의 시험 이름과 이어 둔다. DESIGN 5.3도 넣는다. 다 쓰면 커밋한다(3.3절 2번).
- [x] 사용자: 구현 세션에 Playwright MCP와 Context7 MCP를 등록한다. 2026-12-06 21:31의 `claude mcp list`에는 supabase만 있었다.
  - 결과: 사용자 요청으로 클로드가 이 폴더의 local 범위로 등록했다(2026-12-06). 2026-12-07의 `claude mcp list`에서 supabase, playwright, context7 모두 `Connected`.
- [x] 사용자: 채점용 계정 5개(4.2절 1번)를 Supabase의 Authentication에서 e-class 쪽지의 비밀번호로 만들고 「자동 확인」을 켠다. 시험도 이 5개로 한다. 따로 시험용 계정을 만들지 않는다(사용자 결정 2026-12-06, 근거: 4.2절 1번 「채점용 계정으로 미리 개최한 대회와 응시는 남아 있어도 됨」).
  - 이 결정은 DESIGN 8절에도 반영했다.
  - 비밀번호는 `.env.local`의 `QZ_SETTER1_PASSWORD`, `QZ_SETTER2_PASSWORD`, `QZ_PLAYER1_PASSWORD`, `QZ_PLAYER2_PASSWORD`, `QZ_PLAYER3_PASSWORD`에 넣는다. 클로드는 값을 읽지 않고, 저장소 어디에도 적지 않는다(`CLAUDE.md` 6절).
  - 채점 기간에 비밀번호를 바꾸지 않는다(3.2절 6번).
  - `qz_profiles` 행은 테이블이 생긴 뒤 작업 5에서 넣는다.
  - 결과: 2026-12-07 Supabase MCP로 `auth.users`를 조회했다. 공고 표의 이메일 5개가 모두 있고, 모두 가입 확인됨(`email_confirmed_at`이 있음), 공급자는 `email`. 비밀번호가 e-class 쪽지의 값과 같은지는 확인하지 않았다(로그인은 작업 5에서 사용자가 해 봄).
- [x] 사용자: `.env.local`에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`을 넣는다.
  - 결과: 사용자가 채웠다고 알림(2026-12-07). 클로드는 `.env.local`을 읽지 않으므로 확인하지 않았다. 작업 1의 개발 서버와 작업 3의 시험에서 드러난다.
- [x] 사용자: `submitter` 값(학번 끝 4자리와 이름)을 대화로 알려 준다. 작업 1의 바닥글에 필요하다.
  - 결과: 받았다(2026-12-07). 값은 이 문서에 적지 않는다(`CLAUDE.md` 6절).
- 확인: `git log -1 --oneline`에 TEST-PLAN 커밋이 보임

## 5. 1단계: 기본 흐름(브랜치 `feat/basic-flow`)

### 작업 1: 앱 뼈대, 바닥글, 커스텀 명령어

**파일:** `package.json`, `app/layout.tsx`, `app/page.tsx`, `vitest.config.mts`, `.env.example`, `.claude/commands/secret-check.md`

- [x] `create-next-app`으로 Next.js 16, TypeScript, App Router 앱을 만든다. Tailwind는 고르지 않는다(DESIGN 3.1 「CSS는 직접 씀」).
  - 결과: Next.js 16.5.0, React 19.3.1. 저장소에 `CLAUDE.md`, `.claude/`가 있어 임시 폴더에 만든 뒤 옮겼다. 템플릿이 켠 `cacheComponents`, `partialPrefetching`은 껐다(쿠키 세션을 읽는 화면마다 Suspense 경계가 필요해져서, 구현자 재량). 글꼴과 ESLint는 넣지 않았다.
- [x] Vitest를 더하고 명령 4개를 둔다(TEST-PLAN 2절): `npm test`는 `tests/unit`, `npm run test:db:anon`은 `tests/db/anon`, `npm run test:db`는 그 밖의 `tests/db`(`*.slow.test.ts` 제외), `npm run test:db:slow`는 `*.slow.test.ts`. `tests/db`는 `.env.local`을 읽는다(방법은 구현자 재량).
  - 결과: Vitest 5.1.2. Vitest가 `@types/node` 22 이상을 요구해 `^20`을 `^24`로 올렸다(Node 24.19.0). `.env.local`은 `vitest.config.mts`에서 `process.loadEnvFile`로 읽는다. 네 곳에 임시 시험 파일을 하나씩 두고 돌려 명령마다 자기 파일 하나만 도는 것을 확인한 뒤 지웠다.
- [x] 바닥글에 `build-sha`(`NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 앞 7자리, 없으면 `local`)와 `submitter`를 모든 화면에 둔다.
- [x] `.claude/commands/secret-check.md`: `CLAUDE.md` 6절의 두 검사를 돌려 개수만 보이는 명령어(3.2절 7번)
- 확인: `npm run build` 성공. `npm run dev`로 `/`를 열면 바닥글에 `local`과 `submitter` 값이 보임
  - 결과(2026-12-07): `npm run build` 성공, `npm test` 종료 코드 0(시험 파일 없음). 개발 서버의 `/`에서 `build-sha`는 `local`, `submitter` 표지가 하나씩 있음. 배포에서 커밋 번호가 들어가는지는 작업 10에서 본다.

### 작업 2: 테이블 마이그레이션과 「바꾸기 전」 확인

**파일:** `supabase/migrations/<시각>_qz_tables.sql`

- [x] DESIGN 4.1의 테이블 5개와 제약을 쓴다. 이 파일에는 권한과 RLS를 넣지 않는다.
  - 결과: `supabase/migrations/20261207020309_qz_tables.sql`. 선택지는 원소가 null이면 글자 수 검사를 통과하므로 `coalesce`로 막고, 배열의 차원과 시작 번호도 검사한다(구현자 재량).
- [x] Supabase MCP `apply_migration`으로 적용한다. 거절되면 DESIGN 7절대로 사용자가 SQL Editor에서 실행한다.
  - 결과(2026-12-07): `apply_migration`(이름 `qz_tables`)이 `{"success":true}`를 돌려줌.
- [x] **대화 화면 A-0**(8절): Supabase MCP `execute_sql`로 `qz_` 테이블의 RLS 상태(`pg_class.relrowsecurity`)와 테이블 권한(`information_schema.role_table_grants`)을 조회한다. `anon`이 기본 권한을 모두 받은 것이 보여야 한다. 사용자에게 캡처를 알린다.
  - 결과: 5개 모두 `rls_enabled: false`. `anon`, `authenticated`가 5개 테이블 모두에 `DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE`를 받음.
- 확인: `list_tables`(verbose)에 5개 테이블과 열이 DESIGN 4.1과 같게 나옴
  - 결과: 5개 테이블, 열, 기본값, 검사 제약, 기본 키, 외래 키가 DESIGN 4.1과 같음. 행은 모두 0개. MCP가 「RLS가 꺼져 있음」 경고를 냄(작업 3에서 켬).

### 작업 3: 접근 설정 마이그레이션(대화 화면 B, A)

**파일:** `supabase/migrations/<시각>_qz_access.sql`, `tests/db/helpers.ts`, `tests/db/access.test.ts`

- [x] DESIGN 4.3의 1~4번과 4.4의 열 권한, 정책을 쓴다. 함수 권한(4.3의 5, 6번)은 함수를 만드는 각 마이그레이션에 넣는다.
  - 결과: `supabase/migrations/20261207020652_qz_access.sql`
- [x] **대화 화면 B**: 클로드가 Supabase MCP `apply_migration`으로 이 파일을 적용한다. 사용자에게 캡처를 알린다.
  - 결과(2026-12-07): `apply_migration`(이름 `qz_access`)이 `{"success":true}`를 돌려줌.
- [x] **대화 화면 A**: 작업 2와 같은 조회에 `pg_policies`와 `information_schema.column_privileges`를 더해 다시 조회한다. 사용자에게 캡처를 알린다.
  - 결과: 5개 모두 `rls_enabled: true`. 테이블 단위 권한은 `qz_questions`의 `authenticated` `SELECT`만 남음. 열 권한과 정책 5개가 DESIGN 4.4와 같음. 쓰기 권한과 쓰기 정책은 없음.
- [x] 시험 `access.test.ts`(테이블이 비어 있어도 되는 것만)
  - 외부인 시험은 `tests/db/anon/access.test.ts`, 로그인 시험은 `tests/db/access.test.ts`로 나눔(TEST-PLAN 2절)
  - 결과(2026-12-08): 외부인 시험 5건 통과(클로드 실행, 대조 시험 포함). 로그인 시험 2건 통과(사용자가 `npm.cmd run test:db`로 실행). `@supabase/supabase-js`를 설치했다. PowerShell 실행 정책이 `npm.ps1`을 막으므로 사용자 터미널에서는 `npm.cmd`를 쓴다.
  - `anonClient()`로 `qz_questions` `select=*` → 권한 오류(코드 `42501`)
  - `anonClient()`로 `qz_contests` `select=source_text` → 오류
  - `anonClient()`로 `qz_profiles` `insert` → 오류
  - `signIn('player1')`로 `qz_attempts` `insert` → 오류
- 확인: `npm run test:db -- access` 통과. 시험은 publishable 키로 보낸다. MCP는 RLS를 거치지 않으므로 거절 확인에 쓰지 않는다(DESIGN 8절).

### 작업 4: 공용 함수(시각, 막힘 문구, Supabase 클라이언트)

**파일:** `lib/time.ts`, `lib/result.ts`, `lib/supabase/server.ts`, `tests/unit/time.test.ts`, `tests/unit/result.test.ts`

- [x] 시험을 먼저 쓴다.
  - `parseContestTime('2026-12-15T09:00')` → `'2026-12-15T00:00:00.000Z'`
  - `parseContestTime('2026-12-15T09:00:00+09:00')` → `'2026-12-15T00:00:00.000Z'`
  - `parseContestTime('2026-12-15 09:00')`, `''`, `'abc'` → `null`
  - `formatKst('2026-12-15T00:00:00.000Z')`에 `09:00`이 들어 있음
  - `toBlockedMessage({ message: 'QZ_BLOCKED: 이미 냈음' })` → `'막힘: 이미 냈음'`
  - `toBlockedMessage({ message: 'relation "public.qz_x" does not exist' })`의 결과에 `qz_`가 없음
  - 더한 시험: 음수 시간대(`-05:00`, `-00:30`), 자정을 넘는 변환, 없는 날짜(`2026-02-30`, `25:00`, `2026-13-40`) → `null`, 오류가 없을 때의 막힘 문구
- [x] `TZ=UTC npm test`로 돌려 서버 시간대에 기대지 않음을 본다(Vercel은 UTC, DESIGN 3.3).
- [x] `createClient()`는 Context7로 확인한 `@supabase/ssr`의 서버 클라이언트 방식대로 만든다.
  - 결과: `@supabase/ssr` 0.12.7을 설치했다. `getAll`/`setAll` 방식이고, 서버 컴포넌트에서는 쿠키를 쓸 수 없으므로(Next.js 16 `cookies` 문서) `setAll`의 실패를 무시한다. 세션을 갱신하는 프록시는 작업 5에서 붙인다.
  - Vitest에 `@/` 경로 별칭을 더했다(`vitest.config.mts`).
- 확인: `npm test` 통과, `TZ=UTC npm test` 통과
  - 결과(2026-12-08): 둘 다 14건 통과. `TZ=UTC`가 Node에 적용됨을 `getTimezoneOffset()` 0으로 확인. `npx tsc --noEmit`, `npm run build` 성공.

### 작업 5: 이메일 로그인과 로그아웃

**파일:** `app/page.tsx`, `app/actions.ts`, `app/layout.tsx`, `.claude/skills/qz-rule-test/SKILL.md`

- [x] 로그인하지 않았을 때 `/`에 `login-email`, `login-password`, `login-submit`과 `result`를 둔다. 로그인했으면 머리글에 `logout`을 둔다.
  - 결과: `app/LoginForm.tsx`(`useActionState`), `app/Header.tsx`(모든 화면의 머리글, 이름과 역할, `logout`), 세션 갱신 `proxy.ts`(Next.js 16에서 `middleware`가 `proxy`로 이름이 바뀜). 2026-12-08 개발 서버의 로그인하지 않은 `/`에서 표지 `login-email`, `login-password`, `login-submit`, `result`, `build-sha`, `submitter`가 하나씩 있고 오류 없음.
- [x] 실패하면 「막힘: 이메일 또는 비밀번호가 맞지 않습니다.」
- [x] 채점용 계정 5개의 `qz_profiles` 행(공고 4.2절 1번 표의 표시 이름, 출제자 2개는 `setter`, 응시자 3개는 `player`)을 Supabase MCP SQL로 넣는다. DB를 바꾸는 일이므로 넣기 전에 사용자에게 묻는다.
  - 결과(2026-12-08): 사용자 승인 뒤 넣음. `returning`으로 5행(출제자1, 출제자2는 `setter`, 응시자1~3은 `player`)이 돌아옴.
- [x] 스킬 `qz-rule-test`: `tests/db`의 직접 요청 시험을 돌리고 결과를 읽는 방법(3.3절 3번). 작업 6부터 쓴다.
- 확인: 로컬 개발 서버에서 사용자가 채점용 계정으로 로그인하면 `logout`이 보이고, 틀린 비밀번호면 위 문구가 보임. 클로드는 채점용 비밀번호를 넣지 않는다.
  - 결과(2026-12-08, 사용자 확인): 로그인하면 머리글에 이름, 역할, 로그아웃이 보임. 로그아웃하면 로그인 칸으로 돌아옴. 틀린 비밀번호는 「막힘: 이메일 또는 비밀번호가 맞지 않습니다.」

### 작업 6: 대회 개최와 목록

**파일:** `supabase/migrations/<시각>_qz_contest_fns.sql`, `app/page.tsx`, `app/actions.ts`, `app/contests/[id]/page.tsx`, `tests/db/contest.test.ts`

- [x] 함수 `qz_create_contest`, `qz_my_contest_state`(DESIGN 4.5)와 그 실행 권한
  - 결과(2026-12-08): `supabase/migrations/20261208141316_qz_contest_fns.sql`을 Supabase MCP로 적용. 실행 권한은 `authenticated`에만. 상태 값은 `outsider`(프로필 없음), `owner`, `ready`, `attempting`, `submitted`(지각 포함).
- [x] 시험을 먼저 쓴다(`contest.test.ts`)
  - 결과(2026-12-08): 외부인 시험 `tests/db/anon/contest.test.ts`(두 함수 모두 42501, 대조로 목록 읽기)를 클로드가 돌려 통과. `contest.test.ts` 8건(아래 5가지와 대회 이름 101자, 공백뿐, 24시간 성공, `qz_my_contest_state`)은 사용자가 돌려 통과.
  - `signIn('player1')`이 `qz_create_contest` → `QZ_BLOCKED`
  - `signIn('setter1')`, 길이 5분 59초 → `QZ_BLOCKED`. 24시간 1초 → `QZ_BLOCKED`. 6분 → 성공
  - 시작 시각이 지금보다 1분 전 → `QZ_BLOCKED`(H-21)
  - `anonClient()`가 `qz_create_contest` → 거부
  - `signIn('setter1')`이 `qz_contests`에 직접 `insert` → 권한 오류
- [x] `/`의 출제자 개최 칸(`contest-title`, `contest-starts`, `contest-ends`, `contest-save`)과 대회 목록(`contest-link`, 모든 대회, 쪽 나누기 없음)
- [x] `/contests/[id]`의 대회 정보(한국 시각)와 `result`
  - 결과(2026-12-08): 외부인 `/`에 시험이 만든 대회 6개가 `contest-link` 6개로 보이고, UTC 06:18인 대회가 15:18로 보임. 링크로 연 대회 화면은 200이고 시작 시각과 `result`가 있음. 잘못된 주소와 없는 대회는 404.
- 확인: `npm run test:db -- contest` 통과. 로컬에서 `2026-12-15T09:00`을 넣고 대회 화면에 9시로 보임
  - 결과(2026-12-08): `npm.cmd run test:db -- contest` 10건 통과(사용자 실행). 사용자가 출제자1로 개최 칸에 시작 2026-12-09 15:24, 종료 21:24를 넣어 저장하자 대회 화면에 같은 시각이 보임. Supabase MCP 조회로 `starts_at`이 `2026-12-09 06:24:00+00`(한국 시각 15:24)임을 확인. 9시 값 대신 이 값으로 확인했다.

### 작업 7: 자료, 문항, 승인

**파일:** `supabase/migrations/<시각>_qz_question_fns.sql`, `app/contests/[id]/page.tsx`, `app/contests/[id]/actions.ts`, `tests/db/question.test.ts`

- [x] 함수 `qz_save_source`, `qz_contest_source`, `qz_save_question`, `qz_approve_question`, `qz_setter_questions`
  - 결과(2026-12-08): `supabase/migrations/20261208153051_qz_question_fns.sql`을 Supabase MCP로 적용. 공통 도우미 `qz_squeeze`(공백 정리), `qz_require_owner`(주인, 시작 전 검사)는 실행 권한을 주지 않음.
- [x] 시험을 먼저 쓴다(`question.test.ts`)
  - 결과(2026-12-08): 외부인 시험 `tests/db/anon/question.test.ts`(함수 5개 모두 42501)를 클로드가 돌려 통과. `question.test.ts`, `question.slow.test.ts`는 사용자가 돌릴 차례(작업 9 뒤 한 번에).
  - `setter2`가 `setter1` 대회에 `qz_save_question`, `qz_approve_question` → `QZ_BLOCKED`
  - 근거 문장이 자료에 없음 → 거부. 자료에 줄바꿈이 있고 근거 문장은 한 칸 띄어 쓴 경우 → 승인됨(D-11)
  - 본문에 「가장」이 있고 판단 기준이 공백뿐 → 거부
  - 선택지가 앞뒤 공백을 빼면 같음 → 거부. 근거의 출처가 비었음 → 거부. 자료가 비었음 → 거부
  - `qz_save_question`에 선택지 201자, 판단 기준 501자, 근거 문장 1,001자, 근거의 출처 201자 → 각각 거부. 200자, 500자, 1,000자, 200자는 저장됨(DESIGN 4.1)
  - `player1`, `setter2`가 `qz_questions` `select=correct_choice` → 빈 배열. `setter1` → 자기 대회 문항만
  - `setter1`의 `qz_contest_source`는 자료를 받고, `setter2`, `player1`은 `QZ_BLOCKED`
  - 느린 시험: 시작 시각(60초 뒤)이 지나면 `qz_save_source`, `qz_save_question`, `qz_approve_question` → `QZ_BLOCKED`
- [x] 주인 부분: `source-text`, `source-save`, 문항 양식 하나(DESIGN 6.6의 표지), 초안 카드(본문 글자와 `question-approve`가 한 카드 안), 승인한 문항 카드(승인 단추 없음)
- 확인: `npm run test:db -- question` 통과
  - 결과(2026-12-08): 출제자1로 로그인된 브라우저 창에서 클로드가 자료 저장, 문항 저장 2건, 승인을 눌러 봄. 「가장」이 있고 판단 기준이 빈 초안은 「막힘: 최상급 표현이 든 문항은 판단 기준을 적어야 합니다.」, 조건을 지킨 초안은 「저장: 문항을 승인했습니다.」 뒤 승인 단추가 없는 카드로 옮겨짐. `result`는 1개, 콘솔 오류 없음. `npm run test:db -- question`은 아직 돌리지 않음.

### 작업 8: 응시와 제출

**파일:** `supabase/migrations/<시각>_qz_attempt_fns.sql`, `app/contests/[id]/page.tsx`, `app/contests/[id]/actions.ts`, `tests/db/attempt.test.ts`

- [x] 함수 `qz_start_attempt`, `qz_attempt_questions`, `qz_submit_attempt`
  - 결과(2026-12-08): `supabase/migrations/20261208153749_qz_attempt_fns.sql`을 Supabase MCP로 적용. 처음 적용은 결과 열 이름 `position`이 문법 오류라 되돌려졌고, `seq`로 바꿔 다시 적용.
- [x] 시험을 먼저 쓴다(`attempt.test.ts`). 준비: `setter1`이 60초 뒤 시작하는 6분 대회에 문항 5개를 승인함
  - 결과(2026-12-08): 기다리는 시간을 줄이려고 20초 뒤 시작으로 함(`tests/db/fixtures.ts`). 외부인 시험 `tests/db/anon/attempt.test.ts`(함수 3개와 두 테이블 읽기 모두 42501)를 클로드가 돌려 통과. `attempt.test.ts`, `attempt.slow.test.ts`는 사용자가 돌릴 차례(작업 9 뒤 한 번에).
  - 시작 전 `player1`이 `qz_start_attempt` → `QZ_BLOCKED`
  - 승인한 문항이 4개인 대회 → `QZ_BLOCKED`
  - `setter1`, `setter2`가 응시 시작 → `QZ_BLOCKED`(H-01)
  - `player1`이 `Promise.all`로 두 번 동시에 시작 → 하나만 성공(H-10)
  - `qz_attempt_questions`의 결과에 `correct_choice` 키가 없음. 두 번 불러도 순서가 같음(H-11)
  - `qz_submit_attempt`에 그 응시에 없는 문항 id, 번호 5, 같은 문항 두 번 → `QZ_BLOCKED`
  - 정상 제출 → `'submitted'`, `qz_attempts.score`가 맞힌 수와 같음. 두 번째 제출 → `QZ_BLOCKED`
  - `player1`이 `qz_attempts`의 `score`를 직접 `update` → 권한 오류
  - `player1`이 `qz_responses`를 직접 읽으면 자기 답안만, `player2`는 `player1`의 답안을 못 읽음(DESIGN 4.4의 하위 질의 열 권한 확인도 겸함)
  - 느린 시험: `player2`가 시작하고 315초 뒤 제출 → `'late'`, 점수 0. 그 전에 `qz_attempt_questions`가 문항을 돌려줌(2.2절 5번 [12/04])
- [x] 응시 전 `start-attempt`, 응시 중 `attempt-question` 안에 `answer-choice` 4개(라디오와 `label`), `submit-answers`. 응시 중이면 들어오자마자 문항이 보임
- [x] `result`: 「제출: …」, 「지각: …」, 「막힘: …」
  - 결과(2026-12-08): `app/contests/[id]/PlayerPanel.tsx`. 응시자 계정으로 화면을 눌러 보는 확인은 아직 하지 않음(작업 9 뒤 사용자 확인).
- 확인: `npm run test:db -- attempt` 통과(느린 시험은 백그라운드로 돌림)

### 작업 9: 순위표

**파일:** `supabase/migrations/<시각>_qz_leaderboard_fn.sql`, `app/contests/[id]/page.tsx`, `tests/db/leaderboard.test.ts`

- [x] 함수 `qz_leaderboard`(anon, authenticated 실행)
  - 결과(2026-12-08): `supabase/migrations/20261208154152_qz_leaderboard_fn.sql`을 Supabase MCP로 적용. 같은 순위 계산식을 MCP SQL의 가상 값으로 돌려 1, 2, 2, 4가 나옴.
- [x] 시험을 먼저 쓴다
  - 결과(2026-12-08): 외부인 시험 `tests/db/anon/leaderboard.test.ts`를 클로드가 돌려 통과. `leaderboard.test.ts`(키, 미제출 빠짐, 순위)와 `attempt.slow.test.ts`에 더한 지각 빠짐 확인은 사용자가 돌릴 차례.
  - `anonClient()`가 부를 수 있음
  - 결과 행의 키가 정확히 `rank`, `display_name`, `score`, `elapsed`
  - 작업 8의 지각 응시가 없음. 미제출 응시가 없음
- [x] 대회 화면 순위표: `leaderboard-row` 안에 `rank`, `name`, `score`, `elapsed`(숫자만)
- 확인: `npm run test:db -- leaderboard` 통과
  - 결과(2026-12-08): 쿠키를 빼고 연 대회 화면(외부인)에 대회 정보, `result` 1개, 순위표만 보이고 주인 부분은 없음. `npm run test:db -- leaderboard`는 아직 돌리지 않음.

### 작업 10: 1단계 배포와 Playwright 시험(대화 화면 C-1)

- [x] 리뷰어 서브에이전트 `qa-engineer`에게 1단계 변경을 리뷰시킨다. 지적은 직접 실행해 확인한 뒤에 받아들인다(`CLAUDE.md` 2절).
  - 결과(2026-12-08): 받아들인 지적 2건은 설계와 달랐음. 같은 순위의 표시 순서가 이름순(설계는 제출 시각순, D-25), 로그인한 응시자의 첫 화면에 `result` 없음(DESIGN 6.6). `47f59b2`에서 멈춰 보고했고, 사용자 요청으로 고침. 해석 1건(승인 뒤 자료 변경)은 사용자 결정으로 막음. 범위 밖(2단계 기능), 설계대로인 것(`setter_id` 공개), 허용된 것(`submitter`)은 받아들이지 않음.
- [x] 사용자 확인 뒤 `main`에 `--no-ff`로 병합하고 푸시한다.
  - 결과(2026-12-08): 사용자 요청으로 병합 커밋 `9917b8b`를 만들어 main과 `feat/basic-flow`를 푸시. 사용자가 같은 날 16:00에 `npm.cmd run test:db` 49건, `npm.cmd run test:db:slow` 2건이 통과함을 터미널에서 확인(클로드가 출력을 읽음).
- [x] 사용자: Vercel에 저장소를 연결하고 환경 변수 4개를 넣는다. Supabase의 Site URL에 배포 주소를 넣는다.
  - 결과(2026-12-08): 배포 주소 `https://afternoon-xi.vercel.app`(Vercel 프로젝트 `afternoon`). 처음 빌드는 예전 앱의 빌드 설정이 남아 실패했고, 사용자가 Framework Preset을 Next.js로 고친 뒤 성공.
- [x] **대화 화면 C-1**: Playwright MCP로 배포 앱을 시험한다.
  - 결과(2026-12-08~09): 외부인 첫 화면 `build-sha` `9917b8b`, `contest-link` 19개, `result` 1개. 「시험 대회(순위표)」 순위표 숫자만. 출제자1(사용자가 로그인)로 `2026-12-10T09:00` 대회를 열자 대회 화면 09:00, DB `00:00:00+00`. 「배포 응시 시험 대회 2」에 자료와 문항 5개를 승인. 응시자1(사용자가 로그인)로 시작 전 「막힘: 아직 시작하지 않은 대회입니다.」, 시작 뒤 문항 5개와 선택지가 섞여 보이고 새로 고침해도 같음, 4문항 맞혀 「제출: 답안을 냈습니다.」, 순위표 1, 응시자1, 4, 34. 외부인도 같은 순위표를 봄. 어제 연 첫 응시 대회는 세션이 끊긴 사이 끝나 다시 열었다.
  - 외부인: 첫 화면의 `build-sha`가 병합 커밋 앞 7자리와 같음. `contest-link`로 대회 화면과 순위표가 보임
  - 로그인이 필요한 흐름: 클로드는 배포 앱에 비밀번호를 넣지 않는다(DESIGN 8절). 사용자가 Playwright 창에서 채점용 계정으로 로그인한 뒤, 클로드가 개최, 자료, 문항 5개 승인, 응시, 제출을 진행한다.
  - `contest-starts`에 `09:00`을 넣은 대회가 대회 화면에 9시로 보임(2.6.10항, Vercel UTC)
- 확인: 위 결과가 대화 화면에 남음. 사용자에게 캡처를 알린다.

## 6. 2단계: 나머지 기능(브랜치 `feat/rest`)

### 작업 11: 깃허브 로그인과 역할 선택

**파일:** `app/page.tsx`, `app/auth/callback/route.ts`, `app/onboarding/page.tsx`, 미들웨어 또는 프록시, `supabase/migrations/<시각>_qz_role_fn.sql`, `tests/db/role.test.ts`

- [x] 사용자: 깃허브 OAuth App을 만들고 Supabase에서 깃허브 공급자를 켠다. Client secret은 사용자가 직접 붙여 넣는다(DESIGN 7절). 이 과정을 캡처한다(3.3절 7번).
  - 결과(2026-12-09): 사용자가 OAuth App 만들기, Supabase 깃허브 공급자 켜기, Redirect URLs 넣기를 마쳤다고 알림. 클로드는 화면을 보지 않음. 깃허브 로그인 흐름은 작업 16에서 확인.
- [x] 함수 `qz_choose_role`. 시험: 프로필이 있는 `player1`이 다시 부름 → `QZ_BLOCKED`. `'admin'` → 거부. `qz_profiles`에 `role`을 직접 `update` → 권한 오류
  - 결과: 2026-12-09 15:37 사용자 터미널의 `npm.cmd run test:db`에서 `role.test.ts` 5건 통과(클로드가 Terminal 패널 출력을 읽음). 처음 커밋(`cc9df37`)에서는 시험 전에 `[x]`로 잘못 표시했고, 리뷰 지적을 받아 고침.
  - 성공 경로는 프로필 없는 이메일 계정을 따로 만들지 않고, 아래 깃허브 첫 로그인으로 확인한다(사용자 결정 2026-12-06).
  - 결과(2026-12-09): 마이그레이션 `20261209143139_qz_role_fn` 적용. 외부인 호출은 권한 오류(클로드 실행, 외부인 시험 19건 통과). 로그인 시험 `tests/db/role.test.ts` 5건은 사용자 실행 대기.
- [x] `login-github` → `signInWithOAuth`. `/auth/callback` → 프로필이 없으면 `/onboarding`. 프로필이 없는 로그인 사용자가 다른 화면에 오면 `/onboarding`으로 보냄
  - 아직 확인하지 않음: 코드만 씀. 깃허브 로그인과 `/onboarding` 이동은 작업 16 배포 앱에서 확인한 뒤 완료로 표시.
  - 결과(2026-12-09 배포 앱(`build-sha` `3319389`) Playwright MCP): 외부인 창에서 `login-github`을 누르면 `github.com/login`으로 가고 돌아올 주소는 배포 앱의 `/auth/callback`. 사용자가 자기 깃허브 계정으로 처음 로그인하자 `/onboarding`(result 1개, 표시 이름 칸에 깃허브 사용자 이름이 처음 값). 역할을 고르기 전 대회 화면 주소를 열면 `/onboarding`으로 돌아옴. 역할을 고른 뒤 Supabase MCP로 사용자 6명, 프로필 6개(깃허브 프로필 1개)를 봄. 그 뒤 `/onboarding`을 열면 `/`로 돌아옴. 역할을 고른 직후 머리글에 「역할을 고르지 않음」이 남는 화면 오류를 찾아, 레이아웃도 다시 그리게 고침(배포 뒤 확인하지 않음, 새 깃허브 계정이 있어야 다시 볼 수 있음).
- 확인: 사용자가 배포 앱에서 깃허브 계정으로 처음 로그인하면 `/onboarding`이 나오고, 역할을 고르면 `qz_profiles`에 행이 한 번 생긴다(Supabase MCP로 조회). 다시 로그인하면 역할 선택 화면이 나오지 않는다. 이 화면들을 캡처한다(3.3절 7번)
  - 결과(2026-12-09): 첫 로그인과 역할 고르기는 위 `login-github` 항목의 결과와 같음. 사용자가 로그아웃한 뒤 깃허브로 다시 로그인하자 역할 고르기 없이 첫 화면으로 감(사용자 알림). 클로드가 Playwright로 `/`, 머리글 「(응시자)」, `contest-link` 43개를 보고, Supabase MCP로 프로필이 6개 그대로(깃허브 1개)임을 봄.

### 작업 12: 내 답안

- [x] 함수 `qz_my_answers`. 시험: 정답 공개 전 결과의 정답 번호가 모두 `null`. 제출하지 않은 `player2`는 빈 결과. 느린 시험: `ends_at + 300초` 뒤에는 정답 번호가 나옴
  - 결과: 2026-12-09 15:37 사용자 터미널의 `npm.cmd run test:db`에서 `answers.test.ts` 3건 통과. 느린 시험 `answers.slow.test.ts`는 정답 공개 전 확인까지 지나고, 공개 뒤 호출에서 `getaddrinfo ENOTFOUND`(네트워크 실패)로 실패해 다시 돌려야 함. 처음 커밋(`24d5972`)에서 시험 전에 `[x]`로 잘못 표시했던 것을 고침.
  - 결과(2026-12-09 18:19): 사용자가 `npx.cmd vitest run tests/db/answers.slow.test.ts`를 다시 돌려 1건 통과(687초). 같은 날 18:12에 `access.test.ts`도 다시 돌려 2건 통과(앞선 실패는 로그인 횟수 제한).
- [x] 제출함 부분: `my-answers`, `my-score`, `my-answer-row`, `my-choice`, 정답 공개 뒤에만 `correct-choice`. 공개 전에는 「정답」, 「오답」, ✓ 같은 글이 없음(2.6.7항). 제출 전에는 「제출한 답안이 없음」(D-23-b)
  - 아직 확인하지 않음: 화면을 열어 보지 않음. 작업 16에서 확인한 뒤 완료로 표시.
  - 결과(2026-12-09): 마이그레이션 `20261209143505_qz_my_answers_fn` 적용. Supabase MCP에서 응시자1의 jwt를 흉내 내 「배포 응시 시험 대회 2」를 불러 5행, 점수 4, 정답 번호 모두 null을 봄(관리자 연결이라 거부 확인은 아님). 로그인 시험 `answers.test.ts` 3건, 느린 시험 `answers.slow.test.ts` 1건은 사용자 실행 대기. 화면은 작업 16에서 확인.
  - 결과(2026-12-09 배포 앱(`build-sha` `3319389`) Playwright MCP): 응시자1로 제출 전에는 「제출한 답안이 없음」만, `my-answers` 0개. 제출 뒤 `my-score` 4, `my-answer-row` 5개, 행 안의 「정답」, 「오답」, 「맞음」, 「틀림」, ✓ 0개, `correct-choice` 0개. 정답 공개 시각(18:56) 뒤 새로 고침하자 행마다 `correct-choice`가 나옴.

### 작업 13: 문항 고치기, 지우기, 승인 취소, 시각 고치기

- [x] 함수 `qz_update_question`, `qz_delete_question`, `qz_unapprove_question`, `qz_update_contest_times`
- [x] 시험: `setter2`가 `setter1`의 것에 각각 → `QZ_BLOCKED`. 승인한 문항 고치기 → `QZ_BLOCKED`. 느린 시험: 시작 뒤 넷 모두 → `QZ_BLOCKED`
  - 결과: 2026-12-09 15:37 사용자 터미널의 `npm.cmd run test:db`에서 `edit.test.ts` 9건 통과(시작 뒤 넷 모두 막힘 포함). 처음 커밋(`24d5972`)에서 시험 전에 `[x]`로 잘못 표시했던 것을 고침.
- [x] 화면: 승인 취소에만 `question-unapprove`를 붙이고, 고치기 칸과 지우기, 시각 고치기에는 표지를 붙이지 않음
  - 아직 확인하지 않음: 화면을 열어 보지 않음. 작업 16에서 확인한 뒤 완료로 표시.
  - 결과(2026-12-09): 마이그레이션 `20261209143705_qz_edit_fns` 적용. 형식 검사는 `qz_check_question_format`로 따로 두고 고치기만 씀(`qz_save_question`은 그대로). 시작 뒤 시험은 20초만 기다리면 되어 느린 시험 대신 `edit.test.ts`에 넣음. 로그인 시험 `edit.test.ts` 8건은 사용자 실행 대기. 단위 시험 15건 통과(`toKstInput` 1건 추가).
  - 결과(2026-12-09 배포 앱(`build-sha` `3319389`) Playwright MCP): 출제자1로 고치기 칸 안의 표지 0개, 시각 고치기 칸의 `contest-starts` 0개, `result` 1개. 초안 고치기, 승인, 승인 취소, 지우기 모두 「저장」. 시각을 5분 길이로 고치면 「막힘: 대회 길이는 6분 이상 24시간 이하여야 합니다.」, 6분은 저장.

### 작업 14: 화면 이탈과 응시 목록

- [x] 함수 `qz_record_leave`, `qz_contest_attempts`
- [x] 시험: 제출한 뒤 `qz_record_leave` → `QZ_BLOCKED`. `setter2`, `player1`이 `qz_contest_attempts` → `QZ_BLOCKED`. 결과에 이메일과 사용자 번호가 없음
  - 결과: 2026-12-09 15:37 사용자 터미널의 `npm.cmd run test:db`에서 `leave.test.ts` 6건 통과(응시 목록에 이메일과 사용자 번호 없음 포함). 처음 커밋(`86ff042`)에서 시험 전에 `[x]`로 잘못 표시했던 것을 고침.
- [x] `LeaveTracker.tsx`: DESIGN 6.5대로 벗어날 때 한 번만 서버 액션을 부름. 횟수 안내 문구
  - 아직 확인하지 않음: 탭 전환 확인은 작업 16에서.
  - 결과(2026-12-09 배포 앱(`build-sha` `3319389`) Playwright MCP): 응시 중 화면에서 window `blur`를 일으키자 「응시 화면을 1번 벗어났습니다.」, `blur`와 숨김(`visibilitychange`)을 함께 일으키자 2번(한 번만 셈), 새로 고침 뒤에도 2번. Playwright에서 실제 탭 전환으로는 숨김 사건이 일어나지 않아, 사건을 코드로 일으켜 확인함. 실제 탭 전환은 확인하지 않음.
- [x] 주인 부분 응시 목록: 이름, 상태, 시작 시각, `leave-count`
  - 아직 확인하지 않음: 화면을 열어 보지 않음. 작업 16에서 확인한 뒤 완료로 표시.
  - 결과(2026-12-09): 마이그레이션 `20261209144024_qz_leave_fns` 적용. 외부인 시험 27건 통과(작업 12~14의 새 함수 7개와 내부 도우미 2개가 모두 권한 오류). 로그인 시험 `leave.test.ts` 7건과 탭 전환 확인은 사용자 실행 대기(작업 16에 모음).
  - 결과(2026-12-09 배포 앱(`build-sha` `3319389`) Playwright MCP): 출제자1의 응시 목록에 「응시자1, 제출, 2026. 12. 09. 18:45, 2」, `leave-count` 1개로 응시자 화면의 횟수와 같음.
- 확인: 로컬에서 응시 중 탭을 바꿨다 돌아오면 횟수가 1 늘고, 출제자 목록의 `leave-count`가 같음
- 찾은 문제(2026-12-10 00:06, 배포 `05767c3`, 커밋 `31e1de1`): 크롬에서 응시자1이 응시 중 다른 탭에 4~5번 다녀왔는데(사용자 알림) Supabase MCP로 읽은 `leave_count`가 1. Supabase 요청 기록(edge_logs)에서 그 응시의 `qz_record_leave`는 00:06:01 1번(200)과 제출 뒤 00:06:25 1번(400)뿐. 처음 기록한 뒤 `away`가 되돌아가지 않음. Playwright 창(응시자3, 6번 이동, 기록 2)은 탭 전환과 프로그램 전환 4번 동안 blur, focus, visibilitychange가 0개라 이 시험에 쓸 수 없음. 위의 결과(00:03 기록)는 화면과 목록의 값이 같음만 본 것이고, 탭을 바꿀 때마다 1씩 느는지는 시험하지 않았음.
- 고침(사용자 요청 2026-12-10, 브랜치 `fix/leave-count`): 규칙을 `lib/leave.ts`로 옮기고, 돌아옴을 「보이는 상태의 focus나 visibilitychange」로 바꿈(초점을 함께 요구하지 않음). 재현 시험 `tests/unit/leave.test.ts` 5건은 고치기 전 규칙에서 2건 실패(「expected 1 to be 5」, 「expected 1 to be 4」), 고친 뒤 단위 시험 32건 통과, `tsc --noEmit`와 `npm run build` 통과.
- 바로잡음(2026-12-10 00:45, 고치기 전 판 `3718145`): 위 「찾은 문제」의 「크롬에서 응시자1이」는 틀렸을 가능성이 큼. 사용자가 「크롬」이라 한 창은 Playwright가 띄운 자동화 크롬이었음(Playwright MCP 탭 목록에 응시한 `localhost:3000/contests/e4bd226a-…` 탭 2개, 앞서 받은 캡처의 「지원되지 않는 명령줄 플래그(--disable-blink-features=AutomationControlled)」 경고). 로컬 앱(고친 코드)에 임시 진단을 넣어 본 결과, 그 창에서 응시자3이 4번 다녀오는 동안(00:43:56~00:44:54) 기록기는 붙었으나(`mounted`) blur, focus, visibilitychange는 0개, `leave_count` 0. 앱 안 브라우저 창(응시자2, 4~5번)은 2. 따라서 진짜 크롬에서는 고치기 전과 뒤 모두 시험하지 않았고, `3718145`의 고침이 필요한지도 확인하지 않음.
- 고친 뒤 로컬 시험(2026-12-10 10:25~10:26, 커밋 `6789b8f`에 임시 진단만 더한 작업 트리, 진단은 시험 뒤 되돌림): 대회 「이탈 시험 B(로컬, 고친 뒤)」에 응시자2가 응시(사용자는 평소 크롬이라 함). 개발 서버 진단 기록의 사건 순서: 벗어날 때 `blur`(보임, 초점 없음, 기록) 다음 `visibilitychange`(숨겨짐), 돌아올 때 `visibilitychange`(보임, 초점 없음) 다음 `focus`(보임, 초점 있음). 이 왕복이 10:25:18~10:26:01, 10:26:02~10:26:21의 2번이었고, `recordLeave` 2번, Supabase MCP로 읽은 `leave_count` 2로 왕복마다 1씩 셈. 사용자가 알린 숫자는 4. 첫 번째 벗어남은 43초 동안 이어져, 그 사이 다른 탭 여러 곳을 오간 것은 1번으로 셈. 이 사건 순서라면 돌아올 때 `focus`에서 보임과 초점이 함께 참이므로 고치기 전 규칙으로도 셈. 그러니 고침이 필요했다는 근거는 찾지 못함.
- 배포 뒤 시험(2026-12-10 10:37~10:38, 배포 `4ed185b`, 사용자 평소 크롬): 대회 「이탈 시험 A」에 응시자1이 응시해 앱에서 벗어난 뒤 다른 탭 3곳을 차례로 다니고 돌아옴(중간에 앱으로 돌아오지 않음, 사용자 알림). Supabase MCP로 읽은 `leave_count` 1, Supabase 요청 기록의 `qz_record_leave` 1번(10:37:15, 200). 앱 화면을 벗어난 것은 1번이라 1이 맞음(해석: 벗어나 있는 동안 다른 탭끼리 옮긴 것은 브라우저가 알리지 않아 셀 수 없고, 공고 2.2절 8번의 「응시 화면을 벗어난 횟수」로 봄). 매번 앱으로 돌아오는 왕복을 배포 앱에서 여러 번 센 시험은 아직 없음.
- [x] 배포 뒤 크롬에서 탭을 여러 번 바꿔 `leave_count`가 이동 횟수와 같은지 확인(출제자 목록 `leave-count` 대조는 아래 줄)
  - 결과(2026-12-10 10:45~10:46, 배포 `4ed185b`, 사용자 평소 크롬): 대회 「이탈 시험 A」에 응시자3이 탭A, 앱, 탭B, 앱, 탭C, 앱 차례로 다님(사용자 알림 「3」). Supabase 요청 기록의 `qz_record_leave` 3번(10:45:25, 10:45:49, 10:46:14, 모두 200), Supabase MCP로 읽은 `leave_count` 3. 같은 대회 응시자2(10:42~10:43)는 사용자 알림 「3」에 `leave_count` 1, 요청 1번(제출 뒤 1번은 400). 사용자가 나중에 「앱으로 돌아오지 않고 탭끼리 이동했다」고 알려, 벗어난 것은 1번이라 1이 맞음(사용자 알림 2026-12-10 10:50경).
- [x] 출제자1 응시 목록의 `leave-count`가 `leave_count`와 같은지
  - 결과(2026-12-10 10:47, 로컬 앱 `local`, 작업 트리는 main `4ed185b`와 같은 코드, 같은 Supabase DB): 출제자1로 「이탈 시험 A」를 여니 응시 목록이 「응시자1, 제출, 10:37, 1」, 「응시자2, 제출, 10:42, 1」, 「응시자3, 제출, 10:45, 3」으로 Supabase MCP의 `leave_count` 1, 1, 3과 같음. 배포 앱 화면에서는 읽지 않음.

### 작업 15: AI 초안

**파일:** `lib/ai/drafts.ts`, `lib/ai/openrouter.ts`, `tests/unit/drafts.test.ts`, `app/contests/[id]/actions.ts`

- [x] 시험을 먼저 쓴다(`drafts.test.ts`): 정상 배열 3개 → 3개. 선택지 3개인 원소가 하나라도 있음 → `null`. 정답 5 → `null`. JSON이 아님 → `null`. 본문이 1,001자 → `null`. 선택지가 201자 → `null`. 근거 문장이 1,001자 → `null`
- [x] `requestDrafts`: DESIGN 6.4의 3~5번. 시간 제한 값은 Vercel 함수 제한보다 짧게. 모델은 오픈라우터로 실제로 불러 본 뒤 정하고 사용자에게 알린다(D-02)
- [x] 서버 액션: DESIGN 6.4의 1, 2, 6, 7번. 자료가 없으면 부르지 않고 「실패: 자료를 먼저 넣어 주세요.」
  - 아직 확인하지 않음: 오픈라우터 호출(`requestDrafts`)만 직접 불러 봄. 화면의 성공, 실패 문구는 작업 16에서 확인한 뒤 완료로 표시.
  - 결과(2026-12-09): 모델은 `openai/gpt-4o-mini`(D-02). 임시 시험으로 두 번 불러 6.3초, 3.2초에 초안 3개씩, 근거 문장 6개 모두 자료 안. 틀린 키(`OPENROUTER_API_KEY=invalid`)는 329ms에 null, 출력의 `sk-or-v1-` 0개. 단위 시험 27건 통과, `npm run build` 성공, `.next/static`의 `OPENROUTER` 0개. 시간 제한은 25초, 대회 화면 `maxDuration` 60초. 화면의 성공, 실패 문구는 작업 16에서 확인. 확인 중 클로드가 `OPENROUTER_MODEL` 값을 출력했는데 그 칸에 키가 들어 있어 대화 기록에 키가 남음. 사용자가 그 키를 폐기하고 새 키를 만듦(Vercel 값은 아직).
  - 결과(2026-12-09 배포 앱(`build-sha` `3319389`) Playwright MCP): 자료가 비었을 때 「실패: 자료를 먼저 넣어 주세요.」. 처음 세 번은 자료를 넣어도 5~6초 만에 「실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.」. 사용자가 Vercel의 `OPENROUTER_` 값을 확인한 뒤에는 「저장: 초안 3개를 만들었습니다.」와 초안 카드 3개(누르고 끝날 때까지 12.7초). 실패하던 때의 Vercel 값은 클로드가 보지 못해 원인은 확인하지 않음.
- 확인: `npm test` 통과. 로컬에서 성공하면 초안 카드 3개가 생김. 키를 틀리게 한 실행(`OPENROUTER_API_KEY=invalid npm run dev`)에서 「실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.」가 보이고, 서버 로그에 키가 없음

### 작업 16: 2단계 배포와 Playwright 시험(대화 화면 C)

- [x] `qa-engineer` 리뷰, 직접 확인, 사용자 확인 뒤 `--no-ff` 병합과 푸시
  - 결과(2026-12-09): 리뷰 지적 8건 가운데 PLAN 완료 표시 4줄이 실제와 달라 멈춰 보고하고, 사용자 요청으로 고침(`a8faa40`). AI 초안 일부 저장은 사용자 결정으로 그대로 둠. 사용자가 로그인 시험 72건(처음 1건은 로그인 횟수 제한으로 실패, 다시 돌려 통과)과 느린 시험을 통과시킨 뒤 병합 커밋 `3319389`를 만들어 main과 `feat/rest`를 푸시.
- [x] 배포 뒤 확인: AI 초안 응답 시간과 Vercel 함수 제한(DESIGN 10절)
  - 결과(2026-12-09): 배포 앱에서 AI 초안 단추를 누르고 끝날 때까지 12.7초. 시간 제한 25초, `maxDuration` 60초 안. 60초 설정으로 배포가 성공했으므로 플랜 한도 안이다. 플랜의 실제 최대값은 확인하지 않음.
- [x] **대화 화면 C**: Playwright MCP로 배포 앱에서 기본 기능 8가지(PRD 2.1)를 차례로 시험한다. 로그인은 사용자가 Playwright 창에서 한다. ⑦은 `login-github`를 눌러 깃허브 인증 화면 주소로 가는 데까지 본다.
  - 결과(2026-12-09, `build-sha` `3319389`): ① 대회 열기 ② 문항 6개 저장, 「가장」 문항은 판단 기준 없이 승인하면 막힘, 5개 승인 ③ 응시자1 「제출: 답안을 냈습니다.」 ④ 점수 4와 답안 5행, 공개 뒤 정답 ⑤ 순위표 「1, 응시자1, 4, 53」 ⑥ 외부인 창에서 같은 행 ⑦ `github.com/login`으로 이동, 사용자 깃허브 첫 로그인에서 `/onboarding` ⑧ 실패 안내와 초안 3개 생성. 로그인은 모두 사용자가 Playwright 창에서 함.
- 확인: 8가지 결과가 대화 화면에 남음. 화면에 `build-sha`가 보임. 사용자에게 캡처를 알린다.

## 7. 3단계: 시험과 제출물

### 작업 17: 금지 요청 전체 시험

- [x] `docs/TEST-PLAN.md`의 금지 동작 표를 모두 돈다. 로컬은 `npm run test:db`(느린 시험 포함)
  - 진행(2026-12-09): 빠진 줄을 `tests/db/forbidden.test.ts`, `tests/db/forbidden.slow.test.ts`, `tests/db/anon/write.test.ts`로 더함(`efa7a42`, `948c64d`). 클로드가 `test:db:anon` 27건, `anon/write.test.ts` 5건, 단위 27건 통과를 봄. S-10 ① 0개, ② 0개(③은 확인하지 않음). 로그인 시험은 사용자 실행 대기.
  - 사용자 실행(2026-12-09, 터미널): `forbidden.test.ts` 23건 통과(20:04). `forbidden.slow.test.ts` 통과(20:08 시작, T-06 「응시자1, 2가 같은 elapsed(0초), 순위 1, 1, 3」). `npm.cmd run test:db`(20:07)는 88건 통과, 2건 실패, 5건 건너뜀. 실패와 건너뜀은 모두 `player1 로그인 실패: Request rate limit reached`(`access.test.ts`, `role.test.ts`). 같은 두 파일을 따로 다시 돌려 7건 통과(20:14).
  - 사용자 실행(2026-12-09 21:03 시작, 대회 행 잠금 뒤 `034bf8e`): `npm.cmd run test:db:slow` 4개 파일 4건 모두 통과(697.78초). `question.slow`, `attempt.slow`, `answers.slow`, `forbidden.slow`(T-06 「응시자1, 2가 같은 elapsed(3초), 순위 1, 1, 3」). 같은 터미널의 `git log -1 --oneline` 출력은 화면이 다시 그려지며 지워져 읽지 못함.
  - 다시 실행(2026-12-09 22:14:27 시작, 사용자 터미널 4, 같은 터미널의 `git log -1 --oneline` 출력 `58f6733`, UTF-8 출력): `npm.cmd run test:db:slow` 4개 파일 4건 모두 통과(697.28초), T-06 「응시자1, 2가 같은 elapsed(0초), 순위 1, 1, 3」. 같은 명령이 터미널 1(22:13:41 시작), 터미널 3(22:12:47 시작)에서도 함께 돌아 둘 다 4건 통과(한국어는 깨져 나옴). 세 실행은 각자 대회를 만들어 결과가 섞이지 않은 것으로 봄(확인하지 않음).
  - 원인과 고침: Supabase 로그인 한도(IP마다 5분에 30번)를 `test:db`의 로그인 37번(수정 전 커밋 `aff6935`, 파일별 `signIn` 호출 수의 합)이 넘음. 시험 코드만 고침: `tests/db/helpers.ts`가 한 파일 안에서 계정마다 한 번만 로그인하고(로그인 결과의 이메일도 확인), `test:db`는 파일을 하나씩 돌림(`--no-file-parallelism`). 고친 뒤 로그인 31번. 고친 판의 `test:db`는 아직 돌리지 않음.
  - 사용자 실행(2026-12-09 20:28, 고친 판 `004dc4d`): `npm.cmd run test:db` 10개 파일 95건 모두 통과(195.99초). 그 뒤 사용자가 Supabase의 로그인 한도를 올림(사용자 알림).
- [x] 로그인한 상태의 직접 요청을 `tests/db`로 확인한다(사용자 결정 2026-12-09, DESIGN 8절). 처음 계획은 사용자가 배포 앱의 브라우저 콘솔에서 돌리는 것이었으나, 브라우저 콘솔에서는 실행하지 않음
  - 진행(2026-12-09): `tests/console/forbidden-requests.js`를 씀. 이 앱의 브라우저 묶음에는 Supabase 키가 없어 publishable 키를 사용자가 붙여 넣게 함. 사용자 실행 대기.
  - 바꿈(사용자 결정 2026-12-09): 브라우저 콘솔 대신 `tests/db`로 확인한다. 사용자 브라우저에서 콘솔 코드를 붙여 넣으면 `SyntaxError: Invalid or unexpected token`이 나서 실행하지 못함(원인은 확인하지 못함). **브라우저 콘솔에서는 실행하지 않음.**
  - 근거: 공고에 콘솔 시험 요구가 없음(콘솔 화면은 1.2절 3번, 3.3절 5번 나.의 증거 종류 가운데 하나). 채점의 허점 점검은 publishable 키로 Supabase에 바로 보내는 요청(3.1.1항, 4.1절 3번). 콘솔과 `tests/db` 모두 같은 Supabase에 같은 사용자의 토큰으로 가고 DB는 `auth.uid()`, 권한, RLS로만 판단함. 다른 점은 토큰을 얻는 길(앱 로그인 쿠키, `signInWithPassword`)뿐임.
  - 대조: 콘솔 코드의 항목 가운데 테이블 직접 쓰기, `select=correct_choice`, 남의 대회 함수(`qz_setter_questions`, `qz_contest_source`, `qz_save_source`, `qz_update_contest_times`, `qz_contest_attempts`), 응시 없는 함수(`qz_my_answers`, `qz_attempt_questions`, `qz_record_leave`), 역할 다시 고르기는 `forbidden`, `question`, `edit`, `leave`, `answers`, `attempt`, `role` 시험이 이미 확인함(사용자 실행 20:28 `test:db` 95건 통과, `forbidden.slow` 통과). 빠졌던 3가지(남의 대회 `select=*`, 끝난 남의 대회의 주인용 함수, 로그인한 사용자의 `source_text` 읽기)는 `tests/db/console-gap.test.ts`로 더함. 사용자 실행(2026-12-09 21:16, 같은 터미널 `git log -1 --oneline` 출력 `32b9953`): 4건 모두 통과(3.53초).
  - 공고 3.3절 4번의 MCP 대화 화면 3가지와 3.3절 5번의 증거 절차는 바꾸지 않음.
- [x] 다른 출제자, 응시자, 외부인 각각으로 정답 공개 전에 `qz_questions`, `qz_setter_questions`, `qz_my_answers`를 불러 정답이 나가지 않음(DESIGN 5.3)
  - 결과(2026-12-09): 다른 출제자와 응시자의 `qz_questions` 읽기는 빈 배열, `qz_setter_questions`는 막힘(`question.test.ts`, `console-gap.test.ts`), 공개 전 `qz_my_answers`의 정답 번호는 null(`answers.slow.test.ts`), 외부인은 셋 다 권한 오류(`anon/access`, `anon/question`, `anon/rest`). 사용자 실행 `test:db` 95건(20:28), `test:db:slow` 4건(21:03), `console-gap` 4건(21:16), 클로드 실행 `test:db:anon` 33건 모두 통과.
  - S-07(2026-12-09 21:43, 배포 `4a3d5b6`, Playwright MCP, 출제자1 로그인은 사용자): 본문 `<img src=x onerror=alert(1)>`, 선택지 `<script>alert(2)</script>`, `<b>굵게</b>`, 근거 `<svg onload=alert(3)>`을 저장하고 대회 화면을 다시 여니 4개 모두 글자 그대로 보이고, `img[src=x]`, `svg[onload]`, `b`, `script` 요소는 0개, 경고 창 없음. S-10(21:44, 클로드): ① 앱 코드의 `service_role|SECRET_KEY` 0개 ② `npm run build` 뒤 `.next/static`의 `OPENROUTER` 0개. ③ 2026-12-09 22:11 커밋 `529b0f4`에서 임시 Vitest 파일로 `requestDrafts`를 가짜 키(`sk-or-v1-` 뒤 0 64개)와 없는 모델로 부르니 0.36초 만에 null(실패)이고, 시험 출력 전체의 `sk-or-v1-` 개수 0(임시 파일은 지움). 배포 앱(Vercel)의 실행 로그는 클로드가 열 수 없어 확인하지 않음.
- [ ] `qa-engineer`에게 허점을 찾게 하고, 지적마다 직접 요청으로 확인한다. 틀린 곳은 `CLAUDE.md` 3절대로 멈춘다
  - 진행(2026-12-09): 지적 7묶음. 5(a)는 `leaderboard.test.ts` 37~42행이 외부인 호출과 키 4개를 보므로 받지 않음. 5(c)~(g)는 시험을 보강함(`948c64d`). 7(a)는 공고 2.2절 5번이 제출 응답의 「지각」만 요구해 받지 않음. 1(승인과 자료 저장의 경합), 2(응시 시작과 승인 취소의 경합)는 재현하지 않았고 사용자에게 보고함. 3(외부인의 `setter_id` 읽기)은 해석이 필요해 사용자에게 물음.
  - 고침(사용자 결정 2026-12-09, 재현하지 않음): 지적 1, 2는 마이그레이션 `20261209204342_qz_contest_row_lock.sql`로 `qz_require_owner(…, true)`가 대회 행을 `for update`로, `qz_start_attempt`가 `for share`로 잠그고 시각을 `clock_timestamp()`로 봄. 지적 3은 `20261209204600_qz_anon_no_setter_id.sql`로 외부인의 `setter_id` 열 권한만 거둠.
  - 경합 재현(2026-12-09 22:10 사용자 결정): 재현하지 않음. 공개 키 요청은 요청 하나가 트랜잭션 하나라 잠금을 쥐고 기다리게 만들 수 없고, MCP로 두 SQL을 동시에 보내는 방법은 쓰지 않기로 함. 따라서 경합이 막혔는지는 확인하지 못함.
  - 확인(클로드): Supabase MCP로 외부인 `setter_id` 권한 false, `title` true, 로그인한 사용자 `setter_id` true, 함수 실행 권한 그대로. 출제자1로 정한 읽기 전용 호출에서 `qz_contest_source`, `qz_setter_questions`(3행), `qz_contest_attempts`(1행), 시작 전 대회의 `qz_require_owner(…, true)`가 오류 없이 끝남. `test:db:anon` 33건 통과(외부인 `setter_id` 읽기는 42501). 배포 앱 외부인 창에서 첫 화면 `contest-link` 82개(DB 82행), 로그인 칸 4개, 끝난 대회 화면 200과 순위표 「1, 응시자1, 4, 53」, 시작 전 대회 화면 200. 경합이 막혔는지는 재현하지 않아 확인하지 않음.
- 확인: TEST-PLAN의 줄마다 실행한 명령과 출력이 남음

### 작업 18: 채점용 계정 확인과 표지 점검

- [x] 사용자: 배포 앱에서 채점용 계정 5개(작업 0에서 만듦)로 각각 로그인해 본다. 역할 선택 화면이 나오지 않아야 한다
  - 결과(2026-12-09, 사용자 실행과 알림, 배포 `4a3d5b6`): 5개 계정 모두 역할 선택 화면 없이 로그인됨. 클로드는 화면을 보지 않았고, 사용자의 알림을 옮겨 적음. 같은 날 Playwright 창에서 클로드가 본 머리글은 「응시자2(응시자)」, 「출제자1(출제자)」.
- [x] Supabase MCP로 5개의 `qz_profiles` 행(표시 이름, 역할)이 공고 표와 같은지 조회한다
  - 결과(2026-12-09): Supabase MCP 조회에서 5개 모두 이메일, 표시 이름(출제자1, 출제자2, 응시자1, 응시자2, 응시자3), 역할(setter 2개, player 3개)이 공고 4.2절 1번 표와 같고, 가입 확인이 끝났으며 provider는 email.
- [x] 화면마다 2.6.11항 코드와 같은 논리로 표지를 점검한다(사용자 결정 2026-12-09: 권장 사항이므로 Playwright MCP로 점검). 처음 계획은 사용자가 크롬 콘솔에서 돌리는 것이었으나, 크롬 콘솔에서는 실행하지 않음. 역할 선택 화면은 점검하지 않음
  - 결과(2026-12-09 21:20~21:51, 배포 build-sha `4a3d5b6`, Playwright MCP의 `browser_evaluate`로 공고 코드의 ①, ② 줄을 그대로 계산): 모든 화면에서 「② 공고에 없는 이름」은 0개, 다만 주인 화면의 승인 취소 단추 `question-unapprove` 1개(공고 2.6.5항 「승인 취소 단추를 두면 다른 표지를 붙임」).
  - 외부인 첫 화면: `login-email`, `login-password`, `login-submit`, `login-github`, `contest-link` 89개(DB 89행, 시작 전 26, 진행 중 7, 끝남 56), `result`, `build-sha`, `submitter`(「4자리 숫자 이름」 형식). 끝난 대회: `leaderboard-row`, `rank`, `name`, `score`, `elapsed`(「1, 응시자1, 4, 53」, 숫자만).
  - 출제자1 첫 화면: `logout`, `contest-title`, `contest-starts`(`datetime-local`), `contest-ends`, `contest-save`, `contest-link` 89개. `2026-12-09T21:40`, `T21:46`을 넣어 개최하니 대회 화면에 「21:40」, 「21:46」(한국 시각)으로 보임.
  - 주인 대회 화면(시작 전): 문항 넣기 칸 11개, `source-text`, `source-save`, `ai-draft`, 초안마다 `question-approve`. 초안 6개 모두 본문 글과 승인 단추가 같은 카드에 있고 카드마다 본문 1개(12/04 보완 2.6.10항). 판단 기준 없는 최상급 초안 승인은 「막힘: 최상급 표현이 든 문항은 판단 기준을 적어야 합니다.」, 나머지 5개 승인 뒤 승인한 문항에는 승인 단추 없음. `start-attempt` 없음(2.1절).
  - 응시자2: 시작 전 응시는 「막힘: 아직 시작하지 않은 대회입니다.」, 승인 문항 1개 대회는 「막힘: 승인한 문항이 5~20개일 때만 응시할 수 있습니다.」. 응시 중 화면은 `attempt-question` 5개(한 화면, 「다음」 단추 없음), 문항마다 그 안에 `answer-choice` 4개, 문항과 선택지 순서가 넣은 순서와 다름, `submit-answers`. 새로 고침하면 `start-attempt` 없이 같은 순서로 이어짐. 다른 탭에 갔다 오니 「응시 화면을 1번 벗어났습니다. 이 횟수는 출제자에게 보입니다.」.
  - 제출함: `result` 「제출: 답안을 냈습니다.」, `my-answers` 안에 `my-score` 4와 `my-answer-row` 5개, `my-choice` 5개, 순위표 「1, 응시자2, 4, 51」. 공개 전에는 행 안에 정답, 오답, 맞음, 틀림, ✓ 글이 없고 `correct-choice` 0개(종료 뒤 21:46에도 같음).
  - 정답 공개 뒤(21:51:22, 종료 21:46 + 300초): 내 답안 행마다 `correct-choice`가 나오고 `my-choice`와 짝이 맞음(4문항 같음, 1문항 「2000년」과 정답 「2001년」), `my-score` 4. ② 0개.
  - 주인 화면(시작 뒤): `leave-count` 「1」(응시자2 행), 「응시 목록(1명)」. 자료 저장, 승인 취소를 누르면 「막힘: 시작 시각이 지난 대회는 고칠 수 없습니다.」(2.4절의 「누르면 막힘」).
  - 깃허브 로그인 단추: 외부인 창에서 누르니 github.com 인증 화면으로 가고, 돌아올 주소가 `https://afternoon-xi.vercel.app/auth/callback`임(로그인은 하지 않음).
  - 역할 고르기 화면(2026-12-09 22:11, 커밋 `529b0f4`): 프로필 없는 계정이 없어 배포 화면은 열지 못함(시험용 계정은 만들지 않음, DESIGN 8절). 공고 2.6절에는 이 화면 전용 표지가 없고, 2.6.9항의 `build-sha`, `submitter`는 모든 경로가 함께 쓰는 루트 레이아웃(`app/onboarding`에는 레이아웃 파일 없음)에서 나오며 위 화면들에서 모두 보임. 화면 본문인 `RoleForm`은 임시 Vitest 파일에서 `renderToStaticMarkup`으로 렌더링해 셈: ① `result`, ② 0개, 라디오 2개, 표시 이름 칸 있음(임시 파일은 지움).
- 확인: 점검 결과 캡처
- [x] 찾은 문제(2026-12-10, 배포 `21d376a`): 저장이 처리 중일 때 채운 칸이 처리가 끝나면 지워짐. Playwright로 결과를 기다리지 않고 문항 5개를 연달아 넣으니 3개만 저장됨(빠진 문항은 요청이 가지 않았고, 화면에는 앞 저장의 「저장했습니다.」가 남음). 개최(막힘 때), 자료, 시각 고치기, 문항 고치기도 처리 중에 넣은 값이 지워짐. 저장 1번에 3~5초 걸림
  - 고침: DESIGN 6.3. 처리가 끝났을 때 칸이 보낸 그대로일 때만 비움
  - 고친 뒤 로컬 시험(2026-12-10 11:40경, 앱 안 창, 출제자1): 결과를 기다리지 않고 문항 5개를 넣으니 5개 모두 저장됨(5번 모두 앞 저장이 처리 중일 때 채움, Supabase MCP로 5행). 처리 중에 넣은 값이 개최(막힘), 자료, 시각 고치기, 문항 고치기에서 모두 남고, 저장된 값은 보낸 값(시각 20:10, 고침1, 정답 4). 처리 중에 손대지 않은 개최 막힘은 예전처럼 칸이 비워짐, 성공은 대회 화면으로 이동. AI 초안 단추로 초안 3개가 생김
  - 고친 뒤 시험(커밋 `620cd6e`): 클로드가 단위 32건, 외부인 DB 33건, 타입 검사, `next build` 통과. 사용자 실행(터미널 출력을 읽음): `test:db` 99건 통과(11:48), `test:db:slow` 4건 통과(11:48~12:00)
  - 배포 뒤 시험(2026-12-10 12:02, build-sha `85d5bd0`, Playwright MCP, 출제자1): 같은 방식으로 결과를 기다리지 않고 문항 5개를 넣으니 5개 모두 저장됨. 5번 모두 앞 저장이 처리 중일 때 채움, 저장 1번에 약 6초. Supabase MCP로 5행 확인
- [x] 배포 판 `ef12900`에서 다시 점검(2026-12-10 12:23경(캡처에 보이는 시각 12:23:31, 12:23:55), Playwright MCP의 `browser_run_code_unsafe`로 위와 같은 표지 목록을 계산, `ok`는 화면에 있는 공고 표지, `bad`는 공고에 없는 이름)
  - 기록한 때: 2026-12-11에 캡처 3장(「Supabase MCP 등록 확인」 세션)을 보고 출력에 보이는 그대로 옮겨 적음. 이 시험의 도구 출력은 메시지 편집 때문에 그 세션을 내보낸 대화 기록에 없음. 이 기록을 빠뜨린 채 12-10 21:49에 「`ef12900`에서는 다시 열어 보지 않았다」고 보고했음(보고서 4장 사례 11)
  - 출제자1(머리글 「출제자1(출제자)로그아웃」), 출력의 `sha` 「ef12900」: 첫 화면 `ok` 9, `bad` 없음. 새 대회(시작 2026. 12. 10. 12:26, 종료 12:36)의 주인 화면은 빈 때 `ok` 17, `bad` 없음, 초안이 있을 때 `ok` 18, `bad` 없음
  - 승인 뒤(12:23:31): 「초안(0개)」, 「승인한 문항(5개)」, `result` 「저장: 문항을 승인했습니다.」, `ok` 17, `bad`는 `question-unapprove` 1개(공고 2.6.5항의 승인 취소 단추)
  - AI 초안(12:23:55): 「초안(0개)」에서 「초안(3개)」가 되고, `result` 「저장: 초안 3개를 만들었습니다.」
  - 외부인(`loggedIn` 0), `sha` 「ef12900」의 대회 화면: `ok`는 `result`, `leaderboard-row`, `rank`, `name`, `score`, `elapsed`, `build-sha`, `submitter`, `bad` 없음. 순위표 1행 「1, 응시자1, 4, 5」. 이 캡처에는 시각이 보이지 않음

### 작업 19: README, `db/schema.sql`, 서브에이전트와 스킬

- [x] `README.md`: 앱 주소, 역할마다 3줄 안팎의 쓰는 법, 접근 제한 방식 「2가지 방식을 함께 씀」, 더한 열(DESIGN 4.1), 문서 경로(4.2절 2번)
  - 결과(2026-12-09): `efa7a42`에 씀. 앱 주소, 출제자, 응시자, 외부인의 쓰는 법, 접근 제한 방식 「2가지 방식을 함께 씀」, 더한 열 표, 문서 경로, 로컬 시험 명령.
- [x] `db/schema.sql`: Supabase MCP로 테이블, 제약, 정책, 함수, 권한을 SQL로 내보낸다(2.7.2항). 앱 코드로 보므로 마감 전에 확정한다
  - 결과(2026-12-09): `efa7a42`에 씀. Supabase MCP의 카탈로그 조회로 내보냄. 함수 23개는 함수마다, 테이블과 정책은 묶어서 DB에서 낸 md5와 파일의 md5가 같음을 확인함. 마감 판에서 다시 내보내 같은 방법으로 맞대야 함(아직 하지 않음).
  - 다시 맞댐(2026-12-09 21:25, 커밋 `4a3d5b6`): Supabase MCP 조회와 파일이 모두 같음. 테이블 5개의 열(순서까지)과 제약 28개, RLS 5개, 정책 5개(글자까지), 표와 열 권한, 함수 23개의 정의 md5와 실행 권한. DB의 색인은 기본 키와 유일 제약뿐이고 트리거와 뷰는 0개. 마이그레이션 13개가 `supabase/migrations/` 파일 13개와 같음. 마감 판에서 한 번 더 맞대야 함.
- [x] `.claude/agents/`, `.claude/skills/`, `.claude/commands/`가 있는지 본다(3.2절 7번, 3.3절 3번)
  - 결과(2026-12-09): `git ls-files`에 서브에이전트 5개, 스킬 `qz-rule-test`, 커스텀 명령어 `secret-check`가 나옴.
- 확인: `git ls-files docs/PRD.md docs/DESIGN.md docs/PLAN.md docs/TEST-PLAN.md CLAUDE.md README.md db/schema.sql .claude` 출력에 모두 나옴

### 작업 20: 보고서

- [ ] `report/`에 PDF. 형식은 「보고서 작성 지침」(3.3절 1번)
- [ ] 넣을 것: 서브에이전트와 스킬 활용 원칙과 지적 수용 근거(3번), 대화 화면 3가지(4번), 실제와 다른 곳 사례마다 가, 나, 다(5번), ER 다이어그램(6번), 깃허브 로그인 과정과 화면(7번), 서론, 본문, 결론(8번), 표지에 학번과 성명

## 8. 대화 화면 캡처 시점(3.3절 4번)

| 화면 | 공고의 이름 | 언제 | 무엇이 보여야 하나 |
| --- | --- | --- | --- |
| A-0 | Supabase MCP로 테이블과 접근 설정을 확인 | 작업 2 끝(테이블만 만든 뒤) | `qz_` 테이블에 RLS가 꺼져 있고 `anon`, `authenticated`가 기본 권한을 모두 받은 조회 결과 |
| B | 클로드에게 시켜 Supabase MCP로 접근 설정을 바꿈 | 작업 3 앞부분 | `apply_migration` 호출과 성공 결과 |
| A | Supabase MCP로 테이블과 접근 설정을 확인 | 작업 3, B 바로 뒤 | RLS 켜짐, 열 권한, `pg_policies`의 정책. A-0과 나란히 두면 바뀐 것이 보임 |
| C-1 | Playwright MCP로 배포 앱의 기능을 시험 | 작업 10 | 1단계 흐름. 예비용 |
| C | Playwright MCP로 배포 앱의 기능을 시험 | 작업 16 | 기본 기능 8가지. 보고서에 넣을 주 화면 |

- 보고서에는 A(또는 A-0과 A), B, C를 넣는다. 캡처마다 세션 이름과 시각을 함께 적는다.
- 작업 11의 깃허브 로그인 설정 과정과 사용 화면(3.3절 7번)은 이 표와 별개로 찍는다.
- 2단계 이후에 접근 설정을 다시 바꾸면(함수 권한 등) 그때도 B와 같은 화면이 생긴다. 보고서에는 가장 잘 보이는 하나를 고른다.

## 9. 마감 점검(12/14)

- [ ] 마감 전 Supabase 프로젝트가 일시정지되지 않았는지 본다(1.1절)
- [ ] 모두 커밋, `git tag final`, `git push origin main --tags`(사용자 확인 뒤)
- [ ] `git clone . ../제출용` 뒤 `node_modules`, `.next`를 빼고 `.git`을 넣어 압축. `tar -tf ..\학번_저장소.zip | Select-String '.git/HEAD'`로 확인
- [ ] 코드를 만들거나 고친 세션을 모두 내보낸다. 고치지 않고, 저장소에 커밋하지 않는다(4.1절 6번)
- [ ] 마감 뒤: 저장소, Vercel, Supabase에서 아무것도 바꾸지 않는다. 12/15 08:00까지 저장소를 공개로 바꾼다. 채점 기간에 DB 상태를 본다

## 10. 리뷰 초점(시험이 있어도 다시 볼 것)

1. 채점 프로그램은 응시를 시작하고 300초가 지난 뒤 15초쯤 지나 제출한다. 제한 시간이 지난 응시 화면에 다시 들어와도 문항이 보이고 「지각」으로 접수되어야 한다(작업 8 느린 시험).
2. 시각 칸 두 형식을 Vercel(UTC)에서도 한국 시각으로 읽어야 한다(작업 4 `TZ=UTC`, 작업 10 배포 확인).
3. 응시 시작과 제출을 연타하거나 동시에 보내도 응시와 접수가 하나뿐이어야 한다(작업 8 `Promise.all`).
4. 근거 문장 비교에서 자료의 줄바꿈과 연속 공백을 한 칸으로 줄여야 한다(작업 7).
5. 주인 화면에 고치기 칸이 더해져도 같은 표지가 한 화면에 둘 생기면 안 된다(작업 13, 작업 18 표지 점검).

## 11. 결정 필요와 확인하지 않은 것

- 남은 결정 필요는 없다. 아래는 2026-12-06에 정한 것이다.
- 사용자 결정 1: 시험에 쓴 대회와 응시는 마감 전에 지우지 않는다(DESIGN 7절이 이 계획에서 정하기로 미룬 것). 까닭: 시험은 채점용 계정으로 하고, 공고가 「채점용 계정으로 미리 개최한 대회와 응시는 남아 있어도 됨」(4.2절 1번)이라 한다. 첫 화면 목록은 대회 수와 상관없이 모두 보여야 한다(2.6.1항 [12/04]).
- 사용자 결정 2: 「내 답안」은 2단계에 둔다(작업 12).
- 사용자 결정 3: 역할 선택의 성공 경로는 프로필 없는 이메일 계정을 만들지 않고, 깃허브 첫 로그인으로 확인한다(작업 11).
- 사용자 결정 4: 시험용 계정을 따로 만들지 않고 채점용 계정 5개로 시험한다. 채점용 계정은 작업 0에서 만든다.
- 확인하지 않음: Playwright MCP와 Context7 MCP의 등록 방법과 이 컴퓨터에서의 동작, `server-only` 설치 필요 여부, Vercel 함수의 최대 실행 시간, Next.js 16에서 `@supabase/ssr` 세션 갱신 파일의 이름(DESIGN 10절)
