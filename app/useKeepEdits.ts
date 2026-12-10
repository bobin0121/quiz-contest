// 2026-12-10 11:36 KST
"use client";

import { startTransition, useEffect, useRef, type FormEvent } from "react";

// 칸 값을 한 줄 글로 만든다. 보낸 뒤 칸이 바뀌었는지 비교하는 데 쓴다.
function snapshot(form: HTMLFormElement): string {
  return JSON.stringify([...new FormData(form)].map(([k, v]) => [k, String(v)]));
}

// 처리 중에 칸에 들어온 값을 지우지 않고 양식을 보낸다(DESIGN 6.3).
// <form action>으로 보내면 처리가 끝날 때 React가 칸을 모두 비워, 처리 중에 쓴 값까지 지워진다.
// 그래서 onSubmit에서 직접 보내고, 끝났을 때 칸이 보낸 그대로일 때만 비운다(clear가 참일 때).
export function useKeepEdits(action: (formData: FormData) => void, pending: boolean, clear: boolean) {
  const ref = useRef<HTMLFormElement>(null);
  // 보낸 칸 값과, 그 처리가 시작되었는지(pending이 참이 된 적이 있는지).
  // 시작 여부를 보는 까닭: 앞 처리가 끝난 정리가 막 보낸 다음 처리를 앞 처리로 잘못 알지 않게 한다.
  const sent = useRef<{ snap: string; started: boolean } | null>(null);

  useEffect(() => {
    const s = sent.current;
    if (s === null) return;
    if (pending) {
      s.started = true;
      return;
    }
    if (!s.started) return;
    const form = ref.current;
    if (clear && form && snapshot(form) === s.snap) form.reset();
    sent.current = null;
  }, [pending, clear]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
    sent.current = { snap: snapshot(form), started: false };
    startTransition(() => action(formData));
  }

  return { ref, onSubmit };
}
