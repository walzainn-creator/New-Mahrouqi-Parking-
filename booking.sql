-- ============================================================
-- رابط الزبائن: حجز الدور للمغسلة + الحجز المسبق — شغّله مرة واحدة: Supabase > SQL Editor > New query > Run
-- إضافة فقط: جدولان مستقلان ودوالهما. لا يغيّر ولا يحذف أي سيارة أو دفعة أو إعداد.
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
    'mv', true, 'adv', true, 'turn', true, 'today', (now() at time zone 'Asia/Muscat')::date,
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

-- حجز الدور للمغسلة من رابط الزبون: بياناته وموعد وصوله ونوع الغسيل فقط. وقت الغسيل يحدده العامل. لا يرى أي سيارة غير سيارته.
create or replace function public.pk_link_turn(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c jsonb; n0 timestamp := now() at time zone 'Asia/Muscat'; td date := n0::date; a date; h boolean; t0 text; w0 text; pl0 text; ph0 text; r public.pk_turn;
begin
  if p is null or octet_length(p::text) > 4000 then return jsonb_build_object('err','bad'); end if;
  perform pg_advisory_xact_lock(727002);
  c := public.pk_link();
  if c ? 'off' then return jsonb_build_object('err','off'); end if;
  h := coalesce(p->>'here','') = 'true';
  if h then a := td; t0 := '';
  else
    if coalesce(p->>'d','') !~ '^\d{4}-\d\d-\d\d$' or coalesce(p->>'t','') !~ '^([01]\d|2[0-3]):[0-5]\d$' then return jsonb_build_object('err','date'); end if;
    begin a := (p->>'d')::date; exception when others then return jsonb_build_object('err','date'); end;
    t0 := p->>'t';
    if a > td + 6 or a + t0::time < n0 - interval '15 minutes' then return jsonb_build_object('err','date'); end if;
  end if;
  w0 := case when p->>'w' in ('in','out') then p->>'w' else 'all' end;
  pl0 := regexp_replace(coalesce(p->>'pl',''), '\s', '', 'g'); ph0 := regexp_replace(coalesce(p->>'ph',''), '\D', '', 'g');
  if pl0 !~ '^[[:alnum:]]{2,9}$' or pl0 !~ '\d\d' then return jsonb_build_object('err','plate'); end if;
  if ph0 !~ '^\d{8,15}$' then return jsonb_build_object('err','phone'); end if;
  if exists (select 1 from public.pk_turn k where coalesce(k.wd,k.d) >= td and k.pl = pl0 and k.st = 'wait') then return jsonb_build_object('err','tdup'); end if;
  if (select count(*) from public.pk_turn k where k.ph = ph0 and k.at > now() - interval '1 day') >= 8
     or (select count(*) from public.pk_turn k where k.at > now() - interval '1 hour') >= 60 then return jsonb_build_object('err','many'); end if;
  insert into public.pk_turn (d,q,t,here,w,pl,ph,nm,nt)
  values (a, coalesce((select max(k.q) from public.pk_turn k where k.d = a),0) + 1, t0, h, w0, pl0, ph0, left(coalesce(p->>'nm',''),50), left(coalesce(p->>'nt',''),300)) returning * into r;
  return jsonb_build_object('id', r.id, 'd', r.d);
end $$;
-- متابعة الطلب وإلغاؤه: لمن يملك رقمه السري الطويل فقط
create or replace function public.pk_link_turns(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'st', t.st, 'wd', t.wd, 'wt', t.wt)), '[]'::jsonb)
  from public.pk_turn t where t.id = any(p_ids[1:20]);
$$;
create or replace function public.pk_link_turn_x(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.pk_turn set st = 'no', done_at = now() where id = p_id and st = 'wait';
  return jsonb_build_object('ok', found);
end $$;
revoke all on function public.pk_link_turn(jsonb), public.pk_link_turns(uuid[]), public.pk_link_turn_x(uuid) from public;
grant execute on function public.pk_link_turn(jsonb), public.pk_link_turns(uuid[]), public.pk_link_turn_x(uuid) to anon, authenticated;
notify pgrst, 'reload schema';
