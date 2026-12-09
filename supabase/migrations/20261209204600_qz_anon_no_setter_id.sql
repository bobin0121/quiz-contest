-- 2026-12-09 20:46 KST
-- 작업 17 리뷰 지적 3(사용자 결정 2026-12-09): 외부인(anon)은 대회 목록과 대회 화면에 setter_id가 필요 없으므로 이 열의 읽기 권한을 거둔다.
-- 로그인한 사용자(authenticated)는 RLS 정책의 하위 질의와 주인 검사에 쓰므로 그대로 둔다.
revoke select (setter_id) on public.qz_contests from anon;
