// 2026-12-09 14:31 KST
// 작업 11: 외부인의 역할 고르기 호출 시험. 로그인하지 않으므로 클로드가 실행한다.
import { describe, expect, test } from "vitest";
import { anonClient } from "../helpers";

describe("외부인의 역할 고르기", () => {
  test("qz_choose_role 은 권한 오류", async () => {
    const { error } = await anonClient().rpc("qz_choose_role", { p_role: "setter", p_display_name: "외부인" });
    expect(error?.code).toBe("42501");
  });
});
