// 2026-12-09 14:31 KST
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { RoleForm } from "./RoleForm";

// 로그인했으나 프로필이 없는 사용자만 보는 역할 고르기 화면(DESIGN 6.1, PRD H-02).
export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: profile } = await supabase.from("qz_profiles").select("role").eq("user_id", user.id).maybeSingle();
  if (profile) redirect("/");

  // 깃허브 사용자는 표시 이름의 처음 값으로 깃허브 사용자 이름을 채운다(PRD D-04).
  const meta = user.user_metadata ?? {};
  const raw = [meta.user_name, meta.preferred_username, meta.name].find((v) => typeof v === "string" && v.trim());
  const defaultName = typeof raw === "string" ? raw.trim().slice(0, 30) : "";

  return (
    <main>
      <h1>역할 고르기</h1>
      <p>처음 로그인했습니다. 역할과 표시 이름을 정해 주세요.</p>
      <RoleForm defaultName={defaultName} />
    </main>
  );
}
