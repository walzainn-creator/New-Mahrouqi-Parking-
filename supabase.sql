-- ============================================================
-- قواعد بيانات مواقف السيارات - الإصدار 3
-- شغّله مرة واحدة: Supabase > SQL Editor > New query > Run
-- آمن لإعادة التشغيل ولا يمسّ بيانات موجودة.
-- ============================================================

create table if not exists public.pk_store (
  kind text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);
alter table public.pk_store add column if not exists updated_by uuid;

-- فهارس لتوسيع السعة وسرعة البحث
create index if not exists pk_store_upd   on public.pk_store (updated_at);
create index if not exists pk_store_kind  on public.pk_store (kind);
create index if not exists pk_store_plate on public.pk_store ((data->>'plate')) where kind = 'v';
create index if not exists pk_store_data  on public.pk_store using gin (data jsonb_path_ops);

-- حماية من الكتابة القديمة: إذا وصل تعديل أقدم من المخزّن لا يستبدله
create or replace function public.pk_touch() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if coalesce(nullif(new.data->>'ts','')::numeric, 0) < coalesce(nullif(old.data->>'ts','')::numeric, 0) then
      new.data := old.data;
      new.deleted := old.deleted;
    end if;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

drop trigger if exists pk_touch on public.pk_store;
create trigger pk_touch before insert or update on public.pk_store
for each row execute function public.pk_touch();

-- سجل تدقيق: من غيّر ماذا ومتى (يفيد في تتبع أي تعارض أو فقدان)
create table if not exists public.pk_log (
  n bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by uuid,
  op text,
  kind text,
  id text,
  old_data jsonb,
  new_data jsonb
);
create index if not exists pk_log_at on public.pk_log (at);
create index if not exists pk_log_id on public.pk_log (kind, id);

create or replace function public.pk_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.data = new.data and old.deleted = new.deleted then
    return null;
  end if;
  insert into public.pk_log (by, op, kind, id, old_data, new_data)
  values (auth.uid(), tg_op, coalesce(new.kind, old.kind), coalesce(new.id, old.id),
          case when tg_op <> 'INSERT' then old.data end,
          case when tg_op <> 'DELETE' then new.data end);
  return null;
end $$;

drop trigger if exists pk_audit on public.pk_store;
create trigger pk_audit after insert or update or delete on public.pk_store
for each row execute function public.pk_audit();

-- تنظيف السجل القديم عند الحاجة:  select public.pk_purge_log(180);
create or replace function public.pk_purge_log(days int default 180) returns void
language sql security definer set search_path = public as $$
  delete from public.pk_log where at < now() - make_interval(days => days);
$$;

-- عرض جاهز للتقارير والتصدير من لوحة Supabase
create or replace view public.pk_visits_v with (security_invoker = true) as
select
  id,
  data->>'plate'        as plate,
  data->>'spot'         as spot,
  data->>'customerName' as customer,
  data->>'phone'        as phone,
  data->>'arrivalDate'  as arrival_date,
  nullif(data->>'price','')::numeric            as price,
  coalesce(nullif(data->>'paidAmt','')::numeric, 0) as paid_amt,
  data->>'releasedAt'   as released_at,
  coalesce((data->>'bb')::boolean, false)       as bb,
  deleted,
  updated_at
from public.pk_store
where kind = 'v';

-- الحسابات المسموح لها: كل الحسابات الموجودة الآن (أنت وصاحب العمل).
-- أي حساب جديد يُنشأ بعد ذلك لا يرى شيئاً حتى تضيفه بنفسك بهذا السطر:
--   insert into public.pk_users select id from auth.users where email = 'البريد' on conflict do nothing;
create table if not exists public.pk_users (uid uuid primary key);
insert into public.pk_users
  select id from auth.users where not exists (select 1 from public.pk_users)
  on conflict do nothing;
alter table public.pk_users enable row level security;
revoke all on public.pk_users from anon, authenticated;

create or replace function public.pk_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pk_users where uid = auth.uid());
$$;
revoke all on function public.pk_ok() from public, anon;
grant execute on function public.pk_ok() to authenticated;

-- تنظيف السجل من لوحة Supabase فقط
revoke all on function public.pk_purge_log(int) from public, anon, authenticated;

-- الصلاحيات: الحسابات المسموح لها فقط، ولا وصول للزوار
alter table public.pk_store enable row level security;
alter table public.pk_log   enable row level security;

drop policy if exists "pk authenticated only" on public.pk_store;
create policy "pk authenticated only" on public.pk_store
  for all to authenticated using ((select public.pk_ok())) with check ((select public.pk_ok()));

drop policy if exists "pk log read" on public.pk_log;
create policy "pk log read" on public.pk_log
  for select to authenticated using ((select public.pk_ok()));

revoke all on public.pk_store from anon;
revoke all on public.pk_log   from anon;

-- بطاقة العميل المباشرة: تعيد بطاقة سيارة واحدة فقط لمن يملك رقمها السري الطويل
-- (لا يمكن بها عرض قائمة السيارات ولا البحث باللوحة أو الهاتف، ولا التعديل)
create or replace function public.pk_card(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'now', now(),
    'plate', data->'plate', 'name', data->'customerName', 'phone', data->'phone',
    'spot', data->'spot', 'zone', data->'zone', 'days', data->'days',
    'date', data->'arrivalDate', 'time', data->'arrivalTime',
    'price', data->'price', 'paidAmt', data->'paidAmt', 'paid', data->'paid',
    'lateFee', data->'lateFee', 'lateFeePaid', data->'lateFeePaid',
    'releasedAt', data->'releasedAt')
  from public.pk_store
  where kind = 'v' and id = p_id::text and not deleted;
$$;
revoke all on function public.pk_card(uuid) from public;
grant execute on function public.pk_card(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
