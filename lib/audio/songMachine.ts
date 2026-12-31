// A song played again by the instruments of the rack: its score is read in the user's own copy (its stems) or in a MIDI file they own, each part gets a
// sound of the album, everything can be changed. No score is shipped with the app.
import type { DJEngine } from "./engine";
import { VstInstance, renderVst } from "./vstCore";
import { VstDrumInstance } from "./vstDrumCore";
import { patchFor } from "../vstModels";
import { VST_PRESETS, type VstPreset } from "../vstPresets";
import { readMidi, rolesOf, writeMidi } from "../midiFile";
import { loudOf, stemPart, type Play, type SongNotes } from "../vstSeq";
import { wavOf } from "../studioClient";
import { loadLibrary } from "../library";
import { DM_KIT, DRUM_LEVEL } from "../drumVoices";
import { hear, plus, score as near, type Heard } from "../stemJudge";
import { addGrid, colourOf, firOf, gainAt, gridOf, HOP, rideOf, type Grid } from "../stemMatch";
import { DRUM_KITS } from "./vstDrumCore";
import type { DrumChannelIdx, DrumKit } from "./vstDrumCore";
import { NOTES_REV } from "../stemNotesPure";
import { fillNotes } from "./noteFill";
import { heardPitch, ownKit, ownSounds, passages, songRef, wholeStem, type Song } from "./vstCuts";
import { cleanest, nearest, toneOf } from "../tone";
import { soundsFor, type Part } from "./vstRemix";
export type MRole="drums"|"bass"|"chords"|"melody"|"guitar"|"piano"|"voice"|"seq";
export interface ScoreTrack{id:string;role:MRole;name:string;plays:Play[]}
export interface Score{name:string;bpm:number;grid:number;sec:number;key:string|null;year:number;from:"stems"|"midi";tracks:ScoreTrack[]}
type Lane={role:MRole;on:boolean;solo:boolean;player:VstInstance|VstDrumInstance;note:number}; // lane state
interface Match{colour:Float32Array;ride:Float32Array;fir:ConvolverNode;gain:GainNode} // what makes a part sound like its stem: its colour, and how loud it is every tenth of a second
export const shifted=(g:Grid,sec:number):Grid=>{ // the same frames, sec later
  const by=Math.round(sec/HOP),n=Math.max(1,g.n+by),w=g.p.length/g.n,p=new Float32Array(n*w);
  if(by>=0)p.set(g.p,by*w);else p.set(g.p.subarray(-by*w));return{n,p};
};
// the highest sample of every tenth of a second
export const peaksOf=(l:Float32Array,r:Float32Array,rate:number):Float32Array=>{const w=Math.round(rate*HOP),o=new Float32Array(Math.ceil(l.length/w));for(let i=0;i<l.length;i++){const k=(i/w)|0,v=Math.max(Math.abs(l[i]),Math.abs(r[i]));if(v>o[k])o[k]=v;}return o;};
// a note that starts after a silence meets a gain still wide open: no attack goes much over the peaks of the stem within half a second. by: frames between the score and the stem
export function tamed(ride:Float32Array,colour:Float32Array,got:Grid,played:Float32Array,stem:Float32Array,by:number):Float32Array{
  const w=got.p.length/got.n;return ride.map((v,t)=>{
    let high=0,top=0,a=0,b=1e-12;for(let k=t-1;k<=t+1;k++)high=Math.max(high,played[k]??0);for(let k=t-by-5;k<=t-by+5;k++)top=Math.max(top,stem[k]??0);
    for(let i=0;i<w;i++){const x=got.p[t*w+i]??0;b+=x;a+=x*10**(colour[i]/10);}
    return high&&top?Math.min(v,20*Math.log10(1.4*top/high)-10*Math.log10((a+1e-12)/b)):v;
  });
}
export function gmDrum(m:number):number{
  if(m===35||m===36)return 0;
  if(m===38||m===40)return 1;
  if(m===39)return 2;
  if(m===37)return 3;
  if(m===42||m===44)return 4;
  if(m===46)return 5;
  if(m===41||m===43||m===45||m===47||m===48||m===50)return 6;
  if(m>=49&&m<=59)return 7;
  return m<38?0:m<42?1:m<49?4:7;
}
export function beatSec(tempos:ReadonlyArray<{t:number;bpm:number}>,beat:number):number{
  const b=Math.max(0,beat);
  if(!tempos.length)return b*0.5;
  let sec=0,last=0,bpm=tempos[0].bpm;
  for(const x of tempos){if(b<=x.t)return sec+(b-last)*60/bpm;sec+=(x.t-last)*60/bpm;last=x.t;bpm=x.bpm;}
  return sec+(b-last)*60/bpm;
}
export function scoreOfMidi(name:string,data:ArrayBuffer):Score{
  const song=readMidi(data),roles=rolesOf(song),tempos=song.tempos?.length?song.tempos:[{t:0,bpm:song.bpm}];
  const names=new Set<string>(),tracks:ScoreTrack[]=[];let maxBeat=Math.max(0,song.beats);
  for(let i=0;i<song.parts.length;i++){
    const part=song.parts[i],raw=roles[i]??(part.drums?"drums":"melody");
    const role:MRole=part.drums?"drums":/guitar/i.test(part.name)||(part.program>=24&&part.program<=31)?"guitar":/piano/i.test(part.name)?"piano":raw==="arp"?"seq":raw==="pad"?"chords":raw as MRole,plays:Play[]=[];
    for(const n of part.notes){const at=beatSec(tempos,n.t),d=Math.max(0.01,beatSec(tempos,n.t+n.d)-at);plays.push({at,d,m:role==="drums"?gmDrum(n.m):n.m,v:n.v});if(n.t+n.d>maxBeat)maxBeat=n.t+n.d;}
    if(!plays.length)continue;plays.sort((a,b)=>a.at-b.at);
    let nm=(part.name||role).trim()||role;const base=nm;let k=2;while(names.has(nm))nm=`${base} (${k++})`;names.add(nm);
    tracks.push({id:`t${i}`,role,name:nm,plays});
  }
  if(!tracks.length)throw new Error("ce fichier ne contient aucune note");
  if(tracks.length>10){const big=[...tracks].sort((a,b)=>b.plays.length-a.plays.length).slice(0,10);tracks.splice(0,tracks.length,...tracks.filter(t=>big.includes(t)));} // ponytail: ten players at once, a mixer that shares them if someone needs more
  return {name,bpm:song.bpm,grid:4,sec:beatSec(tempos,maxBeat),key:song.key??null,year:0,from:"midi",tracks};
}
const ASK:Partial<Record<MRole,Part>>={bass:"bass",chords:"chords",melody:"melody",seq:"seq",voice:"vocals"};
export function idealFor(role:MRole,year:number):VstPreset{
  const by=(id:string)=>VST_PRESETS.find(p=>p.id===id),part=ASK[role];
  if(role==="guitar")return by("gtr-strat-0")??VST_PRESETS[0];
  if(role==="piano")return VST_PRESETS.find(p=>/Piano|Keys/.test(p.category))??VST_PRESETS[0];
  const l=soundsFor(year||1990,part??"melody");return (role==="voice"?soundsFor(year||1990,"melody"):l)[0]??VST_PRESETS[0];
}
// the score of a song of the user: what its stems say. The notes that the reader missed are looked for in the sound itself
export async function scoreOfSong(song:Song,say:(s:string)=>void,parts=false):Promise<Score>{ // parts: guitar and piano apart, read once when they are not
  const r=await songRef(song,parts);if(!r)throw new Error("ses stems sont introuvables, prépare-le dans Préparation");
  const q=`read=1&hash=${r.hash}&model=${r.model}${r.qs}`,read=(w:string)=>fetch(`/api/stems/${w}?${q}`).then(x=>x.json()).catch(()=>({}));
  const [{notes:had},{pitch}]=await Promise.all([read("notes"),read("pitch")]) as [{notes?:SongNotes&{rev?:number;vocals?:SongNotes["other"];tuning?:number;guitar?:SongNotes["other"];piano?:SongNotes["other"]}},{pitch?:{contour:number[];step:number}}];
  let notes=had;
  if(!notes){say("Première fois : je lis ses notes, une à trois minutes…");notes=((await fetch(`/api/stems/notes?${q.slice(7)}`).then(x=>x.json()).catch(()=>({}))) as {notes?:typeof had}).notes;}
  if(parts&&((notes?.rev??0)<NOTES_REV||/6s/.test(r.model)&&!notes?.guitar)){say("Je relis ses notes et je les vérifie dans le son, une minute environ, une seule fois…");notes=((await fetch(`/api/stems/notes?${q.slice(7)}&parts=1`).then(x=>x.json()).catch(()=>({}))) as {notes?:typeof had}).notes??notes;}
  if(!notes)throw new Error("ses notes n'ont pas pu être lues");
  const full:SongNotes={drums:notes.drums},own=new Set([...(notes.guitar??[]),...(notes.piano??[])].map(n=>n.join())),synths=(notes.other??[]).filter(n=>!own.has(n.join())); // the common list holds the three
  for(const [stem,o] of [["bass",{lo:26,hi:60,mono:true}],["other",{lo:45,hi:88,mono:false}]] as const){
    const l=(stem==="other"?synths:notes[stem])??[];if((notes.rev??0)>=7){full[stem]=l;continue;} // already checked note by note in the sound: filling adds more wrong notes than right ones (midi-bench)
    say(stem==="bass"?"J'écoute la basse, note par note…":"J'écoute les synthés, note par note…");
    const pcm=l.length?await wholeStem(r,stem).catch(()=>null):null;full[stem]=pcm?fillNotes(l,{l:pcm.l,rate:pcm.rate},{...o,tuning:notes.tuning}):l;
  }
  const t=loadLibrary().tracks.find(x=>x.id===song.id||x.stemHash===song.hash),tracks:ScoreTrack[]=[],put=(role:MRole,name:string,plays:Play[])=>{if(plays.length>3)tracks.push({id:role,role,name,plays});};
  put("drums","Batterie",(full.drums??[]).map(h=>({at:h[0],d:0.1,m:h[3]??(h[2]===2?4:h[2]),v:Math.max(0.2,Math.min(1,h[1]))})));
  put("bass","Basse",stemPart("bass",full));
  const [top,rest]=twoHands(stemPart("melody",full));put("melody","Mélodie",top);put("chords","Accords",rest);
  put("guitar","Guitare",stemPart("melody",{other:notes.guitar}));put("piano","Piano",stemPart("melody",{other:notes.piano}));
  put("voice","Chant",notes.vocals?notes.vocals.map(n=>({at:n[0],d:Math.max(0.08,n[1]-n[0]),m:n[2],...loudOf(n)})):pitch?.contour?stemPart("vocals",full,pitch):[]);
  if(!tracks.length)throw new Error("aucune note lisible dans ce morceau");
  return{name:r.name,bpm:t?.bpm||120,grid:4,sec:Math.max(...tracks.map(x=>x.plays.reduce((m,p)=>Math.max(m,p.at+p.d),0)))+1,key:song.key??t?.camelot??null,year:song.year,from:"stems",tracks};
}
// the line on top, and what is under it
export function twoHands(l:readonly Play[]):[Play[],Play[]]{
  const s=[...l].sort((a,b)=>a.at-b.at),top:Play[]=[],rest:Play[]=[];
  s.forEach((n,i)=>{let up=true;for(let k=i-1;k>=0&&k>i-24&&up;k--)if(s[k].m>n.m&&s[k].at+s[k].d>n.at+0.05)up=false;for(let k=i+1;k<s.length&&s[k].at<n.at+0.05&&up;k++)if(s[k].m>n.m)up=false;(up?top:rest).push(n);});
  return[top,rest];
}
export function midiOf(s:Score):Uint8Array{
  const b=s.bpm/60,gm=[36,38,39,37,42,46,45,49];
  return writeMidi({bpm:s.bpm,parts:s.tracks.map((t,i)=>({name:t.name,channel:t.role==="drums"?9:i<9?i:i+1,program:0,drums:t.role==="drums",notes:t.plays.map(p=>({t:p.at*b,d:p.d*b,m:t.role==="drums"?gm[p.m]??38:Math.round(p.m),v:p.v}))}))});
}
export function due(plays:readonly Play[],from:number,to:number):Play[]{
  if(to<=from||!plays.length)return [];
  let lo=0,hi=plays.length;while(lo<hi){const mid=(lo+hi)>>1;if(plays[mid].at<from)lo=mid+1;else hi=mid;}
  const out:Play[]=[];for(let i=lo;i<plays.length&&plays[i].at<to;i++)out.push(plays[i]);return out;
}
// the stem behind a part, to compare it with its instrument
export const stemOfRole=(role:MRole,model:string):string=>role==="drums"||role==="bass"?role:role==="voice"?"vocals":(role==="guitar"||role==="piano")&&model==="htdemucs_6s"?role:"other";
// must the record be started again? it plays from `from` since `at`; more than 40 ms away from the score (seek, loop, speed) and it is
export const drifted=(p:{at:number;from:number;rate:number},now:number,want:number,rate:number):boolean=>p.rate!==rate||Math.abs(p.from+(now-p.at)*p.rate-want)>0.04;
export class SongMachine{
  origin:{song:Song;shift:number}|null=null; // the record of this score; shift: where its second 0 falls in the score
  private real:{id:string;buf:AudioBuffer;out:GainNode;node:AudioBufferSourceNode|null;at:number;from:number;rate:number}|null=null; // ponytail: one stem at a time, 80 MB each
  private asked=0;
  get realId():string|null{return this.real?.id??null;}
  private hushReal():void{const r=this.real;if(r?.node){try{r.node.stop();}catch{/* not started */}r.node.disconnect();r.node=null;}}
  private dropReal():void{this.asked++;this.hushReal();this.real?.out.disconnect();this.real=null;}
  // the real stem in place of the instrument of this part; again: the instrument comes back
  async original(id:string):Promise<void>{
    const was=this.realId;this.dropReal();if(was===id||!this.origin)return;
    const turn=this.asked,l=this.lanes.get(id),r=await songRef(this.origin.song,true);if(!l||!r)throw new Error("ses stems sont introuvables");
    const x=await wholeStem(r,stemOfRole(l.role,r.model));if(turn!==this.asked)return; // another part was asked meanwhile
    if(!x?.l.length)throw new Error("ce stem est vide");
    const buf=this.engine.ctx.createBuffer(2,x.l.length,x.rate);buf.getChannelData(0).set(x.l);buf.getChannelData(1).set(x.r);
    const out=this.engine.ctx.createGain();out.connect(this.engine.mixInput);l.player.stopAll();
    this.real={id,buf,out,node:null,at:0,from:0,rate:1};this.follow();
  }
  // ---------- like the record: the part goes through the colour and the levels of its stem ----------
  private matches=new Map<string,Match>();private turn=0;like=true;
  private unmatch(id:string):void{const m=this.matches.get(id);if(!m)return;this.matches.delete(id);this.lanes.get(id)?.player.playInto(null);m.fir.disconnect();m.gain.disconnect();}
  setLike(on:boolean):void{this.like=on;for(const[id,m]of this.matches)this.lanes.get(id)?.player.playInto(on?m.fir:null);}
  private stemsOf(model:string,only?:string):Map<string,string[]>{ // stem -> the parts read in it
    const out=new Map<string,string[]>();for(const[id,l]of this.lanes){const k=stemOfRole(l.role,model);out.set(k,[...(out.get(k)??[]),id]);}
    if(only)for(const[k,ids]of out)if(!ids.includes(only))out.delete(k);return out;
  }
  // each part is played in silence, whole, and compared with its stem. only: this part and those that share its stem
  async match(say:(s:string)=>void,only?:string):Promise<void>{
    const o=this.origin,s=this.score;if(!o||!s)return;const turn=++this.turn,r=await songRef(o.song,true);if(!r)throw new Error("ses stems sont introuvables");
    for(const[stem,ids]of this.stemsOf(r.model,only)){
      if(stem==="vocals"&&this.realId)continue;
      say(`Je règle le son sur celui du disque : ${s.tracks.filter(t=>ids.includes(t.id)).map(t=>t.name).join(", ")}…`);
      const x=await wholeStem(r,stem).catch(()=>null);if(turn!==this.turn)return;if(!x?.l.length)continue;
      const want=shifted(gridOf(x.l,x.r,x.rate),o.shift),top=peaksOf(x.l,x.r,x.rate),played:Float32Array[]=[];let got:Grid|null=null;
      const heard=await Promise.all(ids.map(id=>this.dry(id,24000)));if(turn!==this.turn)return;
      for(const[i,id]of ids.entries()){const[l,q]=heard[i],at=this.lanes.get(id)?.role==="drums"?44100:24000;played.push(peaksOf(l,q,at));const g=gridOf(l,q,at);got=got?addGrid(got,g):g;}
      if(!got)continue;const colour=colourOf(want,got),ride=tamed(rideOf(want,got,colour),colour,got,Float32Array.from(played[0],(_,k)=>played.reduce((m,p)=>m+(p[k]??0),0)),top,Math.round(o.shift/HOP)),c=this.engine.ctx,f=firOf(colour,c.sampleRate);
      for(const id of ids){
        const p=this.lanes.get(id)?.player;if(!p)continue;this.unmatch(id);
        const fir=new ConvolverNode(c,{disableNormalization:true}),gain=c.createGain(),b=c.createBuffer(1,f.length,c.sampleRate);b.copyToChannel(f as Float32Array<ArrayBuffer>,0);fir.buffer=b;fir.connect(gain).connect(this.engine.mixInput);gain.gain.value=gainAt(ride,this.pos);
        this.matches.set(id,{colour,ride,fir,gain});if(this.like)p.playInto(fir);
      }
    }
  }
  // the part is played by its own notes, cut out of its stem (the drums by their own hits). null: too few clear ones, the instrument stays
  private async owns(id:string):Promise<(()=>void)[]>{
    const o=this.origin,s=this.score,l=this.lanes.get(id);if(!o||!s||!l)return[];const r=await songRef(o.song,true);if(!r)throw new Error("ses stems sont introuvables");
    const stem=stemOfRole(l.role,r.model),of=(t:ScoreTrack)=>t.plays.map(p=>({...p,at:p.at-o.shift})),mine=s.tracks.find(t=>t.id===id);if(!mine)return[];
    if(l.role==="drums"){const sounds=await ownKit(r,of(mine),DRUM_LEVEL),d=l.player as VstDrumInstance;return sounds.some(Boolean)?[()=>{d.songKit={name:r.name,sounds};d.setKit("song");}]:[];}
    const all=s.tracks.filter(t=>t.role!=="drums"&&stemOfRole(t.role,r.model)===stem).flatMap(of);
    return(await ownSounds(r,stem,of(mine),all)).map(z=>()=>(l.player as VstInstance).setSound(z));
  }
  isOwn(id:string):boolean{const p=this.lanes.get(id)?.player;return p instanceof VstDrumInstance?p.kit==="song":!!p?.sound;}
  // twelve seconds of the song where these parts play most
  private busiest(ids:string[]):[number,number]{
    const s=this.score!,n=new Map<number,number>(),o=Math.max(0,this.origin?.shift??0);for(const id of ids){const l=s.tracks.find(t=>t.id===id)?.plays??[];for(const p of l){const k=Math.floor(p.at/6);n.set(k,(n.get(k)??0)+1/l.length);}}
    let best=0,top=-1;for(const k of n.keys()){const v=(n.get(k)??0)+(n.get(k+1)??0);if(v>top&&k*6>=o){top=v;best=k*6;}}return[best,Math.min(s.sec,best+12)];
  }
  // each part tries the sounds that may suit it, over the real stem, and keeps the one heard as the nearest: measured on 26 parts of 15 songs, harmony 0.55 -> 0.69. own: only the sounds of the record. Gives the nearest presets of each part
  async contest(say:(s:string)=>void,only?:string):Promise<Record<string,string[]>>{
    const o=this.origin,s=this.score,close:Record<string,string[]>={};if(!o||!s)return close;const r=await songRef(o.song,true);if(!r)throw new Error("ses stems sont introuvables");
    for(const[stem,ids]of this.stemsOf(r.model,only)){
      if(stem==="vocals"&&!only)continue;const span=this.busiest(ids),[x]=await passages(r,stem,[[span[0]-o.shift,span[1]-o.shift]]);if(this.score!==s)return close;if(!x?.l.length)continue;
      const want=hear(x.l,x.r,x.rate),now=new Map<string,Heard>(),listen=async(id:string)=>{const[l,q]=await this.dry(id,24000,span);return hear(l,q,this.lanes.get(id)?.role==="drums"?44100:24000);};
      for(const id of ids)now.set(id,await listen(id));
      for(const id of ids){
        if(only&&id!==only)continue;const lane=this.lanes.get(id),t=s.tracks.find(q=>q.id===id);if(!lane||!t)continue;say(`${t.name} : j'essaie plusieurs sons et je garde le plus proche du disque…`);
        const drums=lane.role==="drums",first=drums?(lane.player as VstDrumInstance).kit:(lane.player as VstInstance).presetId;
        if(!drums&&!only)close[id]=await this.alike(id).catch(()=>[]);
        const tries:(()=>void)[]=[...await this.owns(id).catch(()=>[]),...(only?[]:[...(close[id]??[]),...(first==="song"?[]:[first])].map(p=>()=>this.wear(id,p)))];
        let best=-Infinity,keep:(()=>void)|null=null,mine=now.get(id)!;
        for(const put of tries){put();const h=await listen(id);if(this.score!==s)return close;let sum=h;for(const k of ids)if(k!==id)sum=plus(sum,now.get(k)!);const v=near(want,sum,drums);if(v>best){best=v;keep=put;mine=h;}}
        keep?.();now.set(id,mine);
      }
    }
    return close;
  }
  // the whole song as near as can be: for each part the sound nearest to its stem, its colour, its levels, and the real voice
  async faithful(say:(s:string)=>void):Promise<Record<string,string[]>>{
    const s=this.score;if(!s||!this.origin)return{};
    const close=await this.contest(say);if(this.score!==s)return close;
    const v=s.tracks.find(t=>t.role==="voice");if(v&&this.realId!==v.id){say("Je reprends sa vraie voix…");await this.original(v.id).catch(()=>{});if(this.score!==s)return close;const l=this.lanes.get(v.id);if(l&&this.realId===v.id)l.on=true;}
    await this.match(say);return close;
  }
  // the sounds whose timbre is nearest to the real stem of this part, heard on its cleanest notes. Measured on 45 real stems: nearer than the usual sound 34 times; having the first 24 play the phrase to choose again brought nothing
  async alike(id:string):Promise<string[]>{
    const o=this.origin,s=this.score,l=this.lanes.get(id);if(!o||!s||!l||l.role==="drums")return [];
    const r=await songRef(o.song,true);if(!r)throw new Error("ses stems sont introuvables");
    const stem=stemOfRole(l.role,r.model),with_=s.tracks.filter(t=>t.role!=="drums"&&stemOfRole(t.role,r.model)===stem),own=new Set(with_.find(t=>t.id===id)?.plays);
    const all=with_.flatMap(t=>t.plays),clean=cleanest(all,all.length).filter(n=>own.has(n as Play)&&n.at-o.shift>0).slice(0,14); // apart from the notes of the other parts of the same stem too
    const cuts=await passages(r,stem,clean.map(n=>[n.at-o.shift,n.at-o.shift+0.5])),heard=cuts.flatMap((x,i)=>{
      if(x.l.length<x.rate*0.2)return [];const y=x.l.map((v,k)=>(v+x.r[k])/2),p=heardPitch(y,x.rate),m=clean[i].m,v=toneOf(y,x.rate,p!==null&&Math.abs(p-m)<0.7?p:m);return v?[{m,v}]:[];});
    if(heard.length<3)throw new Error("trop peu de notes claires dans ce stem");
    const p=s.tracks.find(t=>t.id===id)!.plays,many=p.filter((n,i)=>i>0&&p[i-1].at+p[i-1].d>n.at+0.05).length>p.length*0.15,by=new Map(VST_PRESETS.map(x=>[x.id,x])); // chords need a sound that plays several notes
    return nearest((await import("../toneTable")).TONES,heard,i=>{const x=by.get(i);return !!x&&!(l.role==="bass"&&/Pad|Strings|Choir/.test(x.category))&&!(many&&patchFor(x.vst,x.params,i).mono);}).slice(0,3).map(x=>x.id);
  }
  private follow():void{
    const r=this.real,l=r&&this.lanes.get(r.id);if(!r||!l||!this.origin)return;
    const now=this.engine.ctx.currentTime,want=this.pos-this.origin.shift;
    if(!this.playing||want>=r.buf.duration){this.hushReal();return;}
    r.out.gain.setTargetAtTime(this.audible(l)?l.player.loud:0,now,0.01);
    if(want<0||(r.node&&!drifted(r,now,want,this.speed)))return;
    this.hushReal();const n=this.engine.ctx.createBufferSource();n.buffer=r.buf;n.playbackRate.value=this.speed;n.connect(r.out);n.start(now,want);
    r.node=n;r.at=now;r.from=want;r.rate=this.speed;
  }
  score:Score|null=null;playing=false;speed=1;semis=0;loop:[number,number]|null=null;lanes=new Map<string,Lane>();
  private synths:VstInstance[]=[];private kits:VstDrumInstance[]=[];
  private engine:DJEngine;private gate:string;private u0=0;private anchorCtx=0;private sent=0;private timer:ReturnType<typeof setInterval>|null=null; // playback clock
  constructor(engine:DJEngine,gate:string){this.engine=engine;this.gate=gate;this.anchorCtx=this.engine.ctx.currentTime;}
  private stopPlayers():void{this.hushReal();for(const l of this.lanes.values())l.player.stopAll();}
  private audible(l:Lane):boolean{if(!l.on)return false;for(const x of this.lanes.values())if(x.solo)return l.solo;return true;}
  private muteInaudible():void{for(const l of this.lanes.values())if(!this.audible(l))l.player.stopAll();}
  private mapU(u:number):number{const l=this.loop;if(l&&l[1]>l[0]&&u>=l[1]){const len=l[1]-l[0];return l[0]+((u-l[0])%len);}return Math.max(0,u);}
  get pos():number{const raw=this.playing?this.u0+(this.engine.ctx.currentTime-this.anchorCtx)*this.speed:this.u0;return this.mapU(raw);}
  load(s:Score,origin:SongMachine["origin"]=null):void{
    this.stopAll();this.dropReal();this.turn++;for(const id of[...this.matches.keys()])this.unmatch(id);this.origin=origin;this.lanes.clear();this.score=s;this.loop=null;this.u0=0;this.sent=0;this.anchorCtx=this.engine.ctx.currentTime;
    let nv=0,nd=0; // the players are kept from one song to the next: each has its own engine
    for(const t of s.tracks){
      let player:VstInstance|VstDrumInstance;
      if(t.role==="drums"){const d=this.kits[nd]??=new VstDrumInstance(this.engine,this.gate);nd++;d.setKit(DM_KIT[s.year||1990]);player=d;}
      else{const p=idealFor(t.role,s.year),v=this.synths[nv]??=new VstInstance(this.engine,p.vst,this.gate);nv++;v.wear(p);player=v;}
      player.setSync("free");player.setLoud(1);this.lanes.set(t.id,{role:t.role,on:t.role!=="voice",solo:false,player,note:0});
    }
  }
  play():void{
    if(!this.score||this.playing)return;
    if(!this.loop&&this.u0>=this.score.sec)this.u0=0;if(this.loop&&this.u0>=this.loop[1])this.u0=this.loop[0];
    this.playing=true;this.anchorCtx=this.engine.ctx.currentTime;this.sent=this.u0;this.stopPlayers();
    if(this.timer)clearInterval(this.timer);this.timer=setInterval(()=>this.tick(),40);this.tick();
  }
  pause():void{
    if(!this.playing)return;const p=this.pos;this.playing=false;this.u0=p;this.sent=p;
    if(this.timer){clearInterval(this.timer);this.timer=null;}this.stopPlayers();
  }
  seek(t:number):void{
    if(!this.score)return;const p=Math.max(0,Math.min(this.score.sec,t)),was=this.playing;
    this.u0=p;this.sent=p;this.anchorCtx=this.engine.ctx.currentTime;this.stopPlayers();
    if(was&&!this.timer)this.timer=setInterval(()=>this.tick(),40);if(was)this.tick();
  }
  stopAll():void{
    const p=this.pos;this.playing=false;this.u0=p;this.sent=p;
    if(this.timer){clearInterval(this.timer);this.timer=null;}this.stopPlayers();
  }
  setSpeed(v:number):void{
    const nv=Math.max(0.5,Math.min(1.5,v));if(!this.playing){this.speed=nv;return;}
    const p=this.pos;this.u0=p;this.anchorCtx=this.engine.ctx.currentTime;this.sent=p;this.stopPlayers();this.speed=nv;
  }
  setSemis(v:number):void{this.semis=Math.max(-12,Math.min(12,Math.round(v)));}
  setLoop(l:[number,number]|null):void{
    const p=this.pos;this.loop=l&&l[1]>l[0]?l:null;this.u0=p;this.anchorCtx=this.engine.ctx.currentTime;this.sent=p;this.stopPlayers();
    if(this.loop&&p>=this.loop[1]){this.u0=this.loop[0];this.sent=this.loop[0];}
  }
  toggle(id:string):void{const l=this.lanes.get(id);if(!l)return;l.on=!l.on;if(!l.on)l.player.stopAll();this.muteInaudible();}
  solo(id:string):void{const l=this.lanes.get(id);if(!l)return;l.solo=!l.solo;this.muteInaudible();}
  wear(id:string,presetId:string):void{
    const l=this.lanes.get(id);if(!l)return;l.player.stopAll();
    if(l.role==="drums")(l.player as VstDrumInstance).setKit(presetId as DrumKit);else{const p=VST_PRESETS.find(x=>x.id===presetId);if(p)(l.player as VstInstance).wear(p);}l.note=0;
  }
  private fire(l:Lane,p:Play,when:number):void{
    if(l.role==="drums")(l.player as VstDrumInstance).hit(p.m as DrumChannelIdx,p.v,when);
    else{const m=Math.max(0,Math.min(127,p.m+this.semis));(l.player as VstInstance).playAt({at:when,m,v:p.v,d:p.d/this.speed});}
    l.note=Date.now();
  }
  private send(a:number,b:number,off:number,cur:number,now:number,s:Score):void{
    if(b<=a)return;
    for(const t of s.tracks){const lane=this.lanes.get(t.id);if(!lane||lane===this.lanes.get(this.realId??"")||!this.audible(lane))continue;for(const p of due(t.plays,a,b))this.fire(lane,p,now+((p.at+off)-cur)/this.speed);}
  }
  private tick():void{ // schedule lookahead
    if(!this.playing||!this.score)return;
    this.follow();
    for(const m of this.matches.values())m.gain.gain.setTargetAtTime(gainAt(m.ride,this.pos+0.04),this.engine.ctx.currentTime,0.03);
    const now=this.engine.ctx.currentTime,s=this.score,cur=this.u0+(now-this.anchorCtx)*this.speed;
    if(!this.loop&&cur>=s.sec){this.playing=false;this.u0=s.sec;this.sent=s.sec;if(this.timer){clearInterval(this.timer);this.timer=null;}this.stopPlayers();return;}
    const to=Math.min(cur+0.18,this.loop?Infinity:s.sec),from=this.sent;if(to<=from)return;
    const l=this.loop;let x=from;
    if(l&&l[1]>l[0]){const len=l[1]-l[0];while(x<to){let x2:number,base:number;if(x<l[0]){x2=Math.min(to,l[0]);base=x;}else{const cyc=Math.floor((x-l[0])/len),start=l[0]+cyc*len,local=x-start;x2=Math.min(to,start+len);base=l[0]+local;}if(x2>x)this.send(base,base+(x2-x),x-base,cur,now,s);x=x2;}}
    else this.send(from,to,0,cur,now,s);
    this.sent=to;
  }
  private async dry(id:string,rate=44100,span?:[number,number]):Promise<[Float32Array,Float32Array]>{ // one part alone, before its colour and its levels
    const lane=this.lanes.get(id),s=this.score,tr=s?.tracks.find(t=>t.id===id);if(!lane||!s||!tr)return[new Float32Array(1),new Float32Array(1)];
    const live=rate===44100,k=live?this.speed:1,semis=live?this.semis:0,[a,b]=span??[0,s.sec],sec=(b-a)/k,l=tr.plays.filter(p=>p.at>=a&&p.at<b).map(p=>({...p,at:(p.at-a)/k,d:p.d/k})); // compared with the record: at its speed and in its key
    if(lane.role==="drums")return(lane.player as VstDrumInstance).renderHits(l.map(p=>({at:p.at,ch:p.m as DrumChannelIdx,v:p.v})),sec);
    const v=lane.player as VstInstance;
    return renderVst({...patchFor(v.vst,v.params),...(v.sound&&{sampleOn:1,loop:v.sound.loop})},l.map(p=>({...p,m:Math.max(0,Math.min(127,p.m+semis))})),{sec,bpm:s.bpm*k,tail:live?2:0,rate,sound:v.sound});
  }
  private async wet(id:string,sec:number):Promise<[Float32Array,Float32Array]>{ // as it is heard
    const m=this.like?this.matches.get(id):undefined,r=this.real?.id===id?this.real:null;let x:[Float32Array,Float32Array]=[new Float32Array(0),new Float32Array(0)];if(!r)x=await this.dry(id);if(!r&&!m)return x;
    const c=new OfflineAudioContext(2,Math.round((sec+2)*44100),44100),n=c.createBufferSource(),g=c.createGain();
    if(r){n.buffer=r.buf;n.playbackRate.value=this.speed;const at=(this.origin?.shift??0)/this.speed;n.connect(c.destination);n.start(Math.max(0,at),Math.max(0,-at*this.speed));}
    else{const b=c.createBuffer(2,x[0].length,44100);b.copyToChannel(x[0] as Float32Array<ArrayBuffer>,0);b.copyToChannel(x[1] as Float32Array<ArrayBuffer>,1);n.buffer=b;const f=firOf(m!.colour,44100),i=c.createBuffer(1,f.length,44100);i.copyToChannel(f as Float32Array<ArrayBuffer>,0);
      n.connect(new ConvolverNode(c,{disableNormalization:true,buffer:i})).connect(g).connect(c.destination);const k=Float32Array.from({length:Math.ceil(sec/0.05)+1},(_,j)=>gainAt(m!.ride,j*0.05*this.speed));g.gain.setValueCurveAtTime(k,0,(k.length-1)*0.05);n.start();}
    const o=await c.startRendering();return[o.getChannelData(0),o.getChannelData(1)];
  }
  async render(say:(s:string)=>void,only?:string):Promise<[Float32Array,Float32Array]>{
    const s=this.score;if(!s){say("Aucun morceau");return[new Float32Array(0),new Float32Array(0)];}
    let L=new Float32Array(0),R=new Float32Array(0);const sec=s.sec/this.speed;
    const ids=only?[only]:[...this.lanes.keys()].filter(id=>{const l=this.lanes.get(id);return!!l&&this.audible(l);});
    if(!ids.length)say("Aucune piste audible");
    const made=new Map<string,Promise<[Float32Array,Float32Array]>>();let ahead=0;const next=()=>{const id=ids[ahead++];if(id)made.set(id,this.wet(id,sec));};next(); // two at a time
    for(const id of ids){next();
      const lane=this.lanes.get(id),tr=s.tracks.find(t=>t.id===id);if(!lane||!tr)continue;say(`Rendu : ${tr.name}`);
      const res=await(made.get(id)??this.wet(id,sec));made.delete(id);
      const lv=(lane.player as unknown as{loud?:number}).loud??1,len=Math.max(L.length,res[0].length);
      if(len>L.length){const nl=new Float32Array(len),nr=new Float32Array(len);nl.set(L);nr.set(R);L=nl;R=nr;}
      for(let i=0;i<res[0].length;i++){L[i]+=res[0][i]*lv;R[i]+=res[1][i]*lv;}
    }
    let peak=0;for(let i=0;i<L.length;i++){const a=Math.abs(L[i]),b=Math.abs(R[i]);if(a>peak)peak=a;if(b>peak)peak=b;}
    if(peak>0){const g=0.95/peak;for(let i=0;i<L.length;i++){L[i]*=g;R[i]*=g;}}
    return[L,R];
  }
  async exportWav(say:(s:string)=>void):Promise<Blob>{const[l,r]=await this.render(say);return wavOf([l,r],44100);}
  async sendToDeck(side:"A"|"B",say:(s:string)=>void):Promise<void>{
    const[l,r]=await this.render(say),b=wavOf([l,r],44100),buf=await b.arrayBuffer(),deck=side==="A"?this.engine.deckA:this.engine.deckB,name=this.score?.name??"Morceau";
    await deck.load(buf,name);say(`Platine ${side} : ${name}`);
  }
}
export function selfTest():string{
  {const g={n:3,p:Float32Array.from([1,1,2,2,3,3])},a=shifted(g,0.1),b=shifted(g,-0.1);if(a.n!==4||a.p[2]!==1||a.p[7]!==3||b.n!==2||b.p[0]!==2)throw new Error("the stem falls in step with the score");
    const t=tamed(Float32Array.from([9,9,-3]),new Float32Array(1),{n:3,p:new Float32Array(3).fill(1)},Float32Array.from([0,1,1]),Float32Array.from([1,1,1]),0);if(Math.abs(t[0]-2.92)>0.1||t[2]!==-3)throw new Error("an attack after a silence is held");}
  const d:[number,number][]=[[36,0],[38,1],[42,4],[46,5],[49,7],[45,6]];
  for(const[m,w]of d)if(gmDrum(m)!==w)throw new Error(`gmDrum(${m})`);
  const plays:Play[]=[{at:0,d:.1,m:60,v:.8},{at:1,d:.1,m:62,v:.8},{at:1.5,d:.1,m:64,v:.8},{at:2,d:.1,m:65,v:.8}];
  const seen=new Set<Play>(),a=due(plays,0,1),b=due(plays,1,2);
  for(const p of[...a,...b]){if(seen.has(p))throw new Error("a note played twice");seen.add(p);}
  const rec={at:10,from:5,rate:1};if(drifted(rec,12,7.01,1)||!drifted(rec,12,3,1)||!drifted(rec,12,7,1.2)||stemOfRole("guitar","htdemucs")!=="other"||stemOfRole("voice","x")!=="vocals")throw new Error("the record follows the score");
  if(a.length!==1||b.length!==2)throw new Error("a note lost");
  if(Math.abs(beatSec([{t:0,bpm:120},{t:4,bpm:60}],8)-6)>1e-9)throw new Error("tempo map");
  const [top,rest]=twoHands([{at:0,d:1,m:60,v:1},{at:0.01,d:1,m:64,v:1},{at:0.02,d:1,m:67,v:1},{at:2,d:1,m:62,v:1}]);
  if(top.map(p=>p.m).join()!=="67,62"||rest.length!==2)throw new Error("two hands");
  const score:Score={name:"x",bpm:120,grid:4,sec:4,key:null,year:0,from:"stems",tracks:[{id:"a",role:"bass",name:"Basse",plays},{id:"b",role:"drums",name:"Batterie",plays:[{at:0.5,d:.1,m:1,v:.8}]}]},back=scoreOfMidi("x",midiOf(score).buffer as ArrayBuffer);
  if(back.tracks.length!==2||Math.abs(back.tracks[0].plays[2].at-1.5)>0.01||back.tracks.find(t=>t.role==="drums")?.plays[0].m!==1)throw new Error("MIDI there and back");
  return"ok";
}
const machines=new WeakMap<DJEngine,SongMachine>();
export const PLAY_GATE="vstplay";
export function machineOf(engine:DJEngine):SongMachine{let m=machines.get(engine);if(!m)machines.set(engine,m=new SongMachine(engine,PLAY_GATE));return m;}
export const KITS=DRUM_KITS;
