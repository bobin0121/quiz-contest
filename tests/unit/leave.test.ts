// 2026-12-10 00:09 KST
// 화면 이탈 규칙(lib/leave.ts). 돌아올 때 신호 순서가 여러 가지여도 매번 세는지 본다.
// 처음 「크롬에서 1번만 세짐」이라 적었으나 그 시험은 Playwright 자동화 창이었다(docs/PLAN.md 작업 14).
import { describe, expect, test } from "vitest";
import { leaveStep, type LeaveEvent } from "@/lib/leave";

type Ev = [LeaveEvent, boolean, boolean]; // 사건, 보임, 초점(규칙은 초점을 보지 않지만 실제 사건 모양을 남긴다)

function countLeaves(events: Ev[]): number {
  let away = false;
  let n = 0;
  for (const [event, visible] of events) {
    const step = leaveStep(away, event, visible);
    away = step.away;
    if (step.record) n += 1;
  }
  return n;
}

const repeat = (times: number, seq: Ev[]): Ev[] => Array.from({ length: times }, () => seq).flat();

describe("화면 이탈 횟수", () => {
  test("탭 전환(벗어날 때 blur와 숨겨짐이 함께)은 한 번에 1번", () => {
    const tab: Ev[] = [["blur", true, false], ["visibilitychange", false, false], ["visibilitychange", true, true], ["focus", true, true]];
    expect(countLeaves(repeat(5, tab))).toBe(5);
  });

  test("돌아올 때 다시 보임과 초점이 따로 와도(보일 때 아직 초점 없음, 초점은 숨겨진 동안 옴) 매번 센다", () => {
    const tab: Ev[] = [["visibilitychange", false, false], ["blur", false, false], ["focus", false, true], ["visibilitychange", true, false]];
    expect(countLeaves(repeat(5, tab))).toBe(5);
  });

  test("돌아올 때 초점 사건이 오지 않아도 다시 보이면 센다", () => {
    const tab: Ev[] = [["visibilitychange", false, false], ["visibilitychange", true, false]];
    expect(countLeaves(repeat(4, tab))).toBe(4);
  });

  test("다른 프로그램으로 옮겨 감(화면은 보인 채 blur, focus)도 한 번에 1번", () => {
    const app: Ev[] = [["blur", true, false], ["focus", true, true]];
    expect(countLeaves(repeat(3, app))).toBe(3);
  });

  test("돌아오지 않은 채 사건이 겹치면 1번", () => {
    expect(countLeaves([["blur", true, false], ["visibilitychange", false, false], ["blur", false, false], ["focus", false, true]])).toBe(1);
  });
});
