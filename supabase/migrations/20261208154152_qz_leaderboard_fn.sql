-- 2026-12-08 15:41 KST
-- 작업 9: 순위표 함수(DESIGN 4.5, 공고 2.3절 4번). 외부인도 부른다.
-- 제한 시간(300초) 안에 낸 응시만 넣는다. 지각 제출과 미제출은 뺀다.
-- 순위는 점수가 높고 걸린 시간(초, 소수점 아래 버림)이 짧은 순이다. 둘 다 같으면 같은 순위이고 다음 순위는 건너뛴다(rank).
-- 이메일, 사용자 번호, 답안은 담지 않는다.

create function public.qz_leaderboard(p_contest uuid)
returns table (rank int, display_name text, score int, elapsed int)
language sql
stable
security definer
set search_path = ''
as $$
  select (rank() over (order by t.score desc, t.elapsed asc))::int,
         t.display_name,
         t.score,
         t.elapsed
  from (
    select p.display_name,
           a.score,
           floor(extract(epoch from (a.submitted_at - a.started_at)))::int as elapsed
    from public.qz_attempts a
    join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest
      and a.submitted_at is not null
      and a.submitted_at - a.started_at <= interval '300 seconds'
  ) t
  order by 1, t.display_name;
$$;

revoke execute on function public.qz_leaderboard(uuid) from public, anon, authenticated;
grant execute on function public.qz_leaderboard(uuid) to anon, authenticated;
