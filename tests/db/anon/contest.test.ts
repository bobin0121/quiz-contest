// 2026-12-08 14:13 KST
// 작업 6: 외부인의 대회 함수 호출 시험(TEST-PLAN R-01). 로그인하지 않으므로 클로드가 실행한다.
import { describe, expect, test } from "vitest";
import { anonClient } from "../helpers";

const PERMISSION_DENIED = "42501";

describe("외부인의 대회 함수 호출", () => {
  test("qz_create_contest 는 권한 오류", async () => {
    const starts = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const ends = new Date(starts.getTime() + 6 * 60 * 1000);
    const { error } = await anonClient().rpc("qz_create_contest", {
      p_title: "외부인 대회",
      p_starts: starts.toISOString(),
      p_ends: ends.toISOString(),
    });
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  test("qz_my_contest_state 는 권한 오류", async () => {
    const { error } = await anonClient().rpc("qz_my_contest_state", {
      p_contest: "00000000-0000-0000-0000-000000000000",
    });
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  // 대조: 외부인도 대회 목록은 읽는다(2.6.1항). 위 거부가 연결 실패가 아님을 보인다.
  test("대조: qz_contests 목록 읽기는 됨", async () => {
    const { error } = await anonClient().from("qz_contests").select("id, title");
    expect(error).toBeNull();
  });
});
