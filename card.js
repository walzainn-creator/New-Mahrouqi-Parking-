/* بطاقة العميل — رسم موحّد للتطبيق ولصفحة العميل (card.html) — Design Wail Elzain */
(function(){
const PAY='99788638',PAYN='خالد المحروقي',PAYE='Khalid Al Mahrouqi',TEL='96897093518',FEE='300 بيسة عن كل يوم تأخير',P2=n=>String(n).padStart(2,'0'),lri=t=>'\u2066'+t+'\u2069',r3=x=>Math.round(x*1000)/1000;
const money=n=>(+n||0).toLocaleString('en',{maximumFractionDigits:3}),tel=t=>lri('+'+t.slice(0,3)+' '+t.slice(3));
const DOW=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const nDays=n=>n===1?'يوم واحد':n===2?'يومان':n>=3&&n<=10?n+' أيام':n+' يوماً';
const KIND={reg:'بطاقة موقف',due:'تذكير بموعد المغادرة',late:'تنبيه تأخير',out:'إيصال تسليم'};
const F=['k','ref','plate','tel','name','spot','out','days','date','time','price','got','late','fee','rel','lf','lfp'];
const enc=o=>{let s='';new TextEncoder().encode(JSON.stringify(F.map(f=>o[f]??''))).forEach(b=>s+=String.fromCharCode(b));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const dec=t=>{try{const a=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));if(!Array.isArray(a)||(a.length!==F.length&&a.length!==F.length-2))return null;const o={};F.forEach((f,i)=>o[f]=a[i]);if(!KIND[o.k]||!/^\d{4}-\d\d-\d\d$/.test(o.date))return null;for(const f of['plate','name','tel','spot','ref'])o[f]=String(o[f]).slice(0,60);return o}catch(e){return null}};
const dayS=d=>DOW[d.getDay()],dateS=d=>lri(P2(d.getDate())+'/'+P2(d.getMonth()+1)+'/'+d.getFullYear()),timeS=d=>lri((d.getHours()%12||12)+':'+P2(d.getMinutes()))+(d.getHours()<12?' ص':' م');
const full=(d,t)=>dayS(d)+' '+dateS(d)+(t?' – '+timeS(d):'');
/* بيانات مباشرة من السحابة -> بطاقة محسوبة بتوقيت مسقط الآن */
const RATE=0.3,om=t=>new Date(new Date(t).getTime()+(240+new Date(t).getTimezoneOffset())*6e4),ymd=d=>d.getFullYear()+'-'+P2(d.getMonth()+1)+'-'+P2(d.getDate());
const wa=p=>{let d=String(p||'').replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/\D/g,'').replace(/^00/,'');if(d.length===8)d='968'+d;return(d.startsWith('968')?d.length===11:d.length>=10&&d.length<=15)?d:''};
/* رسوم التأخير للعرض في البطاقة: lf = المبلغ، lfp = 1 إذا دُفعت */
const feeOf=(pr,got,lateFee,paid,late,rel)=>{if(+lateFee)return{lf:+lateFee,lfp:paid?1:0};if(got>pr+1e-9)return{lf:r3(got-pr),lfp:1};if(!rel&&late>0)return{lf:r3(late*RATE),lfp:0};return{lf:0,lfp:0}};
function live(j,id){const now=om(j.now||Date.now()),a=new Date(j.date+'T'+(j.time||'00:00')),e=new Date(a);e.setDate(e.getDate()+(+j.days||0));const rel=j.releasedAt?om(j.releasedAt):null,late=rel||now<=e?0:Math.max(0,Math.round((new Date(ymd(now)+'T00:00')-new Date(ymd(e)+'T00:00'))/864e5)),pr=+j.price||0,k=rel?'out':late>0?'late':ymd(now)>=ymd(e)?'due':'reg';
 return{k,ref:id.replace(/-/g,'').slice(0,6).toUpperCase(),plate:String(j.plate??''),tel:wa(j.phone),name:String(j.name||''),spot:j.spot??'',out:j.zone==='out'?1:0,days:+j.days||0,date:j.date,time:j.time||'',price:pr,got:j.paidAmt!=null?+j.paidAmt||0:j.paid?pr:0,late,fee:k==='late'||k==='out'?(j.lateFeePaid?0:+j.lateFee||r3(late*RATE)):0,rel:rel?ymd(rel)+'T'+P2(rel.getHours())+':'+P2(rel.getMinutes()):'',...feeOf(pr,j.paidAmt!=null?+j.paidAmt||0:j.paid?pr:0,j.lateFee,j.lateFeePaid,late,rel),upd:now}}
