// 2026-12-08 14:13 KST
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatKst } from "@/lib/time";
import { OwnerPanel, type SetterQuestion } from "./OwnerPanel";
import { PlayerPanel, type AttemptQuestion } from "./PlayerPanel";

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

  let owner: { source: string; questions: SetterQuestion[] } | null = null;
  if (state === "owner") {
    const [{ data: source }, { data: questions }] = await Promise.all([
      supabase.rpc("qz_contest_source", { p_contest: id }),
      supabase.rpc("qz_setter_questions", { p_contest: id }),
    ]);
    owner = { source: typeof source === "string" ? source : "", questions: (questions ?? []) as SetterQuestion[] };
  }

  // 응시 중이면 들어오자마자 문항이 보인다. 제한 시간이 지나도 미제출이면 같다(2.2절 4, 5번).
  let attemptQuestions: AttemptQuestion[] = [];
  if (state === "attempting") {
    const { data } = await supabase.rpc("qz_attempt_questions", { p_contest: id });
    attemptQuestions = (data ?? []) as AttemptQuestion[];
  }
  const isPlayerSide = state === "ready" || state === "attempting" || state === "submitted";

  return (
    <main>
      <h1>{contest.title}</h1>
      <p>
        시작 시각: {formatKst(contest.starts_at)}
        <br />
        종료 시각: {formatKst(contest.ends_at)}
      </p>
      {owner ? (
        <OwnerPanel contestId={id} source={owner.source} questions={owner.questions} />
      ) : isPlayerSide ? (
        <PlayerPanel contestId={id} state={state} questions={attemptQuestions} />
      ) : (
        <p data-testid="result" aria-live="polite"></p>
      )}
    </main>
  );
}
