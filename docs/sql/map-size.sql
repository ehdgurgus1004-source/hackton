-- 평창 지도(32x24)에서 시설과 주민 조사 점이 저장되지 않던 문제를 고친다.
-- 예전 표는 x < 16, y < 12만 받아서, 그 밖의 칸에 놓으면 서버가 저장하지 못하고 화면이 되돌아갔다.
-- 이미 만든 DB에 Supabase SQL 편집기로 한 번 실행한다. 여러 번 실행해도 안전하다.

alter table public.placements drop constraint if exists placements_x_check;
alter table public.placements drop constraint if exists placements_y_check;
alter table public.placements add constraint placements_x_check check (x >= 0 and x < 32);
alter table public.placements add constraint placements_y_check check (y >= 0 and y < 24);

alter table public.survey_marks drop constraint if exists survey_marks_x_check;
alter table public.survey_marks drop constraint if exists survey_marks_y_check;
alter table public.survey_marks add constraint survey_marks_x_check check (x >= 0 and x < 32);
alter table public.survey_marks add constraint survey_marks_y_check check (y >= 0 and y < 24);
