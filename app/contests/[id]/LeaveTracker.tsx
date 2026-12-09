// 2026-12-09 14:42 KST
"use client";

import { useEffect, useRef, useState } from "react";
import { recordLeave } from "./actions";

// 응시 중 화면에서 벗어난 횟수를 센다(DESIGN 6.5, 공고 2.2절 8번).
// 숨겨지거나(blur, visibilitychange) 벗어나면 한 번만 서버에 알리고, 다시 보이고 포커스를 얻으면 되돌린다.
// 그래서 탭 전환으로 두 사건이 함께 일어나도 1번으로 센다. 브라우저는 횟수 값을 보내지 않는다.
export function LeaveTracker({ contestId, initialCount }: { contestId: string; initialCount: number }) {
  const [count, setCount] = useState(initialCount);
  const away = useRef(false);

  useEffect(() => {
    function leave() {
      if (away.current) return;
      away.current = true;
      recordLeave(contestId).then((next) => {
        if (typeof next === "number") setCount(next);
      });
    }
    function back() {
      if (document.visibilityState === "visible" && document.hasFocus()) away.current = false;
    }
    function onVisibility() {
      if (document.visibilityState === "hidden") leave();
      else back();
    }
    window.addEventListener("blur", leave);
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [contestId]);

  return <p>응시 화면을 {count}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.</p>;
}
