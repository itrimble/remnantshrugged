// The player's own lines -> ines.json
import fs from 'node:fs';
const g=process.argv[2],E=await import(g+'/src/story_engine.js'),{lineKey}=await import(g+'/src/voice.js');
const SAY=[[/\[[^\]]+\]/g,''],[/\bB-2\b/g,'B two'],[/\bG3\b/g,'G three'],[/"/g,'']];
const out=new Map();
for(const [id,c] of Object.entries(E.CONVS))for(const [k,n] of Object.entries(c.nodes))for(const o of n.opts||[]){
  let t=o.t;for(const [a,b] of SAY)t=t.replace(a,b);t=t.trim();const key=lineKey('Varga',o.t);
  if(t&&!out.has(key))out.set(key,{key,conv:id,node:k,raw:o.t,text:t});}
fs.writeFileSync('ines.json',JSON.stringify([...out.values()],null,1));console.log(out.size);
