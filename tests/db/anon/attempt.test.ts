// 2026-12-08 15:37 KST
// 작업 8: 외부인의 응시 함수 호출 시험. 로그인하지 않으므로 클로드가 실행한다.
import { describe, expect, test } from "vitest";
import { anonClient } from "../helpers";

const PERMISSION_DENIED = "42501";
const NO_ID = "00000000-0000-0000-0000-000000000000";

const calls: Record<string, Record<string, unknown>> = {
  qz_start_attempt: { p_contest: NO_ID },
  qz_attempt_questions: { p_contest: NO_ID },
  qz_submit_attempt: { p_contest: NO_ID, p_answers: [] },
};

describe("외부인의 응시 함수 호출", () => {
  for (const [fn, args] of Object.entries(calls)) {
    test(`${fn} 는 권한 오류`, async () => {
      const { error } = await anonClient().rpc(fn, args);
      expect(error?.code).toBe(PERMISSION_DENIED);
    });
  }

  test("qz_attempts, qz_responses 직접 읽기는 권한 오류", async () => {
    for (const table of ["qz_attempts", "qz_responses"]) {
      const { error } = await anonClient().from(table).select("*");
      expect(error?.code).toBe(PERMISSION_DENIED);
    }
  });
});
