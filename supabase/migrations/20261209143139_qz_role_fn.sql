-- 2026-12-09 14:31 KST
-- 작업 11: 역할 고르기 함수(DESIGN 4.5, PRD D-04, D-05).
-- 역할은 처음 정한 뒤에는 바꿀 수 없다(2.1절). 프로필이 없을 때만 한 행을 만든다.

create function public.qz_choose_role(p_role text, p_display_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

revoke execute on function public.qz_choose_role(text, text) from public, anon, authenticated;
grant execute on function public.qz_choose_role(text, text) to authenticated;
