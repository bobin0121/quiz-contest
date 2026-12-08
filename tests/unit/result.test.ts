// 2026-12-08 13:43 KST
// 작업 4: DB 오류를 result의 「막힘」 문구로 바꾸기(DESIGN 6.3, TEST-PLAN S-09).
import { describe, expect, test } from "vitest";
import { toBlockedMessage } from "@/lib/result";

describe("toBlockedMessage", () => {
  test("QZ_BLOCKED 접두사 뒤의 이유만 보인다", () => {
    expect(toBlockedMessage({ message: "QZ_BLOCKED: 이미 냈음" })).toBe("막힘: 이미 냈음");
  });

  test("DB 오류 원문(테이블 이름, SQL)은 보이지 않는다", () => {
    const message = toBlockedMessage({ message: 'relation "public.qz_x" does not exist' });
    expect(message.startsWith("막힘")).toBe(true);
    expect(message).not.toContain("qz_");
    expect(message).not.toContain("relation");
  });

  test("오류가 없거나 문구가 없어도 막힘으로 시작한다", () => {
    expect(toBlockedMessage(null).startsWith("막힘")).toBe(true);
    expect(toBlockedMessage({}).startsWith("막힘")).toBe(true);
  });
});
