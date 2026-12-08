// 2026-12-08 15:30 KST
// 작업 7: 외부인의 자료, 문항 함수 호출 시험. 로그인하지 않으므로 클로드가 실행한다.
import { describe, expect, test } from "vitest";
import { anonClient } from "../helpers";

const PERMISSION_DENIED = "42501";
const NO_ID = "00000000-0000-0000-0000-000000000000";

const calls: Record<string, Record<string, unknown>> = {
  qz_save_source: { p_contest: NO_ID, p_text: "외부인 자료" },
  qz_contest_source: { p_contest: NO_ID },
  qz_save_question: {
    p_contest: NO_ID,
    p_body: "외부인 문항",
    p_choices: ["가", "나", "다", "라"],
    p_correct: 1,
    p_criterion: "",
    p_evidence: "",
    p_evidence_source: "",
    p_origin: "manual",
  },
  qz_approve_question: { p_question: NO_ID },
  qz_setter_questions: { p_contest: NO_ID },
};

describe("외부인의 자료, 문항 함수 호출", () => {
  for (const [fn, args] of Object.entries(calls)) {
    test(`${fn} 는 권한 오류`, async () => {
      const { error } = await anonClient().rpc(fn, args);
      expect(error?.code).toBe(PERMISSION_DENIED);
    });
  }
});
