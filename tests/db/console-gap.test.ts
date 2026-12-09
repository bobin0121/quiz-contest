// 2026-12-09 21:00 KST
// 작업 17: 브라우저 콘솔 시험(tests/console/forbidden-requests.js)을 DB 시험으로 대신하면서, 다른 DB 시험에 없던 항목만 모았다.
// 이미 다른 파일이 확인하는 항목(테이블 직접 쓰기, correct_choice 읽기, 남의 대회 함수, 응시 없는 함수, 역할 다시 고르기)은 넣지 않는다.
// 채점용 계정으로 로그인하므로 사용자가 자기 터미널에서 `npx.cmd vitest run tests/db/console-gap.test.ts`로 실행한다(DESIGN 8절).
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { contestWithQuestions } from "./fixtures";
import { signIn } from "./helpers";

const BLOCKED = /^QZ_BLOCKED:/;

let setter1: SupabaseClient;
let setter2: SupabaseClient;
let player1: SupabaseClient;
let beforeId: string;
let endedId: string;

beforeAll(async () => {
  [setter1, setter2, player1] = await Promise.all([signIn("setter1"), signIn("setter2"), signIn("player1")]);
  // 시작 전 대회: 문항 1개를 둔다(10분 뒤 시작).
  beforeId = (await contestWithQuestions(setter1, "시험 대회(콘솔 대체, 시작 전)", 1, 10 * 60_000)).id;
  // 끝난 대회: 출제자1의 대회 가운데 이미 끝났고 문항이 있는 것을 고른다.
  const { data: user } = await setter1.auth.getUser();
  const { data: ended } = await setter1
    .from("qz_contests")
    .select("id")
    .eq("setter_id", user.user!.id)
    .lt("ends_at", new Date().toISOString());
  const { data: owned } = await setter1.from("qz_questions").select("contest_id");
  const withQuestions = new Set((owned ?? []).map((q) => q.contest_id));
  const found = (ended ?? []).find((c) => withQuestions.has(c.id));
  if (!found) throw new Error("문항이 있는 출제자1의 끝난 대회가 없습니다.");
  endedId = found.id;
}, 60_000);

describe("A-02: 남의 대회 qz_questions select=*", () => {
  test("대조: 주인(출제자1)은 두 대회의 문항을 읽음", async () => {
    for (const id of [beforeId, endedId]) {
      const { data, error } = await setter1.from("qz_questions").select("*").eq("contest_id", id);
      expect(error).toBeNull();
      expect(data!.length).toBeGreaterThan(0);
    }
  });

  test("응시자1, 출제자2는 시작 전 대회와 끝난 대회 모두 빈 배열", async () => {
    for (const client of [player1, setter2]) {
      for (const id of [beforeId, endedId]) {
        const { data, error } = await client.from("qz_questions").select("*").eq("contest_id", id);
        expect(error).toBeNull();
        expect(data).toEqual([]);
      }
    }
  });
});

describe("끝난 남의 대회의 주인용 함수", () => {
  test("응시자1, 출제자2가 qz_setter_questions, qz_contest_attempts를 부르면 막힘", async () => {
    for (const client of [player1, setter2]) {
      expect((await client.rpc("qz_setter_questions", { p_contest: endedId })).error?.message).toMatch(BLOCKED);
      expect((await client.rpc("qz_contest_attempts", { p_contest: endedId })).error?.message).toMatch(BLOCKED);
    }
  });
});

describe("S-03: 로그인한 사용자의 자료 열 읽기", () => {
  test("출제자1(주인), 출제자2, 응시자1 모두 qz_contests select=source_text 는 권한 오류", async () => {
    for (const client of [setter1, setter2, player1]) {
      const { data, error } = await client.from("qz_contests").select("source_text").eq("id", beforeId);
      expect(error?.code).toBe("42501");
      expect(data).toBeNull();
    }
  });
});
