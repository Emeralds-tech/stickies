-- Stickies sync schema for Supabase.
--
-- Run this once in the project's SQL editor (Dashboard -> SQL Editor).
-- It creates a per-account notes table, row-level security, and the
-- sync_notes() function the app uses to push changes.
--
-- The table stores one row per note per account. A deleted note stays as a
-- tombstone (deleted_at is set) so deletions can travel between devices.
-- Last write wins using the client's updated_at millisecond timestamp.

create table if not exists public.notes (
  user_id    uuid   not null references auth.users (id) on delete cascade,
  id         text   not null,
  text       text   not null default '',
  color      text   not null default 'yellow'
                    check (color in ('yellow', 'pink', 'blue', 'green', 'purple', 'orange')),
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  primary key (user_id, id)
);

alter table public.notes enable row level security;

drop policy if exists "notes_select_own" on public.notes;
create policy "notes_select_own"
  on public.notes
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- The app reads with select and writes only through sync_notes(), so direct
-- inserts/updates/deletes are not granted. The function checks user_id itself.
revoke all on public.notes from anon, authenticated;
grant select on public.notes to authenticated;

create or replace function public.sync_notes(p_notes jsonb)
returns setof public.notes
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_note jsonb;
begin
  if v_user_id is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  if jsonb_typeof(p_notes) is distinct from 'array' then
    raise exception 'p_notes must be an array' using errcode = '22023';
  end if;

  if jsonb_array_length(p_notes) > 500 then
    raise exception 'Too many notes in one sync' using errcode = '22023';
  end if;

  for v_note in select value from jsonb_array_elements(p_notes) loop
    if jsonb_typeof(v_note) is distinct from 'object' then
      continue;
    end if;

    if coalesce(v_note ->> 'id', '') = '' then
      continue;
    end if;

    insert into public.notes as existing (
      user_id, id, text, color, created_at, updated_at, deleted_at
    )
    values (
      v_user_id,
      v_note ->> 'id',
      coalesce(v_note ->> 'text', ''),
      case
        when v_note ->> 'color' in ('yellow', 'pink', 'blue', 'green', 'purple', 'orange')
          then v_note ->> 'color'
        else 'yellow'
      end,
      coalesce((v_note ->> 'created_at')::bigint, 0),
      coalesce((v_note ->> 'updated_at')::bigint, 0),
      nullif(v_note ->> 'deleted_at', '')::bigint
    )
    on conflict (user_id, id) do update
      set text       = excluded.text,
          color      = excluded.color,
          created_at = least(existing.created_at, excluded.created_at),
          updated_at = excluded.updated_at,
          deleted_at = excluded.deleted_at
      where excluded.updated_at > existing.updated_at;
  end loop;

  return query
    select * from public.notes where user_id = v_user_id;
end;
$$;

revoke all on function public.sync_notes(jsonb) from public, anon;
grant execute on function public.sync_notes(jsonb) to authenticated;
