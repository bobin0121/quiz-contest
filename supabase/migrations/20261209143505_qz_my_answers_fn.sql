-- 2026-12-09 14:35 KST
-- 작업 12: 내 답안 함수(DESIGN 4.5, 5절, 공고 2.3절 1~3번).
-- 자기 응시가 제출되었을 때만 돌려준다. 정답 번호는 정답 공개 시각(종료 시각 + 300초) 뒤에만 담는다.

create function public.qz_my_answers(p_contest uuid)
returns table (
  seq            int,
  body           text,
  choices        jsonb,
  my_choice      int,
  correct_choice int,
  score          int,
  late           boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

revoke execute on function public.qz_my_answers(uuid) from public, anon, authenticated;
grant execute on function public.qz_my_answers(uuid) to authenticated;
