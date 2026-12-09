// 2026-12-09 14:45 KST
// AI 응답 검사(DESIGN 6.4 5번). AI 출력은 믿지 않는다(PRD H-09).
// 글자 수 상한은 테이블 제약, DB 함수와 같은 값이다(DESIGN 4.1).

export type Draft = { body: string; choices: string[]; correct: number; evidence: string };

const MAX_DRAFTS = 3; // 한 번에 3개(PRD D-03)

function isText(value: unknown, max: number, required: boolean): value is string {
  return typeof value === "string" && value.length <= max && (!required || value.trim().length > 0);
}

// 원소 하나라도 형식이 틀리면 전체를 실패(null)로 본다.
export function parseDrafts(content: string): Draft[] | null {
  // 모델이 ```json 울타리로 감싸 보내는 경우가 있어 벗긴다.
  const text = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(data) || data.length < 1 || data.length > MAX_DRAFTS) return null;

  const drafts: Draft[] = [];
  for (const item of data) {
    if (typeof item !== "object" || item === null) return null;
    const { body, choices, correct, evidence } = item as Record<string, unknown>;
    if (!isText(body, 1000, true)) return null;
    if (!Array.isArray(choices) || choices.length !== 4 || !choices.every((c) => isText(c, 200, true))) return null;
    if (typeof correct !== "number" || !Number.isInteger(correct) || correct < 1 || correct > 4) return null;
    if (!isText(evidence, 1000, false)) return null;
    drafts.push({ body, choices: choices as string[], correct, evidence });
  }
  return drafts;
}
