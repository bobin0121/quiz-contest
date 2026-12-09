// 2026-12-09 14:45 KST
// 작업 15: AI 응답 검사의 시험(DESIGN 6.4 5번, PRD H-09). 하나라도 형식이 틀리면 전체를 실패(null)로 본다.
import { describe, expect, test } from "vitest";
import { parseDrafts } from "@/lib/ai/drafts";

function draft(over: Record<string, unknown> = {}) {
  return {
    body: "갑도에는 무엇이 있는가?",
    choices: ["등대", "다리", "학교", "시장"],
    correct: 1,
    evidence: "가상의 섬 갑도에는 등대가 하나 있다.",
    ...over,
  };
}

const three = (over: Record<string, unknown> = {}) => JSON.stringify([draft(), draft(), draft(over)]);

describe("parseDrafts", () => {
  test("정상 배열 3개 → 3개", () => {
    const result = parseDrafts(three());
    expect(result).toHaveLength(3);
    expect(result?.[0]).toEqual(draft());
  });

  test("코드 울타리(```json)로 감싼 응답도 읽음", () => {
    expect(parseDrafts("```json\n" + three() + "\n```")).toHaveLength(3);
  });

  test("선택지 3개인 원소가 하나라도 있으면 null", () => {
    expect(parseDrafts(three({ choices: ["가", "나", "다"] }))).toBeNull();
  });

  test("정답 5 → null", () => {
    expect(parseDrafts(three({ correct: 5 }))).toBeNull();
  });

  test("정답이 글자 \"1\"이면 null", () => {
    expect(parseDrafts(three({ correct: "1" }))).toBeNull();
  });

  test("JSON이 아님 → null", () => {
    expect(parseDrafts("초안을 만들 수 없습니다.")).toBeNull();
  });

  test("배열이 아님, 빈 배열 → null", () => {
    expect(parseDrafts(JSON.stringify(draft()))).toBeNull();
    expect(parseDrafts("[]")).toBeNull();
  });

  test("본문이 1,001자 → null, 1,000자는 통과", () => {
    expect(parseDrafts(three({ body: "가".repeat(1001) }))).toBeNull();
    expect(parseDrafts(three({ body: "가".repeat(1000) }))).toHaveLength(3);
  });

  test("본문이 공백뿐 → null", () => {
    expect(parseDrafts(three({ body: "   " }))).toBeNull();
  });

  test("선택지가 201자 → null", () => {
    expect(parseDrafts(three({ choices: ["가".repeat(201), "나", "다", "라"] }))).toBeNull();
  });

  test("근거 문장이 1,001자 → null", () => {
    expect(parseDrafts(three({ evidence: "가".repeat(1001) }))).toBeNull();
  });

  test("4개 이상 → null(한 번에 3개까지, PRD D-03)", () => {
    expect(parseDrafts(JSON.stringify([draft(), draft(), draft(), draft()]))).toBeNull();
  });
});
