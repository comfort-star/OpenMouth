-- Parent English Agent: multi-user foundation
-- Apply with Supabase CLI or paste into Supabase SQL Editor.
create extension if not exists pgcrypto;

-- Profiles are created automatically for authenticated users.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  timezone text not null default 'Asia/Tokyo',
  locale text not null default 'zh-CN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Shared scene taxonomy (owner_id is null) plus user-created private nodes.
create table if not exists public.scene_nodes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  parent_id uuid references public.scene_nodes(id) on delete set null,
  domain text not null check (domain in ('家庭', '户外', '其他')),
  label text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists scene_nodes_parent_idx on public.scene_nodes(parent_id);
create index if not exists scene_nodes_owner_idx on public.scene_nodes(owner_id);

-- One card represents one communicative intent. Main expression is singular;
-- alternatives live in card_variants and never compete at the same level.
create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  scene_node_id uuid references public.scene_nodes(id) on delete set null,
  scene_path_snapshot text not null default '',
  meaning text not null,
  main_expression text,
  attempted_expression text,
  notes text,
  status text not null default 'active'
    check (status in ('active', 'archived')),
  due_at timestamptz not null default now(),
  interval_days integer not null default 1 check (interval_days >= 1),
  repetition_count integer not null default 0 check (repetition_count >= 0),
  lapse_count integer not null default 0 check (lapse_count >= 0),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cards_owner_due_idx
  on public.cards(owner_id, due_at) where status = 'active';
create index if not exists cards_owner_scene_idx on public.cards(owner_id, scene_node_id);
create index if not exists cards_owner_created_idx on public.cards(owner_id, created_at desc);

create table if not exists public.card_tags (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  tag text not null,
  created_at timestamptz not null default now(),
  unique(card_id, tag)
);
create index if not exists card_tags_owner_tag_idx on public.card_tags(owner_id, tag);

create table if not exists public.card_variants (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  expression text not null,
  source text not null default 'user'
    check (source in ('user', 'ai', 'import')),
  note text,
  created_at timestamptz not null default now(),
  unique(card_id, expression)
);

-- Every review attempt is immutable history; current scheduling state lives on cards.
create table if not exists public.review_logs (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  outcome text not null check (outcome in ('success', 'struggled', 'skipped')),
  prompt_snapshot text not null,
  expression_snapshot text,
  interval_before integer not null,
  interval_after integer not null,
  reviewed_at timestamptz not null default now()
);
create index if not exists review_logs_owner_time_idx
  on public.review_logs(owner_id, reviewed_at desc);

-- Captures retain the original moment, even if the card is later edited.
create table if not exists public.capture_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid references public.cards(id) on delete set null,
  scene_path_snapshot text not null default '',
  meaning_snapshot text not null,
  attempted_expression_snapshot text,
  captured_at timestamptz not null default now()
);
create index if not exists capture_events_owner_time_idx
  on public.capture_events(owner_id, captured_at desc);

create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_filename text,
  status text not null default 'preview'
    check (status in ('preview', 'committed', 'cancelled', 'failed')),
  total_rows integer not null default 0,
  inserted_rows integer not null default 0,
  duplicate_rows integer not null default 0,
  created_at timestamptz not null default now(),
  committed_at timestamptz
);

-- In-app reminders are generated from due cards. Future push delivery can
-- reuse this table by adding delivery channels and provider metadata.
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.cards(id) on delete cascade,
  scheduled_for timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'seen', 'dismissed', 'sent')),
  created_at timestamptz not null default now(),
  unique(card_id, scheduled_for)
);
create index if not exists reminders_owner_pending_idx
  on public.reminders(owner_id, scheduled_for) where status = 'pending';

-- Updated-at helper.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists cards_set_updated_at on public.cards;
create trigger cards_set_updated_at before update on public.cards
for each row execute function public.set_updated_at();

-- RLS: every personal row is scoped to auth.uid().
alter table public.profiles enable row level security;
alter table public.scene_nodes enable row level security;
alter table public.cards enable row level security;
alter table public.card_tags enable row level security;
alter table public.card_variants enable row level security;
alter table public.review_logs enable row level security;
alter table public.capture_events enable row level security;
alter table public.import_batches enable row level security;
alter table public.reminders enable row level security;

