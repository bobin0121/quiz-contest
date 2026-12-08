-- 2026-12-08 15:54 KST
-- 작업 10 리뷰 뒤 고침(사용자 요청 2026-12-08).
-- 1. 같은 순위 사이는 제출 시각이 빠른 순으로 보인다(PRD D-25, DESIGN 4.5). 전에는 이름순이었다.
-- 2. 자료를 바꿀 때 승인한 문항의 근거 문장이 새 자료에 모두 들어 있어야 한다(사용자 결정 2026-12-08).
--    비교는 승인 조건과 같이 공백을 정리한 뒤 한다(D-11). 같은 자료를 다시 저장하면 통과한다.

create or replace function public.qz_leaderboard(p_contest uuid)
returns table (rank int, display_name text, score int, elapsed int)
language sql
stable
security definer
set search_path = ''
as $$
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
$$;

create or replace function public.qz_save_source(p_contest uuid, p_text text)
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
$$;
