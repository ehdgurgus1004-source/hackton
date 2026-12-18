-- 빈 땅에서 도시 만들기: DB 설계 (docs/DESIGN.md 13장)
-- Supabase SQL 편집기에 통째로 붙여 넣어 실행한다. 여러 번 실행해도 안전하다.
-- 브라우저는 DB에 직접 닿지 않는다. 모든 읽기와 쓰기는 서버(service role 키)가 한다.
-- 그래서 RLS는 켜고 정책은 만들지 않는다. (service role은 RLS를 건너뛴다)

create extension if not exists pgcrypto;

-- 학급: 코드 6자리. 6개월 뒤 삭제(expires_at)
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  open_stage int not null default 0 check (open_stage between 0 and 3),
  is_example boolean not null default false,
  expires_at timestamptz default (now() + interval '180 days'),
  created_at timestamptz not null default now()
);

-- 모둠: open_stage가 지금 열린 단계(0 = 아직 아무것도 안 열림, 1 사회, 2 가정, 3 기술)
-- 교사가 올린다. 학생이 바꾸는 길은 없다.
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  number int not null check (number between 1 and 4),
  terrain_id text not null,
  open_stage int not null default 0 check (open_stage between 0 and 3),
  read_only boolean not null default false,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (class_id, number)
);

-- 지도 배치: 시설 하나가 한 줄이다. 4명이 동시에 고쳐도 서로 덮어쓰지 않는다.
-- (group_id, x, y) 유일 = 같은 칸에 두 시설이 들어갈 수 없다.
create table if not exists public.placements (
  id text primary key check (char_length(id) between 1 and 64),
  group_id uuid not null references public.groups (id) on delete cascade,
  facility_id text not null,
  x int not null check (x >= 0 and x < 32),
  y int not null check (y >= 0 and y < 24),
  updated_by text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (group_id, x, y)
);

create table if not exists public.snapshots (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  stage int not null check (stage between 1 and 3),
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (group_id, stage)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  resident_id text not null,
  kind text not null check (kind in ('evidence', 'map', 'interview', 'rule', 'show', 'presentation')),
  role text not null check (role in ('student', 'resident')),
  text text not null,
  verdict text check (verdict in ('right', 'wrong', 'check')),
  verdict_reason text,
  flagged boolean not null default false,
  fallback boolean not null default false,
  blocked boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  resident_id text not null,
  facility_id text not null,
  relation text not null check (relation in ('within', 'beyond')),
  distance int not null,
  reason text not null default '',
  message_id uuid references public.messages (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  rule_id text,
  request_id uuid references public.requests (id) on delete set null,
  facility_id text not null,
  x int not null,
  y int not null,
  action text not null check (action in ('fix', 'keep')),
  reason text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  x int,
  y int,
  text text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.proposals (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  name text not null,
  for_whom text not null,
  category text not null,
  emoji text not null,
  answer text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  created_at timestamptz not null default now()
);

create index if not exists groups_class_idx on public.groups (class_id);
create index if not exists placements_group_idx on public.placements (group_id);
create index if not exists messages_group_idx on public.messages (group_id, created_at);
create index if not exists requests_group_idx on public.requests (group_id);
create index if not exists decisions_group_idx on public.decisions (group_id);
create index if not exists comments_group_idx on public.comments (group_id);
create index if not exists proposals_group_idx on public.proposals (group_id);

-- 모둠 state를 키 단위로 합친다. 한 번의 UPDATE라서 4명이 서로 다른 키를 동시에 저장해도 덮어쓰지 않는다.
create or replace function public.merge_group_state(p_group uuid, p_patch jsonb)
returns void
language sql
as $$
  update public.groups
     set state = state || p_patch,
         updated_at = now()
   where id = p_group;
$$;

revoke all on function public.merge_group_state(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.merge_group_state(uuid, jsonb) to service_role;

-- RLS: 켜기만 하고 정책은 만들지 않는다. service role 키를 가진 서버만 읽고 쓴다.
alter table public.classes enable row level security;
alter table public.groups enable row level security;
alter table public.placements enable row level security;
alter table public.snapshots enable row level security;
alter table public.messages enable row level security;
alter table public.requests enable row level security;
alter table public.decisions enable row level security;
alter table public.comments enable row level security;
alter table public.proposals enable row level security;

-- 서버(service_role)가 표를 읽고 쓸 수 있게 권한을 준다.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

-- 사회 1차시 주민 조사 (docs/DESIGN.md 14장 1-0). 같은 내용이 docs/sql/survey.sql에도 있다.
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
