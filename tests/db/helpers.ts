// 2026-12-07 02:07 KST
// tests/db 시험이 함께 쓰는 Supabase 클라이언트.
// 모든 요청은 publishable 키로 보낸다. secret 키는 쓰지 않는다(DESIGN 3.2, 8절).
// 채점용 비밀번호는 .env.local에서만 읽고, 화면, 로그, 오류 문구에 내지 않는다.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type Account = "setter1" | "setter2" | "player1" | "player2" | "player3";

// 이메일은 공고 4.2절 1번 표 그대로다. 비밀번호는 변수 이름만 적는다.
const ACCOUNTS: Record<Account, { email: string; passwordVar: string }> = {
  setter1: { email: "haewoong150+setter1@gmail.com", passwordVar: "QZ_SETTER1_PASSWORD" },
  setter2: { email: "haewoong150+setter2@gmail.com", passwordVar: "QZ_SETTER2_PASSWORD" },
  player1: { email: "haewoong150+player1@gmail.com", passwordVar: "QZ_PLAYER1_PASSWORD" },
  player2: { email: "haewoong150+player2@gmail.com", passwordVar: "QZ_PLAYER2_PASSWORD" },
  player3: { email: "haewoong150+player3@gmail.com", passwordVar: "QZ_PLAYER3_PASSWORD" },
};

// 값이 없으면 변수 이름만 적어 멈춘다. 값은 오류 문구에 넣지 않는다.
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`.env.local에 ${name}가 없습니다.`);
  return value;
}

export function anonClient(): SupabaseClient {
  return createClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export async function signIn(who: Account): Promise<SupabaseClient> {
  const client = anonClient();
  const { email, passwordVar } = ACCOUNTS[who];
  const { error } = await client.auth.signInWithPassword({ email, password: requireEnv(passwordVar) });
  // Supabase의 오류 문구(예: Invalid login credentials)에는 비밀번호가 들어 있지 않다.
  if (error) throw new Error(`${who} 로그인 실패: ${error.message}`);
  return client;
}
