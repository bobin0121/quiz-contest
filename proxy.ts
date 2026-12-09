// 2026-12-08 13:49 KST
// 요청마다 Supabase 로그인 세션을 갱신한다(@supabase/ssr의 서버 클라이언트 방식, Next.js 16 proxy).
// 서버 컴포넌트는 쿠키를 쓸 수 없으므로, 만료된 토큰의 갱신은 여기서 한다.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // 바뀐 쿠키를 요청(뒤따르는 서버 코드가 읽음)과 응답(브라우저가 저장함) 모두에 쓴다.
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
          // 로그인 쿠키를 쓰는 응답은 캐시하지 않게 한다(라이브러리가 넘겨주는 헤더).
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  // 토큰이 만료되었으면 이 호출이 갱신한다.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 로그인했으나 역할을 고르지 않은 사용자는 역할 고르기 화면으로 보낸다(DESIGN 6.1, PRD H-02).
  // 화면을 고르는 것일 뿐이고, 역할이 없는 사용자의 쓰기는 DB 함수가 막는다.
  const path = request.nextUrl.pathname;
  if (user && path !== "/onboarding" && !path.startsWith("/auth/")) {
    const { data: profile } = await supabase.from("qz_profiles").select("role").eq("user_id", user.id).maybeSingle();
    if (!profile) {
      const redirect = NextResponse.redirect(new URL("/onboarding", request.url));
      // 갱신한 로그인 쿠키를 잃지 않게 옮겨 담는다.
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      return redirect;
    }
  }

  return response;
}

export const config = {
  // 정적 파일과 이미지에는 돌리지 않는다.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
