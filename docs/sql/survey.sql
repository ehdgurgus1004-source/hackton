-- 사회 1차시 주민 조사 (docs/DESIGN.md 14장 1-0). Supabase SQL 편집기에 통째로 붙여 넣어 실행한다.
-- supabase/schema.sql을 이미 실행한 DB에 더하는 것이다. 여러 번 실행해도 안전하다.
-- survey_step: 0 = 조사 안 함(기존 1단계 그대로), 1~4 = 지금 만나는 주민 번호, 5 = 종합 지도, 6 = 조사 끝(문제 찍기)

alter table public.groups
  add column if not exists survey_step int not null default 0 check (survey_step between 0 and 6);
alter table public.classes
  add column if not exists survey_step int not null default 0 check (survey_step between 0 and 6);

-- 불편한 곳에 찍은 점. 점 하나가 한 줄이다. 학생 이름은 받지 않고 자리 번호(1~4)만 남긴다.
create table if not exists public.survey_marks (
  id text primary key check (char_length(id) between 1 and 64),
  group_id uuid not null references public.groups (id) on delete cascade,
  resident_no int not null check (resident_no between 1 and 4),
  seat int not null check (seat between 1 and 4),
  x int not null check (x >= 0 and x < 32),
  y int not null check (y >= 0 and y < 24),
  memo text not null default '' check (char_length(memo) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists survey_marks_group_idx on public.survey_marks (group_id, resident_no);

alter table public.survey_marks enable row level security;

grant select, insert, update, delete on public.survey_marks to service_role;
