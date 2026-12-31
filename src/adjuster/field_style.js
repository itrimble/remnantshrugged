// Each 384 × 256 plate gets a small bleed so fractional pixel boundaries
// never pull a line out of the next tile. The label stays outside the image.
export const fieldStyle = `
.ps-photo { position:relative; display:block; min-height:0; min-width:0; pointer-events:none;
  overflow:hidden; container-type:size; background:linear-gradient(125deg,#223238,#0d141c) }
.ps-symbol {position:absolute; inset:18% 22%; color:#f3ca86}
.ps-symbol svg {width:100%; height:100%}
.ps-photo[data-art]::before {
  content:'';position:absolute;z-index:1;left:50%;top:50%;transform:translate(-50%,-50%);
  width:max(102cqw,153cqh);height:max(68cqw,102cqh);
  background-image:url('./images/field.webp');background-size:400% 400%;background-position:var(--x) var(--y);
}
.ps-photo::after {content:'';position:absolute;inset:0;z-index:2;box-shadow:inset 0 0 28px #03060742;
  background:linear-gradient(to bottom,transparent 65%,#0a1017a8)}
.ps-skills .ps-grid.four .ps-tile { display:grid;grid-template:1fr auto auto/minmax(0,1fr);min-width:0;
  background:#0c1318; border-color:#bdc7bf52; border-radius:2px }
.ps-skills .ps-grid.four .ps-name {font-size:clamp(12px,1.21vw,17px);color:#f0eee5;line-height:1.2; padding:clamp(7px,1.42vh,15px) 1px clamp(6px,1.2vh,11px)}
.ps-skills .ps-grid.four .ps-pips { padding:0 10% clamp(11px,2vh,22px) }
.ps-skills .ps-pips i { max-width:30px; height:6px; background:#485056 }
.ps-skills .ps-pips i.on {background:#f8bd66}
.ps-skills .ps-grid.four .ps-tile.sel {border-color:#ffe4ae; background:#2c2418;box-shadow:0 0 0 1px #ffe4ae}
.ps-skills .ps-grid.four .ps-tile:not(.sel) .ps-photo {filter:brightness(.88)}
.ps-skills .ps-hero {overflow:hidden; flex-basis:clamp(75px,22vh,210px); border-bottom:2px solid #ebb966}
.ps-skills .ps-hero .ps-photo {position:absolute;inset:0}
.ps-skills .ps-side h3 {font:clamp(24px,2.4vw,37px)/1.13 var(--serif)}
.ps-skills .ps-side p {line-height:1.35; margin-bottom:clamp(7px,1.4vh,14px)}
.ps-skills .ps-side .ps-complete {color:#ffd08a;font:14px var(--mono)}
.ps-skills .ps-side .ps-act.off {opacity:1;color:#afb5b4; border-color:#a3b4b23d}
.ps-skills .ps-credit {display:flex;align-items:center; gap:10px}
.ps-skills .ps-credit b {font-size:21px;color:#ffd391;font-weight:400}
.ps-skills .ps-chip {z-index:1}
.ps-skills .ps-grid.four .ps-tile::before {z-index:1}
.ps-implants .ps-grid.four .ps-tile {padding-top:0;background:#0c1418}
.ps-implants .ps-photo {height:100%;width:100%}
.ps-implants .ps-tile.dim:not(.sel) .ps-photo {filter:saturate(.65) brightness(.82)}
.ps-implants .ps-grid.four .ps-tile .ps-name {padding:4px 0 1px}
.ps-implants .ps-grid.four .ps-tile.live {background:linear-gradient(0deg,#143b38,#091314)}
.ps-implants .ps-grid.four .ps-tile .ps-node {z-index:1;top:4px;left:4px;background:#081014bd;color:#fef7e1; padding:2px 5px}
.ps-implants .ps-grid.four .ps-tile .ps-node.sel {background:#edbe76;color:#14100c}
.ps-implants .ps-tile .ps-chip {z-index:1}
@media(max-height:640px) {
  .ps-skills .ps-hero {flex-basis:15vh; margin-bottom:8px}
  .ps-skills .ps-grid.four .ps-name {padding-block:5px}
  .ps-skills .ps-grid.four .ps-pips {padding-bottom:9px}
  .ps-skills .ps-side p {font-size:14px}
  .ps-skills .ps-facts div {padding:4px 0}
}
@media(max-width:940px) {
  .ps-skills .ps-meter {display:none}
  .ps-skills .ps-side {padding-left:12px}
  .ps-skills .ps-list {padding-right:12px}
  .ps-skills .ps-grid.four {gap:5px}
  .ps-skills .ps-grid.four .ps-name {font-size:clamp(10px,1.4vw,13px)}
}
@media(max-height:465px) {
  .ps-skills .ps-hero {display:none}
  .ps-skills .ps-side .ps-kind {margin-bottom:6px}
}
@media(max-width:660px) {
  #inv-modal .sheet.ps-skills {height:94vh; grid-template:auto minmax(124px,38%) minmax(80px,1fr) auto / 1fr}
  .ps-skills .ps-list {padding:9px 2px}
  .ps-skills .ps-grid.four {grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:1fr;height:100%}
  .ps-skills .ps-grid.four .ps-tile {min-height:68px}
  .ps-skills .ps-side {border:0;border-top:1px solid #acaea954;padding:9px 2px}
  .ps-skills .ps-hero {display:none}
  .ps-skills .ps-side p {font-size:14px; margin-bottom:5px}
  .ps-skills .ps-top {padding:0 1px 5px;gap:5px;align-items:center}
  .ps-skills .ps-credit {font-size:10px;gap:4px;line-height:1.15}
  .ps-skills .ps-tabs {gap:0}
  .ps-skills .ps-tab {padding:0 5px;min-height:34px;display:flex;align-items:center;margin:0;letter-spacing:.055em;font-size:12px}
  .ps-skills .ps-grid.four .ps-name {word-spacing:-2px;letter-spacing:-.05em; padding-block:4px;}
  .ps-skills .ps-grid.four .ps-pips {padding:0 7px 7px;gap:2px}
  .ps-skills .ps-grid.four .ps-pips i {height:4px}
  .ps-skills .ps-chip {font-size:10px;top:2px;right:2px}
}
@media(prefers-reduced-motion:reduce) {
  .ps-tile {transition:none}
  .ps-tile.sel {transform:none}
}
`;
