// 2026-12-09 14:45 KST
// 오픈라우터로 AI 문항 초안을 받는다(DESIGN 6.4 3~5번). 서버에서만 쓴다.
// 키는 OPENROUTER_API_KEY 환경 변수에서만 읽고, 화면과 로그에 내지 않는다(공고 2.7.1항, 3.2절 3번).
import { parseDrafts, type Draft } from "./drafts";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
// Vercel 함수의 제한 시간(대회 화면의 maxDuration 60초)보다 짧게 끊는다(DESIGN 6.4 4번).
export const AI_TIMEOUT_MS = 25_000;

const SYSTEM = [
  "너는 퀴즈 출제를 돕는다. 사용자가 준 자료에서만 사지선다 문항을 만든다.",
  "응답은 JSON 배열 하나만 낸다. 설명, 머리말, 코드 울타리를 붙이지 않는다.",
  '배열의 원소는 정확히 3개이고, 각 원소는 {"body": 문항 본문, "choices": [선택지 4개], "correct": 정답 선택지 번호(1~4의 정수), "evidence": 정답의 근거가 되는 문장} 형식이다.',
  "evidence는 자료에 있는 문장을 한 글자도 바꾸지 않고 그대로 옮긴다.",
  "선택지 4개는 서로 달라야 한다. 「가장」, 「최초」, 「최고」 같은 최상급 표현은 되도록 쓰지 않는다.",
  "본문은 1,000자, 선택지는 각각 200자, evidence는 1,000자를 넘지 않는다.",
].join("\n");

// 실패(네트워크 오류, 시간 초과, 오류 응답, 형식 오류)는 모두 null로 돌려준다. 원인은 화면에 구별해 알리지 않는다.
export async function requestDrafts(source: string): Promise<Draft[] | null> {
  const key = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!key || !model) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `자료:\n${source}` },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = data.choices?.[0]?.message?.content;
    return typeof content === "string" ? parseDrafts(content) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
