// 2026-12-08 13:43 KST
// 작업 4: 시각 변환(DESIGN 3.3, TEST-PLAN T-01). `TZ=UTC npm test`로도 같은 결과여야 한다.
import { describe, expect, test } from "vitest";
import { formatKst, parseContestTime, toKstInput } from "@/lib/time";

describe("parseContestTime", () => {
  test("datetime-local 형식은 한국 시각으로 읽는다", () => {
    expect(parseContestTime("2026-12-15T09:00")).toBe("2026-12-15T00:00:00.000Z");
  });

  test("시간대가 붙은 형식은 그대로 읽는다", () => {
    expect(parseContestTime("2026-12-15T09:00:00+09:00")).toBe("2026-12-15T00:00:00.000Z");
  });

  test("음수 시간대도 읽는다", () => {
    expect(parseContestTime("2026-12-15T09:00:00-05:00")).toBe("2026-12-15T14:00:00.000Z");
    expect(parseContestTime("2026-12-15T09:00:00-00:30")).toBe("2026-12-15T09:30:00.000Z");
  });

  test("자정을 넘는 변환도 날짜가 맞다", () => {
    expect(parseContestTime("2026-12-15T05:30")).toBe("2026-12-14T20:30:00.000Z");
  });

  test.each(["2026-12-15 09:00", "", "abc", "2026-13-40T09:00", "2026-02-30T09:00", "2026-12-15T25:00"])(
    "형식이나 값이 틀리면 null: %s",
    (input) => {
      expect(parseContestTime(input)).toBeNull();
    },
  );
});

describe("formatKst", () => {
  test("UTC 시각을 한국 시각으로 보인다", () => {
    expect(formatKst("2026-12-15T00:00:00.000Z")).toContain("09:00");
  });
});

describe("toKstInput", () => {
  test("UTC 시각을 한국 시각의 datetime-local 값으로 바꾸고, 다시 읽으면 같은 시각", () => {
    expect(toKstInput("2026-12-14T15:30:00.000Z")).toBe("2026-12-15T00:30");
    expect(parseContestTime(toKstInput("2026-12-14T15:30:00.000Z"))).toBe("2026-12-14T15:30:00.000Z");
  });
});
