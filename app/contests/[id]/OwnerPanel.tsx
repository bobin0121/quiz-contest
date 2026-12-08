// 2026-12-08 15:30 KST
"use client";

import { useActionState } from "react";
import type { ResultState } from "@/app/actions";
import { ownerAction } from "./actions";

export type SetterQuestion = {
  id: string;
  body: string;
  choices: string[];
  correct_choice: number;
  approved: boolean;
  criterion: string;
  evidence: string;
  evidence_source: string;
};

const initial: ResultState = { result: "" };

// 대회 화면의 주인 부분(DESIGN 6.2, 6.6). 이 화면의 result는 여기 하나뿐이다.
export function OwnerPanel(props: { contestId: string; source: string; questions: SetterQuestion[] }) {
  const { contestId, source, questions } = props;
  const [state, formAction, pending] = useActionState(ownerAction, initial);
  const drafts = questions.filter((q) => !q.approved);
  const approved = questions.filter((q) => q.approved);

  return (
    <>
      <p data-testid="result" aria-live="polite">
        {state.result}
      </p>

      <section>
        <h2>자료</h2>
        <form action={formAction} className="stack">
          <input type="hidden" name="intent" value="source" />
          <input type="hidden" name="contest" value={contestId} />
          <label>
            대회의 자료(붙여 넣은 글)
            <textarea
              key={source}
              data-testid="source-text"
              name="source"
              rows={8}
              maxLength={20000}
              defaultValue={source}
            />
          </label>
          <button data-testid="source-save" type="submit" disabled={pending}>
            자료 저장
          </button>
        </form>
      </section>

      <section>
        <h2>문항 넣기</h2>
        <form action={formAction} className="stack">
          <input type="hidden" name="intent" value="question" />
          <input type="hidden" name="contest" value={contestId} />
          <label>
            본문
            <textarea data-testid="question-body" name="body" rows={3} maxLength={1000} required />
          </label>
          {[1, 2, 3, 4].map((i) => (
            <label key={i}>
              선택지 {i}
              <input data-testid={`question-choice-${i}`} name={`choice${i}`} maxLength={200} required />
            </label>
          ))}
          <label>
            정답(선택지 번호)
            <select data-testid="question-correct" name="correct" defaultValue="1">
              {[1, 2, 3, 4].map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
          </label>
          <label>
            판단 기준(최상급 표현이 있으면 무엇으로 잰 것인지, 언제 기준인지)
            <textarea data-testid="question-criterion" name="criterion" rows={2} maxLength={500} />
          </label>
          <label>
            근거 문장(자료에서 그대로 따온 문장)
            <textarea data-testid="question-evidence" name="evidence" rows={2} maxLength={1000} />
          </label>
          <label>
            근거의 출처(자료를 어디서 가져왔는지)
            <input data-testid="question-evidence-source" name="evidenceSource" maxLength={200} />
          </label>
          <button data-testid="question-save" type="submit" disabled={pending}>
            저장
          </button>
        </form>
      </section>

      <section>
        <h2>초안({drafts.length}개)</h2>
        {drafts.length === 0 ? <p>초안이 없습니다.</p> : null}
        {drafts.map((q) => (
          <div key={q.id} className="card">
            <QuestionDetail question={q} />
            <form action={formAction}>
              <input type="hidden" name="intent" value="approve" />
              <input type="hidden" name="contest" value={contestId} />
              <input type="hidden" name="question" value={q.id} />
              <button data-testid="question-approve" type="submit" disabled={pending}>
                승인
              </button>
            </form>
          </div>
        ))}
      </section>

      <section>
        <h2>승인한 문항({approved.length}개)</h2>
        {approved.length === 0 ? <p>승인한 문항이 없습니다.</p> : null}
        {approved.map((q) => (
          <div key={q.id} className="card">
            <QuestionDetail question={q} />
          </div>
        ))}
      </section>
    </>
  );
}

function QuestionDetail({ question: q }: { question: SetterQuestion }) {
  return (
    <>
      <p className="question-body">{q.body}</p>
      <ol>
        {q.choices.map((c, i) => (
          <li key={i}>
            {c}
            {i + 1 === q.correct_choice ? " (정답)" : ""}
          </li>
        ))}
      </ol>
      <dl>
        <dt>판단 기준</dt>
        <dd>{q.criterion || "(없음)"}</dd>
        <dt>근거 문장</dt>
        <dd>{q.evidence || "(없음)"}</dd>
        <dt>근거의 출처</dt>
        <dd>{q.evidence_source || "(없음)"}</dd>
      </dl>
    </>
  );
}
