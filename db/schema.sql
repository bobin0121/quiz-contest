-- 2026-12-09 19:58 KST
-- 공정한 온라인 퀴즈 대회의 DB 정의(공고 2.7.2항). Supabase MCP의 execute_sql로 카탈로그를 조회해 내보냈다.
-- 내보낸 것: qz_ 테이블, 제약, RLS 정책, 테이블과 열 권한, DB 함수, 함수 실행 권한.
-- 마감 판(태그 final)에서 다시 내보내 확정한다(PLAN 작업 19). 2026-12-09 20:50 qz_require_owner, qz_start_attempt, anon 열 권한을 다시 맞춤.
-- 적용한 순서대로의 변경 이력은 supabase/migrations/에 있다.

-- ===== 테이블과 제약 =====

create table public.qz_profiles (
  user_id uuid not null,
  display_name text not null,
  role text not null,
  created_at timestamp with time zone default now(),
  constraint qz_profiles_pkey PRIMARY KEY (user_id),
  constraint qz_profiles_display_name_check CHECK (((display_name = btrim(display_name)) AND ((char_length(display_name) >= 1) AND (char_length(display_name) <= 30)))),
  constraint qz_profiles_role_check CHECK ((role = ANY (ARRAY['setter'::text, 'player'::text]))),
  constraint qz_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table public.qz_contests (
  id uuid default gen_random_uuid() not null,
  setter_id uuid not null,
  title text not null,
  starts_at timestamp with time zone not null,
  ends_at timestamp with time zone not null,
  source_text text default ''::text not null,
  created_at timestamp with time zone default now(),
  constraint qz_contests_pkey PRIMARY KEY (id),
  constraint qz_contests_check CHECK ((((ends_at - starts_at) >= '00:06:00'::interval) AND ((ends_at - starts_at) <= '24:00:00'::interval))),
  constraint qz_contests_source_text_check CHECK ((char_length(source_text) <= 20000)),
  constraint qz_contests_title_check CHECK (((char_length(btrim(title)) >= 1) AND (char_length(title) <= 100))),
  constraint qz_contests_setter_id_fkey FOREIGN KEY (setter_id) REFERENCES qz_profiles(user_id)
);

create table public.qz_questions (
  id uuid default gen_random_uuid() not null,
  contest_id uuid not null,
  body text not null,
  choices text[] not null,
  correct_choice integer not null,
  approved boolean default false not null,
  criterion text default ''::text not null,
  evidence text default ''::text not null,
  evidence_source text default ''::text not null,
  origin text default 'manual'::text not null,
  created_at timestamp with time zone default now(),
  constraint qz_questions_pkey PRIMARY KEY (id),
  constraint qz_questions_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(body) <= 1000))),
  constraint qz_questions_choices_check CHECK (((array_ndims(choices) = 1) AND (array_lower(choices, 1) = 1) AND (array_length(choices, 1) = 4) AND ((COALESCE(char_length(choices[1]), 0) >= 1) AND (COALESCE(char_length(choices[1]), 0) <= 200)) AND ((COALESCE(char_length(choices[2]), 0) >= 1) AND (COALESCE(char_length(choices[2]), 0) <= 200)) AND ((COALESCE(char_length(choices[3]), 0) >= 1) AND (COALESCE(char_length(choices[3]), 0) <= 200)) AND ((COALESCE(char_length(choices[4]), 0) >= 1) AND (COALESCE(char_length(choices[4]), 0) <= 200)))),
  constraint qz_questions_correct_choice_check CHECK (((correct_choice >= 1) AND (correct_choice <= 4))),
  constraint qz_questions_criterion_check CHECK ((char_length(criterion) <= 500)),
  constraint qz_questions_evidence_check CHECK ((char_length(evidence) <= 1000)),
  constraint qz_questions_evidence_source_check CHECK ((char_length(evidence_source) <= 200)),
  constraint qz_questions_origin_check CHECK ((origin = ANY (ARRAY['manual'::text, 'ai'::text]))),
  constraint qz_questions_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id) ON DELETE CASCADE
);

