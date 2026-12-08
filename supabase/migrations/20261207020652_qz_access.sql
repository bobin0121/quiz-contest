-- 2026-12-07 02:06 KST
-- 작업 3: qz_ 테이블의 접근 설정(DESIGN 4.3의 1~4번, 4.4).
-- 쓰기 권한은 어떤 테이블에도 주지 않는다. 쓰기는 뒤 작업의 DB 함수(security definer)로만 한다.

-- 1. 모든 qz_ 테이블에 RLS를 켠다.
alter table public.qz_profiles  enable row level security;
alter table public.qz_contests  enable row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_attempts  enable row level security;
alter table public.qz_responses enable row level security;

-- 2. Supabase가 기본으로 준 권한을 모두 거둔다.
revoke all on table
  public.qz_profiles, public.qz_contests, public.qz_questions, public.qz_attempts, public.qz_responses
  from anon, authenticated;

-- 3. 읽기에 필요한 것만 열 이름을 적어 다시 준다(DESIGN 4.4).
--    qz_contests.source_text(자료, 4.6)와 qz_attempts.question_order(섞은 순서)는 주지 않는다.
grant select (id, setter_id, title, starts_at, ends_at) on public.qz_contests to anon, authenticated;
grant select (user_id, display_name, role) on public.qz_profiles to authenticated;
grant select (id, contest_id, player_id, started_at, submitted_at, score, leave_count)
  on public.qz_attempts to authenticated;
grant select on public.qz_questions to authenticated;
grant select (attempt_id, question_id, choice) on public.qz_responses to authenticated;

-- 4. 행을 거르는 읽기 정책. 쓰기 정책은 두지 않는다.
create policy qz_contests_select_all on public.qz_contests
  for select to anon, authenticated
  using (true);

create policy qz_profiles_select_own on public.qz_profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy qz_attempts_select_own on public.qz_attempts
  for select to authenticated
  using (player_id = (select auth.uid()));

-- 정답(correct_choice)이 든 행은 그 대회의 출제자에게만 나간다(DESIGN 5절).
create policy qz_questions_select_contest_owner on public.qz_questions
  for select to authenticated
  using (
    exists (
      select 1 from public.qz_contests c
      where c.id = qz_questions.contest_id and c.setter_id = (select auth.uid())
    )
  );

create policy qz_responses_select_own_attempt on public.qz_responses
  for select to authenticated
  using (
    exists (
      select 1 from public.qz_attempts a
      where a.id = qz_responses.attempt_id and a.player_id = (select auth.uid())
    )
  );
