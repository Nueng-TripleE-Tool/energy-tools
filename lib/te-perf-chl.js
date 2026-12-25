/* te-perf-chl.js — สูตรสมรรถนะและก๊าซเรือนกระจกของระบบน้ำเย็น (chiller + plant) · r1 (25 ธ.ค. 2569)
   Triple E Energy Tools · ลิขสิทธิ์ อ.หนึ่ง กลับทวี — สูตรล้วน ไม่แตะ DOM · ใช้ได้ทั้ง browser (TE_PERF_CHL) และ node (module.exports)
   เลขข้อ/ตารางในหมายเหตุอ้างคู่มือตรวจวัดสมรรถนะด้านพลังงาน ระบบน้ำเย็น ฉบับที่ 3.0 Rev02 · ไม่ใช้คุณสมบัติไอน้ำ/อากาศชื้น จึงไม่เรียก te-core
   หน่วยรับเข้า: F L/s · T °C · W kW · P bar abs · ความชันและ U เป็น % · calc(v,mode,level) คืนค่าตัวเลขล้วน */
var TE_PERF_CHL=(function(){
  'use strict';
  var KW_TR=3.517, EER_TR=12, EXP=2.5;                      // ตารางที่ 44 · ข้อ 4.3 (เลขชี้กำลังของปั๊ม/พัดลม VFD)
  var ok=function(x){return typeof x==='number'&&isFinite(x);};
  var or=function(x,d){return ok(x)?x:d;};
  var rd=function(x,d){var p=Math.pow(10,d);return Math.round((x+Number.EPSILON)*p)/p;};
  var sum=function(a){return a.reduce(function(s,x){return s+x;},0);};
  var mean=function(a){return a.length?sum(a)/a.length:NaN;};
  var sd=function(a){var m=mean(a);return a.length>1?Math.sqrt(sum(a.map(function(x){return (x-m)*(x-m);}))/(a.length-1)):NaN;};
  var rss=function(a){return Math.sqrt(sum(a.map(function(x){return x*x;})));};

  // ตารางที่ 42 สมบัติน้ำ [T, ρ kg/L, cp kJ/kg·K] ประมาณเชิงเส้นระหว่างแถว
  var WATER=[[5,1.000,4.202],[7,.9999,4.199],[12,.9995,4.193],[20,.9982,4.182],[30,.9957,4.178],[35,.9940,4.178]];
  // ตารางที่ 43 สมบัติไกลคอลที่ 7 °C (% โดยมวล) ใช้กับวงจรน้ำเย็นเท่านั้น
  var GLY={eg20:[1.028,3.873],eg30:[1.043,3.679],eg40:[1.058,3.465],pg20:[1.019,3.950],pg30:[1.029,3.822],pg40:[1.039,3.664]};
  function prop(T,fluid){
    if(fluid&&GLY[fluid])return {rho:GLY[fluid][0],cp:GLY[fluid][1]};
    var t=Math.min(35,Math.max(5,T)),i=0;while(i<WATER.length-2&&t>WATER[i+1][0])i++;
    var a=WATER[i],b=WATER[i+1],f=(t-a[0])/(b[0]-a[0]);
    return {rho:rd(a[1]+f*(b[1]-a[1]),4),cp:rd(a[2]+f*(b[2]-a[2]),3)};}   // ปัดตามทศนิยมของตาราง (ภาคผนวก ค: 9.5 °C ได้ 0.9997 และ 4.196)
  // ข้อ 1.2: Q = F·ρ·cp·ΔT (kW)
  function heat(F,p,dT){return F*p.rho*p.cp*dT;}

  // ตารางที่ 40 ความดันอิ่มตัว bar(g) = bar abs - 1.013 · R-407C แยกไอ (ฝั่งดูด) / ของเหลว (ฝั่งควบแน่น)
  var TS=[0,2,4,5,6,8,10,30,32,34,35,36,38,40,42,45,50];
  var PS={
    'R-134a':[1.91,2.13,2.36,2.48,2.61,2.86,3.13,6.69,7.14,7.61,7.86,8.11,8.62,9.15,9.71,10.59,12.17],
    'R-513A':[2.22,2.45,2.69,2.82,2.95,3.21,3.50,7.16,7.62,8.10,8.34,8.59,9.11,9.65,10.22,11.10,12.68],
    'R-1234ze(E)':[1.15,1.32,1.49,1.58,1.67,1.87,2.07,4.77,5.11,5.47,5.66,5.85,6.24,6.65,7.08,7.75,8.96],
    'R-1233zd(E)':[-.53,-.48,-.44,-.41,-.39,-.33,-.27,.54,.65,.76,.82,.89,1.01,1.15,1.29,1.51,1.93],
    'R-123':[-.69,-.66,-.62,-.61,-.59,-.55,-.51,.08,.16,.25,.29,.34,.43,.53,.64,.80,1.11],
    'R-22':[3.97,4.30,4.65,4.83,5.01,5.40,5.80,10.91,11.54,12.20,12.53,12.88,13.59,14.32,15.08,16.28,18.41],
    'R-410A':[6.97,7.49,8.04,8.32,8.61,9.21,9.83,17.82,18.81,19.84,20.37,20.91,22.02,23.17,24.37,26.25,29.62],
    'R-32':[7.12,7.65,8.21,8.50,8.80,9.41,10.06,18.26,19.28,20.34,20.89,21.44,22.58,23.77,25.00,26.93,30.40],
    'R-407C':[3.59,3.93,4.27,4.46,4.64,5.03,5.44,10.74,11.42,12.12,12.48,12.85,13.61,14.40,15.22,16.52,18.86],
    'R-407C/L':[4.67,5.04,5.44,5.65,5.86,6.29,6.75,12.58,13.30,14.05,14.44,14.83,15.64,16.48,17.34,18.71,21.15]};
  // T อิ่มตัวจากความดันสัมบูรณ์: ประมาณเชิงเส้นของ ln P กับ 1/T ระหว่างแถวของตารางที่ 40 (นอกช่วง 0–50 °C คืน NaN)
  function tsat(ref,Pabs,side){
    var a=PS[ref==='R-407C'&&side==='c'?'R-407C/L':ref];if(!a||!(Pabs>0))return NaN;
    var P=a.map(function(x){return x+1.013;});if(Pabs<P[0]||Pabs>P[P.length-1])return NaN;
    var i=0;while(i<P.length-2&&Pabs>P[i+1])i++;
    var x=(Math.log(Pabs)-Math.log(P[i]))/(Math.log(P[i+1])-Math.log(P[i])),k0=1/(TS[i]+273.15),k1=1/(TS[i+1]+273.15);
    return 1/(k0+x*(k1-k0))-273.15;}

  // ตัวคูณ kW/TR ที่ภาระบางส่วน ECWT คงที่ (ข้อ 2.3 ตารางที่ 12; สมการ H6–H8 จากเอกสารหลักการประกอบคู่มือ) · L เป็น %
  function fPL(comp,L,curve){
    var x=Math.min(100,L),d=100-x;
    if(comp==='cf')return 1+.0012*d+.00018*Math.pow(Math.max(0,60-x),2);                       // H6
    if(comp==='vsd')return 1-.0045*d+.00012*Math.pow(Math.max(0,50-x),2)+.00003*d*d;            // H7
    if(comp==='sc')return 1+.004*d+.00012*Math.pow(Math.max(0,50-x),2);                         // H8
    var c=(curve||[]).filter(function(p){return ok(p.L)&&ok(p.f);}).concat([]);                 // curve ของเครื่อง (ประมาณเชิงเส้น)
    if(!c.some(function(p){return p.L===100;}))c.push({L:100,f:1});
    c.sort(function(a,b){return a.L-b.L;});
    if(c.length<2||x<c[0].L)return NaN;
    for(var i=0;i<c.length-1;i++)if(x<=c[i+1].L)return c[i].f+(x-c[i].L)/(c[i+1].L-c[i].L)*(c[i+1].f-c[i].f);
    return c[c.length-1].f;}
  // ข้อ 4.4: kW/TR คาดหวัง
  function expect(ref,f,kE,Er,E,kC,Cr,C){return ref*f*(1-kE*(Er-E))*(1+kC*(Cr-C));}
  // ข้อ 4.5: ค่ายอมรับ (สัดส่วน) x = %Load เป็นสัดส่วน 0.25–1.0 · dT = ΔT ออกแบบ (K)
  function tol1(x,dT){x=Math.min(1,Math.max(.25,x));return .105-.07*x+.0833/(dT*x);}
  function tol2(dT){return .065+.194/dT;}
  // ข้อ 4.2 · A–D ที่ภาระ 100/75/50/25%
  function iplv(m,A,B,C,D){return m==='kwtr'?1/(.01/A+.42/B+.45/C+.12/D):.01*A+.42*B+.45*C+.12*D;}
  // ข้อ 4.5: U จากเครื่องมือ (%) · uT เป็น °C ของคู่ หรือของหัววัดหนึ่งตัวเมื่อไม่ได้จับคู่
  function uInst(uF,uT,uW,dT,pair){var t=(pair==='s'?Math.SQRT2:1)*uT/dT*100;return {uF:uF,uT:t,uW:uW};}

  // ตารางที่ 38 GWP · null = คู่มือระบุว่า "ตรวจก่อนใช้"
  var GWP={'R-134a':[1300,1530],'R-410A':[1924,2256],'R-32':[677,771],'R-407C':[1624,null],'R-513A':[573,673],'R-1234ze(E)':[1,1.4],'R-1233zd(E)':[1,null],'R-22':[1760,null],'R-123':[79,null],'R-717':[0,0]};
  // ตารางที่ 10 เกณฑ์แนะนำที่ภาระเต็ม CHWS 6.7, ECWT 29.4 / Tamb 35 °C [ดีเยี่ยม<, ดี≤, พอใช้≤]
  function grade(kind,x){
    var t={cf:[.55,.62,.70],sc:[.62,.70,.80],plant:[.75,.90,1.10],air:[11.0,9.7,8.5]}[kind];if(!t||!ok(x))return '';
    var n=['ดีเยี่ยม','ดี','พอใช้','ต้องปรับปรุง'];
    if(kind==='air')return x>t[0]?n[0]:x>=t[1]?n[1]:x>=t[2]?n[2]:n[3];
    return x<t[0]?n[0]:x<=t[1]?n[1]:x<=t[2]?n[2]:n[3];}

  // บทที่ 8: Scope 1 = เติมสุทธิ × GWP/1,000 · Scope 2 = kWh × EF/1,000 (tCO2e)
  function ghg(v,kW,TR,R){
    var g={EFc:or(v.EFc,.4750),EFt:or(v.EFt,.4682),hrs:v.hrs,kW:kW};
    if(ok(kW)&&TR>0)g.perTRh=kW/TR*g.EFc;                                   // kgCO2e/TR-h
    if(ok(kW)&&v.hrs>0){g.kWh=kW*v.hrs;g.s2=g.kWh*g.EFc/1000;}
    if(ok(v.rAdd)||ok(v.rRec)){
      g.net=or(v.rAdd,0)-or(v.rRec,0);
      if(g.net<0){R.err.push('สารทำความเย็นที่ดูดกลับมากกว่าที่เติม ปริมาณเติมสุทธิจึงติดลบ ตรวจหน่วย (kg) และคาบเวลา 1 ปีของทั้งสองช่อง');return g;}
      var t=GWP[v.ref];g.gwp=ok(v.gwpO)?v.gwpO:t?t[v.ar==='ar6'?1:0]:null;
      if(g.gwp===null){g.gwp=NaN;R.warn.push('คู่มือยังไม่ให้ค่า GWP '+(v.ar==='ar6'?'AR6':'AR5')+' ของ '+v.ref+' จึงยังไม่คิดขอบเขต 1 ให้ใส่ค่าที่ตรวจแล้วในช่อง "GWP กำหนดเอง"');}
      else g.s1=g.net*g.gwp/1000;
      if(v.ref==='R-22'||v.ref==='R-123')R.warn.push(v.ref+' เป็นสารในพิธีสารมอนทรีออล ให้ตรวจแนวทางของ อบก. ว่าต้องรายงานแยกอย่างไร');}
    if(ok(g.s1)||ok(g.s2))g.total=or(g.s1,0)+or(g.s2,0);
    return g;}

  // ข้อ 1.2, 4.3, 4.4: วงจรสารทำความเย็น
  function circuit(v,p,R){
    var c={Tes:ok(v.Tes)?v.Tes:tsat(v.ref,v.Pe,'e'),Tcs:ok(v.Tcs)?v.Tcs:tsat(v.ref,v.Pc,'c')};
    [['Pe','Tes','P<sub>evap</sub>','T<sub>evap,sat</sub>'],['Pc','Tcs','P<sub>cond</sub>','T<sub>cond,sat</sub>']].forEach(function(a){
      if(ok(v[a[0]])&&!ok(c[a[1]]))R.warn.push('หา '+a[3]+' จาก '+a[2]+' ไม่ได้ เพราะความดันอยู่นอกตาราง 0–50 °C ของ '+v.ref+' ตรวจว่าใส่ bar abs (เกจ + 1.013) หรือใส่อุณหภูมิอิ่มตัวเอง');});
    if(ok(c.Tes)&&ok(p.T1)){c.appE=p.T1-c.Tes;if(c.appE<=0)R.warn.push('T<sub>evap,sat</sub> ต้องต่ำกว่า T1 (ข้อ 3.5) ตรวจความดันเกจ/สัมบูรณ์และชนิดสารทำความเย็น');}
    if(ok(c.Tcs)&&ok(p.T4)){c.appC=c.Tcs-p.T4;if(c.appC<=0)R.warn.push('T<sub>cond,sat</sub> ต้องสูงกว่า T4 (ข้อ 3.5) ตรวจความดันเกจ/สัมบูรณ์และชนิดสารทำความเย็น');}
    if(ok(v.Tsuc)&&ok(c.Tes))c.sh=v.Tsuc-c.Tes;
    if(ok(v.Tliq)&&ok(c.Tcs))c.sc=c.Tcs-v.Tliq;
    if(ok(v.Pe)&&ok(v.Pc)&&v.Pe>0)c.CR=v.Pc/v.Pe;
    if(ok(c.Tes)&&ok(c.Tcs)&&c.Tcs>c.Tes){c.carnot=(c.Tes+273.15)/(c.Tcs-c.Tes);if(ok(p.COP))c.RER=p.COP/c.carnot;}
    c.any=ok(c.Tes)||ok(c.Tcs);return c;}

  function tower(v,E,T4){var o={};if(ok(v.Twb)&&ok(E)){o.app=E-v.Twb;if(ok(T4)){o.range=T4-E;o.eff=o.range/(o.range+o.app);}}return o;}

  // ข้อ 4.1 ตารางที่ 20: heat balance = (Qe + W·η)/Qc - 1
  function hb(cool,Qe,W,etaM,Qc){return (Qe+W*(cool==='wo'?etaM/100:1))/Qc-1;}

  function basic(a,v,R){           // a = ค่าเฉลี่ยคาบ {F1,T1,T2,F2,T3,T4,Tamb,W1}
    var o={a:a,dT:a.T2-a.T1,air:v.cool==='air'};
    if(!(a.F1>0))R.err.push('อัตราไหลน้ำเย็น F1 ต้องมากกว่า 0');
    if(!(o.dT>0))R.err.push('T2 (น้ำเย็นกลับ) ต้องสูงกว่า T1 (น้ำเย็นจ่าย) ตรวจว่าสลับช่องหรือสลับหัววัด');
    if(o.dT>0&&o.dT<1)R.err.push('ΔT ต่ำกว่า 1 °C ใช้คำนวณไม่ได้ ตรวจหัววัดและตัดช่วงนี้ออก (ข้อ 3.4)');
    if(!(a.W1>0))R.err.push('กำลังไฟฟ้า W1 ต้องมากกว่า 0');
    if(!(v.cap>0))R.err.push('ความสามารถทำความเย็นพิกัดต้องมากกว่า 0');
    if(R.err.length)return o;
    o.pe=prop((a.T1+a.T2)/2,v.fluid);o.Qe=heat(a.F1,o.pe,o.dT);o.TR=o.Qe/KW_TR;
    o.E=o.air?a.Tamb:a.T3;o.load=o.TR/v.cap*100;
    if(o.load>125)R.err.push('ภาระที่คำนวณได้ '+o.load.toFixed(0)+'% ของพิกัด เป็นไปไม่ได้ ตรวจหน่วยของ F1 (L/s = m<sup>3</sup>/h × 0.2778) และพิกัด TR');
    if(!o.air&&ok(a.T3)&&ok(a.T4)){
      if(a.T4<=a.T3)R.err.push('T4 (น้ำหล่อเย็นออก) ต้องสูงกว่า T3 (น้ำหล่อเย็นเข้า) ตรวจว่าสลับช่องหรือสลับหัววัด');
      else if(a.F2>0){o.pc=prop((a.T3+a.T4)/2);o.Qc=heat(a.F2,o.pc,a.T4-a.T3);o.HB=hb(v.cool,o.Qe,a.W1,or(v.etaM,100),o.Qc)*100;}}
    return o;}
  function eff(o,kwtr){o.kwtr=kwtr;o.COP=KW_TR/kwtr;o.EER=EER_TR/kwtr;}   // ข้อ 1.2
  function eerMaxCheck(o,R){if(o.COP>12)R.warn.push('COP สูงกว่า 12 ซึ่งเกินช่วงของ chiller แบบอัดไอทั่วไป ตรวจหน่วยของ F1 (L/s) และ W1 (kW)');}
  function aux(v){var a=[v.W2a,v.W2b,v.W3,v.W4],any=a.some(ok);return {any:any,W2b:or(v.W2b,0),all:sum(a.map(function(x){return or(x,0);}))};}
  function unc(v,dT,level){return level===1?uInst(v.uF1,v.uT1,v.uW1,dT,v.pair):uInst(v.uF2,v.uT2,v.uW2,dT,v.pair);}

  function rowsClean(rows,need,R){var out=rows.filter(function(r){return need.every(function(k){return ok(r[k]);});});
    if(out.length<rows.length)R.warn.push('ไม่ใช้ '+(rows.length-out.length)+' แถว เพราะกรอกไม่ครบทุกช่องที่ต้องใช้');return out;}
  // ค่าเฉลี่ยคาบ ไม่ปัดก่อนคำนวณ ปัดเฉพาะตอนแสดงผล (ตัวอย่างในคู่มือคิดต่อจากค่าที่ปัดแล้ว จึงต่างกันที่หลักสุดท้าย)
  function avgRows(rows){var g=function(k){var a=rows.map(function(r){return r[k];}).filter(ok);return a.length?mean(a):NaN;};
    return {F1:g('F1'),T1:g('T1'),T2:g('T2'),F2:g('F2'),T3:g('T3'),T4:g('T4'),Tamb:g('Tamb'),W1:g('W1')};}

  function calcA(v,level){
    var R={err:[],warn:[],mode:'A',level:level},air=v.cool==='air',a,rows=[],o;
    if(level===2&&v.srcA==='rows'){
      if(air)rows=rowsClean((v.rowsA||[]).map(function(r){var p=[r.a1,r.a2,r.a3,r.a4].filter(ok);return {F1:r.F1,T1:r.T1,T2:r.T2,W1:r.W1,Tamb:mean(p),np:p.length};}),['F1','T1','T2','W1','Tamb'],R);
      else rows=rowsClean(v.rowsW||[],['F1','T1','T2','F2','T3','T4','W1'],R);
      if(rows.length<2){R.err.push('ต้องมีข้อมูลครบอย่างน้อย 2 แถวจึงจะคิดค่าเฉลี่ยคาบและการกระจายได้');return R;}
      if(air&&rows.some(function(r){return r.np<4;}))R.warn.push('อุณหภูมิอากาศเข้าคอยล์ควรวัดอย่างน้อย 4 จุดทุกช่วง (ตารางที่ 14)');
      a=avgRows(rows);
    }else a={F1:v.F1,T1:v.T1,T2:v.T2,F2:v.F2,T3:v.T3,T4:v.T4,Tamb:v.Tamb,W1:v.W1};
    o=basic(a,v,R);if(!(v.gv>0))R.err.push('ค่ารับประกันต้องมากกว่า 0');if(!(v.dTFL>0))R.err.push('ΔT<sub>FL</sub> ต้องมากกว่า 0');
    if(v.gv>0){var rg={kwtr:[.3,2.5,'kW/TR'],eer:[4,35,'EER'],cop:[1.2,11,'COP']}[v.gk||'kwtr'];
      if(v.gv<rg[0]||v.gv>rg[1])R.err.push('ค่ารับประกัน '+v.gv+' อยู่นอกช่วงของ '+rg[2]+' ('+rg[0]+'–'+rg[1]+') ตรวจว่าเลือกชนิดค่ารับประกันตรงกับตัวเลข');}
    if(!R.err.length&&!(ok(o.E)&&ok(air?v.Tambr:v.ECWTr)&&ok(air?v.kT:v.kE)))R.err.push('ต้องมี '+(air?'T<sub>amb</sub>':'ECWT')+' ที่วัด ค่าอ้างอิง และความชันของปัจจัยแก้ค่า');
    if(R.err.length)return R;
    for(var k in o)R[k]=o[k];
    eff(R,a.W1/R.TR);eerMaxCheck(R,R);
    // รายช่วง: kW/TR, heat balance และสภาวะคงตัว (ตารางที่ 15)
    R.n=rows.length;R.s=NaN;
    if(rows.length){
      R.iv=rows.map(function(r){var q=heat(r.F1,prop((r.T1+r.T2)/2,v.fluid),r.T2-r.T1),x={TR:q/KW_TR,kwtr:r.W1/(q/KW_TR),E:air?r.Tamb:r.T3};
        if(!air)x.HB=hb(v.cool,q,r.W1,or(v.etaM,100),heat(r.F2,prop((r.T3+r.T4)/2),r.T4-r.T3))*100;return x;});
      R.s=sd(R.iv.map(function(x){return x.kwtr;}))/mean(R.iv.map(function(x){return x.kwtr;}))*100;
      var mTR=mean(R.iv.map(function(x){return x.TR;})),bad=function(f){return rows.filter(f).length;};
      var mE=mean(R.iv.map(function(x){return x.E;})),mF=mean(rows.map(function(r){return r.F1;})),mF2=air?1:mean(rows.map(function(r){return r.F2;}));
      R.steady=[['T1 ±0.3 °C จาก CHWS อ้างอิง',bad(function(r){return Math.abs(r.T1-v.CHWSr)>.3+1e-9;})],
        [(air?'T<sub>amb</sub>':'T3')+' ±0.5 °C จากค่าเฉลี่ย',R.iv.filter(function(x){return Math.abs(x.E-mE)>.5+1e-9;}).length],
        ['อัตราไหล ±5% ของค่าเฉลี่ย',bad(function(r){return Math.abs(r.F1/mF-1)>.05||(!air&&Math.abs(r.F2/mF2-1)>.05);})],
        ['ภาระ ±5% ของค่าเฉลี่ย',R.iv.filter(function(x){return Math.abs(x.TR/mTR-1)>.05;}).length]];
      R.steady.forEach(function(x){if(x[1])R.warn.push('สภาวะคงตัว: มี '+x[1]+' ช่วงที่หลุดเกณฑ์ '+x[0]+' ให้ตัดช่วงนั้นและขยายเวลาให้ครบ (ตารางที่ 15)');});
    }else if(ok(v.sMan)&&v.nMan>1){R.s=v.sMan;R.n=v.nMan;}
    // ข้อ 3.2.5: แก้สู่สภาวะอ้างอิง
    R.kE=(air?v.kT:v.kE)/100;R.kC=or(v.kC,0)/100;R.kQ=or(v.kQ,0)/100;R.Er=air?v.Tambr:v.ECWTr;R.dE=R.Er-R.E;R.dC=a.T1-v.CHWSr;
    R.kwC=R.kwtr*(1+R.kE*R.dE)*(1+R.kC*R.dC);R.TRc=R.TR*(1-R.kQ*R.dE);R.EERc=EER_TR/R.kwC;R.COPc=KW_TR/R.kwC;
    if(!ok(v.kQ))R.warn.push('ยังไม่ใส่ k<sub>cap</sub> จึงไม่ได้แก้ความสามารถทำความเย็นสู่สภาวะอ้างอิง ใช้ค่าจาก curve ของผู้ผลิต');
    if(R.kC===0&&Math.abs(R.dC)>.3+1e-9)R.warn.push('CHWS ต่างจากอ้างอิงเกิน 0.3 °C แต่ k<sub>CHWS</sub> เป็น 0 ให้ใส่ความชันจาก curve ของผู้ผลิต (ทั่วไป 1–2% ต่อ °C)');
    if(Math.abs(R.dE)>4)R.warn.push('ค่าแก้ '+(air?'T<sub>amb</sub>':'ECWT')+' เกิน ±4 °C อยู่นอกช่วงที่ความชันเชิงเส้นใช้ได้ ให้ใช้ curve ของเครื่องหรือทดสอบใหม่');
    else if(!air&&Math.abs(R.dE)>1)R.warn.push('ECWT เฉลี่ยห่างค่าอ้างอิงเกิน 1 °C (ตารางที่ 15)');
    // ข้อ 4.5: ความไม่แน่นอน
    var u=unc(v,R.dT,level);u.uC=rss([Math.abs(R.dE),R.kC?Math.abs(R.dC):0])*or(v.uk,0);u.uR=ok(R.s)&&R.n>1?2*R.s/Math.sqrt(R.n):0;
    R.u=u;R.U=rss([u.uF,u.uT,u.uW,u.uC,u.uR]);R.UQ=rss([u.uF,u.uT,u.uC,u.uR]);
    // ข้อ 4.5: ค่ายอมรับและกติกาตัดสิน
    var x=R.TR/v.cap,part=v.kind==='part';R.tol=v.tolOn==='n'?0:tol1(x,v.dTFL);R.part=part;
    var g=v.gk==='eer'?EER_TR/v.gv:v.gk==='cop'?KW_TR/v.gv:v.gv;R.gkw=g;R.dev=(R.kwC/g-1)*100;
    var inv=v.gk==='eer'||v.gk==='cop',val=v.gk==='eer'?R.EERc:v.gk==='cop'?R.COPc:R.kwC;R.inv=inv;R.val=val;
    if(v.rule==='b'){R.limE=v.gv;R.cmpE=inv?val*(1+R.U/100):val*(1-R.U/100);R.passE=inv?R.cmpE>=v.gv:R.cmpE<=v.gv;R.limQ=v.cap;R.cmpQ=R.TRc*(1+R.UQ/100);}
    else{R.limE=inv?v.gv/(1+R.tol):v.gv*(1+R.tol);R.cmpE=val;R.passE=inv?val>=R.limE:val<=R.limE;R.limQ=v.cap*(1-R.tol);R.cmpQ=R.TRc;}
    R.passQ=part?null:R.cmpQ>=R.limQ;R.hold=[];
    if(level===1)R.hold.push('โหมด A ต้องใช้เครื่องมือ Level 2 ทุกกรณี (ตารางที่ 17) ผลจาก Level 1 ใช้คัดกรองเท่านั้น');
    if(ok(v.Umax)&&R.U>v.Umax+1e-9)R.hold.push('U '+R.U.toFixed(1)+'% เกินค่าที่ตกลง '+v.Umax+'% ให้ปรับเครื่องมือแล้วทดสอบใหม่');
    if(!air&&!ok(R.HB))R.hold.push('ยังไม่มีอัตราไหลและอุณหภูมิน้ำหล่อเย็นครบ จึงยังไม่ได้ตรวจ heat balance ±5%');
    if(ok(R.HB)&&Math.abs(R.HB)>5)R.hold.push('heat balance '+R.HB.toFixed(1)+'% เกิน ±5% ให้หาสาเหตุและวัดซ้ำ');
    if(!part&&x<.9)R.hold.push('ภาระ '+R.load.toFixed(1)+'% ต่ำกว่า 90% ของพิกัด ห้ามขยายผลไปเป็นค่าภาระเต็ม ถ้าตกลงจุดทดสอบภาระบางส่วนไว้ให้เลือก "ภาระบางส่วนตามที่ตกลง" และใส่ค่ารับประกันของจุดนั้น');
    R.pass=R.passE&&R.passQ!==false;R.verdict=R.hold.length?'hold':R.pass?'pass':'fail';
    if(air)R.warn.push('เครื่องระบายความร้อนด้วยอากาศตรวจ heat balance ไม่ได้ ให้วัดอัตราไหลซ้ำด้วยเครื่องที่สองหรืออีกตำแหน่ง และจับคู่หัววัด (ตารางที่ 20)');
    // ข้อ 2.2 ตารางที่ 10: แปลงไปที่ ECWT 29.4 / Tamb 35 °C ก่อนเทียบ
    if(!part&&x>=.9){var k10=R.kwC*(1+R.kE*((air?35:29.4)-R.Er));R.g10=air?EER_TR/k10:k10;R.grade=air?grade('air',R.g10):v.comp==='sc'?grade('sc',R.g10):(v.comp==='cf'||v.comp==='vsd')&&v.cap>=300?grade('cf',R.g10):'';}
    if([v.iA,v.iB,v.iC,v.iD].every(function(z){return z>0;})){R.iplv=iplv(v.gk,v.iA,v.iB,v.iC,v.iD);R.tol2=tol2(v.dTFL);
      if(v.iG>0){R.iLim=inv?v.iG/(1+R.tol2):v.iG*(1+R.tol2);R.iPass=inv?R.iplv>=R.iLim:R.iplv<=R.iLim;}}
    finish(R,v,a.W1,R.TR,a,level);return R;}

  function finish(R,v,W,TR,a,level){
    R.aux=aux(v);if(R.aux.any){R.plant=(W+R.aux.all)/TR;R.plantX=(W+R.aux.all-R.aux.W2b)/TR;R.auxShare=R.aux.all/(W+R.aux.all)*100;}
    if(!R.air)R.ct=tower(v,R.E,a.T4);
    if(level===2)R.cir=circuit(v,{T1:ok(v.rT1)?v.rT1:a.T1,T4:ok(v.rT4)?v.rT4:a.T4,COP:v.rTR>0&&v.rW1>0?v.rTR*KW_TR/v.rW1:R.COP},R);
    if(ok(v.lds)&&Math.abs(v.lds-R.load)>10)R.warn.push('% ภาระจากหน้าจอเครื่องต่างจากที่คำนวณเกิน 10 จุด (ข้อ 3.5) ตรวจมาตรวัดอัตราไหลและอุณหภูมิ');
    R.ghg=ghg(v,W+(R.aux.any?R.aux.all:0),TR,R);}

  function calcB(v,level){
    var R={err:[],warn:[],mode:'B',level:level},air=v.cool==='air',a,rows=null,o,dt=1;
    if(v.srcB==='hour'){
      var raw=(level===1?v.hr1:v.hr2)||[];dt=or(v.dtm,1);if(!(dt>0)){R.err.push('ช่วงเวลาต่อแถวต้องมากกว่า 0');return R;}
      rows=rowsClean(raw,['F1','T1','T2','T3','W1'],R);var n0=rows.length;
      rows=rows.filter(function(r){return r.F1>0&&r.W1>0&&r.T2-r.T1>=1;});R.cut=n0-rows.length;     // ข้อ 3.4 กรองข้อมูล
      if(R.cut)R.warn.push('ตัด '+R.cut+' แถวที่อัตราไหลหรือกำลังไฟฟ้าเป็นศูนย์ หรือ ΔT ต่ำกว่า 1 °C (ข้อ 3.4)');
      if(!rows.length){R.err.push('ไม่มีแถวที่ใช้คำนวณได้ ต้องมี F1 T1 T2 T3 (หรือ T<sub>amb</sub>) และ W1 ครบ และ T2 สูงกว่า T1 อย่างน้อย 1 °C');return R;}
      if(sum(rows.map(function(){return dt;}))<24)R.warn.push('ข้อมูลน้อยกว่า 24 ชม. โหมด B ควรเก็บอย่างน้อย 24 ชม. ทั้งสองฤดู');
      a=avgRows(rows);if(air){a.Tamb=a.T3;a.T3=NaN;a.T4=NaN;a.F2=NaN;}
    }else a={F1:v.F1,T1:v.T1,T2:v.T2,F2:v.F2,T3:v.T3,T4:v.T4,Tamb:v.Tamb,W1:v.W1};
    o=basic(a,v,R);if(R.err.length)return R;for(var k in o)R[k]=o[k];
    if(v.kwRef>0&&(v.kwRef<.3||v.kwRef>2.5)){R.err.push('kW/TR อ้างอิง '+v.kwRef+' อยู่นอกช่วง 0.3–2.5 ตรวจหน่วยและจุดทศนิยม');return R;}
    var pts=rows?rows.map(function(r){var TR=heat(r.F1,o.pe,r.T2-r.T1)/KW_TR;return {t:r.t,TR:TR,W:r.W1,E:r.T3,load:TR/v.cap*100};}):[{TR:o.TR,W:a.W1,E:o.E,load:o.load}];
    R.pts=pts;R.h=pts.length*dt;R.TRh=sum(pts.map(function(p){return p.TR*dt;}));R.kWh=sum(pts.map(function(p){return p.W*dt;}));
    R.TR=R.TRh/R.h;R.W=R.kWh/R.h;R.load=R.TR/v.cap*100;R.Qe=R.TR*KW_TR;
    eff(R,R.kWh/R.TRh);eerMaxCheck(R,R);                                     // ข้อ 3.4: kW/TR รายคาบ = ΣkWh ÷ ΣTR-h
    R.simple=mean(pts.map(function(p){return p.W/p.TR;}));R.Ew=sum(pts.map(function(p){return p.E*p.TR;}))/sum(pts.map(function(p){return p.TR;}));
    if(ok(R.HB)&&Math.abs(R.HB)>10)R.warn.push('heat balance '+R.HB.toFixed(1)+'% เกิน ±10% ห้ามจัดอันดับเครื่องรายตัวจนกว่าจะทวนสอบมาตรวัด (ข้อ 3.5)');
    var u=unc(v,R.dT,level);R.u=u;R.U=rss([u.uF,u.uT,u.uW]);
    if(R.dT<4&&level===1)R.warn.push('ΔT '+R.dT.toFixed(2)+' °C ต่ำกว่า 4 °C ต้องใช้เครื่องมือ Level 2 (ตารางที่ 17)');
    if(R.dT<3)R.warn.push('ΔT ต่ำกว่า 3 °C ความไม่แน่นอนจาก ΔT เพียงตัวเดียวเท่ากับ ±'+u.uT.toFixed(1)+'% ต้องรายงาน U ทุกครั้ง');
    finish(R,v,R.W,R.TR,a,level);
    // ข้อ 4.4: ค่าคาดหวัง แบ่ง bin ละ 10% (ตารางที่ 19)
    R.kE=(air?v.kT:v.kE)/100;R.kC=or(v.kC,0)/100;R.Er=air?v.Tambr:v.ECWTr;
    var by={};pts.forEach(function(p){var b=Math.min(10,Math.floor(p.load/10));(by[b]=by[b]||[]).push(p);});
    R.bins=Object.keys(by).map(Number).sort(function(x,y){return x-y;}).map(function(b){var q=by[b],h=q.length*dt,z={lo:b*10,hi:b*10+10,h:h};
      z.TRh=sum(q.map(function(p){return p.TR;}))*dt;z.kWh=sum(q.map(function(p){return p.W;}))*dt;z.kw=z.kWh/z.TRh;z.load=z.TRh/h/v.cap*100;z.E=mean(q.map(function(p){return p.E;}));
      if(R.aux.any)z.plant=(z.kWh+R.aux.all*h)/z.TRh;
      if(v.kwRef>0){z.f=fPL(v.comp,z.load,v.curve);z.exp=expect(v.kwRef,z.f,R.kE,R.Er,z.E,R.kC,v.CHWSr,a.T1);z.d=(z.kw/z.exp-1)*100;}return z;});
    if(v.kwRef>0){
      R.exp=sum(R.bins.map(function(z){return z.exp*z.TRh;}))/R.TRh;
      if(!ok(R.exp))R.warn.push('หาค่าคาดหวังไม่ได้ เพราะ curve ของเครื่องไม่ครอบคลุมภาระต่ำสุดที่วัด เพิ่มจุดภาระต่ำในตาราง curve');
      else{R.DE=v.kwRef*R.kE*(R.Ew-R.Er);R.DL=R.exp-v.kwRef-R.DE;R.DC=R.kwtr-R.exp;R.DCp=R.DC/R.exp*100;
        R.Ud=rss([R.U,or(v.bU,0)]);R.sig=Math.abs(R.DCp)>R.Ud;
        if(R.bins.some(function(z){return Math.abs(R.Er-z.E)>4;}))R.warn.push((air?'T<sub>amb</sub>':'ECWT')+' บางช่วงต่างจากอ้างอิงเกิน 4 °C อยู่นอกช่วงของปัจจัยแก้ค่า ให้ใช้ curve ของเครื่อง (ข้อ 2.3)');
        if(R.kC===0&&Math.abs(a.T1-v.CHWSr)>.3+1e-9)R.warn.push('CHWS ต่างจากอ้างอิงเกิน 0.3 °C แต่ k<sub>CHWS</sub> เป็น 0 ให้ใส่ความชันจาก curve ของผู้ผลิต (ทั่วไป 1–2% ต่อ °C)');
        if(R.bins.some(function(z){return z.load<(v.comp==='cf'?25:20);})&&v.comp!=='ot')R.warn.push('มีช่วงภาระต่ำกว่าขอบเขตของตัวคูณ f<sub>PL</sub> ใช้ผลได้เชิงคุณภาพเท่านั้น');}}
    // ข้อ 1.5: ΔT และอัตราไหลจำเพาะ
    R.sp=a.F1/R.TR;R.sp0=v.dTFL>0?KW_TR/(o.pe.rho*o.pe.cp*v.dTFL):NaN;
    if([v.bTR,v.bF1,v.bdT].every(function(z){return z>0;}))R.dTx=v.bdT*R.TR/v.bTR*v.bF1/a.F1;
    if(ok(v.dTFL)&&v.sys!=='3w'&&R.dT<.8*v.dTFL&&(v.sys==='vp'))R.warn.push('ΔT ต่ำกว่าค่าออกแบบมากในระบบปฐมภูมิไหลแปรผัน เป็นอาการผิดปกติ ตรวจวาล์ว bypass และ coil (ตารางที่ 8)');
    // ข้อ 4.4: approach อ้างอิงที่ความร้อนระบายเดียวกัน และผลของคราบ
    var c=R.cir;
    if(c&&c.any){
      var mTR=v.rTR>0?v.rTR:R.TR,mW=v.rW1>0?v.rW1:R.W;c.TR=mTR;c.Qm=mTR*KW_TR+mW;
      if(mTR/v.cap<.5)R.warn.push('ควรวัดวงจรสารทำความเย็นที่ภาระมากกว่า 50% (ข้อ 3.4)');
      if(v.bTR>0&&v.bW1>0){c.Qb=v.bTR*KW_TR+v.bW1;
        if(ok(c.appC)&&v.bAc>0){c.refC=v.bAc*c.Qm/c.Qb;c.exC=c.appC-c.refC;c.exA=c.exC*(R.Qe+R.W)/c.Qm;
          if(ok(R.exp)&&c.exA>0){c.foul=c.exA*.023*R.exp;c.share=R.DC>0?c.foul/R.DC*100:NaN;}
          if(c.exC>2)R.warn.push('approach condenser เกินค่าอ้างอิงที่ภาระเดียวกันมากกว่า 2 °C ให้ล้างท่อและตรวจการปรับสภาพน้ำ');}
        if(ok(c.appE)&&v.bAe>0){c.refE=v.bAe*mTR/v.bTR;c.exE=c.appE-c.refE;}}}
    // ข้อ 4ก.2: ถ้าเปลี่ยนเป็นไหลแปรผัน W2a × (min)^2.5 และพัดลม W4 เต็มพิกัด × (n/n0)^2.5
    if(R.aux.any&&v.W2a>0&&v.vMin>0&&v.vFan>0&&v.W4d>0){
      var w={W2a:v.W2a*Math.pow(Math.min(100,v.vMin)/100,EXP),W4:v.W4d*Math.pow(Math.min(100,v.vFan)/100,EXP)};
      w.kW=R.W+w.W2a+R.aux.W2b+or(v.W3,0)+w.W4;w.plant=w.kW/R.TR;w.cut=(1-w.plant/R.plant)*100;
      if(v.hrs>0){w.save=(R.W+R.aux.all-w.kW)*v.hrs;w.gC=w.save*R.ghg.EFc/1000;w.gT=w.save*R.ghg.EFt/1000;}R.vf=w;}
    return R;}

  // ข้อ 4ก.4: plant หลายเครื่อง ปฐมภูมิ-ทุติยภูมิ — แก้ ΔT ลำดับเครื่อง และ VFD
  function calcP(v,level){
    var R={err:[],warn:[],mode:'P',level:level};
    if(!(v.pTR>0&&v.cap>0&&v.kwRef>0&&v.pdT1>0&&v.pdT2>0&&v.pF>0&&v.pFs>0))R.err.push('ภาระ พิกัดต่อเครื่อง kW/TR อ้างอิง ΔT และอัตราไหลของปั๊มต้องมากกว่า 0');
    if(v.kwRef>0&&(v.kwRef<.3||v.kwRef>2.5))R.err.push('kW/TR อ้างอิง '+v.kwRef+' อยู่นอกช่วง 0.3–2.5 ตรวจหน่วยและจุดทศนิยม');
    if(!(v.pN1>=1&&v.pN2>=1&&v.pN1%1===0&&v.pN2%1===0))R.err.push('จำนวนเครื่องต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป');
    if(R.err.length)return R;
    var air=v.cool==='air',kE=(air?v.kT:v.kE)/100,Er=air?v.Tambr:v.ECWTr,E=or(v.pE,Er),p=prop(9.5,v.fluid);R.p=p;   // สมบัติที่ 9.5 °C ตามตัวอย่างในข้อ 4ก.4
    function sc(name,n,dT,vfd){var z={name:name,n:n,dT:dT};z.load=v.pTR/(n*v.cap)*100;z.f=fPL(v.comp,z.load,v.curve);z.kw=expect(v.kwRef,z.f,kE,Er,E,0,0,0);
      z.F=v.pTR*KW_TR/(p.rho*p.cp*dT);z.W1=z.kw*v.pTR;z.ratio=vfd?Math.min(1,Math.max(v.pMin/100,z.F/(n*v.pF))):1;
      z.W2a=n*v.pWp*Math.pow(z.ratio,EXP);z.W2b=v.pWs*Math.pow(z.F/v.pFs,EXP);z.W3=n*or(v.pW3,0);z.W4=n*or(v.pW4,0)*(vfd?Math.pow(Math.min(100,v.pFan)/100,EXP):1);
      z.sum=z.W1+z.W2a+z.W2b+z.W3+z.W4;z.plant=z.sum/v.pTR;z.plantX=(z.sum-z.W2b)/v.pTR;return z;}
    R.sc=[sc('ปัจจุบัน',v.pN1,v.pdT1,false),sc('แก้ ΔT และลำดับเครื่อง',v.pN2,v.pdT2,false),sc('เพิ่ม VFD ปั๊มปฐมภูมิและพัดลมหอ',v.pN2,v.pdT2,true)];
    R.sc.forEach(function(z){
      if(z.load>100)R.err.push('กรณี "'+z.name+'": '+z.n+' เครื่องรับภาระ '+v.pTR+' TR ไม่พอ (ภาระ '+z.load.toFixed(0)+'% ต่อเครื่อง) ให้เพิ่มจำนวนเครื่อง');
      else if(z.F>z.n*v.pF*1.0001)R.warn.push('กรณี "'+z.name+'": น้ำทุติยภูมิ '+z.F.toFixed(1)+' L/s เกินที่ปั๊มปฐมภูมิ '+z.n+' เครื่องจ่ายได้ ('+(z.n*v.pF)+' L/s) น้ำกลับจะผสมกับน้ำจ่ายผ่านท่อเชื่อม');
      if(z.F>1.5*v.pFs)R.err.push('กรณี "'+z.name+'": น้ำทุติยภูมิ '+z.F.toFixed(0)+' L/s เกินพิกัดปั๊มทุติยภูมิมาก ตรวจหน่วยของอัตราไหลและ ΔT');
      if(v.comp!=='ot'&&z.load<(v.comp==='cf'?25:20))R.warn.push('กรณี "'+z.name+'": ภาระ '+z.load.toFixed(0)+'% ต่อเครื่อง ต่ำกว่าขอบเขตของตัวคูณ f<sub>PL</sub> ใช้ผลได้เชิงคุณภาพเท่านั้น');
      if(z.F>v.pFs)R.warn.push('กรณี "'+z.name+'": น้ำทุติยภูมิเกินพิกัดของปั๊มทุติยภูมิ');
      if(!ok(z.f))R.err.push('curve ของเครื่องไม่ครอบคลุมภาระ '+z.load.toFixed(0)+'% เพิ่มจุดภาระต่ำในตาราง curve');});
    if(R.err.length)return R;
    if(v.pdT1<4)R.warn.push('ΔT ต่ำกว่า 4 °C ค่าที่ใช้พิสูจน์ผลประหยัดต้องวัดด้วยเครื่องมือ Level 2 (ตารางที่ 17)');
    if(v.pdT1<.8*v.pdT2)R.warn.push('ต้องแก้ ΔT ก่อนจึงหยุดเครื่องได้ ถ้าหยุดขณะ ΔT ยังต่ำ น้ำกลับจะไหลผ่านท่อเชื่อมไปผสมกับน้ำจ่าย (ข้อ 4ก.4)');
    var s=R.sc;R.ghg=ghg(v,s[0].sum,v.pTR,R);
    if(v.hrs>0){R.sv1=(s[0].sum-s[1].sum)*v.hrs/1000;R.sv2=(s[1].sum-s[2].sum)*v.hrs/1000;R.sv=R.sv1+R.sv2;R.gC=R.sv*R.ghg.EFc;R.gT=R.sv*R.ghg.EFt;}
    return R;}

  function calc(v,mode,level){return mode==='A'?calcA(v,level):v.srcB==='plant'?calcP(v,level):calcB(v,level);}

  /* ── ข้อมูลตัวอย่างจากคู่มือ (ข้อมูลสมมุติเพื่อการสอน) ── */
  function tab(keys,txt){return txt.trim().split('\n').map(function(l){var c=l.trim().split(/\s+/),o={};keys.forEach(function(k,i){if(k!=='-')o[k]=k==='t'?c[i]:+c[i];});return o;});}
  var A1=tab(['-','F1','T1','T2','F2','T3','T4','W1'],   // ตารางที่ 28
   '09:00 74.6 6.74 12.28 94.0 28.51 33.84 299.5\n09:15 75.0 6.70 12.19 93.2 28.56 33.78 295.8\n09:30 75.4 6.65 12.19 93.3 28.75 33.82 299.9\n09:45 75.1 6.61 12.21 94.0 28.48 33.89 297.3\n10:00 74.6 6.76 12.16 94.7 28.59 33.77 297.2\n10:15 75.0 6.64 12.14 94.6 28.52 33.83 296.5\n10:30 75.6 6.78 12.31 94.4 28.62 33.82 296.1\n10:45 75.0 6.77 12.18 94.7 28.72 33.72 297.3\n11:00 74.9 6.68 12.37 93.8 28.46 33.63 299.1\n11:15 75.6 6.70 12.25 94.1 28.67 33.67 298.5\n11:30 75.1 6.72 12.17 93.5 28.55 33.88 297.2\n11:45 75.1 6.66 12.15 93.3 28.69 33.83 297.4\n12:00 75.2 6.74 12.35 94.7 28.57 33.90 300.3\n12:15 75.1 6.78 12.25 93.8 28.52 33.86 296.3\n12:30 74.5 6.76 12.32 94.0 28.70 33.62 296.8\n12:45 74.7 6.68 12.17 93.3 28.55 33.87 300.4');
  var B1=tab(['t','F1','T1','T2','F2','T3','T4','W1'],   // ตารางที่ 51
   '00:00 74.7 7.04 8.73 94.6 26.2 27.81 115.6\n01:00 74.7 6.95 8.59 93.6 26.0 27.65 113.7\n02:00 74.7 7.03 8.61 94.4 25.9 27.51 109.6\n03:00 74.1 7.00 8.60 94.3 25.8 27.35 110.8\n04:00 74.3 7.05 8.75 94.3 25.8 27.50 114.2\n05:00 74.2 6.98 8.97 94.1 26.0 27.90 129.6\n06:00 74.9 7.05 9.53 94.5 26.4 28.71 155.9\n07:00 74.1 7.02 9.98 94.4 26.8 29.74 182.2\n08:00 74.9 6.97 10.18 94.5 27.3 30.29 200.4\n09:00 74.5 6.96 10.36 94.0 27.7 31.03 210.5\n10:00 75.0 6.96 10.45 94.6 28.0 31.45 220.8\n11:00 74.5 6.97 10.54 93.7 28.2 31.71 226.0\n12:00 74.6 6.99 10.50 93.9 28.3 31.70 223.7\n13:00 74.8 6.97 10.41 94.1 28.3 31.62 217.2\n14:00 74.9 6.97 10.35 93.5 28.2 31.49 213.9\n15:00 74.3 6.99 10.28 93.4 28.0 31.33 207.2\n16:00 74.7 7.04 10.09 94.1 27.8 30.73 192.2\n17:00 74.4 6.97 9.75 93.8 27.5 30.15 174.6\n18:00 74.9 7.04 9.47 93.4 27.2 29.54 157.5\n19:00 74.5 7.02 9.24 94.2 27.0 29.23 145.0\n20:00 74.3 6.99 9.03 93.8 26.8 28.83 136.0\n21:00 74.4 6.94 8.87 93.5 26.6 28.54 129.2\n22:00 74.8 7.00 8.80 93.7 26.4 28.17 123.6\n23:00 74.2 6.95 8.71 93.5 26.3 28.09 120.4');
  var A2=tab(['-','F1','T1','T2','W1','a1','a2','a3','a4'],   // ตารางที่ 52
   '0-5 22.9 7.09 12.59 185.8 33.0 33.3 33.3 33.5\n5-10 22.9 7.11 12.55 187.1 33.1 33.3 33.2 33.3\n10-15 22.9 7.11 12.60 186.9 32.8 33.1 33.2 33.2\n15-20 22.9 7.14 12.58 186.0 33.2 33.4 33.6 33.6\n20-25 22.8 7.08 12.64 185.9 33.0 33.2 33.1 33.4\n25-30 22.8 7.09 12.60 185.9 33.2 33.4 33.3 33.6\n30-35 23.0 7.14 12.61 186.6 33.0 33.3 33.3 33.4\n35-40 22.8 7.08 12.64 185.1 32.7 33.1 33.3 33.3\n40-45 22.7 7.11 12.58 185.7 32.9 33.1 33.1 33.2\n45-50 23.0 7.12 12.62 186.9 32.9 33.4 33.4 33.5\n50-55 22.9 7.13 12.55 186.4 32.8 32.9 33.2 33.2\n55-60 22.9 7.12 12.60 187.3 32.9 33.1 33.4 33.4');
  var SAMPLES=[
    {id:'A1',name:'ตัวอย่าง A1 · ตรวจรับ 500 TR',mode:'A',level:2,values:{cool:'wh',comp:'cf',ref:'R-134a',cap:500,dTFL:5.5,srcA:'rows',rowsW:A1,F1:75.0,T1:6.71,T2:12.23,F2:94.0,T3:28.59,T4:33.80,W1:297.9,
      gk:'kwtr',gv:.620,ECWTr:29.4,CHWSr:6.7,kE:2.3,kC:0,kQ:.5,uk:.5,uF2:1.0,uT2:.10,uW2:.5,Umax:3,Pe:3.52,Pc:8.94,Tsuc:6.2,Tliq:33.0,W2a:45,W3:55,W4:30}},
    {id:'B1',name:'ตัวอย่าง B1 · ใช้งานจริง ภาระ 45%',mode:'B',level:2,values:{cool:'wh',comp:'cf',ref:'R-134a',cap:500,dTFL:5.5,srcB:'hour',hr1:B1.map(function(r){return {t:r.t,F1:r.F1,T1:r.T1,T2:r.T2,T3:r.T3,T4:r.T4,W1:r.W1};}),hr2:B1,F1:74.6,T1:6.99,T2:9.53,F2:94.0,T3:27.02,T4:29.50,W1:163.7,
      kwRef:.614,ECWTr:29.4,CHWSr:6.7,kE:2.3,kC:0,sys:'3w',uF2:2.0,uT2:.10,uW2:.5,W2a:45,W3:55,W4:24,Pc:9.35,Tes:5.9,rTR:317.3,rW1:226.0,rT1:6.97,rT4:31.71,
      bTR:493.9,bW1:297.9,bF1:75.0,bdT:5.52,bAc:1.5,bAe:1.5,bU:2.3,vMin:60,vFan:70,W4d:30}},
    {id:'A2',name:'ตัวอย่าง A2 · ตรวจรับระบายความร้อนด้วยอากาศ',mode:'A',level:2,values:{cool:'air',comp:'sc',ref:'R-134a',cap:150,dTFL:5.5,srcA:'rows',rowsA:A2,F1:22.9,T1:7.11,T2:12.60,Tamb:33.2,W1:186.3,
      gk:'eer',gv:9.8,Tambr:35,CHWSr:7.1,kT:3.0,kC:0,kQ:.8,uk:.5,uF2:2.0,uT2:.10,uW2:.5,Umax:3}},
    {id:'B2',name:'ตัวอย่าง B2 · plant 3 × 500 TR',mode:'B',level:2,values:{cool:'wh',comp:'cf',ref:'R-134a',cap:500,srcB:'plant',kwRef:.614,ECWTr:29.4,kE:2.3,pTR:560,hrs:6000,pN1:3,pN2:2,pdT1:3.1,pdT2:5.5,pF:75,pWp:45,pFs:225,pWs:78,pW3:55,pW4:30,pMin:60,pFan:70,rAdd:20,rRec:0,ar:'ar5'}}];

  return {calc:calc,prop:prop,heat:heat,tsat:tsat,fPL:fPL,expect:expect,tol1:tol1,tol2:tol2,iplv:iplv,uInst:uInst,rss:rss,grade:grade,GWP:GWP,WATER:WATER,GLY:GLY,SAMPLES:SAMPLES,KW_TR:KW_TR,_ver:'TE_PERF_CHL r1-2569'};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TE_PERF_CHL;