create table public.qz_attempts (
  id uuid default gen_random_uuid() not null,
  contest_id uuid not null,
  player_id uuid not null,
  started_at timestamp with time zone default now() not null,
  submitted_at timestamp with time zone,
  score integer,
  leave_count integer default 0 not null,
  question_order jsonb not null,
  constraint qz_attempts_pkey PRIMARY KEY (id),
  constraint qz_attempts_contest_id_player_id_key UNIQUE (contest_id, player_id),
  constraint qz_attempts_leave_count_check CHECK ((leave_count >= 0)),
  constraint qz_attempts_score_check CHECK ((score >= 0)),
  constraint qz_attempts_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id),
  constraint qz_attempts_player_id_fkey FOREIGN KEY (player_id) REFERENCES qz_profiles(user_id)
);

create table public.qz_responses (
  attempt_id uuid not null,
  question_id uuid not null,
  choice integer not null,
  constraint qz_responses_pkey PRIMARY KEY (attempt_id, question_id),
  constraint qz_responses_choice_check CHECK (((choice >= 1) AND (choice <= 4))),
  constraint qz_responses_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES qz_attempts(id) ON DELETE CASCADE,
  constraint qz_responses_question_id_fkey FOREIGN KEY (question_id) REFERENCES qz_questions(id)
);

-- ===== RLS와 정책(읽기만 정책으로 연다. 쓰기는 아래 함수만 한다) =====

alter table public.qz_attempts enable row level security;
alter table public.qz_contests enable row level security;
alter table public.qz_profiles enable row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_responses enable row level security;

create policy qz_attempts_select_own on public.qz_attempts as PERMISSIVE for SELECT to authenticated
  using ((player_id = ( SELECT auth.uid() AS uid)));

create policy qz_contests_select_all on public.qz_contests as PERMISSIVE for SELECT to anon, authenticated
  using (true);

create policy qz_profiles_select_own on public.qz_profiles as PERMISSIVE for SELECT to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));

create policy qz_questions_select_contest_owner on public.qz_questions as PERMISSIVE for SELECT to authenticated
  using ((EXISTS ( SELECT 1
   FROM qz_contests c
  WHERE ((c.id = qz_questions.contest_id) AND (c.setter_id = ( SELECT auth.uid() AS uid))))));

create policy qz_responses_select_own_attempt on public.qz_responses as PERMISSIVE for SELECT to authenticated
  using ((EXISTS ( SELECT 1
   FROM qz_attempts a
  WHERE ((a.id = qz_responses.attempt_id) AND (a.player_id = ( SELECT auth.uid() AS uid))))));

-- ===== 테이블과 열 권한 =====
-- Supabase는 새 테이블에 anon, authenticated의 모든 권한을 주므로 먼저 거둔다.
-- 지금 남은 권한은 아래 grant뿐이다(insert, update, delete는 어느 역할에도 없다).

revoke all on public.qz_profiles, public.qz_contests, public.qz_questions, public.qz_attempts, public.qz_responses from anon, authenticated;

grant SELECT (ends_at, id, starts_at, title) on public.qz_contests to anon;
grant SELECT (ends_at, id, setter_id, starts_at, title) on public.qz_contests to authenticated;
grant SELECT (display_name, role, user_id) on public.qz_profiles to authenticated;
grant SELECT on public.qz_questions to authenticated;
grant SELECT (contest_id, id, leave_count, player_id, score, started_at, submitted_at) on public.qz_attempts to authenticated;
grant SELECT (attempt_id, choice, question_id) on public.qz_responses to authenticated;

-- ===== DB 함수 =====

