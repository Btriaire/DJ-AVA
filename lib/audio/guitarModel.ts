// Guitars by physical model: two polarisations of a string (extended Karplus-Strong), the place of the pick and of the pickup, the box, the amplifier. One note every three keys, made before playing.
export type GuitarId = "strat"|"tele"|"lespaul"|"gretsch"|"es335"|"ricken"|"jazzmaster"|"dread"|"jumbo"|"nylon"|"twelve"|"resonator"|"pbass"|"jbass"|"stingray"|"upright";
export type Amp = "di"|"clean"|"crunch"|"lead"|"tremolo"|"chorus80";
export interface GuitarSpec { id: GuitarId; name: string; maker: string; kind: "electric"|"acoustic"|"bass"; low: number; high: number; pickups: { name: string; pos: number }[]; bright: number; sustain: number; body?: [hz: number, q: number, gain: number][]; wood: number }
export const GUITARS: readonly GuitarSpec[] = [
  { id:"strat", name:"Stratocaster", maker:"Fender", kind:"electric", low:40, high:86, pickups:[{name:"Neck",pos:0.23},{name:"Middle",pos:0.16},{name:"Bridge",pos:0.07}], bright:0.85, sustain:0.75, wood:0.40 },
  { id:"tele", name:"Telecaster", maker:"Fender", kind:"electric", low:40, high:86, pickups:[{name:"Neck",pos:0.24},{name:"Bridge",pos:0.06}], bright:0.80, sustain:0.80, wood:0.50 },
  { id:"lespaul", name:"Les Paul Standard", maker:"Gibson", kind:"electric", low:40, high:86, pickups:[{name:"Neck",pos:0.22},{name:"Bridge",pos:0.07}], bright:0.55, sustain:1.05, wood:0.90 },
  { id:"gretsch", name:"6120 Chet Atkins", maker:"Gretsch", kind:"electric", low:40, high:86, pickups:[{name:"Neck",pos:0.23},{name:"Bridge",pos:0.07}], bright:0.70, sustain:0.85, wood:0.60 },
  { id:"es335", name:"ES-335", maker:"Gibson", kind:"electric", low:40, high:86, pickups:[{name:"Neck",pos:0.22},{name:"Bridge",pos:0.07}], bright:0.60, sustain:0.95, wood:0.70 },
  { id:"ricken", name:"360", maker:"Rickenbacker", kind:"electric", low:40, high:86, pickups:[{name:"Neck",pos:0.22},{name:"Bridge",pos:0.08}], bright:0.90, sustain:0.80, wood:0.35 },
  { id:"jazzmaster", name:"Jazzmaster", maker:"Fender", kind:"electric", low:40, high:86, pickups:[{name:"Neck",pos:0.23},{name:"Bridge",pos:0.07}], bright:0.75, sustain:0.80, wood:0.45 },
  { id:"dread", name:"D-28", maker:"Martin", kind:"acoustic", low:40, high:86, pickups:[{name:"Micro",pos:0}], bright:0.65, sustain:0.90, wood:0.80, body:[[100,4,0.50],[190,5,0.40],[280,5,0.30],[390,5,0.25],[520,6,0.20],[750,6,0.15],[1100,7,0.10]] },
  { id:"jumbo", name:"J-200", maker:"Gibson", kind:"acoustic", low:40, high:86, pickups:[{name:"Micro",pos:0}], bright:0.60, sustain:1.00, wood:0.85, body:[[95,4,0.55],[180,5,0.45],[270,5,0.35],[380,5,0.30],[510,6,0.22],[730,6,0.16],[1050,7,0.10]] },
  { id:"nylon", name:"Classique cordes nylon", maker:"Ramírez", kind:"acoustic", low:40, high:86, pickups:[{name:"Micro",pos:0}], bright:0.45, sustain:0.75, wood:0.60, body:[[105,4,0.45],[200,5,0.40],[290,5,0.30],[400,5,0.25],[540,6,0.20],[780,6,0.14],[1200,7,0.08]] },
  { id:"twelve", name:"Douze cordes 330", maker:"Rickenbacker", kind:"electric", low:40, high:86, pickups:[{name:"Neck",pos:0.22},{name:"Bridge",pos:0.08}], bright:0.85, sustain:0.85, wood:0.35 },
  { id:"resonator", name:"Résonateur", maker:"National", kind:"acoustic", low:40, high:86, pickups:[{name:"Micro",pos:0}], bright:0.70, sustain:0.90, wood:0.50, body:[[100,4,0.40],[190,5,0.30],[280,5,0.30],[390,5,0.25],[900,12,0.50],[1400,14,0.40],[2100,16,0.30],[3000,18,0.20]] },
  { id:"pbass", name:"Precision Bass", maker:"Fender", kind:"bass", low:28, high:60, pickups:[{name:"Split",pos:0.12}], bright:0.55, sustain:1.20, wood:0.70 },
  { id:"jbass", name:"Jazz Bass", maker:"Fender", kind:"bass", low:28, high:60, pickups:[{name:"Neck",pos:0.23},{name:"Bridge",pos:0.08}], bright:0.70, sustain:1.15, wood:0.65 },
  { id:"stingray", name:"StingRay", maker:"Music Man", kind:"bass", low:28, high:60, pickups:[{name:"Humbucker",pos:0.10}], bright:0.65, sustain:1.10, wood:0.75 },
  { id:"upright", name:"Contrebasse", maker:"Atelier", kind:"bass", low:28, high:62, pickups:[{name:"Micro",pos:0}], bright:0.40, sustain:1.30, wood:0.90, body:[[100,4,0.50],[180,5,0.40],[280,5,0.30],[420,5,0.25],[600,6,0.20],[900,6,0.15]] }
];
function clamp(v:number,a:number,b:number):number { return v<a?a:v>b?b:v; }
function rng(s:number):()=>number { let x=(s>>>0)||1; return ()=>{ x^=x<<13; x^=x>>>17; x^=x<<5; return ((x>>>0)/4294967296)*2-1; }; }
function apDelay(a:number,w:number):number { const c=Math.cos(w), s=Math.sin(w); return -(Math.atan2(-s,a+c)-Math.atan2(-a*s,1+a*c))/w; }
function addRes(y:Float32Array,x:Float32Array,hz:number,q:number,gn:number,sr:number):void { const w=2*Math.PI*hz/sr, al=1/(2*q), a0=1+al, b0=al/a0, b2=-al/a0, a1=-2*Math.cos(w)/a0, a2=(1-al)/a0; let x1=0,x2=0,y1=0,y2=0; for(let i=0;i<x.length;i++){ const v=x[i], o=b0*v+b2*x2-a1*y1-a2*y2; x2=x1; x1=v; y2=y1; y1=o; y[i]+=gn*o; } }
function bq(x:Float32Array,sr:number,f0:number,q:number,gain:number,type:number):Float32Array<ArrayBuffer> { const w=2*Math.PI*f0/sr, c=Math.cos(w), s=Math.sin(w), al=s/(2*q); let b0=0,b1=0,b2=0,a0=1+al,a1=-2*c,a2=1-al; if(type===0){b0=(1+c)/2;b1=-(1+c);b2=(1+c)/2;} else if(type===1){b0=(1-c)/2;b1=1-c;b2=(1-c)/2;} else {const A=Math.pow(10,gain/40); b0=1+al*A;b1=-2*c;b2=1-al*A;a0=1+al/A;a1=-2*c;a2=1-al/A;} b0/=a0;b1/=a0;b2/=a0;a1/=a0;a2/=a0; const y=new Float32Array(x.length); let x1=0,x2=0,y1=0,y2=0; for(let i=0;i<x.length;i++){const v=x[i], o=b0*v+b1*x1+b2*x2-a1*y1-a2*y2; x2=x1;x1=v;y2=y1;y1=o;y[i]=o;} return y; }
function voice(g:GuitarSpec,midi:number,o:{pickup:number;pick:number;mute:number;hard:number},sr:number,sec:number,seed:number,cents:number,t60f:number):Float32Array {
  const N=Math.max(1,Math.floor(sec*sr)), f=440*Math.pow(2,(midi-69+cents/100)/12), P=sr/f, w=2*Math.PI*f/sr, nrm=clamp((midi-g.low)/(g.high-g.low),0,1), mu=clamp(o.mute,0,1), hd=(g.id==="nylon"||g.id==="upright"?0.5:1)*o.hard;
  // the loop loses a little of everything (T60) and more of the high partials (THF), whatever the length of the string
  const T60=Math.max(0.05,g.sustain*(12-8.5*nrm)*t60f/(1+20*mu)), THF=Math.min(T60*0.9,(0.35+1.5*g.bright)*(1-0.55*nrm)*(0.6+0.4*hd)/(1+9*mu));
  const fc=1800+2600*g.bright, b=Math.exp(-2*Math.PI*fc/sr), sl=Math.min(0.85,1-Math.pow(10,-3*P/sr*(1/THF-1/T60)));
  const dr=1-b*Math.cos(w), di=b*Math.sin(w), dd=dr*dr+di*di, hr=1-sl+sl*(1-b)*dr/dd, hi=-sl*(1-b)*di/dd, lpPh=-Math.atan2(hi,hr)/w, stA:number[]=[];
  if(g.kind==="bass"||nrm<0.25) stA.push(0.12*(1-nrm)+0.02); if(g.kind==="bass"&&nrm<0.5) stA.push(0.06);
  let stDelay=0; for(const a of stA) stDelay+=apDelay(a,w);
  const rem=P-lpPh-stDelay, D=Math.max(2,Math.floor(rem)), d=clamp(rem-D,0,0.999), af=(1-d)/(1+d), L=D+2;
  const ex=new Float32Array(D), rnd=rng(seed), bn=Math.exp(-2*Math.PI*(300+9000*hd)/sr); let ns=0;
  for(let i=0;i<D;i++){ ns=(1-bn)*rnd()+bn*ns; ex[i]=ns; }
  ex[0]+=0.6*hd+0.15; const k=Math.max(1,Math.min(D-1,Math.round(o.pick*D))); if(D>2) for(let i=D-1;i>=k;i--) ex[i]-=ex[i-k];
  let mx=0; for(let i=0;i<D;i++) mx=Math.max(mx,Math.abs(ex[i])); if(mx>0) for(let i=0;i<D;i++) ex[i]/=mx;
  const gain=Math.min(0.99999,Math.pow(10,-3*P/(sr*T60))/Math.hypot(hr,hi));
  const buf=new Float32Array(L), out=new Float32Array(N); buf.set(ex,0); let wp=D, lpS=0, apX=0, apY=0; const sx=new Float32Array(stA.length), sy=new Float32Array(stA.length);
  for(let n=0;n<N;n++){ const r=(wp-D+L)%L, x=buf[r]; out[n]=x; lpS=(1-b)*x+b*lpS; const y=x-sl*(x-lpS); let z=af*y+apX-af*apY; apX=y; apY=z; for(let j=0;j<stA.length;j++){const a=stA[j], t=a*z+sx[j]-a*sy[j]; sx[j]=z; sy[j]=t; z=t;} buf[wp]=z*gain; wp=(wp+1)%L; }
  return out;
}
function color(g:GuitarSpec,x:Float32Array,midi:number,o:{pickup:number;pick:number;mute:number;hard:number},sr:number):Float32Array<ArrayBuffer> {
  const n=x.length, y=new Float32Array(n), f=440*Math.pow(2,(midi-69)/12), P=sr/f, idx=clamp(Math.round(o.pickup),0,g.pickups.length-1), pos=g.pickups.length?g.pickups[idx].pos:0;
  if(g.body){ for(let i=0;i<n;i++) y[i]=0.7*x[i]; const rnd=rng(1234+midi); for(let i=0;i<Math.min(n,200);i++) y[i]+=rnd()*0.08*(1-i/200)*(g.id==="nylon"||g.id==="upright"?0.5:1); for(const [hz,q,gn] of g.body) addRes(y,x,hz,q,gn,sr); if(g.id==="resonator") for(const hz of [900,1400,2100,3000]) addRes(y,x,hz,18,0.25,sr); return y; }
  const d=Math.round(pos*P); if(d>0) for(let i=0;i<n;i++) y[i]=x[i]-(i>=d?x[i-d]:0); else y.set(x);
  const fc=Math.min(sr*0.45,2500+2500*g.bright*(0.7+0.3*o.hard)), b=Math.exp(-2*Math.PI*fc/sr); let s=0; for(let i=0;i<n;i++){ s=(1-b)*y[i]+b*s; y[i]=s; } return y;
}
export function pluck(g:GuitarSpec,midi:number,o:{pickup:number;pick:number;mute:number;hard:number},sr:number,sec:number,seed:number):Float32Array<ArrayBuffer> {
  const n=Math.max(1,Math.floor(sec*sr)), det=0.45+0.35*Math.abs(rng(seed+7)()), a=voice(g,midi,o,sr,sec,seed,det,1), b=voice(g,midi,o,sr,sec,seed^0x9e37,-det,0.8), x=new Float32Array(n);
  for(let i=0;i<n;i++) x[i]=0.62*a[i]+0.38*b[i];
  if(g.id==="twelve"){ const oct=midi>=g.high-5?0:12, v=voice(g,midi+oct,o,sr,sec,seed^0x777,6+det,0.85), ds=Math.round(0.012*sr); for(let i=ds;i<n;i++) x[i]+=0.45*v[i-ds]; }
  return color(g,x,midi,o,sr);
}
export function ampOf(x:Float32Array,amp:Amp,sr:number):[Float32Array<ArrayBuffer>,Float32Array<ArrayBuffer>] {
  const n=x.length; if(amp==="di"){ const l=new Float32Array(x), r=new Float32Array(x); return [l,r]; }
  let y: Float32Array<ArrayBuffer>=new Float32Array(n);
  if(amp==="crunch"||amp==="lead"){ const z=bq(x,sr,120,0.7,0,0); const m=n*2, u=new Float32Array(m); for(let i=0;i<n;i++){ u[2*i]=z[i]; u[2*i+1]=i+1<n?(z[i]+z[i+1])/2:z[i]; } const stages=amp==="crunch"?2:3, drive=amp==="crunch"?2.2:5.5; for(let k=0;k<stages;k++){ const bias=0.08+0.03*k; for(let i=0;i<m;i++) u[i]=Math.tanh(drive*u[i]+bias)-Math.tanh(bias); } for(let i=0;i<n;i++) z[i]=0.5*(u[2*i]+u[2*i+1]); y=bq(z,sr,amp==="crunch"?3200:2600,0.9,amp==="crunch"?1.5:2.5,2); }
  else { for(let i=0;i<n;i++){ const v=x[i]; y[i]=Math.tanh(v*1.2+0.08)-Math.tanh(0.08); } }
  y=bq(y,sr,80,0.7,0,0); y=bq(y,sr,2500,1.0,3.0,2); y=bq(y,sr,5000,0.8,0,1);
  if(amp==="tremolo"){ const ph=2*Math.PI*5.5/sr; for(let i=0;i<n;i++) y[i]*=0.75+0.25*Math.sin(ph*i); }
  if(amp==="chorus80"){ const l=new Float32Array(n), r=new Float32Array(n), d=Math.round(0.012*sr), dep=Math.round(0.002*sr), lf=2*Math.PI*0.6/sr; for(let i=0;i<n;i++){ const t1=d+Math.round(dep*Math.sin(lf*i)), t2=d+Math.round(dep*Math.sin(lf*i+Math.PI)); l[i]=(i>=t1?y[i-t1]:0)+0.5*y[i]; r[i]=(i>=t2?y[i-t2]:0)+0.5*y[i]; } return [l,r]; }
  const l=new Float32Array(y), r=new Float32Array(y); return [l,r];
}
export interface Take { l: Float32Array; r: Float32Array; root: number }
export function guitarTakes(g:GuitarSpec,o:{pickup:number;pick:number;mute:number;hard:number;amp:Amp},sr=32000):Take[] {
  const dur=o.mute>0.5?0.8:3.5, notes:number[]=[]; for(let m=g.low;m<=g.high;m+=3) notes.push(m);
  const takes:Take[]=[]; let mx=0;
  for(const m of notes){ const x=pluck(g,m,{pickup:o.pickup,pick:o.pick,mute:o.mute,hard:o.hard},sr,dur,0x1234+m*97), [l,r]=ampOf(x,o.amp,sr), f=Math.round(0.03*sr); for(let i=0;i<f&&i<l.length;i++){ const k=1-i/f; l[l.length-1-i]*=k; r[r.length-1-i]*=k; } for(let i=0;i<l.length;i++){ const a=Math.max(Math.abs(l[i]),Math.abs(r[i])); if(a>mx) mx=a; } takes.push({l,r,root:m}); }
  const sc=mx>0?0.8/mx:0; for(const t of takes){ for(let i=0;i<t.l.length;i++){ t.l[i]*=sc; t.r[i]*=sc; } } return takes;
}
export function selfTest(): string {
  const sr=32000, ids:GuitarId[]=["strat","dread","nylon","pbass","twelve"], base={pickup:0.5,pick:0.18,mute:0,hard:0.6};
  const get=(id:GuitarId):GuitarSpec=>{ const g=GUITARS.find(q=>q.id===id); if(!g) throw new Error("guitarModel: missing "+id); return g; };
  const autoCents=(x:Float32Array,midi:number):number=>{ const f0=440*Math.pow(2,(midi-69)/12), lag0=sr/f0, st=Math.floor(0.12*sr), len=Math.min(x.length-st,Math.floor(0.45*sr)); if(len<80) return 999; let mu=0; for(let i=0;i<len;i++) mu+=x[st+i]; mu/=len; const co=(L:number)=>{ let s=0; for(let i=0;i<len-L;i++) s+=(x[st+i]-mu)*(x[st+i+L]-mu); return s; }; const lo=Math.max(2,Math.floor(lag0*0.92)), hi=Math.min(len-2,Math.ceil(lag0*1.08)); let bl=lo, bv=-Infinity; for(let L=lo;L<=hi;L++){ const v=co(L); if(v>bv){bv=v;bl=L;} } const y0=co(bl-1), y1=bv, y2=co(bl+1), den=y0-2*y1+y2, off=Math.abs(den)>1e-12?0.5*(y0-y2)/den:0, L=bl+off; return 1200*Math.log2((sr/L)/f0); };
  const t60=(x:Float32Array):number=>{ const w=Math.floor(0.1*sr), K=Math.min(25,Math.floor(x.length/w)); let n=0,sx=0,sy=0,sxx=0,sxy=0; for(let k=2;k<K;k++){ let e=0; for(let i=k*w;i<(k+1)*w;i++) e+=x[i]*x[i]; const yy=Math.log(Math.max(1e-12,Math.sqrt(e/w))), xx=k*0.1; n++; sx+=xx; sy+=yy; sxx+=xx*xx; sxy+=xx*yy; } const den=n*sxx-sx*sx, sl=Math.abs(den)>1e-12?(n*sxy-sx*sy)/den:0; return sl<0?-3*Math.LN10/sl:1e6; };
  const spec=(x:Float32Array):number[]=>{ const st=Math.floor(0.15*sr), N=Math.min(2048,x.length-st), out:number[]=[]; for(let k=0;k<64;k++){ const f=80*Math.pow(100,k/63), w=2*Math.PI*f/sr; let re=0,im=0; for(let n=0;n<N;n++){ const v=x[st+n]*(0.5-0.5*Math.cos(2*Math.PI*n/(N-1))); re+=v*Math.cos(w*n); im-=v*Math.sin(w*n); } out.push(Math.log(1+Math.hypot(re,im))); } return out; };
  const corr=(a:number[],b:number[]):number=>{ let ma=0,mb=0; for(let i=0;i<a.length;i++){ma+=a[i];mb+=b[i];} ma/=a.length; mb/=b.length; let num=0,da=0,db=0; for(let i=0;i<a.length;i++){ const x=a[i]-ma,y=b[i]-mb; num+=x*y; da+=x*x; db+=y*y; } return num/Math.sqrt(da*db+1e-12); };
  for(const id of ids){ const g=get(id), notes=[g.low+12,g.low+24], xs=notes.map((m,i)=>pluck(g,m,base,sr,1.2,100+i));
    for(const x of xs) for(let i=0;i<x.length;i++) if(!Number.isFinite(x[i])) throw new Error("guitarModel: non-finite "+id);
    for(let i=0;i<2;i++){ const c=autoCents(xs[i],notes[i]); if(Math.abs(c)>=6) throw new Error("guitarModel: intonation "+id+" "+c.toFixed(2)+"c"); }
    const xl=pluck(g,g.low+2,base,sr,2.5,201), xh=pluck(g,g.high-2,base,sr,2.5,202), tl=t60(xl), th=t60(xh); if(!(tl>th)) throw new Error("guitarModel: T60 low<=high "+id);
    const xm=pluck(g,g.low+2,{...base,mute:0.7},sr,1.5,203); if(!(t60(xm)<tl)) throw new Error("guitarModel: mute not shorter "+id);
  }
  const c=corr(spec(pluck(get("strat"),60,base,sr,2.0,301)),spec(pluck(get("dread"),60,base,sr,2.0,302))); if(c>=0.985) throw new Error("guitarModel: spectra too similar "+c.toFixed(4)); return "guitarModel ok";
}
