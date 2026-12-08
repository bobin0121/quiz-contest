// 2026-12-08 15:30 KST
// 작업 7: 시작 시각이 지난 대회의 자료, 문항, 승인 시험(TEST-PLAN R-05). 시작을 기다리므로 1분 넘게 걸린다.
// 사용자가 자기 터미널에서 `npm.cmd run test:db:slow -- question`으로 실행한다.
import { expect, test } from "vitest";
import { signIn } from "./helpers";

const BLOCKED = /^QZ_BLOCKED:/;
const SOURCE = "시험용 자료 문장이다.";

test(
  "시작 시각이 지나면 자료 저장, 문항 저장, 승인이 막힘",
  async () => {
    const setter1 = await signIn("setter1");
    const starts = new Date(Date.now() + 60 * 1000);
    const ends = new Date(starts.getTime() + 6 * 60 * 1000);
    const { data: contestId, error } = await setter1.rpc("qz_create_contest", {
      p_title: "시험 대회(시작 뒤 변경)",
      p_starts: starts.toISOString(),
      p_ends: ends.toISOString(),
    });
    expect(error).toBeNull();

    const args = {
      p_contest: contestId,
      p_body: "시험용 문항인가?",
      p_choices: ["예", "아니오", "모름", "해당 없음"],
      p_correct: 1,
      p_criterion: "",
      p_evidence: SOURCE,
      p_evidence_source: "시험용 자료",
      p_origin: "manual",
    };
    expect((await setter1.rpc("qz_save_source", { p_contest: contestId, p_text: SOURCE })).error).toBeNull();
    const { data: questionId, error: saveError } = await setter1.rpc("qz_save_question", args);
    expect(saveError).toBeNull();

    await new Promise((resolve) => setTimeout(resolve, starts.getTime() - Date.now() + 5000));

    expect((await setter1.rpc("qz_save_source", { p_contest: contestId, p_text: "바꾼 자료" })).error?.message).toMatch(
      BLOCKED,
    );
    expect((await setter1.rpc("qz_save_question", args)).error?.message).toMatch(BLOCKED);
    expect((await setter1.rpc("qz_approve_question", { p_question: questionId })).error?.message).toMatch(BLOCKED);
  },
  120_000,
);
