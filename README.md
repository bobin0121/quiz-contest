<!-- 2026-12-09 19:54 KST -->
# 공정한 온라인 퀴즈 대회

출제자가 대회를 열고 문항을 넣어 승인하면, 응시자가 정해진 시각에 한 번 응시하고 순위표로 결과를 보는 웹 앱이다(기말 과제).

- 앱 주소: https://afternoon-xi.vercel.app
- 기술: Next.js 16(App Router), Supabase(로그인, DB), Vercel(배포), 오픈라우터(AI 문항 초안)

## 쓰는 법

**출제자**
1. 이메일과 비밀번호, 또는 깃허브로 로그인한다. 깃허브로 처음 로그인하면 역할 고르기 화면에서 출제자를 고른다.
2. 첫 화면에서 대회 이름과 시작, 종료 시각(한국 시각, 길이 6분~24시간)을 넣어 대회를 연다.
3. 대회 화면에 자료를 붙여 넣고 문항을 직접 넣거나 「AI 초안 만들기」로 초안을 받는다. 판단 기준, 근거 문장, 근거의 출처를 채워 승인한다(승인 문항 5~20개). 시작 뒤에는 응시 목록에서 응시자마다 화면을 벗어난 횟수를 본다.

**응시자**
1. 로그인한 뒤 첫 화면의 대회 목록에서 대회를 연다. 깃허브로 처음 로그인하면 응시자를 고른다.
2. 대회가 열려 있는 동안 「응시 시작」을 눌러 한 번만 응시한다. 제한 시간은 시작부터 5분이고, 문항과 선택지는 응시자마다 섞인다.
3. 답안을 내면 대회 화면의 「내 답안」에서 점수와 고른 답을 본다. 문항별 정답은 종료 시각 5분 뒤부터 보인다.

**외부인(로그인하지 않음)**
1. 첫 화면의 대회 목록에서 대회를 열면 순위표(순위, 이름, 점수, 걸린 시간)를 볼 수 있다. 문항과 응시는 로그인해야 한다.

## 접근 제한 방식

**2가지 방식을 함께 씀**(강의 7장 방식과 강의 8장 방식)

- 서버 코드(server action, `proxy.ts`)가 로그인, 역할, 주인 여부를 먼저 검사한다.
- DB가 다시 검사한다.
  - `anon`, `authenticated`에는 `qz_` 테이블의 쓰기 권한(insert, update, delete)이 없다. 모든 쓰기는 `security definer` DB 함수를 거친다.
  - 함수 안에서 `auth.uid()`로 사용자, 역할, 주인 여부, 시각을 다시 정한다. 브라우저가 보낸 사용자 번호, 역할, 점수, 시각은 받지 않는다.
  - 읽기는 RLS와 열 권한으로 줄인다. 예: 정답 열은 대회 주인만 읽고, 응시자의 정답은 정답 공개 시각 뒤에 함수로만 나간다.
- 자세한 것은 `docs/DESIGN.md` 2절과 4절에 있다.

## 바꾼 DB 구조

공고 2.7.3항의 테이블과 열은 이름을 그대로 두었다. 테이블을 나누거나 열을 옮기지 않았고, 아래 열만 더했다. 전체 정의는 `db/schema.sql`에 있다.

| 테이블 | 더한 열 | 쓰임 |
| --- | --- | --- |
| `qz_profiles` | `created_at` | 만든 시각 |
| `qz_contests` | `source_text`, `created_at` | 대회의 자료(AI 초안과 근거 문장 검사에 씀), 만든 시각 |
| `qz_questions` | `criterion`, `evidence`, `evidence_source`, `origin`, `created_at` | 판단 기준, 근거 문장, 근거의 출처, 직접 넣음과 AI 초안의 구분, 만든 시각 |
| `qz_attempts` | `leave_count`, `question_order` | 화면을 벗어난 횟수, 응시자마다 섞은 문항과 선택지의 순서 |

## 문서와 폴더

- 단계별 문서: `docs/PRD.md`, `docs/DESIGN.md`, `docs/PLAN.md`, `docs/TEST-PLAN.md`(공고 3.3절 2번의 기본 경로)
- DB 정의: `db/schema.sql`, 적용한 마이그레이션: `supabase/migrations/`
- 클로드 설정: `CLAUDE.md`, 서브에이전트 `.claude/agents/`, 스킬 `.claude/skills/`, 커스텀 명령어 `.claude/commands/`
- 시험: `tests/unit/`(단위), `tests/db/`(DB 직접 요청), `tests/console/`(배포 앱 콘솔용 직접 요청 코드, 실행하지 못해 `tests/db`로 대신함)

## 로컬에서 돌리기

`.env.example`의 변수 이름대로 `.env.local`을 만든다. 로그인 시험에는 채점용 계정 비밀번호 변수(`QZ_SETTER1_PASSWORD`, `QZ_SETTER2_PASSWORD`, `QZ_PLAYER1_PASSWORD`, `QZ_PLAYER2_PASSWORD`, `QZ_PLAYER3_PASSWORD`)도 넣는다. 값은 저장소에 적지 않는다.

```powershell
npm install
npm run dev
```

| 명령 | 하는 일 |
| --- | --- |
| `npm test` | 단위 시험 |
| `npm run test:db:anon` | 로그인하지 않은 직접 요청 시험 |
| `npm run test:db` | 채점용 계정으로 로그인한 직접 요청 시험 |
| `npx vitest run tests/db/<파일>.slow.test.ts` | 실제 시각을 기다리는 시험(파일마다 6~12분) |
