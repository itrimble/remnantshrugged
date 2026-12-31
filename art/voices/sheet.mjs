// Every spoken piece of the script -> sheet.json. key = fnv1a(who|text), the same rule the game uses.
import fs from 'node:fs';
const S=process.argv[2]+'/src/story/';
const C={};for(const f of ['mudflat','causeway','inner','gate']){const m=await import(S+f+'.js');for(const k in m)if(m[k]?.nodes)C[k]=m[k];}
export const hash=(s)=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}return (h>>>0).toString(16).padStart(8,'0');};
const VOICE={'Mara Solis':'mara','Nadia Rook':'nadia','Sgt. Hal Kestrel':'kestrel','Dr. Tomas Vance':'vance','Calder desk':'desk','Brother Oake':'oake','Corporal Osei':'osei','Tally':'tally','Recorder':'renn'};
// Said-aloud forms. The screen keeps the written ones.
const SAY=[[/Breaker B-2/g,'Breaker B two'],[/BREAKER B-2/g,'BREAKER B TWO'],[/'09 flood/g,'oh-nine flood'],[/Four-one-oh-eight/g,'Four, one, oh, eight'],
 [/4471\/1 TO 4471\/4/g,'FOUR FOUR SEVEN ONE, ONE TO FOUR'],[/4471/g,'FOUR FOUR SEVEN ONE'],[/00:41/g,'ZERO ZERO FORTY-ONE'],[/02:10/g,'ZERO TWO TEN'],[/02:00/g,'ZERO TWO HUNDRED'],[/23:52/g,'TWENTY-THREE FIFTY-TWO'],
 [/VARGA, I\./g,'VARGA, I.'],[/HALL: 0\./g,'HALL: ZERO.'],[/\bMs\. /g,'Miz '],[/^\.\.\./,''],[/"/g,'']];
// Acting notes: node -> cue placed before the line.
const CUE={
 mara:{hello:'[warm, unhurried]',why2:'[smooth, brushing it off]',stakes:'[quietly serious]',stakes2:'[dry, amused]',riders2:'[light]',sell:'[interested, casual]',sold:'[pleased, soft]',renn:'[a pause, then steady and careful]',renn2:'[cold, quiet]'},
 nadia:{hello:'[annoyed, calling out]',renn:'[flat, matter-of-fact]',renn2:'[bitter]',squeeze:'[resentful]',friend:'[wry]',cold:'[cold]'},
 kestrel:{hello:'[loud, tired, wary]',hands:'[weary]',letter:'[quiet, bitter laugh]',penny:'[slowly, working it out]',takes:'[ashamed, tired]',turned:'[furious]',oops:'[alarmed]',hands_after:'[grim]',pass:'[gruff]'},
 vance:{hello:'[nervous, very polite]',look:'[hesitant]',renn:'[quiet, guilty]',confess:'[confessing, low voice]',signed:'[shaky laugh]',told:'[urgent]',toolate:'[horrified, quiet]',rob:'[frightened, fast]'},
 oake:{hello:'[hushed]',pressure:'[low, dry]',nine:'[stunned]',typed:'[ashamed, quiet]',open:'[warm]',threat:'[furious, quiet]',cranked:'[raising his voice to a crowd]',witness:'[afraid]'},
 osei:{stay:'[shocked]',dead:'[holding back tears]',leaving:'[cheerful]'},
 linePump:{caught:'[long pause, suspicious]',accepted:'[cool, patient]',angry:'[bright, professional]'},
 shrine:{mara_new:'[calm, almost kind]',mara_known:'[quiet]',ticks:'[calm]',offer:'[calm, reasonable]',plank:'[small smile]'}};
const out=new Map();
function add(conv,node,who,raw){
  const v=VOICE[who]; if(!v) return;                       // HUD text is seen, not said
  const parts=[];
  if(conv==='nadia'&&node==='tape'){                       // two voices on one recording
    parts.push(['mara','You made good time. Mind the third plank, it lies.','[friendly, scripted]'],['renn',raw.match(/"Renn[^"]+"/)[0].slice(1,-1),'[tired, talking to a recorder]']);
  } else {
    let t=raw.replace(/\[[^\]]+\]/g,'\n\n').replace(/\n\s*\n+/g,'\n\n').trim(); if(!t) return;
    if(v==='tally') t=t.replace(/\n(?!\n)/g,'\n').trim();
    parts.push([v,t,(CUE[conv]||{})[node]||'']);
  }
  const key=hash(who+'|'+raw);
  if(out.has(key)) return;
  out.set(key,{key,conv,node,who,raw,parts:parts.map(([voice,t,cue])=>{for(const [a,b] of SAY)t=t.replace(a,b);
    if(voice==='tally') t=t.toLowerCase().replace(/(^|[.:?!]\s+|\n)([a-z])/g,(m)=>m.toUpperCase()).replace(/\bi\b/g,'I').replace(/\bb two/g,'B two').replace(/varga/gi,'Varga').replace(/calder mutual/gi,'Calder Mutual');
    return {voice,text:t.trim(),cue};})});
}
for(const [c,conv] of Object.entries(C))for(const [n,node] of Object.entries(conv.nodes)){
  const segs=typeof node.say==='string'?[node.say]:(node.say||[]).map(s=>s.t);
  const whos=typeof node.who==='string'?[node.who]:Array.isArray(node.who)?[...new Set(node.who.map(w=>w.t))]:[conv.name,...(conv.alt?[conv.alt.name]:[])];
  for(const w of whos)for(const t of segs)add(c,n,w,t);
}
const a=[...out.values()];fs.writeFileSync('sheet.json',JSON.stringify(a,null,1));
const ch={};for(const x of a)for(const p of x.parts)ch[p.voice]=(ch[p.voice]||0)+p.text.length;console.log(a.length,ch);
for(const x of a.filter(x=>x.parts.some(p=>['tally','renn','desk'].includes(p.voice))))console.log(x.conv,x.node,JSON.stringify(x.parts));
