insert into public.scene_profile_items(profile_id,scene_node_id,owner_id,time_label,sort_order)
select target.id, source.scene_node_id, target.owner_id, source.time_label, source.sort_order
from public.scene_profiles target
join public.scene_profiles base on base.name='日常生活' and base.owner_id is null
join public.scene_profile_items source on source.profile_id=base.id
where target.name='周末' and target.owner_id is not null
  and not exists (
    select 1 from public.scene_profile_items existing
    where existing.profile_id=target.id
  );
