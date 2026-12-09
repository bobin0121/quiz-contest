// 2026-12-08 15:37 KST
"use client";

import { useActionState } from "react";
import type { ResultState } from "@/app/actions";
import { playerAction } from "./actions";
import { LeaveTracker } from "./LeaveTracker";

export type AttemptQuestion = {
  seq: number;
  question_id: string;
  body: string;
  choices: { n: number; text: string }[];
};

export type MyAnswer = {
  seq: number;
  body: string;
  choices: { n: number; text: string }[];
  my_choice: number | null;
  correct_choice: number | null;
  score: number;
  late: boolean;
};

const initial: ResultState = { result: "" };

// 주인이 아닌 로그인 사용자의 부분(DESIGN 6.2). 이 화면의 result는 여기 하나뿐이다.
// ready: 응시 전, attempting: 응시 중, submitted: 제출함
export function PlayerPanel(props: {
  contestId: string;
  state: string;
  questions: AttemptQuestion[];
  answers: MyAnswer[];
  revealAt: string;
  leaveCount: number;
}) {
  const { contestId, state, questions, answers, revealAt, leaveCount } = props;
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
          <LeaveTracker contestId={contestId} initialCount={leaveCount} />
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

      <section>
        <h2>내 답안</h2>
        {state === "submitted" && answers.length > 0 ? (
          <MyAnswers answers={answers} revealAt={revealAt} />
        ) : (
          // 제출 전에는 my-answers를 두지 않는다(PRD D-23-b).
          <p>제출한 답안이 없음</p>
        )}
      </section>
    </>
  );
}

// 내 답안(공고 2.3절 2번, 2.6.7항). 정답 번호는 DB 함수가 정답 공개 시각 뒤에만 준다.
// 공개 전에는 행 안에 정답이나 맞고 틀림에 관한 글을 두지 않는다.
function MyAnswers({ answers, revealAt }: { answers: MyAnswer[]; revealAt: string }) {
  const revealed = answers.some((a) => a.correct_choice !== null);
  const textOf = (a: MyAnswer, n: number | null) => a.choices.find((c) => c.n === n)?.text ?? "";

  return (
    <div data-testid="my-answers">
      <p>
        내 점수: <span data-testid="my-score">{answers[0].score}</span>점
        {answers[0].late ? " (제한 시간 5분이 지나 낸 답안이라 0점입니다.)" : ""}
      </p>
      {revealed ? null : <p>문항별 정답은 {revealAt}부터 보입니다.</p>}
      <ol>
        {answers.map((a) => (
          <li key={a.seq} data-testid="my-answer-row" className="card">
            <p className="question-body">{a.body}</p>
            <p>
              내가 고른 선택지: <span data-testid="my-choice">{a.my_choice === null ? "(고르지 않음)" : textOf(a, a.my_choice)}</span>
            </p>
            {a.correct_choice !== null ? (
              <p>
                정답: <span data-testid="correct-choice">{textOf(a, a.correct_choice)}</span>
              </p>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
