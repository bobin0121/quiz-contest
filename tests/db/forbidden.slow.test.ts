// 2026-12-09 19:50 KST
// 작업 17: 종료 뒤와 정답 공개 뒤의 금지 동작과 시각 규칙(TEST-PLAN R-09, R-17, A-05, T-05, T-06).
// 종료 시각 + 300초를 기다리므로 12분쯤 걸린다.
// 사용자가 자기 터미널에서 `npx.cmd vitest run tests/db/forbidden.slow.test.ts`로 실행한다.
import { expect, test } from "vitest";
import { contestWithQuestions, waitUntil, type ReadyContest } from "./fixtures";
import { signIn } from "./helpers";

const BLOCKED = /^QZ_BLOCKED:/;
const MINUTE = 60_000;
const LENGTH = 6 * MINUTE;

type Row = { rank: number; display_name: string; score: number; elapsed: number };

test(
  "종료 1분 전 시작은 종료 뒤에도 제출됨, 종료 뒤 새 응시는 막힘, 공개 뒤에도 남의 답안은 보이지 않음",
  async () => {
    const [setter1, setter2, player1, player2, player3] = await Promise.all([
      signIn("setter1"),
      signIn("setter2"),
      signIn("player1"),
      signIn("player2"),
      signIn("player3"),
    ]);
    const [a, b] = await Promise.all([
      contestWithQuestions(setter1, "시험 대회(종료 뒤, 응시함)", 5, 30_000, LENGTH),
      contestWithQuestions(setter1, "시험 대회(종료 뒤, 응시 없음)", 5, 30_000, LENGTH),
    ]);
    const endsAt = a.startsAt + LENGTH;
    const allRight = async (client: typeof player1, c: ReadyContest) => {
      const { data } = await client.rpc("qz_attempt_questions", { p_contest: c.id });
      return (data as { question_id: string }[]).map((r) => ({ q: r.question_id, c: c.correct.get(r.question_id)! }));
    };

    // T-06: 응시자1, 2가 같은 순간에 시작하고 같은 답을 같은 순간에 낸다.
    await waitUntil(a.startsAt + 1000);
    const starts = await Promise.all([player1, player2].map((p) => p.rpc("qz_start_attempt", { p_contest: a.id })));
    expect(starts.map((s) => s.error)).toEqual([null, null]);
    const [ans1, ans2] = await Promise.all([allRight(player1, a), allRight(player2, a)]);
    const submits = await Promise.all([
      player1.rpc("qz_submit_attempt", { p_contest: a.id, p_answers: ans1 }),
      player2.rpc("qz_submit_attempt", { p_contest: a.id, p_answers: ans2 }),
    ]);
    expect(submits.map((s) => s.data)).toEqual(["submitted", "submitted"]);

    // T-05: 응시자3은 종료 1분 전에 시작해 종료 뒤에 낸다.
    await waitUntil(endsAt - MINUTE);
    expect((await player3.rpc("qz_start_attempt", { p_contest: a.id })).error).toBeNull();
    const ans3 = await allRight(player3, a);
    await waitUntil(endsAt + 5000);
    const late = await player3.rpc("qz_submit_attempt", { p_contest: a.id, p_answers: ans3 });
    expect(late.error).toBeNull();
    expect(late.data).toBe("submitted");

    // R-09: 종료 뒤의 새 응시는 막힌다(대회 b는 승인 문항이 5개라 막히는 까닭은 시각뿐이다).
    expect((await player1.rpc("qz_start_attempt", { p_contest: b.id })).error?.message).toMatch(BLOCKED);

    // T-06: 순위는 점수가 높고 걸린 시간이 짧은 응시보다 1 뒤다. 같으면 같은 순위, 다음 순위는 건너뛴다.
    const { data: board } = await player1.rpc("qz_leaderboard", { p_contest: a.id });
    const rows = board as Row[];
    expect(rows).toHaveLength(3);
    for (const r of rows) {
      const ahead = rows.filter((o) => o.score > r.score || (o.score === r.score && o.elapsed < r.elapsed)).length;
      expect(r.rank).toBe(ahead + 1);
    }
    // T-07: 걸린 시간은 submitted_at - started_at의 초를 소수점 아래 버린 값이다.
    const { data: t1 } = await player1.from("qz_attempts").select("started_at, submitted_at").eq("contest_id", a.id).single();
    const ms = new Date(t1!.submitted_at as string).getTime() - new Date(t1!.started_at as string).getTime();
    expect(rows.find((r) => r.display_name === "응시자1")?.elapsed).toBe(Math.floor(ms / 1000));
    const tie = rows.filter((r) => r.display_name !== "응시자3").map((r) => r.elapsed);
    console.log(tie[0] === tie[1] ? `T-06: 응시자1, 2가 같은 elapsed(${tie[0]}초), 순위 ${rows.map((r) => r.rank).join(", ")}` : `T-06: 같은 elapsed가 나오지 않음(${tie.join(", ")}초), 다시 돌려야 함`);

    // 정답 공개 시각(종료 + 300초) 뒤
    await waitUntil(endsAt + 5 * MINUTE + 5000);

    // R-17: 공개 뒤에도 응시자2는 응시자1의 응시와 답안을 읽지 못한다.
    const { data: own1 } = await player1.from("qz_attempts").select("id").eq("contest_id", a.id).single();
    const seenAttempts = await player2.from("qz_attempts").select("id").eq("contest_id", a.id);
    const seenResponses = await player2.from("qz_responses").select("attempt_id").eq("attempt_id", own1!.id);
    expect(seenAttempts.data?.map((r) => r.id)).not.toContain(own1!.id);
    expect(seenAttempts.data).toHaveLength(1);
    expect(seenResponses.data).toEqual([]);

    // A-05: 공개 뒤 응시자1은 정답 번호를 받고, 응시하지 않은 응시자3(대회 b)과 출제자2는 빈 결과다.
    const mine = await player1.rpc("qz_my_answers", { p_contest: a.id });
    const mineRows = mine.data as { correct_choice: number | null }[];
    expect(mineRows).toHaveLength(5);
    expect(mineRows.every((r) => r.correct_choice !== null)).toBe(true);
    expect((await player3.rpc("qz_my_answers", { p_contest: b.id })).data).toEqual([]);
    expect((await setter2.rpc("qz_my_answers", { p_contest: a.id })).data).toEqual([]);
  },
  15 * MINUTE,
);
