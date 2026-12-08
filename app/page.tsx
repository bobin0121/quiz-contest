// 2026-12-08 13:49 KST
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatKst } from "@/lib/time";
import { ContestForm } from "./ContestForm";
import { LoginForm } from "./LoginForm";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isSetter = false;
  if (user) {
    const { data } = await supabase.from("qz_profiles").select("role").eq("user_id", user.id).maybeSingle();
    isSetter = data?.role === "setter";
  }

  // 시작 전, 진행 중, 끝난 대회를 모두 한 화면에 보인다. 쪽 나누기와 개수 제한은 두지 않는다(공고 2.6.1항).
  const { data: contests } = await supabase
    .from("qz_contests")
    .select("id, title, starts_at, ends_at")
    .order("starts_at", { ascending: false });

  return (
    <main>
      <h1>공정한 퀴즈 대회</h1>
      {user ? null : <LoginForm />}
      {isSetter ? <ContestForm /> : null}
      {/* 로그인한 응시자의 첫 화면에도 result를 하나 둔다(DESIGN 6.6 「각 화면에 하나」). */}
      {user && !isSetter ? <p data-testid="result" aria-live="polite"></p> : null}
      <section>
        <h2>대회 목록</h2>
        {contests && contests.length > 0 ? (
          <ul>
            {contests.map((c) => (
              <li key={c.id}>
                <Link data-testid="contest-link" href={`/contests/${c.id}`}>
                  {c.title}
                </Link>{" "}
                ({formatKst(c.starts_at)} ~ {formatKst(c.ends_at)})
              </li>
            ))}
          </ul>
        ) : (
          <p>열린 대회가 없습니다.</p>
        )}
      </section>
    </main>
  );
}
