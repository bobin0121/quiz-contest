// 2026-12-08 15:30 KST
"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { toBlockedMessage } from "@/lib/result";
import { parseContestTime } from "@/lib/time";
import { requestDrafts } from "@/lib/ai/openrouter";
import type { ResultState } from "@/app/actions";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

// 서버 코드가 로그인과 주인 여부를 먼저 본다. 최종 판정은 DB 함수가 한다(DESIGN 2절, 6.3).
async function ownerError(supabase: SupabaseClient, contestId: string): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "막힘: 로그인하지 않았습니다.";
  const { data } = await supabase.from("qz_contests").select("setter_id").eq("id", contestId).maybeSingle();
  if (!data) return "막힘: 없는 대회입니다.";
  if (data.setter_id !== user.id) return "막힘: 자기가 만든 대회만 고칠 수 있습니다.";
  return null;
}

// 문항 양식과 고치기 칸이 함께 쓰는 칸 이름.
function questionFields(formData: FormData) {
  return {
    p_body: text(formData, "body"),
    p_choices: [1, 2, 3, 4].map((i) => text(formData, `choice${i}`)),
    p_correct: Number(text(formData, "correct")),
    p_criterion: text(formData, "criterion"),
    p_evidence: text(formData, "evidence"),
    p_evidence_source: text(formData, "evidenceSource"),
  };
}

// 대회 화면의 주인 부분에 있는 양식이 모두 이 액션을 쓴다. 그래서 result가 한 곳에만 있다(DESIGN 6.2).
export async function ownerAction(_prev: ResultState, formData: FormData): Promise<ResultState> {
  const contestId = text(formData, "contest");
  const supabase = await createClient();
  const denied = await ownerError(supabase, contestId);
  if (denied) return { result: denied };

  const intent = text(formData, "intent");
  let error: { message?: string } | null = null;
  let done = "";

  if (intent === "ai") return { result: await makeAiDrafts(supabase, contestId, text(formData, "source")) };

  if (intent === "source") {
    ({ error } = await supabase.rpc("qz_save_source", { p_contest: contestId, p_text: text(formData, "source") }));
    done = "저장: 자료를 저장했습니다.";
  } else if (intent === "question") {
    ({ error } = await supabase.rpc("qz_save_question", {
      p_contest: contestId,
      ...questionFields(formData),
      p_origin: "manual",
    }));
    done = "저장: 문항을 초안으로 저장했습니다.";
  } else if (intent === "edit") {
    ({ error } = await supabase.rpc("qz_update_question", {
      p_question: text(formData, "question"),
      ...questionFields(formData),
    }));
    done = "저장: 초안을 고쳤습니다.";
  } else if (intent === "delete") {
    ({ error } = await supabase.rpc("qz_delete_question", { p_question: text(formData, "question") }));
    done = "저장: 문항을 지웠습니다.";
  } else if (intent === "unapprove") {
    ({ error } = await supabase.rpc("qz_unapprove_question", { p_question: text(formData, "question") }));
    done = "저장: 승인을 취소했습니다. 문항은 초안으로 돌아갔습니다.";
  } else if (intent === "times") {
    // 시각 칸의 값은 한국 시각으로 읽는다(공고 2.6.10항). 조건 검사는 DB 함수가 한다(D-24).
    const startsAt = parseContestTime(text(formData, "starts"));
    const endsAt = parseContestTime(text(formData, "ends"));
    if (!startsAt || !endsAt) return { result: "막힘: 시각의 형식이 맞지 않습니다." };
    ({ error } = await supabase.rpc("qz_update_contest_times", { p_contest: contestId, p_starts: startsAt, p_ends: endsAt }));
    done = "저장: 대회 시각을 고쳤습니다.";
  } else if (intent === "approve") {
    ({ error } = await supabase.rpc("qz_approve_question", { p_question: text(formData, "question") }));
    done = "저장: 문항을 승인했습니다.";
  } else {
    return { result: "막힘: 알 수 없는 요청입니다." };
  }

  if (error) return { result: toBlockedMessage(error) };
  revalidatePath(`/contests/${contestId}`);
  return { result: done };
}

