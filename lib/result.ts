// 2026-12-08 13:43 KST
// DB 함수의 거부를 result 문구로 바꾼다(DESIGN 4.5, 6.3).
// DB 오류 원문(테이블 이름, SQL)은 화면에 내지 않고 QZ_BLOCKED: 뒤의 이유만 보인다.

const PREFIX = "QZ_BLOCKED:";

export function toBlockedMessage(error: { message?: string } | null): string {
  const message = error?.message ?? "";
  const at = message.indexOf(PREFIX);
  if (at === -1) return "막힘: 요청을 처리하지 못했습니다.";
  const reason = message.slice(at + PREFIX.length).trim();
  return reason ? `막힘: ${reason}` : "막힘: 요청을 처리하지 못했습니다.";
}
