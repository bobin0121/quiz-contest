// 2026-12-08 15:41 KST
// 작업 9: 순위표 함수의 시험(TEST-PLAN R-16~R-18, A-06 일부).
// 채점용 계정으로 응시하므로 사용자가 자기 터미널에서 `npm.cmd run test:db -- leaderboard`로 실행한다(DESIGN 8절).
// 대회가 시작되기를 20초쯤 기다린다. 지각 제출이 빠지는지는 attempt.slow.test.ts에서 본다.
import { expect, test } from "vitest";
import { contestWithQuestions, waitUntil } from "./fixtures";
import { anonClient, signIn } from "./helpers";

test(
  "외부인이 부르고, 제출한 응시만 순위, 이름, 점수, 걸린 시간으로 나옴",
  async () => {
    const [setter1, player1, player2, player3] = await Promise.all([
      signIn("setter1"),
      signIn("player1"),
      signIn("player2"),
      signIn("player3"),
    ]);
    const contest = await contestWithQuestions(setter1, "시험 대회(순위표)", 5);
    await waitUntil(contest.startsAt + 2000);

    // 응시자1은 5문항 모두, 응시자2는 2문항만 맞힌다. 응시자3은 시작만 하고 내지 않는다.
    for (const [client, rightCount] of [
      [player1, 5],
      [player2, 2],
    ] as const) {
      expect((await client.rpc("qz_start_attempt", { p_contest: contest.id })).error).toBeNull();
      const { data } = await client.rpc("qz_attempt_questions", { p_contest: contest.id });
      const answers = (data as { question_id: string }[]).map((r, i) => {
        const right = contest.correct.get(r.question_id)!;
        return { q: r.question_id, c: i < rightCount ? right : (right % 4) + 1 };
      });
      const submit = await client.rpc("qz_submit_attempt", { p_contest: contest.id, p_answers: answers });
      expect(submit.data).toBe("submitted");
    }
    expect((await player3.rpc("qz_start_attempt", { p_contest: contest.id })).error).toBeNull();

    const { data: rows, error } = await anonClient().rpc("qz_leaderboard", { p_contest: contest.id });
    expect(error).toBeNull();
    expect(rows).toHaveLength(2);
    for (const row of rows as Record<string, unknown>[]) {
      expect(Object.keys(row).sort()).toEqual(["display_name", "elapsed", "rank", "score"]);
    }
    const [first, second] = rows as { rank: number; display_name: string; score: number; elapsed: number }[];
    expect([first.display_name, first.rank, first.score]).toEqual(["응시자1", 1, 5]);
    expect([second.display_name, second.rank, second.score]).toEqual(["응시자2", 2, 2]);
    expect(Number.isInteger(first.elapsed)).toBe(true);
  },
  90_000,
);
