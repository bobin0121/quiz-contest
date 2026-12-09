// 2026-12-08 13:49 KST
"use client";

import { useActionState } from "react";
import { signIn, signInWithGithub, type ResultState } from "./actions";

const initial: ResultState = { result: "" };

// 로그인하지 않았을 때 첫 화면에 보이는 로그인 칸(PRD D-17, 공고 2.6.2항).
export function LoginForm() {
  const [state, formAction, pending] = useActionState(signIn, initial);
  const [github, githubAction, githubPending] = useActionState(signInWithGithub, initial);

  return (
    <section>
      <h2>로그인</h2>
      <form action={formAction} className="stack">
        <label>
          이메일
          <input data-testid="login-email" name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          비밀번호
          <input data-testid="login-password" name="password" type="password" autoComplete="current-password" required />
        </label>
        <button data-testid="login-submit" type="submit" disabled={pending}>
          로그인
        </button>
      </form>
      <form action={githubAction}>
        <button data-testid="login-github" type="submit" disabled={githubPending}>
          깃허브로 로그인
        </button>
      </form>
      {/* 첫 화면의 result는 하나뿐이다. 두 로그인 가운데 마지막 결과를 보인다. */}
      <p data-testid="result" aria-live="polite">
        {github.result || state.result}
      </p>
    </section>
  );
}
