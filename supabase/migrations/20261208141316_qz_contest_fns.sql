-- 2026-12-08 14:13 KST
-- 작업 6: 대회 개최와 대회 화면 상태 함수(DESIGN 4.5).
-- 쓰기는 security definer 함수로만 한다. 사용자 번호와 역할은 인자로 받지 않고 auth.uid()로 정한다.

create function public.qz_create_contest(p_title text, p_starts timestamptz, p_ends timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- 대회 화면에서 그릴 부분을 고르는 상태(DESIGN 6.2). 정답 열은 담지 않는다.
-- outsider: 프로필 없음, owner: 주인, ready: 응시 전, attempting: 응시 중, submitted: 제출함(지각 포함)
create function public.qz_my_contest_state(p_contest uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

revoke execute on function public.qz_create_contest(text, timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.qz_my_contest_state(uuid) from public, anon, authenticated;
grant execute on function public.qz_create_contest(text, timestamptz, timestamptz) to authenticated;
grant execute on function public.qz_my_contest_state(uuid) to authenticated;
