-- =====================================================================
-- SUPABASE FREE TIER SCHEMA — TIẾNG ANH CÔ THƯƠNG LMS
-- Copy toàn bộ file này dán vào Supabase -> SQL Editor -> Run 1 lần duy nhất
-- =====================================================================

create extension if not exists pgcrypto;

-- 1. Bảng Lớp học
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  join_code text not null unique,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 2. Bảng Hồ sơ người dùng (Giáo viên & Học sinh)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('teacher', 'student')),
  student_code text,
  class_id uuid references public.classes(id) on delete set null,
  login_hint text,
  created_at timestamptz not null default now()
);

-- 3. Bảng Bài tập do Giáo viên up thường xuyên
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'homework',
  description text default '',
  class_id uuid references public.classes(id) on delete set null,
  time_limit_sec integer not null default 1800,
  due_at timestamptz,
  is_published boolean not null default true,
  passages jsonb not null default '[]'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 4. Bảng Kết quả làm bài / Tiến độ học sinh
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  unit_id text not null,
  unit_title text not null,
  unit_kind text not null default 'exam',
  assignment_id uuid references public.assignments(id) on delete set null,
  score_10 numeric(4,2) not null default 0,
  correct_count integer not null default 0,
  total_count integer not null default 0,
  wrong_ids jsonb not null default '[]'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  elapsed_sec integer not null default 0,
  submitted_at timestamptz not null default now(),
  unique(user_id, unit_id)
);

-- 5. Bảng Kho Kiến thức Cô Thương (cập nhật theo buổi học)
create table if not exists public.knowledge_posts (
  id uuid primary key default gen_random_uuid(),
  num integer not null default 2,
  date_label text not null default '',
  tag text not null default 'Kiến thức trọng tâm',
  title text not null,
  summary text default '',
  sections jsonb not null default '[]'::jsonb,
  is_published boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 6. Trạng thái đã ôn Kiến thức của từng học sinh
create table if not exists public.knowledge_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  kb_id text not null,
  read_at timestamptz not null default now(),
  primary key (user_id, kb_id)
);

-- Hàm helper kiểm tra giáo viên
create or replace function public.is_teacher()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'teacher'
  );
$$;

-- Hàm tra cứu lớp bằng mã lớp khi học sinh đăng ký
create or replace function public.lookup_class_by_code(p_code text)
returns table (id uuid, name text, join_code text)
language sql
security definer
stable
as $$
  select c.id, c.name, c.join_code
  from public.classes c
  where upper(trim(c.join_code)) = upper(trim(p_code))
  limit 1;
$$;

-- Bật Row-Level Security (Bảo mật chuẩn từng dòng)
alter table public.classes enable row level security;
alter table public.profiles enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.knowledge_posts enable row level security;
alter table public.knowledge_reads enable row level security;

-- Policies cho classes
drop policy if exists "classes_read_auth" on public.classes;
create policy "classes_read_auth" on public.classes
  for select to authenticated using (true);

drop policy if exists "classes_teacher_all" on public.classes;
create policy "classes_teacher_all" on public.classes
  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

-- Policies cho profiles
drop policy if exists "profiles_read_self_or_teacher" on public.profiles;
create policy "profiles_read_self_or_teacher" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_teacher());

drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self" on public.profiles
  for insert to authenticated with check (id = auth.uid() or public.is_teacher());

drop policy if exists "profiles_update_self_or_teacher" on public.profiles;
create policy "profiles_update_self_or_teacher" on public.profiles
  for update to authenticated using (id = auth.uid() or public.is_teacher());

drop policy if exists "profiles_delete_teacher" on public.profiles;
create policy "profiles_delete_teacher" on public.profiles
  for delete to authenticated using (public.is_teacher());

-- Policies cho assignments
drop policy if exists "assignments_read" on public.assignments;
create policy "assignments_read" on public.assignments
  for select to authenticated using (
    public.is_teacher()
    or (
      is_published = true
      and (
        class_id is null
        or class_id in (select class_id from public.profiles where id = auth.uid())
      )
    )
  );

drop policy if exists "assignments_teacher_write" on public.assignments;
create policy "assignments_teacher_write" on public.assignments
  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

-- Policies cho submissions
drop policy if exists "submissions_read" on public.submissions;
create policy "submissions_read" on public.submissions
  for select to authenticated using (user_id = auth.uid() or public.is_teacher());

drop policy if exists "submissions_upsert_own" on public.submissions;
create policy "submissions_upsert_own" on public.submissions
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "submissions_update_own" on public.submissions;
create policy "submissions_update_own" on public.submissions
  for update to authenticated using (user_id = auth.uid());

-- Policies cho knowledge_posts
drop policy if exists "kb_read_all" on public.knowledge_posts;
create policy "kb_read_all" on public.knowledge_posts
  for select to authenticated, anon using (is_published = true or public.is_teacher());

drop policy if exists "kb_teacher_write" on public.knowledge_posts;
create policy "kb_teacher_write" on public.knowledge_posts
  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

-- Policies cho knowledge_reads
drop policy if exists "kb_reads_own" on public.knowledge_reads;
create policy "kb_reads_own" on public.knowledge_reads
  for all to authenticated using (user_id = auth.uid() or public.is_teacher()) with check (user_id = auth.uid());

-- Cấp quyền truy cập schema/tables cho role anon & authenticated (bắt buộc với một số project Supabase mới)
grant usage on schema public to anon, authenticated;
grant select on public.knowledge_posts to anon;
grant select, insert, update, delete on public.classes, public.profiles, public.assignments, public.submissions, public.knowledge_posts, public.knowledge_reads to authenticated;
grant execute on function public.lookup_class_by_code(text) to anon, authenticated;
grant execute on function public.is_teacher() to authenticated;
