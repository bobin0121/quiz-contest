-- 2026-12-09 14:40 KST
-- 작업 14: 화면 이탈 기록과 응시 목록(DESIGN 4.5, 6.5, 공고 2.2절 8번).

-- 자기 응시가 미제출일 때만 화면을 벗어난 횟수를 1 늘리고 새 값을 돌려준다. 값은 인자로 받지 않는다.
create function public.qz_record_leave(p_contest uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- 주인에게 응시마다 이름, 상태, 시작 시각, 화면을 벗어난 횟수를 돌려준다.
-- 이메일과 사용자 번호는 담지 않는다(PRD 8.2 예외).
create function public.qz_contest_attempts(p_contest uuid)
returns table (display_name text, status text, started_at timestamptz, leave_count int)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

revoke execute on function public.qz_record_leave(uuid) from public, anon, authenticated;
revoke execute on function public.qz_contest_attempts(uuid) from public, anon, authenticated;
grant execute on function public.qz_record_leave(uuid) to authenticated;
grant execute on function public.qz_contest_attempts(uuid) to authenticated;
