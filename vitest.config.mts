// 2026-12-07 01:21 KST
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// tests/db 시험은 .env.local의 Supabase 주소, publishable 키, 채점용 비밀번호를 쓴다.
// 값은 process.env로만 읽고 화면, 로그, 시험 결과에 내지 않는다(DESIGN 8절).
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

export default defineConfig({
  // tsconfig.json의 "@/*" 경로와 같게 맞춘다.
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    environment: "node",
  },
});
