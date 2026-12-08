// 2026-12-08 15:37 KST
"use client";

import { useActionState } from "react";
import type { ResultState } from "@/app/actions";
import { playerAction } from "./actions";

export type AttemptQuestion = {
  seq: number;
  question_id: string;
  body: string;
  choices: { n: number; text: string }[];
};

const initial: ResultState = { result: "" };

// 주인이 아닌 로그인 사용자의 부분(DESIGN 6.2). 이 화면의 result는 여기 하나뿐이다.
// ready: 응시 전, attempting: 응시 중, submitted: 제출함
export function PlayerPanel(props: { contestId: string; state: string; questions: AttemptQuestion[] }) {
  const { contestId, state, questions } = props;
  const [result, formAction, pending] = useActionState(playerAction, initial);

  return (
    <>
      <p data-testid="result" aria-live="polite">
        {result.result}
      </p>

      {state === "ready" ? (
        <form action={formAction}>
          <input type="hidden" name="intent" value="start" />
          <input type="hidden" name="contest" value={contestId} />
          <button data-testid="start-attempt" type="submit" disabled={pending}>
            응시 시작
          </button>
        </form>
      ) : null}

      {state === "attempting" ? (
        <section>
          <h2>응시</h2>
          <p>제한 시간은 응시를 시작한 때부터 5분입니다. 지나서 내면 0점으로 기록됩니다.</p>
          <form action={formAction}>
            <input type="hidden" name="intent" value="submit" />
            <input type="hidden" name="contest" value={contestId} />
            {questions.map((q) => (
              <fieldset key={q.question_id} data-testid="attempt-question" className="card">
                <legend className="question-body">
                  {q.seq}. {q.body}
                </legend>
                {q.choices.map((c) => (
                  <label key={c.n} data-testid="answer-choice" className="choice">
                    <input type="radio" name={`q:${q.question_id}`} value={c.n} />
                    {c.text}
                  </label>
                ))}
              </fieldset>
            ))}
            <button data-testid="submit-answers" type="submit" disabled={pending}>
              답안 제출
            </button>
          </form>
        </section>
      ) : null}

      {state === "submitted" ? <p>이 대회의 답안을 냈습니다.</p> : null}
    </>
  );
}
