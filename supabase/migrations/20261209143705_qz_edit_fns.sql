-- 2026-12-09 14:37 KST
-- 작업 13: 문항 고치기, 지우기, 승인 취소, 대회 시각 고치기(DESIGN 4.5, PRD D-12, D-24).
-- 모두 주인만, 시작 전에만 동작한다(2.2절 1, 3번). 시작 뒤에는 막는다.

-- 문항 형식 검사. qz_save_question과 같은 값이다(DESIGN 4.1).
create function public.qz_check_question_format(
  p_body text,
  p_choices text[],
  p_correct int,
  p_criterion text,
  p_evidence text,
  p_evidence_source text
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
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
$$;

-- 문항을 잠그고 주인, 시작 전인지 본 뒤 그 행을 돌려준다.
create function public.qz_lock_own_question(p_question uuid)
returns public.qz_questions
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- 승인하지 않은 초안만 고친다. 승인한 문항은 승인을 취소한 뒤 고친다(D-12).
create function public.qz_update_question(
  p_question uuid,
  p_body text,
  p_choices text[],
  p_correct int,
  p_criterion text,
  p_evidence text,
  p_evidence_source text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.qz_delete_question(p_question uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.qz_lock_own_question(p_question);
  delete from public.qz_questions where id = p_question;
end;
$$;

create function public.qz_unapprove_question(p_question uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.qz_questions%rowtype;
begin
  q := public.qz_lock_own_question(p_question);
  if not q.approved then
    raise exception 'QZ_BLOCKED: 승인하지 않은 문항입니다.';
  end if;
  update public.qz_questions set approved = false where id = p_question;
end;
$$;

-- 시작 전에만 시각을 고친다. 새 값도 개최 때와 같은 조건을 지켜야 한다(D-24).
create function public.qz_update_contest_times(p_contest uuid, p_starts timestamptz, p_ends timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

revoke execute on function public.qz_check_question_format(text, text[], int, text, text, text) from public, anon, authenticated;
revoke execute on function public.qz_lock_own_question(uuid) from public, anon, authenticated;
revoke execute on function public.qz_update_question(uuid, text, text[], int, text, text, text) from public, anon, authenticated;
revoke execute on function public.qz_delete_question(uuid) from public, anon, authenticated;
revoke execute on function public.qz_unapprove_question(uuid) from public, anon, authenticated;
revoke execute on function public.qz_update_contest_times(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.qz_update_question(uuid, text, text[], int, text, text, text) to authenticated;
grant execute on function public.qz_delete_question(uuid) to authenticated;
grant execute on function public.qz_unapprove_question(uuid) to authenticated;
grant execute on function public.qz_update_contest_times(uuid, timestamptz, timestamptz) to authenticated;
