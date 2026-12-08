// 2026-12-08 14:13 KST
// 작업 6: 대회 개최 함수의 시험(TEST-PLAN R-01, R-06, R-07, S-02, S-08 일부).
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npm.cmd run test:db -- contest`로 실행한다(DESIGN 8절).
// 성공한 시험이 만든 대회는 지우지 않는다(PLAN 11절 1번).
import { describe, expect, test } from "vitest";
import { signIn } from "./helpers";

const PERMISSION_DENIED = "42501";
const MIN = 60 * 1000;

// 시작 시각은 하루 뒤로 잡아 시계 차이에 걸리지 않게 한다.
function times(lengthMs: number, startOffsetMs = 24 * 60 * MIN) {
  const starts = new Date(Date.now() + startOffsetMs);
  const ends = new Date(starts.getTime() + lengthMs);
  return { p_starts: starts.toISOString(), p_ends: ends.toISOString() };
}

describe("qz_create_contest", () => {
  test("응시자1이 부르면 막힘", async () => {
    const client = await signIn("player1");
    const { error } = await client.rpc("qz_create_contest", { p_title: "시험 대회", ...times(6 * MIN) });
    expect(error?.message).toMatch(/^QZ_BLOCKED:/);
  });

  test("길이 5분 59초는 막힘", async () => {
    const client = await signIn("setter1");
    const { error } = await client.rpc("qz_create_contest", { p_title: "시험 대회", ...times(6 * MIN - 1000) });
    expect(error?.message).toMatch(/^QZ_BLOCKED:/);
  });

  test("길이 24시간 1초는 막힘", async () => {
    const client = await signIn("setter1");
    const { error } = await client.rpc("qz_create_contest", {
      p_title: "시험 대회",
      ...times(24 * 60 * MIN + 1000),
    });
    expect(error?.message).toMatch(/^QZ_BLOCKED:/);
  });

  test("시작 시각이 1분 전이면 막힘", async () => {
    const client = await signIn("setter1");
    const { error } = await client.rpc("qz_create_contest", { p_title: "시험 대회", ...times(6 * MIN, -MIN) });
    expect(error?.message).toMatch(/^QZ_BLOCKED:/);
  });

  test("대회 이름 101자, 공백뿐은 막힘", async () => {
    const client = await signIn("setter1");
    for (const title of ["가".repeat(101), "   "]) {
      const { error } = await client.rpc("qz_create_contest", { p_title: title, ...times(6 * MIN) });
      expect(error?.message).toMatch(/^QZ_BLOCKED:/);
    }
  });

  test("길이 6분, 24시간은 성공하고 주인은 부른 사람", async () => {
    const client = await signIn("setter1");
    const { data: user } = await client.auth.getUser();
    for (const length of [6 * MIN, 24 * 60 * MIN]) {
      const { data: id, error } = await client.rpc("qz_create_contest", {
        p_title: "시험 대회(길이 경계)",
        ...times(length),
      });
      expect(error).toBeNull();
      const { data: row } = await client.from("qz_contests").select("setter_id").eq("id", id).single();
      expect(row?.setter_id).toBe(user.user?.id);
    }
  });
});

describe("qz_contests 직접 쓰기", () => {
  test("출제자1의 직접 insert 는 권한 오류", async () => {
    const client = await signIn("setter1");
    const { data: user } = await client.auth.getUser();
    const { error } = await client
      .from("qz_contests")
      .insert({ setter_id: user.user?.id, title: "직접 넣기", ...renameTimes(times(6 * MIN)) });
    expect(error?.code).toBe(PERMISSION_DENIED);
  });
});

describe("qz_my_contest_state", () => {
  test("주인은 owner, 다른 출제자와 응시자는 ready", async () => {
    const setter1 = await signIn("setter1");
    const { data: id, error } = await setter1.rpc("qz_create_contest", {
      p_title: "시험 대회(상태)",
      ...times(6 * MIN),
    });
    expect(error).toBeNull();

    const expected = { setter1: "owner", setter2: "ready", player1: "ready" } as const;
    for (const [who, state] of Object.entries(expected)) {
      const client = who === "setter1" ? setter1 : await signIn(who as keyof typeof expected);
      const { data, error: stateError } = await client.rpc("qz_my_contest_state", { p_contest: id });
      expect(stateError).toBeNull();
      expect(data).toBe(state);
    }
  });
});

function renameTimes(t: { p_starts: string; p_ends: string }) {
  return { starts_at: t.p_starts, ends_at: t.p_ends };
}
