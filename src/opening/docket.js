// Calder prints the default even when the adjuster declines to give a
// number. Read the signed copy from the ledger. Never write a second order.
export function docket() {
  const node=document.createElement('aside');
  node.id='carbon-copy';
  node.hidden=true;
  node.setAttribute('aria-hidden','true');
  node.innerHTML=`
    <div class="paper">
      <header><b>Calder Mutual</b><span></span></header>
      <section><div><strong></strong><small></small></div><em></em></section>
      <footer></footer>
    </div>
    <div class="tide"><i></i>LOW WATER <b>02:10</b></div>`;
  const css=document.createElement('style');
  css.textContent=style;
  document.head.append(css);
  document.body.append(node);
  const field=s=>node.querySelector(s);
  let previous='',tide=0,mark=false,blacked=false;
  function show(name,order,count) {
    if(previous===name)return;
    previous=name;
    node.hidden=!name;
    node.dataset.kind=name;
    if(!order)return;
    const pump=order.id==='4471/3';
    field('header span').textContent=order.id;
    field('strong').textContent=pump?'Open breaker B-2':'Occupants';
    field('em').textContent=pump?'Accepted':order.body.split('OCCUPANTS: ')[1];
    field('small').textContent=pump?(name==='pump-iso'?'G3 motor live':'South alcove'):count==='refused'?'No count given':
      count==='told'?'Reported by voice   43':'Reported by voice   0';
    field('footer').textContent=order.stamp;
  }
  function curtain(active) {
    if(blacked===active)return;
    blacked=active;
    document.body.classList.toggle('blackout',active);
  }
  return {
    clear() {
      tide=0;
      mark=false;
      curtain(false);
      show('');
    },
    update(dt,key,clock,game) {
      const {state,ui,engine,dialogue}=game;
      const s=state.story;
      if(state.area!=='causeway')tide=0;
      if(!engine.active||ui.menu||state.health<=0||state.ending) {
        curtain(false);
        show('');
        return;
      }
      const change=key==='lineCamp.change';
      const {voice,spoken}=dialogue;
      // Keep the answer and the next choice reachable when the picture cuts.
      curtain(change && (spoken ? voice.mine && voice.seconds()>.62 : clock>.42 && clock<1.62));
      if(key==='kestrel.word'){
        if(!mark && (spoken? !voice.mine && voice.seconds()>=6.55 : clock>=6.55)){
          mark=true;
          tide=4.1;
        }
      } else {
        // An impatient player still learns the tide from Kestrel's last line.
        if(game.turn==='kestrel.word'&&!mark)tide=3.4;
        mark=false;
      }
      if(tide>0&&state.area==='causeway'&&(!ui.modal||key==='kestrel.word')){
        tide=Math.max(0,tide-dt);
        show('tide');
        return;
      }
      const hall=key.startsWith('lineCamp.')&&['told','empty','refused','zero','zero2'].includes(key.slice(9));
      const elapsed=spoken ? (voice.mine ? 0 : voice.seconds()) : clock;
      const isolated=key==='vance.iso' && s.b2==='iso' && elapsed>9.04 && elapsed<13.05;
      const b2=isolated || (key.startsWith('linePump.') && key!=='linePump.angry');
      const copy=hall||b2 ? state.workOrders?.find(row=>row.id===(hall?'4471/2':'4471/3')):null;
      if(copy) {
        const close=key==='lineCamp.zero'||key==='lineCamp.zero2';
        const reading=key==='lineCamp.told' && spoken && voice.mine;
        show(hall ? (reading?'hall-wait':close?'hall-close':'hall-'+s.count) :
          isolated?'pump-iso':'pump-order',copy,s.count);
        return;
      }
      show('');
    },
  };
}

