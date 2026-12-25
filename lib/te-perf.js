/* te-perf.js — โครงหน้าร่วมของการ์ด "การคำนวณสมรรถนะด้านพลังงานและการปล่อยก๊าซเรือนกระจก" (หม้อไอน้ำ · อากาศอัด · น้ำเย็น) · r1 (25 ธ.ค. 2569)
   Triple E Energy Tools · ลิขสิทธิ์ อ.หนึ่ง กลับทวี — ชั้นแสดงผลเท่านั้น ไม่มีสูตรวิศวกรรม (สูตรอยู่ใน te-perf-blr/air/chl.js)
   TEP.mount(cfg) · cfg = {id,title,sub,version,refs:[...],modeText:{A,B},levelText:{1,2},
     sections:[{t,note,m,lv,fields:[{id,code,l,u,t:'num'|'sel'|'txt'|'rows',opts:[[v,label]],cols:[{id,l,u,w}],m:'A'|'B',lv:1|2,d,h,k:'meas'|'design'|'set',min,max,opt:true,show:fn(v)}]}],
     samples:[{id,name,mode,level,values:{}}], calc:function(v,mode,level){return {err:[],warn:[],kpis:[{l,v,u,s:'ok'|'bad'|'warn',n}],tables:[{t,head:[],rows:[[]],note}],svg:'',steps:[[label,html]],result:{...}}} }
   v.<id> = ตัวเลข (NaN เมื่อว่าง) หรือข้อความ; ช่องชนิด rows = [{col:num}] เฉพาะแถวที่กรอก */
