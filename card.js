/* بطاقة العميل — رسم موحّد للتطبيق ولصفحة العميل (card.html) — Design Wail Elzain */
(function(){
const TEL='96897093518',FEE='300 بيسة عن كل يوم تأخير',P2=n=>String(n).padStart(2,'0'),lri=t=>'\u2066'+t+'\u2069',r3=x=>Math.round(x*1000)/1000;
const money=n=>(+n||0).toLocaleString('en',{maximumFractionDigits:3}),tel=t=>lri('+'+t.slice(0,3)+' '+t.slice(3));
const DOW=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const nDays=n=>n===1?'يوم واحد':n===2?'يومان':n>=3&&n<=10?n+' أيام':n+' يوماً';
const KIND={reg:'بطاقة موقف',due:'تذكير بموعد المغادرة',late:'تنبيه تأخير',out:'إيصال تسليم'};
const F=['k','ref','plate','tel','name','spot','out','days','date','time','price','got','late','fee','rel'];
const enc=o=>{let s='';new TextEncoder().encode(JSON.stringify(F.map(f=>o[f]??''))).forEach(b=>s+=String.fromCharCode(b));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const dec=t=>{try{const a=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));if(!Array.isArray(a)||a.length!==F.length)return null;const o={};F.forEach((f,i)=>o[f]=a[i]);if(!KIND[o.k]||!/^\d{4}-\d\d-\d\d$/.test(o.date))return null;for(const f of['plate','name','tel','spot','ref'])o[f]=String(o[f]).slice(0,60);return o}catch(e){return null}};
const dayS=d=>DOW[d.getDay()],dateS=d=>lri(P2(d.getDate())+'/'+P2(d.getMonth()+1)+'/'+d.getFullYear()),timeS=d=>lri((d.getHours()%12||12)+':'+P2(d.getMinutes()))+(d.getHours()<12?' ص':' م');
const full=(d,t)=>dayS(d)+' '+dateS(d)+(t?' – '+timeS(d):'');
function info(o){const a=new Date(o.date+'T'+(o.time||'00:00')),e=new Date(a);e.setDate(e.getDate()+(+o.days||0));const pr=+o.price||0,g=+o.got||0,r=r3(Math.max(0,pr-g)),hi='عميلنا العزيز'+(o.name?' '+o.name:'');
 return{a,e,t:!!o.time,rel:o.rel?new Date(o.rel):null,rem:r,st:r<=0&&g>0?'مدفوع':g>0?'مدفوع جزئياً':pr>0?'غير مدفوع':'—',spot:(o.out?'out-P ':'')+o.spot,hi,
 intro:{reg:'أهلاً وسهلاً بك، سيارتك في أيدٍ أمينة',due:'نذكّرك بأن موعد مغادرة سيارتك قد حان',late:'انتهى موعد مغادرة سيارتك',out:'تم تسليم سيارتك، وشكراً لثقتك بنا'}[o.k],
 warn:{reg:'نرجو التكرم باستلام السيارة في موعدها المحدد، ونحيطكم علماً بأنه في حال التأخر يُحتسب تلقائياً مبلغ '+FEE+'.',due:'نرجو التكرم باستلام السيارة في الموعد المحدد، ففي حال التأخر يُحتسب تلقائياً مبلغ '+FEE+'.',late:'نرجو التكرم باستلام السيارة في أقرب وقت، حيث يُحتسب تلقائياً مبلغ '+FEE+' حتى استلامها.',out:''}[o.k],
 keep:'عزيزنا العميل، احتفظ دائماً بإيصال الدفع، فهو يثبت حقك إذا حدث أي خطأ. دمت بخير.'}}
function text(o,url){const c=info(o),L='✦━━━━━━━━━━━━✦',R=[];
 R.push(L,'      🅿️ *مواقف المحروقي*','        _'+KIND[o.k]+'_',L,'','🌹 *'+c.hi+'*',c.intro,'');
 if(url)R.push('🎫 *بطاقتك الخاصة، اضغط لعرضها:*',url,'');
 R.push('❖ *بيانات السيارة*','┃ 🚗 رقم اللوحة: *'+lri(o.plate)+'*','┃ 📍 رقم الموقف: *'+lri(c.spot)+'*');if(o.tel)R.push('┃ 📱 الهاتف: *'+tel(o.tel)+'*');
 R.push('','❖ *المواعيد*','┃ 🟢 الحضور: *'+full(c.a,c.t)+'*','┃ 🔴 المغادرة: *'+full(c.e,c.t)+'*','┃ ⏳ المدة: *'+nDays(+o.days||0)+'*');if(c.rel)R.push('┃ ✅ التسليم: *'+full(c.rel,1)+'*');
 R.push('','❖ *الحساب*','┃ 💰 المبلغ: *'+money(o.price)+' ر.ع*','┃ '+(c.rem<=0&&+o.got>0?'✅':'🔸')+' الحالة: *'+c.st+'*');if(+o.got>0&&c.rem>0)R.push('┃ 🧮 المدفوع: *'+money(o.got)+'* والمتبقي: *'+money(c.rem)+' ر.ع*');
 if(+o.late>0)R.push('┃ ⏰ مدة التأخير: *'+nDays(+o.late)+'*');if(+o.fee>0)R.push('┃ ⚠️ رسوم التأخير: *'+money(o.fee)+' ر.ع*');
 if(c.warn)R.push('','⚠️ *تنبيه مهم*',c.warn);
 R.push('','🧾 '+c.keep,'',L,'📞 '+tel(TEL));return R.join('\n')}
function draw(o){const c=info(o),cv=document.createElement('canvas'),x=cv.getContext('2d'),W=1080,M=36,I=92,FF='"Tajawal","Cairo",system-ui,"Segoe UI",Tahoma,sans-serif',late=o.k==='late',A=late?'#8f1d18':'#5a1d1a',B=late?'#4a0b08':'#260b0a',G='#d9b45b',G2='#f6e3a6',INK='#231a17',MU='#8b7a6c';
 const ft=(z,w)=>{x.font=(w||400)+' '+z+'px '+FF},wrap=(t,w)=>{const r=[];let l='';t.split(' ').forEach(a=>{const n=l?l+' '+a:a;if(l&&x.measureText(n).width>w){r.push(l);l=a}else l=n});r.push(l);return r};
 const rr=(a,b,w,h,r)=>{x.beginPath();x.roundRect?x.roundRect(a,b,w,h,r):x.rect(a,b,w,h)},gold=(a,b,w)=>{const g=x.createLinearGradient(a,b,a+w,b);g.addColorStop(0,'#b98a2c');g.addColorStop(.5,G2);g.addColorStop(1,'#b98a2c');return g};
 const T=(t,X,Y,z,w,col,al,dir)=>{ft(z,w);x.fillStyle=col;x.textAlign=al||'right';x.direction=dir||'rtl';x.fillText(t,X,Y)},fit=(t,X,Y,z,w,col,al,mx,dir)=>{ft(z,w);while(z>20&&x.measureText(t).width>mx)ft(--z,w);T(t,X,Y,z,w,col,al,dir)};
 ft(32,500);const wl=c.warn?wrap(c.warn,W-2*I-60):[];ft(29,500);const kl=wrap(c.keep,W-2*I-20),part=+o.got>0&&c.rem>0,ex=[];
 if(o.tel)ex.push(['رقم الهاتف',tel(o.tel)]);if(c.rel)ex.push(['تم التسليم',full(c.rel,1)]);if(part)ex.push(['المدفوع',money(o.got)+' ر.ع'],['المتبقي',money(c.rem)+' ر.ع']);if(+o.late>0)ex.push(['مدة التأخير',nDays(+o.late),1]);if(+o.fee>0)ex.push([late?'رسوم التأخير حتى اليوم':'رسوم التأخير',money(o.fee)+' ر.ع',1]);
 const yT=300+130,yL=yT+236,yE=yL+250,yP=yE+ex.length*70+30,yA=yP+40,yW=yA+180,hW=wl.length?wl.length*50+100:0,yK=yW+(hW?hW+38:10),H=yK+kl.length*44+150+M;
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
 T('المبلغ',W-I,yA+38,29,600,MU);ft(82,800);const am=money(o.price),aw=x.measureText(am).width;T(am,W-I,yA+104,82,800,A,'right','ltr');T('ر.ع',W-I-aw-18,yA+116,38,700,A);
 const sc=c.st==='مدفوع'?'#1d7a4c':c.st==='—'?MU:c.st==='غير مدفوع'?'#b3261e':'#a35f08';ft(46,800);const stw=x.measureText(c.st).width+76;x.save();x.translate(I+stw/2+8,yA+84);x.rotate(-.06);x.strokeStyle=sc;x.lineWidth=5;rr(-stw/2,-46,stw,92,20);x.stroke();x.lineWidth=2;rr(-stw/2+9,-37,stw-18,74,13);x.stroke();T(c.st,0,2,46,800,sc,'center');x.restore();
 /* التنبيه */
 if(hW){x.fillStyle='#fdeeea';rr(I-16,yW,W-2*I+32,hW,24);x.fill();x.strokeStyle='#e7b5ab';x.lineWidth=2;x.stroke();const X=W-I-26;x.fillStyle='#b3261e';x.beginPath();x.arc(X,yW+44,21,0,7);x.fill();T('!',X,yW+46,32,800,'#fff','center');T('تنبيه مهم',X-36,yW+45,33,800,'#b3261e');wl.forEach((l,i)=>T(l,W-I-10,yW+100+i*50-6,32,500,'#5f1712'))}
 kl.forEach((l,i)=>T(l,W/2,yK+i*44,29,500,'#6a5a4e','center'));
 /* الذيل */
 x.save();rr(M,M,W-2*M,H-2*M,46);x.clip();const fy=H-M-96;g=x.createLinearGradient(W,0,0,0);g.addColorStop(0,A);g.addColorStop(1,B);x.fillStyle=g;x.fillRect(0,fy,W,140);x.fillStyle=gold(M,0,W-2*M);x.fillRect(0,fy-4,W,5);T('للتواصل: '+tel(TEL),W-I,fy+50,33,700,'#fff');T('Design Wail Elzain',I,fy+50,23,600,G,'left','ltr');x.restore();
 return cv}
window.PCard={KIND,enc,dec,info,text,draw,TEL,tel};
})();
