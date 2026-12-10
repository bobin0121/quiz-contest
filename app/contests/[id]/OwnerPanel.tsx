// 2026-12-08 15:30 KST
"use client";

import { useActionState } from "react";
import type { ResultState } from "@/app/actions";
import { formatKst } from "@/lib/time";
import { useKeepEdits } from "@/app/useKeepEdits";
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

export type ContestAttempt = { display_name: string; status: string; started_at: string; leave_count: number };

const STATUS_LABEL: Record<string, string> = { attempting: "진행 중", submitted: "제출", late: "지각" };

const initial: ResultState = { result: "" };

// 대회 화면의 주인 부분(DESIGN 6.2, 6.6). 이 화면의 result는 여기 하나뿐이다.
export function OwnerPanel(props: {
  contestId: string;
  source: string;
  questions: SetterQuestion[];
  attempts: ContestAttempt[];
  startsInput: string;
  endsInput: string;
}) {
  const { contestId, source, questions, attempts, startsInput, endsInput } = props;
  const [state, formAction, pending] = useActionState(ownerAction, initial);
  // 처리 중에 쓴 값을 지우지 않는다. 문항 넣기만 저장 뒤 칸을 비우고, 나머지는 저장한 값을 그대로 둔다.
  const timesForm = useKeepEdits(formAction, pending, false);
  const sourceForm = useKeepEdits(formAction, pending, false);
  const questionForm = useKeepEdits(formAction, pending, true);
  const drafts = questions.filter((q) => !q.approved);
  const approved = questions.filter((q) => q.approved);

  return (
    <>
      <p data-testid="result" aria-live="polite">
        {state.result}
      </p>

      <section>
        <h2>대회 시각 고치기</h2>
        {/* 개최 칸의 표지(contest-starts 등)는 붙이지 않는다. 한 화면에 같은 표지가 둘이 되지 않게 한다(PRD D-24). */}
        <form ref={timesForm.ref} onSubmit={timesForm.onSubmit} className="stack">
          <input type="hidden" name="intent" value="times" />
          <input type="hidden" name="contest" value={contestId} />
          <label>
            시작 시각(한국 시각)
            <input name="starts" type="datetime-local" defaultValue={startsInput} required />
          </label>
          <label>
            종료 시각(한국 시각)
            <input name="ends" type="datetime-local" defaultValue={endsInput} required />
          </label>
          <button type="submit" disabled={pending}>
            시각 고치기
          </button>
        </form>
      </section>

      <section>
        <h2>자료</h2>
        <form ref={sourceForm.ref} onSubmit={sourceForm.onSubmit} className="stack">
          <input type="hidden" name="contest" value={contestId} />
          <label>
            대회의 자료(붙여 넣은 글)
            <textarea
              data-testid="source-text"
              name="source"
              rows={8}
              maxLength={20000}
              defaultValue={source}
            />
          </label>
          {/* 두 단추가 같은 자료 칸을 보낸다. AI 초안은 칸의 글을 먼저 저장한 뒤 부른다(DESIGN 6.4 1번). */}
          <div className="row">
            <button data-testid="source-save" type="submit" name="intent" value="source" disabled={pending}>
              자료 저장
            </button>
            <button data-testid="ai-draft" type="submit" name="intent" value="ai" disabled={pending}>
              {pending ? "처리 중" : "AI 초안 만들기(3개)"}
            </button>
          </div>
        </form>
      </section>

      <section>
        <h2>문항 넣기</h2>
        <form ref={questionForm.ref} onSubmit={questionForm.onSubmit} className="stack">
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
            <div className="row">
              <form action={formAction}>
                <input type="hidden" name="intent" value="approve" />
                <input type="hidden" name="contest" value={contestId} />
                <input type="hidden" name="question" value={q.id} />
                <button data-testid="question-approve" type="submit" disabled={pending}>
                  승인
                </button>
              </form>
              <DeleteButton action={formAction} contestId={contestId} questionId={q.id} pending={pending} />
            </div>
            <EditForm action={formAction} contestId={contestId} question={q} pending={pending} />
          </div>
        ))}
      </section>

      <section>
        <h2>승인한 문항({approved.length}개)</h2>
        {approved.length === 0 ? <p>승인한 문항이 없습니다.</p> : null}
        {approved.map((q) => (
          <div key={q.id} className="card">
            <QuestionDetail question={q} />
            <div className="row">
              <form action={formAction}>
                <input type="hidden" name="intent" value="unapprove" />
                <input type="hidden" name="contest" value={contestId} />
                <input type="hidden" name="question" value={q.id} />
                <button data-testid="question-unapprove" type="submit" disabled={pending}>
                  승인 취소
                </button>
              </form>
              <DeleteButton action={formAction} contestId={contestId} questionId={q.id} pending={pending} />
            </div>
          </div>
        ))}
      </section>

      <section>
        <h2>응시 목록({attempts.length}명)</h2>
        {/* 화면을 벗어난 횟수는 출제자에게 보인다(공고 2.2절 8번). 이메일과 사용자 번호는 함수가 주지 않는다. */}
        {attempts.length === 0 ? <p>아직 응시한 사람이 없습니다.</p> : null}
        <table>
          <thead>
            <tr>
              <th>이름</th>
              <th>상태</th>
              <th>시작 시각</th>
              <th>화면을 벗어난 횟수</th>
            </tr>
          </thead>
          <tbody>
            {attempts.map((a, i) => (
              <tr key={i}>
                <td>{a.display_name}</td>
                <td>{STATUS_LABEL[a.status] ?? a.status}</td>
                <td>{formatKst(a.started_at)}</td>
                <td data-testid="leave-count">{a.leave_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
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

type FormAction = (formData: FormData) => void;

// 지우기 단추. 표지를 붙이지 않는다(DESIGN 6.6).
function DeleteButton(props: { action: FormAction; contestId: string; questionId: string; pending: boolean }) {
  return (
    <form action={props.action}>
      <input type="hidden" name="intent" value="delete" />
      <input type="hidden" name="contest" value={props.contestId} />
      <input type="hidden" name="question" value={props.questionId} />
      <button type="submit" disabled={props.pending}>
        지우기
      </button>
    </form>
  );
}

// 초안 고치기 칸. 문항 양식의 표지는 붙이지 않는다. 한 화면에 같은 표지가 둘이 되지 않게 한다(DESIGN 6.6).
function EditForm(props: { action: FormAction; contestId: string; question: SetterQuestion; pending: boolean }) {
  const q = props.question;
  const form = useKeepEdits(props.action, props.pending, false);
  return (
    <details>
      <summary>고치기</summary>
      <form ref={form.ref} onSubmit={form.onSubmit} className="stack">
        <input type="hidden" name="intent" value="edit" />
        <input type="hidden" name="contest" value={props.contestId} />
        <input type="hidden" name="question" value={q.id} />
        <label>
          본문
          <textarea name="body" rows={3} maxLength={1000} defaultValue={q.body} required />
        </label>
        {[1, 2, 3, 4].map((i) => (
          <label key={i}>
            선택지 {i}
            <input name={`choice${i}`} maxLength={200} defaultValue={q.choices[i - 1]} required />
          </label>
        ))}
        <label>
          정답(선택지 번호)
          <select name="correct" defaultValue={String(q.correct_choice)}>
            {[1, 2, 3, 4].map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
        <label>
          판단 기준
          <textarea name="criterion" rows={2} maxLength={500} defaultValue={q.criterion} />
        </label>
        <label>
          근거 문장
          <textarea name="evidence" rows={2} maxLength={1000} defaultValue={q.evidence} />
        </label>
        <label>
          근거의 출처
          <input name="evidenceSource" maxLength={200} defaultValue={q.evidence_source} />
        </label>
        <button type="submit" disabled={props.pending}>
          고친 내용 저장
        </button>
      </form>
    </details>
  );
}
