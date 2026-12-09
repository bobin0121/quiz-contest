// 2026-12-09 14:35 KST
// 작업 12: 정답 공개 뒤 내 답안 시험(공고 2.3절 1, 2번). 종료 시각 + 300초를 기다리므로 12분쯤 걸린다.
// 사용자가 자기 터미널에서 `npx.cmd vitest run tests/db/answers.slow.test.ts`로 실행한다.
// (`npm.cmd run test:db:slow -- answers`는 이름 거르기가 「또는」으로 붙어 느린 시험 전부와 answers.test.ts까지 돈다.)
import { expect, test } from "vitest";
import { contestWithQuestions, waitUntil } from "./fixtures";
import { signIn } from "./helpers";

test(
  "정답 공개 전에는 정답 번호가 null, 종료 시각 + 300초 뒤에는 정답 번호가 나옴",
  async () => {
    const [setter1, player3] = await Promise.all([signIn("setter1"), signIn("player3")]);
    const lengthMs = 6 * 60_000;
    const contest = await contestWithQuestions(setter1, "시험 대회(정답 공개)", 5, 20_000, lengthMs);
    await waitUntil(contest.startsAt + 2000);

    expect((await player3.rpc("qz_start_attempt", { p_contest: contest.id })).error).toBeNull();
    const { data: rows } = await player3.rpc("qz_attempt_questions", { p_contest: contest.id });
    const answers = (rows as { question_id: string }[]).map((r) => ({ q: r.question_id, c: 1 }));
    expect((await player3.rpc("qz_submit_attempt", { p_contest: contest.id, p_answers: answers })).data).toBe("submitted");

    const endsAt = contest.startsAt + lengthMs;
    await waitUntil(endsAt + 60_000);
    const before = await player3.rpc("qz_my_answers", { p_contest: contest.id });
    expect(before.data).toHaveLength(5);
    expect((before.data as { correct_choice: number | null }[]).every((r) => r.correct_choice === null)).toBe(true);

    await waitUntil(endsAt + 305_000);
    const after = await player3.rpc("qz_my_answers", { p_contest: contest.id });
    expect(after.error).toBeNull();
    const list = after.data as { correct_choice: number | null }[];
    expect(list).toHaveLength(5);
    expect(list.every((r) => r.correct_choice !== null && r.correct_choice >= 1 && r.correct_choice <= 4)).toBe(true);
  },
  14 * 60_000,
);
