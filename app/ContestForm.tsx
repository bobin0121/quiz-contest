// 2026-12-08 14:13 KST
"use client";

import { useActionState } from "react";
import { createContest, type ResultState } from "./actions";
import { useKeepEdits } from "./useKeepEdits";

const initial: ResultState = { result: "" };

// 로그인한 출제자의 첫 화면에 두는 대회 개최 칸(PRD D-16, 공고 2.6.3항).
// 시각 칸은 datetime-local이고, 서버가 한국 시각으로 읽는다(공고 2.6.10항).
export function ContestForm() {
  const [state, formAction, pending] = useActionState(createContest, initial);
  const form = useKeepEdits(formAction, pending, true);

  return (
    <section>
      <h2>대회 열기</h2>
      <form ref={form.ref} onSubmit={form.onSubmit} className="stack">
        <label>
          대회 이름
          <input data-testid="contest-title" name="title" maxLength={100} required />
        </label>
        <label>
          시작 시각(한국 시각)
          <input data-testid="contest-starts" name="starts" type="datetime-local" required />
        </label>
        <label>
          종료 시각(한국 시각)
          <input data-testid="contest-ends" name="ends" type="datetime-local" required />
        </label>
        <button data-testid="contest-save" type="submit" disabled={pending}>
          저장
        </button>
      </form>
      <p data-testid="result" aria-live="polite">
        {state.result}
      </p>
    </section>
  );
}
