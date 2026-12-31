export const pulseStyle = `
#rider-pulse {
  --lamp:#ffb055; --stroke:0;
  position:fixed; inset:0; z-index:32; pointer-events:none; user-select:none;
  font:clamp(12px,1vw,16px)/1.2 var(--mono); color:#fffbf3;
}
#rider-pulse[hidden],body.scoped #rider-pulse,body:has(.menu.on,.modal.on) #rider-pulse {display:none}
#rider-pulse::before {
  content:''; position:absolute; inset:0; opacity:calc(var(--stroke) * .25);
  background:radial-gradient(ellipse closest-side,transparent 73%, transparent 92%, var(--lamp) 145%);
}
.rp-rail {
  position:absolute; right:clamp(14px,2.7vw,60px); top:25%;
  display:grid;grid-template-columns:5.6em auto; align-items:center; gap:.65em;
  padding:.75em 1em .75em 2.7em; border-right:2px solid var(--lamp);
  background:linear-gradient(100deg,transparent,#08141cc4 21%,#071116ed 86%,#071116d6);
  text-shadow:0 1px 3px #000; min-width:18em;
}
.rp-dial {position:relative; aspect-ratio:1; color:var(--lamp); filter:drop-shadow(0 1px 4px #020a10)}
.rp-dial > svg {position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.rp-dial > i {position:absolute;inset:26% 27% 28%;display:flex;align-items:center}
.rp-dial > i svg {width:100%;height:100%}
.rp-dial > small {position:absolute; bottom:.05em; font-size:.82em; text-align:center; left:0; right:0; letter-spacing:.07em}
.rp-dial .rp-sweep {transform-origin:center;transform:rotate(var(--sweep))}
.rp-route {display:flex; align-items:center; justify-content:space-between; gap:1em; text-transform:uppercase;
  color:var(--lamp); font-size:.84em; letter-spacing:.11em}
.rp-route b {font-weight:500; color:#f5f3ea}
.rp-name {font:2em/1.15 var(--serif);margin:.075em 0 .1em}
.rp-effect:not(:empty) {font:italic 1.07em/1.14 var(--serif); max-width:12.5em; margin:0 0 .45em; color:#f4edde}
.rp-effect::first-letter {text-transform:uppercase}
.rp-meter {display:flex;justify-content:space-between; align-items:center; gap:1em; color:#e0e9e6; font-size:.88em}
.rp-meter span:last-child {color:var(--lamp)}
.rp-sense {margin:.65em 0 0; height:3px; background:#c7d4d738; overflow:hidden}
.rp-sense div {height:100%; transform-origin:left; background:var(--lamp)}
.rp-bubbles {display:none}
#rider-pulse[data-id=tidelung] .rp-bubbles {display:block}
@media(max-height:520px) {
  .rp-rail {top:23%; font-size:11px; padding:.46em .65em .46em 1.5em;min-width:16em; grid-template-columns:4.65em auto}
}
@media(max-width:650px) {
  .rp-rail {top:19%; font-size:11px; padding:.55em .6em .55em 1.4em;min-width:0; grid-template-columns:3.8em auto;gap:.3em}
  .rp-name {font-size:1.55em}
  .rp-route {font-size:9px;gap:.5em}
  .rp-meter {font-size:10px;gap:.5em}
}
@media(max-width:1090px), (max-height:630px) {
  body:has(#ear-line:not([hidden])) .rp-rail {top:max(144px, 26%)}
}
@media(max-height:530px) {
  body:has(#ear-line:not([hidden])) .rp-rail {top:120px}
}
@media(max-width:630px) {
  body:has(#ear-line:not([hidden])) .rp-rail {
    right:9px;top:110px;display:block;width:min(43vw,15em);padding:.5em .65em .5em 1em;
    background:linear-gradient(100deg,#0b1821aa,#061118f0);
  }
  body:has(#ear-line:not([hidden])) .rp-dial {display:none}
}
@media(prefers-reduced-motion:reduce) {
  #rider-pulse::before {display:none}
}
`;