/* رابط العميل المباشر: عنوان المشروع والمفتاح العام ورقم البطاقة السري، بصيغة قصيرة */
const HD='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',b6=s=>btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),ub=s=>atob(s.replace(/-/g,'+').replace(/_/g,'/'));
const jwt=(ref,i,x,sig)=>HD+'.'+b6(JSON.stringify({iss:'supabase',ref,role:'anon',iat:i,exp:x}))+'.'+sig,UU=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
/* الرابط القصير: عنوان المشروع ومفتاحه العام محفوظان هنا، فيبقى في الرابط رقم البطاقة السري فقط */
const DU='https://frhskpgpfpshnacrouyz.supabase.co',DK='sb_publishable_X6Vi44q8XiDLeHol1uH9vQ_0vOlfw5U';
const idS=id=>b6(String.fromCharCode(...id.replace(/-/g,'').match(/../g).map(h=>parseInt(h,16)))),idL=s=>[...ub(s)].map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
const liveEnc=(url,key,id)=>{if(url===DU&&key===DK&&UU.test(id))return idS(id);const m=/^https:\/\/([a-z0-9]+)\.supabase\.co$/.exec(url||'');if(!m||!UU.test(id)||!key)return'';let K='k~'+key;try{const p=key.split('.');if(p.length===3){const j=JSON.parse(ub(p[1]));if(j.role!=='anon')return'';if(jwt(m[1],j.iat,j.exp,p[2])===key)K='j~'+j.iat.toString(36)+'~'+j.exp.toString(36)+'~'+p[2]}else if(/^sb_secret_/.test(key))return''}catch(e){return''}return'L~'+m[1]+'~'+id.replace(/-/g,'')+'~'+K};
const liveDec=h=>{if(/^[A-Za-z0-9_-]{22}$/.test(h))return{url:DU,key:DK,id:idL(String(h))};const p=String(h).split('~');if(p[0]!=='L'||!/^[a-z0-9]+$/.test(p[1]||'')||!/^[0-9a-f]{32}$/i.test(p[2]||''))return null;const id=p[2].replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5'),key=p[3]==='j'?jwt(p[1],parseInt(p[4],36),parseInt(p[5],36),p.slice(6).join('~')):p.slice(4).join('~');return key?{url:'https://'+p[1]+'.supabase.co',key,id}:null};
async function fetchCard(c){const h={apikey:c.key,'Content-Type':'application/json'};if(/^eyJ/.test(c.key))h.Authorization='Bearer '+c.key;const r=await fetch(c.url+'/rest/v1/rpc/pk_card',{method:'POST',headers:h,body:JSON.stringify({p_id:c.id}),cache:'no-store'});if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;throw e}return r.json()}
function info(o){const a=new Date(o.date+'T'+(o.time||'00:00')),e=new Date(a);e.setDate(e.getDate()+(+o.days||0));const pr=+o.price||0,g=+o.got||0,r=r3(Math.max(0,pr-g)),hi='عميلنا العزيز'+(o.name?' '+o.name:'');
 const fee=+o.fee||0,tot=r3(r+fee);
 return{a,e,t:!!o.time,fee,tot,lf:+o.lf||0,lfp:+o.lfp?1:0,rel:o.rel?new Date(o.rel):null,rem:r,st:o.k==='late'&&fee>0?'متأخر':r<=0&&g>0?'مدفوع':g>0?'مدفوع جزئياً':pr>0?'غير مدفوع':'—',spot:(o.out?'out-P ':'')+o.spot,hi,
 intro:{reg:'أهلاً وسهلاً بك، سيارتك في أيدٍ أمينة',due:'نذكّرك بأن موعد مغادرة سيارتك قد حان',late:'انتهى موعد مغادرة سيارتك',out:'تم تسليم سيارتك، وشكراً لثقتك بنا'}[o.k],
 warn:{reg:'نرجو التكرم باستلام السيارة في موعدها المحدد، ونحيطكم علماً بأنه في حال التأخر يُحتسب تلقائياً مبلغ '+FEE+'.',due:'نرجو التكرم باستلام السيارة في الموعد المحدد، ففي حال التأخر يُحتسب تلقائياً مبلغ '+FEE+'.',late:'نرجو التكرم باستلام السيارة في أقرب وقت، حيث يُحتسب تلقائياً مبلغ '+FEE+' حتى استلامها.',out:''}[o.k],
 keep:tot>0?'عزيزنا العميل، المتبقي عليك '+money(tot)+' ر.ع، نرجو سداده ثم الاحتفاظ بإيصال الدفع. دمت بخير.':g>0?'عزيزنا العميل، احتفظ دائماً بإيصال الدفع، فهو يثبت حقك إذا حدث أي خطأ. دمت بخير.':'شكراً لثقتك بنا. دمت بخير.'}}
