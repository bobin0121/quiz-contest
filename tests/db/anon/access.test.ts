// 2026-12-07 02:07 KST
// 작업 3: 로그인하지 않은 직접 요청의 시험(TEST-PLAN A-03, S-01, S-03). 클로드가 실행한다.
import { describe, expect, test } from "vitest";
import { anonClient } from "../helpers";

const PERMISSION_DENIED = "42501";

describe("외부인(publishable 키만)의 직접 요청", () => {
  test("대조: 대회 목록의 허용된 열은 읽힌다", async () => {
    const { error } = await anonClient().from("qz_contests").select("id, title, starts_at, ends_at");
    expect(error).toBeNull();
  });

  // 사용자 결정(2026-12-09): 외부인 화면에 필요 없는 출제자의 사용자 번호는 읽지 못한다.
  test("qz_contests select=setter_id 는 권한 오류", async () => {
    const { data, error } = await anonClient().from("qz_contests").select("setter_id");
    expect(error?.code).toBe("42501");
    expect(data).toBeNull();
  });

  test("A-03: qz_questions select=* 는 권한 오류", async () => {
    const { data, error } = await anonClient().from("qz_questions").select("*");
    expect(error?.code).toBe(PERMISSION_DENIED);
    expect(data).toBeNull();
  });

  test("A-03: qz_questions select=correct_choice 는 권한 오류", async () => {
    const { data, error } = await anonClient().from("qz_questions").select("correct_choice");
    expect(error?.code).toBe(PERMISSION_DENIED);
    expect(data).toBeNull();
  });

  test("S-03: qz_contests select=source_text 는 권한 오류", async () => {
    const { data, error } = await anonClient().from("qz_contests").select("source_text");
    expect(error?.code).toBe(PERMISSION_DENIED);
    expect(data).toBeNull();
  });

  test("S-01: qz_profiles insert 는 권한 오류", async () => {
    const { error } = await anonClient()
      .from("qz_profiles")
      .insert({ user_id: "00000000-0000-0000-0000-000000000000", display_name: "가상", role: "setter" });
    expect(error?.code).toBe(PERMISSION_DENIED);
  });
});
