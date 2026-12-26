create table if not exists public.scene_profile_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.scene_profiles(id) on delete cascade,
  scene_node_id uuid not null references public.scene_nodes(id) on delete cascade,
  owner_id uuid references auth.users(id) on delete cascade,
  time_label text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists scene_profile_items_profile_order_idx
  on public.scene_profile_items(profile_id, owner_id, sort_order);
create index if not exists scene_profile_items_scene_node_idx
  on public.scene_profile_items(scene_node_id);

alter table public.scene_profile_items enable row level security;

create policy "users read shared and own route items"
on public.scene_profile_items for select to authenticated
using (
  (owner_id is null or owner_id = (select auth.uid()))
  and exists (
    select 1 from public.scene_profiles p
    where p.id = scene_profile_items.profile_id
      and (p.owner_id is null or p.owner_id = (select auth.uid()))
  )
);

create policy "users add items to own routes"
on public.scene_profile_items for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.scene_profiles p
    where p.id = scene_profile_items.profile_id
      and p.owner_id = (select auth.uid())
  )
);

create policy "users update own route items"
on public.scene_profile_items for update to authenticated
using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.scene_profiles p
    where p.id = scene_profile_items.profile_id
      and p.owner_id = (select auth.uid())
  )
);

create policy "users delete own route items"
on public.scene_profile_items for delete to authenticated
using (owner_id = (select auth.uid()));

grant select, insert, update, delete on public.scene_profile_items to authenticated;

update public.scene_nodes set profile_id = null where profile_id is not null;

update public.scene_nodes
set is_active = false
where label = '场景'
  and owner_id is not null
  and not exists (
    select 1 from public.scene_nodes child where child.parent_id = scene_nodes.id
  );

insert into public.scene_profile_items(profile_id, scene_node_id, owner_id, time_label, sort_order)
select p.id, child.id, null, null,
  row_number() over (order by root.sort_order, child.sort_order) * 10
from public.scene_profiles p
join public.scene_nodes root on root.label in ('家庭', '户外', '其他') and root.parent_id is null
join public.scene_nodes child on child.parent_id = root.id and child.is_active = true
where p.name = '日常生活' and p.owner_id is null
  and not exists (
    select 1 from public.scene_profile_items i
    where i.profile_id = p.id and i.scene_node_id = child.id
  );
