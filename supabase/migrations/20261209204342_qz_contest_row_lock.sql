-- 2026-12-09 20:43 KST
-- 작업 17 리뷰 지적 1, 2(사용자 결정 2026-12-09: 재현하지 않고 대회 행 잠금으로 고침).
-- 1: 승인(qz_approve_question)과 자료 저장(qz_save_source)이 겹치면 근거가 자료에 없는 승인 문항이 남을 수 있었다(공고 2.5절 3번).
-- 2: 응시 시작(qz_start_attempt)과 승인 취소, 삭제가 시작 시각에 겹치면 승인 문항이 5개 미만인 응시가 생길 수 있었다(2.2절 2, 3번).
-- 고침: 시작 전에만 하는 주인의 변경은 qz_require_owner(…, true)에서 대회 행을 for update로 잠근 뒤 검사하고,
--       응시 시작은 대회 행을 for share로 잠근 뒤 검사한다. 두 잠금은 서로 기다리므로 차례대로 처리된다.
--       잠금을 기다린 뒤에도 맞게 판단하도록 시각은 now()(트랜잭션 시작 시각) 대신 clock_timestamp()로 본다.
-- 잠금 순서: 문항 행(qz_lock_own_question, qz_approve_question) → 대회 행. 대회 행을 잡은 채 문항 행을 잠그는 함수는 없다.

create or replace function public.qz_require_owner(p_contest uuid, p_before_start boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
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
$$;

create or replace function public.qz_start_attempt(p_contest uuid)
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
$$;
