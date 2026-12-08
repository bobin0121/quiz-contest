-- 2026-12-08 15:37 KST
-- 작업 8: 응시 시작, 응시 문항, 제출 함수(DESIGN 4.5).
-- 시각은 모두 DB의 now()로 정한다(2.2절 5번 「시간은 서버 시각을 기준으로 함」).

create function public.qz_start_attempt(p_contest uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
  select starts_at, ends_at into v_starts, v_ends from public.qz_contests where id = p_contest;
  if not found then
    raise exception 'QZ_BLOCKED: 없는 대회입니다.';
  end if;
  if now() < v_starts then
    raise exception 'QZ_BLOCKED: 아직 시작하지 않은 대회입니다.';
  end if;
  if now() >= v_ends then
    raise exception 'QZ_BLOCKED: 끝난 대회입니다.';
  end if;
  select count(*) into v_count from public.qz_questions where contest_id = p_contest and approved;
  if v_count not between 5 and 20 then
    raise exception 'QZ_BLOCKED: 승인한 문항이 5~20개일 때만 응시할 수 있습니다.';
  end if;
  if exists (select 1 from public.qz_attempts where contest_id = p_contest and player_id = v_uid) then
    raise exception 'QZ_BLOCKED: 이미 응시한 대회입니다.';
  end if;

  -- 문항 순서와 문항마다 선택지 순서를 섞는다(2.2절 7번). c는 보이는 순서대로 적은 섞기 전 번호다.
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
$$;

-- 자기 응시가 미제출일 때만 문항을 보이는 순서대로 돌려준다. 정답은 담지 않는다.
-- 제한 시간이 지나도 미제출이면 돌려준다(2.2절 5번 [12/04]).
create function public.qz_attempt_questions(p_contest uuid)
returns table (seq int, question_id uuid, body text, choices jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- 제출. 응시 행을 한 번에 잡아 두 번 내도 한 번만 접수한다. 점수는 DB의 정답으로 센다(2.2절 4~6번).
create function public.qz_submit_attempt(p_contest uuid, p_answers jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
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

  -- 답안 검사. 어긋나면 예외로 위의 update까지 함께 되돌린다.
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
$$;

revoke execute on function public.qz_start_attempt(uuid) from public, anon, authenticated;
revoke execute on function public.qz_attempt_questions(uuid) from public, anon, authenticated;
revoke execute on function public.qz_submit_attempt(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.qz_start_attempt(uuid) to authenticated;
grant execute on function public.qz_attempt_questions(uuid) to authenticated;
grant execute on function public.qz_submit_attempt(uuid, jsonb) to authenticated;