const style=`
#carbon-copy{position:fixed;right:max(3vw,26px);top:max(3.5vh,24px);z-index:36;pointer-events:none;
  font:clamp(12px,1vw,17px)/1.3 var(--mono);color:#ffe3a8;filter:drop-shadow(0 6px 14px #02040bb8)}
#carbon-copy[hidden],#carbon-copy>div{display:none}
#carbon-copy:is([data-kind^=hall],[data-kind^=pump]) .paper{display:block}
#carbon-copy[data-kind=tide] .tide{display:flex}
#carbon-copy .paper{
  position:relative;border-radius:1px;transform:rotate(1.4deg);width:23em;padding:.92em 1.2em .78em 2em;
  color:#312921;
  background:
    radial-gradient(circle at .71em .65em,#171b20 2.8px,#aea084 3.3px,transparent 4px) 0 0/1.48em 1.47em repeat-y,
    repeating-linear-gradient(to bottom,#402d1410 0 1px, transparent 1px 3px),
    linear-gradient(108deg,#c6b492,#f2e8cd 12%,#ebddbd 57%,#cfbf9b 96%,#ac9574);
  box-shadow:inset 0 0 18px #79521c24,0 2px #735d3a,1px 4px #d1c5a4,2px 5px #493b2b;
}
#carbon-copy .paper::before{content:'';position:absolute;top:0;bottom:0;left:1.46em;border-left:1px dashed #6445246b}
#carbon-copy header,#carbon-copy section{display:flex;align-items:center;justify-content:space-between;gap:.55em}
#carbon-copy header{border-bottom:3px double #403321;padding-bottom:.27em;text-transform:uppercase;letter-spacing:.1em}
#carbon-copy header b{font:small-caps bold 1.07em var(--serif);letter-spacing:.05em}
#carbon-copy section{padding:.38em .27em .36em 0;min-height:4.72em}
#carbon-copy strong{font:1.64em/1.1 var(--serif)}
#carbon-copy small{display:block;margin-top:.28em;font-size:.88em;white-space:pre-wrap}
#carbon-copy em{font:3.2em/1 var(--mono);color:#8e3020;transform:rotate(-7deg);border:2px solid #8e3020bb;padding:.02em .21em}
#carbon-copy[data-kind^=pump] em{font:bold .97em/1 var(--mono);text-transform:uppercase;padding:.48em .38em}
#carbon-copy[data-kind^=pump] strong{font-size:1.32em}
#carbon-copy footer{border-top:1px solid #403321;padding-top:.5em;text-align:right;letter-spacing:.05em;font-size:.92em}
#carbon-copy .tide{background:linear-gradient(90deg,#091318d9,#0c1217ea);border-left:2px solid #edb564;
  color:#f8d6a3;padding:.7em 1.08em;align-items:center;gap:1.1em;letter-spacing:.1em}
#carbon-copy[data-kind=tide]{top:5.6vh;left:4vw;right:auto}
#carbon-copy .tide b{color:white;font-size:1.63em;font-weight:400;letter-spacing:.03em}
#carbon-copy .tide i{border:1px solid;display:block;border-radius:100%;width:1.62em;height:1.62em;
  background:linear-gradient(to top,#51c1da77 34%,#fff1b0 34% 40%,transparent 40%)}
body.blackout::before{content:'';position:fixed;inset:0;background:#020403;z-index:24;pointer-events:none}
body.blackout :is(#ear-line,#work-order,#hud,#toast){visibility:hidden}
body:has(#carbon-copy[data-kind^=hall],#carbon-copy[data-kind^=pump]) #work-order{opacity:0;animation:none}
#carbon-copy[data-kind=hall-wait] .paper{display:none}
@media(min-width:740px) and (min-height:470px){
  #carbon-copy[data-kind=hall-close]{font-size:min(2vw,3.1vh,36px);right:23vw;top:12vh}
  #carbon-copy[data-kind=hall-close] .paper{transform:rotate(-1.8deg)}
}
@media(max-width:739px),(max-height:469px){
  #carbon-copy:is([data-kind^=hall],[data-kind^=pump]){font-size:10px;right:10px;top:10px}
  #carbon-copy .paper{width:min(49vw,24em);transform:none;padding:.52em .79em .55em 1.73em}
  #carbon-copy .paper header b,#carbon-copy .paper footer{display:none}
  #carbon-copy strong{font-size:1.4em}
  #carbon-copy small{font-size:1em}
  #carbon-copy[data-kind^=pump] .paper section{display:block}
  #carbon-copy[data-kind^=pump] .paper em{display:inline-block;margin-top:.44em}
  #carbon-copy[data-kind^=pump] .paper header{display:none}
  #carbon-copy[data-kind^=pump] .paper small{display:none}
  #carbon-copy[data-kind=tide]{top:9px;left:10px;font-size:10px}
}
@media(prefers-reduced-motion:no-preference){
  #carbon-copy:not([hidden]){animation:carbon-in .22s ease-out}
  @keyframes carbon-in{from{opacity:.88;transform:translateY(-.55em)}}
}
`;
