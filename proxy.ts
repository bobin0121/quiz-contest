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
  await supabase.auth.getUser();

  return response;
}

export const config = {
  // 정적 파일과 이미지에는 돌리지 않는다.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