CREATE OR REPLACE FUNCTION public.qz_approve_question(p_question uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q        public.qz_questions%rowtype;
  v_source text;
  v_c      text;
begin
  if auth.uid() is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  select * into q from public.qz_questions where id = p_question for update;
  if not found then
    raise exception 'QZ_BLOCKED: 없는 문항입니다.';
  end if;
  perform public.qz_require_owner(q.contest_id, true);
  if q.approved then
    raise exception 'QZ_BLOCKED: 이미 승인한 문항입니다.';
  end if;

  if concat_ws(' ', q.body, q.choices[1], q.choices[2], q.choices[3], q.choices[4])
       ~ '(가장|최초|최고|제일|최대|최소)'
     and public.qz_squeeze(q.criterion) = '' then
    raise exception 'QZ_BLOCKED: 최상급 표현이 든 문항은 판단 기준을 적어야 합니다.';
  end if;

  select source_text into v_source from public.qz_contests where id = q.contest_id;
  if public.qz_squeeze(v_source) = '' then
    raise exception 'QZ_BLOCKED: 대회의 자료가 비어 있습니다.';
  end if;
  if public.qz_squeeze(q.evidence) = '' then
    raise exception 'QZ_BLOCKED: 근거 문장을 적어야 합니다.';
  end if;
  if strpos(public.qz_squeeze(v_source), public.qz_squeeze(q.evidence)) = 0 then
    raise exception 'QZ_BLOCKED: 근거 문장이 자료에 없습니다.';
  end if;

  if public.qz_squeeze(q.evidence_source) = '' then
    raise exception 'QZ_BLOCKED: 근거의 출처를 적어야 합니다.';
  end if;

  foreach v_c in array q.choices loop
    if public.qz_squeeze(v_c) = '' then
      raise exception 'QZ_BLOCKED: 빈 선택지가 있습니다.';
    end if;
  end loop;
  if (select count(distinct public.qz_squeeze(c)) from unnest(q.choices) as c) <> 4 then
    raise exception 'QZ_BLOCKED: 선택지 4개는 서로 달라야 합니다.';
  end if;

  update public.qz_questions set approved = true where id = p_question;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_attempt_questions(p_contest uuid)
 RETURNS TABLE(seq integer, question_id uuid, body text, choices jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid   uuid := auth.uid();
  v_order jsonb;
begin
  if v_uid is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  select a.question_order into v_order
  from public.qz_attempts a
  where a.contest_id = p_contest and a.player_id = v_uid and a.submitted_at is null;
  if not found then
    raise exception 'QZ_BLOCKED: 풀고 있는 응시가 없습니다.';
  end if;

  return query
    select o.ord::int,
           q.id,
           q.body,
           (select jsonb_agg(jsonb_build_object('n', c.n::int, 'text', q.choices[c.n::int]) order by c.k)
              from jsonb_array_elements_text(o.item -> 'c') with ordinality as c(n, k))
    from jsonb_array_elements(v_order) with ordinality as o(item, ord)
    join public.qz_questions q on q.id = (o.item ->> 'q')::uuid
    order by o.ord;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_check_question_format(p_body text, p_choices text[], p_correct integer, p_criterion text, p_evidence text, p_evidence_source text)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_i int;
begin
  if public.qz_squeeze(p_body) = '' or char_length(p_body) > 1000 then
    raise exception 'QZ_BLOCKED: 본문은 1~1,000자로 적어 주세요.';
  end if;
  if p_choices is null or array_ndims(p_choices) <> 1 or array_lower(p_choices, 1) <> 1
     or array_length(p_choices, 1) <> 4 then
    raise exception 'QZ_BLOCKED: 선택지는 4개여야 합니다.';
  end if;
  for v_i in 1..4 loop
    if coalesce(char_length(p_choices[v_i]), 0) not between 1 and 200 then
      raise exception 'QZ_BLOCKED: 선택지는 각각 1~200자로 적어 주세요.';
    end if;
  end loop;
  if p_correct is null or p_correct not between 1 and 4 then
    raise exception 'QZ_BLOCKED: 정답은 선택지 번호 1~4 가운데 하나여야 합니다.';
  end if;
  if char_length(coalesce(p_criterion, '')) > 500 then
    raise exception 'QZ_BLOCKED: 판단 기준은 500자 이하로 적어 주세요.';
  end if;
  if char_length(coalesce(p_evidence, '')) > 1000 then
    raise exception 'QZ_BLOCKED: 근거 문장은 1,000자 이하로 적어 주세요.';
  end if;
  if char_length(coalesce(p_evidence_source, '')) > 200 then
    raise exception 'QZ_BLOCKED: 근거의 출처는 200자 이하로 적어 주세요.';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_choose_role(p_role text, p_display_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid  uuid := auth.uid();
  v_name text := btrim(coalesce(p_display_name, ''));
begin
  if v_uid is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  if p_role is null or p_role not in ('setter', 'player') then
    raise exception 'QZ_BLOCKED: 역할은 출제자와 응시자 가운데 하나여야 합니다.';
  end if;
  if char_length(v_name) not between 1 and 30 then
    raise exception 'QZ_BLOCKED: 표시 이름은 1~30자로 적어 주세요.';
  end if;
  begin
    insert into public.qz_profiles (user_id, display_name, role) values (v_uid, v_name, p_role);
  exception when unique_violation then
    raise exception 'QZ_BLOCKED: 이미 역할을 골랐습니다. 역할은 바꿀 수 없습니다.';
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_contest_attempts(p_contest uuid)
 RETURNS TABLE(display_name text, status text, started_at timestamp with time zone, leave_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.qz_require_owner(p_contest, false);
  return query
    select p.display_name,
           case
             when a.submitted_at is null then 'attempting'
             when a.submitted_at - a.started_at > interval '300 seconds' then 'late'
             else 'submitted'
           end,
           a.started_at,
           a.leave_count
    from public.qz_attempts a
    join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest
    order by a.started_at;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_contest_source(p_contest uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.qz_require_owner(p_contest, false);
  return (select source_text from public.qz_contests where id = p_contest);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_create_contest(p_title text, p_starts timestamp with time zone, p_ends timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  if not exists (select 1 from public.qz_profiles where user_id = v_uid and role = 'setter') then
    raise exception 'QZ_BLOCKED: 출제자만 대회를 열 수 있습니다.';
  end if;
  if p_title is null or char_length(btrim(p_title)) < 1 or char_length(p_title) > 100 then
    raise exception 'QZ_BLOCKED: 대회 이름은 1~100자로 적어 주세요.';
  end if;
  if p_starts is null or p_ends is null then
    raise exception 'QZ_BLOCKED: 시작 시각과 종료 시각을 넣어 주세요.';
  end if;
  if p_starts < now() then
    raise exception 'QZ_BLOCKED: 시작 시각은 지금 이후여야 합니다.';
  end if;
  if p_ends - p_starts not between interval '6 minutes' and interval '24 hours' then
    raise exception 'QZ_BLOCKED: 대회 길이는 6분 이상 24시간 이하여야 합니다.';
  end if;

  insert into public.qz_contests (setter_id, title, starts_at, ends_at)
  values (v_uid, p_title, p_starts, p_ends)
  returning id into v_id;
  return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_delete_question(p_question uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.qz_lock_own_question(p_question);
  delete from public.qz_questions where id = p_question;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_leaderboard(p_contest uuid)
 RETURNS TABLE(rank integer, display_name text, score integer, elapsed integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.rnk, t.display_name, t.score, t.elapsed
  from (
    select (rank() over (order by s.score desc, s.elapsed asc))::int as rnk,
           s.display_name,
           s.score,
           s.elapsed,
           s.submitted_at
    from (
      select p.display_name,
             a.score,
             floor(extract(epoch from (a.submitted_at - a.started_at)))::int as elapsed,
             a.submitted_at
      from public.qz_attempts a
      join public.qz_profiles p on p.user_id = a.player_id
      where a.contest_id = p_contest
        and a.submitted_at is not null
        and a.submitted_at - a.started_at <= interval '300 seconds'
    ) s
  ) t
  order by t.rnk, t.submitted_at;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_lock_own_question(p_question uuid)
 RETURNS qz_questions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.qz_questions%rowtype;
begin
  if auth.uid() is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  select * into q from public.qz_questions where id = p_question for update;
  if not found then
    raise exception 'QZ_BLOCKED: 없는 문항입니다.';
  end if;
  perform public.qz_require_owner(q.contest_id, true);
  return q;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_my_answers(p_contest uuid)
 RETURNS TABLE(seq integer, body text, choices jsonb, my_choice integer, correct_choice integer, score integer, late boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid     uuid := auth.uid();
  v_ends    timestamptz;
  v_attempt public.qz_attempts%rowtype;
  v_reveal  boolean;
begin
  if v_uid is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  select ends_at into v_ends from public.qz_contests where id = p_contest;
  if not found then
    raise exception 'QZ_BLOCKED: 없는 대회입니다.';
  end if;
  select * into v_attempt
  from public.qz_attempts a
  where a.contest_id = p_contest and a.player_id = v_uid and a.submitted_at is not null;
  if not found then
    return;  -- 응시하지 않았거나 내지 않았으면 빈 결과
  end if;
  v_reveal := now() >= v_ends + interval '300 seconds';

  return query
    select o.ord::int,
           q.body,
           (select jsonb_agg(jsonb_build_object('n', c.n::int, 'text', q.choices[c.n::int]) order by c.k)
              from jsonb_array_elements_text(o.item -> 'c') with ordinality as c(n, k)),
           r.choice,
           case when v_reveal then q.correct_choice else null end,
           v_attempt.score,
           v_attempt.submitted_at - v_attempt.started_at > interval '300 seconds'
    from jsonb_array_elements(v_attempt.question_order) with ordinality as o(item, ord)
    join public.qz_questions q on q.id = (o.item ->> 'q')::uuid
    left join public.qz_responses r on r.attempt_id = v_attempt.id and r.question_id = q.id
    order by o.ord;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_my_contest_state(p_contest uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid       uuid := auth.uid();
  v_setter    uuid;
  v_submitted timestamptz;
begin
  if v_uid is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  select setter_id into v_setter from public.qz_contests where id = p_contest;
  if not found then
    raise exception 'QZ_BLOCKED: 없는 대회입니다.';
  end if;
  if v_setter = v_uid then
    return 'owner';
  end if;
  if not exists (select 1 from public.qz_profiles where user_id = v_uid) then
    return 'outsider';
  end if;
  select submitted_at into v_submitted
  from public.qz_attempts where contest_id = p_contest and player_id = v_uid;
  if not found then
    return 'ready';
  end if;
  if v_submitted is null then
    return 'attempting';
  end if;
  return 'submitted';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_record_leave(p_contest uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid   uuid := auth.uid();
  v_count int;
begin
  if v_uid is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  update public.qz_attempts
     set leave_count = leave_count + 1
   where contest_id = p_contest and player_id = v_uid and submitted_at is null
  returning leave_count into v_count;
  if not found then
    raise exception 'QZ_BLOCKED: 풀고 있는 응시가 없습니다.';
  end if;
  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_require_owner(p_contest uuid, p_before_start boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid    uuid := auth.uid();
  v_setter uuid;
  v_starts timestamptz;
begin
  if v_uid is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  if p_before_start then
    select setter_id, starts_at into v_setter, v_starts from public.qz_contests where id = p_contest for update;
  else
    select setter_id, starts_at into v_setter, v_starts from public.qz_contests where id = p_contest;
  end if;
  if not found then
    raise exception 'QZ_BLOCKED: 없는 대회입니다.';
  end if;
  if v_setter <> v_uid then
    raise exception 'QZ_BLOCKED: 자기가 만든 대회만 고칠 수 있습니다.';
  end if;
  if p_before_start and clock_timestamp() >= v_starts then
    raise exception 'QZ_BLOCKED: 시작 시각이 지난 대회는 고칠 수 없습니다.';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_save_question(p_contest uuid, p_body text, p_choices text[], p_correct integer, p_criterion text, p_evidence text, p_evidence_source text, p_origin text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
  v_i  int;
begin
  perform public.qz_require_owner(p_contest, true);
  if public.qz_squeeze(p_body) = '' or char_length(p_body) > 1000 then
    raise exception 'QZ_BLOCKED: 본문은 1~1,000자로 적어 주세요.';
  end if;
  if p_choices is null or array_ndims(p_choices) <> 1 or array_lower(p_choices, 1) <> 1
     or array_length(p_choices, 1) <> 4 then
    raise exception 'QZ_BLOCKED: 선택지는 4개여야 합니다.';
  end if;
  for v_i in 1..4 loop
    if coalesce(char_length(p_choices[v_i]), 0) not between 1 and 200 then
      raise exception 'QZ_BLOCKED: 선택지는 각각 1~200자로 적어 주세요.';
    end if;
  end loop;
  if p_correct is null or p_correct not between 1 and 4 then
    raise exception 'QZ_BLOCKED: 정답은 선택지 번호 1~4 가운데 하나여야 합니다.';
  end if;
  if char_length(coalesce(p_criterion, '')) > 500 then
    raise exception 'QZ_BLOCKED: 판단 기준은 500자 이하로 적어 주세요.';
  end if;
  if char_length(coalesce(p_evidence, '')) > 1000 then
    raise exception 'QZ_BLOCKED: 근거 문장은 1,000자 이하로 적어 주세요.';
  end if;
  if char_length(coalesce(p_evidence_source, '')) > 200 then
    raise exception 'QZ_BLOCKED: 근거의 출처는 200자 이하로 적어 주세요.';
  end if;
  if p_origin is null or p_origin not in ('manual', 'ai') then
    raise exception 'QZ_BLOCKED: 문항의 출처 구분이 맞지 않습니다.';
  end if;

  insert into public.qz_questions
    (contest_id, body, choices, correct_choice, approved, criterion, evidence, evidence_source, origin)
  values
    (p_contest, p_body, p_choices, p_correct, false,
     coalesce(p_criterion, ''), coalesce(p_evidence, ''), coalesce(p_evidence_source, ''), p_origin)
  returning id into v_id;
  return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_save_source(p_contest uuid, p_text text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.qz_require_owner(p_contest, true);
  if public.qz_squeeze(p_text) = '' then
    raise exception 'QZ_BLOCKED: 자료가 비어 있습니다.';
  end if;
  if char_length(p_text) > 20000 then
    raise exception 'QZ_BLOCKED: 자료는 20,000자 이하로 넣어 주세요.';
  end if;
  if exists (
    select 1 from public.qz_questions q
    where q.contest_id = p_contest
      and q.approved
      and strpos(public.qz_squeeze(p_text), public.qz_squeeze(q.evidence)) = 0
  ) then
    raise exception 'QZ_BLOCKED: 승인한 문항의 근거 문장이 새 자료에 없습니다.';
  end if;
  update public.qz_contests set source_text = p_text where id = p_contest;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_setter_questions(p_contest uuid)
 RETURNS TABLE(id uuid, body text, choices text[], correct_choice integer, approved boolean, criterion text, evidence text, evidence_source text, origin text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.qz_require_owner(p_contest, false);
  return query
    select q.id, q.body, q.choices, q.correct_choice, q.approved, q.criterion, q.evidence, q.evidence_source, q.origin
    from public.qz_questions q
    where q.contest_id = p_contest
    order by q.created_at, q.id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_squeeze(p_text text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
$function$
;

CREATE OR REPLACE FUNCTION public.qz_start_attempt(p_contest uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid    uuid := auth.uid();
  v_starts timestamptz;
  v_ends   timestamptz;
  v_count  int;
  v_order  jsonb := '[]'::jsonb;
  v_q      uuid;
begin
  if v_uid is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  if not exists (select 1 from public.qz_profiles where user_id = v_uid and role = 'player') then
    raise exception 'QZ_BLOCKED: 응시자만 응시할 수 있습니다.';
  end if;
  -- 주인의 승인, 승인 취소, 삭제(대회 행 for update)와 겹치지 않게 대회 행을 잠근다.
  -- for share라서 여러 응시자의 시작은 서로 기다리지 않는다.
  select starts_at, ends_at into v_starts, v_ends from public.qz_contests where id = p_contest for share;
  if not found then
    raise exception 'QZ_BLOCKED: 없는 대회입니다.';
  end if;
  if clock_timestamp() < v_starts then
    raise exception 'QZ_BLOCKED: 아직 시작하지 않은 대회입니다.';
  end if;
  if clock_timestamp() >= v_ends then
    raise exception 'QZ_BLOCKED: 끝난 대회입니다.';
  end if;
  select count(*) into v_count from public.qz_questions where contest_id = p_contest and approved;
  if v_count not between 5 and 20 then
    raise exception 'QZ_BLOCKED: 승인한 문항이 5~20개일 때만 응시할 수 있습니다.';
  end if;
  if exists (select 1 from public.qz_attempts where contest_id = p_contest and player_id = v_uid) then
    raise exception 'QZ_BLOCKED: 이미 응시한 대회입니다.';
  end if;

  for v_q in
    select id from public.qz_questions where contest_id = p_contest and approved order by random()
  loop
    v_order := v_order || jsonb_build_array(jsonb_build_object(
      'q', v_q,
      'c', (select jsonb_agg(n order by random()) from generate_series(1, 4) as n)
    ));
  end loop;

  begin
    insert into public.qz_attempts (contest_id, player_id, question_order)
    values (p_contest, v_uid, v_order);
  exception when unique_violation then
    raise exception 'QZ_BLOCKED: 이미 응시한 대회입니다.';
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_submit_attempt(p_contest uuid, p_answers jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid     uuid := auth.uid();
  v_attempt uuid;
  v_started timestamptz;
  v_order   jsonb;
  v_late    boolean;
  v_score   int;
  v_answers jsonb := coalesce(p_answers, '[]'::jsonb);
  v_item    jsonb;
  v_seen    text[] := '{}';
begin
  if v_uid is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;

  update public.qz_attempts
     set submitted_at = now()
   where contest_id = p_contest and player_id = v_uid and submitted_at is null
  returning id, started_at, question_order into v_attempt, v_started, v_order;
  if not found then
    if exists (select 1 from public.qz_attempts where contest_id = p_contest and player_id = v_uid) then
      raise exception 'QZ_BLOCKED: 이미 냈음';
    end if;
    raise exception 'QZ_BLOCKED: 응시하지 않은 대회입니다.';
  end if;

  if jsonb_typeof(v_answers) <> 'array' then
    raise exception 'QZ_BLOCKED: 답안의 형식이 맞지 않습니다.';
  end if;
  for v_item in select * from jsonb_array_elements(v_answers) loop
    if coalesce(jsonb_typeof(v_item), '') <> 'object'
       or coalesce(jsonb_typeof(v_item -> 'q'), '') <> 'string'
       or coalesce(jsonb_typeof(v_item -> 'c'), '') <> 'number'
       or (v_item ->> 'c') not in ('1', '2', '3', '4') then
      raise exception 'QZ_BLOCKED: 답안의 형식이 맞지 않습니다.';
    end if;
    if not exists (select 1 from jsonb_array_elements(v_order) o where o ->> 'q' = v_item ->> 'q') then
      raise exception 'QZ_BLOCKED: 이 응시에 없는 문항입니다.';
    end if;
    if (v_item ->> 'q') = any (v_seen) then
      raise exception 'QZ_BLOCKED: 같은 문항의 답이 두 번 있습니다.';
    end if;
    v_seen := v_seen || (v_item ->> 'q');
  end loop;

  insert into public.qz_responses (attempt_id, question_id, choice)
  select v_attempt, (e ->> 'q')::uuid, (e ->> 'c')::int
  from jsonb_array_elements(v_answers) e;

  v_late := now() - v_started > interval '300 seconds';
  if v_late then
    v_score := 0;
  else
    select count(*) into v_score
    from public.qz_responses r
    join public.qz_questions q on q.id = r.question_id
    where r.attempt_id = v_attempt and r.choice = q.correct_choice;
  end if;
  update public.qz_attempts set score = v_score where id = v_attempt;

  return case when v_late then 'late' else 'submitted' end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_unapprove_question(p_question uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.qz_questions%rowtype;
begin
  q := public.qz_lock_own_question(p_question);
  if not q.approved then
    raise exception 'QZ_BLOCKED: 승인하지 않은 문항입니다.';
  end if;
  update public.qz_questions set approved = false where id = p_question;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_update_contest_times(p_contest uuid, p_starts timestamp with time zone, p_ends timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    raise exception 'QZ_BLOCKED: 로그인하지 않았습니다.';
  end if;
  perform 1 from public.qz_contests where id = p_contest for update;
  perform public.qz_require_owner(p_contest, true);
  if p_starts is null or p_ends is null then
    raise exception 'QZ_BLOCKED: 시작 시각과 종료 시각을 넣어 주세요.';
  end if;
  if p_starts < now() then
    raise exception 'QZ_BLOCKED: 시작 시각은 지금 이후여야 합니다.';
  end if;
  if p_ends - p_starts not between interval '6 minutes' and interval '24 hours' then
    raise exception 'QZ_BLOCKED: 대회 길이는 6분 이상 24시간 이하여야 합니다.';
  end if;
  update public.qz_contests set starts_at = p_starts, ends_at = p_ends where id = p_contest;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.qz_update_question(p_question uuid, p_body text, p_choices text[], p_correct integer, p_criterion text, p_evidence text, p_evidence_source text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.qz_questions%rowtype;
begin
  q := public.qz_lock_own_question(p_question);
  if q.approved then
    raise exception 'QZ_BLOCKED: 승인한 문항은 고칠 수 없습니다. 승인을 취소한 뒤 고쳐 주세요.';
  end if;
  perform public.qz_check_question_format(p_body, p_choices, p_correct, p_criterion, p_evidence, p_evidence_source);
  update public.qz_questions
     set body = p_body,
         choices = p_choices,
         correct_choice = p_correct,
         criterion = coalesce(p_criterion, ''),
         evidence = coalesce(p_evidence, ''),
         evidence_source = coalesce(p_evidence_source, '')
   where id = p_question;
end;
$function$
;

-- ===== 함수 실행 권한 =====
-- 함수는 만들면 PUBLIC에 실행 권한이 가므로 모두 거두고 필요한 역할에만 준다.
-- 외부인(anon)은 순위표만 부른다. 내부 도우미 4개(qz_check_question_format, qz_lock_own_question,
-- qz_require_owner, qz_squeeze)는 어느 역할에도 주지 않는다.

revoke all on function public.qz_approve_question(uuid) from public, anon, authenticated;
revoke all on function public.qz_attempt_questions(uuid) from public, anon, authenticated;
revoke all on function public.qz_check_question_format(text, text[], integer, text, text, text) from public, anon, authenticated;
revoke all on function public.qz_choose_role(text, text) from public, anon, authenticated;
revoke all on function public.qz_contest_attempts(uuid) from public, anon, authenticated;
revoke all on function public.qz_contest_source(uuid) from public, anon, authenticated;
revoke all on function public.qz_create_contest(text, timestamp with time zone, timestamp with time zone) from public, anon, authenticated;
revoke all on function public.qz_delete_question(uuid) from public, anon, authenticated;
revoke all on function public.qz_leaderboard(uuid) from public, anon, authenticated;
revoke all on function public.qz_lock_own_question(uuid) from public, anon, authenticated;
revoke all on function public.qz_my_answers(uuid) from public, anon, authenticated;
revoke all on function public.qz_my_contest_state(uuid) from public, anon, authenticated;
revoke all on function public.qz_record_leave(uuid) from public, anon, authenticated;
revoke all on function public.qz_require_owner(uuid, boolean) from public, anon, authenticated;
revoke all on function public.qz_save_question(uuid, text, text[], integer, text, text, text, text) from public, anon, authenticated;
revoke all on function public.qz_save_source(uuid, text) from public, anon, authenticated;
revoke all on function public.qz_setter_questions(uuid) from public, anon, authenticated;
revoke all on function public.qz_squeeze(text) from public, anon, authenticated;
revoke all on function public.qz_start_attempt(uuid) from public, anon, authenticated;
revoke all on function public.qz_submit_attempt(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.qz_unapprove_question(uuid) from public, anon, authenticated;
revoke all on function public.qz_update_contest_times(uuid, timestamp with time zone, timestamp with time zone) from public, anon, authenticated;
revoke all on function public.qz_update_question(uuid, text, text[], integer, text, text, text) from public, anon, authenticated;

grant execute on function public.qz_leaderboard(uuid) to anon, authenticated;
grant execute on function public.qz_approve_question(uuid) to authenticated;
grant execute on function public.qz_attempt_questions(uuid) to authenticated;
grant execute on function public.qz_choose_role(text, text) to authenticated;
grant execute on function public.qz_contest_attempts(uuid) to authenticated;
grant execute on function public.qz_contest_source(uuid) to authenticated;
grant execute on function public.qz_create_contest(text, timestamp with time zone, timestamp with time zone) to authenticated;
grant execute on function public.qz_delete_question(uuid) to authenticated;
grant execute on function public.qz_my_answers(uuid) to authenticated;
grant execute on function public.qz_my_contest_state(uuid) to authenticated;
grant execute on function public.qz_record_leave(uuid) to authenticated;
grant execute on function public.qz_save_question(uuid, text, text[], integer, text, text, text, text) to authenticated;
grant execute on function public.qz_save_source(uuid, text) to authenticated;
grant execute on function public.qz_setter_questions(uuid) to authenticated;
grant execute on function public.qz_start_attempt(uuid) to authenticated;
grant execute on function public.qz_submit_attempt(uuid, jsonb) to authenticated;
grant execute on function public.qz_unapprove_question(uuid) to authenticated;
grant execute on function public.qz_update_contest_times(uuid, timestamp with time zone, timestamp with time zone) to authenticated;
grant execute on function public.qz_update_question(uuid, text, text[], integer, text, text, text) to authenticated;
