-- שם המשפחה שמופיע בכותרת. כל מי שיש לו את קוד המשפחה יכול לשנות אותו, ורק למשפחה שלו.
create or replace function public.set_family_name(p_name text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  hid uuid := app_private.household_id();
  clean text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if hid is null then
    raise exception 'invalid family code' using errcode = '42501';
  end if;
  if char_length(clean) not between 1 and 40 then
    raise exception 'family name must be 1-40 characters' using errcode = '22023';
  end if;
  update app_private.households set name = clean where id = hid;
  return clean;
end;
$$;

revoke all on function public.set_family_name(text) from public;
grant execute on function public.set_family_name(text) to anon, authenticated;
