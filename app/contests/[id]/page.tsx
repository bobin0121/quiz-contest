// 2026-12-08 14:13 KST
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatKst, toKstInput } from "@/lib/time";
import { OwnerPanel, type ContestAttempt, type SetterQuestion } from "./OwnerPanel";
import { PlayerPanel, type AttemptQuestion, type MyAnswer } from "./PlayerPanel";

type LeaderboardRow = { rank: number; display_name: string; score: number; elapsed: number };

// 이 화면의 서버 액션(AI 초안 포함)이 쓰는 Vercel 함수의 제한 시간(초). AI 호출은 25초에서 끊는다(DESIGN 6.4 4번).
// 실제 제한 시간은 배포 뒤 확인한다(PLAN 작업 16).
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 대회 화면(DESIGN 6.2). 대회 정보는 외부인도 본다(공고 2.1절).
// 그릴 부분은 서버에서 qz_my_contest_state로 정한다.
export default async function ContestPage({ params }: PageProps<"/contests/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: contest } = await supabase
    .from("qz_contests")
    .select("id, title, starts_at, ends_at")
    .eq("id", id)
    .maybeSingle();
  if (!contest) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  let state = "outsider";
  if (user) {
    const { data } = await supabase.rpc("qz_my_contest_state", { p_contest: id });
    if (typeof data === "string") state = data;
  }

  let owner: { source: string; questions: SetterQuestion[]; attempts: ContestAttempt[] } | null = null;
  if (state === "owner") {
    const [{ data: source }, { data: questions }, { data: attempts }] = await Promise.all([
      supabase.rpc("qz_contest_source", { p_contest: id }),
      supabase.rpc("qz_setter_questions", { p_contest: id }),
      supabase.rpc("qz_contest_attempts", { p_contest: id }),
    ]);
    owner = {
      source: typeof source === "string" ? source : "",
      questions: (questions ?? []) as SetterQuestion[],
      attempts: (attempts ?? []) as ContestAttempt[],
    };
  }

  // 응시 중이면 들어오자마자 문항이 보인다. 제한 시간이 지나도 미제출이면 같다(2.2절 4, 5번).
  let attemptQuestions: AttemptQuestion[] = [];
  let leaveCount = 0;
  if (state === "attempting") {
    const [{ data }, { data: attempt }] = await Promise.all([
      supabase.rpc("qz_attempt_questions", { p_contest: id }),
      // RLS 정책상 자기 응시만 읽힌다(DESIGN 4.4).
      supabase.from("qz_attempts").select("leave_count").eq("contest_id", id).maybeSingle(),
    ]);
    attemptQuestions = (data ?? []) as AttemptQuestion[];
    leaveCount = attempt?.leave_count ?? 0;
  }
  // 제출했으면 내 답안을 그린다. 정답은 공개 시각 뒤에만 함수가 담아 준다(2.3절 1, 2번).
  let myAnswers: MyAnswer[] = [];
  if (state === "submitted") {
    const { data } = await supabase.rpc("qz_my_answers", { p_contest: id });
    myAnswers = (data ?? []) as MyAnswer[];
  }
  const revealAt = formatKst(new Date(new Date(contest.ends_at).getTime() + 300_000).toISOString());
  const isPlayerSide = state === "ready" || state === "attempting" || state === "submitted";

  // 순위표는 외부인을 포함해 모두에게 보인다(2.3절 4번). 제한 시간 안에 낸 응시만 함수가 돌려준다.
  const { data: board } = await supabase.rpc("qz_leaderboard", { p_contest: id });
  const leaderboard = (board ?? []) as LeaderboardRow[];

  return (
    <main>
      <h1>{contest.title}</h1>
      <p>
        시작 시각: {formatKst(contest.starts_at)}
        <br />
        종료 시각: {formatKst(contest.ends_at)}
      </p>
      {owner ? (
        <OwnerPanel
          contestId={id}
          source={owner.source}
          questions={owner.questions}
          attempts={owner.attempts}
          startsInput={toKstInput(contest.starts_at)}
          endsInput={toKstInput(contest.ends_at)}
        />
      ) : isPlayerSide ? (
        <PlayerPanel
          contestId={id}
          state={state}
          questions={attemptQuestions}
          answers={myAnswers}
          revealAt={revealAt}
          leaveCount={leaveCount}
        />
      ) : (
        <p data-testid="result" aria-live="polite"></p>
      )}
      <section>
        <h2>순위표</h2>
        {leaderboard.length === 0 ? <p>제한 시간 안에 낸 답안이 아직 없습니다.</p> : null}
        <table>
          <thead>
            <tr>
              <th>순위</th>
              <th>이름</th>
              <th>점수</th>
              <th>걸린 시간(초)</th>
            </tr>
          </thead>
          <tbody>
            {leaderboard.map((row, i) => (
              <tr key={i} data-testid="leaderboard-row">
                <td data-testid="rank">{row.rank}</td>
                <td data-testid="name">{row.display_name}</td>
                <td data-testid="score">{row.score}</td>
                <td data-testid="elapsed">{row.elapsed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
