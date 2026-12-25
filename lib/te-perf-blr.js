/* te-perf-blr.js — เครื่องคำนวณสมรรถนะหม้อไอน้ำ (วิธีทางตรง + วิธีทางอ้อม L1–L7) และการปล่อยก๊าซเรือนกระจก · r1 (25 ธ.ค. 2569)
   Triple E Energy Tools · ลิขสิทธิ์ อ.หนึ่ง กลับทวี
   ไม่แตะ DOM · ใช้ได้ทั้ง browser (ตัวแปร TE_PERF_BLR) และ node (module.exports แล้วเรียก .use(TE_STEAM,TE_PSY))
   เลข "ข้อ" และ "ตาราง" ใน comment หมายถึงคู่มือการตรวจวัดสมรรถนะหม้อไอน้ำที่การ์ดนี้อ้างอิง
   หน่วยภายใน: kg/h · kW · kJ/kg · °C · bar abs · องค์ประกอบเชื้อเพลิงเป็นสัดส่วนมวล as-received (kg/kg) · การสูญเสียเป็น % ของพลังงานเชื้อเพลิง */
var TE_PERF_BLR=(function(){
  'use strict';
  var ST=null,PS=null;
  function use(steam,psy){ST=steam;PS=psy;return api;}
  function env(){if(!ST&&typeof TE_STEAM!=='undefined')ST=TE_STEAM;if(!PS&&typeof TE_PSY!=='undefined')PS=TE_PSY;if(!ST||!PS)throw new Error('ไม่พบโมดูลคุณสมบัติไอน้ำหรืออากาศชื้น');}
  function ok(x){return typeof x==='number'&&isFinite(x);}
  function nz(x,d){return ok(x)?x:d;}
  function sq(a){return Math.sqrt(a.reduce(function(s,x){return s+x*x;},0));}

  /* ───── ค่าคงที่ ───── */
  var K={ATM:1.01325,                       // bar
    LAT:2.442,                              // MJ/kg น้ำ ข้อ 1.2.2
    CPV:1.88,CPW:4.18,HFG25:2442,           // kJ/kg·K, kJ/kg ข้อ 4.3.2
    CO:282990,CASH:33820,                   // kJ/kmol CO, kJ/kg C ข้อ 4.3.3
    CPA:1.01,                               // kJ/kg·K อากาศ purge ตัวอย่าง B1.4
    EVAP:2257,                              // kJ/kg ข้อ 4.2.2
    VM:22.414,                              // m3/kmol ก๊าซอุดมคติ 0 °C 101.325 kPa
    BHP:9.81};                              // kW ต่อ BHP (แรงม้าหม้อไอน้ำ) ภาคผนวก ค.2
  /* ค่าตั้งต้นของช่องกรอก (แก้ได้) */
  var DEF={L6:0.3,Z:1,ZN:1,v:0.5,hy:6000,GWPN2O:265,EFe:0.4750,   // L6 ข้อ 4.3.6 · v ข้อ 4.3.4 · GWP ตาราง 47 · EF ไฟฟ้า ใต้ตาราง 46 · 6,000 ชม. จากกรณีศึกษาข้อ 6.4
    Umax:1.5,uMs:1.0,uCV:0.5,uDh:0.3,uO2:0.2,uTg:3,uM:2,uCiA:1,uL4:25,   // ตัวอย่าง A1.8 และตาราง 41
    fBA:60};
  /* ก๊าซ: มวลโมเลกุล จำนวนอะตอม และค่าความร้อนโมลาร์ที่ 25 °C (ISO 6976, kJ/mol) ใช้ในข้อ A1.2 */
  var GAS=[['CH4',16.043,1,4,0,0,802.60,890.58],['C2H6',30.070,2,6,0,0,1428.64,1560.69],['C3H8',44.097,3,8,0,0,2043.11,2219.17],['C4H10',58.123,4,10,0,0,2657.32,2877.40],['CO2',44.010,1,0,2,0,0,0],['N2',28.014,0,0,0,2,0,0]];
  /* ภาคผนวก ก ตาราง 48: C H S N O M A (% as-received), NCV, GCV (MJ/kg)
     กลุ่ม cls: gas/oil/coal/bio · EF CO2, CH4, N2O (kg/GJ NCV) ตาราง 46 · k = Siegert ฐาน NCV ตาราง 27 (ใช้แสดงเทียบเท่านั้น)
     ดีเซลไม่มีองค์ประกอบในตาราง 48: ใช้ C 86.6 H 13.1 S 0.3 ซึ่งให้อากาศทฤษฎี 14.4 kg/kg และ CO2 สูงสุด 15.4 % ตรงกับตาราง 6
     LPG ใช้ C3H8 70 : C4H10 30 โดยปริมาตร ซึ่งให้ 15.6 kg/kg และ 13.8 % ตรงกับตาราง 6 */
  var FUEL={
    ng:{n:'ก๊าซธรรมชาติ',cls:'gas',y:[90.5,4.5,1.0,0.3,2.5,1.2],ef:[56.1,0.001,0.0001]},
    lpg:{n:'LPG',cls:'gas',y:[0,0,70,30,0,0],ef:[63.1,0.001,0.0001]},
    hfo:{n:'น้ำมันเตา',cls:'oil',c:[86.0,11.5,2.0,0.3,0.2,0,0.05],cv:[40.50,43.00],ef:[77.4,0.003,0.0006]},
    diesel:{n:'ดีเซล',cls:'oil',c:[86.6,13.1,0.3,0,0,0,0],cv:[42.7,45.5],ef:[74.1,0.003,0.0006]},
    coal16:{n:'ถ่านหินบิทูมินัส (M 16%)',cls:'coal',c:[63,3.9,0.5,1.3,9.3,16,6],ef:[94.6,0.010,0.0015]},
    coal28:{n:'ถ่านหินบิทูมินัส (M 28%)',cls:'coal',c:[54.0,3.34,1.54,1.11,7.71,28.0,4.29],ef:[94.6,0.010,0.0015]},
    wood0:{n:'ไม้แห้ง (M 0%)',cls:'bio',c:[47.37,5.68,0,0,41.68,0,5.26],ef:[112,0.030,0.004]},
    pellet:{n:'wood pellet (M 5%)',cls:'bio',c:[45.5,5.46,0,0,40.04,5,4.0],ef:[112,0.030,0.004]},
    pks:{n:'กะลาปาล์ม PKS (M 35%)',cls:'bio',c:[31.36,3.82,0,0.16,26.81,35,2.84],ef:[112,0.030,0.004]},
    chip:{n:'ไม้สับ (M 43%)',cls:'bio',c:[27.3,3.28,0,0.3,24.02,43,2.1],ef:[112,0.030,0.004]},
    bagasse:{n:'ชานอ้อย (M 50%)',cls:'bio',c:[23.5,3.0,0,0.15,21.5,50,1.85],ef:[112,0.030,0.004]}};
  function cls(k){return FUEL[k]?FUEL[k].cls:'';}
  function isSolid(k){var c=cls(k);return c==='coal'||c==='bio';}

  /* ───── เชื้อเพลิง ───── */
  /* ข้อ A1.2: % vol → องค์ประกอบโดยมวล ความหนาแน่น และค่าความร้อน · Tref = อุณหภูมิอ้างอิงปริมาตร (°C) */
  function gasMix(y,Tref){
    var s=y.reduce(function(a,b){return a+b;},0),MW=0,C=0,H=0,O=0,N=0,n=0,g=0;
    GAS.forEach(function(q,i){var x=y[i]/s;MW+=x*q[1];C+=x*q[2]*12.011;H+=x*q[3]*1.008;O+=x*q[4]*15.999;N+=x*q[5]*14.007;n+=x*q[6];g+=x*q[7];});
    var Vm=K.VM*(273.15+nz(Tref,0))/273.15;
    return {sum:s,MW:MW,rho:MW/Vm,C:C/MW,H:H/MW,S:0,N:N/MW,O:O/MW,M:0,A:0,NCVv:n/Vm,GCVv:g/Vm};}   // NCVv, GCVv เป็น MJ/m3 ที่ Tref
  /* ข้อ 4.1: ค่าความร้อนโดยประมาณของเชื้อเพลิงแข็ง (MJ/kg, สัดส่วนมวล AR) */
  function gcvEst(c,f){return c==='coal'?33.823*f.C+144.249*(f.H-f.O/8)+9.418*f.S:34.91*f.C+117.83*f.H+10.05*f.S-1.51*f.N-10.34*f.O-2.11*f.A;}
  function ncvOf(gcv,H,M){return gcv-K.LAT*(9*H+M);}                                            // ข้อ 1.2.2
  /* ข้อ 1.2.1 และ 4.2.1: แปลงองค์ประกอบและค่าความร้อนจากความชื้น M1 เป็น M2 (ใช้กับ ADB→AR และ DB→AR ได้ด้วย) */
  function remoist(f,M2){var r=(1-M2)/(1-f.M),g={};['C','H','S','N','O','A'].forEach(function(k){g[k]=f[k]*r;});g.M=M2;
    if(ok(f.GCV)){g.GCV=f.GCV*r;}
    if(ok(f.NCV)){g.NCV=(f.NCV+K.LAT*f.M)*r-K.LAT*M2;}
    return g;}
  /* ข้อ 4.1: ปริมาณอากาศและไอเสียต่อ kg เชื้อเพลิง · cAsh = คาร์บอนค้างในเถ้า (kg/kg เชื้อเพลิง) */
  function stoich(f){var o=f.C/12.011+f.H/4.032+f.S/32.06-f.O/31.998,A=o*31.998/0.232,
      nd=f.C/12.011+f.S/32.06+f.N/28.014+0.768*A/28.014;
    return {O2req:o,Ast:A,CO2max:f.C/12.011/nd*100,f:nd/(o/0.2095)};}
  function comb(f,O2,cAsh){var s=stoich(f),EA=O2/(20.95-O2)*s.f,ma=s.Ast*(1+EA),nC=(f.C-(cAsh||0))/12.011,nS=f.S/32.06,nN=f.N/28.014+0.768*ma/28.014,nO=EA*s.O2req,
      m=44.01*nC+64.06*nS+28.014*nN+31.998*nO;
    return {Ast:s.Ast,CO2max:s.CO2max,f:s.f,EA:EA,mair:ma,ndfg:nC+nS+nN+nO,mdfg:m,xCO2:44.01*nC/m,xSO2:64.06*nS/m,xN2:28.014*nN/m,xO2:31.998*nO/m,CO2:s.CO2max*(20.95-O2)/20.95};}
  /* ข้อ 4.3.1: c_p ไอเสียแห้ง (kJ/kg·K) · SO2 ใช้ค่าของ CO2 */
  function cpfg(c,Tm){return c.xN2*(1.033+0.000117*Tm)+(c.xCO2+c.xSO2)*(0.837+0.000765*Tm)+c.xO2*(0.906+0.000288*Tm);}
  /* ข้อ 4.3.3: คาร์บอนในเถ้า (kg C/kg เชื้อเพลิง) · fBA = สัดส่วนเถ้า (ไม่รวมคาร์บอน) ที่ออกก้นเตา · CiA เป็นสัดส่วน */
  function cInAsh(A,fBA,ba,fa){return A*(fBA*ba/(1-ba)+(1-fBA)*fa/(1-fa));}
  /* L1 L2 L3a L3b ที่สภาวะไอเสียชุดหนึ่ง ทั้งสองฐาน · q={O2,CO,Tg,Ta,w,cAsh} · f ต้องมี NCV, GCV (MJ/kg) */
  function stack(f,q){
    var c=comb(f,q.O2,q.cAsh),Tm=(q.Tg+q.Ta)/2,cp=cpfg(c,Tm),dT=q.Tg-q.Ta,n=f.NCV*1000,g=f.GCV*1000,wat=9*f.H+f.M;
    var e1=c.mdfg*cp*dT,wa=q.w*c.mair*K.CPV*dT,e2n=wat*K.CPV*dT+wa,e2g=wat*(K.HFG25+K.CPV*(q.Tg-25)-K.CPW*(q.Ta-25))+wa,       // ข้อ 4.3.1, 4.3.2
        e3=q.CO/1e6*c.ndfg*K.CO,e4=(q.cAsh||0)*K.CASH;                                                                          // ข้อ 4.3.3
    function r(cv,e2){return {L1:e1/cv*100,L2:e2/cv*100,L3a:e3/cv*100,L3b:e4/cv*100};}
    return {c:c,Tm:Tm,cp:cp,wat:wat,n:r(n,e2n),g:r(g,e2g)};}
  function sumS(x){return x.L1+x.L2+x.L3a+x.L3b;}
  /* ข้อ 4.3.4: ความร้อนจากผิวหนึ่งโซน */
  function zone(A,Ts,v,Ta){var d=Ts-Ta,hc=d>0?Math.max(1.38*Math.pow(d,0.33),5.14*Math.pow(v,0.8)):0,hr=4.81+0.0242*d+5.41e-5*d*d+4.5e-8*d*d*d;
    return {dT:d,hc:hc,hr:hr,q:(hc+hr)*A*d/1000};}
  /* ภาคผนวก ก.2: L4 ที่พิกัด (%) ประมาณค่าระหว่างจุดแบบ log-log */
  var L4T=[[1,2],[2,1.5],[5,1],[10,0.7],[25,0.5],[50,0.4],[100,0.3],[200,0.25]];
  function L4rated(t){if(t<=1)return 2;if(t>=200)return 0.25;for(var i=1;i<L4T.length;i++)if(t<=L4T[i][0]){var a=L4T[i-1],b=L4T[i],r=Math.log(t/a[0])/Math.log(b[0]/a[0]);return Math.exp(Math.log(a[1])+r*Math.log(b[1]/a[1]));}}
  function bdTDS(fw,b){return fw/(b-fw)*100;}                                                   // ข้อ 4.3.5 (% ของไอน้ำ)
  function coActual(u,O2){return u*(20.95-O2)/20.95;}                                           // ข้อ 4.3.3
  /* ข้อ 4.2.1: ปริมาตรที่มิเตอร์ → ปริมาตรอ้างอิง */
  function gasVol(V,Pg,T,Z,ZN,Tref){return V*((Pg+K.ATM)*100/101.325)*((273.15+nz(Tref,0))/(273.15+T))*(ZN/Z);}
  function oilMass(L,rho15,T){return L/1000*rho15*(1-0.00065*(T-15));}
  /* ตาราง 15: ตัวปรับค่าคาดหวังตามภาระ (จุด) [ขอบดี, ขอบต่ำ] */
  var ADJ={x:[100,70,50,35,25,20],
    mod:[[0,0,-0.2,-0.4,-0.7,-2.1]],hl:[[0,0.1,0,-0.2,-1.4,-1.9]],onoff:[[0,-0.4,-0.8,-1.2,-1.8,-2.4]],
    grate:[[0,-0.7,-1.3,-2.5,-4.3,-5.5],[0,-1.8,-3.4,-5.1,-6.7,-7.8]],fb:[[0,-0.9,-1.7,-2.5]]};
  function adj(type,load){var a=ADJ[type];if(!a)return null;var L=Math.min(100,load);
    var r=a.map(function(y){if(L<ADJ.x[y.length-1])return NaN;for(var i=1;i<y.length;i++)if(L>=ADJ.x[i])return y[i]+(y[i-1]-y[i])*(L-ADJ.x[i])/(ADJ.x[i-1]-ADJ.x[i]);return NaN;});
    return ok(r[0])?r:null;}
  /* ตาราง 14: เกณฑ์เปรียบเทียบ (ฐาน NCV ที่ภาระ ≥ 80 %) */
  function bench(c,M,eta){var t=c==='gas'?[90,87,83]:c==='oil'?[88,85,81]:c==='coal'?[86,82,77]:M<=0.30?[84,80,75]:[80,75,70];
    return eta>=t[0]?'ดีเยี่ยม':eta>=t[1]?'ดี':eta>=t[2]?'พอใช้':'ต้องปรับปรุง';}
  /* ข้อ 8.2: GHG จากการเผาไหม้ · E = GJ (NCV) → tCO2e */
  function ghg(E,ef,gw,bio){var c=E*ef[0]/1000,m=E*ef[1]*gw[0]/1000,n=E*ef[2]*gw[1]/1000;return {co2:c,ch4:m,n2o:n,total:(bio?0:c)+m+n,bio:bio?c:0};}

  /* ───── ประเมินทั้งชุด ───── */
  function fuelOf(v,E,W){
    var F=FUEL[v.fuel],o={key:v.fuel,cls:F.cls,name:F.n};
    if(F.cls==='gas'){
      var ids=['yCH4','yC2','yC3','yC4','yCO2','yN2'],any=ids.some(function(i){return ok(v[i]);}),y=any?ids.map(function(i){return nz(v[i],0);}):F.y,Tr=nz(parseFloat(v.Tref),0),g=gasMix(y,Tr);
      if(any&&Math.abs(g.sum-100)>1)E.push('องค์ประกอบก๊าซรวมได้ '+g.sum.toFixed(1)+' % ต้องรวมได้ 100 % — ตรวจตัวเลขจากใบรับรอง');
      if(!any)W.push('ไม่ได้กรอกองค์ประกอบก๊าซ จึงใช้องค์ประกอบตั้งต้นของ'+F.n);
      ['C','H','S','N','O','M','A','MW'].forEach(function(k){o[k]=g[k];});
      o.rho=nz(v.rhoN,g.rho);o.Tref=Tr;o.y=y;
      o.NCVv=nz(v.NCVg,g.NCVv);
      if(any&&ok(v.NCVg)&&g.NCVv>0&&Math.abs(v.NCVg/g.NCVv-1)>0.03)W.push('ค่าความร้อนที่กรอกต่างจากค่าที่คำนวณจากองค์ประกอบที่ '+Tr+' °C เกิน 3 % — ตรวจว่าอุณหภูมิอ้างอิงของปริมาตรตรงกับใบรับรอง');
      o.GCVv=nz(v.GCVg,ok(v.NCVg)?v.NCVg+K.LAT*9*o.H*o.rho:g.GCVv);
      o.NCV=o.NCVv/o.rho;o.GCV=o.GCVv/o.rho;
      o.src=ok(v.NCVg)?'ใบรับรอง':'คำนวณจากองค์ประกอบ (ISO 6976)';
    }else{
      var id=['fC','fH','fS','fN','fO','fM','fA'],an=id.some(function(i){return ok(v[i]);}),q=an?id.map(function(i){return nz(v[i],0);}):F.c,sum=q.reduce(function(a,b){return a+b;},0);
      if(an&&Math.abs(sum-100)>1.5)E.push('องค์ประกอบเชื้อเพลิงรวมได้ '+sum.toFixed(1)+' % ต้องรวมได้ราว 100 % — กรอก C H S N O ความชื้น และเถ้า ให้ครบบนฐานเดียวกัน');
      var f={C:q[0]/100,H:q[1]/100,S:q[2]/100,N:q[3]/100,O:q[4]/100,M:q[5]/100,A:q[6]/100},src;
      if(ok(v.GCVk)||ok(v.NCVk)){src='ผลวิเคราะห์ที่กรอก';
        f.GCV=nz(v.GCVk,v.NCVk+K.LAT*(9*f.H+f.M));f.NCV=nz(v.NCVk,ncvOf(v.GCVk,f.H,f.M));
      }else if(F.cls==='oil'){src='ค่าทั่วไปของคู่มือ';f.NCV=F.cv[0];f.GCV=F.cv[1];W.push('ไม่ได้กรอกค่าความร้อนน้ำมัน จึงใช้ค่าทั่วไปของคู่มือ — ใช้ผลห้องปฏิบัติการเมื่อมี');
      }else{src='สมการประมาณ ข้อ 4.1 (±3–5 %)';f.GCV=gcvEst(F.cls,f);f.NCV=ncvOf(f.GCV,f.H,f.M);W.push('ไม่ได้กรอกค่าความร้อน จึงประมาณจากองค์ประกอบ ซึ่งมีความไม่แน่นอน ±3–5 % — โหมด A ต้องใช้ผล bomb calorimeter');}
      if(!an&&isSolid(v.fuel))W.push('ใช้องค์ประกอบตั้งต้นจากภาคผนวก ก — ความชื้นและเถ้าต้องวัดจริงเสมอ');
      if(ok(v.Mt)&&Math.abs(v.Mt/100-f.M)>1e-6&&isSolid(v.fuel)){o.M1=f.M;f=remoist(f,v.Mt/100);}
      ['C','H','S','N','O','M','A','NCV','GCV'].forEach(function(k){o[k]=f[k];});o.src=src;}
    if(!(o.NCV>0)||!(o.GCV>=o.NCV))E.push('ค่าความร้อนไม่สมเหตุผล: NCV '+(o.NCV||0).toFixed(2)+' ต้องมากกว่า 0 และไม่มากกว่า GCV '+(o.GCV||0).toFixed(2)+' MJ/kg — ตรวจว่ากรอกสลับช่องหรือความชื้นสูงเกินไป');
    if(!(o.C+o.H>0))E.push('ไม่มีคาร์บอนและไฮโดรเจนในเชื้อเพลิง — ตรวจองค์ประกอบ');
    return o;}

  function mean(a){return a.reduce(function(s,x){return s+x;},0)/a.length;}
  /* คำนวณครบชุด · คืนวัตถุตัวเลขล้วน (r.err ไม่ว่าง = คำนวณต่อไม่ได้) */
  function evaluate(v,mode,level){
    env();var E=[],W=[],r={err:E,warn:W,mode:mode,level:level};
    if(!FUEL[v.fuel]){E.push('เลือกชนิดเชื้อเพลิงก่อน');return r;}
    var f=r.fuel=fuelOf(v,E,W),sol=isSolid(v.fuel);if(E.length)return r;
    /* 1) ค่าเฉลี่ยคาบ (ข้อ 3.2.5) */
    var d,log=mode==='A'&&v.src==='log',hr=nz(v.tb,mode==='B'?24:NaN);
    if(log){var rows=(v.log||[]).filter(function(x){return ['ms','P','Tfw','F','O2','CO','Tg','Ta'].every(function(k){return ok(x[k]);});});
      if(rows.length<2){E.push('บันทึกการทดสอบต้องมีอย่างน้อย 2 แถวที่กรอกครบทุกคอลัมน์');return r;}
      if(rows.length<(v.log||[]).length)W.push('ตัดแถวที่กรอกไม่ครบออก '+((v.log||[]).length-rows.length)+' แถว');
      d={};['ms','P','Tfw','F','O2','CO','Tg','Ta'].forEach(function(k){d[k]=mean(rows.map(function(x){return x[k];}));});d.ms*=1000;
      /* ตาราง 18 เกณฑ์สภาวะคงตัว */
      var dev=function(k){return Math.max.apply(null,rows.map(function(x){return Math.abs(x[k]-mean(rows.map(function(z){return z[k];})));}));};
      r.steady=[['ความดันไอน้ำ',dev('P')/d.P*100,2,'%'],['อัตราการผลิตไอน้ำ',dev('ms')*1000/d.ms*100,sol?7:5,'%'],['O<sub>2</sub> ไอเสีย',dev('O2'),sol?1:0.5,'จุด'],['อุณหภูมิไอเสีย',dev('Tg'),sol?10:5,'°C'],['อุณหภูมิน้ำป้อน',dev('Tfw'),2,'°C']];
      r.dP=dev('P');r.nlog=rows.length;
      if(r.steady.some(function(s){return s[1]>s[2];})||r.dP>0.3)W.push('มีค่าหลุดเกณฑ์สภาวะคงตัว — ตัดช่วงนั้นออกและขยายเวลาทดสอบให้ครบ');
    }else d={ms:mode==='B'?v.F2B/hr:v.F2,P:v.P2,Tfw:v.T5,F:mode==='B'?v.F1B/hr:v.F1,O2:v.O2,CO:v.CO,Tg:v.T3,Ta:v.T2};
    if(mode==='B'&&!(hr>0)){E.push('ระยะเวลาคาบต้องมากกว่า 0 ชั่วโมง');return r;}
    r.hours=hr;
    if(!(d.F>0))E.push('อัตราการใช้เชื้อเพลิงต้องมากกว่า 0');
    if(!(d.ms>0))E.push('อัตราหรือปริมาณไอน้ำต้องมากกว่า 0');
    if(!(d.O2>=0&&d.O2<20.9))E.push('O<sub>2</sub> ไอเสียต้องอยู่ระหว่าง 0 ถึงต่ำกว่า 20.9 % — ค่าใกล้ 21 % คืออากาศ ให้ตัดช่วงดับและ purge ออก (O<sub>2</sub> &gt; 18 %)');
    if(!(d.Tg>d.Ta))E.push('อุณหภูมิไอเสีย T<sub>g</sub> ต้องสูงกว่าอุณหภูมิอากาศ T<sub>a</sub> — ตรวจว่ากรอกสลับช่องหรือไม่');
    if(!(d.P>0&&d.P<220))E.push('ความดันไอน้ำต้องมากกว่า 0 barg และต่ำกว่าจุดวิกฤต');
    if(!(v.cap>0))E.push('พิกัดหม้อไอน้ำต้องมากกว่า 0');
    if(d.CO<0)E.push('CO ต้องไม่ติดลบ');
    if(v.L6<0)E.push('L6 ต้องไม่ติดลบ');
    if(v.W<0)E.push('กำลังไฟฟ้าต้องไม่ติดลบ');
    if(ok(v.hy)&&!(v.hy>0))E.push('ชั่วโมงเดินเครื่องต่อปีต้องมากกว่า 0');
    if(!(nz(v.Zm,1)>0&&nz(v.ZN,1)>0))E.push('ค่า Z ของก๊าซต้องมากกว่า 0');
    if(E.length)return r;
    if(d.O2>18)W.push('O<sub>2</sub> สูงกว่า 18 % น่าจะมีช่วงหัวเผาดับหรือ purge ปนอยู่ในค่าเฉลี่ย');
    if(d.Tg<100||d.Tg>400)W.push('สมการ c<sub>p</sub> ไอเสียใช้ได้ที่ T<sub>g</sub> 100–400 °C ค่าที่กรอกอยู่นอกช่วง');
    if(v.coBasis==='und'){r.COund=d.CO;d.CO=coActual(d.CO,d.O2);}
    /* 2) ไอน้ำ น้ำป้อน (IAPWS-IF97) */
    var Pa=d.P+K.ATM,s=ST.satP(Pa),Pfw=nz(v.Pfw,Pa),hs=s.hg;r.Pabs=Pa;r.Tsat=s.TsC;
    if(!(d.Tfw>0&&d.Tfw<s.TsC)){E.push('อุณหภูมิน้ำป้อนต้องต่ำกว่าอุณหภูมิอิ่มตัวในหม้อ ('+s.TsC.toFixed(1)+' °C)');return r;}
    if(ok(v.T4)){if(v.T4>s.TsC+0.5){hs=ST.hSup(Pa,v.T4);r.sup=true;}else if(v.T4<s.TsC-3)W.push('อุณหภูมิไอน้ำต่ำกว่าอุณหภูมิอิ่มตัว '+s.TsC.toFixed(1)+' °C จึงคิดเป็นไอน้ำอิ่มตัว — ตรวจเครื่องวัดความดันและอุณหภูมิ');}
    if(Pfw<ST.PsatBar(d.Tfw)){E.push('ความดันน้ำป้อนต่ำกว่าความดันอิ่มตัวที่อุณหภูมิน้ำป้อน น้ำจะเดือด — ตรวจหน่วย (ต้องเป็น bar abs)');return r;}
    var hfw=ST.hLiq(Pfw,d.Tfw),hbd=s.hf;r.hs=hs;r.hfw=hfw;r.hbd=hbd;
    /* 3) blowdown (ข้อ 4.3.5) */
    var bd=0;r.bdm=v.bdm||'off';
    if(r.bdm==='tds'){if(!(v.TDSb>v.TDSf)){E.push('TDS น้ำในหม้อต้องสูงกว่า TDS น้ำป้อน — ตรวจว่ากรอกสลับช่องหรือไม่');return r;}bd=bdTDS(v.TDSf,v.TDSb);}
    else if(r.bdm==='pct')bd=v.BDp;
    /* ไอน้ำจากมิเตอร์ หรือจากน้ำป้อน − blowdown (ข้อ 3.4) */
    if(v.fsrc==='fw'){var mfw=d.ms;d.ms=r.bdm==='rate'?mfw-v.BDr:mfw/(1+bd/100);r.mfw=mfw;}
    if(r.bdm==='rate')bd=v.BDr/d.ms*100;
    if(!(bd>=0)||!(d.ms>0)){E.push('อัตรา blowdown ต้องไม่ติดลบและต้องน้อยกว่าน้ำป้อน');return r;}
    r.BD=bd;r.mbd=d.ms*bd/100;r.d=d;
    if(bd>10)W.push('Blowdown เกิน 10 % ของไอน้ำ ต้องแก้ไข — ตรวจ TDS น้ำป้อนและการควบคุมการระบาย');
    if(ok(v.F3)&&v.fsrc!=='fw'){r.wb=(v.F3/(d.ms+r.mbd)-1)*100;if(Math.abs(r.wb)>3)W.push('สมดุลมวลน้ำต่างกัน '+r.wb.toFixed(1)+' % (เกณฑ์ ±3 %) — ตรวจมิเตอร์ไอน้ำ มิเตอร์น้ำป้อน และ blowdown');}
    /* 4) เชื้อเพลิง → kg/h และ kW (ข้อ 4.2.1) */
    var mf;
    if(f.cls==='gas'){var u=v.uG||'m3';
      if(u==='kg'){mf=d.F;r.VN=mf/f.rho;}
      else{if(u==='m3'){if(!(ok(v.P1)&&ok(v.T1))){E.push('ก๊าซที่วัดเป็น m<sup>3</sup> ที่มิเตอร์ต้องกรอก P1 และ T1');return r;}r.VN=gasVol(d.F,v.P1,v.T1,nz(v.Zm,DEF.Z),nz(v.ZN,DEF.ZN),f.Tref);}else r.VN=d.F;mf=r.VN*f.rho;}
    }else if(f.cls==='oil'&&v.uO==='L'){if(!ok(v.rho15)){E.push('น้ำมันที่วัดเป็นลิตรต้องกรอกความหนาแน่นที่ 15 °C');return r;}mf=oilMass(d.F,v.rho15,nz(v.T1,15));}
    else mf=d.F;
    r.mf=mf;var Qn=r.Qn=mf*f.NCV*1000/3600,Qg=r.Qg=mf*f.GCV*1000/3600,rt=r.rt=f.NCV/f.GCV,Qo=r.Qo=d.ms*(hs-hfw)/3600;
    /* 5) วิธีทางตรง (ข้อ 4.2) และ KPI (ตาราง 12) */
    r.dirN=Qo/Qn*100;r.dirG=Qo/Qg*100;r.asme=(Qo+r.mbd*(hbd-hfw)/3600)/Qg*100;
    r.Re=d.ms/mf;r.Req=d.ms*(hs-hfw)/K.EVAP;r.SFC=Qn*3.6/(d.ms/1000);r.kgt=mf/(d.ms/1000);r.gjg=Qg*3.6/d.ms;
    r.load=d.ms/v.cap*100;
    if(r.dirN>105){E.push('ประสิทธิภาพวิธีทางตรงฐาน NCV ได้ '+r.dirN.toFixed(1)+' % ซึ่งเป็นไปไม่ได้ — ตรวจหน่วยของเชื้อเพลิงและไอน้ำ (kg/h, m<sup>3</sup>/h, ผลรวมคาบ) และค่าความร้อน');return r;}
    if(r.dirN<30)W.push('ประสิทธิภาพวิธีทางตรงต่ำกว่า 30 % — ตรวจหน่วยของเชื้อเพลิงและไอน้ำ');
    if(r.load>120)W.push('ภาระเกิน 120 % ของพิกัด — ตรวจพิกัดและปริมาณไอน้ำ');
    /* 6) วิธีทางอ้อม L1–L3 (ข้อ 4.3.1–4.3.3) */
    var To=nz(v.Tout,d.Ta),w=ok(v.RH)?PS.W_rh(To,v.RH/100,101.325):0;r.w=w;r.Tout=To;
    if(!ok(v.RH)){if(level===2){E.push('Level 2 ต้องวัดอุณหภูมิและ RH ของอากาศภายนอกอาคาร เพื่อหา w ใน L2');return r;}W.push('ไม่ได้กรอก RH จึงไม่รวมความชื้นของอากาศใน L2 (ฐาน NCV ต่ำไปราว 0.2–0.3 จุด)');}
    if(v.RH<0||v.RH>100){E.push('RH ต้องอยู่ระหว่าง 0 ถึง 100 %');return r;}
    var ca=0,fBA=nz(v.fBA,DEF.fBA)/100;
    function carbon(ba,fa){return cInAsh(f.A,fBA,ba/100,fa/100);}
    if(sol){
      if(v.ashm==='mass'){if([v.mBA,v.mFA,v.CiAb,v.CiAf].every(ok))ca=(v.mBA*v.CiAb+v.mFA*v.CiAf)/100/(mode==='B'?mf*hr:mf);else{E.push('กรอกมวลเถ้าก้นเตา เถ้าลอย และ % C ให้ครบทั้งสี่ช่อง');return r;}}
      else if(ok(v.CiAb)&&ok(v.CiAf)){if(v.CiAb>=100||v.CiAf>=100||fBA>1){E.push('% C ในเถ้าต้องต่ำกว่า 100 และสัดส่วนเถ้าก้นเตาไม่เกิน 100 %');return r;}ca=carbon(v.CiAb,v.CiAf);}
      else if(level===2){E.push('เชื้อเพลิงแข็ง Level 2 ต้องกรอก % C ในเถ้าก้นเตาและเถ้าลอย เพื่อคิด L3b');return r;}
      else W.push('ไม่ได้กรอก % C ในเถ้า จึงไม่รวม L3b (ทั่วไป 0.5–5 จุด) ประสิทธิภาพวิธีทางอ้อมจึงสูงเกินจริง');
      if(ca>=f.C){E.push('คาร์บอนในเถ้ามากกว่าคาร์บอนในเชื้อเพลิง — ตรวจมวลเถ้าและหน่วย (โหมด B ใช้ผลรวมทั้งคาบ)');return r;}}
    r.cAsh=ca;
    var q0={O2:d.O2,CO:d.CO,Tg:d.Tg,Ta:d.Ta,w:w,cAsh:ca},S=r.stack=stack(f,q0);
    /* 7) L4 (ข้อ 4.3.4, 1.5.1) */
    var l4m=level===2?(v.L4m2||'zone'):(v.L4m1||'table'),kw,Qr=v.Qr;r.L4m=l4m;
    if(l4m==='zone'){r.zones=(v.zones||[]).filter(function(z){return ok(z.A)&&ok(z.Ts);}).map(function(z){var x=zone(z.A,z.Ts,nz(z.v,DEF.v),d.Ta);x.A=z.A;x.Ts=z.Ts;x.v=nz(z.v,DEF.v);x.n=z.n;return x;});
      if(!r.zones.length){E.push('กรอกพื้นที่และอุณหภูมิผิวอย่างน้อย 1 โซน');return r;}
      if(r.zones.some(function(z){return z.dT<=0;})){E.push('อุณหภูมิผิวต้องสูงกว่าอุณหภูมิอากาศทุกโซน — ตรวจแถวที่ผิวเย็นกว่าอากาศ');return r;}
      if(r.zones.some(function(z){return z.v<0||!(z.A>0);})){E.push('พื้นที่ผิวต้องมากกว่า 0 และความเร็วลมต้องไม่ติดลบ');return r;}
      kw=r.zones.reduce(function(a,z){return a+z.q;},0);
    }else if(l4m==='kw')kw=v.L4kw;
    else{r.L4r=L4rated(v.cap/1000);kw=r.L4r/100*nz(Qr,Qn/(r.load/100));if(mode==='A')W.push('โหมด A ต้องวัดผิวเพื่อคิด L4 — ค่าแนะนำของภาคผนวก ก.2 ใช้ได้เฉพาะโหมด B / Level 1');}
    r.kw4=kw;
    /* 8) L5 L6 L7 (ข้อ 4.3.5–4.3.7) */
    var L={L1:S.n.L1,L2:S.n.L2,L3a:S.n.L3a,L3b:S.n.L3b,L4:kw/Qn*100,L5:r.mbd*(hbd-hfw)/3600/Qn*100,L6:nz(v.L6,DEF.L6),L7:0};
    if(v.Nc>0){
      if(!(v.tp>0)){E.push('มีรอบติด-ดับ แต่ไม่ได้กรอกเวลา purge รวมต่อรอบ');return r;}
      if(!(hr>0)){E.push('มีรอบติด-ดับ ต้องกรอกระยะเวลาคาบ');return r;}
      r.mpg=v.mpg;if(!ok(r.mpg)){var qr=nz(Qr,Qn/(r.load/100)),oo=nz(v.O2r,d.O2);r.mpg=qr*3600/(f.NCV*1000)*comb(f,oo,0).mair/3600;r.mpgEst=true;if(!ok(Qr))W.push('ไม่ได้กรอกพลังงานเชื้อเพลิงที่พิกัด อัตราลม purge จึงประมาณจากภาระ');}
      r.Tpg=v.Tpg;if(!ok(r.Tpg)){r.Tpg=s.TsC-60;W.push('ไม่ได้วัดอุณหภูมิลมออกขณะ purge จึงประมาณเป็น T<sub>sat</sub> − 60 °C (ใช้กับหม้อไอน้ำท่อไฟ)');}
      r.Qpc=r.mpg*v.tp*K.CPA*(r.Tpg-d.Ta)/1000;                                                  // MJ ต่อรอบ
      if(r.Qpc<0){E.push('อุณหภูมิลมออกขณะ purge ต้องสูงกว่าอุณหภูมิอากาศ');return r;}
      L.L7=(v.Nc*r.Qpc+nz(v.Qdr,0))/(Qn*3.6*hr)*100;r.cph=v.Nc/hr;
      if(v.Nc/hr*24>30)W.push('รอบติด-ดับ '+(v.Nc/hr*24).toFixed(0)+' รอบ/วัน เกิน 30 รอบ/วัน — ควรลดด้วยการขยาย dead band หรือจัดภาระ');}
    var G={L1:S.g.L1,L2:S.g.L2,L3a:S.g.L3a,L3b:S.g.L3b,L4:L.L4*rt,L5:L.L5*rt,L6:L.L6*rt,L7:L.L7*rt};
    var KEY=api.KEY,tot=function(x){return KEY.reduce(function(a,k){return a+x[k];},0);};
    r.N=L;r.G=G;r.sumN=tot(L);r.sumG=tot(G);r.indN=100-r.sumN;r.indG=100-r.sumG;
    if(r.indN<=0){E.push('ผลรวมการสูญเสียเกิน 100 % — ตรวจ O<sub>2</sub> อุณหภูมิไอเสีย และค่าความร้อน');return r;}
    /* 9) ตรวจข้อมูล (ข้อ 3.5, 4.3.8) */
    r.clN=Math.abs(r.dirN-r.indN);r.clG=Math.abs(r.dirG-r.indG);r.clLim=sol?3:2;
    if(r.clN>r.clLim)W.push('ผลต่างวิธีทางตรงกับทางอ้อม '+r.clN.toFixed(2)+' จุด เกินเกณฑ์ '+r.clLim+' จุด — ไล่ตามลำดับ: มิเตอร์เชื้อเพลิง → ค่าความร้อน/ความชื้น → มิเตอร์ไอน้ำ/น้ำป้อน → ความครบของ L1–L7 → สภาวะคงตัว');
    if(r.dirN>r.indN+r.clLim)W.push('วิธีทางตรงสูงกว่าทางอ้อม มักเกิดจากมิเตอร์เชื้อเพลิงอ่านต่ำหรือมิเตอร์ไอน้ำอ่านสูง');
    if(v.eco!=='yes'&&d.Tg<s.TsC)W.push('ไม่มี economizer แต่ไอเสีย ('+d.Tg.toFixed(0)+' °C) เย็นกว่าไอน้ำอิ่มตัว ('+s.TsC.toFixed(0)+' °C) — วัดผิดตำแหน่ง มีอากาศรั่ว หรือมี economizer ที่ไม่ได้แจ้ง');
    if(v.eco==='yes')r.appr=d.Tg-d.Tfw;
    if(ok(v.T6)&&v.T6>d.Tfw)r.Qeco=(d.ms+r.mbd)*(ST.hLiq(Pfw,Math.min(v.T6,ST.TsatC(Pfw)-0.1))-hfw)/3600;
    if(ok(v.CO2m)){r.CO2d=v.CO2m-S.c.CO2;if(Math.abs(r.CO2d)>1)W.push('CO<sub>2</sub> ที่วัดต่างจากค่าที่คำนวณจาก O<sub>2</sub> '+r.CO2d.toFixed(1)+' จุด — เครื่องวิเคราะห์อาจผิด หรือเลือกเชื้อเพลิงไม่ตรง');}
    if(mode==='A'&&ok(hr)&&hr<(sol?4:2))W.push('คาบทดสอบ '+hr+' ชั่วโมง สั้นกว่าเกณฑ์โหมด A (ก๊าซ/น้ำมัน ≥ 2 ชั่วโมง, เชื้อเพลิงแข็ง ≥ 4 ชั่วโมง)');
    if(mode==='B'&&hr<24)W.push('คาบโหมด B ควรยาวอย่างน้อย 24 ชั่วโมง หรือครบรอบการผลิต');
    r.siegert=255*f.C*100/(f.NCV*1000)*(d.Tg-d.Ta)/S.c.CO2;                                       // ข้อ 4.3.1 วิธีลัด ใช้เทียบเท่านั้น
    if(r.load>=80)r.bench=bench(f.cls,f.M,r.dirN);
    if(ok(Qr))r.x=Qn/Qr*100;
    /* 10) ความไม่แน่นอน (ข้อ 4.5) */
    if(level===2){
      var ud=[nz(v.uMs,DEF.uMs),nz(v.uF,sol?2.5:1),nz(v.uCV,DEF.uCV),nz(v.uDh,DEF.uDh)];r.uRel=sq(ud);r.ud=ud;r.UdN=r.uRel/100*r.dirN;r.UdG=r.uRel/100*r.dirG;
      /* แถวความชื้น: คง L4–L7 เป็น % ฐาน NCV เดิม แล้วแปลงเป็นฐาน GCV ด้วย NCV/GCV ของเชื้อเพลิงที่เปลี่ยนความชื้น (หมายเหตุใต้ตาราง 41) */
      var rest=L.L4+L.L5+L.L6+L.L7,base=[sumS(S.n),sumS(S.g)+rest*rt],diff=function(ff,q){var t=stack(ff,q);return [Math.abs(sumS(t.n)-base[0]),Math.abs(sumS(t.g)+rest*ff.NCV/ff.GCV-base[1])];},
          ch=function(o){var q={};for(var k in q0)q[k]=q0[k];for(k in o)q[k]=o[k];return q;},uO=nz(v.uO2,DEF.uO2),uT=nz(v.uTg,DEF.uTg),uL=nz(v.uL4,DEF.uL4)/100,b=[];
      b.push(['O<sub>2</sub>','±'+uO+' จุด'].concat(diff(f,ch({O2:d.O2+uO}))));
      b.push(['T<sub>g</sub>','±'+uT+' °C'].concat(diff(f,ch({Tg:d.Tg+uT}))));
      if(sol){var uM=nz(v.uM,DEF.uM),uC=nz(v.uCiA,DEF.uCiA),f2=remoist(f,f.M+uM/100);
        b.push(['ความชื้นเชื้อเพลิง','±'+uM+' จุด'].concat(diff(f2,ch({cAsh:ca*f2.A/f.A||0}))));
        b.push(['C ในเถ้า','±'+uC+' จุด'].concat(v.ashm==='mass'?diff(f,ch({cAsh:ca+(v.mBA+v.mFA)*uC/100/(mode==='B'?mf*hr:mf)})):diff(f,ch({cAsh:carbon(v.CiAb+uC,v.CiAf+uC)}))));}
      b.push(['L4','±'+(uL*100)+' % ของค่า',uL*L.L4,uL*G.L4]);
      r.ub=b;r.UiN=sq(b.map(function(x){return x[2];}));r.UiG=sq(b.map(function(x){return x[3];}));r.Usrc='คำนวณ';
    }else{var t=sol?[8,3]:[4,1.5];r.UdN=t[0];r.UdG=t[0];r.UiN=nz(v.Ui1,t[1]);r.UiG=r.UiN;r.Usrc=ok(v.Ui1)?'ค่าที่กรอก':'ค่าทั่วไป';}      // ตาราง 31 ขอบบนของ Level 1
    /* 11) โหมด A: แก้ค่าสู่สภาวะอ้างอิงและตัดสิน (ข้อ 4.4, ตาราง 30, 32) */
    if(mode==='A'){
      var j=r.judge={},gb=v.gb==='gcv'?'g':'n',me=v.dec==='ind'?'ind':'dir',ff=f,Ta2=nz(v.TaR,d.Ta),ca2=ca;
      if(sol&&ok(v.MR)){ff=remoist(f,v.MR/100);ca2=ca*ff.A/f.A||0;}
      if(!(Ta2<d.Tg-20)||Math.abs(Ta2-d.Ta)>50){E.push('T<sub>a</sub> อ้างอิงต้องต่ำกว่าอุณหภูมิไอเสีย และต่างจากค่าที่วัดไม่เกิน 50 °C — ตรวจว่ากรอกสลับช่องหรือไม่');return r;}
      var S2=stack(ff,{O2:d.O2,CO:d.CO,Tg:d.Tg,Ta:Ta2,w:w,cAsh:ca2});
      j.corr=sumS(S[gb])-sumS(S2[gb])+(gb==='g'?(L.L4+L.L5+L.L6+L.L7)*(rt-ff.NCV/ff.GCV):0);j.basis=gb==='n'?'NCV':'GCV';j.method=me;
      j.raw=gb==='n'?(me==='ind'?r.indN:r.dirN):(me==='ind'?r.indG:r.dirG);
      j.U=gb==='n'?(me==='ind'?r.UiN:r.UdN):(me==='ind'?r.UiG:r.UdG);
      j.L5=v.gL5==='ex'?(gb==='n'?L.L5:G.L5):0;
      j.eta=j.raw+j.corr+j.L5;if(j.eta>100){E.push('η หลังแก้ค่าเกิน 100 % — ตรวจค่าอ้างอิงที่กรอก');return r;}j.g=v.etaG;j.Umax=nz(v.Umax,DEF.Umax);j.rule=v.rule||'a';
      j.val=j.rule==='b'?j.eta+j.U:j.rule==='c'?j.eta-j.U:j.eta;j.valid=j.U<=j.Umax;j.pass=j.val>=j.g;
      j.rules={a:j.eta>=j.g,b:j.eta+j.U>=j.g,c:j.eta-j.U>=j.g};
      j.msR=ok(v.TfwR)?d.ms*(hs-hfw)/(hs-ST.hLiq(Pfw,v.TfwR)):d.ms;
      j.other=[];
      if(ok(v.O2g))j.other.push(['O<sub>2</sub> (%)',d.O2,'≤',v.O2g,2]);
      if(ok(v.COg))j.other.push(['CO (ppm)',d.CO,'≤',v.COg,0]);
      if(ok(v.Tgg))j.other.push(['T<sub>g</sub> (°C)',d.Tg,'≤',v.Tgg,1]);
      if(ok(v.MCRg))j.other.push(['อัตราการผลิตไอน้ำ แก้ตาม T<sub>fw</sub> (kg/h)',j.msR,'≥',v.MCRg,0]);
      if(sol&&me==='dir')W.push('เชื้อเพลิงแข็งควรใช้วิธีทางอ้อมเป็นค่าตัดสิน เพราะการชั่งเชื้อเพลิงมีความไม่แน่นอนสูง');
      if(level===1)W.push('โหมด A ต้องตรวจวัดด้วย Level 2 ผลของ Level 1 เป็นการประเมินเบื้องต้น ห้ามใช้ตัดสินตรวจรับ');
      if(!j.valid)W.push('U ของผล ±'+j.U.toFixed(2)+' จุด เกินค่าสูงสุดที่ตกลง '+j.Umax+' จุด — คาบทดสอบใช้ตัดสินไม่ได้ไม่ว่าใช้กติกาใด');
      if(Math.abs(r.load-100)>5)W.push('ภาระทดสอบ '+r.load.toFixed(1)+' % ของพิกัด — ค่ารับประกันต้องเป็นของจุดภาระเดียวกัน ห้ามแก้ค่าข้ามจุดภาระ');
    }
    /* 12) โหมด B: ค่าคาดหวัง (ข้อ 2.4, 4.6) */
    if(mode==='B'){
      var x=r.exp={src:v.ref||'calc'};
      if(x.src==='calc'){
        var cAt=function(b1,f1){return sol&&ok(b1)&&ok(f1)?carbon(b1,f1):(sol?ca:0);};
        var w100=ok(v.RHr)?PS.W_rh(nz(v.Toutr,nz(v.Tar,To)),v.RHr/100,101.325):w;
        var s1=stack(f,{O2:v.O2r,CO:v.COr,Tg:v.Tgr,Ta:nz(v.Tar,d.Ta),w:w100,cAsh:cAt(v.BAr,v.FAr)}),
            s2=stack(f,{O2:v.O2e,CO:v.COe,Tg:v.Tge,Ta:d.Ta,w:w,cAsh:cAt(v.BAe,v.FAe)});
        if(!(v.Tgr>nz(v.Tar,d.Ta))||!(v.Tge>d.Ta)||!(v.O2r<20.9)||!(v.O2e<20.9)){E.push('ค่าอ้างอิง O<sub>2</sub> หรืออุณหภูมิไอเสียเป็นไปไม่ได้ — T<sub>g</sub> ต้องสูงกว่าอากาศ และ O<sub>2</sub> ต่ำกว่า 20.9 %');return r;}
        /* L5 ที่ภาระเต็ม: ถ้ากรอก BD_100 ใช้ BD_100 × (h_BD − h_fw)/[(h_s − h_fw)/η] (ตาราง 33) ถ้าไม่กรอกคง L5 (%) ของวันนี้ ตามตัวอย่าง B2.3 · L4 ที่ภาระเต็ม = kW เดิม ÷ พลังงานเชื้อเพลิงที่พิกัด
           ถ้าไม่ทราบพลังงานเชื้อเพลิงที่พิกัด ใช้ m_พิกัด (h_s − h_fw)/η_100 จึงแก้สมการเชิงเส้นหา η_100 */
        var hb=ok(v.BDr100),bR=hb?v.BDr100/100*(hbd-hfw)/(hs-hfw):0,L5c=hb?0:L.L5,Qs=v.cap*(hs-hfw)/3600,a1=ok(Qr)?0:kw/Qs,k1=ok(Qr)?kw/Qr*100:0;
        var eN=(100-sumS(s1.n)-k1-L5c-L.L6)/(1+a1+bR);
        x.L100={L1:s1.n.L1,L2:s1.n.L2,L3a:s1.n.L3a,L3b:s1.n.L3b,L4:k1+a1*eN,L5:L5c+bR*eN,L6:L.L6,L7:0};
        x.Lexp={L1:s2.n.L1,L2:s2.n.L2,L3a:s2.n.L3a,L3b:s2.n.L3b,L4:L.L4,L5:L.L5,L6:L.L6,L7:L.L7};
        x.G100={L1:s1.g.L1,L2:s1.g.L2,L3a:s1.g.L3a,L3b:s1.g.L3b,L4:x.L100.L4*rt,L5:x.L100.L5*rt,L6:L.L6*rt,L7:0};
        x.Gexp={L1:s2.g.L1,L2:s2.g.L2,L3a:s2.g.L3a,L3b:s2.g.L3b,L4:G.L4,L5:G.L5,L6:G.L6,L7:G.L7};
        x.e100=100-tot(x.L100);x.g100=100-tot(x.G100);x.exp=100-tot(x.Lexp);x.gexp=100-tot(x.Gexp);
        x.meas=r.indN;x.gmeas=r.indG;x.lim=r.UiN;x.limT='U ของวิธีทางอ้อม';
        if(!ok(r.x))r.x=Qn/(Qs/(eN/100))*100;
      }else{
        x.e100=v.eta100;x.meas=r.indN;
        if(x.src==='table'){var a=adj(v.btype||'mod',r.load);
          if(!a){W.push('ตารางตัวปรับไม่ครอบคลุมภาระ '+r.load.toFixed(0)+' % ของหัวเผาชนิดนี้ จึงไม่คำนวณค่าคาดหวัง');x.exp=NaN;}
          else{x.adj=a;x.exp=x.e100+a[0];if(a.length>1)x.expLo=x.e100+a[1];}
          x.lim=Math.max(2,r.UiN);x.limT='เกณฑ์ 2 จุด หรือ U ของการวัด';
        }else{x.exp=v.etaE;x.lim=Math.max(2,r.UiN);x.limT='เกณฑ์ 2 จุด หรือ U ของการวัด';}
        if(x.exp>x.e100+1)W.push('ค่าคาดหวังที่ภาระนี้สูงกว่า η ที่ภาระเต็มเกิน 1 จุด — ตรวจว่ากรอกสลับช่องหรือไม่');}
      if(ok(x.exp)){x.Dload=x.e100-x.exp;x.Dcond=x.exp-x.meas;if(ok(x.gexp)){x.GDload=x.g100-x.gexp;x.GDcond=x.gexp-x.gmeas;}
        x.sig=x.Dcond>x.lim;x.DcondLo=ok(x.expLo)?x.expLo-x.meas:NaN;
        if(ok(x.expLo)&&x.sig)x.sig=x.DcondLo>x.lim?true:'range';}
    }
    /* 13) ก๊าซเรือนกระจก (บทที่ 8) */
    var F0=FUEL[v.fuel],bio=f.cls==='bio',hy=nz(v.hy,DEF.hy),ef=[nz(v.EF1,F0.ef[0]),nz(v.EF2,F0.ef[1]),nz(v.EF3,F0.ef[2])],gw=[nz(v.GWPm,bio?28:30),nz(v.GWPn,DEF.GWPN2O)];
    var EG=Qn*3.6*hy/1000,gg=r.ghg=ghg(EG,ef,gw,bio);gg.E=EG;gg.ef=ef;gg.gw=gw;gg.hy=hy;gg.isBio=bio;gg.steam=d.ms*hy/1000;
    gg.EFe=nz(v.EFe,DEF.EFe);gg.s2=ok(v.W)?v.W*hy*gg.EFe/1000:0;gg.hasW=ok(v.W);gg.sum=gg.total+gg.s2;gg.int=gg.sum*1000/gg.steam;
    if(hy>8784)W.push('ชั่วโมงเดินเครื่องต่อปีเกิน 8,784 ชั่วโมง');
    if(mode==='B'&&ok(r.exp.exp)&&r.exp.Dcond>0){gg.save=1-r.exp.meas/r.exp.exp;gg.cut=gg.total*gg.save;gg.cutE=EG*gg.save;}   // ข้อ 8.2 ที่ผลผลิตและภาระเท่าเดิม
    return r;}

  /* ───── จัดผลสำหรับหน้าแสดงผล (ข้อความล้วน ไม่แตะ DOM) ───── */
  function F(x,d){if(!ok(x))return '—';return Number(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});}
  var LN={L1:'ไอเสียแห้ง',L2:'ความชื้นในไอเสีย',L3a:'CO',L3b:'คาร์บอนในเถ้า',L4:'ผิว',L5:'Blowdown',L6:'ไม่ระบุ/อื่น ๆ',L7:'การติด-ดับ'};
  var RN={a:'ก (η ≥ ค่ารับประกัน)',b:'ข (η + U ≥ ค่ารับประกัน)',c:'ค (η − U ≥ ค่ารับประกัน)'};
  function bars(r){var ks=api.KEY.filter(function(k){return r.N[k]>0||r.G[k]>0;}),mx=Math.max.apply(null,ks.map(function(k){return Math.max(r.N[k],r.G[k]);})),h=30+ks.length*40,o='';
    ks.forEach(function(k,i){var y=30+i*40,a=r.N[k]/mx*130,b=r.G[k]/mx*130;
      o+='<text x="0" y="'+(y+14)+'" font-weight="600">'+k+'</text><text x="0" y="'+(y+29)+'" font-size="12" fill="#5b6b7b">'+LN[k]+'</text>'
        +'<rect x="110" y="'+(y+3)+'" width="'+Math.max(1,a).toFixed(1)+'" height="13" rx="2" fill="#0f2a4a"/><text x="'+(115+a).toFixed(1)+'" y="'+(y+14)+'" font-size="12">'+F(r.N[k],2)+'</text>'
        +'<rect x="110" y="'+(y+18)+'" width="'+Math.max(1,b).toFixed(1)+'" height="13" rx="2" fill="#12a4a4"/><text x="'+(115+b).toFixed(1)+'" y="'+(y+29)+'" font-size="12">'+F(r.G[k],2)+'</text>';});
    return '<svg viewBox="0 0 290 '+h+'" style="width:100%;max-width:440px;display:block;margin:14px 0" role="img" aria-label="แท่งเทียบการสูญเสีย L1 ถึง L7 ฐาน NCV และ GCV" font-family="IBM Plex Sans Thai,Tahoma,sans-serif" font-size="13" fill="#1c2b3a">'
      +'<rect x="0" y="5" width="12" height="12" fill="#0f2a4a"/><text x="17" y="16" font-size="12">% ฐาน NCV</text><rect x="110" y="5" width="12" height="12" fill="#12a4a4"/><text x="127" y="16" font-size="12">% ฐาน GCV</text>'+o+'</svg>';}
  function card(v,mode,level,hid){
    var c={},k;for(k in v)if(!(hid&&hid[k]))c[k]=v[k];
    var r=evaluate(c,mode,level);if(r.err.length)return {err:r.err,warn:r.warn,result:r};
    var f=r.fuel,d=r.d,S=r.stack,L=r.N,G=r.G,T=[],Kp=[],P=[],j=r.judge,x=r.exp,g=r.ghg,sol=isSolid(v.fuel),yes=function(b){return b?'ผ่าน':'ไม่ผ่าน';};
    /* KPI */
    if(mode==='A'){
      Kp.push(level===1?{l:'ผลเทียบค่ารับประกัน',v:'เบื้องต้น',s:'warn',n:'ต้องใช้ Level 2 จึงตัดสินได้'}:!j.valid?{l:'ผลเทียบค่ารับประกัน',v:'ตัดสินไม่ได้',s:'bad',n:'U เกินค่าสูงสุดที่ตกลง'}
        :{l:'ผลเทียบค่ารับประกัน (η)',v:yes(j.pass),s:j.pass?'ok':'bad',n:'กติกา '+RN[j.rule]});
      Kp.push({l:'η ค่าตัดสิน (แก้ค่าแล้ว)',v:F(j.eta,2),u:'% ฐาน '+j.basis+' ± '+F(j.U,2),n:'ค่ารับประกัน '+F(j.g,1)+' %'});}
    Kp.push({l:mode==='B'?'η รายคาบ (วิธีทางตรง)':'η วิธีทางตรง',v:F(r.dirN,2),u:'% NCV · '+F(r.dirG,2)+' % GCV'});
    Kp.push({l:'η วิธีทางอ้อม',v:F(r.indN,2),u:'% NCV · '+F(r.indG,2)+' % GCV'});
    Kp.push({l:'ผลต่างสองวิธี (closure)',v:F(r.clN,2),u:'จุด (เกณฑ์ ≤ '+r.clLim+')',s:r.clN<=r.clLim?'ok':'bad'});
    if(mode==='B'){Kp.push({l:'ค่าคาดหวังที่ภาระนี้',v:F(x.exp,2),u:'% NCV'+(ok(x.expLo)?' (ถึง '+F(x.expLo,2)+')':''),n:ok(x.Dcond)?(x.sig===true?'ต่ำกว่าคาด '+F(x.Dcond,2)+' จุด มีนัยสำคัญ':x.sig==='range'?'อยู่ในช่วงคุมลมด้วยมือ':'ต่างจากคาด '+F(-x.Dcond,2)+' จุด ไม่มีนัยสำคัญ'):'',s:x.sig===true?'bad':x.sig==='range'?'warn':ok(x.exp)?'ok':''});}
    Kp.push({l:'การปล่อย GHG',v:F(g.sum,0),u:'tCO<sub>2</sub>e/ปี',n:g.isBio?'ไม่รวม CO<sub>2</sub> ชีวภาพ':g.hasW?'Scope 1 + 2':'Scope 1'});
    /* ตัดสิน */
    if(mode==='A'){
      var jr=[['η ก่อนแก้ค่า ('+(j.method==='ind'?'ทางอ้อม':'ทางตรง')+')',F(j.raw,2)+' %','',''],['ค่าแก้สู่สภาวะอ้างอิง (L1 + L2 + L3)',F(j.corr,2)+' จุด','','']];
      if(j.L5)jr.push(['บวกกลับ L5 (ค่ารับประกันไม่รวม blowdown)',F(j.L5,2)+' จุด','','']);
      jr.push(['η แก้ค่าแล้ว ฐาน '+j.basis,F(j.eta,2)+' ± '+F(j.U,2)+' %','≥ '+F(j.g,2)+' %',level===1?'เบื้องต้น':yes(j.pass)]);
      jr.push(['U ของผล (k = 2)','±'+F(j.U,2)+' จุด','≤ '+F(j.Umax,2),j.valid?'ใช้ได้':'ใช้ไม่ได้']);
      j.other.forEach(function(o){jr.push([o[0],F(o[1],o[4]),o[2]+' '+F(o[3],o[4]),yes(o[2]==='≤'?o[1]<=o[3]:o[1]>=o[3])]);});
      T.push({t:'การตัดสินผลเทียบค่ารับประกัน',head:['รายการ','ค่าวัด','เกณฑ์','ผล'],rows:jr,note:'ถ้าใช้กติกาอื่น: ก '+yes(j.rules.a)+' · ข '+yes(j.rules.b)+' · ค '+yes(j.rules.c)+' — ต้องตกลงกติกาในสัญญาก่อนทดสอบ'});}
    /* การสูญเสีย */
    var useX=mode==='B'&&x.src==='calc',hd=['รายการ','NCV (%)','GCV (%)'];if(useX)hd.push('100% ภาระ (NCV)','คาดหวัง (NCV)','ส่วนต่างจากคาด');
    var row=function(n,a,b,c1,c2){var o=[n,F(a,2),F(b,2)];if(useX)o.push(F(c1,2),F(c2,2),F(a-c2,2));return o;};
    var rows=api.KEY.map(function(q){return row(q+' '+LN[q],L[q],G[q],useX&&x.L100[q],useX&&x.Lexp[q]);});
    rows.push(row('<b>รวมการสูญเสีย</b>',r.sumN,r.sumG,useX&&100-x.e100,useX&&100-x.exp),row('<b>η วิธีทางอ้อม</b>',r.indN,r.indG,useX&&x.e100,useX&&x.exp));
    rows.push(['η ไม่นับ L5',F(r.indN+L.L5,2),F(r.indG+G.L5,2)].concat(useX?['','','']:[]));
    T.push({t:'การสูญเสีย L1–L7',head:hd,rows:rows,note:'ฐาน NCV และ GCV เทียบข้ามกันไม่ได้ · L4–L7 ฐาน GCV = ค่าฐาน NCV × NCV/GCV'});
    if(mode==='B'&&ok(x.exp)){
      var hasG=ok(x.gexp),rg=function(n,a,b,m){return [n,F(a,2)].concat(hasG?[F(b,2)]:[],[m]);};
      T.push({t:'แยกผลของภาระออกจากผลของสภาพเครื่อง',head:['ค่า','NCV'].concat(hasG?['GCV']:[],['ความหมาย']),num:false,rows:[
        rg('η<sub>100</sub> ที่ภาระเต็ม (%)',x.e100,x.g100,x.src==='calc'?'คำนวณจากค่าอ้างอิงที่กรอก':'ค่าที่กรอก'),
        rg('η<sub>exp</sub> คาดหวังที่ภาระ '+F(r.load,0)+' % (%)',x.exp,x.gexp,x.src==='table'?'ตัวปรับตามภาระ '+x.adj.map(function(a){return F(a,2);}).join(' ถึง ')+' จุด (โดยประมาณ)':x.src==='calc'?'O<sub>2</sub>, CO, T<sub>g</sub> อ้างอิงที่ภาระต่ำ ส่วน L4 L5 L7 ใช้ค่าวันนี้':'เส้นโค้งของเครื่อง'),
        rg('η ที่วัดได้ วิธีทางอ้อม (%)',x.meas,x.gmeas,'วันนี้'),
        rg('D<sub>load</sub> (จุด)',x.Dload,x.GDload,'ภาระและวิธีเดินเครื่อง: แก้ด้วยการจัดภาระ blowdown และรอบติด-ดับ'),
        rg('D<sub>cond</sub> (จุด)',x.Dcond,x.GDcond,(x.sig===true?'มีนัยสำคัญ: ปรับการเผาไหม้หรือทำความสะอาดผิวรับความร้อน':x.sig==='range'?'เกินค่าคาดหวังของเครื่องคุมลมอัตโนมัติ แต่ยังอยู่ในช่วงคุมลมด้วยมือ':'ไม่มีนัยสำคัญ')+' (เทียบ '+x.limT+' '+F(x.lim,2)+' จุด)')]});}
    /* ความไม่แน่นอน */
    if(level===2){var ur=r.ub.map(function(b){return [b[0],b[1],F(b[2],2),F(b[3],2)];});ur.push(['<b>วิธีทางอ้อม รวม (RSS)</b>','k = 2','±'+F(r.UiN,2),'±'+F(r.UiG,2)]);
      ur.push(['<b>วิธีทางตรง</b> √(u<sub>ms</sub><sup>2</sup> + u<sub>fuel</sub><sup>2</sup> + u<sub>CV</sub><sup>2</sup> + u<sub>Δh</sub><sup>2</sup>)',F(r.uRel,2)+' % ของค่า','±'+F(r.UdN,2),'±'+F(r.UdG,2)]);
      T.push({t:'ความไม่แน่นอน',head:['แหล่ง','u (k = 2)','ผลต่อ η NCV (จุด)','ผลต่อ η GCV (จุด)'],rows:ur});}
    else T.push({t:'ความไม่แน่นอนทั่วไปของ Level 1',head:['วิธี','U (จุด)'],rows:[['ทางตรง','±'+(sol?'5–8':'3–4')],['ทางอ้อม',ok(c.Ui1)?'±'+F(c.Ui1,1)+' (ที่กรอก)':'±'+(sol?'2–3':'1.0–1.5')]],note:'เป็นค่าแนะนำทั่วไป ไม่ได้คำนวณจากเครื่องมือที่ใช้ · การตัดสินว่ามีนัยสำคัญใช้ U ของวิธีทางอ้อม ±'+F(r.UiN,1)+' จุด'});
    if(r.steady)T.push({t:'สภาวะคงตัว ('+r.nlog+' แถว)',head:['เกณฑ์','เบี่ยงเบนสูงสุด','ยอมรับ','ผล'],rows:r.steady.map(function(s){return [s[0],'±'+F(s[1],s[0].indexOf('O<')===0?2:1)+' '+s[3],'±'+s[2]+' '+s[3],yes(s[1]<=s[2])];})});
    if(r.zones)T.push({t:'ความร้อนจากผิว (L4)',head:['โซน','ΔT (K)','h<sub>c</sub>','h<sub>r</sub>','พื้นที่ (m<sup>2</sup>)','q (kW)'],rows:r.zones.map(function(z,i){return [z.n?String(z.n).replace(/&/g,'&amp;').replace(/</g,'&lt;'):'โซน '+(i+1),F(z.dT,0),F(z.hc,1),F(z.hr,1),F(z.A,0),F(z.q,1)];}).concat([['รวม','','','','',F(r.kw4,1)]]),note:'h<sub>c</sub>, h<sub>r</sub> เป็น W/m<sup>2</sup>·K · ความไม่แน่นอนของสหสัมพันธ์ราว 20 %'});
    /* การเผาไหม้และการเดินเครื่อง */
    var o=[['ภาระไอน้ำ',F(r.load,1),'% ของพิกัด']];if(ok(r.x))o.push(['พลังงานเชื้อเพลิงเทียบพิกัด (x)',F(r.x,1),'%']);
    o.push(['พลังงานเชื้อเพลิง Q<sub>in</sub> (NCV)',F(r.Qn,0),'kW'],['พลังงานไอน้ำ Q<sub>out</sub>',F(r.Qo,0),'kW'],['อัตราการระเหย',F(r.Re,2),'kg ไอน้ำ/kg เชื้อเพลิง'],['อัตราการระเหยเทียบเท่า (จากและถึง 100 °C)',F(r.Req,0),'kg/h'],['กำลังผลิต (แรงม้าหม้อไอน้ำ)',F(r.Qo/K.BHP,0),'BHP'],['ความสิ้นเปลืองจำเพาะ',F(r.SFC,0),'MJ (NCV)/ตันไอน้ำ'],['อัตราป้อนเชื้อเพลิง',F(r.kgt,1),'kg/ตันไอน้ำ']);
    if(level===2)o.push(['η แบบ ASME PTC 4 (นับ blowdown เป็นผลผลิต)',F(r.asme,2),'% GCV']);
    o.push(['อากาศส่วนเกิน EA',F(S.c.EA*100,1),'%'],['อากาศทฤษฎี A<sub>st</sub>',F(S.c.Ast,2),'kg/kg เชื้อเพลิง'],['CO<sub>2</sub> สูงสุด / ที่คำนวณขณะวัด',F(S.c.CO2max,1)+' / '+F(S.c.CO2,1),'% dry']);
    if(ok(r.wb))o.push(['สมดุลมวลน้ำ (น้ำป้อนเทียบไอน้ำ + BD)',F(r.wb,1),'% (เกณฑ์ ±3)']);
    if(ok(r.CO2d))o.push(['CO<sub>2</sub> วัดเทียบคำนวณ',F(r.CO2d,1),'จุด']);
    if(ok(r.appr))o.push(['Approach ของ economizer (T<sub>g</sub> − T<sub>fw</sub>)',F(r.appr,0),'°C']);
    if(ok(r.Qeco))o.push(['ความร้อนที่ economizer คืนได้',F(r.Qeco,0),'kW']);
    o.push(['L1 วิธีลัด Siegert (ค่าประมาณ)',F(r.siegert,2),'% NCV']);
    if(r.bench)o.push(['ระดับเทียบเกณฑ์ทั่วไป (ภาระ ≥ 80 %)',r.bench,'ฐาน NCV']);
    T.push({t:'ภาระ การเผาไหม้ และการตรวจข้อมูล',head:['รายการ','ค่า','หน่วย'],rows:o});
    /* GHG */
    var gr=[['Scope 1','CO<sub>2</sub>'+(g.isBio?' ชีวภาพ (รายงานแยก)':''),F(g.ef[0],1),'1',F(g.co2,1)],['Scope 1','CH<sub>4</sub>',String(g.ef[1]),F(g.gw[0],0),F(g.ch4,2)],['Scope 1','N<sub>2</sub>O',String(g.ef[2]),F(g.gw[1],0),F(g.n2o,2)],['<b>รวม Scope 1</b>','','','',F(g.total,1)]];
    if(g.hasW)gr.push(['Scope 2','ไฟฟ้า '+F(v.W*g.hy,0)+' kWh/ปี',F(g.EFe,4)+' kg/kWh','',F(g.s2,1)]);
    gr.push(['<b>รวมทั้งหมด</b>','','','',F(g.sum,1)],['ความเข้มการปล่อย','kgCO<sub>2</sub>e/ตันไอน้ำ','','',F(g.int,1)]);
    if(ok(g.cut))gr.push(['ลดได้ถ้ากลับถึงค่าคาดหวัง','เชื้อเพลิงลด '+F(g.save*100,1)+' % ('+F(g.cutE,0)+' GJ/ปี)','','',F(g.cut,1)]);
    T.push({t:'การปล่อยก๊าซเรือนกระจกต่อปี',head:['ขอบเขต','แหล่ง / ก๊าซ','EF (kg/GJ)','GWP','tCO<sub>2</sub>e'],rows:gr,note:'พลังงานเชื้อเพลิง '+F(g.E,0)+' GJ/ปี (NCV) = '+F(r.Qn,0)+' kW × '+F(g.hy,0)+' ชั่วโมง · ตรวจค่า EF ล่าสุดของ อบก. ก่อนใช้รายงาน'+(g.isBio?' · CO<sub>2</sub> ชีวภาพไม่นับในยอดรวม':'')});
    /* วิธีคำนวณ */
    P.push(['เชื้อเพลิง (as-received)','C '+F(f.C*100,2)+' · H '+F(f.H*100,2)+' · S '+F(f.S*100,2)+' · N '+F(f.N*100,2)+' · O '+F(f.O*100,2)+' · M '+F(f.M*100,1)+' · เถ้า '+F(f.A*100,2)+' %<br>NCV '+F(f.NCV*1000,0)+' kJ/kg · GCV '+F(f.GCV*1000,0)+' kJ/kg'+(f.cls==='gas'?' (NCV '+F(f.NCVv,2)+' · GCV '+F(f.GCVv,2)+' MJ/m<sup>3</sup> ที่ '+f.Tref+' °C · ρ '+F(f.rho,3)+' kg/m<sup>3</sup>)':'')+' · ที่มา: '+f.src+(ok(f.M1)?'<br>แปลงจากความชื้น '+F(f.M1*100,1)+' % เป็น '+F(f.M*100,1)+' % ด้วยตัวคูณ (100 − M<sub>2</sub>)/(100 − M<sub>1</sub>)':'')]);
    if(ok(r.VN)&&(v.uG||'m3')==='m3')P.push(['แปลงปริมาตรก๊าซ','V<sub>N</sub> = '+F(d.F,1)+' × ('+F(v.P1+K.ATM,3)+' × 100/101.325) × ('+F(273.15+f.Tref,2)+'/'+F(273.15+v.T1,2)+') × ('+nz(c.ZN,1)+'/'+nz(c.Zm,1)+') = '+F(r.VN,1)+' m<sup>3</sup>/h']);
    P.push(['พลังงานเชื้อเพลิง','Q<sub>in</sub> = m<sub>fuel</sub> × NCV / 3,600 = '+F(r.mf,1)+' × '+F(f.NCV*1000,0)+' / 3,600 = '+F(r.Qn,0)+' kW']);
    P.push(['พลังงานไอน้ำ','Q<sub>out</sub> = m<sub>s</sub> (h<sub>s</sub> − h<sub>fw</sub>) / 3,600 = '+F(d.ms,0)+' × ('+F(r.hs,1)+' − '+F(r.hfw,1)+') / 3,600 = '+F(r.Qo,0)+' kW &nbsp; (P '+F(r.Pabs,2)+' bar abs, T<sub>sat</sub> '+F(r.Tsat,1)+' °C)']);
    P.push(['วิธีทางตรง','η = Q<sub>out</sub> / Q<sub>in</sub> × 100 = '+F(r.dirN,2)+' % (NCV) · × NCV/GCV = '+F(r.dirG,2)+' % (GCV)']);
    P.push(['อากาศและไอเสีย','EA = O<sub>2</sub>/(20.95 − O<sub>2</sub>) × f = '+F(d.O2,2)+'/(20.95 − '+F(d.O2,2)+') × '+F(S.c.f,3)+' = '+F(S.c.EA,3)+'<br>m<sub>air</sub> = '+F(S.c.Ast,2)+' × (1 + EA) = '+F(S.c.mair,2)+' kg/kg · m<sub>dfg</sub> = '+F(S.c.mdfg,2)+' kg/kg · c<sub>p,fg</sub> = '+F(S.cp,3)+' kJ/kg·K ที่ T<sub>m</sub> '+F(S.Tm,1)+' °C']);
    P.push(['L1 ไอเสียแห้ง','m<sub>dfg</sub> c<sub>p,fg</sub> (T<sub>g</sub> − T<sub>a</sub>) / NCV × 100 = '+F(S.c.mdfg,2)+' × '+F(S.cp,3)+' × ('+F(d.Tg,1)+' − '+F(d.Ta,1)+') / '+F(f.NCV*1000,0)+' × 100 = '+F(L.L1,2)+' %']);
    P.push(['L2 ความชื้น','NCV: [(9H + M) + w × m<sub>air</sub>] × 1.88 (T<sub>g</sub> − T<sub>a</sub>) / NCV × 100 = ['+F(S.wat,4)+' + '+F(r.w,4)+' × '+F(S.c.mair,2)+'] × 1.88 × '+F(d.Tg-d.Ta,1)+' / '+F(f.NCV*1000,0)+' × 100 = '+F(L.L2,2)+' %<br>GCV: ใช้ 2,442 + 1.88 (T<sub>g</sub> − 25) − 4.18 (T<sub>a</sub> − 25) กับส่วน 9H + M แล้วหารด้วย GCV = '+F(G.L2,2)+' %']);
    P.push(['L3 เผาไหม้ไม่สมบูรณ์','L3a = CO × 10<sup>−6</sup> × n<sub>dfg</sub> × 282,990 / NCV × 100 = '+F(d.CO,0)+' × 10<sup>−6</sup> × '+F(S.c.ndfg,3)+' × 282,990 / '+F(f.NCV*1000,0)+' × 100 = '+F(L.L3a,2)+' %'+(ok(r.COund)?' (CO อ้างอิง O<sub>2</sub> 0% '+F(r.COund,0)+' ppm → จริง '+F(d.CO,0)+' ppm)':'')+(sol?'<br>L3b = คาร์บอนในเถ้า '+F(r.cAsh*1000,1)+' g/kg เชื้อเพลิง × 33,820 / NCV = '+F(L.L3b,2)+' %':'')]);
    P.push(['L4 ผิว',(r.L4m==='table'?'ค่าแนะนำที่พิกัด '+F(r.L4r,2)+' % × 100/x · ':'')+F(r.kw4,1)+' kW / '+F(r.Qn,0)+' kW × 100 = '+F(L.L4,2)+' % (kW คงที่ ไม่ขึ้นกับภาระ)']);
    P.push(['L5 Blowdown',(r.bdm==='tds'?'BD = TDS<sub>fw</sub>/(TDS<sub>b</sub> − TDS<sub>fw</sub>) × 100 = '+F(v.TDSf,0)+'/('+F(v.TDSb,0)+' − '+F(v.TDSf,0)+') × 100 = '+F(r.BD,2)+' %<br>':'')+'m<sub>BD</sub> (h<sub>BD</sub> − h<sub>fw</sub>) / Q<sub>in</sub> = '+F(r.mbd,1)+' × ('+F(r.hbd,1)+' − '+F(r.hfw,1)+') / 3,600 / '+F(r.Qn,0)+' × 100 = '+F(L.L5,2)+' %']);
    if(L.L7>0)P.push(['L7 การติด-ดับ','Q<sub>purge</sub> = '+F(r.mpg,2)+' kg/s × '+F(v.tp,0)+' s × 1.01 × ('+F(r.Tpg,0)+' − '+F(d.Ta,0)+') / 1,000 = '+F(r.Qpc,1)+' MJ/รอบ<br>L7 = ('+F(v.Nc,0)+' × '+F(r.Qpc,1)+(ok(c.Qdr)?' + '+F(c.Qdr,0):'')+') / '+F(r.Qn*3.6*r.hours,0)+' MJ × 100 = '+F(L.L7,2)+' %']);
    P.push(['η วิธีทางอ้อม','100 − ('+api.KEY.map(function(q){return F(L[q],2);}).join(' + ')+') = '+F(r.indN,2)+' % (NCV)']);
    P.push(['ก๊าซเรือนกระจก','GHG = E × EF × GWP / 1,000 · CO<sub>2</sub> = '+F(g.E,0)+' GJ × '+F(g.ef[0],1)+' / 1,000 = '+F(g.co2,1)+' t']);
    return {err:[],warn:r.warn,kpis:Kp,tables:T,svg:bars(r),steps:P,result:r};}

  /* ───── ข้อมูลตัวอย่างจากคู่มือ (บทที่ 4ก และภาคผนวก จ) ───── */
  var LOG='10.03 10.03 84.7 331.2 2.99 14 216.7 32.3|10.12 10.01 85.0 334.3 3.05 12 218.8 32.1|9.93 9.90 84.3 326.5 2.97 18 217.0 32.1|10.07 10.02 84.4 330.9 3.23 19 219.5 31.7|10.03 9.99 85.2 332.0 3.06 16 215.2 31.7|9.99 10.01 85.1 328.9 2.85 17 219.7 31.3|10.04 9.95 85.1 332.2 3.02 13 218.8 32.1|10.15 10.02 84.9 332.8 2.87 19 215.9 31.7|9.98 9.97 85.6 329.7 2.83 13 217.6 32.4|9.93 9.90 85.0 327.5 2.94 14 219.1 32.3|10.07 10.03 85.8 333.5 3.10 19 218.2 31.4|10.12 10.03 83.8 334.8 2.95 20 213.7 31.8|9.96 10.10 85.1 329.7 3.01 18 218.4 31.9|10.00 9.98 85.4 329.1 3.03 14 219.0 32.4|9.95 9.99 84.7 326.4 2.99 21 215.0 32.3|9.99 10.04 85.5 330.1 3.13 18 217.4 32.0'
    .split('|').map(function(s){var a=s.split(' ').map(Number);return {ms:a[0],P:a[1],Tfw:a[2],F:a[3],O2:a[4],CO:a[5],Tg:a[6],Ta:a[7]};});
  var NG={fuel:'ng',yCH4:90.5,yC2:4.5,yC3:1.0,yC4:0.3,yCO2:2.5,yN2:1.2,NCVg:36.54,GCVg:40.47,Tref:'0'};
  function mk(a,b){var o={},k;for(k in a)o[k]=a[k];for(k in b)o[k]=b[k];return o;}
  var samples=[
    {id:'A1',name:'ตัวอย่าง A1 ก๊าซ ตรวจรับ',mode:'A',level:2,values:mk(NG,{cap:10000,eco:'no',src:'log',log:LOG,tb:4,uG:'m3',P1:1.5,T1:30,Zm:0.997,ZN:1,Tout:32,RH:65,bdm:'off',L4m2:'zone',
      zones:[{n:'เปลือกหุ้มฉนวน',A:58,Ts:52,v:0.5},{n:'หน้าหม้อ/แผ่นหัวเผา',A:7,Ts:95,v:0.5},{n:'ฝาหลัง',A:7,Ts:105,v:0.5},{n:'วาล์ว ท่อ ช่องคนลอด',A:6,Ts:85,v:0.5}],L6:0.3,
      etaG:89.0,gb:'ncv',dec:'dir',rule:'a',Umax:1.5,gL5:'in',O2g:3.5,COg:50,MCRg:10000,TaR:32,TfwR:85,uMs:1.0,uF:1.0,uCV:0.5,uDh:0.3})},
    {id:'B1',name:'ตัวอย่าง B1 ก๊าซ ใช้งานจริง',mode:'B',level:1,values:mk(NG,{cap:10000,eco:'no',tb:24,F1B:6417,uG:'nm3',F2B:83710,P2:10,T5:85,O2:7.4,CO:35,T3:203,T2:31,Tout:31,RH:68,bdm:'tds',TDSf:120,TDSb:3000,
      L4m1:'kw',L4kw:25.8,L6:0.3,Qr:7522,Nc:54,tp:90,Tpg:125,ref:'calc',O2r:3.0,COr:17,Tgr:217.5,Tar:32,Toutr:32,RHr:65,BDr100:0,O2e:5.0,COe:17,Tge:198})},
    {id:'A2',name:'ตัวอย่าง A2 ไม้สับ ตรวจรับ',mode:'A',level:2,values:{fuel:'chip',fC:27.3,fH:3.28,fS:0,fN:0.3,fO:24.02,fM:43,fA:2.1,NCVk:9.092,GCVk:10.863,cap:20000,eco:'yes',src:'avg',tb:6,F1:6011,F2:19600,P2:20,T5:105,Pfw:25,O2:7,CO:250,T3:195,T2:34,Tout:34,RH:65,
      bdm:'pct',BDp:3,ashm:'frac',fBA:60,CiAb:8,CiAf:15,L4m2:'zone',zones:[{n:'ผนังเตาและตัวหม้อ',A:210,Ts:58,v:0.5},{n:'ฝาตรวจ/ประตูเถ้า',A:14,Ts:110,v:0.5},{n:'ดรัมส่วนที่เปิดและท่อไอน้ำ',A:12,Ts:90,v:0.5},{n:'economizer และท่อไอเสีย',A:60,Ts:60,v:1}],L6:0.3,
      etaG:84.0,gb:'ncv',dec:'ind',rule:'a',Umax:1.0,gL5:'in',O2g:7.5,COg:300,Tgg:200,uF:2.5,uO2:0.2,uTg:3,uM:2,uCiA:1,uL4:25}},
    {id:'B2',name:'ตัวอย่าง B2 ถ่านหิน ใช้งานจริง',mode:'B',level:2,values:{fuel:'coal16',fC:63,fH:3.9,fS:0.5,fN:1.3,fO:9.3,fM:16,fA:6,NCVk:24.057,GCVk:25.304,cap:20000,eco:'yes',tb:24,F1B:25410,F2B:192400,P2:15,T5:95,Pfw:20,O2:12,CO:632,coBasis:'und',T3:268,T2:38,Tout:32,RH:65,
      bdm:'pct',BDp:4,ashm:'frac',fBA:70,CiAb:10,CiAf:14,L4m2:'zone',zones:[{n:'ผนังเตาและตัวหม้อ',A:230,Ts:56,v:0.5},{n:'ฝาตรวจ/ประตูเถ้า/ปลายตะกรับ',A:16,Ts:120,v:0.5},{n:'ดรัมส่วนที่เปิดและท่อไอน้ำ',A:12,Ts:90,v:0.5},{n:'economizer และท่อไอเสีย',A:55,Ts:60,v:1}],L6:0.3,
      ref:'calc',O2r:7,COr:150,Tgr:195,BAr:8,FAr:12,O2e:9.5,COe:270,Tge:180,BAe:10,FAe:14}}];

  var api={use:use,K:K,DEF:DEF,FUEL:FUEL,KEY:['L1','L2','L3a','L3b','L4','L5','L6','L7'],cls:cls,isSolid:isSolid,gasMix:gasMix,gcvEst:gcvEst,ncvOf:ncvOf,remoist:remoist,stoich:stoich,comb:comb,cpfg:cpfg,cInAsh:cInAsh,stack:stack,zone:zone,L4rated:L4rated,bdTDS:bdTDS,coActual:coActual,gasVol:gasVol,oilMass:oilMass,adj:adj,bench:bench,ghg:ghg,evaluate:evaluate,card:card,samples:samples,_ver:'TE_PERF_BLR r1-2569'};
  return api;
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TE_PERF_BLR;
