// 2026-12-08 13:49 KST
"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ResultState = { result: string };

const LOGIN_FAILED = "막힘: 이메일 또는 비밀번호가 맞지 않습니다.";

// 채점용 이메일, 비밀번호 로그인(PRD 4.1, DESIGN 6.3).
// 실패 원인(없는 계정, 틀린 비밀번호)은 구별해 알리지 않는다.
export async function signIn(_prev: ResultState, formData: FormData): Promise<ResultState> {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return { result: LOGIN_FAILED };
  }
  if (email.length > 320 || password.length > 200) return { result: LOGIN_FAILED };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { result: LOGIN_FAILED };

  redirect("/");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
