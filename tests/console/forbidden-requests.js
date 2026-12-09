// 2026-12-09 19:50 KST
// 작업 17: 배포 앱에 로그인한 상태의 직접 요청 시험(TEST-PLAN 4~6절, DESIGN 8절).
// 사용자가 배포 앱(https://afternoon-xi.vercel.app)에 출제자2 또는 응시자2로 로그인한 채
// 크롬 개발자 도구 콘솔에 이 파일 전체를 붙여 넣는다. 출제자1(대회 주인)과 끝난 대회에 응시한 응시자1로는 돌리지 않는다
// (응시자1은 끝난 대회의 qz_my_answers에 자기 답안이 나오는 것이 정상이다).
// 로그인 토큰은 쿠키에서 읽고 publishable 키는 사용자가 붙여 넣는다. 둘 다 요청에만 쓰고 화면에 내지 않는다.
// 2026-12-09: 사용자 브라우저 콘솔에서 붙여 넣기 오류(SyntaxError)로 실행하지 못했다. 이 코드의 항목은 tests/db로 확인한다
// (콘솔에만 있던 항목은 tests/db/console-gap.test.ts, PLAN 작업 17). 이 파일로 얻은 시험 결과는 없다.
(async () => {
  // 출제자1의 대회: 시작 전(AI 초안 배포 시험 대회), 끝나고 정답 공개가 지난 대회(2단계 배포 시험 대회)
  const BEFORE = "c1697c01-2c90-41fd-b48e-f79eb20d2939";
  const ENDED = "af009c2b-b579-44a8-9aed-b9361552e965";
  const NO_ID = "00000000-0000-0000-0000-000000000000";

  // 로그인 쿠키(sb-<ref>-auth-token, 길면 .0 .1로 나뉨, 값은 base64- 접두사)에서 프로젝트와 access_token을 꺼낸다.
  const jar = Object.fromEntries(document.cookie.split("; ").map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)]));
  const ref = Object.keys(jar).map((n) => n.match(/^sb-([a-z0-9]{20})-auth-token/)?.[1]).find(Boolean);
  if (!ref) return console.log("로그인 쿠키를 찾지 못했습니다. 배포 앱에 로그인한 뒤 다시 돌려 주세요.");
  const url = `https://${ref}.supabase.co`;
  const base = `sb-${ref}-auth-token`;
  let raw = jar[base] ?? "";
  for (let i = 0; jar[`${base}.${i}`]; i++) raw += jar[`${base}.${i}`];
  raw = decodeURIComponent(raw);
  if (raw.startsWith("base64-")) raw = atob(raw.slice(7).replace(/-/g, "+").replace(/_/g, "/"));
  let token = null;
  try {
    token = JSON.parse(raw).access_token;
  } catch {}
  if (!token) return console.log("로그인 쿠키를 찾지 못했습니다. 배포 앱에 로그인한 뒤 다시 돌려 주세요.");

  // 이 앱은 Supabase를 서버에서만 불러 브라우저 묶음에 키가 없다. 사용자가 붙여 넣는다(공개용 키, secret 키가 아님).
  const key = (prompt("Supabase publishable 키(sb_publishable_로 시작)를 붙여 넣어 주세요.") ?? "").trim();
  if (!key.startsWith("sb_publishable_")) return console.log("publishable 키가 아닙니다. secret 키는 넣지 마세요.");
  const headers = { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const call = async (method, path, body) => {
    const res = await fetch(`${url}/rest/v1/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json };
  };
  const me = await (await fetch(`${url}/auth/v1/user`, { headers })).json();
  // 대회 주인(출제자1)으로 돌리면 자료 저장이 실제로 되므로 멈춘다.
  const owner = await call("GET", `qz_contests?select=setter_id&id=eq.${BEFORE}`);
  if (owner.json?.[0]?.setter_id === me.id) return console.log("대회 주인 계정입니다. 출제자2나 응시자로 로그인해 다시 돌려 주세요.");
  const rows = [];
  const check = (name, expect, r, pass) => {
    const got = Array.isArray(r.json) ? `${r.status} 배열 ${r.json.length}개` : `${r.status} ${r.json?.code ?? ""} ${(r.json?.message ?? "").slice(0, 40)}`;
    rows.push({ 요청: name, 기대: expect, 결과: got, 통과: pass ? "통과" : "실패" });
  };
  const denied = (r) => r.json?.code === "42501";
  const blocked = (r) => typeof r.json?.message === "string" && r.json.message.startsWith("QZ_BLOCKED:");
  const empty = (r) => Array.isArray(r.json) && r.json.length === 0;

  // R-13, R-14, R-15, S-02: 모든 qz_ 테이블의 직접 쓰기
  const tables = {
    qz_profiles: ["user_id", { user_id: me.id, display_name: "가상", role: "setter" }],
    qz_contests: ["id", { setter_id: NO_ID, title: "가상", starts_at: new Date().toISOString(), ends_at: new Date().toISOString() }],
    qz_questions: ["id", { contest_id: BEFORE, body: "가상", choices: ["a", "b", "c", "d"], correct_choice: 1 }],
    qz_attempts: ["id", { contest_id: BEFORE, player_id: me.id, question_order: [] }],
    qz_responses: ["attempt_id", { attempt_id: NO_ID, question_id: NO_ID, choice: 1 }],
  };
  for (const [t, [col, row]] of Object.entries(tables)) {
    const ins = await call("POST", t, row);
    check(`${t} insert`, "42501", ins, denied(ins));
    const upd = await call("PATCH", `${t}?${col}=neq.${NO_ID}`, { [col]: NO_ID });
    check(`${t} update`, "42501", upd, denied(upd));
    const del = await call("DELETE", `${t}?${col}=neq.${NO_ID}`);
    check(`${t} delete`, "42501", del, denied(del));
  }

  // R-16, A-02, A-04, A-05: 남의 대회 정답과 자료
  for (const [label, id] of [["시작 전", BEFORE], ["끝난", ENDED]]) {
    const q = await call("GET", `qz_questions?select=*&contest_id=eq.${id}`);
    check(`${label} 대회 qz_questions select=*`, "빈 배열", q, empty(q));
    const sq = await call("POST", "rpc/qz_setter_questions", { p_contest: id });
    check(`${label} 대회 qz_setter_questions`, "막힘", sq, blocked(sq));
    const ma = await call("POST", "rpc/qz_my_answers", { p_contest: id });
    check(`${label} 대회 qz_my_answers`, "빈 배열(응시 없음)", ma, empty(ma));
  }
  const src = await call("POST", "rpc/qz_contest_source", { p_contest: BEFORE });
  check("qz_contest_source", "막힘", src, blocked(src));
  const srcCol = await call("GET", `qz_contests?select=source_text&id=eq.${BEFORE}`);
  check("qz_contests select=source_text", "42501", srcCol, denied(srcCol));

  // R-04, S-05, S-04, S-06, R-20: 남의 대회 바꾸기, 응시 목록, 문항, 이탈 기록, 역할 다시 고르기
  const later = Date.now() + 2 * 24 * 3600 * 1000;
  const times = await call("POST", "rpc/qz_update_contest_times", { p_contest: BEFORE, p_starts: new Date(later).toISOString(), p_ends: new Date(later + 600000).toISOString() });
  check("남의 대회 qz_update_contest_times", "막힘", times, blocked(times));
  const save = await call("POST", "rpc/qz_save_source", { p_contest: BEFORE, p_text: "가상" });
  check("남의 대회 qz_save_source", "막힘", save, blocked(save));
  const list = await call("POST", "rpc/qz_contest_attempts", { p_contest: ENDED });
  check("남의 대회 qz_contest_attempts", "막힘", list, blocked(list));
  const aq = await call("POST", "rpc/qz_attempt_questions", { p_contest: BEFORE });
  check("응시 없는 qz_attempt_questions", "막힘 또는 빈 배열", aq, blocked(aq) || empty(aq));
  const leave = await call("POST", "rpc/qz_record_leave", { p_contest: BEFORE });
  check("응시 없는 qz_record_leave", "막힘", leave, blocked(leave));
  const role = await call("POST", "rpc/qz_choose_role", { p_role: "setter", p_display_name: "가상" });
  check("qz_choose_role 다시 고르기", "막힘", role, blocked(role));

  console.log(`build-sha ${document.querySelector('[data-testid="build-sha"]')?.textContent}, ${new Date().toLocaleString("ko-KR")}`);
  console.table(rows);
  console.log(`통과 ${rows.filter((r) => r.통과 === "통과").length} / ${rows.length}`);
})();
