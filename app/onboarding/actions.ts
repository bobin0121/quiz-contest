// 2026-12-09 14:31 KST
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { toBlockedMessage } from "@/lib/result";
import type { ResultState } from "@/app/actions";

// 역할 고르기(DESIGN 6.3). 역할과 이름의 검사, 한 번만 고르기는 DB 함수가 최종 판정한다(2.1절).
export async function chooseRole(_prev: ResultState, formData: FormData): Promise<ResultState> {
  const role = formData.get("role");
  const name = formData.get("displayName");
  if (role !== "setter" && role !== "player") return { result: "막힘: 역할을 골라 주세요." };
  if (typeof name !== "string") return { result: "막힘: 표시 이름은 1~30자로 적어 주세요." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { result: "막힘: 로그인하지 않았습니다." };

  const { error } = await supabase.rpc("qz_choose_role", { p_role: role, p_display_name: name });
  if (error) return { result: toBlockedMessage(error) };
  // 머리글(레이아웃)의 「역할을 고르지 않음」이 남지 않게 레이아웃까지 다시 그린다.
  revalidatePath("/", "layout");
  redirect("/");
}
