// 2026-12-10 00:09 KST
// 화면 이탈을 셀지 정하는 규칙(DESIGN 6.5, 공고 2.2절 8번). LeaveTracker가 브라우저 사건마다 부른다.
// 벗어남(blur, 숨겨짐)은 돌아오기 전까지 한 번만 센다. 탭 전환으로 두 사건이 함께 일어나도 1번이다.
// 돌아옴은 화면이 보이는 상태의 focus나 visibilitychange로 본다. 초점까지 함께 요구하면 크롬에서
// 다시 보임과 초점이 따로 와 돌아옴을 놓치고, 첫 1번 뒤로는 세지 않았다(2026-12-10 확인).
export type LeaveEvent = "blur" | "focus" | "visibilitychange";

export function leaveStep(away: boolean, event: LeaveEvent, visible: boolean): { away: boolean; record: boolean } {
  const leaving = event === "blur" || (event === "visibilitychange" && !visible);
  if (leaving) return { away: true, record: !away };
  return { away: visible ? false : away, record: false };
}