var TEP=(function(){
  var C,mode='B',level=1,dirty=false,timer;
  var CSS=':root{color-scheme:light;--navy:#0f2a4a;--teal:#12a4a4;--header-grad:linear-gradient(135deg,var(--navy),var(--teal));--bg:#f4f7fa;--card:#fff;--ink:#1c2b3a;--muted:#5b6b7b;--line:#e2e8f0;--ok:#1e9e5a;--warn:#b86e00;--bad:#c0394b;--soft:#e8f6f6}'
  +'*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 "IBM Plex Sans Thai",Tahoma,sans-serif;overflow-x:clip}h1,h2,h3{margin:0;line-height:1.3}button,input,select{font:inherit}button{cursor:pointer}'
  +'.wrap{max-width:1180px;margin:0 auto;padding:0 16px}header{background:var(--header-grad);color:#fff;padding:18px 0 20px}header a{color:#fff;font-size:14px;font-weight:600}header h1{font-size:clamp(22px,3.6vw,32px);margin:8px 0 4px}header p{margin:0;opacity:.95}'
  +'.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin:16px 0;box-shadow:0 6px 20px rgba(15,42,74,.06)}.card h2{font-size:19px;color:var(--navy);margin-bottom:6px}.card h3{font-size:16px;color:var(--navy);margin:14px 0 6px}'
  +'.pick{display:grid;grid-template-columns:1fr 1fr;gap:16px}.seg{display:flex;gap:8px;flex-wrap:wrap}.seg button{flex:1 1 150px;text-align:start;min-height:44px;padding:8px 12px;border:1.5px solid var(--line);background:#fff;border-radius:10px}.seg button[aria-pressed=true]{border-color:var(--teal);background:var(--soft);font-weight:600}.seg small{display:block;font-weight:400;color:var(--muted);line-height:1.45}'
  +'.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(255px,1fr));gap:14px 18px}.f label{display:block;font-weight:600;font-size:15px;line-height:1.45}.f .code{font:600 12px/1.5 "IBM Plex Mono",monospace;background:#eef2f7;border-radius:5px;padding:1px 6px;margin-inline-end:6px;color:#33496b}.f .row{display:flex;align-items:center;gap:8px;margin-top:4px}.f input,.f select{width:100%;min-height:44px;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:9px;background:#fff;color:var(--ink)}.f input:focus,.f select:focus,button:focus-visible{outline:3px solid rgba(18,164,164,.35);outline-offset:1px}.f .u{color:var(--muted);font-size:14px;white-space:nowrap;flex:none}.f .hint{color:var(--muted);font-size:13px;line-height:1.5;margin-top:3px}.f.out input{border-color:#e08a00;background:#fff8ec}.f .msg{color:var(--warn);font-size:13px}'
  +'.fchip{display:inline-block;font-size:11px;font-weight:600;padding:0 7px;border-radius:999px;margin-inline-start:6px;vertical-align:1px}.fchip.meas{background:#e6f5ec;color:#176b3c}.fchip.design{background:#fff4e0;color:#8a5200}.fchip.set{background:#eef2f7;color:#3a4f72}'
  +'.wide{grid-column:1/-1}.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14.5px}th,td{padding:7px 10px;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}th{background:#f1f5f9;color:var(--navy);font-size:13.5px}td.n,th.n{text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}table input{min-height:38px!important;min-width:74px;padding:4px 6px!important}'
  +'.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:12px;margin-top:8px}.kpi{border:1px solid var(--line);border-radius:12px;padding:12px}.kpi b{display:block;font-size:27px;line-height:1.25;color:var(--navy);font-variant-numeric:tabular-nums}.kpi .l{font-size:13.5px;color:var(--muted)}.kpi .n{font-size:13px;color:var(--muted)}.kpi.ok b{color:var(--ok)}.kpi.bad b{color:var(--bad)}.kpi.warn b{color:var(--warn)}'
  +'.box{border-radius:10px;padding:10px 14px;margin:10px 0;font-size:14.5px}.box.err{background:#fdecee;color:#7c1f2c}.box.warn{background:#fff4e0;color:#6d4300}.box.info{background:var(--soft);color:#0b4f4f}.box ul{margin:4px 0;padding-inline-start:20px}.act{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.btn{min-height:44px;padding:8px 14px;border-radius:10px;border:1.5px solid var(--teal);background:#fff;color:#0b6e6e;font-weight:600}.btn.p{background:var(--teal);color:#fff;background:#0b7d7d;border-color:#0b7d7d}.step{padding:8px 0;border-bottom:1px dashed var(--line);font-size:14.5px}.step b{color:var(--navy)}sub,sup{line-height:0}#tep_out td:first-child,#tep_out th:first-child{min-width:128px}footer{color:var(--muted);font-size:13px;padding:10px 0 110px}'
  +'@media(max-width:640px){.pick{grid-template-columns:1fr}.grid{grid-template-columns:1fr}.card{padding:14px}}'
  +'@media print{header{-webkit-print-color-adjust:exact;print-color-adjust:exact}.noprint,.f .hint,#te-fab{display:none!important}.card{box-shadow:none;break-inside:avoid-page}body{background:#fff;font-size:12px}}@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}';
  function $(i){return document.getElementById(i);}
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');}
  function fmt(x,d){if(typeof x==='string')return x;if(x===null||x===undefined||!isFinite(x))return '—';if(d===undefined)d=Math.abs(x)>=1000?0:Math.abs(x)>=100?1:2;return Number(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});}
  function vis(o){return (!o.m||o.m===mode)&&(!o.lv||+o.lv===level);}
  var KT={meas:'วัดจริง',design:'ออกแบบ',set:'ตั้งค่า'};
  function field(f){
    var lab='<label for="'+f.id+'">'+(f.code?'<span class="code">'+f.code+'</span>':'')+f.l+(f.k?'<span class="fchip '+f.k+'">'+KT[f.k]+'</span>':'')+(f.opt?' <span class="u">(ไม่บังคับ)</span>':'')+'</label>',b;
    if(f.t==='rows'){b='<div class="scroll"><table><thead><tr>'+f.cols.map(function(c){return '<th>'+c.l+(c.u?' <span class="u">('+c.u+')</span>':'')+'</th>';}).join('')+'</tr></thead><tbody>';
      for(var r=0;r<(f.n||6);r++)b+='<tr>'+f.cols.map(function(c){return '<td><input id="'+f.id+'_'+r+'_'+c.id+'" data-c="'+c.id+'" aria-label="'+esc(c.l.replace(/<[^>]+>/g,''))+' แถว '+(r+1)+'" '+(c.txt?'type="text"':'type="number" step="any" inputmode="decimal"')+'></td>';}).join('')+'</tr>';
      b+='</tbody></table></div>';}
    else if(f.t==='sel')b='<div class="row"><select id="'+f.id+'">'+f.opts.map(function(o){return '<option value="'+esc(o[0])+'">'+o[1]+'</option>';}).join('')+'</select></div>';
    else b='<div class="row"><input id="'+f.id+'" '+(f.t==='txt'?'type="text"':'type="number" step="any" inputmode="decimal"')+' autocomplete="off">'+(f.u?'<span class="u">'+f.u+'</span>':'')+'</div>';
    return '<div class="f'+(f.t==='rows'?' wide':'')+'" data-f="'+f.id+'">'+lab+b+'<div class="msg" role="status"></div>'+(f.h?'<div class="hint">'+f.h+'</div>':'')+'</div>';
  }
  function each(fn){C.sections.forEach(function(s){s.fields.forEach(function(f){fn(f,s);});});}
  function read(){var v={};each(function(f){
    if(f.t==='rows'){v[f.id]=[];for(var r=0;r<(f.n||6);r++){var o={},any=false;f.cols.forEach(function(c){var x=$(f.id+'_'+r+'_'+c.id).value.trim();if(x!=='')any=true;o[c.id]=c.txt?x:(x===''?NaN:+x);});if(any)v[f.id].push(o);}}
    else{var x=$(f.id).value.trim();v[f.id]=(f.t==='sel'&&f.num!==true)||f.t==='txt'?x:(x===''?NaN:+x);}});return v;}
  function write(vals,clear){each(function(f){
    if(f.t==='rows'){var a=vals&&vals[f.id]||[];for(var r=0;r<(f.n||6);r++)f.cols.forEach(function(c){var x=a[r]&&a[r][c.id];$(f.id+'_'+r+'_'+c.id).value=x===undefined||x===null?'':x;});return;}
    var e=$(f.id),x=vals&&vals.hasOwnProperty(f.id)?vals[f.id]:(clear?(f.t==='sel'?f.opts[0][0]:''):(f.d!==undefined?f.d:(f.t==='sel'?f.opts[0][0]:'')));e.value=x===null||x===undefined?'':x;});}
  function layout(){
    document.querySelectorAll('[data-mode]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.mode===mode);});
    document.querySelectorAll('[data-level]').forEach(function(b){b.setAttribute('aria-pressed',+b.dataset.level===level);});
    var v=read();C.sections.forEach(function(s,i){var n=0;s.fields.forEach(function(f){var on=vis(s)&&vis(f)&&(!f.show||f.show(v,mode,level));document.querySelector('[data-f="'+f.id+'"]').hidden=!on;if(on)n++;});$('tep_s'+i).hidden=!n;});}
  function table(t){return '<h3>'+t.t+'</h3><div class="scroll"><table><thead><tr>'+t.head.map(function(h,i){return '<th'+(i&&t.num!==false?' class="n"':'')+'>'+h+'</th>';}).join('')+'</tr></thead><tbody>'+t.rows.map(function(r){return '<tr>'+r.map(function(c,i){var num=typeof c==='number';return '<td'+(num||(i&&t.num!==false)?' class="n"':'')+'>'+(num?fmt(c):c)+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>'+(t.note?'<p class="u" style="font-size:13px;color:var(--muted)">'+t.note+'</p>':'');}
  function run(){
    layout();var v=read(),out=$('tep_out'),warn=[];
    each(function(f,s){if(f.t&&f.t!=='num')return;var box=document.querySelector('[data-f="'+f.id+'"]'),x=v[f.id],m='';if(!box.hidden&&isFinite(x)){if(f.min!==undefined&&x<f.min)m='ต่ำกว่าช่วงปกติ ('+f.min+(f.max!==undefined?'–'+f.max:'')+')';if(f.max!==undefined&&x>f.max)m='สูงกว่าช่วงปกติ ('+(f.min!==undefined?f.min+'–':'')+f.max+')';}box.classList.toggle('out',!!m);box.querySelector('.msg').textContent=m;if(m)warn.push(((f.code?f.code+' ':'')+f.l).replace(/<[^>]+>/g,'')+': '+m);});
    if(typeof TE_LOCK!=='undefined'&&!TE_LOCK.ok){out.innerHTML='<div class="box err">คำนวณได้เฉพาะเมื่อเปิดจากเว็บ Triple E Energy Tools ('+esc(TE_LOCK.why)+')</div>';return;}
    var miss=[];each(function(f,s){var box=document.querySelector('[data-f="'+f.id+'"]');if(box.hidden||f.opt||$('tep_s'+C.sections.indexOf(s)).hidden)return;if(f.t==='rows'?!v[f.id].length:(f.t==='sel'||f.t==='txt'?v[f.id]==='':!isFinite(v[f.id])))miss.push(((f.code?f.code+' ':'')+f.l).replace(/<[^>]+>/g,''));});
    var hid={};each(function(f){var box=document.querySelector('[data-f="'+f.id+'"]');if(box.hidden)hid[f.id]=1;});
    if(miss.length){out.innerHTML='<h2>ผลลัพธ์</h2><div class="box info">กรอกข้อมูลให้ครบก่อน เหลือ '+miss.length+' ช่อง: '+miss.slice(0,8).map(esc).join(' · ')+(miss.length>8?' …':'')+'</div>';window.TEP_LAST=null;return;}
    var R;try{R=C.calc(v,mode,level,hid);}catch(e){out.innerHTML='<div class="box err">คำนวณไม่ได้: '+esc(e.message)+'</div>';window.TEP_LAST=null;return;}
    window.TEP_LAST=R;var h='<h2>ผลลัพธ์ · '+C.modeText[mode][0]+' · Level '+level+'</h2>';
    if(R.err&&R.err.length){out.innerHTML=h+'<div class="box err"><ul>'+R.err.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ul></div>';return;}
    warn=warn.concat(R.warn||[]);
    h+='<div class="kpis">'+R.kpis.map(function(k){return '<div class="kpi '+(k.s||'')+'"><span class="l">'+k.l+'</span><b>'+(typeof k.v==='number'?fmt(k.v,k.d):k.v)+'</b><span class="n">'+(k.u||'')+(k.n?'<br>'+k.n:'')+'</span></div>';}).join('')+'</div>';
    if(warn.length)h+='<div class="box warn"><b>ควรตรวจ</b><ul>'+warn.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ul></div>';
    if(R.svg)h+='<div class="scroll">'+R.svg+'</div>';
    h+=(R.tables||[]).map(table).join('');
    if(R.steps&&R.steps.length)h+='<details class="noprintx"><summary style="cursor:pointer;font-weight:600;margin-top:14px;min-height:44px;padding:10px 0">วิธีคำนวณและการแทนค่า</summary>'+R.steps.map(function(s){return '<div class="step"><b>'+s[0]+'</b><br>'+s[1]+'</div>';}).join('')+'</details>';
    out.innerHTML=h;}
  function load(s){mode=s.mode;level=s.level;write(s.values,true);each(function(f){if(f.d!==undefined&&!s.values.hasOwnProperty(f.id)&&f.t!=='rows')$(f.id).value=f.d;});dirty=false;run();}
  function mount(cfg){C=cfg;mode=cfg.mode||'B';level=cfg.level||1;
    var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
    var mb=['A','B'].map(function(m){return '<button type="button" data-mode="'+m+'">'+C.modeText[m][0]+'<small>'+C.modeText[m][1]+'</small></button>';}).join(''),lb=[1,2].map(function(l){return '<button type="button" data-level="'+l+'">'+C.levelText[l][0]+'<small>'+C.levelText[l][1]+'</small></button>';}).join('');
    document.body.insertAdjacentHTML('afterbegin','<header><div class="wrap"><a href="../index.html">← กลับหน้ารวมเครื่องมือ</a><h1>'+C.title+'</h1><p>'+C.sub+'</p></div></header><main class="wrap"><section class="card noprint"><div class="pick"><div><h2>1. เลือกงาน</h2><div class="seg">'+mb+'</div></div><div><h2>2. เลือกระดับการตรวจวัด</h2><div class="seg">'+lb+'</div></div></div><div class="act">'+C.samples.map(function(s){return '<button type="button" class="btn" data-sample="'+s.id+'">'+s.name+'</button>';}).join('')+'<button type="button" class="btn" id="tep_clear">ล้างค่า</button></div></section>'
      +C.sections.map(function(s,i){return '<section class="card" id="tep_s'+i+'"><h2>'+s.t+'</h2>'+(s.note?'<p class="u" style="color:var(--muted);font-size:14px;margin:0 0 10px">'+s.note+'</p>':'')+'<div class="grid">'+s.fields.map(field).join('')+'</div></section>';}).join('')
      +'<section class="card" id="tep_out" aria-live="polite"></section><div class="act noprint"><button type="button" class="btn p" id="tep_print">พิมพ์ผลจากหน้านี้</button></div><section class="card"><h2>มาตรฐานและขอบเขต</h2><ul>'+C.refs.map(function(r){return '<li>'+r+'</li>';}).join('')+'</ul></section><footer>ฉบับฟรี — Triple E Energy Tools · '+C.title.replace(/<[^>]+>/g,'')+' v'+C.version+' · ผู้ใช้รับผิดชอบข้อมูลที่กรอกและการนำผลไปใช้ ระดับ Free ไม่เก็บข้อมูลที่กรอก</footer></main>');
    write(null,false);
    document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;if(b.dataset.mode){mode=b.dataset.mode;run();}else if(b.dataset.level){level=+b.dataset.level;run();}else if(b.dataset.sample){load(C.samples.filter(function(s){return s.id===b.dataset.sample;})[0]);}else if(b.id==='tep_clear'){write(null,false);dirty=false;run();}else if(b.id==='tep_print')window.print();});
    document.addEventListener('input',function(e){if(!e.target.closest('main'))return;dirty=true;clearTimeout(timer);timer=setTimeout(run,250);});
    document.addEventListener('change',function(e){if(e.target.tagName==='SELECT')run();});
    window.addEventListener('beforeunload',function(e){if(dirty){e.preventDefault();e.returnValue='ข้อมูลที่กรอกจะหาย — ระดับ Pro บันทึกได้';}});
    run();}
  return {mount:mount,fmt:fmt,read:read,load:function(id){load(C.samples.filter(function(s){return s.id===id;})[0]);},run:run,set:function(m,l){mode=m;level=l;run();}};
})();
