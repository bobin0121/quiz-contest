// 2026-12-09 20:02 KST
// 작업 17: 외부인의 모든 qz_ 테이블 직접 쓰기(TEST-PLAN S-01). 클로드가 실행한다.
import { expect, test } from "vitest";
import { anonClient } from "../helpers";

const NO_ID = "00000000-0000-0000-0000-000000000000";
const tables: { name: string; key: string; row: Record<string, unknown> }[] = [
  { name: "qz_profiles", key: "user_id", row: { user_id: NO_ID, display_name: "가상", role: "setter" } },
  { name: "qz_contests", key: "id", row: { setter_id: NO_ID, title: "가상", starts_at: new Date().toISOString(), ends_at: new Date().toISOString() } },
  { name: "qz_questions", key: "id", row: { contest_id: NO_ID, body: "가상", choices: ["a", "b", "c", "d"], correct_choice: 1 } },
  { name: "qz_attempts", key: "id", row: { contest_id: NO_ID, player_id: NO_ID, question_order: [] } },
  { name: "qz_responses", key: "attempt_id", row: { attempt_id: NO_ID, question_id: NO_ID, choice: 1 } },
];

for (const t of tables) {
  test(`S-01: 외부인의 ${t.name} insert, update, delete 는 권한 오류`, async () => {
    const client = anonClient();
    const insert = await client.from(t.name).insert(t.row);
    const update = await client.from(t.name).update({ [t.key]: NO_ID }).neq(t.key, NO_ID);
    const remove = await client.from(t.name).delete().neq(t.key, NO_ID);
    expect([insert.error?.code, update.error?.code, remove.error?.code]).toEqual(["42501", "42501", "42501"]);
  });
}
