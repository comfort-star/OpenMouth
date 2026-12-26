create table if not exists public.daily_scene_routes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  activity_date date not null,
  source_profile_id uuid references public.scene_profiles(id) on delete set null,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, activity_date)
);

create table if not exists public.daily_scene_route_items (
  id uuid primary key default gen_random_uuid(),
  daily_route_id uuid not null references public.daily_scene_routes(id) on delete cascade,
  scene_node_id uuid references public.scene_nodes(id) on delete set null,
  scene_label_snapshot text not null,
  time_label text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists daily_scene_routes_owner_date_idx
  on public.daily_scene_routes(owner_id, activity_date);
create index if not exists daily_scene_route_items_route_order_idx
  on public.daily_scene_route_items(daily_route_id, sort_order);
create index if not exists daily_scene_route_items_scene_node_idx
  on public.daily_scene_route_items(scene_node_id);

alter table public.daily_scene_routes enable row level security;
alter table public.daily_scene_route_items enable row level security;

create policy "users manage their own daily scene routes"
on public.daily_scene_routes for all to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

create policy "users read own daily route items"
on public.daily_scene_route_items for select to authenticated
using (exists (
  select 1 from public.daily_scene_routes r
  where r.id = daily_scene_route_items.daily_route_id
    and r.owner_id = (select auth.uid())
));

create policy "users add own daily route items"
on public.daily_scene_route_items for insert to authenticated
with check (exists (
  select 1 from public.daily_scene_routes r
  where r.id = daily_scene_route_items.daily_route_id
    and r.owner_id = (select auth.uid())
));

create policy "users update own daily route items"
on public.daily_scene_route_items for update to authenticated
using (exists (
  select 1 from public.daily_scene_routes r
  where r.id = daily_scene_route_items.daily_route_id
    and r.owner_id = (select auth.uid())
))
with check (exists (
  select 1 from public.daily_scene_routes r
  where r.id = daily_scene_route_items.daily_route_id
    and r.owner_id = (select auth.uid())
));

create policy "users delete own daily route items"
on public.daily_scene_route_items for delete to authenticated
using (exists (
  select 1 from public.daily_scene_routes r
  where r.id = daily_scene_route_items.daily_route_id
    and r.owner_id = (select auth.uid())
));

grant select, insert, update, delete on public.daily_scene_routes to authenticated;
grant select, insert, update, delete on public.daily_scene_route_items to authenticated;