create policy "profiles own read" on public.profiles for select using (id = auth.uid());
create policy "profiles own update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "scene nodes readable if shared or own" on public.scene_nodes
for select using (owner_id is null or owner_id = auth.uid());
create policy "users create own scene nodes" on public.scene_nodes
for insert with check (owner_id = auth.uid());
create policy "users update own scene nodes" on public.scene_nodes
for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "users delete own scene nodes" on public.scene_nodes
for delete using (owner_id = auth.uid());

create policy "cards own select" on public.cards for select using (owner_id = auth.uid());
create policy "cards own insert" on public.cards for insert with check (
  owner_id = auth.uid() and (
    scene_node_id is null or exists (
      select 1 from public.scene_nodes n
      where n.id = scene_node_id and (n.owner_id is null or n.owner_id = auth.uid())
    )
  )
);
create policy "cards own update" on public.cards for update using (owner_id = auth.uid()) with check (
  owner_id = auth.uid() and (
    scene_node_id is null or exists (
      select 1 from public.scene_nodes n
      where n.id = scene_node_id and (n.owner_id is null or n.owner_id = auth.uid())
    )
  )
);
create policy "cards own delete" on public.cards for delete using (owner_id = auth.uid());

create policy "tags own select" on public.card_tags for select using (owner_id = auth.uid());
create policy "tags own insert" on public.card_tags for insert with check (
  owner_id = auth.uid() and exists (select 1 from public.cards c where c.id = card_id and c.owner_id = auth.uid())
);
create policy "tags own update" on public.card_tags for update using (owner_id = auth.uid()) with check (
  owner_id = auth.uid() and exists (select 1 from public.cards c where c.id = card_id and c.owner_id = auth.uid())
);
create policy "tags own delete" on public.card_tags for delete using (owner_id = auth.uid());

create policy "variants own select" on public.card_variants for select using (owner_id = auth.uid());
create policy "variants own insert" on public.card_variants for insert with check (
  owner_id = auth.uid() and exists (select 1 from public.cards c where c.id = card_id and c.owner_id = auth.uid())
);
create policy "variants own update" on public.card_variants for update using (owner_id = auth.uid()) with check (
  owner_id = auth.uid() and exists (select 1 from public.cards c where c.id = card_id and c.owner_id = auth.uid())
);
create policy "variants own delete" on public.card_variants for delete using (owner_id = auth.uid());

create policy "review logs own select" on public.review_logs for select using (owner_id = auth.uid());
create policy "review logs own insert" on public.review_logs for insert with check (
  owner_id = auth.uid() and exists (select 1 from public.cards c where c.id = card_id and c.owner_id = auth.uid())
);

create policy "capture events own select" on public.capture_events for select using (owner_id = auth.uid());
create policy "capture events own insert" on public.capture_events for insert with check (
  owner_id = auth.uid() and (
    card_id is null or exists (select 1 from public.cards c where c.id = card_id and c.owner_id = auth.uid())
  )
);

create policy "import batches own select" on public.import_batches for select using (owner_id = auth.uid());
create policy "import batches own insert" on public.import_batches for insert with check (owner_id = auth.uid());
create policy "import batches own update" on public.import_batches for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "reminders own select" on public.reminders for select using (owner_id = auth.uid());
create policy "reminders own insert" on public.reminders for insert with check (
  owner_id = auth.uid() and exists (select 1 from public.cards c where c.id = card_id and c.owner_id = auth.uid())
);
create policy "reminders own update" on public.reminders for update using (owner_id = auth.uid()) with check (
  owner_id = auth.uid() and exists (select 1 from public.cards c where c.id = card_id and c.owner_id = auth.uid())
);
create policy "reminders own delete" on public.reminders for delete using (owner_id = auth.uid());

-- Seed a shared scene taxonomy. Shared rows have owner_id = NULL and are read-only to users.
insert into public.scene_nodes (owner_id, parent_id, domain, label, sort_order)
select null, null, d.domain, d.label, d.ord
from (values ('家庭','家庭',1),('户外','户外',2),('其他','其他',3)) as d(domain,label,ord)
where not exists (
  select 1 from public.scene_nodes n where n.owner_id is null and n.parent_id is null and n.label = d.label
);


-- Expand the shared scene catalog to four levels:
-- domain -> daily time/routine -> physical location -> concrete activity.
create unique index if not exists scene_nodes_shared_parent_label_uq
  on public.scene_nodes(parent_id, label) where owner_id is null;

