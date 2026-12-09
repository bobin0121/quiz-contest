// 2026-12-09 14:31 KST
// 깃허브 로그인에서 돌아오는 라우트 핸들러(DESIGN 6.1). 받은 코드를 세션으로 바꾸고,
// 프로필이 없으면 역할 고르기 화면으로, 있으면 첫 화면으로 보낸다.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (!code) return NextResponse.redirect(`${origin}/`);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(`${origin}/`);

  const { data: profile } = await supabase.from("qz_profiles").select("role").eq("user_id", data.user.id).maybeSingle();
  return NextResponse.redirect(`${origin}${profile ? "/" : "/onboarding"}`);
}
