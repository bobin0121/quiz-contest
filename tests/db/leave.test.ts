// 2026-12-09 14:42 KST
// 작업 14: 화면 이탈 기록과 응시 목록의 시험(공고 2.2절 8번, DESIGN 6.5).
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npm.cmd run test:db -- leave`로 실행한다(DESIGN 8절).
// 대회가 시작되기를 20초쯤 기다린다. 만든 대회와 응시는 지우지 않는다(PLAN 11절 1번).
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { contestWithQuestions, waitUntil, type ReadyContest } from "./fixtures";
import { signIn } from "./helpers";

const BLOCKED = /^QZ_BLOCKED:/;
const UUID_OR_EMAIL = /[0-9a-f]{8}-[0-9a-f]{4}-|@/i;

let setter1: SupabaseClient;
let setter2: SupabaseClient;
let player1: SupabaseClient;
let contest: ReadyContest;

beforeAll(async () => {
  [setter1, setter2, player1] = await Promise.all([signIn("setter1"), signIn("setter2"), signIn("player1")]);
  contest = await contestWithQuestions(setter1, "시험 대회(화면 이탈)", 5);
  await waitUntil(contest.startsAt + 2000);
  const start = await player1.rpc("qz_start_attempt", { p_contest: contest.id });
  if (start.error) throw new Error(start.error.message);
}, 60_000);

describe("화면 이탈 기록(2.2절 8번)", () => {
  test("응시 중에는 부를 때마다 1씩 늘어난 값을 돌려줌", async () => {
    const first = await player1.rpc("qz_record_leave", { p_contest: contest.id });
    const second = await player1.rpc("qz_record_leave", { p_contest: contest.id });
    expect([first.data, second.data]).toEqual([1, 2]);
  });

  test("leave_count를 직접 update하면 권한 오류", async () => {
    const { error } = await player1.from("qz_attempts").update({ leave_count: 0 }).eq("contest_id", contest.id);
    expect(error?.code).toBe("42501");
  });

  test("응시하지 않은 출제자2는 막힘", async () => {
    const { error } = await setter2.rpc("qz_record_leave", { p_contest: contest.id });
    expect(error?.message).toMatch(BLOCKED);
  });
});

describe("응시 목록", () => {
  test("주인은 이름, 상태, 시작 시각, 횟수를 보고 이메일과 사용자 번호는 없음", async () => {
    const { data, error } = await setter1.rpc("qz_contest_attempts", { p_contest: contest.id });
    expect(error).toBeNull();
    const rows = data as { display_name: string; status: string; started_at: string; leave_count: number }[];
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["display_name", "leave_count", "started_at", "status"]);
    expect(rows[0]).toMatchObject({ display_name: "응시자1", status: "attempting", leave_count: 2 });
    expect(JSON.stringify(rows.map(({ started_at: _s, ...rest }) => rest))).not.toMatch(UUID_OR_EMAIL);
  });

  test("출제자2와 응시자1은 막힘", async () => {
    for (const client of [setter2, player1]) {
      const { error } = await client.rpc("qz_contest_attempts", { p_contest: contest.id });
      expect(error?.message).toMatch(BLOCKED);
    }
  });
});

describe("제출한 뒤", () => {
  test("제출한 뒤 qz_record_leave는 막힘, 횟수는 그대로", async () => {
    const submit = await player1.rpc("qz_submit_attempt", { p_contest: contest.id, p_answers: [] });
    expect(submit.data).toBe("submitted");
    const { error } = await player1.rpc("qz_record_leave", { p_contest: contest.id });
    expect(error?.message).toMatch(BLOCKED);
    const { data } = await setter1.rpc("qz_contest_attempts", { p_contest: contest.id });
    expect(data).toMatchObject([{ status: "submitted", leave_count: 2 }]);
  });
});
