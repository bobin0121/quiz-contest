// 2026-12-09 14:42 KST
// 작업 12~14: 외부인의 새 함수 호출 시험. 로그인하지 않으므로 클로드가 실행한다.
import { describe, expect, test } from "vitest";
import { anonClient } from "../helpers";

const NO_ID = "00000000-0000-0000-0000-000000000000";
const LATER = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
const LATER_END = new Date(Date.now() + 25 * 60 * 60_000).toISOString();

const calls: Record<string, Record<string, unknown>> = {
  qz_my_answers: { p_contest: NO_ID },
  qz_update_question: {
    p_question: NO_ID,
    p_body: "외부인",
    p_choices: ["가", "나", "다", "라"],
    p_correct: 1,
    p_criterion: "",
    p_evidence: "",
    p_evidence_source: "",
  },
  qz_delete_question: { p_question: NO_ID },
  qz_unapprove_question: { p_question: NO_ID },
  qz_update_contest_times: { p_contest: NO_ID, p_starts: LATER, p_ends: LATER_END },
  qz_record_leave: { p_contest: NO_ID },
  qz_contest_attempts: { p_contest: NO_ID },
};

describe("외부인의 작업 12~14 함수 호출", () => {
  for (const [fn, args] of Object.entries(calls)) {
    test(`${fn} 는 권한 오류`, async () => {
      const { error } = await anonClient().rpc(fn, args);
      expect(error?.code).toBe("42501");
    });
  }

  test("내부 도우미 qz_check_question_format, qz_lock_own_question 도 권한 오류", async () => {
    const a = await anonClient().rpc("qz_lock_own_question", { p_question: NO_ID });
    const b = await anonClient().rpc("qz_check_question_format", {
      p_body: "가",
      p_choices: ["가", "나", "다", "라"],
      p_correct: 1,
      p_criterion: "",
      p_evidence: "",
      p_evidence_source: "",
    });
    expect([a.error?.code, b.error?.code]).toEqual(["42501", "42501"]);
  });
});