/* رسالة واتساب المختصرة: بقية التفاصيل تظهر في البطاقة عند فتح الرابط */
function short(o,url){const c=info(o),p='*'+lri(o.plate)+'*',d='*'+dateS(c.e)+'*',due=c.tot>0,K=due?'المتبقي عليك *'+money(c.tot)+' ر.ع*، نرجو سداده.':+o.got>0?'المبلغ مدفوع'+(c.lf>0&&c.lfp?' ورسوم التأخير '+money(c.lf)+' ر.ع (دفعت)':'')+'، نرجو الاحتفاظ بالإيصال.':'',F1=(K?K+' ':'')+'التأخير 300 بيسة لليوم.';
 const m={reg:['تم تسجيل سيارتك '+p+' حتى '+d+'.',F1],due:['موعد مغادرة سيارتك '+p+' هو '+d+'.',F1],late:['انتهى موعد سيارتك '+p+' في '+d+'.',(c.tot>0?'المطلوب الآن *'+money(c.tot)+' ر.ع*. ':'')+'التأخير 300 بيسة لليوم.'],out:['تم تسليم سيارتك '+p+'، شكراً لثقتك.',K]}[o.k];
 return'🅿️ *مواقف المحروقي*: '+m[0]+'\n'+m[1]+'\nبطاقتك: '+url}
function text(o,url){if(url)return short(o,url);const c=info(o),L='✦━━━━━━━━━━━━✦',R=[];
 R.push(L,'      🅿️ *مواقف المحروقي*','        _'+KIND[o.k]+'_',L,'','🌹 *'+c.hi+'*',c.intro,'');
 if(url)R.push('🎫 *بطاقتك الخاصة، اضغط لعرضها:*',url,'');
 R.push('❖ *بيانات السيارة*','┃ 🚗 رقم اللوحة: *'+lri(o.plate)+'*','┃ 📍 رقم الموقف: *'+lri(c.spot)+'*');if(o.tel)R.push('┃ 📱 الهاتف: *'+tel(o.tel)+'*');
 R.push('','❖ *المواعيد*','┃ 🟢 الحضور: *'+full(c.a,c.t)+'*','┃ 🔴 المغادرة: *'+full(c.e,c.t)+'*','┃ ⏳ المدة: *'+nDays(+o.days||0)+'*');if(c.rel)R.push('┃ ✅ التسليم: *'+full(c.rel,1)+'*');
 R.push('','❖ *الحساب*','┃ 💰 المبلغ: *'+money(o.price)+' ر.ع*','┃ '+(c.st==='مدفوع'?'✅':'🔸')+' الحالة: *'+c.st+'*');if(+o.got>0&&c.rem>0)R.push('┃ 🧮 المدفوع: *'+money(o.got)+'* والمتبقي: *'+money(c.rem)+' ر.ع*');
 if(+o.late>0)R.push('┃ ⏰ مدة التأخير: *'+nDays(+o.late)+'*');if(c.fee>0)R.push('┃ ⚠️ رسوم التأخير: *'+money(c.fee)+' ر.ع*','┃ 💵 المطلوب الآن: *'+money(c.tot)+' ر.ع*');else if(c.lf>0&&c.lfp)R.push('┃ ⏰ رسوم التأخير: *'+money(c.lf)+' ر.ع* (دفعت)');
 if(c.warn)R.push('','⚠️ *تنبيه مهم*',c.warn);
 R.push('','💳 *رقم التحويل:* '+lri(PAY),'باسم: '+PAYN+' – '+PAYE,'بعد التحويل أرسل الإيصال للرقم أدناه.','','🧾 '+c.keep,'',L,'📞 '+tel(TEL));return R.join('\n')}
