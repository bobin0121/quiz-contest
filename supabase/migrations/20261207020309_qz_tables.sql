-- 2026-12-07 02:03 KST
-- 작업 2: qz_ 테이블 5개와 제약(DESIGN 4.1, 공고 2.7.3항).
-- 권한과 RLS는 이 파일에 넣지 않는다. 다음 마이그레이션(작업 3, DESIGN 4.3)에서 정한다.

create table public.qz_profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (display_name = btrim(display_name) and char_length(display_name) between 1 and 30),
  role         text not null check (role in ('setter', 'player')),
  created_at   timestamptz default now()
);

create table public.qz_contests (
  id          uuid primary key default gen_random_uuid(),
  setter_id   uuid not null references public.qz_profiles (user_id),
  title       text not null
    check (char_length(btrim(title)) >= 1 and char_length(title) <= 100),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  source_text text not null default '' check (char_length(source_text) <= 20000),
  created_at  timestamptz default now(),
  check (ends_at - starts_at between interval '6 minutes' and interval '24 hours')
);

create table public.qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references public.qz_contests (id) on delete cascade,
  body            text not null
    check (char_length(btrim(body)) >= 1 and char_length(body) <= 1000),
  -- 선택지 4개, 각 1~200자. 원소가 null이면 char_length가 null이라 검사를 통과하므로 coalesce로 막는다.
  choices         text[] not null
    check (
      array_ndims(choices) = 1
      and array_lower(choices, 1) = 1
      and array_length(choices, 1) = 4
      and coalesce(char_length(choices[1]), 0) between 1 and 200
      and coalesce(char_length(choices[2]), 0) between 1 and 200
      and coalesce(char_length(choices[3]), 0) between 1 and 200
      and coalesce(char_length(choices[4]), 0) between 1 and 200
    ),
  correct_choice  int not null check (correct_choice between 1 and 4),
  approved        boolean not null default false,
  criterion       text not null default '' check (char_length(criterion) <= 500),
  evidence        text not null default '' check (char_length(evidence) <= 1000),
  evidence_source text not null default '' check (char_length(evidence_source) <= 200),
  origin          text not null default 'manual' check (origin in ('manual', 'ai')),
  created_at      timestamptz default now()
);

create table public.qz_attempts (
  id             uuid primary key default gen_random_uuid(),
  contest_id     uuid not null references public.qz_contests (id),
  player_id      uuid not null references public.qz_profiles (user_id),
  started_at     timestamptz not null default now(),
  submitted_at   timestamptz null,
  score          int null check (score >= 0),
  leave_count    int not null default 0 check (leave_count >= 0),
  question_order jsonb not null,
  unique (contest_id, player_id)
);

create table public.qz_responses (
  attempt_id  uuid references public.qz_attempts (id) on delete cascade,
  question_id uuid references public.qz_questions (id),
  choice      int not null check (choice between 1 and 4),
  primary key (attempt_id, question_id)
);
