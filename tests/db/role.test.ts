// 2026-12-09 14:31 KST
// 작업 11: 역할 고르기 함수의 시험(공고 2.1절 「처음 정한 뒤에는 바꿀 수 없어야 함」).
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npm.cmd run test:db -- role`로 실행한다(DESIGN 8절).
// 성공 경로는 깃허브 첫 로그인으로 확인한다(PLAN 작업 11, 사용자 결정 2026-12-06).
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { signIn } from "./helpers";

const BLOCKED = /^QZ_BLOCKED:/;
const PERMISSION_DENIED = "42501";

let player1: SupabaseClient;
let setter1: SupabaseClient;

beforeAll(async () => {
  [player1, setter1] = await Promise.all([signIn("player1"), signIn("setter1")]);
}, 30_000);

describe("역할 고르기(2.1절)", () => {
  test("프로필이 있는 응시자1이 출제자로 다시 고르면 막힘", async () => {
    const { error } = await player1.rpc("qz_choose_role", { p_role: "setter", p_display_name: "바꾼 이름" });
    expect(error?.message).toMatch(BLOCKED);
  });

  test("admin 역할은 막힘", async () => {
    const { error } = await setter1.rpc("qz_choose_role", { p_role: "admin", p_display_name: "관리자" });
    expect(error?.message).toMatch(BLOCKED);
  });

  test("qz_profiles의 role을 직접 update하면 권한 오류", async () => {
    const { error } = await player1.from("qz_profiles").update({ role: "setter" }).not("user_id", "is", null);
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  test("qz_profiles에 직접 insert하면 권한 오류", async () => {
    const { error } = await player1.from("qz_profiles").insert({ user_id: crypto.randomUUID(), display_name: "가짜", role: "setter" });
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  test("다시 읽어도 역할이 그대로", async () => {
    const { data } = await player1.from("qz_profiles").select("role");
    expect(data).toEqual([{ role: "player" }]);
  });
});
