// 2026-12-09 14:35 KST
// 작업 12: 내 답안 함수의 시험(공고 2.3절 1~3번, 2.6.7항).
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npm.cmd run test:db -- answers`로 실행한다(DESIGN 8절).
// 대회가 시작되기를 20초쯤 기다린다. 만든 대회와 응시는 지우지 않는다(PLAN 11절 1번).
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { contestWithQuestions, waitUntil, type ReadyContest } from "./fixtures";
import { signIn } from "./helpers";

type MyAnswer = {
  seq: number;
  body: string;
  choices: { n: number; text: string }[];
  my_choice: number | null;
  correct_choice: number | null;
  score: number;
  late: boolean;
};

let setter1: SupabaseClient;
let setter2: SupabaseClient;
let player1: SupabaseClient;
let player2: SupabaseClient;
let contest: ReadyContest;

beforeAll(async () => {
  [setter1, setter2, player1, player2] = await Promise.all([
    signIn("setter1"),
    signIn("setter2"),
    signIn("player1"),
    signIn("player2"),
  ]);
  contest = await contestWithQuestions(setter1, "시험 대회(내 답안)", 5);
  await waitUntil(contest.startsAt + 2000);
}, 60_000);

describe("내 답안(2.3절 2번)", () => {
  test("응시 중에는 빈 결과", async () => {
    const start = await player1.rpc("qz_start_attempt", { p_contest: contest.id });
    expect(start.error).toBeNull();
    const { data, error } = await player1.rpc("qz_my_answers", { p_contest: contest.id });
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  test("제출한 뒤에는 점수와 내 답이 나오고, 정답 공개 전이라 정답 번호는 모두 null", async () => {
    const { data: rows } = await player1.rpc("qz_attempt_questions", { p_contest: contest.id });
    const list = rows as { question_id: string }[];
    // 첫 문항은 답하지 않고, 둘째는 오답, 나머지는 정답으로 낸다.
    const answers = list.slice(1).map((r, i) => {
      const right = contest.correct.get(r.question_id)!;
      return { q: r.question_id, c: i === 0 ? (right % 4) + 1 : right };
    });
    const submit = await player1.rpc("qz_submit_attempt", { p_contest: contest.id, p_answers: answers });
    expect(submit.data).toBe("submitted");

    const { data, error } = await player1.rpc("qz_my_answers", { p_contest: contest.id });
    expect(error).toBeNull();
    const mine = data as MyAnswer[];
    expect(mine).toHaveLength(5);
    expect(mine.every((r) => r.correct_choice === null)).toBe(true);
    expect(mine.every((r) => r.score === 3 && r.late === false)).toBe(true);
    expect(mine[0].my_choice).toBeNull();
    expect(mine.slice(1).every((r) => r.my_choice !== null)).toBe(true);
    expect(mine.map((r) => r.seq)).toEqual([1, 2, 3, 4, 5]);
  });

  test("제출하지 않은 응시자2와 출제자2는 빈 결과(2.3절 3번)", async () => {
    for (const client of [player2, setter2]) {
      const { data, error } = await client.rpc("qz_my_answers", { p_contest: contest.id });
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
  });
});
