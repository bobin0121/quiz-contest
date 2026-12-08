// 2026-12-08 13:49 KST
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";

const ROLE_LABEL: Record<string, string> = { setter: "출제자", player: "응시자" };

// 모든 화면의 머리글. 로그인했으면 이름, 역할, 로그아웃 단추를 보인다(공고 2.6.2항).
export async function Header() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile: { display_name: string; role: string } | null = null;
  if (user) {
    // RLS 정책상 자기 행만 읽힌다(DESIGN 4.4).
    const { data } = await supabase.from("qz_profiles").select("display_name, role").eq("user_id", user.id).maybeSingle();
    profile = data;
  }

  return (
    <header className="header">
      <Link href="/">공정한 퀴즈 대회</Link>
      {user ? (
        <span className="header-user">
          {profile ? `${profile.display_name}(${ROLE_LABEL[profile.role] ?? profile.role})` : "역할을 고르지 않음"}
          <form action={signOut}>
            <button data-testid="logout" type="submit">
              로그아웃
            </button>
          </form>
        </span>
      ) : null}
    </header>
  );
}
