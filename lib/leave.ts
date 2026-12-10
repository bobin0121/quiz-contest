// 2026-12-10 00:09 KST
// 화면 이탈을 셀지 정하는 규칙(DESIGN 6.5, 공고 2.2절 8번). LeaveTracker가 브라우저 사건마다 부른다.
// 벗어남(blur, 숨겨짐)은 돌아오기 전까지 한 번만 센다. 탭 전환으로 두 사건이 함께 일어나도 1번이다.
// 돌아옴은 화면이 보이는 상태의 focus나 visibilitychange로 본다. 처음에는 초점까지 함께 요구했다.
// 2026-12-10에 크롬에서 첫 1번만 세진다고 보고 바꿨으나, 그 시험은 Playwright 자동화 창이었다.
// 진짜 크롬에서 어떻게 세지는지는 아직 확인하지 않았다(docs/PLAN.md 작업 14).
export type LeaveEvent = "blur" | "focus" | "visibilitychange";

export function leaveStep(away: boolean, event: LeaveEvent, visible: boolean): { away: boolean; record: boolean } {
  const leaving = event === "blur" || (event === "visibilitychange" && !visible);
  if (leaving) return { away: true, record: !away };
  return { away: visible ? false : away, record: false };
}
