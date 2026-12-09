// 2026-12-08 13:49 KST
"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { toBlockedMessage } from "@/lib/result";
import { parseContestTime } from "@/lib/time";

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

// 깃허브 로그인(DESIGN 6.3). 돌아올 주소는 지금 요청의 주소로 정한다(로컬과 배포에서 같은 코드).
// PKCE 코드 검증 값은 서버 클라이언트가 쿠키에 쓴다.
export async function signInWithGithub(_prev: ResultState): Promise<ResultState> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  if (!host) return { result: "실패: 깃허브 로그인을 시작하지 못했습니다." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: `${proto}://${host}/auth/callback` },
  });
  if (error || !data.url) return { result: "실패: 깃허브 로그인을 시작하지 못했습니다." };
  redirect(data.url);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// 대회 개최(DESIGN 6.3). 서버 코드가 로그인과 역할을 먼저 보고, DB 함수가 다시 검사한다(DESIGN 2절).
// 시각 칸의 값은 한국 시각으로 읽는다(공고 2.6.10항).
export async function createContest(_prev: ResultState, formData: FormData): Promise<ResultState> {
  const title = formData.get("title");
  const starts = formData.get("starts");
  const ends = formData.get("ends");
  if (typeof title !== "string" || typeof starts !== "string" || typeof ends !== "string") {
    return { result: "막힘: 대회 이름과 시각을 넣어 주세요." };
  }
  const startsAt = parseContestTime(starts);
  const endsAt = parseContestTime(ends);
  if (!startsAt || !endsAt) return { result: "막힘: 시각의 형식이 맞지 않습니다." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { result: "막힘: 로그인하지 않았습니다." };
  const { data: profile } = await supabase.from("qz_profiles").select("role").eq("user_id", user.id).maybeSingle();
  if (profile?.role !== "setter") return { result: "막힘: 출제자만 대회를 열 수 있습니다." };

  const { data: id, error } = await supabase.rpc("qz_create_contest", {
    p_title: title,
    p_starts: startsAt,
    p_ends: endsAt,
  });
  if (error || typeof id !== "string") return { result: toBlockedMessage(error) };

  redirect(`/contests/${id}`);
}