function draw(o){const c=info(o),cv=document.createElement('canvas'),x=cv.getContext('2d'),W=1080,M=36,I=92,FF='"Tajawal","Cairo",system-ui,"Segoe UI",Tahoma,sans-serif',late=o.k==='late',A=late?'#8f1d18':'#5a1d1a',B=late?'#4a0b08':'#260b0a',G='#d9b45b',G2='#f6e3a6',INK='#231a17',MU='#8b7a6c';
 const ft=(z,w)=>{x.font=(w||400)+' '+z+'px '+FF},wrap=(t,w)=>{const r=[];let l='';t.split(' ').forEach(a=>{const n=l?l+' '+a:a;if(l&&x.measureText(n).width>w){r.push(l);l=a}else l=n});r.push(l);return r};
 const rr=(a,b,w,h,r)=>{x.beginPath();x.roundRect?x.roundRect(a,b,w,h,r):x.rect(a,b,w,h)},gold=(a,b,w)=>{const g=x.createLinearGradient(a,b,a+w,b);g.addColorStop(0,'#b98a2c');g.addColorStop(.5,G2);g.addColorStop(1,'#b98a2c');return g};
 const T=(t,X,Y,z,w,col,al,dir)=>{ft(z,w);x.fillStyle=col;x.textAlign=al||'right';x.direction=dir||'rtl';x.fillText(t,X,Y)},fit=(t,X,Y,z,w,col,al,mx,dir)=>{ft(z,w);while(z>20&&x.measureText(t).width>mx)ft(--z,w);T(t,X,Y,z,w,col,al,dir)};
 ft(32,500);const wl=c.warn?wrap(c.warn,W-2*I-60):[];ft(29,500);const kl=wrap(c.keep,W-2*I-20),part=+o.got>0&&c.rem>0,ex=[];
 if(o.tel)ex.push(['رقم الهاتف',tel(o.tel)]);if(c.rel)ex.push(['تم التسليم',full(c.rel,1)]);if(c.fee>0)ex.push(['أجرة الموقف',money(o.price)+' ر.ع'+(c.rem<=0&&+o.got>0?' – مدفوعة':'')]);if(part)ex.push(['المدفوع',money(o.got)+' ر.ع'],['المتبقي',money(c.rem)+' ر.ع']);if(+o.late>0)ex.push(['مدة التأخير',nDays(+o.late),1]);
 const yT=300+130,yL=yT+236,yE=yL+250,yP=yE+ex.length*70+30,yA=yP+40,hF=c.lf>0?118:0,yW=yA+180+hF,hW=wl.length?wl.length*50+100:0,yX=yW+(hW?hW+38:10),hX=300,yK=yX+hX+58,uH=o.note||o.upd?44:0,H=yK+kl.length*44+150+M+uH;
 cv.width=W;cv.height=H;x.textBaseline='middle';
 let g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,'#1a0908');g.addColorStop(1,'#3a1412');x.fillStyle=g;x.fillRect(0,0,W,H);
 x.save();rr(M,M,W-2*M,H-2*M,46);x.clip();x.fillStyle='#fffcf5';x.fillRect(0,0,W,H);
 /* الرأس */
 g=x.createLinearGradient(W,0,0,300);g.addColorStop(0,A);g.addColorStop(1,B);x.fillStyle=g;x.fillRect(0,0,W,300);
 x.strokeStyle='rgba(217,180,91,.13)';x.lineWidth=2;for(let i=0;i<9;i++)for(let j=0;j<3;j++){const X=80+i*118,Y=70+j*100;for(const q of[0,Math.PI/4]){x.save();x.translate(X,Y);x.rotate(q);x.strokeRect(-30,-30,60,60);x.restore()}}
 x.fillStyle=gold(M,0,W-2*M);x.fillRect(0,298,W,7);
 T('مواقف المحروقي',W-I,122,66,800,'#fff');T('AL MAHROUQI CAR PARKING',W-I,182,24,600,G,'right','ltr');
 ft(31,700);const kw=x.measureText(KIND[o.k]).width+56;x.fillStyle=gold(W-I-kw,0,kw);rr(W-I-kw,216,kw,56,28);x.fill();T(KIND[o.k],W-I-kw/2,245,31,700,'#2b1206','center');
 x.fillStyle=gold(I,0,150);rr(I,84,150,150,38);x.fill();x.fillStyle=B;rr(I+8,92,134,134,31);x.fill();T('P',I+75,164,100,800,G2,'center','ltr');
 if(o.ref)T('No. '+o.ref,I+75,262,23,600,G,'center','ltr');
 fit(c.hi,W/2,352,42,800,INK,'center',W-2*I);T(c.intro,W/2,402,31,500,MU,'center');
 /* اللوحة والموقف */
 const sw=280,pw=W-2*I-sw-24;x.fillStyle='#fff';x.strokeStyle=INK;x.lineWidth=5;rr(W-I-pw,yT+14,pw,186,24);x.fill();x.stroke();
 T('رقم اللوحة',W-I-pw/2,yT+50,27,600,MU,'center');fit(String(o.plate),W-I-pw/2,yT+132,94,800,INK,'center',pw-50,'ltr');
 g=x.createLinearGradient(I,yT,I+sw,yT+200);g.addColorStop(0,A);g.addColorStop(1,B);x.fillStyle=g;rr(I,yT+12,sw,190,24);x.fill();x.strokeStyle=G;x.lineWidth=3;rr(I+8,yT+20,sw-16,174,18);x.stroke();
 T('رقم الموقف',I+sw/2,yT+50,27,600,G2,'center');fit(c.spot,I+sw/2,yT+132,96,800,'#fff','center',sw-44,'ltr');
 /* المواعيد */
 const bw=330,box=(X,l,d,col)=>{x.fillStyle='#f7f0df';rr(X,yL,bw,206,24);x.fill();x.fillStyle=col;rr(X+bw/2-40,yL,80,8,4);x.fill();T(l,X+bw/2,yL+42,28,700,col,'center');T(dayS(d),X+bw/2,yL+88,31,600,MU,'center');T(dateS(d),X+bw/2,yL+132,41,800,INK,'center');if(c.t)T(timeS(d),X+bw/2,yL+177,31,700,INK,'center')};
 box(W-I-bw,'الحضور',c.a,'#1d7a4c');box(I,'المغادرة',c.e,'#b3261e');
 x.strokeStyle='#b98a2c';x.lineWidth=4;x.setLineDash([10,9]);x.beginPath();x.moveTo(W-I-bw-14,yL+104);x.lineTo(I+bw+26,yL+104);x.stroke();x.setLineDash([]);x.fillStyle='#b98a2c';x.beginPath();x.moveTo(I+bw+10,yL+104);x.lineTo(I+bw+30,yL+92);x.lineTo(I+bw+30,yL+116);x.fill();
 ft(29,800);const dw=x.measureText(nDays(+o.days||0)).width+38;x.fillStyle=gold(W/2-dw/2,0,dw);rr(W/2-dw/2,yL+76,dw,56,28);x.fill();T(nDays(+o.days||0),W/2,yL+105,29,800,'#2b1206','center');T('المدة',W/2,yL+48,25,600,MU,'center');
 ex.forEach((r,i)=>{const y=yE+i*70+26;T(r[0],W-I-6,y,31,500,r[2]?'#b3261e':MU);fit(r[1],I+6,y,35,800,r[2]?'#b3261e':INK,'left',560);x.fillStyle='#eadfc6';x.fillRect(I,y+34,W-2*I,2)});
 /* خط القص */
 x.restore();x.fillStyle='#260d0c';for(const X of[M,W-M]){x.beginPath();x.arc(X,yP+6,25,0,7);x.fill()}x.strokeStyle='#cdb98c';x.lineWidth=4;x.setLineDash([14,12]);x.beginPath();x.moveTo(M+42,yP+6);x.lineTo(W-M-42,yP+6);x.stroke();x.setLineDash([]);
 /* المبلغ */
 T(c.fee>0?'المطلوب الآن':'المبلغ',W-I,yA+38,29,600,MU);ft(82,800);const am=money(c.fee>0?c.tot:o.price),aw=x.measureText(am).width;T(am,W-I,yA+104,82,800,A,'right','ltr');T('ر.ع',W-I-aw-18,yA+116,38,700,A);
 const sc=c.st==='مدفوع'?'#1d7a4c':c.st==='—'?MU:c.st==='غير مدفوع'||c.st==='متأخر'?'#b3261e':'#a35f08';ft(46,800);const stw=x.measureText(c.st).width+76;x.save();x.translate(I+stw/2+8,yA+84);x.rotate(-.06);x.strokeStyle=sc;x.lineWidth=5;rr(-stw/2,-46,stw,92,20);x.stroke();x.lineWidth=2;rr(-stw/2+9,-37,stw-18,74,13);x.stroke();T(c.st,0,2,46,800,sc,'center');x.restore();
 /* رسوم التأخير = مبلغ التأخير (فوق ملاحظة الـ 300 بيسة) */
 if(hF){const yF=yA+184,pc=c.lfp?'#1d7a4c':'#b3261e';x.fillStyle=c.lfp?'#eaf6ee':'#fdeeea';rr(I-16,yF,W-2*I+32,hF-14,22);x.fill();x.strokeStyle=c.lfp?'#a9d5b7':'#e7b5ab';x.lineWidth=2;x.stroke();T('رسوم التأخير',W-I-6,yF+(hF-14)/2-2,34,800,INK);const am2=money(c.lf)+' ر.ع';fit('= '+am2,I+6,yF+(hF-14)/2-14,44,800,pc,'left',420,'ltr');T(c.lfp?'دفع':'غير مدفوع',I+6,yF+(hF-14)/2+30,24,700,pc,'left')}
 /* التنبيه */
 if(hW){x.fillStyle='#fdeeea';rr(I-16,yW,W-2*I+32,hW,24);x.fill();x.strokeStyle='#e7b5ab';x.lineWidth=2;x.stroke();const X=W-I-26;x.fillStyle='#b3261e';x.beginPath();x.arc(X,yW+44,21,0,7);x.fill();T('!',X,yW+46,32,800,'#fff','center');T('تنبيه مهم',X-36,yW+45,33,800,'#b3261e');wl.forEach((l,i)=>T(l,W-I-10,yW+100+i*50-6,32,500,'#5f1712'))}
 /* رقم التحويل (منفصل عن رقم التواصل أسفل البطاقة) */
 x.fillStyle='#fbf3dc';rr(I-16,yX,W-2*I+32,hX,26);x.fill();x.strokeStyle='#b98a2c';x.lineWidth=3;x.stroke();x.strokeStyle='rgba(185,138,44,.45)';x.lineWidth=1.5;rr(I-8,yX+8,W-2*I+16,hX-16,20);x.stroke();
 T('رقم التحويل  |  Transfer No',W/2,yX+46,29,700,A,'center');fit(PAY,W/2,yX+124,92,800,INK,'center',W-2*I-80,'ltr');
 T('باسم: '+PAYN,W-I-10,yX+206,31,700,INK);T(PAYE,I+10,yX+206,31,700,INK,'left','ltr');
 x.fillStyle='#e6d3a0';x.fillRect(I+20,yX+232,W-2*I-40,2);
 fit('بعد التحويل، يرجى إرسال الإيصال إلى الرقم الموضح أسفل البطاقة.',W/2,yX+268,28,600,A,'center',W-2*I-30);
 kl.forEach((l,i)=>T(l,W/2,yK+i*44,29,500,'#6a5a4e','center'));
 if(uH)T(o.note||'آخر تحديث: '+full(o.upd,1),W/2,yK+kl.length*44+14,25,600,'#a08a6a','center');
 /* الذيل */
 x.save();rr(M,M,W-2*M,H-2*M,46);x.clip();const fy=H-M-96;g=x.createLinearGradient(W,0,0,0);g.addColorStop(0,A);g.addColorStop(1,B);x.fillStyle=g;x.fillRect(0,fy,W,140);x.fillStyle=gold(M,0,W-2*M);x.fillRect(0,fy-4,W,5);fit('للتواصل واستلام الإيصال: '+tel(TEL),W-I,fy+50,33,700,'#fff','right',640);T('Design Wail Elzain',I,fy+50,23,600,G,'left','ltr');x.restore();
 return cv}
window.PCard={PAY,live,liveEnc,liveDec,fetchCard,KIND,enc,dec,info,text,draw,TEL,tel};
})();
