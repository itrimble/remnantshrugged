export const viewStyle = `
.adjuster {
  --aj-amber: #f6c170; --aj-wire: #90c7c5; --aj-ink: #0a1116;
  position: relative; isolation: isolate; min-width: 0; min-height: 0; overflow: hidden;
  display: flex; flex-direction: column; container-type: inline-size;
  background: #0b1116; color: #f2ecdc; font: 12px/1.3 var(--mono, ui-monospace, monospace);
}
.aj-lens {
  position:relative; width:100%; min-height:0; flex:1; overflow:hidden; cursor:grab; touch-action:pan-y; container-type:size;
  background:radial-gradient(ellipse at 33% 39%, #8d694235, transparent 56%),
    radial-gradient(ellipse at 63% 40%, #385054, #19272a 51%, #0b1318 85%);
}
.aj-lens:active {cursor:grabbing}
.aj-lens::before, .aj-lens::after {content:""; position:absolute; inset:0; pointer-events:none}
.aj-lens::before {
  background-image:linear-gradient(#bce9ee0e 1px, transparent 1px),linear-gradient(90deg,#bce9ee0e 1px,transparent 1px);
  background-position:center; background-size:38px 38px;
}
.aj-lens::after {box-shadow: inset 0 0 65px #03080c65; background:linear-gradient(0deg,#0b1116,transparent 12%)}
.aj-dial {
  position:absolute; width:min(78%,86cqh); top:48%; left:50%; transform:translate(-50%,-50%); aspect-ratio:1;
  border:1px solid #eed19242; border-radius:50%; box-shadow:0 0 0 7px #e7cc900a, 0 0 0 8px #e7cc9020;
}
.aj-dial::after {content:'';position:absolute; inset:-4%; border-radius:50%; background:repeating-conic-gradient(#f7db974d 0 .28deg,transparent .28deg 3deg);mask:radial-gradient(closest-side,transparent 98%,#000 98%)}
.aj-lens canvas,.aj-poster {position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain;pointer-events:none}
.is-live .aj-poster,.is-still .aj-help,.adjuster:not(.is-live) .aj-reticle,.adjuster:not(.is-live) .aj-caption {display:none}
.aj-print {display:none;position:absolute;pointer-events:none}
.is-file[data-expression] .aj-print {
  display:block; width:min(152cqh,176cqw); height:auto; max-width:none;
  top:50%;left:50%;transform:translate(-46%,-48.6%);
  clip-path:polygon(23% 13%,73% 13%,73% 36%,82% 36%,82% 78%,71% 78%,71% 86%,20% 86%,20% 78%,14% 78%,14% 35%,23% 35%);
  mask-image:radial-gradient(ellipse 34% 51% at 46% 56%,#000 59%,transparent 98%),
    linear-gradient(transparent 13%,#000 17% 79%,transparent 86%);
  mask-composite:intersect;
}
.adjuster.is-file[data-expression] .aj-lens canvas,
.adjuster.is-file[data-expression] .aj-poster,
.adjuster.is-file[data-expression] .aj-reticle {visibility:hidden}
.aj-plate {position:absolute; top:0; left:0; right:0; display:flex; align-items:flex-start; justify-content:space-between; padding:4%; pointer-events:none; text-shadow:0 2px 5px #000}
.aj-stamp,.aj-number {display:flex;flex-direction:column; color:#e4dac6; text-transform:uppercase; letter-spacing:.1em; font-size:clamp(10px,2cqw,13px)}
.aj-number {text-align:right}
.aj-number b {color:var(--aj-amber);font-size:clamp(15px,3.35cqw,23px);letter-spacing:.08em}
.aj-stamp b {text-transform:none; letter-spacing:.012em; font:clamp(20px,5cqw,34px)/1.2 var(--serif,Georgia,serif);color:#fcf7e7; margin-bottom:4px}
.aj-reticle {position:absolute; width:3.15%; aspect-ratio:1; border-radius:50%; border:1.5px solid #fff7cf; transform:translate(-50%,-50%); box-shadow:0 0 4px 1px #051316, 0 0 11px #ffd667; pointer-events:none}
.aj-caption,.aj-help {z-index:1;position:absolute;bottom:3%;color:#ccdbd5;font-size:clamp(10px,2.1cqw,13px);letter-spacing:.055em; text-shadow:0 1px 4px #000; pointer-events:none}
.aj-caption {left:4%;color:var(--aj-amber);text-transform:uppercase}
.aj-caption::before {content:'';display:inline-block;width:.57em;height:.57em;margin-right:8px;vertical-align:.085em;border:1px solid;transform:rotate(45deg)}
.aj-help {right:4%}
.aj-tools:not([hidden]) {display:flex;justify-content:space-between;gap:3px;padding:5px 2%;background:#0b1116;border-top:1px solid #f0e0c426}
.aj-tools .aj-mode {appearance:none; border:1px solid transparent; background:none; box-shadow:none; border-radius:2px; cursor:pointer;color:#ccdbd5;min-width:0;flex:auto; min-height:40px; margin:0; padding:7px 3px; font:inherit; font-size:clamp(11px,2.28cqw,14px); letter-spacing:.025em}
.aj-tools .aj-mode[aria-pressed=true] {border-color:#dab06e9e; background:#bf8b3e24;color:#ffcf84}
.aj-tools .aj-mode:focus-visible,.aj-tools .aj-mode:hover {outline:1px solid #ecc785; outline-offset:-3px}
.aj-tools .aj-reset {font-size:20px}
.adjuster[data-view=scan] .aj-lens {background:radial-gradient(ellipse at 48% 42%, #163237,#0a161d 66%,#0b1116)}
.adjuster[data-view=scan] .aj-dial {border-color:#7ec9d02e;top:50%}
.adjuster[data-view=body] .aj-lens::after,.adjuster[data-view=scan] .aj-lens::after {background:none}
.adjuster[data-view=body] .aj-reticle {width:2.3%}
.adjuster[data-view=cuff] .aj-reticle {width:8.5%;border-width:2px}
.adjuster[data-view=cuff] .aj-plate {background:linear-gradient(180deg,#040b0dd6,transparent)}
@container(max-width:370px) {
  .aj-stamp span,.aj-number span {display:none}
  .aj-tools:not([hidden]) {gap:0;padding:3px}
  .aj-tools .aj-mode {letter-spacing:0;padding-inline:1px}
  .aj-stamp b {font-size:18px}
}
`;
