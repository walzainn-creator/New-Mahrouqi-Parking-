-- ============================================================
-- رابط عامل الغسيل (قراءة فقط) — شغّله مرة واحدة، ومرة بعد تحديث المبالغ: Supabase > SQL Editor > New query > Run
-- إضافة فقط: لا يغيّر ولا يحذف أي بيانات، ولا يفتح الجدول للزوار.
-- يعيد فقط: اللوحة + الموقف + ملاحظات الغسيل + ما يلزم لحساب المبلغ المتبقي ورسوم التأخير للسيارات الموجودة حالياً (بلا أسماء ولا هواتف)،
-- ولمن يملك الرمز السري الطويل الموجود في رابط العامل.
-- ============================================================
create or replace function public.pk_wash(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'plate', v.data->>'plate', 'spot', v.data->>'spot', 'zone', v.data->>'zone',
      'bb', v.data->'bb', 'd', n->>'d', 't', n->>'t', 'text', n->>'text',
      'w', n->>'w', 'done', coalesce((n->>'done')::boolean,false),
      'price', v.data->'price', 'paidAmt', v.data->'paidAmt', 'paid', v.data->'paid',
      'lateFee', v.data->'lateFee', 'lateFeePaid', v.data->'lateFeePaid',
      'ad', v.data->'arrivalDate', 'at', v.data->'arrivalTime', 'days', v.data->'days'
    ) order by n->>'d', n->>'t'), '[]'::jsonb)
  from public.pk_store v
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(v.data->'notes')='array' then v.data->'notes' else '[]'::jsonb end) n
  where v.kind='v' and not v.deleted
    and coalesce(v.data->>'releasedAt','')=''
    and (n->>'w' in ('in','out','all') or (n->>'text') ~* '(غسل|غسيل|wash)')
    and coalesce(n->>'d','') >= to_char(current_date - 14,'YYYY-MM-DD')
    and length(coalesce(p_key,'')) >= 16
    and exists (select 1 from public.pk_store s
                where s.kind='s' and s.id='main' and s.data->>'washKey' = p_key);
$$;
revoke all on function public.pk_wash(text) from public;
grant execute on function public.pk_wash(text) to anon, authenticated;
notify pgrst, 'reload schema';
