// Fusion logic for FireRed (USA 1.0). Head+body dex numbers are stored in the unused u16 of each Pokemon.
const Fusion = (() => {
const A = {party:0x24284, count:0x24029, flag:0x3FF00, info:0x254784, names:0x245EE0, front:0x2350AC, back:0x23654C,
  pal:0x23730C, shiny:0x2380CC, learn:0x25D7B4, evo:0x259754, icon:0x3D37A0, iconPal:0x3D3E80, fc:0x2349CC, bc:0x235E6C,
  elev:0x23A004, exp:0x253AE4, types:0x24F1A0, art:0x1000000, dex:0x251fee, cry:0x2539d4};
const ORDER = "GAEM GAME GEAM GEMA GMAE GMEA AGEM AGME AEGM AEMG AMGE AMEG EGAM EGMA EAGM EAMG EMGA EMAG MGAE MGEA MAGE MAEG MEGA MEAG".split(" ");
const SKIP=[303,308,350,360,385,386,387,410];
const SLOTS=Array.from({length:160},(_,i)=>252+i).filter(s=>!SKIP.includes(s));
const u8=(v,o)=>v.getUint8(o), u16=(v,o)=>v.getUint16(o,true), u32=(v,o)=>v.getUint32(o,true);
const s8=(v,o,x)=>v.setUint8(o,x), s16=(v,o,x)=>v.setUint16(o,x,true), s32=(v,o,x)=>v.setUint32(o,x>>>0,true);
const copy=(v,d,s,n)=>{for(let i=0;i<n;i++)s8(v,d+i,u8(v,s+i));};
function text(v,o,n){let s="";for(let i=0;i<n;i++){const c=u8(v,o+i);if(c===255)break;
  s+=c>=0xBB&&c<=0xD4?String.fromCharCode(c-122):c>=0xD5&&c<=0xEE?String.fromCharCode(c-116):c>=0xA1&&c<=0xAA?c-0xA1:c===0xB4?"'":c===0xAE?"-":" ";}return s;}
function putText(v,o,s,n){for(let i=0;i<n;i++){const c=s.charCodeAt(i);
  s8(v,o+i,i>=s.length?255:c>=65&&c<=90?c+122:c>=97&&c<=122?c+116:0);}}

// base points into EWRAM (or storage) at the start of a BoxPokemon
function read(ew, base){
  const pid=u32(ew,base), key=(pid^u32(ew,base+4))>>>0, d=new DataView(new ArrayBuffer(48));
  for(let i=0;i<48;i+=4) s32(d,i,u32(ew,base+32+i)^key);
  const at={}; [...ORDER[pid%24]].forEach((c,i)=>at[c]=i*12);
  return {base,pid,key,d,at,species:u16(d,at.G),item:u16(d,at.G+2),exp:u32(d,at.G+4),tag:u16(ew,base+30),
    ivs:u32(d,at.M+4),egg:!!(u32(d,at.M+4)&0x40000000)};
}
function write(ew,m){
  let sum=0; for(let i=0;i<48;i+=2) sum+=u16(m.d,i);
  s16(ew,m.base+28,sum&0xFFFF);
  for(let i=0;i<48;i+=4) s32(ew,m.base+32+i,u32(m.d,i)^m.key);
}
const party=ew=>Array.from({length:Math.min(u8(ew,A.count),6)},(_,i)=>{
  const m=read(ew,A.party+i*100); m.index=i; m.level=u8(ew,m.base+84); m.name=text(ew,m.base+8,10); return m;});

function preview(rom, head, body){
  const h=A.info+28*head, b=A.info+28*body;
  const mix=(i,p,q)=>Math.floor((2*u8(rom,p+i)+u8(rom,q+i))/3);
  // ROM order: hp atk def spe spa spd
  const base=[mix(0,h,b),mix(1,b,h),mix(2,b,h),mix(3,b,h),mix(4,h,b),mix(5,h,b)];
  let t1=u8(rom,h+6); if(t1===0&&u8(rom,h+7)===2) t1=2;
  let t2=u8(rom,b+7); if(t2===t1) t2=u8(rom,b+6);
  const a=text(rom,A.names+11*head,10), z=text(rom,A.names+11*body,10);
  const name=(a.slice(0,Math.ceil(a.length/2))+z.slice(Math.floor(z.length*0.4))).slice(0,10).toUpperCase();
  return {head,body,base,types:[t1,t2],name,typeNames:[...new Set([t1,t2])].map(t=>text(rom,A.types+7*t,7))};
}
function stats(base, m, level, ivs){
  const up=Math.floor(m.pid%25/5), down=m.pid%25%5;
  return base.map((b,i)=>{
    const ev=u8(m.d,m.at.E+i), core=Math.floor((2*b+(ivs>>>5*i&31)+Math.floor(ev/4))*level/100);
    if(i===0) return core+level+10;
    let s=core+5; if(up!==down){ if(i-1===up) s=Math.floor(s*110/100); if(i-1===down) s=Math.floor(s*90/100); }
    return s;
  });
}
const bestIvs=(a,b)=>{let out=(a.ivs&0xC0000000)>>>0; for(let i=0;i<6;i++) out+=Math.max(a.ivs>>>5*i&31,b.ivs>>>5*i&31)*2**(5*i); return out>>>0;};

function owned(ew, iw){
  const list=party(ew).map(m=>[m.species,m.tag]), at=[];
  const st=u32(iw,0x5010), sb1=u32(iw,0x5008)&0x3FFFF;
  if(st>>>24===2) for(let i=0;i<420;i++) at.push((st&0x3FFFF)+4+80*i);
  at.push(sb1+0x2F80, sb1+0x2F80+0x8C, sb1+0x3C98); // both day cares
  for(const o of at) if(u32(ew,o)||u32(ew,o+4)){
    const m=read(ew,o); let sum=0; for(let i=0;i<48;i+=2) sum+=u16(m.d,i);
    if((sum&0xFFFF)===u16(ew,o+28)) list.push([m.species,m.tag]);
  }
  return list.filter(([s])=>SLOTS.includes(s));
}
const allTags=(ew,iw)=>owned(ew,iw).filter(([s,t])=>t);
// Point an unused species slot at this head+body pair
function applySlot(rom, slot, head, body){
  const p=preview(rom,head,body), o=A.info+28*slot;
  s16(rom,A.dex+2*(slot-1),head);             // counts as the head in the Pokedex
  if(slot>=277) s16(rom,A.cry+2*(slot-277),head-1); // uses the head's cry
  copy(rom,o,A.info+28*body,28);
  p.base.forEach((x,i)=>s8(rom,o+i,x)); s8(rom,o+6,p.types[0]); s8(rom,o+7,p.types[1]);
  s8(rom,o+22,u8(rom,A.info+28*head+22));
  putText(rom,A.names+11*slot,p.name,11);
  for(const t of [A.front,A.back,A.pal,A.shiny]) s32(rom,t+8*slot,u32(rom,t+8*body));
  s32(rom,A.learn+4*slot,u32(rom,A.learn+4*body));
  for(let i=0;i<40;i++) s8(rom,A.evo+40*slot+i,0);
  s32(rom,A.icon+4*slot,u32(rom,A.icon+4*head)); s8(rom,A.iconPal+slot,u8(rom,A.iconPal+head));
  for(const t of [A.fc,A.bc]) copy(rom,t+4*slot,t+4*body,4);
  s8(rom,A.elev+slot,u8(rom,A.elev+body));
}
function lz(rom,at,bytes){ // literal-only LZ77, which the GBA BIOS accepts
  s32(rom,at,0x10|bytes.length<<8); let p=at+4;
  for(let i=0;i<bytes.length;i++){ if(i%8===0) s8(rom,p++,0); s8(rom,p++,bytes[i]); }
}
function inject(rom, slot, rgba){ // rgba = 64x64 ImageData.data
  const colors=[], count=new Map(), key=i=>(rgba[i]>>3)|(rgba[i+1]>>3)<<5|(rgba[i+2]>>3)<<10;
  for(let i=0;i<rgba.length;i+=4) if(rgba[i+3]>127) count.set(key(i),(count.get(key(i))||0)+1);
  colors.push(...[...count].sort((a,b)=>b[1]-a[1]).slice(0,15).map(x=>x[0]));
  const dist=(a,b)=>[0,5,10].reduce((s,n)=>s+((a>>n&31)-(b>>n&31))**2,0);
  const pix=(x,y)=>{const i=(y*64+x)*4; if(rgba[i+3]<=127) return 0; const c=key(i);
    let best=0; colors.forEach((d,n)=>{if(dist(c,d)<dist(c,colors[best]))best=n;}); return best+1;};
  const pal=new Uint8Array(32); colors.forEach((c,n)=>{pal[2*n+2]=c&255;pal[2*n+3]=c>>8;});
  const base=A.art+SLOTS.indexOf(slot)*0x2000;
  [false,true].forEach((flip,k)=>{
    const t=new Uint8Array(2048);
    for(let y=0;y<64;y++) for(let x=0;x<64;x++) t[((y>>3)*8+(x>>3))*32+(y&7)*4+((x&7)>>1)]|=pix(flip?63-x:x,y)<<((x&1)*4);
    lz(rom,base+k*0x980,t);
  });
  lz(rom,base+0x1300,pal);
  s32(rom,A.front+8*slot,0x08000000+base); s32(rom,A.back+8*slot,0x08000000+base+0x980);
  s32(rom,A.pal+8*slot,0x08000000+base+0x1300); s32(rom,A.shiny+8*slot,0x08000000+base+0x1300);
}

function bag(ew, iw, change){ // count DNA Fusers; change=-1 uses one
  const sb1=(u32(iw,0x5008)&0x3FFFF), key=u32(ew,(u32(iw,0x500C)&0x3FFFF)+0xF20)&0xFFFF, at=sb1+0x310;
  for(let i=0;i<42;i++) if(u16(ew,at+4*i)===52){
    let q=u16(ew,at+4*i+2)^key;
    if(change){ q+=change; s16(ew,at+4*i+2,q^key);
      if(q<=0){ for(let j=i;j<41;j++) copy(ew,at+4*j,at+4*j+4,4); s16(ew,at+4*41,0); s16(ew,at+4*41+2,key); } }
    return q;
  }
  return 0;
}
function problem(a,b){
  if(a.egg||b.egg) return "Eggs can't be fused.";
  if(a.species>251||b.species>251) return "Only unfused Gen 1 and 2 Pokémon can be fused.";
  if(a.item&&b.item) return "Take the held item off one of them first.";
  if([a.item,b.item].some(i=>i>=121&&i<=132)) return "Take the Mail off first.";
  return "";
}
function fuse(ew, iw, rom, i, j, head, body){
  const list=party(ew), a=list[i], b=list[j];
  if(problem(a,b)) throw new Error(problem(a,b));
  if(!bag(ew,iw,0)) throw new Error("No DNA Fuser in the bag.");
  const tag=head|body<<8, used=owned(ew,iw);
  let slot=(used.find(u=>u[1]===tag)||[])[0];
  if(!slot) slot=SLOTS.find(s=>!used.some(u=>u[0]===s));
  if(!slot) throw new Error(`All ${SLOTS.length} fusion slots are in use.`);
  applySlot(rom,slot,head,body);
  const p=preview(rom,head,body), level=Math.max(a.level,b.level), ivs=bestIvs(a,b);
  const growth=u8(rom,A.info+28*slot+19);
  s16(a.d,a.at.G,slot); s16(a.d,a.at.G+2,a.item||b.item);
  s32(a.d,a.at.G+4,u32(rom,A.exp+growth*404+4*level));
  s32(a.d,a.at.M+4,ivs);
  write(ew,a);
  s16(ew,a.base+30,tag); putText(ew,a.base+8,p.name,10);
  const st=stats(p.base,a,level,ivs);
  s32(ew,a.base+80,0); s8(ew,a.base+84,level); s16(ew,a.base+86,st[0]);
  st.forEach((v,k)=>s16(ew,a.base+88+2*k,v));
  for(let k=j;k<list.length-1;k++) copy(ew,A.party+100*k,A.party+100*(k+1),100);
  for(let k=0;k<100;k++) s8(ew,A.party+100*(list.length-1)+k,0);
  s8(ew,A.count,list.length-1);
  bag(ew,iw,-1);
  return {slot,name:p.name};
}
// What a head+body pair can evolve into: [method, param, newHead, newBody], at most 5
function paths(rom, head, body){
  const own=s=>Array.from({length:5},(_,i)=>{const o=A.evo+40*s+8*i; return [u16(rom,o),u16(rom,o+2),u16(rom,o+4)];})
    .filter(([m,,t])=>(m===1||m===4||m>=7&&m<=10)&&t>0&&t<=251);
  const h=own(head), b=own(body), out=[];
  const hit=(list,m,p,self)=>(list.find(e=>e[0]===m&&(m===4?e[1]<=p:e[1]===p))||[0,0,self])[2];
  for(const [m,p] of [...h,...b].sort((x,y)=>x[0]-y[0]||x[1]-y[1]))
    if(!out.some(e=>e[0]===m&&e[1]===p)) out.push([m,p,hit(h,m,p,head),hit(b,m,p,body)]);
  return out.slice(0,5);
}
// Run often: relabels evolved fusions, then fills in the game's evolution table for the party
function evolve(ew, iw, rom, state, apply){
  for(const m of party(ew)){
    const r=state.reserved.get(m.species);
    if(r&&r.from.has(m.tag)) s16(ew,m.base+30,r.tag);
  }
  const have=owned(ew,iw).filter(u=>u[1]);
  for(const [s,t] of have) apply(s,t);
  for(const m of party(ew)){
    if(!m.tag||!SLOTS.includes(m.species)) continue;
    paths(rom,m.tag&255,m.tag>>8).forEach(([method,param,head,body],i)=>{
      const tag=head|body<<8;
      let slot=(have.find(u=>u[1]===tag)||[])[0]
        ||[...state.reserved].find(([s,r])=>r.tag===tag&&!have.some(u=>u[0]===s))?.[0]
        ||[...SLOTS].reverse().find(s=>!state.reserved.has(s)&&!have.some(u=>u[0]===s));
      if(!slot) return;
      let r=state.reserved.get(slot);
      if(!r||r.tag!==tag) state.reserved.set(slot,r={tag,from:new Set()});
      r.from.add(m.tag);
      apply(slot,tag);
      const o=A.evo+40*m.species+8*i;
      s16(rom,o,method); s16(rom,o+2,param); s16(rom,o+4,slot);
    });
  }
}
return {paths,evolve,A,SLOTS,owned,party,preview,stats,bestIvs,problem,allTags,applySlot,inject,bag,fuse,text};
})();
if (typeof module!=="undefined") module.exports=Fusion;
