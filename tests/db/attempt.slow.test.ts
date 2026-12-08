// 2026-12-08 15:37 KST
// 작업 8: 지각 제출 시험(TEST-PLAN R-11, 2.2절 5번 [12/04]). 제한 시간 300초를 기다리므로 6분쯤 걸린다.
// 사용자가 자기 터미널에서 `npm.cmd run test:db:slow -- attempt`로 실행한다.
import { expect, test } from "vitest";
import { contestWithQuestions, waitUntil } from "./fixtures";
import { anonClient, signIn } from "./helpers";

test(
  "제한 시간이 지나도 문항을 받고, 그 뒤 제출은 late와 0점",
  async () => {
    const [setter1, player2] = await Promise.all([signIn("setter1"), signIn("player2")]);
    const contest = await contestWithQuestions(setter1, "시험 대회(지각)", 5);
    await waitUntil(contest.startsAt + 2000);

    const start = await player2.rpc("qz_start_attempt", { p_contest: contest.id });
    expect(start.error).toBeNull();
    const startedAt = Date.now();
    await waitUntil(startedAt + 315_000);

    const { data: rows, error } = await player2.rpc("qz_attempt_questions", { p_contest: contest.id });
    expect(error).toBeNull();
    expect(rows).toHaveLength(5);

    // 모두 정답으로 내도 지각이므로 0점이다.
    const answers = (rows as { question_id: string }[]).map((r) => ({
      q: r.question_id,
      c: contest.correct.get(r.question_id),
    }));
    const { data, error: submitError } = await player2.rpc("qz_submit_attempt", {
      p_contest: contest.id,
      p_answers: answers,
    });
    expect(submitError).toBeNull();
    expect(data).toBe("late");

    const { data: attempt } = await player2.from("qz_attempts").select("score").eq("contest_id", contest.id).single();
    expect(attempt?.score).toBe(0);

    // 지각 제출은 순위표에 없다(2.3절 4번, 작업 9).
    const { data: board, error: boardError } = await anonClient().rpc("qz_leaderboard", { p_contest: contest.id });
    expect(boardError).toBeNull();
    expect(board).toEqual([]);
  },
  420_000,
);
