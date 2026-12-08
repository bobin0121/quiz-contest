// 2026-12-08 13:49 KST
import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "./LoginForm";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main>
      <h1>공정한 퀴즈 대회</h1>
      {user ? null : <LoginForm />}
    </main>
  );
}
