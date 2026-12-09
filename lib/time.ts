// 2026-12-08 13:43 KST
// 시각 변환(DESIGN 3.3). 배포 서버의 시간대(Vercel은 UTC)에 기대지 않는다.

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const WITH_ZONE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})$/;

// datetime-local 값(YYYY-MM-DDTHH:mm)은 한국 시각(+09:00)으로, 시간대가 붙은 값은 그대로 읽는다.
// 형식이 틀리거나 없는 날짜(2월 30일, 25시 등)면 null을 돌려준다. 돌려주는 값은 UTC ISO 문자열이다.
export function parseContestTime(input: string): string | null {
  const local = LOCAL.exec(input);
  const zoned = local ? null : WITH_ZONE.exec(input);
  const m = local ?? zoned;
  if (!m) return null;

  const [, y, mo, d, h, mi] = m;
  const sec = zoned?.[6] ?? "00";
  const zone = zoned ? zoned[7] : "+09:00";
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${sec}${zone}`);
  if (Number.isNaN(date.getTime())) return null;

  // Date는 2월 30일을 3월 2일로 넘기므로, 적힌 날짜와 시각이 그대로인지 다시 맞춰 본다.
  const wall = new Date(date.getTime() + zoneOffsetMinutes(zone) * 60_000);
  const same =
    wall.getUTCFullYear() === Number(y) &&
    wall.getUTCMonth() + 1 === Number(mo) &&
    wall.getUTCDate() === Number(d) &&
    wall.getUTCHours() === Number(h) &&
    wall.getUTCMinutes() === Number(mi);
  return same ? date.toISOString() : null;
}

// "Z", "+09:00", "-00:30" 같은 시간대 표기를 UTC와의 차이(분)로 바꾼다.
function zoneOffsetMinutes(zone: string): number {
  if (zone === "Z") return 0;
  const sign = zone.startsWith("-") ? -1 : 1;
  return sign * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(4, 6)));
}

const KST = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// 화면에 보이는 시각은 한국 시각이다(PRD D-19).
export function formatKst(iso: string): string {
  return KST.format(new Date(iso));
}

// datetime-local 칸의 처음 값(YYYY-MM-DDTHH:mm, 한국 시각). 한국은 서머타임이 없어 9시간을 더한다.
export function toKstInput(iso: string): string {
  return new Date(new Date(iso).getTime() + 9 * 60 * 60_000).toISOString().slice(0, 16);
}