insert into public.scene_nodes (owner_id, parent_id, domain, label, sort_order)
select null, root.id, root.domain, t.label, t.ord
from public.scene_nodes root
cross join (values
  ('家庭','早晨出门前',1),('家庭','早餐时间',2),('家庭','白天居家',3),
  ('家庭','午睡前后',4),('家庭','晚间洗漱',5),('家庭','睡前',6),
  ('户外','外出途中',1),('户外','户外玩耍',2)
) as t(domain,label,ord)
where root.owner_id is null and root.parent_id is null and root.domain=t.domain
on conflict do nothing;

insert into public.scene_nodes (owner_id, parent_id, domain, label, sort_order)
select null, time_node.id, time_node.domain, loc.label, loc.ord
from public.scene_nodes time_node
cross join (values
  ('家庭','早晨出门前','卧室',1),('家庭','早晨出门前','浴室',2),('家庭','早晨出门前','玄关',3),
  ('家庭','早餐时间','餐桌',1),('家庭','白天居家','客厅',1),('家庭','白天居家','厨房',2),
  ('家庭','白天居家','浴室',3),('家庭','午睡前后','卧室',1),('家庭','晚间洗漱','浴室',1),
  ('家庭','睡前','卧室',1),('户外','外出途中','楼道 / 电梯',1),('户外','外出途中','街道',2),
  ('户外','外出途中','商店 / 超市',3),('户外','外出途中','餐厅',4),
  ('户外','户外玩耍','公园入口',1),('户外','户外玩耍','滑梯旁',2),('户外','户外玩耍','秋千旁',3),
  ('户外','户外玩耍','沙坑',4),('户外','户外玩耍','草地',5),('户外','户外玩耍','游乐场',6)
) as loc(domain,time_label,label,ord)
where time_node.owner_id is null and time_node.label=loc.time_label and time_node.domain=loc.domain
on conflict do nothing;

insert into public.scene_nodes (owner_id, parent_id, domain, label, sort_order)
select null, place_node.id, place_node.domain, act.label, act.ord
from public.scene_nodes place_node
cross join (values
 ('家庭','玄关','穿鞋',1),('家庭','玄关','穿外套',2),('家庭','玄关','拿包',3),('家庭','玄关','告别',4),
 ('家庭','卧室','起床',1),('家庭','卧室','换衣服',2),('家庭','卧室','整理床铺',3),('家庭','卧室','穿睡衣',4),
 ('家庭','浴室','刷牙',1),('家庭','浴室','洗脸',2),('家庭','浴室','洗手',3),('家庭','浴室','洗澡',4),('家庭','浴室','擦手',5),
 ('家庭','餐桌','坐好',1),('家庭','餐桌','吃早餐',2),('家庭','餐桌','喝水',3),('家庭','餐桌','使用餐具',4),
 ('家庭','客厅','收玩具',1),('家庭','客厅','读绘本',2),('家庭','客厅','搭积木',3),
 ('家庭','厨房','洗水果',1),('家庭','厨房','准备食物',2),('家庭','厨房','等待食物',3),
 ('户外','滑梯旁','排队',1),('户外','滑梯旁','轮流玩',2),('户外','滑梯旁','滑下来',3),
 ('户外','秋千旁','荡秋千',1),('户外','秋千旁','推高一点',2),('户外','秋千旁','停下来',3),
 ('户外','沙坑','装沙',1),('户外','沙坑','倒沙',2),('户外','沙坑','分享玩具',3),
 ('户外','草地','跑步',1),('户外','草地','追泡泡',2),('户外','草地','捡树叶',3),
 ('户外','街道','牵手',1),('户外','街道','过马路',2),('户外','街道','观察车辆',3),
 ('户外','商店 / 超市','挑选物品',1),('户外','商店 / 超市','放进购物篮',2),('户外','商店 / 超市','结账',3),
 ('户外','餐厅','点餐',1),('户外','餐厅','等待',2),('户外','餐厅','吃饭',3),('户外','餐厅','擦嘴',4)
) as act(domain,place_label,label,ord)
where place_node.owner_id is null and place_node.parent_id is not null
  and place_node.label=act.place_label and place_node.domain=act.domain
on conflict do nothing;
