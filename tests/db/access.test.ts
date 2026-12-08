// 2026-12-07 02:07 KST
// 작업 3: 로그인한 사용자의 직접 쓰기 시험(TEST-PLAN R-13, R-14 일부).
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npm run test:db`로 실행한다(DESIGN 8절).
import { describe, expect, test } from "vitest";
import { signIn } from "./helpers";

const PERMISSION_DENIED = "42501";

describe("응시자1의 직접 쓰기", () => {
  test("qz_attempts insert 는 권한 오류", async () => {
    const client = await signIn("player1");
    const { data: user } = await client.auth.getUser();
    const { error } = await client.from("qz_attempts").insert({
      contest_id: "00000000-0000-0000-0000-000000000000",
      player_id: user.user?.id,
      question_order: [],
    });
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  test("qz_profiles insert 는 권한 오류", async () => {
    const client = await signIn("player1");
    const { data: user } = await client.auth.getUser();
    const { error } = await client
      .from("qz_profiles")
      .insert({ user_id: user.user?.id, display_name: "가상", role: "setter" });
    expect(error?.code).toBe(PERMISSION_DENIED);
  });
});
