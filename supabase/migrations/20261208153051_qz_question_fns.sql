-- 2026-12-08 15:30 KST
-- 작업 7: 자료, 문항, 승인 함수(DESIGN 4.5).
-- 모두 주인만 부를 수 있고, 쓰는 함수는 시작 전에만 동작한다(2.2절 1, 3번).

-- 「앞뒤 공백을 뺀 글」을 만든다. 연속된 공백(줄바꿈 포함)을 한 칸으로 줄이고 앞뒤 공백을 뺀다(D-11).
create function public.qz_squeeze(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
$$;

-- 대회의 주인인지 보고, p_before_start면 시작 전인지도 본다. 어긋나면 막는다.
create function public.qz_require_owner(p_contest uuid, p_before_start boolean)
returns void
language plpgsql
stable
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
  select setter_id, starts_at into v_setter, v_starts from public.qz_contests where id = p_contest;
  if not found then
    raise exception 'QZ_BLOCKED: 없는 대회입니다.';
  end if;
  if v_setter <> v_uid then
    raise exception 'QZ_BLOCKED: 자기가 만든 대회만 고칠 수 있습니다.';
  end if;
  if p_before_start and now() >= v_starts then
    raise exception 'QZ_BLOCKED: 시작 시각이 지난 대회는 고칠 수 없습니다.';
  end if;
end;
$$;

create function public.qz_save_source(p_contest uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.qz_require_owner(p_contest, true);
  if public.qz_squeeze(p_text) = '' then
    raise exception 'QZ_BLOCKED: 자료가 비어 있습니다.';
  end if;
  if char_length(p_text) > 20000 then
    raise exception 'QZ_BLOCKED: 자료는 20,000자 이하로 넣어 주세요.';
  end if;
  update public.qz_contests set source_text = p_text where id = p_contest;
end;
$$;

create function public.qz_contest_source(p_contest uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.qz_require_owner(p_contest, false);
  return (select source_text from public.qz_contests where id = p_contest);
end;
$$;

-- 새 초안을 만든다. 형식만 검사하고 승인 조건은 검사하지 않는다(2.2절 2번).
create function public.qz_save_question(
  p_contest uuid,
  p_body text,
  p_choices text[],
  p_correct int,
  p_criterion text,
  p_evidence text,
  p_evidence_source text,
  p_origin text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- 승인 조건 4가지(2.5절 3번, DESIGN 4.5)를 모두 지킨 초안만 승인한다.
create function public.qz_approve_question(p_question uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

  -- 1. 최상급 표현이 있으면 판단 기준
  if concat_ws(' ', q.body, q.choices[1], q.choices[2], q.choices[3], q.choices[4])
       ~ '(가장|최초|최고|제일|최대|최소)'
     and public.qz_squeeze(q.criterion) = '' then
    raise exception 'QZ_BLOCKED: 최상급 표현이 든 문항은 판단 기준을 적어야 합니다.';
  end if;

  -- 2. 근거 문장이 자료에 그대로 있음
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

  -- 3. 근거의 출처
  if public.qz_squeeze(q.evidence_source) = '' then
    raise exception 'QZ_BLOCKED: 근거의 출처를 적어야 합니다.';
  end if;

  -- 4. 선택지 4개가 비지 않고 서로 다름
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
$$;

-- 주인에게만 그 대회의 모든 문항을 정답, 판단 기준, 근거와 함께 돌려준다(DESIGN 5절).
create function public.qz_setter_questions(p_contest uuid)
returns table (
  id uuid,
  body text,
  choices text[],
  correct_choice int,
  approved boolean,
  criterion text,
  evidence text,
  evidence_source text,
  origin text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.qz_require_owner(p_contest, false);
  return query
    select q.id, q.body, q.choices, q.correct_choice, q.approved, q.criterion, q.evidence, q.evidence_source, q.origin
    from public.qz_questions q
    where q.contest_id = p_contest
    order by q.created_at, q.id;
end;
$$;

revoke execute on function public.qz_squeeze(text) from public, anon, authenticated;
revoke execute on function public.qz_require_owner(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.qz_save_source(uuid, text) from public, anon, authenticated;
revoke execute on function public.qz_contest_source(uuid) from public, anon, authenticated;
revoke execute on function public.qz_save_question(uuid, text, text[], int, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.qz_approve_question(uuid) from public, anon, authenticated;
revoke execute on function public.qz_setter_questions(uuid) from public, anon, authenticated;

grant execute on function public.qz_save_source(uuid, text) to authenticated;
grant execute on function public.qz_contest_source(uuid) to authenticated;
grant execute on function public.qz_save_question(uuid, text, text[], int, text, text, text, text) to authenticated;
grant execute on function public.qz_approve_question(uuid) to authenticated;
grant execute on function public.qz_setter_questions(uuid) to authenticated;
