// 2026-12-08 15:41 KST
// 작업 9: 외부인도 순위표 함수를 부를 수 있는지 보는 시험(2.3절 4번). 클로드가 실행한다.
import { expect, test } from "vitest";
import { anonClient } from "../helpers";

test("외부인이 qz_leaderboard 를 부르면 오류 없이 배열을 받음", async () => {
  const { data, error } = await anonClient().rpc("qz_leaderboard", {
    p_contest: "00000000-0000-0000-0000-000000000000",
  });
  expect(error).toBeNull();
  expect(data).toEqual([]);
});
