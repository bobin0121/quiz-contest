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

// Supabase 로그인에는 IP마다 5분에 30번의 한도가 있다. 그래서 한 시험 파일 안에서는 계정마다 한 번만 로그인하고,
// 그 클라이언트를 다시 쓴다. vitest는 파일마다 모듈을 새로 읽으므로(isolate 기본값) 이 저장소는 파일 하나 안에서만 산다.
// 계정마다 클라이언트가 따로이고 세션을 저장하지 않으므로(persistSession: false, 메모리 저장소) 계정끼리 인증 상태가 섞이지 않는다.
// 시험 코드에는 signOut처럼 인증 상태를 바꾸는 호출이 없다(2026-12-09 grep으로 확인).
const sessions = new Map<Account, Promise<SupabaseClient>>();

export function signIn(who: Account): Promise<SupabaseClient> {
  let session = sessions.get(who);
  if (!session) {
    session = logIn(who);
    sessions.set(who, session);
    // 실패한 로그인은 남기지 않는다. 다음 호출이 다시 로그인한다.
    session.catch(() => sessions.delete(who));
  }
  return session;
}

async function logIn(who: Account): Promise<SupabaseClient> {
  const client = anonClient();
  const { email, passwordVar } = ACCOUNTS[who];
  const { data, error } = await client.auth.signInWithPassword({ email, password: requireEnv(passwordVar) });
  // Supabase의 오류 문구(예: Invalid login credentials)에는 비밀번호가 들어 있지 않다.
  if (error) throw new Error(`${who} 로그인 실패: ${error.message}`);
  // 로그인한 계정이 요청한 계정과 같은지 본다(계정이 섞이지 않았다는 확인).
  if (data.user?.email !== email) throw new Error(`${who} 로그인 결과의 계정이 다릅니다.`);
  return client;
}
