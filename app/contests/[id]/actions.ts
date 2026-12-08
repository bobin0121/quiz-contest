// 2026-12-08 15:30 KST
"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { toBlockedMessage } from "@/lib/result";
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

// 대회 화면의 주인 부분에 있는 양식이 모두 이 액션을 쓴다. 그래서 result가 한 곳에만 있다(DESIGN 6.2).
export async function ownerAction(_prev: ResultState, formData: FormData): Promise<ResultState> {
  const contestId = text(formData, "contest");
  const supabase = await createClient();
  const denied = await ownerError(supabase, contestId);
  if (denied) return { result: denied };

  const intent = text(formData, "intent");
  let error: { message?: string } | null = null;
  let done = "";

  if (intent === "source") {
    ({ error } = await supabase.rpc("qz_save_source", { p_contest: contestId, p_text: text(formData, "source") }));
    done = "저장: 자료를 저장했습니다.";
  } else if (intent === "question") {
    ({ error } = await supabase.rpc("qz_save_question", {
      p_contest: contestId,
      p_body: text(formData, "body"),
      p_choices: [1, 2, 3, 4].map((i) => text(formData, `choice${i}`)),
      p_correct: Number(text(formData, "correct")),
      p_criterion: text(formData, "criterion"),
      p_evidence: text(formData, "evidence"),
      p_evidence_source: text(formData, "evidenceSource"),
      p_origin: "manual",
    }));
    done = "저장: 문항을 초안으로 저장했습니다.";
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
