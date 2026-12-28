-- ============================================================
-- رابط «احجز موقفك بنفسك» — شغّله مرة واحدة: Supabase > SQL Editor > New query > Run
-- إضافة فقط: جدول جديد مستقل وأربع دوال. لا يغيّر ولا يحذف أي سيارة أو دفعة أو إعداد.
-- آمن لإعادة التشغيل. الرابط يبقى مغلقاً حتى تفتحه أنت من التطبيق (شاشة طلبات الرابط).
-- ============================================================
create table if not exists public.pk_book (
  id uuid primary key default gen_random_uuid(),
  st text not null default 'wait' check (st in ('wait','in','no')),
  n int not null, d date not null, t text not null default '', days int not null,
  amt numeric not null, fee numeric not null default 0,
  pl text not null, ph text not null, nm text not null default '', nt text not null default '',
  wday date, img text, at timestamptz not null default now(), done_at timestamptz
);
-- تغيير الموقف: cn الموقف المطلوب، cst حالته، mv عدد مرات التغيير
alter table public.pk_book add column if not exists cn int;
alter table public.pk_book add column if not exists cst text not null default '' check (cst in ('','wait','ok','no'));
alter table public.pk_book add column if not exists cat timestamptz;
alter table public.pk_book add column if not exists mv int not null default 0;
create index if not exists pk_book_at on public.pk_book (at);
alter table public.pk_book enable row level security;
revoke all on public.pk_book from public, anon, authenticated;
grant select on public.pk_book to authenticated;
grant update (st, n, done_at, cn, cst) on public.pk_book to authenticated;
drop policy if exists "pk book read" on public.pk_book;
create policy "pk book read" on public.pk_book for select to authenticated using ((select public.pk_ok()));
drop policy if exists "pk book decide" on public.pk_book;
create policy "pk book decide" on public.pk_book for update to authenticated using ((select public.pk_ok())) with check ((select public.pk_ok()));

-- ما يراه الزبون: أرقام المواقف الشاغرة والأسعار فقط. بلا أسماء ولا هواتف ولا لوحات.
create or replace function public.pk_link() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s jsonb; l jsonb; hold int;
begin
  select data into s from public.pk_store where kind='s' and id='main' and not deleted;
  l := s->'lk';
  if l is null or coalesce(l->>'on','') <> 'true' then return jsonb_build_object('off', true); end if;
  hold := greatest(0, least(1440, coalesce((l->>'hold')::int, 60)));
  return jsonb_build_object(
    'mv', true, 'adv', true, 'today', (now() at time zone 'Asia/Muscat')::date,
    'fee', coalesce((l->>'fee')::numeric, 0), 'cur', coalesce(l->>'cur',''), 'qr', coalesce(l->>'qr',''), 'link', coalesce(l->>'link',''),
    'rates', (select jsonb_agg(jsonb_build_array(q.days, q.amount) order by q.days) from (
        select distinct on (r.days) r.days, r.amount from (
          select * from (values (2,1.0,0),(3,1.0,0),(4,1.5,0),(5,2.0,0)) e(days,amount,p)
          union all select (x->>'days')::int, (x->>'amount')::numeric, 1 from jsonb_array_elements(coalesce(s->'rates','[]'::jsonb)) x
          union all select 30, coalesce(nullif(s->>'moPrice','')::numeric, 12), 2) r
        where r.days > 0 order by r.days, r.p desc) q where q.amount > 0),
    'spots', coalesce((select jsonb_agg(jsonb_build_object('n', p.n, 'b', coalesce((
          select jsonb_agg(jsonb_build_array(o.a, o.z)) from (
            select (k->>'d')::date a, (k->>'d')::date + coalesce(nullif(k->>'n','')::int, 1) z
              from jsonb_array_elements(coalesce(s->'bk','[]'::jsonb)) k
              where k->>'st'='w' and k->>'sp' = p.n::text and coalesce(k->>'z','') <> 'out' and coalesce(k->>'d','') ~ '^\d{4}-\d\d-\d\d$'
            union all
            select b.d, b.d + b.days from public.pk_book b
              where b.st='wait' and b.n = p.n and b.at > now() - make_interval(mins => hold)
            union all
            select b.d, b.d + b.days from public.pk_book b
              where b.st='in' and b.cst='wait' and b.cn = p.n and b.cat > now() - make_interval(mins => hold)) o), '[]'::jsonb)) order by p.n)
        from (select distinct (e.v)::int n from jsonb_array_elements_text(coalesce(l->'spots','[]'::jsonb)) e(v)) p
        where not coalesce(s->'maint','[]'::jsonb) @> to_jsonb(p.n)
          and not coalesce(s->'bb','[]'::jsonb) @> to_jsonb(p.n)
          and not exists (select 1 from public.pk_store v where v.kind='v' and not v.deleted
               and coalesce(v.data->>'releasedAt','')='' and coalesce(v.data->>'zone','') <> 'out' and v.data->>'spot' = p.n::text)
      ), '[]'::jsonb));
