-- ============================================================
-- دور المغسلة + رابط عامل الغسيل — إضافة فقط: جدول مستقل للدور. لا يغيّر ولا يحذف أي سيارة أو دفعة. آمن لإعادة التشغيل.
-- العامل يرى: اللوحة + موقعها أو ساعة وصولها + نوع الغسيل + الملاحظة + المتبقي للسيارات الموجودة (بلا أسماء ولا هواتف)،
-- ولا يستطيع إلا تحديد وقت الغسيل وتعليمه «تم»، ولمن يملك الرمز السري الطويل الموجود في رابطه.
-- ============================================================
-- d,t وصول العميل، here السيارة في المواقف الآن، w نوع الغسيل، wd,wt موعد الغسيل الذي يحدده العامل
create table if not exists public.pk_turn (
  id uuid primary key default gen_random_uuid(),
  d date not null, q int not null, st text not null default 'wait' check (st in ('wait','done','no')),
  pl text not null, ph text not null, nm text not null default '', nt text not null default '',
  t text not null default '', here boolean not null default false, w text not null default 'all' check (w in ('in','out','all')), wd date, wt text,
  at timestamptz not null default now(), done_at timestamptz, unique (d, q)
);
alter table public.pk_turn enable row level security;
revoke all on public.pk_turn from public, anon, authenticated;
grant select on public.pk_turn to authenticated;
grant update (st, done_at) on public.pk_turn to authenticated;
drop policy if exists "pk turn read" on public.pk_turn;
create policy "pk turn read" on public.pk_turn for select to authenticated using ((select public.pk_ok()));
drop policy if exists "pk turn decide" on public.pk_turn;
create policy "pk turn decide" on public.pk_turn for update to authenticated using ((select public.pk_ok())) with check ((select public.pk_ok()));

create or replace function public.pk_wash(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when length(coalesce(p_key,'')) >= 16 and exists (select 1 from public.pk_store s
                where s.kind='s' and s.id='main' and s.data->>'washKey' = p_key)
  then coalesce((select jsonb_agg(x.j order by x.d, x.q, x.t) from (
    select n->>'d' d, 999999 q, n->>'t' t, jsonb_build_object(
      'plate', v.data->>'plate', 'spot', v.data->>'spot', 'zone', v.data->>'zone',
      'bb', v.data->'bb', 'd', n->>'d', 't', n->>'t', 'text', n->>'text',
      'w', n->>'w', 'done', coalesce((n->>'done')::boolean,false),
      'price', v.data->'price', 'paidAmt', v.data->'paidAmt', 'paid', v.data->'paid',
      'lateFee', v.data->'lateFee', 'lateFeePaid', v.data->'lateFeePaid',
      'ad', v.data->'arrivalDate', 'at', v.data->'arrivalTime', 'days', v.data->'days') j
    from public.pk_store v
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(v.data->'notes')='array' then v.data->'notes' else '[]'::jsonb end) n
    where v.kind='v' and not v.deleted
      and coalesce(v.data->>'releasedAt','')=''
      and (n->>'w' in ('in','out','all') or (n->>'text') ~* '(غسل|غسيل|wash)')
      and coalesce(n->>'d','') >= to_char(current_date - 14,'YYYY-MM-DD')
    union all
    select coalesce(k.wd,k.d)::text, k.q, coalesce(k.wt,''), jsonb_strip_nulls(jsonb_build_object(
      'id', k.id, 'q', k.q, 'plate', k.pl, 'd', coalesce(k.wd,k.d)::text, 't', coalesce(k.wt,''), 'text', k.nt, 'w', k.w, 'done', k.st='done',
      'here', k.here, 'cd', k.d::text, 'ct', k.t,
      'spot', c.data->>'spot', 'zone', c.data->>'zone', 'bb', c.data->'bb',
      'price', c.data->'price', 'paidAmt', c.data->'paidAmt', 'paid', c.data->'paid',
      'lateFee', c.data->'lateFee', 'lateFeePaid', c.data->'lateFeePaid',
      'ad', c.data->'arrivalDate', 'at', c.data->'arrivalTime', 'days', c.data->'days'))
    from public.pk_turn k
    left join lateral (select v.data from public.pk_store v where v.kind='v' and not v.deleted
        and coalesce(v.data->>'releasedAt','')='' and v.data->>'plate' = k.pl limit 1) c on true
    where k.st <> 'no' and coalesce(k.wd,k.d) >= current_date - 14) x), '[]'::jsonb)
  else '[]'::jsonb end;
$$;
-- العامل يحدد وقت الغسيل أو يعلّمه «تم» أو يتراجع. لا يمس أي شيء آخر.
create or replace function public.pk_wash_set(p_key text, p_id uuid, p_do text, p_d text default null, p_t text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare td date := (now() at time zone 'Asia/Muscat')::date; x date;
begin
  if length(coalesce(p_key,'')) < 16 or not exists (select 1 from public.pk_store s
      where s.kind='s' and s.id='main' and s.data->>'washKey' = p_key) then return jsonb_build_object('err','key'); end if;
  if p_do = 'time' then
    if coalesce(p_d,'') !~ '^\d{4}-\d\d-\d\d$' or coalesce(p_t,'') !~ '^([01]\d|2[0-3]):[0-5]\d$' then return jsonb_build_object('err','bad'); end if;
    begin x := p_d::date; exception when others then return jsonb_build_object('err','bad'); end;
    if x < td or x > td + 14 then return jsonb_build_object('err','bad'); end if;
    perform pg_advisory_xact_lock(727002);
    if exists (select 1 from public.pk_turn k where k.wd = x and k.wt = p_t and k.st = 'wait' and k.id <> p_id) then return jsonb_build_object('err','taken'); end if;
    update public.pk_turn set wd = x, wt = p_t where id = p_id and st = 'wait';
  elsif p_do in ('done','wait') then
    update public.pk_turn set st = p_do, done_at = case when p_do='done' then now() end where id = p_id and st <> 'no';
  else return jsonb_build_object('err','bad'); end if;
  return jsonb_build_object('ok', found);
end $$;
revoke all on function public.pk_wash(text), public.pk_wash_set(text,uuid,text,text,text) from public;
grant execute on function public.pk_wash(text), public.pk_wash_set(text,uuid,text,text,text) to anon, authenticated;
notify pgrst, 'reload schema';
