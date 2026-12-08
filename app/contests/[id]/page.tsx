// 2026-12-08 14:13 KST
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatKst } from "@/lib/time";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 대회 화면(DESIGN 6.2). 대회 정보는 외부인도 본다(공고 2.1절).
export default async function ContestPage({ params }: PageProps<"/contests/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: contest } = await supabase
    .from("qz_contests")
    .select("id, title, starts_at, ends_at")
    .eq("id", id)
    .maybeSingle();
  if (!contest) notFound();

  return (
    <main>
      <h1>{contest.title}</h1>
      <p>
        시작 시각: {formatKst(contest.starts_at)}
        <br />
        종료 시각: {formatKst(contest.ends_at)}
      </p>
      <p data-testid="result" aria-live="polite"></p>
    </main>
  );
}