const AI_FAILED = "실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.";

// AI 초안(DESIGN 6.4). 오류 원문과 키는 화면과 로그에 남기지 않는다.
async function makeAiDrafts(supabase: SupabaseClient, contestId: string, source: string): Promise<string> {
  // 1. 자료 칸의 글을 먼저 저장한다. 비었으면 저장도 호출도 하지 않는다(PRD D-03-b).
  if (!source.trim()) return "실패: 자료를 먼저 넣어 주세요.";
  const saved = await supabase.rpc("qz_save_source", { p_contest: contestId, p_text: source });
  if (saved.error) return toBlockedMessage(saved.error);

  // 2. 저장된 자료를 다시 읽어 이 글로만 AI를 부른다.
  const { data: stored } = await supabase.rpc("qz_contest_source", { p_contest: contestId });
  if (typeof stored !== "string" || !stored.trim()) return "실패: 자료를 먼저 넣어 주세요.";

  // 3~5. 오픈라우터 호출, 시간 제한, 형식 검사. 하나라도 틀리면 전체 실패다(PRD H-09).
  const drafts = await requestDrafts(stored);
  revalidatePath(`/contests/${contestId}`);
  if (!drafts) return AI_FAILED;

  // 6. 초안으로 저장한다. 판단 기준과 근거의 출처는 비워 둔다(PRD D-03). 승인 조건은 승인할 때 걸린다.
  let count = 0;
  for (const d of drafts) {
    const { error } = await supabase.rpc("qz_save_question", {
      p_contest: contestId,
      p_body: d.body,
      p_choices: d.choices,
      p_correct: d.correct,
      p_criterion: "",
      p_evidence: d.evidence,
      p_evidence_source: "",
      p_origin: "ai",
    });
    if (error) break;
    count++;
  }
  return count > 0 ? `저장: 초안 ${count}개를 만들었습니다.` : AI_FAILED;
}

// 응시 시작과 제출(DESIGN 6.3). 시각, 점수, 지각 여부는 DB 함수가 정한다(2.2절 5, 6번).
export async function playerAction(_prev: ResultState, formData: FormData): Promise<ResultState> {
  const contestId = text(formData, "contest");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { result: "막힘: 로그인하지 않았습니다." };

  const intent = text(formData, "intent");
  if (intent === "start") {
    const { data: profile } = await supabase.from("qz_profiles").select("role").eq("user_id", user.id).maybeSingle();
    if (profile?.role !== "player") return { result: "막힘: 응시자만 응시할 수 있습니다." };
    const { error } = await supabase.rpc("qz_start_attempt", { p_contest: contestId });
    if (error) return { result: toBlockedMessage(error) };
    revalidatePath(`/contests/${contestId}`);
    return { result: "저장: 응시를 시작했습니다. 제한 시간은 5분입니다." };
  }

  if (intent === "submit") {
    // 라디오 이름은 q:<문항 id>, 값은 섞기 전 선택지 번호다. 고르지 않은 문항은 보내지 않는다.
    const answers: { q: string; c: number }[] = [];
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("q:") && typeof value === "string") answers.push({ q: key.slice(2), c: Number(value) });
    }
    const { data, error } = await supabase.rpc("qz_submit_attempt", { p_contest: contestId, p_answers: answers });
    if (error) return { result: toBlockedMessage(error) };
    revalidatePath(`/contests/${contestId}`);
    if (data === "late") return { result: "지각: 제한 시간 5분이 지나 0점으로 기록했습니다." };
    return { result: "제출: 답안을 냈습니다." };
  }

  return { result: "막힘: 알 수 없는 요청입니다." };
}

// 화면 이탈 기록(DESIGN 6.3, 6.5). 늘리는 요청만 보내고, 새 횟수는 DB 함수가 정한다. 실패는 조용히 무시한다.
export async function recordLeave(contestId: string): Promise<number | null> {
  if (typeof contestId !== "string") return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qz_record_leave", { p_contest: contestId });
  return error || typeof data !== "number" ? null : data;
}
