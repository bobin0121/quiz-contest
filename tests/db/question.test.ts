// 2026-12-08 15:30 KST
// 작업 7: 자료, 문항, 승인 함수의 시험(TEST-PLAN R-02~R-05, S-08 일부).
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npm.cmd run test:db -- question`으로 실행한다(DESIGN 8절).
// 시험이 만든 대회와 문항은 지우지 않는다(PLAN 11절 1번).
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { signIn } from "./helpers";

const BLOCKED = /^QZ_BLOCKED:/;
const SOURCE = "이 도시의 인구는 2025년 기준 약 30만 명이다.\n시청은   강 북쪽에 있다.";
const EVIDENCE_SPLIT_LINE = "약 30만 명이다. 시청은 강 북쪽에 있다.";

let setter1: SupabaseClient;
let setter2: SupabaseClient;
let player1: SupabaseClient;
let contestId: string; // setter1의 대회, 자료 있음
let emptyContestId: string; // setter1의 대회, 자료 없음
let otherContestId: string; // setter2의 대회

async function createContest(client: SupabaseClient, title: string): Promise<string> {
  const starts = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const ends = new Date(starts.getTime() + 60 * 60 * 1000);
  const { data, error } = await client.rpc("qz_create_contest", {
    p_title: title,
    p_starts: starts.toISOString(),
    p_ends: ends.toISOString(),
  });
  if (error) throw new Error(error.message);
  return data as string;
}

// 승인 조건을 모두 지키는 문항. over로 칸 하나씩 바꿔 쓴다.
function question(contest: string, over: Record<string, unknown> = {}) {
  return {
    p_contest: contest,
    p_body: "이 도시의 인구는 2025년 기준 약 몇 명인가?",
    p_choices: ["약 10만 명", "약 20만 명", "약 30만 명", "약 40만 명"],
    p_correct: 3,
    p_criterion: "",
    p_evidence: "이 도시의 인구는 2025년 기준 약 30만 명이다.",
    p_evidence_source: "가상의 도시 소개 자료(시험용)",
    p_origin: "manual",
    ...over,
  };
}

async function save(client: SupabaseClient, args: Record<string, unknown>) {
  return client.rpc("qz_save_question", args);
}

async function saveOk(args: Record<string, unknown>): Promise<string> {
  const { data, error } = await save(setter1, args);
  if (error) throw new Error(error.message);
  return data as string;
}

beforeAll(async () => {
  [setter1, setter2, player1] = await Promise.all([signIn("setter1"), signIn("setter2"), signIn("player1")]);
  contestId = await createContest(setter1, "시험 대회(문항)");
  emptyContestId = await createContest(setter1, "시험 대회(자료 없음)");
  otherContestId = await createContest(setter2, "시험 대회(출제자2)");
  const { error } = await setter1.rpc("qz_save_source", { p_contest: contestId, p_text: SOURCE });
  if (error) throw new Error(error.message);
  const { error: otherError } = await setter2.rpc("qz_save_source", { p_contest: otherContestId, p_text: SOURCE });
  if (otherError) throw new Error(otherError.message);
  const { error: otherSave } = await save(setter2, question(otherContestId));
  if (otherSave) throw new Error(otherSave.message);
});

describe("남의 대회", () => {
  test("출제자2가 출제자1 대회에 문항 저장, 자료 저장, 승인하면 막힘", async () => {
    const id = await saveOk(question(contestId));
    expect((await save(setter2, question(contestId))).error?.message).toMatch(BLOCKED);
    expect((await setter2.rpc("qz_save_source", { p_contest: contestId, p_text: "남의 자료" })).error?.message).toMatch(
      BLOCKED,
    );
    expect((await setter2.rpc("qz_approve_question", { p_question: id })).error?.message).toMatch(BLOCKED);
  });

  test("응시자1이 문항 저장, 승인하면 막힘", async () => {
    const id = await saveOk(question(contestId));
    expect((await save(player1, question(contestId))).error?.message).toMatch(BLOCKED);
    expect((await player1.rpc("qz_approve_question", { p_question: id })).error?.message).toMatch(BLOCKED);
  });
});

describe("승인 조건(2.5절 3번)", () => {
  test("조건을 지키면 승인되고, 다시 승인하면 막힘", async () => {
    const id = await saveOk(question(contestId));
    expect((await setter1.rpc("qz_approve_question", { p_question: id })).error).toBeNull();
    const { data } = await setter1.rpc("qz_setter_questions", { p_contest: contestId });
    expect((data as { id: string; approved: boolean }[]).find((q) => q.id === id)?.approved).toBe(true);
    expect((await setter1.rpc("qz_approve_question", { p_question: id })).error?.message).toMatch(BLOCKED);
  });

  test("근거 문장이 자료에 없으면 막힘", async () => {
    const id = await saveOk(question(contestId, { p_evidence: "이 도시의 인구는 약 50만 명이다." }));
    expect((await setter1.rpc("qz_approve_question", { p_question: id })).error?.message).toMatch(BLOCKED);
  });

  test("자료의 줄바꿈과 겹친 공백을 한 칸으로 본 근거 문장은 승인됨(D-11)", async () => {
    const id = await saveOk(question(contestId, { p_evidence: EVIDENCE_SPLIT_LINE }));
    expect((await setter1.rpc("qz_approve_question", { p_question: id })).error).toBeNull();
  });

  test("최상급 표현이 있고 판단 기준이 공백뿐이면 막힘, 적으면 승인됨", async () => {
    const blank = await saveOk(question(contestId, { p_body: "다음 중 가장 큰 수는?", p_criterion: " \n " }));
    expect((await setter1.rpc("qz_approve_question", { p_question: blank })).error?.message).toMatch(BLOCKED);
    // 선택지에만 최상급 표현이 있어도 같다.
    const inChoice = await saveOk(
      question(contestId, { p_choices: ["최대 10만 명", "약 20만 명", "약 30만 명", "약 40만 명"] }),
    );
    expect((await setter1.rpc("qz_approve_question", { p_question: inChoice })).error?.message).toMatch(BLOCKED);
    const filled = await saveOk(
      question(contestId, { p_body: "다음 중 가장 큰 수는?", p_criterion: "2025년 기준 인구 수로 잰다." }),
    );
    expect((await setter1.rpc("qz_approve_question", { p_question: filled })).error).toBeNull();
  });

  test("선택지가 앞뒤 공백을 빼면 같으면 막힘", async () => {
    const id = await saveOk(question(contestId, { p_choices: ["약 10만 명", " 약 10만 명 ", "약 30만 명", "약 40만 명"] }));
    expect((await setter1.rpc("qz_approve_question", { p_question: id })).error?.message).toMatch(BLOCKED);
  });

  test("선택지가 공백뿐이면 막힘", async () => {
    const id = await saveOk(question(contestId, { p_choices: ["약 10만 명", "  ", "약 30만 명", "약 40만 명"] }));
    expect((await setter1.rpc("qz_approve_question", { p_question: id })).error?.message).toMatch(BLOCKED);
  });

  test("근거의 출처가 비었거나 공백뿐이면 막힘", async () => {
    for (const source of ["", "   "]) {
      const id = await saveOk(question(contestId, { p_evidence_source: source }));
      expect((await setter1.rpc("qz_approve_question", { p_question: id })).error?.message).toMatch(BLOCKED);
    }
  });

  test("근거 문장이 비었으면 막힘", async () => {
    const id = await saveOk(question(contestId, { p_evidence: "" }));
    expect((await setter1.rpc("qz_approve_question", { p_question: id })).error?.message).toMatch(BLOCKED);
  });

  test("대회의 자료가 비었으면 막힘", async () => {
    const id = await saveOk(question(emptyContestId));
    expect((await setter1.rpc("qz_approve_question", { p_question: id })).error?.message).toMatch(BLOCKED);
  });

  test("승인한 문항의 근거 문장이 빠지는 자료 변경은 막힘, 같은 자료나 근거를 담은 자료는 저장됨(사용자 결정 2026-12-08)", async () => {
    const id = await createContest(setter1, "시험 대회(자료 변경)");
    expect((await setter1.rpc("qz_save_source", { p_contest: id, p_text: SOURCE })).error).toBeNull();
    const qid = await saveOk(question(id));
    expect((await setter1.rpc("qz_approve_question", { p_question: qid })).error).toBeNull();

    const dropped = await setter1.rpc("qz_save_source", { p_contest: id, p_text: "시청은 강 북쪽에 있다." });
    expect(dropped.error?.message).toMatch(BLOCKED);
    expect((await setter1.rpc("qz_contest_source", { p_contest: id })).data).toBe(SOURCE);

    expect((await setter1.rpc("qz_save_source", { p_contest: id, p_text: SOURCE })).error).toBeNull();
    const kept = `${SOURCE}\n덧붙인 문장이다.`;
    expect((await setter1.rpc("qz_save_source", { p_contest: id, p_text: kept })).error).toBeNull();
  });

  test("공백뿐인 자료는 저장이 막힘", async () => {
    const { error } = await setter1.rpc("qz_save_source", { p_contest: emptyContestId, p_text: " \n " });
    expect(error?.message).toMatch(BLOCKED);
  });
});

describe("길이 상한(DESIGN 4.1)", () => {
  const over = {
    "선택지 201자": { p_choices: ["가".repeat(201), "나", "다", "라"] },
    "판단 기준 501자": { p_criterion: "가".repeat(501) },
    "근거 문장 1,001자": { p_evidence: "가".repeat(1001) },
    "근거의 출처 201자": { p_evidence_source: "가".repeat(201) },
    "본문 1,001자": { p_body: "가".repeat(1001) },
    "선택지 3개": { p_choices: ["가", "나", "다"] },
    "정답 5": { p_correct: 5 },
  };
  for (const [name, args] of Object.entries(over)) {
    test(`${name}는 막힘`, async () => {
      expect((await save(setter1, question(contestId, args))).error?.message).toMatch(BLOCKED);
    });
  }

  test("선택지 200자, 판단 기준 500자, 근거 문장 1,000자, 근거의 출처 200자는 저장됨", async () => {
    const { error } = await save(
      setter1,
      question(contestId, {
        p_choices: ["가".repeat(200), "나", "다", "라"],
        p_criterion: "가".repeat(500),
        p_evidence: "가".repeat(1000),
        p_evidence_source: "가".repeat(200),
      }),
    );
    expect(error).toBeNull();
  });

  test("자료 20,001자는 막힘", async () => {
    const { error } = await setter1.rpc("qz_save_source", { p_contest: emptyContestId, p_text: "가".repeat(20001) });
    expect(error?.message).toMatch(BLOCKED);
  });
});

describe("정답과 자료를 읽는 범위", () => {
  test("응시자1, 출제자2는 출제자1 대회의 correct_choice를 읽지 못함", async () => {
    for (const client of [player1, setter2]) {
      const { data, error } = await client.from("qz_questions").select("correct_choice").eq("contest_id", contestId);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
  });

  test("대조: 출제자1은 자기 대회 문항만 읽음", async () => {
    const { data: user } = await setter1.auth.getUser();
    const { data: own } = await setter1.from("qz_contests").select("id").eq("setter_id", user.user?.id);
    const ownIds = new Set((own ?? []).map((c) => c.id));
    const { data, error } = await setter1.from("qz_questions").select("contest_id, correct_choice");
    expect(error).toBeNull();
    expect(data?.some((q) => q.contest_id === contestId)).toBe(true);
    expect(data?.every((q) => ownIds.has(q.contest_id))).toBe(true);
  });

  test("qz_contest_source는 주인만 받음", async () => {
    const { data, error } = await setter1.rpc("qz_contest_source", { p_contest: contestId });
    expect(error).toBeNull();
    expect(data).toBe(SOURCE);
    for (const client of [setter2, player1]) {
      expect((await client.rpc("qz_contest_source", { p_contest: contestId })).error?.message).toMatch(BLOCKED);
    }
  });

  test("qz_setter_questions는 주인만 받음", async () => {
    for (const client of [setter2, player1]) {
      expect((await client.rpc("qz_setter_questions", { p_contest: contestId })).error?.message).toMatch(BLOCKED);
    }
  });
});
