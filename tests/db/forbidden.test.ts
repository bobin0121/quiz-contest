// 2026-12-09 19:50 KST
// 작업 17: TEST-PLAN 4, 5절에서 앞선 시험에 없던 금지 동작(R-06, R-10, R-13, R-13-b, R-14, R-15, S-02, S-04, S-08).
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npx.cmd vitest run tests/db/forbidden.test.ts`로 실행한다(DESIGN 8절).
// 대회가 시작되기를 1분쯤 기다린다. 만든 대회와 응시는 지우지 않는다(PLAN 11절 1번).
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { contestWithQuestions, waitUntil, type ReadyContest } from "./fixtures";
import { signIn } from "./helpers";

const BLOCKED = /^QZ_BLOCKED:/;
const PERMISSION_DENIED = "42501";
const NO_ID = "00000000-0000-0000-0000-000000000000";
const MINUTE = 60_000;

let setter1: SupabaseClient;
let setter2: SupabaseClient;
let player1: SupabaseClient;
let player2: SupabaseClient;
let five: ReadyContest;
let many: ReadyContest;

beforeAll(async () => {
  [setter1, setter2, player1, player2] = await Promise.all([
    signIn("setter1"),
    signIn("setter2"),
    signIn("player1"),
    signIn("player2"),
  ]);
  [five, many] = await Promise.all([
    // 21개를 저장하고 승인하는 동안 시작 시각이 지나지 않게 1분 뒤에 시작한다.
    contestWithQuestions(setter1, "시험 대회(금지 동작, 문항 5개)", 5, MINUTE),
    contestWithQuestions(setter1, "시험 대회(금지 동작, 문항 21개)", 21, MINUTE),
  ]);
}, 120_000);

describe("R-13, R-14, R-15, S-02: 모든 qz_ 테이블의 직접 쓰기", () => {
  // 행이 있든 없든 테이블 권한에서 먼저 막히므로, 남의 행을 가리키는 조건이어도 결과는 같다.
  const tables: { name: string; key: string; row: Record<string, unknown> }[] = [
    { name: "qz_profiles", key: "user_id", row: { user_id: NO_ID, display_name: "가상", role: "setter" } },
    { name: "qz_contests", key: "id", row: { setter_id: NO_ID, title: "가상", starts_at: new Date().toISOString(), ends_at: new Date().toISOString() } },
    { name: "qz_questions", key: "id", row: { contest_id: NO_ID, body: "가상", choices: ["a", "b", "c", "d"], correct_choice: 1 } },
    { name: "qz_attempts", key: "id", row: { contest_id: NO_ID, player_id: NO_ID, question_order: [] } },
    { name: "qz_responses", key: "attempt_id", row: { attempt_id: NO_ID, question_id: NO_ID, choice: 1 } },
  ];
  for (const who of ["setter1", "player2"] as const) {
    for (const t of tables) {
      test(`${who}의 ${t.name} insert, update, delete 는 권한 오류`, async () => {
        const client = who === "setter1" ? setter1 : player2;
        const insert = await client.from(t.name).insert(t.row);
        const update = await client.from(t.name).update({ [t.key]: NO_ID }).neq(t.key, NO_ID);
        const remove = await client.from(t.name).delete().neq(t.key, NO_ID);
        expect([insert.error?.code, update.error?.code, remove.error?.code]).toEqual([
          PERMISSION_DENIED,
          PERMISSION_DENIED,
          PERMISSION_DENIED,
        ]);
      });
    }
  }

  test("응시자1이 자기 점수와 역할을 직접 고치면 권한 오류(R-14)", async () => {
    const score = await player1.from("qz_attempts").update({ score: 99 }).eq("contest_id", five.id);
    const role = await player1.from("qz_profiles").update({ role: "setter" }).neq("user_id", NO_ID);
    expect([score.error?.code, role.error?.code]).toEqual([PERMISSION_DENIED, PERMISSION_DENIED]);
  });
});

describe("S-04: 시작 전", () => {
  test("응시자1과 출제자2는 시작 전 대회의 문항을 받지 못함", async () => {
    for (const client of [player1, setter2]) {
      const { data, error } = await client.rpc("qz_attempt_questions", { p_contest: five.id });
      expect(error ? "막힘" : (data as unknown[]).length).toSatisfy((v) => v === "막힘" || v === 0);
    }
  });
});

describe("R-06: 시각 고치기의 길이", () => {
  test("5분 59초, 24시간 1초는 막히고 6분, 24시간은 저장됨", async () => {
    const c = await contestWithQuestions(setter1, "시험 대회(시각 고치기 길이)", 0, 10 * MINUTE);
    const start = new Date(c.startsAt);
    const times = (ms: number) => ({ p_contest: c.id, p_starts: start.toISOString(), p_ends: new Date(c.startsAt + ms).toISOString() });
    expect((await setter1.rpc("qz_update_contest_times", times(6 * MINUTE - 1000))).error?.message).toMatch(BLOCKED);
    expect((await setter1.rpc("qz_update_contest_times", times(24 * 60 * MINUTE + 1000))).error?.message).toMatch(BLOCKED);
    expect((await setter1.rpc("qz_update_contest_times", times(6 * MINUTE))).error).toBeNull();
    expect((await setter1.rpc("qz_update_contest_times", times(24 * 60 * MINUTE))).error).toBeNull();
  });
});

describe("S-08: 길이 상한을 넘는 값", () => {
  const base = {
    p_body: "갑도에 있는 것은?",
    p_choices: ["등대", "다리", "학교", "시장"],
    p_correct: 1,
    p_criterion: "",
    p_evidence: "가상의 섬 갑도에는 등대가 하나 있다.",
    p_evidence_source: "시험용 가상 자료",
    p_origin: "manual",
  };
  const cases: [string, Partial<typeof base>][] = [
    ["본문 1,001자", { p_body: "가".repeat(1001) }],
    ["선택지 201자", { p_choices: ["가".repeat(201), "다리", "학교", "시장"] }],
    ["판단 기준 501자", { p_criterion: "가".repeat(501) }],
    ["근거 문장 1,001자", { p_evidence: "가".repeat(1001) }],
    ["근거의 출처 201자", { p_evidence_source: "가".repeat(201) }],
  ];
  for (const [name, change] of cases) {
    test(`${name}는 문항 저장이 막힘`, async () => {
      const { error } = await setter1.rpc("qz_save_question", { p_contest: five.id, ...base, ...change });
      expect(error?.message).toMatch(BLOCKED);
    });
  }

  test("표시 이름 31자는 막힘", async () => {
    const { error } = await player1.rpc("qz_choose_role", { p_role: "player", p_display_name: "가".repeat(31) });
    expect(error?.message).toMatch(/^QZ_BLOCKED: 표시 이름은/);
  });
});

describe("시작 뒤(대회가 열리기를 기다림)", () => {
  test("시작 시각까지 기다림", async () => {
    await waitUntil(Math.max(five.startsAt, many.startsAt) + 1000);
  }, 90_000);

  test("R-10: 승인 문항이 21개인 대회는 응시 시작이 막힘", async () => {
    const { error } = await player2.rpc("qz_start_attempt", { p_contest: many.id });
    expect(error?.message).toMatch(BLOCKED);
  });

  test("S-04: 응시하지 않은 출제자2와 응시자1은 문항을 받지 못함", async () => {
    for (const client of [setter2, player1]) {
      const { data, error } = await client.rpc("qz_attempt_questions", { p_contest: five.id });
      expect(error ? "막힘" : (data as unknown[]).length).toSatisfy((v) => v === "막힘" || v === 0);
    }
  });

  test("R-13-b: 번호 0은 막힘, 응시는 그대로 미제출", async () => {
    expect((await player1.rpc("qz_start_attempt", { p_contest: five.id })).error).toBeNull();
    const { data: rows } = await player1.rpc("qz_attempt_questions", { p_contest: five.id });
    const answers = (rows as { question_id: string }[]).map((r) => ({ q: r.question_id, c: 0 }));
    const { error } = await player1.rpc("qz_submit_attempt", { p_contest: five.id, p_answers: answers });
    expect(error?.message).toMatch(BLOCKED);
    const { data: attempt } = await player1.from("qz_attempts").select("submitted_at").eq("contest_id", five.id).single();
    expect(attempt?.submitted_at).toBeNull();
  });
});
