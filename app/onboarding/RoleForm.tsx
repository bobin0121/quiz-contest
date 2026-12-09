// 2026-12-09 14:31 KST
"use client";

import { useActionState } from "react";
import type { ResultState } from "@/app/actions";
import { chooseRole } from "./actions";

const initial: ResultState = { result: "" };

// 역할과 표시 이름을 함께 고르는 칸(PRD D-04, D-05). 고른 역할은 바꿀 수 없다(2.1절).
export function RoleForm({ defaultName }: { defaultName: string }) {
  const [state, formAction, pending] = useActionState(chooseRole, initial);

  return (
    <>
      <p data-testid="result" aria-live="polite">
        {state.result}
      </p>
      <form action={formAction} className="stack">
        <fieldset>
          <legend>역할(한 번 고르면 바꿀 수 없습니다)</legend>
          <label className="choice">
            <input type="radio" name="role" value="setter" required />
            출제자: 대회를 열고 문항과 정답을 넣습니다.
          </label>
          <label className="choice">
            <input type="radio" name="role" value="player" />
            응시자: 진행 중인 대회에 응시하고 자기 답안과 점수를 봅니다.
          </label>
        </fieldset>
        <label>
          표시 이름(순위표에 보이는 이름, 1~30자)
          <input name="displayName" defaultValue={defaultName} maxLength={30} required />
        </label>
        <button type="submit" disabled={pending}>
          역할 정하기
        </button>
      </form>
    </>
  );
}
