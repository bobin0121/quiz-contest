// 2026-12-09 14:40 KST
// 작업 13: 문항 고치기, 지우기, 승인 취소, 시각 고치기의 시험(PRD D-12, D-24, 공고 2.2절 1, 3번).
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npm.cmd run test:db -- edit`로 실행한다(DESIGN 8절).
// 시작 뒤 시험을 위해 20초쯤 기다린다. 만든 대회와 문항은 지우지 않는다(PLAN 11절 1번).
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { contestWithQuestions, waitUntil, type ReadyContest } from "./fixtures";
import { signIn } from "./helpers";

const BLOCKED = /^QZ_BLOCKED:/;

let setter1: SupabaseClient;
let setter2: SupabaseClient;
let player1: SupabaseClient;
let later: ReadyContest; // 1시간 뒤 시작
let soon: ReadyContest; // 20초 뒤 시작
let draftId: string;
let soonDraftId: string;

async function saveDraft(contestId: string, body: string): Promise<string> {
  const { data, error } = await setter1.rpc("qz_save_question", {
    p_contest: contestId,
    p_body: body,
    p_choices: ["등대", "다리", "학교", "시장"],
    p_correct: 1,
    p_criterion: "",
    p_evidence: "가상의 섬 갑도에는 등대가 하나 있다.",
    p_evidence_source: "시험용 가상 자료",
    p_origin: "manual",
  });
  if (error) throw new Error(error.message);
  return data as string;
}

function edit(client: SupabaseClient, question: string, body: string) {
  return client.rpc("qz_update_question", {
    p_question: question,
    p_body: body,
    p_choices: ["등대", "다리", "학교", "항구"],
    p_correct: 2,
    p_criterion: "",
    p_evidence: "가상의 섬 갑도에는 등대가 하나 있다.",
    p_evidence_source: "시험용 가상 자료",
  });
}

function times(client: SupabaseClient, contest: string, startInMs: number, lengthMs = 10 * 60_000) {
  const starts = Date.now() + startInMs;
  return client.rpc("qz_update_contest_times", {
    p_contest: contest,
    p_starts: new Date(starts).toISOString(),
    p_ends: new Date(starts + lengthMs).toISOString(),
  });
}

beforeAll(async () => {
  [setter1, setter2, player1] = await Promise.all([signIn("setter1"), signIn("setter2"), signIn("player1")]);
  [later, soon] = await Promise.all([
    contestWithQuestions(setter1, "시험 대회(고치기, 시작 전)", 1, 60 * 60_000),
    contestWithQuestions(setter1, "시험 대회(고치기, 시작 뒤)", 1, 20_000),
  ]);
  draftId = await saveDraft(later.id, "고치기 시험 초안");
  soonDraftId = await saveDraft(soon.id, "시작 뒤 고치기 시험 초안");
}, 60_000);

describe("남의 대회(D-12, D-24)", () => {
  test("출제자2, 응시자1이 출제자1의 문항을 고치기, 지우기, 승인 취소하면 막힘", async () => {
    const approvedId = [...later.correct.keys()][0];
    for (const client of [setter2, player1]) {
      expect((await edit(client, draftId, "남이 고침")).error?.message).toMatch(BLOCKED);
      expect((await client.rpc("qz_delete_question", { p_question: draftId })).error?.message).toMatch(BLOCKED);
      expect((await client.rpc("qz_unapprove_question", { p_question: approvedId })).error?.message).toMatch(BLOCKED);
      expect((await times(client, later.id, 2 * 60 * 60_000)).error?.message).toMatch(BLOCKED);
    }
  });
});

describe("시작 전 주인(D-12)", () => {
  test("승인한 문항은 고치지 못함", async () => {
    const approvedId = [...later.correct.keys()][0];
    const { error } = await edit(setter1, approvedId, "승인한 문항 고치기");
    expect(error?.message).toMatch(BLOCKED);
  });

  test("초안 고치기는 됨, 고친 값이 저장됨", async () => {
    expect((await edit(setter1, draftId, "고친 초안")).error).toBeNull();
    const { data } = await setter1.from("qz_questions").select("body, correct_choice, choices").eq("id", draftId).single();
    expect(data).toEqual({ body: "고친 초안", correct_choice: 2, choices: ["등대", "다리", "학교", "항구"] });
  });

  test("형식이 틀린 고치기(선택지 3개)는 막힘", async () => {
    const { error } = await setter1.rpc("qz_update_question", {
      p_question: draftId,
      p_body: "선택지 3개",
      p_choices: ["가", "나", "다"],
      p_correct: 1,
      p_criterion: "",
      p_evidence: "",
      p_evidence_source: "",
    });
    expect(error?.message).toMatch(BLOCKED);
  });

  test("승인 취소는 되고, 두 번째 취소는 막힘", async () => {
    const approvedId = [...later.correct.keys()][0];
    expect((await setter1.rpc("qz_unapprove_question", { p_question: approvedId })).error).toBeNull();
    expect((await setter1.rpc("qz_unapprove_question", { p_question: approvedId })).error?.message).toMatch(BLOCKED);
  });

  test("지우기는 됨", async () => {
    expect((await setter1.rpc("qz_delete_question", { p_question: draftId })).error).toBeNull();
    const { data } = await setter1.from("qz_questions").select("id").eq("id", draftId);
    expect(data).toEqual([]);
  });

  test("시각 고치기: 지난 시작 시각, 5분 길이는 막힘, 바른 값은 됨", async () => {
    expect((await times(setter1, later.id, -60_000)).error?.message).toMatch(BLOCKED);
    expect((await times(setter1, later.id, 60 * 60_000, 5 * 60_000)).error?.message).toMatch(BLOCKED);
    expect((await times(setter1, later.id, 2 * 60 * 60_000)).error).toBeNull();
  });
});

describe("시작 뒤 주인(2.2절 3번)", () => {
  test("시작 시각까지 기다림", async () => {
    await waitUntil(soon.startsAt + 2000);
  }, 60_000);

  test("고치기, 지우기, 승인 취소, 시각 고치기 모두 막힘", async () => {
    const approvedId = [...soon.correct.keys()][0];
    expect((await edit(setter1, soonDraftId, "시작 뒤 고침")).error?.message).toMatch(BLOCKED);
    expect((await setter1.rpc("qz_delete_question", { p_question: soonDraftId })).error?.message).toMatch(BLOCKED);
    expect((await setter1.rpc("qz_unapprove_question", { p_question: approvedId })).error?.message).toMatch(BLOCKED);
    expect((await times(setter1, soon.id, 60 * 60_000)).error?.message).toMatch(BLOCKED);
  });
});
