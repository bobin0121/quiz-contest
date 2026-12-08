// 2026-12-08 15:37 KST
// 작업 8: 응시와 제출 함수의 시험(TEST-PLAN R-08~R-12, R-15, A-06 일부).
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npm.cmd run test:db -- attempt`로 실행한다(DESIGN 8절).
// 대회가 시작되기를 20초쯤 기다린다. 만든 대회와 응시는 지우지 않는다(PLAN 11절 1번).
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { contestWithQuestions, waitUntil, type ReadyContest } from "./fixtures";
import { signIn } from "./helpers";

const BLOCKED = /^QZ_BLOCKED:/;
const PERMISSION_DENIED = "42501";

type AttemptQuestion = { seq: number; question_id: string; body: string; choices: { n: number; text: string }[] };

let setter1: SupabaseClient;
let setter2: SupabaseClient;
let player1: SupabaseClient;
let player2: SupabaseClient;
let five: ReadyContest;
let four: ReadyContest;

beforeAll(async () => {
  [setter1, setter2, player1, player2] = await Promise.all([
    signIn("setter1"),
    signIn("setter2"),
    signIn("player1"),
    signIn("player2"),
  ]);
  [five, four] = await Promise.all([
    contestWithQuestions(setter1, "시험 대회(응시, 문항 5개)", 5),
    contestWithQuestions(setter1, "시험 대회(응시, 문항 4개)", 4),
  ]);
}, 60_000);

describe("응시 시작(2.2절 3, 4번)", () => {
  test("시작 전에는 막힘", async () => {
    const { error } = await player1.rpc("qz_start_attempt", { p_contest: five.id });
    expect(error?.message).toMatch(BLOCKED);
  });

  test("시작 시각까지 기다림", async () => {
    await waitUntil(Math.max(five.startsAt, four.startsAt) + 2000);
  }, 60_000);

  test("승인한 문항이 4개인 대회는 막힘", async () => {
    const { error } = await player1.rpc("qz_start_attempt", { p_contest: four.id });
    expect(error?.message).toMatch(BLOCKED);
  });

  test("출제자1, 출제자2는 응시를 시작하지 못함(H-01)", async () => {
    for (const client of [setter1, setter2]) {
      const { error } = await client.rpc("qz_start_attempt", { p_contest: five.id });
      expect(error?.message).toMatch(BLOCKED);
    }
  });

  test("응시자1이 동시에 두 번 시작하면 하나만 성공(H-10)", async () => {
    const results = await Promise.all([
      player1.rpc("qz_start_attempt", { p_contest: five.id }),
      player1.rpc("qz_start_attempt", { p_contest: five.id }),
    ]);
    expect(results.filter((r) => r.error === null)).toHaveLength(1);
    expect(results.find((r) => r.error)?.error?.message).toMatch(BLOCKED);
  });
});

describe("응시 문항", () => {
  test("정답 열이 없고, 다시 불러도 순서가 같음(H-11)", async () => {
    const first = await player1.rpc("qz_attempt_questions", { p_contest: five.id });
    const second = await player1.rpc("qz_attempt_questions", { p_contest: five.id });
    expect(first.error).toBeNull();
    const rows = first.data as AttemptQuestion[];
    expect(rows).toHaveLength(5);
    expect(JSON.stringify(rows)).not.toMatch(/correct/);
    for (const row of rows) {
      expect(row.choices.map((c) => c.n).sort()).toEqual([1, 2, 3, 4]);
    }
    expect(second.data).toEqual(first.data);
  });

  test("응시하지 않은 응시자2는 문항을 받지 못함", async () => {
    const { error } = await player2.rpc("qz_attempt_questions", { p_contest: five.id });
    expect(error?.message).toMatch(BLOCKED);
  });
});

describe("제출(2.2절 4~6번)", () => {
  async function questions(): Promise<AttemptQuestion[]> {
    const { data } = await player1.rpc("qz_attempt_questions", { p_contest: five.id });
    return data as AttemptQuestion[];
  }

  test("그 응시에 없는 문항, 번호 5, 같은 문항 두 번은 막힘", async () => {
    const [a, b] = await questions();
    const bad = [
      [{ q: "00000000-0000-0000-0000-000000000000", c: 1 }],
      [{ q: a.question_id, c: 5 }],
      [
        { q: a.question_id, c: 1 },
        { q: a.question_id, c: 2 },
      ],
      [{ q: b.question_id, c: "1; drop" }],
    ];
    for (const answers of bad) {
      const { error } = await player1.rpc("qz_submit_attempt", { p_contest: five.id, p_answers: answers });
      expect(error?.message).toMatch(BLOCKED);
    }
  });

  test("정상 제출은 submitted, 점수는 맞힌 수, 두 번째 제출은 막힘", async () => {
    const rows = await questions();
    // 앞의 3문항은 정답, 나머지 2문항은 오답으로 낸다.
    const answers = rows.map((row, i) => {
      const right = five.correct.get(row.question_id)!;
      return { q: row.question_id, c: i < 3 ? right : (right % 4) + 1 };
    });
    const { data, error } = await player1.rpc("qz_submit_attempt", { p_contest: five.id, p_answers: answers });
    expect(error).toBeNull();
    expect(data).toBe("submitted");

    const { data: attempt } = await player1
      .from("qz_attempts")
      .select("score, submitted_at")
      .eq("contest_id", five.id)
      .single();
    expect(attempt?.score).toBe(3);
    expect(attempt?.submitted_at).not.toBeNull();

    const again = await player1.rpc("qz_submit_attempt", { p_contest: five.id, p_answers: [] });
    expect(again.error?.message).toMatch(BLOCKED);
  });

  test("제출한 뒤에는 문항을 받지 못함", async () => {
    const { error } = await player1.rpc("qz_attempt_questions", { p_contest: five.id });
    expect(error?.message).toMatch(BLOCKED);
  });
});

describe("점수와 답안의 직접 요청(2.3절 3, 5번)", () => {
  test("응시자1이 자기 점수를 직접 update 하면 권한 오류", async () => {
    const { error } = await player1.from("qz_attempts").update({ score: 99 }).eq("contest_id", five.id);
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  test("응시자1은 자기 답안만 읽고, 응시자2는 응시자1의 답안을 읽지 못함", async () => {
    const { data: attempt } = await player1.from("qz_attempts").select("id").eq("contest_id", five.id).single();
    const own = await player1.from("qz_responses").select("attempt_id, question_id, choice").eq("attempt_id", attempt?.id);
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(5);

    const { data: mine } = await player1.from("qz_attempts").select("id");
    const mineIds = new Set((mine ?? []).map((a) => a.id));
    const all = await player1.from("qz_responses").select("attempt_id");
    expect(all.data?.every((r) => mineIds.has(r.attempt_id))).toBe(true);

    const other = await player2.from("qz_responses").select("choice").eq("attempt_id", attempt?.id);
    expect(other.error).toBeNull();
    expect(other.data).toEqual([]);
  });
});
