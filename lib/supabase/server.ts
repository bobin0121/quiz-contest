// 2026-12-08 13:43 KST
// 서버 코드(서버 컴포넌트, 서버 액션, 라우트 핸들러)가 쓰는 Supabase 클라이언트(DESIGN 3.2).
// publishable 키와 쿠키에 든 사용자의 로그인 토큰으로 DB에 간다. secret 키는 쓰지 않는다.
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export async function createClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          // 서버 컴포넌트는 그리는 중에 쿠키를 쓸 수 없다(Next.js 16 cookies 문서).
          // 그때는 무시하고, 세션 갱신은 프록시(작업 5)와 서버 액션이 맡는다.
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {}
        },
      },
    },
  );
}
