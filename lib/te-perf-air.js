/* te-perf-air.js — engine สมรรถนะด้านพลังงานระบบอากาศอัด (โหมด A ตรวจรับ · โหมด B ใช้งานจริง · Level 1/2) · r1 (25 ธ.ค. 2569)
   Triple E Energy Tools · ลิขสิทธิ์ อ.หนึ่ง กลับทวี — คำนวณล้วน ไม่แตะ DOM · เลขข้อ/ตารางใน comment หมายถึงคู่มือระบบอากาศอัด ฉบับที่ 3.0
   ฐานปริมาตร = FAD ที่สภาวะอากาศเข้าจริง (ข้อ 1.3) ไม่แปลงไป 20 °C
   หน่วย: P bar abs (…g = barg) · T °C · Q m³/min · W kW · SEC kW ต่อ m³/min · ใช้ TE_PSY จาก te-core.js (node: เรียก usePsy ก่อน) */
var TE_PERF_AIR=(function(){
  'use strict';
  var psyIn=null;
  function psy(){var p=psyIn||(typeof TE_PSY!=='undefined'?TE_PSY:null);if(!p)throw new Error('ไม่พบ TE_PSY จาก te-core.js');return p;}
  var K={
    k:1.4,                       // ข้อ 1.2 อัตราส่วนความร้อนจำเพาะของอากาศ
    T0:273.15,
    fuStd:0.25,                  // ข้อ 4.6 ลำดับ 2: f_u มาตรฐาน
    pctPerBar:0.07,              // ข้อ 4.4 / ตารางที่ 15: กำลัง 7 % ต่อ bar
    unregPerBar:0.12,            // ข้อ 4.4 / ตารางที่ 15: ลมที่ไม่มีตัวปรับความดัน 12 % ต่อ bar
    rho0:1.204, Cd:{sharp:0.61,round:0.97}, orif:0.0404,   // ข้อ 4.4 รูรั่ว
    EF:{cfo:0.4750,cfo3:0.0812,tver:0.4682},               // ตารางที่ 27 kgCO2e/kWh
    Cctrl:{lu:0.74,vsd:0.97,vd:0.83,onoff:1.00,mod:0.30},  // ตารางที่ 14
    band7:{p:[7,8.5,10],a:[5.7,6.3,7.0],b:[6.3,7.0,7.8],c:[7.2,8.0,9.0]}, // ตารางที่ 7
    turbo:[[20,3.5],[30,2.3],[40,1.75],[50,1.40],[70,1.00],[100,1.00]],    // ตารางที่ 8 คอลัมน์เทอร์โบ
    cpw:4.186, rhow:995          // น้ำหล่อเย็น kJ/kg·K, kg/m³ (ราว 30 °C) ใช้กับ heat recovery (คู่มือไม่ได้กำหนดค่า)
  };
  function ok(x){return typeof x==='number'&&isFinite(x);}
  function or(x,d){return ok(x)?x:d;}
  function sum(a){return a.reduce(function(s,x){return s+x;},0);}
  function mean(a){return a.length?sum(a)/a.length:NaN;}
  function rss(a){return Math.sqrt(sum(a.map(function(x){return x*x;})));}
  function psat(t){return psy().Pws(t)/100;} // bar abs

  /* ---- ข้อ 4.1 ฐานปริมาตร ---- */
  var BASIS={ // [P_ref bar abs, T_ref °C, RH_ref, ตัวคูณหน่วยเป็น m³/min]
    nm3:[1.01325,0,0,1], nm3h:[1.01325,0,0,1/60], sm3:[1.0,20,0,1], scfm:[14.5*0.0689475729,(528/1.8)-273.15,0,0.028316846592]};
  // Q_ref/Q_FAD = (P1/Pref)(Tref/T1)(1-φ1Ps1/P1)/(1-φrefPsref/Pref)
  function refFactor(P1,T1,rh1,Pref,Tref,rhref){
    return P1/Pref*(Tref+K.T0)/(T1+K.T0)*(1-rh1*psat(T1)/P1)/(1-(rhref?rhref*psat(Tref)/Pref:0));}
  function toFAD(Q,basis,c,cust){ // c={P1,T1,rh 0-1}; ค่าที่มิเตอร์อ่าน → FAD
    if(!basis||basis==='fad')return Q;
    var b=basis==='cust'?[cust.P,cust.T,or(cust.rh,0)/100,1]:BASIS[basis];
    return Q*b[3]/refFactor(c.P1,c.T1,c.rh,b[0],b[1],b[2]);}
  function fromFAD(Q,basis,c){var b=BASIS[basis];return Q*refFactor(c.P1,c.T1,c.rh,b[0],b[1],b[2])/b[3];}

  /* ---- ข้อ 1.2 / 4.2 กำลังอุดมคติ (P1 bar → kPa) ---- */
  function wIso(P1,Q,r){return P1*100*(Q/60)*Math.log(r);}
  function wIs(P1,Q,r,n){n=n||1;var e=(K.k-1)/K.k;return n*P1*100*(Q/60)/e*(Math.pow(r,e/n)-1);} // n ขั้นมี intercooler: รวมทุกขั้น อัตราส่วนเท่ากัน

  /* ---- ข้อ 3.2.5 ---- */
  function fadPump(V,P1,T1,Ps,Pe,Ts,Te,dt){return V*(T1+K.T0)/(dt/60*P1)*(Pe/(Te+K.T0)-Ps/(Ts+K.T0));}
  function fadPumpShort(V,P1,T1,Ps,Pe,Te,dt){return V*(Pe-Ps)/(dt/60*P1)*(T1+K.T0)/(Te+K.T0);}
  function k5(P1C,P1R){return P1C/P1R;}
  function k6(rC,rR,n){if(n>1)return Math.log(rC)/Math.log(rR);var e=(K.k-1)/K.k;return (Math.pow(rC,e)-1)/(Math.pow(rR,e)-1);}
  function k13(P1,T1,rh){return P1/(P1-0.378*rh*psat(T1));}
  function tol(Q){ // ตารางที่ 12 [FAD, SEC, no-load] %
    return Q<=0.5?[7,8,10]:Q<=1.5?[6,7,10]:Q<=15?[5,6,10]:[4,5,10];}
  function grade(sec,pg){ // ตารางที่ 7 ประมาณค่าเชิงเส้นระหว่างคอลัมน์ 7–10 barg
    var b=K.band7,p=b.p;if(!(pg>=p[0]&&pg<=p[2]))return null;var i=pg<=p[1]?0:1,f=(pg-p[i])/(p[i+1]-p[i]);
    function L(a){return a[i]+(a[i+1]-a[i])*f;}
    var a=L(b.a),g=L(b.b),c=L(b.c);return {lim:[a,g,c],name:sec<a?'ดีเยี่ยม':sec<=g?'ดี':sec<=c?'พอใช้':'ต้องปรับปรุง'};}

  /* ---- ข้อ 4.3 ตัวคูณ SEC คาดหวัง ---- */
  function multLU(LF,fu){return (LF+fu*(1-LF))/LF;}
  function multMod(x){return (0.7+0.3*x)/x;}
  function multVSD(x){return 1+0.35*Math.pow(Math.max(0,(0.6-x)/0.6),2)+0.0005*(100-100*x);}
  function multTurbo(x){var t=K.turbo,p=x*100;if(p<t[0][0])return NaN;for(var i=1;i<t.length;i++)if(p<=t[i][0])return t[i-1][1]+(t[i][1]-t[i-1][1])*(p-t[i-1][0])/(t[i][0]-t[i-1][0]);return 1;}
  function mult(ctl,x,fu){return ctl==='mod'?multMod(x):ctl==='vsd'?multVSD(x):ctl==='turbo'?multTurbo(x):multLU(x,fu);}
  function cycles(V,dP,Patm,F,Qd){return Qd>0&&Qd<F?60/(V*dP/Patm*(1/(F-Qd)+1/Qd)):0;} // รอบ/ชม.

  /* ---- ข้อ 4.4 การรั่ว ---- */
  function leakLU(F,T,t){return F*T/(T+t);}
  function leakDecay(V,Patm,dt,Pag,Pbg){var a=Pag+Patm,b=Pbg+Patm;return V/(Patm*dt)*a*Math.log(a/b);}
  function leakDecayShort(V,Patm,dt,Pag,Pbg){return V*(Pag-Pbg)/(dt*Patm)*1.25;}
  function leakHole(d,Pg,C,Patm,T){return 60*C*Math.PI/4*Math.pow(d/1000,2)*((Pg+or(Patm,1.01325))*1e5)*K.orif/(Math.sqrt(or(T,20)+K.T0)*K.rho0);}
  function atPressure(Q,Pold,Pnew,Patm){return Q*(Pnew+Patm)/(Pold+Patm);} // ความต้องการเทียม
  function ghg(kWh,ef){return kWh*ef/1000;} // บทที่ 8 tCO2e

  function efOf(v){return v.fw==='tver'?or(v.efT,K.EF.tver):or(v.efC,K.EF.cfo);}

  /* ---- ส่วนร่วมโหมด A ---- */
  function condA(v,R){
    var c={P1:v.P1,T1:v.T1,rh:v.RH1/100},pa=or(v.Patm,v.P1); // ไม่กรอก P_atm: ใช้ P1 ตามตัวอย่าง A1
    if(!(v.P1>0.5&&v.P1<1.2))R.err.push('P1 ต้องเป็นความดันสัมบูรณ์ (bar abs) ปกติ 0.90–1.03 ถ้าอ่านเป็น kPa ให้หาร 100');
    if(!(v.P1C>0.5&&v.P1C<1.2))R.err.push('ความดันเข้าตามสัญญาต้องเป็นความดันสัมบูรณ์ (bar abs)');
    if(!(v.p2R>0)||!(v.p2C>0))R.err.push('ความดันจ่ายต้องมากกว่า 0 barg');
    if(v.RH1<0||v.RH1>100)R.err.push('RH1 ต้องอยู่ระหว่าง 0 ถึง 100%');
    if(R.err.length)return null;
    var n=v.stg==='2'?2:1,P2=v.p2R+pa,rR=P2/v.P1,rC=(v.p2C+v.P1C)/v.P1C;
    c.pa=pa;c.P2=P2;c.rR=rR;c.rC=rC;c.n=n;c.K1=1;c.K4=1;c.K5=k5(v.P1C,v.P1);c.K6=k6(rC,rR,n);
    c.K13calc=k13(v.P1,v.T1,c.rh);c.K13=v.k13==='yes'?c.K13calc:1;
    // ตารางที่ 11 ขีดจำกัดสภาวะทดสอบ
    var Tc=or(v.TcR,v.cool==='water'?NaN:v.T1),lim=v.cool==='water'?5:10;
    c.lim=[['ความดันเข้า',(v.P1/v.P1C-1)*100,10,'%'],['ความดันจ่าย (สัมบูรณ์)',(P2/(v.p2C+v.P1C)-1)*100,2,'%'],
      [v.cool==='water'?'อุณหภูมิน้ำหล่อเย็น':'อุณหภูมิอากาศหล่อเย็น',Tc-v.TcC,lim,'K']];
    c.limOK=c.lim.every(function(x){return !ok(x[1])||Math.abs(x[1])<=x[2]+1e-9;});
    if(v.cool==='water'&&!ok(v.TcR))R.warn.push('ยังไม่กรอกอุณหภูมิน้ำหล่อเย็นขณะทดสอบ จึงยังตรวจขีด ±5 K ไม่ได้');
    if(!c.limOK)R.warn.push('สภาวะทดสอบเกินขีดของ ISO 1217 ผลนี้ใช้ตัดสินไม่ได้ เว้นแต่ตกลงไว้ก่อน');
    return c;}
  function dev(a,g){return (a/g-1)*100;}
  // รูปที่ 13: ขีด (เครื่องหมาย s=-1 ขีดล่าง, +1 ขีดบน) ; pump=true ใช้กติกาช่วงขีด ± U
  function judge(d,t,s,U,pump){var pass=s<0?d>=-t-1e-9:d<=t+1e-9,m=s<0?d+t:t-d;
    return pump&&ok(U)&&Math.abs(m)<U?'retest':pass?'pass':'fail';}

  /* ---- โหมด A Level 1: ความเร็วคงที่ ภาระเต็ม 1 จุด ---- */
  function acceptL1(v){
    var R={err:[],warn:[]},c=condA(v,R);if(!c)return R;R.c=c;
    var pump=v.meth!=='meter';R.pump=pump;
    if(!(v.FC>0&&v.SC>0)){R.err.push('ค่ารับประกัน FAD และ SEC ต้องมากกว่า 0');return R;}
    if(pump){
      var V=v.Vt+v.Vp,Ps=v.Psg+c.pa,Pe=v.Peg+c.pa;R.V=V;R.Ps=Ps;R.Pe=Pe;
      if(!(V>0)){R.err.push('ปริมาตรถังรวมท่อต้องมากกว่า 0');return R;}
      if(!(v.Peg>v.Psg)){R.err.push('ความดันปลายช่วง P<sub>e</sub> ต้องสูงกว่าต้นช่วง P<sub>s</sub> ตรวจว่ากรอกสลับช่องหรือไม่');return R;}
      var bad=v.runs.some(function(r){return !(r.dt>0)||!ok(r.Ts)||!ok(r.Te)||!(r.kW>0);});
      if(bad){R.err.push('ตารางรอบทดสอบ: ทุกรอบต้องมี Δt, T<sub>s</sub>, T<sub>e</sub> และ kW ที่มากกว่า 0');return R;}
      R.runs=v.runs.map(function(r){
        var o={dt:r.dt,Ts:r.Ts,Te:r.Te,kW:r.kW,F:fadPump(V,v.P1,v.T1,Ps,Pe,r.Ts,r.Te,r.dt),short:fadPumpShort(V,v.P1,v.T1,Ps,Pe,r.Te,r.dt)};
        if(ok(v.Pmg)&&r.tm>0&&r.tm<r.dt&&ok(r.Tm))o.tail=fadPump(V,v.P1,v.T1,v.Pmg+c.pa,Pe,r.Tm,r.Te,r.dt-r.tm);return o;});
      var Fs=R.runs.map(function(r){return r.F;});
      if(v.runs.some(function(r){return r.Ts>100||r.Te>100;})){R.err.push('อุณหภูมิถังต้องไม่เกิน 100 °C');return R;}
      v.runs.forEach(function(r,i){if(r.Te<r.Ts)R.warn.push('รอบที่ '+(i+1)+': อุณหภูมิถังปลายช่วงต่ำกว่าต้นช่วง ตรวจว่ากรอก T<sub>s</sub> กับ T<sub>e</sub> สลับกันหรือไม่');});
      if(Fs.some(function(x){return !(x>0);})){R.err.push('FAD จาก pump-up ไม่เป็นบวก ตรวจความดัน อุณหภูมิถัง และเวลา');return R;}
      R.FR=mean(Fs);R.WR=mean(R.runs.map(function(r){return r.kW;}));R.spread=(Math.max.apply(null,Fs)/Math.min.apply(null,Fs)-1)*100;
      var tl=R.runs.filter(function(r){return ok(r.tail);});
      if(tl.length){R.tail=mean(tl.map(function(r){return r.tail;}));R.tailDev=(R.tail/mean(tl.map(function(r){return r.F;}))-1)*100;
        if(Math.abs(R.tailDev)>3)R.warn.push('FAD ช่วงปลายต่างจากทั้งช่วงเกิน 3% ให้ตรวจรั่วและอุณหภูมิถัง หรือใช้มิเตอร์แทน');
        if(R.tailDev<-1){R.FR=R.FR*(1+R.tailDev/100);R.useTail=true;R.warn.push('FAD ช่วงปลายต่ำกว่าทั้งช่วงเกิน 1% จึงใช้ค่าช่วงปลายเป็นค่าตัดสิน (ข้อ 3.2.4)');}}
      if(!(R.FR>0)){R.err.push('FAD ช่วงปลายไม่เป็นบวก ตรวจความดันกลางช่วง เวลา และอุณหภูมิถัง');return R;}
      if(R.runs.length<3)R.warn.push('pump-up ต้องทำซ้ำอย่างน้อย 3 รอบ');
      if(R.spread>2)R.warn.push('FAD สูงสุดกับต่ำสุดต่างกันเกิน 2% ให้ปรับวิธีหรือเครื่องมือแล้วทดสอบใหม่');
      if(v.Peg-v.Psg<5-1e-9)R.warn.push('ช่วงความดัน pump-up แคบกว่า 5 bar ความไม่แน่นอนจะสูงขึ้น');
      if(v.Peg<v.p2C)R.warn.push('P<sub>e</sub> ต่ำกว่าความดันพิกัด ช่วงวัดต้องคลุมความดันพิกัด');
      // ข้อ 4.5 ; ใช้ค่าเฉลี่ยของทุกรอบ
      var dt=mean(v.runs.map(function(r){return r.dt;})),Te=mean(v.runs.map(function(r){return r.Te;}))+K.T0,Ts=mean(v.runs.map(function(r){return r.Ts;}))+K.T0,D=Pe/Te-Ps/Ts;
      R.u={V:rss([v.uVt,v.uVp])/V*100,P:Math.SQRT2*v.uP/(Pe-Ps)*100,t:v.ut/dt*100,Te:Pe/Te/D*v.uT/Te*100,Ts:Ps/Ts/D*v.uT/Ts*100,one:v.u1,w:v.uw};
      R.UF=rss([R.u.V,R.u.P,R.u.t,R.u.Te,R.u.Ts,R.u.one,R.u.w]);
    }else{
      if(!(v.Qm>0&&v.Wm>0)){R.err.push('ค่าที่มิเตอร์อ่านและกำลังไฟฟ้าต้องมากกว่า 0');return R;}
      R.FR=toFAD(v.Qm,v.basis,c,{P:v.bP,T:v.bT,rh:v.bRH});R.WR=v.Wm;R.UF=v.uF;}
    finishA(R,v,c);
    var t=tol(v.FC);R.tol=[or(v.tolF,t[0]),or(v.tolS,t[1]),or(v.tolN,t[2])];
    R.dF=dev(R.FK,v.FC);R.dS=dev(R.SK,v.SC);R.dW=ok(v.WC)?dev(R.WK,v.WC):NaN;
    R.dN=ok(v.NC)&&ok(v.NR)?dev(v.NR,v.NC):NaN;
    R.jF=judge(R.dF,R.tol[0],-1,R.UF*R.FK/v.FC,pump);R.jS=judge(R.dS,R.tol[1],1,R.US*R.SK/v.SC,pump);R.jN=ok(R.dN)?judge(R.dN,R.tol[2],1):null;
    R.Uok=R.US<=v.Umax+1e-9;R.limF=v.FC*(1-R.tol[0]/100);R.limS=v.SC*(1+R.tol[1]/100);
    R.verdict=verdict([R.jF,R.jS,R.jN],c.limOK,R.Uok&&!(R.spread>2));
    if(!R.Uok)R.warn.push('U ของ SEC เกินค่าสูงสุดที่ตกลง ให้ปรับเครื่องมือหรือวิธีแล้วทดสอบใหม่');
    if(ok(v.NR)&&v.NR/R.WR>0.35)R.warn.push('กำลัง no-load เกิน 35% ของกำลัง load ให้ตรวจ blow-down valve และ inlet valve');
    if(ok(v.WC)&&Math.abs(v.WC/v.FC/v.SC-1)>0.01)R.warn.push('ค่ารับประกันไม่สอดคล้องกัน: กำลัง ÷ FAD = '+(v.WC/v.FC).toFixed(3)+' แต่ SEC รับประกัน = '+v.SC);
    R.grade=grade(R.SK,v.p2C);R.fu=ok(v.NR)?v.NR/R.WR:NaN;
    gA(R,v,R.WR,R.FR);return R;}
  function finishA(R,v,c){
    R.SR=R.WR/R.FR;R.FK=c.K1*c.K13*R.FR;R.WK=c.K4*c.K5*R.WR;R.WKF=R.WK/R.FK;R.SK=R.WKF*c.K6;
    R.Wis=wIs(v.P1,R.FR,c.rR,c.n);R.Wiso=wIso(v.P1,R.FR,c.rR);R.eis=R.Wis/R.WR*100;R.eiso=R.Wiso/R.WR*100;
    if(R.eis>=100)R.err.push('η<sub>is</sub> = '+R.eis.toFixed(1)+'% เป็นไปไม่ได้ ตรวจหน่วยของ FAD (m<sup>3</sup>/min ไม่ใช่ m<sup>3</sup>/h) ฐานปริมาตร และกำลังไฟฟ้า');
    else if(R.eis>85||R.eis<35)R.warn.push('η<sub>is</sub> = '+R.eis.toFixed(1)+'% อยู่นอกช่วงที่พบทั่วไป ตรวจ FAD ความดัน และกำลังไฟฟ้า');
    R.ukW=rss([v.uW1,v.uW2]);R.US=rss([R.UF,R.ukW]);
    R.nm3=fromFAD(R.FR,'nm3',c);R.sm3=fromFAD(R.FR,'sm3',c);}
  function verdict(js,lim,q){js=js.filter(Boolean);if(!lim||!q)return 'invalid';if(js.indexOf('retest')>=0)return 'retest';return js.indexOf('fail')>=0?'fail':'pass';}
  function gA(R,v,W,F){R.ef=efOf(v);R.kWhY=W*v.hY;R.tY=ghg(R.kWhY,R.ef);R.t3=v.fw==='cfo'?ghg(R.kWhY,or(v.ef3,0)):NaN;R.gm3=W/F/60*1000*R.ef;} // kgCO2e ต่อ 1,000 m³

  /* ---- โหมด A Level 2: VSD หลายจุด (ISO 1217 Annex E) ---- */
  function acceptL2(v){
    var R={err:[],warn:[]},c=condA(v,R);if(!c)return R;R.c=c;
    if(!v.pts||!v.pts.length){R.err.push('ตารางจุดทดสอบ: กรอกอย่างน้อย 1 จุด');return R;}
    if(v.pts.some(function(p){return !(p.FC>0&&p.SC>0&&p.Q>0&&p.kW>0);})){R.err.push('ตารางจุดทดสอบ: ทุกจุดต้องมี FAD รับประกัน SEC รับประกัน ค่าที่มิเตอร์อ่าน และ kW ที่มากกว่า 0');return R;}
    R.UF=v.uF;R.pts=v.pts.map(function(p,i){
      var o={FC:p.FC,SC:p.SC,WR:p.kW,w:p.w,FR:toFAD(p.Q,v.basis,c,{P:v.bP,T:v.bT,rh:v.bRH})};finishA2(o,v,c);
      var t=tol(p.FC);o.tol=[or(v.tolF,t[0]),or(v.tolS,t[1])];o.dF=dev(o.FK,p.FC);o.dS=dev(o.SK,p.SC);
      o.jF=judge(o.dF,o.tol[0],-1);o.jS=judge(o.dS,o.tol[1],1);o.res=o.jF==='pass'&&o.jS==='pass'?'pass':'fail';
      if(o.eis>=100)R.err.push('จุดที่ '+(i+1)+': η<sub>is</sub> เกิน 100% ตรวจฐานปริมาตรของมิเตอร์และกำลังไฟฟ้า');return o;});
    if(R.err.length)return R;
    R.ukW=rss([v.uW1,v.uW2]);R.US=rss([R.UF,R.ukW]);R.Uok=R.US<=v.Umax+1e-9;
    if(!R.Uok)R.warn.push('U ของ SEC เกินค่าสูงสุดที่ตกลง ให้ปรับเครื่องมือหรือวิธีแล้วทดสอบใหม่');
    if(R.pts.length<5)R.warn.push('ISO 1217 Annex E ใช้อัตราไหลสูงสุด จุดกลางอย่างน้อย 3 จุด และต่ำสุด รวมไม่น้อยกว่า 5 จุด');
    var N=ok(v.NC)&&ok(v.NR);R.tolN=or(v.tolN,10);R.dN=N?dev(v.NR,v.NC):NaN;R.jN=N?judge(R.dN,R.tolN,1):null;R.NK5=N?v.NR*c.K5:NaN;R.dNK5=N?dev(R.NK5,v.NC):NaN;
    if(!N)R.warn.push('ยังไม่มีผลกำลัง no-load เทียบค่ารับประกัน');
    // ค่าถ่วงน้ำหนัก (ข้อตกลงเพิ่มระหว่างคู่สัญญา)
    var hw=R.pts.every(function(p){return p.w>=0;}),sw=hw?sum(R.pts.map(function(p){return p.w;})):0;
    if(sw>0){var a=function(f){return sum(R.pts.map(function(p){return p.w*f(p);}));};
      R.w={W:a(function(p){return p.WR;})/sw,F:a(function(p){return p.FR;})/sw,FK:a(function(p){return p.FK;})/sw};
      R.w.SR=R.w.W/R.w.F;R.w.SK=R.w.W/R.w.FK*c.K5*c.K6;R.w.SC=a(function(p){return p.SC*p.FC;})/a(function(p){return p.FC;});R.w.d=dev(R.w.SK,R.w.SC);
      if(Math.abs(sw-100)>0.5)R.warn.push('ผลรวมน้ำหนักเวลาเป็น '+sw+'% ไม่ใช่ 100% โปรแกรมปรับสัดส่วนให้แล้ว');}
    else if(R.pts.some(function(p){return p.w>=0;}))R.warn.push('กรอกน้ำหนักเวลาไม่ครบทุกจุด จึงไม่แสดงค่าถ่วงน้ำหนัก');
    R.verdict=verdict(R.pts.map(function(p){return p.res;}).concat([R.jN]),c.limOK,R.Uok);
    gA(R,v,R.w?R.w.W:R.pts[0].WR,R.w?R.w.F:R.pts[0].FR);return R;}
  function finishA2(o,v,c){o.SR=o.WR/o.FR;o.FK=c.K1*c.K13*o.FR;o.WK=c.K4*c.K5*o.WR;o.SK=o.WK/o.FK*c.K6;
    o.eis=wIs(v.P1,o.FR,c.rR,c.n)/o.WR*100;o.eiso=wIso(v.P1,o.FR,c.rR)/o.WR*100;}

  /* ---- การรั่ว ใช้ร่วมโหมด B : ข้อ 3.4, 4.4 ---- */
  function leaks(v,F,Pav,R){
    var L={},Pa=v.pB;
    var lu=(v.lk||[]).filter(function(r){return r.T>0&&r.t>=0;});
    if(lu.length){L.T=sum(lu.map(function(r){return r.T;}));L.t=sum(lu.map(function(r){return r.t;}));L.share=L.T/(L.T+L.t);L.lu=leakLU(F,L.T,L.t);L.n=lu.length;
      if(lu.length<5)R.warn.push('ทดสอบรั่วแบบ load/unload ควรบันทึกอย่างน้อย 5 รอบ');}
    if(v.dV>0&&v.dt>0&&ok(v.Pag)&&ok(v.Pbg)){
      if(!(v.Pag>v.Pbg)){R.err.push('ทดสอบรั่วแบบความดันตก: P<sub>a</sub> ต้องสูงกว่า P<sub>b</sub>');return L;}
      L.dec=leakDecay(v.dV,Pa,v.dt,v.Pag,v.Pbg);L.decShort=leakDecayShort(v.dV,Pa,v.dt,v.Pag,v.Pbg);L.decAvg=ok(Pav)?atPressure(L.dec,v.Pag,Pav,Pa):L.dec;}
    var tg=(v.tags||[]).filter(function(r){return r.d>0&&r.n>0;});
    if(tg.length){L.tagN=sum(tg.map(function(r){return r.n;}));L.tag=sum(tg.map(function(r){return r.n*leakHole(r.d,or(r.P,or(v.Pag,7)),K.Cd[v.hole]||0.61,1.01325,20);}));}
    var src=v.lsrc||'auto';
    L.src=src!=='auto'?src:ok(L.lu)?'lu':ok(L.dec)?'dec':ok(L.tag)?'tag':'';
    L.Q=L.src==='lu'?L.lu:L.src==='dec'?L.decAvg:L.src==='tag'?L.tag:NaN;
    if(L.src&&!ok(L.Q))R.warn.push('วิธีทดสอบรั่วที่เลือกยังไม่มีข้อมูล');
    if(L.src==='tag')R.warn.push('ปริมาณรั่วมาจากการประเมินขนาดรูเท่านั้น ควรทดสอบทั้งระบบด้วยวิธี load/unload หรือความดันตก');
    if(ok(L.tag)&&ok(L.Q)&&L.src!=='tag'){L.tagDev=dev(L.tag,L.Q);if(Math.abs(L.tagDev)>30)R.warn.push('ผลรวมจากการสำรวจ ultrasonic ต่างจากผลทดสอบระบบเกิน ±30% ให้สำรวจหรือทดสอบซ้ำ');}
    if(ok(L.lu)&&ok(L.decAvg))L.decDev=dev(L.decAvg,L.lu);
    return L;}
  function useful(R,L,v){ // SEC_useful และ Leak% สองฐาน (ตารางที่ 6)
    var pg=or(v.Qpg,0);R.purge=pg;
    if(ok(L.Q)||pg>0){var u=R.Q-or(L.Q,0)-pg;
      if(u<=0){R.err.push('ลมรั่วรวม purge ('+(or(L.Q,0)+pg).toFixed(2)+') มากกว่าลมที่ผลิตเฉลี่ย ('+R.Q.toFixed(2)+' m<sup>3</sup>/min) ตรวจ FAD ผลทดสอบรั่ว และเวลา load');return;}
      R.Quse=u;R.Suse=R.Wavg/u;R.Dleak=R.Suse-R.Sper;}
    else R.warn.push('ยังไม่มีผลทดสอบรั่ว จึงยังไม่แสดง SEC ต่อลมที่ใช้จริง');
    if(ok(L.Q)){R.leakA=L.Q/R.Frat*100;R.leakB=L.Q/R.Q*100;}}
  function dpress(v,R,W){ // ข้อ 1.6, ตารางที่ 6, 23
    var s=[['P2','ทางออกคอมเพรสเซอร์',v.P2],['P3','หลังถังพัก',v.P3],['P4','หลัง dryer',v.P4],['P5','หลังกรอง',v.P5],['P6','จุดใช้งานไกลสุด',v.P6]].filter(function(x){return ok(x[2]);});
    var o={seg:[]};for(var i=1;i<s.length;i++){var d=s[i-1][2]-s[i][2];o.seg.push([s[i-1][0]+' → '+s[i][0],s[i][1],d,W*K.pctPerBar*d]);if(d<0)R.warn.push('ความดัน '+s[i][0]+' สูงกว่า '+s[i-1][0]+' ตรวจเครื่องวัดหรือช่องที่กรอก');}
    if(ok(v.P2)&&ok(v.P6)){o.tot=v.P2-v.P6;if(o.tot>0.7)R.warn.push('ความดันตกของระบบ '+o.tot.toFixed(2)+' bar เกินเกณฑ์ 0.5–0.7 bar');}
    if(ok(v.P3)&&ok(v.P6)&&ok(v.P2)){o.pct=(v.P3-v.P6)/v.P2*100;if(o.pct>10)R.warn.push('ความดันตกจากถังพักถึงจุดใช้งานเกิน 10% ของความดันจ่าย');}
    return o.seg.length?o:null;}
  function annual(R,v,hrs){R.ef=efOf(v);R.hrs=hrs;R.kWhY=R.Wavg*hrs;R.tY=ghg(R.kWhY,R.ef);R.t3=v.fw==='cfo'?ghg(R.kWhY,or(v.ef3,0)):NaN;
    R.t1=ok(v.mref)&&ok(v.gwp)?v.mref*v.gwp/1000:NaN;R.gm3=R.Sper/60*1000*R.ef;}
  function baseB(v,R){if(!(v.pB>0.5&&v.pB<1.2)){R.err.push('ความดันอากาศเข้าต้องเป็น bar abs ปกติ 0.90–1.03');return false;}return true;}

  /* ---- โหมด B Level 1: เครื่องเดียว ---- */
  function serviceL1(v){
    var R={err:[],warn:[]};if(!baseB(v,R))return R;
    if(ok(v.fix))v.fix=Math.min(100,Math.max(0,v.fix));
    if(v.W2<0||v.Pav<=0){R.err.push('กำลังไฟฟ้าอุปกรณ์ช่วยต้องไม่ติดลบ และความดันเฉลี่ยต้องมากกว่า 0');return R;}
    if(!(v.FA>0&&v.SF>0)){R.err.push('FAD<sub>A</sub> และ SEC<sub>full</sub> ต้องมากกว่า 0');return R;}
    var lu=v.ctl==='lu',W2=or(v.W2,0);R.lu=lu;R.Frat=v.FA;R.Sfull=v.SF;
    if(lu){
      if(!(v.tL>0&&v.tU>=0&&v.EL>0&&v.EU>=0)){R.err.push('เวลาและพลังงานช่วง load ต้องมากกว่า 0 (ถ้าไม่มีช่วง load จะคำนวณ SEC ไม่ได้)');return R;}
      R.H=v.tL+v.tU;R.LF=v.tL/R.H;R.WL=v.EL/v.tL;R.WN=v.tU>0?v.EU/v.tU:0;R.E=v.EL+v.EU;R.x=R.LF;
      R.fu=v.WU/R.WL;R.fue=v.tU>0?R.WN/R.WL:R.fu;R.chk=R.WL/(v.SF*v.FA)*100; // ข้อ 3.5
      if(R.WN>=R.WL&&v.tU>0){R.err.push('กำลังช่วงไม่ได้ load ไม่ควรสูงกว่ากำลังช่วง load ตรวจว่ากรอกเวลาและพลังงานสลับกันหรือไม่');return R;}
      if(R.chk<70||R.chk>140){R.err.push('SEC<sub>full</sub> × FAD<sub>A</sub> ไม่สอดคล้องกับ kW ขณะ load ('+R.chk.toFixed(0)+'%) ตรวจหน่วยของ SEC (kW ต่อ m<sup>3</sup>/min = kWh/m<sup>3</sup> × 60) และ FAD');return R;}
      if(ok(v.WU)&&!(v.WU>=0&&v.WU<R.WL)){R.err.push('กำลัง unload ที่บังคับวัดต้องน้อยกว่ากำลังขณะ load');return R;}
      if(R.chk<95||R.chk>105)R.warn.push('kW ขณะ load เป็น '+R.chk.toFixed(0)+'% ของค่าตรวจรับ (ควร 95–105%) ตรวจความดันตั้ง กรอง และความดันเข้า');
      if(R.fu>0.35)R.warn.push('กำลัง unload เกิน 35% ของ load ให้ตรวจ blow-down valve และ inlet valve');
      if(R.fu<0.15)R.warn.push('กำลัง unload ต่ำกว่า 15% ของ load ตรวจว่าเครื่อง auto-stop หรือวัดผิดช่วง');
      if(R.fue<R.fu-0.005)R.warn.push('กำลังเฉลี่ยช่วงไม่ได้ load ต่ำกว่าค่า unload ที่บังคับวัด อาจมีช่วงหยุดเครื่อง (auto-stop) D<sub>cyc</sub> จะติดลบ');
    }else{
      if(!(v.Et>0&&v.Ht>0&&v.xp>0&&v.xp<=110)){R.err.push('พลังงาน เวลา และสัดส่วนลมต้องมากกว่า 0 และสัดส่วนลมไม่เกิน 110%');return R;}
      R.H=v.Ht;R.x=Math.min(v.xp/100,1.1);R.LF=R.x;R.E=v.Et;}
    R.Q=R.LF*v.FA;R.m3=R.Q*60*R.H;R.Wc=R.E/R.H;R.Wavg=R.Wc+W2;R.W2=W2;R.Sper=R.Wavg/R.Q;
    if(!lu&&R.Wc<wIs(v.pB,R.Q,(or(v.P2,v.Pav)+v.pB)/v.pB,1)){R.err.push('กำลังเฉลี่ยต่ำกว่างานอัดอุดมคติของลมที่ผลิต ตรวจหน่วยพลังงาน (kWh) เวลา และสัดส่วนลม');return R;}
    var m=mult(v.ctl,Math.min(R.x,1),K.fuStd);if(!ok(m)){R.err.push('คู่มือไม่มีตัวคูณ SEC คาดหวังของเทอร์โบที่ภาระต่ำกว่า 20%');return R;}
    R.mult=m;R.Sexp=v.SF*m;R.Dload=R.Sexp-v.SF;R.Dcyc=lu?v.SF*(R.fue-R.fu)*(1-R.LF)/R.LF:0;R.Ddry=W2/R.Q;R.Dcond=R.Sper-R.Ddry-R.Sexp-R.Dcyc;
    var L=R.L=leaks(v,v.FA,v.Pav,R);if(R.err.length)return R;useful(R,L,v);if(R.err.length)return R;
    if(lu&&v.Vs>0&&v.band>0){R.Nth=cycles(v.Vs,v.band,v.pB,v.FA,R.Q);R.tank=v.Vs/v.FA;}
    if(lu&&ok(v.nc))R.N=v.nc/R.H;
    var pg=or(v.P2,v.Pav),r=(pg+v.pB)/v.pB;R.eis=wIs(v.pB,v.FA,r,1)/(lu?R.WL:v.SF*v.FA)*100;
    if(R.eis>=100){R.err.push('η<sub>is</sub> ที่ภาระเต็มเกิน 100% ตรวจ FAD<sub>A</sub> (m<sup>3</sup>/min) และกำลังไฟฟ้า');return R;}
    R.dp=dpress(v,R,R.Wavg);R.grade=grade(v.SF,or(v.Pav,pg));
    if(lu){var sl=v.EL/(R.Wavg*R.H),su=ok(R.Quse)?R.Quse/R.Q:1; // รูปที่ 19 พลังงานไฟฟ้าไปไหน (% ของทั้งหมด)
      R.split=[['งานอัด isentropic ของลมที่ใช้จริง',sl*su*R.eis],['การสูญเสียในเครื่องของลมที่ใช้จริง',sl*su*(100-R.eis)],['ลมที่รั่ว'+(R.purge>0?'และ purge':''),sl*(1-su)*100],['ช่วงไม่ได้ load',v.EU/(R.Wavg*R.H)*100]];if(W2>0)R.split.push(['dryer และอุปกรณ์ช่วย',W2/R.Wavg*100]);}
    // ข้อ 4.7 ตารางที่ 14, 15, 20 — คิดตามลำดับ
    var day=24,M=R.M=[],W=R.Wavg,Q=R.Q;
    R.C=lu?1-R.fue:v.ctl==='vsd'?K.Cctrl.vsd:v.ctl==='mod'?K.Cctrl.mod:0; // เทอร์โบไม่มีค่าในตารางที่ 14
    R.Sinc=lu?R.WL/v.FA:v.SF;
    if(v.ctl==='turbo'&&ok(L.Q)&&v.fix>0)R.warn.push('คู่มือไม่มีค่าส่วนลดกำลังของเทอร์โบเมื่อลดลม จึงไม่คิดผลประหยัดจากการซ่อมรั่ว');
    if(ok(L.Q)&&v.fix>0&&R.C>0){var dQ=v.fix/100*L.Q,dk=dQ*R.Sinc*R.C;R.dQ=dQ;M.push(['leak','ซ่อมรั่ว '+v.fix+'%',dk]);W-=dk;Q-=dQ;R.x2=Q/v.FA;
      R.wrong=dQ*R.Sper*day;} // ถ้าคิดด้วย SEC เฉลี่ย (ผิด)
    var x2=Q/v.FA;
    if(lu){var wt=v.fuT*R.WL;if(v.WU>wt){var d2=(v.WU-wt)*(1-x2);M.push(['unl','ซ่อมวาล์วให้กำลัง unload เหลือ '+Math.round(v.fuT*100)+'%',d2]);W-=d2;}
      R.SV=v.SF*multVSD(x2);var d3=W-W2-R.SV*Q;if(d3>0)M.push(['vsd','เปลี่ยนเป็น VSD (ลงทุน)',d3]);else R.warn.push('ที่ภาระนี้การเปลี่ยนเป็น VSD ไม่ให้ผลประหยัดตามแบบจำลองทั่วไป');
      R.alt=Math.max(0,(R.WN-v.WU)*(1-x2));}
    R.save=sum(M.map(function(a){return a[2];}));R.Wnew=R.Wavg-R.save;R.Qnew=Q;
    annual(R,v,day*v.dY);R.Usec=[5,8];return R;}

  /* ---- sequencer รายช่วง (ตัวอย่าง B2): ลองทุกชุดเครื่อง หนึ่งเครื่องเป็น trim ที่เหลือเต็มภาระหรือหยุด เลือกชุดที่ใช้กำลังไฟฟ้าต่ำสุด ---- */
  function sequencer(Q,mc){
    if(!(Q>1e-6))return {W:0,n:0,over:false};
    var N=mc.length,FT=sum(mc.map(function(m){return m.F;})),best=null;
    if(Q>=FT*(1-1e-9))return {W:sum(mc.map(function(m){return m.WL;})),n:N,over:Q>FT*1.02};
    for(var mask=1;mask<(1<<N);mask++)for(var t=0;t<N;t++){if(!(mask>>t&1))continue;
      var qb=0,wb=0,n=0;for(var k=0;k<N;k++)if(mask>>k&1){n++;if(k!==t){qb+=mc[k].F;wb+=mc[k].WL;}}
      var x=(Q-qb)/mc[t].F;if(x<-1e-9||x>1+1e-6)continue;x=Math.max(0,Math.min(1,x));
      var w=wb+x*mc[t].WL+(1-x)*mc[t].WN;if(!best||w<best.W-1e-9)best={W:w,n:n,over:false};}
    return best||{W:sum(mc.map(function(m){return m.WL;})),n:N,over:true};}

  /* ---- โหมด B Level 2: ทั้งระบบ รายช่วง ---- */
  function serviceL2(v){
    var R={err:[],warn:[]};if(!baseB(v,R))return R;
    if(ok(v.fix))v.fix=Math.min(100,Math.max(0,v.fix));if(ok(v.unr))v.unr=Math.min(100,Math.max(0,v.unr));
    if(v.W2<0||v.Pav<=0){R.err.push('กำลังไฟฟ้าอุปกรณ์ช่วยต้องไม่ติดลบ และความดันเฉลี่ยต้องมากกว่า 0');return R;}
    if(ok(v.Pav)&&ok(v.Pnew)&&v.Pav-v.Pnew>3){R.err.push('ลดความดันเกิน 3 bar อยู่นอกช่วงที่กฎ 7 % ต่อ bar ใช้ได้');return R;}
    var mc=v.mc.map(function(m){return {F:m.F,WL:m.WL,WN:m.WN,WU:m.WU};});
    if(!mc.length||mc.some(function(m){return !(m.F>0&&m.WL>0&&m.WN>=0);})){R.err.push('ตารางเครื่อง: ทุกเครื่องต้องมี FAD, kW load และ kW เฉลี่ยช่วงไม่ได้ load');return R;}
    if(mc.some(function(m){return m.WN>=m.WL;})){R.err.push('ตารางเครื่อง: kW ช่วงไม่ได้ load ต้องน้อยกว่า kW load');return R;}
    var c={P1:v.pB,T1:v.T1,rh:v.RH1/100},cv=v.basis&&v.basis!=='fad';
    if(cv&&!(ok(v.T1)&&ok(v.RH1))){R.err.push('ต้องกรอก T1 และ RH1 เพื่อแปลงค่ามิเตอร์กลับเป็น FAD');return R;}
    var bad='';
    R.rows=v.hr.map(function(r,i){
      var o={h:or(r.h,1),LF:mc.map(function(m,j){return r['L'+(j+1)];})},has=o.LF.every(ok);
      if(has&&o.LF.some(function(x){return x<0||x>1.001;}))bad=bad||'ช่วงที่ '+(i+1)+': LF ต้องเป็นสัดส่วน 0 ถึง 1 (เช่น 0.87 ไม่ใช่ 87)';
      o.has=has;o.Qlf=has?sum(o.LF.map(function(x,j){return x*mc[j].F;})):NaN;o.Q=ok(r.Q)?toFAD(r.Q,v.basis,c,{P:v.bP,T:v.bT,rh:v.bRH}):o.Qlf;
      o.Wm=has?sum(o.LF.map(function(x,j){return x*mc[j].WL+(1-x)*mc[j].WN;})):NaN;o.W=ok(r.kW)?r.kW:o.Wm;
      if(!(o.h>0))bad=bad||'ช่วงที่ '+(i+1)+': ชั่วโมงต้องมากกว่า 0';
      if(!ok(o.Q)||!ok(o.W))bad=bad||'ช่วงที่ '+(i+1)+': ต้องกรอก LF ให้ครบทุกเครื่อง หรือกรอกทั้ง Q และ kW ที่วัด';return o;});
    if(bad){R.err.push(bad);return R;}
    var H=R.H=sum(R.rows.map(function(o){return o.h;})),avg=function(f){return sum(R.rows.map(function(o){return o.h*f(o);}))/H;};
    R.Q=avg(function(o){return o.Q;});R.Wc=avg(function(o){return o.W;});R.W2=or(v.W2,0);R.Wavg=R.Wc+R.W2;R.m3=R.Q*60*H;R.E=R.Wavg*H;
    if(!(R.Q>0)){R.err.push('ลมเฉลี่ยเป็นศูนย์ จึงคำนวณ SEC ไม่ได้');return R;}
    R.Sper=R.Wavg/R.Q;R.Frat=sum(mc.map(function(m){return m.F;}));R.Sfull=sum(mc.map(function(m){return m.WL;}))/R.Frat;
    R.hasLF=R.rows.every(function(o){return o.has;});
    R.mc=mc.map(function(m,j){var o={F:m.F,WL:m.WL,WN:m.WN,WU:m.WU,S:m.WL/m.F,fue:m.WN/m.WL};if(R.hasLF){o.LF=avg(function(r){return r.LF[j];});o.W=o.LF*m.WL+(1-o.LF)*m.WN;o.Q=o.LF*m.F;}return o;});
    if(R.hasLF){
      R.Qlf=sum(R.mc.map(function(m){return m.Q;}));R.dQlf=dev(R.Qlf,R.Q);if(Math.abs(R.dQlf)>5)R.warn.push('ลมจากมิเตอร์กับผลรวม LF × FAD ต่างกัน '+R.dQlf.toFixed(1)+'% ตรวจฐานปริมาตรของมิเตอร์และ FAD ของเครื่อง');
      // ข้อ 4.6 รวมรายเครื่อง: SEC_full และ SEC_exp ถ่วงด้วยลมที่แต่ละเครื่องผลิต (เครื่องเดียวได้ผลเท่า Level 1)
      R.S0=sum(R.mc.map(function(m){return m.LF*m.WL;}))/R.Qlf;R.Sexp=sum(R.mc.map(function(m){return m.WL*(m.LF+K.fuStd*(1-m.LF));}))/R.Qlf;
      R.Dload=R.Sexp-R.S0;var wu=R.mc.every(function(m){return ok(m.WU);});R.Dcyc=wu?sum(R.mc.map(function(m){return (m.WN-m.WU)*(1-m.LF);}))/R.Qlf:NaN;
      R.Ddry=R.W2/R.Q;R.Dcond=R.Sper-R.Ddry-R.Sexp-or(R.Dcyc,0);}
    var L=R.L=leaks(v,or(v.QlT,mc[0].F),v.Pav,R);if(R.err.length)return R;useful(R,L,v);if(R.err.length)return R;
    R.dp=dpress(v,R,R.Wavg);
    if(ok(v.P2)){R.eis=wIs(v.pB,R.Frat,(v.P2+v.pB)/v.pB,1)/sum(mc.map(function(m){return m.WL;}))*100;if(R.eis>=100){R.err.push('η<sub>is</sub> เกิน 100% ตรวจ FAD และ kW load ในตารางเครื่อง');return R;}}
    if(ok(v.T1)&&ok(v.RH1)){var st=psy().state(v.T1,psy().W_rh(v.T1,v.RH1/100,v.pB*100),v.pB*100);R.rho=st.rho;R.kgmin=R.Q*st.rho;R.nm3=fromFAD(R.Q,'nm3',c);R.sm3=fromFAD(R.Q,'sm3',c);}
    if(ok(v.T2)&&ok(v.T1)){R.app=v.T2-v.T1;if(R.app>15)R.warn.push('ลมออกสูงกว่าอากาศเข้า '+R.app.toFixed(1)+' °C (เกณฑ์ ≤ 10–15 °C) ควรล้าง cooler');}
    if(ok(v.PDP))R.cls=v.PDP<=-70?1:v.PDP<=-40?2:v.PDP<=-20?3:v.PDP<=3?4:v.PDP<=7?5:v.PDP<=10?6:null; // ตารางที่ 30
    if(ok(v.T3)&&ok(v.T4)&&ok(v.F2)){ // heat recovery: ความร้อนที่ตัวกลางรับไป
      if(v.T4<=v.T3)R.warn.push('T4 ต้องสูงกว่า T3 จึงจะคิดความร้อนที่นำกลับได้');
      else{R.heat=v.med==='air'?v.F2/3600/psy().Vda(v.T4,0,v.pB*100)*1.006*(v.T4-v.T3):v.F2/3600*K.rhow*K.cpw*(v.T4-v.T3);R.heatP=R.heat/R.Wc*100;
        if(R.heatP>100)R.warn.push('ความร้อนที่วัดได้มากกว่ากำลังไฟฟ้า ตรวจอัตราไหล F2 และอุณหภูมิ');}}
    // มาตรการตามลำดับ: ลดลม → sequencer → ลดความดัน
    var M=R.M=[],W=R.Wavg,dQ=0;
    R.fue=1-sum(mc.map(function(m){return m.WL-m.WN;}))/sum(mc.map(function(m){return m.WL;}));R.C=v.trim==='lu'||!v.trim?1-R.fue:K.Cctrl[v.trim];
    if(ok(L.Q)&&v.fix>0){dQ=v.fix/100*L.Q;var dk=dQ*R.Sfull*R.C;R.dQ=dQ;M.push(['leak','ซ่อมรั่ว '+v.fix+'%',dk]);W-=dk;}
    var over=false;R.rows.forEach(function(o){var s=sequencer(Math.max(0,o.Q-dQ),mc);o.Ws=s.W;o.n=s.n;over=over||s.over;});
    if(over)R.warn.push('บางช่วงต้องการลมมากกว่ากำลังผลิตรวม ผล sequencer ของช่วงนั้นต่ำกว่าจริง ตรวจ Q และ FAD');
    R.Wseq=avg(function(o){return o.Ws;});R.Sseq=(R.Wseq+R.W2)/(R.Q-dQ);
    var ds=W-R.W2-R.Wseq;if(ds>0){M.push(['seq','ใช้ sequencer (รายช่วง)',ds]);W-=ds;}else R.warn.push('sequencer ไม่ลดกำลังไฟฟ้าในโปรไฟล์นี้');
    if(ok(v.Pav)&&ok(v.Pnew)&&v.Pnew<v.Pav){R.dPset=v.Pav-v.Pnew;if(R.dPset>1.5)R.warn.push('ลดความดันเกิน 1.5 bar กฎ 7 % ต่อ bar เป็นค่าประมาณหยาบ ให้ตรวจความต้องการความดันของจุดใช้งานก่อน');var dp=(W-R.W2)*K.pctPerBar*R.dPset;M.push(['band','ลดความดันเฉลี่ย '+R.dPset.toFixed(2)+' bar',dp]);W-=dp;
      if(v.unr>0){var du=v.unr/100*(R.Q-dQ)*K.unregPerBar*R.dPset,dw=du*R.Sfull*R.C;R.dQu=du;M.push(['unreg','ความต้องการเทียมลดลง (ลมที่ไม่มีตัวปรับความดัน)',dw]);W-=dw;}}
    else if(ok(v.Pav)&&ok(v.Pnew)&&v.Pnew>v.Pav)R.warn.push('ความดันใหม่สูงกว่าความดันเดิม จึงไม่คิดผลประหยัด');
    R.Wnew=W;R.save=R.Wavg-W;R.Qnew=R.Q-dQ-or(R.dQu,0);R.Snew=W/R.Qnew;
    R.grade=grade(R.Sfull,or(v.Pav,v.P2));
    annual(R,v,v.hY);if(ok(v.uQ)&&ok(v.uE))R.Usec=rss([v.uQ,v.uE]);return R;}

  function calc(v,mode,level){if(mode==='B'){v=Object.assign({},v);v.T1=or(v.T1b,NaN);v.RH1=or(v.RH1b,NaN);} // ช่อง T1 RH1 ของโหมด B ไม่บังคับ จึงแยกรหัสช่อง
    return mode==='A'?(level===1?acceptL1(v):acceptL2(v)):(level===1?serviceL1(v):serviceL2(v));}

  /* ---- ข้อมูลตัวอย่างจากภาคผนวก จ (ข้อมูลสมมุติเพื่อการสอน) ---- */
  var b2=[[7.2,.87,.18,.07],[7,.87,.15,.07],[7,.87,.15,.07],[7.1,.87,.17,.07],[7.9,.87,.27,.09],[11,.95,.55,.22],[15.3,1,.87,.52],[16.4,1,.94,.62],[16,1,.92,.58],[15.7,1,.9,.55],[15.1,1,.86,.5],[14.2,1,.79,.43],[12.8,1,.67,.33],[15.4,1,.88,.53],[15.8,1,.91,.56],[15.3,1,.87,.52],[14.8,1,.83,.48],[13.3,1,.72,.36],[10.4,.95,.49,.19],[8.8,.95,.31,.12],[8,.87,.28,.1],[7.5,.87,.22,.08],[7.3,.87,.19,.08],[7.2,.87,.18,.07]];
  var SAMPLES=[
    {id:'A1',name:'ตัวอย่าง A1 สกรู 75 kW',mode:'A',level:1,values:{FC:12.5,WC:78.1,SC:6.25,NC:22.5,p2C:7.5,P1C:1.00,TcC:35,P1:1.01,T1:31,RH1:65,p2R:7.5,NR:24.2,meth:'pump',Vt:10,Vp:0.45,Psg:2.7,Peg:7.7,Pmg:4.7,
      runs:[{dt:244.0,Ts:33.2,Te:39.0,kW:78.9,tm:97.2,Tm:36.5},{dt:242.3,Ts:33.6,Te:39.3,kW:79.1,tm:96.5,Tm:36.9},{dt:243.2,Ts:33.8,Te:39.6,kW:79.0,tm:96.8,Tm:37.1}],uVt:0.10,uVp:0.045,uP:0.016,ut:0.5,uT:3,u1:0.2,uw:1.0,uW1:0.5,uW2:0.5,Umax:3}},
    {id:'B1',name:'ตัวอย่าง B1 ใช้งานจริง LF 40%',mode:'B',level:1,values:{ctl:'lu',FA:12.25,SF:6.449,Vs:18.5,band:1.0,Pav:7.5,tL:9.62,tU:14.38,EL:764,EU:409,WU:24.2,nc:201,pB:1.01,
      lk:[{T:1.83,t:8.51},{T:1.78,t:8.64},{T:1.82,t:8.60},{T:1.84,t:8.50},{T:1.79,t:8.58}],dV:18.5,Pag:7.0,Pbg:3.5,dt:41.9,tags:[{d:0.5,n:6},{d:1,n:16},{d:2,n:4},{d:3,n:1}],hole:'sharp',fix:80,fuT:0.25,dY:300}},
    {id:'A2',name:'ตัวอย่าง A2 VSD 160 kW',mode:'A',level:2,values:{NC:32.0,p2C:7.5,P1C:1.00,TcC:35,P1:1.005,T1:30,RH1:60,p2R:7.5,NR:33.1,basis:'fad',
      pts:[{FC:27,SC:6.05,Q:26.62,kW:164.1,w:25},{FC:22,SC:6.00,Q:21.80,kW:132.4,w:30},{FC:17,SC:6.05,Q:16.93,kW:102.4,w:20},{FC:12,SC:6.25,Q:11.88,kW:75.6,w:15},{FC:7,SC:6.75,Q:6.86,kW:47.9,w:10}],uF:2,uW1:0.5,uW2:0.5,Umax:3}},
    {id:'B2',name:'ตัวอย่าง B2 ระบบ 3 เครื่อง',mode:'B',level:2,values:{pB:1.013,T1b:32,basis:'fad',Pav:7.6,Pnew:7.0,mc:[{F:6.4,WL:38.5,WN:12.5},{F:6.4,WL:38.5,WN:12.5},{F:6.4,WL:38.5,WN:12.5}],
      hr:b2.map(function(r){return {h:1,Q:r[0],L1:r[1],L2:r[2],L3:r[3]};}),hY:8000}}];

  var API={K:K,calc:calc,SAMPLES:SAMPLES,usePsy:function(p){psyIn=p;},toFAD:toFAD,fromFAD:fromFAD,refFactor:refFactor,wIs:wIs,wIso:wIso,fadPump:fadPump,fadPumpShort:fadPumpShort,k5:k5,k6:k6,k13:k13,tol:tol,grade:grade,
    multLU:multLU,multMod:multMod,multVSD:multVSD,multTurbo:multTurbo,cycles:cycles,leakLU:leakLU,leakDecay:leakDecay,leakDecayShort:leakDecayShort,leakHole:leakHole,atPressure:atPressure,ghg:ghg,sequencer:sequencer,_ver:'TE_PERF_AIR r1'};
  return API;
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TE_PERF_AIR;
