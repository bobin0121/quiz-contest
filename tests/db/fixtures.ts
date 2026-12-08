// 2026-12-08 15:37 KST
// tests/db 시험이 함께 쓰는 준비: 출제자가 곧 시작하는 대회를 열고 문항을 승인한다.
// 만든 대회와 문항은 지우지 않는다(PLAN 11절 1번).
import type { SupabaseClient } from "@supabase/supabase-js";

const SOURCE = "가상의 섬 갑도에는 등대가 하나 있다. 을도에는 다리가 둘 있다. 병도에는 학교가 셋 있다.";

export type ReadyContest = { id: string; startsAt: number; correct: Map<string, number> };

// startInMs 뒤에 시작하고 lengthMs 동안 열리는 대회에 승인한 문항 approvedCount개를 둔다.
export async function contestWithQuestions(
  setter: SupabaseClient,
  title: string,
  approvedCount: number,
  startInMs = 20_000,
  lengthMs = 6 * 60_000,
): Promise<ReadyContest> {
  const startsAt = Date.now() + startInMs;
  const { data: id, error } = await setter.rpc("qz_create_contest", {
    p_title: title,
    p_starts: new Date(startsAt).toISOString(),
    p_ends: new Date(startsAt + lengthMs).toISOString(),
  });
  if (error) throw new Error(error.message);
  const saveSource = await setter.rpc("qz_save_source", { p_contest: id, p_text: SOURCE });
  if (saveSource.error) throw new Error(saveSource.error.message);

  const correct = new Map<string, number>();
  for (let i = 1; i <= approvedCount; i++) {
    const answer = ((i - 1) % 4) + 1;
    const { data: qid, error: saveError } = await setter.rpc("qz_save_question", {
      p_contest: id,
      p_body: `시험 문항 ${i}: 갑도에 있는 것은?`,
      p_choices: [`등대 ${i}`, `다리 ${i}`, `학교 ${i}`, `시장 ${i}`],
      p_correct: answer,
      p_criterion: "",
      p_evidence: "가상의 섬 갑도에는 등대가 하나 있다.",
      p_evidence_source: "시험용 가상 자료",
      p_origin: "manual",
    });
    if (saveError) throw new Error(saveError.message);
    const approve = await setter.rpc("qz_approve_question", { p_question: qid });
    if (approve.error) throw new Error(approve.error.message);
    correct.set(qid as string, answer);
  }
  return { id: id as string, startsAt, correct };
}

export async function waitUntil(time: number): Promise<void> {
  const ms = time - Date.now();
  if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
}