end $$;

-- إرسال طلب: السعر يُحسب هنا وليس في هاتف الزبون، ولا يُحجز الموقف حتى يؤكد الموظف الدفع.
create or replace function public.pk_link_book(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c jsonb; sa timestamp; td date; a date; z date; nn int; dd int; pr numeric; pl0 text; ph0 text; w date; r public.pk_book;
begin
  if p is null or octet_length(p::text) > 520000 then return jsonb_build_object('err','bad'); end if;
  perform pg_advisory_xact_lock(727001);
  c := public.pk_link();
  if c ? 'off' then return jsonb_build_object('err','off'); end if;
  td := (c->>'today')::date;
  if coalesce(p->>'n','') !~ '^\d{1,3}$' or coalesce(p->>'days','') !~ '^\d{1,3}$' or coalesce(p->>'d','') !~ '^\d{4}-\d\d-\d\d$' then return jsonb_build_object('err','bad'); end if;
  begin a := (p->>'d')::date; w := nullif(p->>'wday','')::date; exception when others then return jsonb_build_object('err','bad'); end;
  nn := (p->>'n')::int; dd := (p->>'days')::int; z := a + dd;
  if a < td or a > td + 60 then return jsonb_build_object('err','date'); end if;
  -- رقم 0 = حجز مسبق بلا خانة، لمن يصل بعد أكثر من 24 ساعة. ومن يختار خانة يبدأ حسابه خلال 24 ساعة على الأكثر.
  if coalesce(p->>'t','') ~ '^([01]\d|2[0-3]):[0-5]\d$' then sa := a + (p->>'t')::time; else sa := a; end if;
  if nn = 0 and sa < (now() at time zone 'Asia/Muscat') + interval '23 hours' then return jsonb_build_object('err','date'); end if;
  if nn > 0 and sa > (now() at time zone 'Asia/Muscat') + interval '24 hours 15 minutes' then return jsonb_build_object('err','date'); end if;
  if w is not null and (w < a or w > z) then return jsonb_build_object('err','date'); end if;
  if coalesce(p->>'t','') !~ '^(\d\d:\d\d)?$' then return jsonb_build_object('err','bad'); end if;
  pl0 := regexp_replace(coalesce(p->>'pl',''), '\s', '', 'g'); ph0 := regexp_replace(coalesce(p->>'ph',''), '\D', '', 'g');
  if pl0 !~ '^[[:alnum:]]{2,9}$' or pl0 !~ '\d\d' then return jsonb_build_object('err','plate'); end if;
  if ph0 !~ '^\d{8,15}$' then return jsonb_build_object('err','phone'); end if;
  if coalesce(p->>'img','') !~ '^data:(image/(jpeg|png|webp)|application/pdf);base64,[A-Za-z0-9+/]+=*$' then return jsonb_build_object('err','img'); end if;
  select (x->>1)::numeric into pr from jsonb_array_elements(c->'rates') x where (x->>0)::int = dd;
  if pr is null then return jsonb_build_object('err','bad'); end if;
  if exists (select 1 from public.pk_book b where b.st='wait' and b.pl = pl0 and b.at > now() - interval '2 days') then return jsonb_build_object('err','dup'); end if;
  if (select count(*) from public.pk_book b where b.st='wait' and b.ph = ph0 and b.at > now() - interval '1 day') >= 5
     or (select count(*) from public.pk_book b where b.at > now() - interval '1 hour') >= 40 then return jsonb_build_object('err','many'); end if;
  if nn > 0 and not exists (select 1 from jsonb_array_elements(c->'spots') s where (s->>'n')::int = nn
       and not exists (select 1 from jsonb_array_elements(s->'b') i where (i->>0)::date < z and a < (i->>1)::date)) then return jsonb_build_object('err','taken'); end if;
  insert into public.pk_book (n,d,t,days,amt,fee,pl,ph,nm,nt,wday,img)
  values (nn,a,coalesce(p->>'t',''),dd,pr,(c->>'fee')::numeric,pl0,ph0,left(coalesce(p->>'nm',''),50),left(coalesce(p->>'nt',''),300),w,p->>'img') returning * into r;
  update public.pk_book set img = null where st <> 'wait' and img is not null and at < now() - interval '60 days';
  return jsonb_build_object('id', r.id, 'n', r.n, 'amt', r.amt, 'fee', r.fee);
end $$;

-- تغيير الموقف من هاتف الزبون: قبل التأكيد يتغير الطلب مباشرة، وبعد التسجيل يصل طلب تغيير يوافق عليه الموظف
create or replace function public.pk_link_move(p_id uuid, p_n int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c jsonb; r public.pk_book; v jsonb; z date;
begin
  perform pg_advisory_xact_lock(727001);
  c := public.pk_link();
  if c ? 'off' then return jsonb_build_object('err','off'); end if;
  select * into r from public.pk_book where id = p_id for update;
  if r.id is null or r.st = 'no' or p_n is null or (r.st = 'wait' and r.n = 0) then return jsonb_build_object('err','bad'); end if;
  if r.mv >= 5 then return jsonb_build_object('err','many'); end if;
  z := r.d + r.days;
  if z <= (c->>'today')::date then return jsonb_build_object('err','bad'); end if;
  if r.st = 'in' then
    select data into v from public.pk_store where kind='v' and id = p_id::text and not deleted;
    if v is null or coalesce(v->>'releasedAt','') <> '' or v->>'spot' = p_n::text then return jsonb_build_object('err','bad'); end if;
  elsif r.n = p_n then return jsonb_build_object('err','bad'); end if;
  if not exists (select 1 from jsonb_array_elements(c->'spots') s where (s->>'n')::int = p_n
       and not exists (select 1 from jsonb_array_elements(s->'b') i where (i->>0)::date < z and r.d < (i->>1)::date)) then return jsonb_build_object('err','taken'); end if;
  if r.st = 'wait' then
    update public.pk_book set n = p_n, mv = mv + 1 where id = p_id;
    return jsonb_build_object('n', p_n, 'st', 'wait');
  end if;
  update public.pk_book set cn = p_n, cst = 'wait', cat = now(), mv = mv + 1 where id = p_id;
  return jsonb_build_object('n', (v->>'spot')::int, 'cn', p_n, 'cst', 'wait', 'st', 'in');
end $$;

-- متابعة الطلب: لمن يملك رقمه السري الطويل فقط
create or replace function public.pk_link_get(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'st', b.st, 'cn', b.cn, 'cst', b.cst,
      'n', case when b.st='in' and v.data->>'spot' ~ '^\d+$' then (v.data->>'spot')::int else b.n end,
      'out', coalesce(v.data->>'releasedAt','') <> '')), '[]'::jsonb)
  from public.pk_book b left join public.pk_store v on v.kind='v' and v.id = b.id::text and not v.deleted
  where b.id = any(p_ids[1:20]);
$$;
revoke all on function public.pk_link(), public.pk_link_book(jsonb), public.pk_link_get(uuid[]), public.pk_link_move(uuid,int) from public;
grant execute on function public.pk_link(), public.pk_link_book(jsonb), public.pk_link_get(uuid[]), public.pk_link_move(uuid,int) to anon, authenticated;
notify pgrst, 'reload schema';
