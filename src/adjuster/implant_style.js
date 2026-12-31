export const implantStyle = `
#inv-modal:has(.ps-implants) {
  z-index: 65; background:radial-gradient(95% 112% at 70% 45%, #213135, #0a1116 65%, #060a0d);
}
#inv-modal .sheet.ps-implants {
  width:min(1380px,94vw); height:min(850px,94vh);
  grid-template-columns:minmax(0,1.07fr) minmax(0,1fr);
  column-gap:clamp(18px,3.4vw,56px);
}
.ps-implants .ps-top {align-items:center; margin-bottom:clamp(6px,1.6vh,18px)}
.ps-implants .ps-meters {margin-left:auto}
.ps-return {
  background:none; border:1px solid #dcc9a35e; color:#f5ddb2; letter-spacing:.04em; cursor:pointer;
  font:13px var(--mono); padding:8px 14px; border-radius:2px; min-height:36px
}
.ps-return:hover { background:#ead2a216 }
.ps-implants .ps-list {display:flex; flex-direction:column; padding:0 4px 10px; min-width:0; min-height:0}
.ps-rider-head {display:flex; gap:10px; align-items:center; padding:clamp(8px,1.4vh,18px) 0 clamp(11px,2vh,21px); font:clamp(11px,1.03vw,14px) var(--mono); text-transform:uppercase; letter-spacing:.086em; color:#eed4a5}
.ps-rider-head b {margin-left:auto; font-weight:400; color:#bad0cf}
.ps-implants .ps-node {font:11px var(--mono); letter-spacing:.06em; color:#a8aba7;position:absolute; left:10px;top:9px}
.ps-node.ninth {position:static; width:7px; height:7px; border:1px solid #b3a6908c; border-radius:50%;background:#5b3329}
.ps-implants .ps-grid.four {grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(5px, .74vw, 11px)}
.ps-implants .ps-grid.four .ps-tile {
  min-height:clamp(100px,17.3vh,163px); align-items:center; justify-content:center;
  border-radius:3px; border-color:#8395995c;
  background:linear-gradient(167deg,#26363cc4,#141c21 78%); box-sizing:border-box;
  display:grid;grid-template:1fr auto auto / minmax(0,1fr); padding:9px 1px 10px;
}
.ps-implants .ps-grid.four .ps-tile::before {height:2px;background:#748488;opacity:.27}
.ps-implants .ps-grid.four .ps-tile.live {background:linear-gradient(144deg,#265054bd,#0d272c)}
.ps-implants .ps-grid.four .ps-tile.sel {
  border-color:#ecc278; background:radial-gradient(ellipse at 52% 15%,#8e672a77,#231e17 90%);
  box-shadow:inset 0 0 16px #dc9d3721,0 3px 13px #0005; transform:none
}
.ps-implants .ps-grid.four .ps-tile.sel::before {background:#f2bd67;opacity:1}
.ps-implants .ps-tile .ps-icon {
  position:static; margin:0 auto; align-self:center; width:clamp(30px,5.7vh,64px); height:auto;aspect-ratio:1;
  color: #f7cf87; opacity:1; filter:drop-shadow(0 2px 6px #10100f)
}
.ps-implants .ps-tile.dim:not(.sel) .ps-icon {color:#abb8b9;opacity:.75}
.ps-implants .ps-tile.live .ps-icon,.ps-implants .ps-tile.live .ps-state {color:#82f4db}
.ps-implants .ps-tile .ps-name {padding:0 2px;margin:0;color:#e0e7e5; font:clamp(12px,1.15vw,16px)/1.25 var(--mono); letter-spacing:-.02em}
.ps-implants .ps-tile.sel .ps-name,.ps-implants .ps-tile.sel .ps-node {color:#ffdfa4}
.ps-implants .ps-tile .ps-state {font:clamp(10px,.92vw,12px)/1.25 var(--mono);margin:4px 0 0;padding:0; color:#bfcccb}
.ps-implants .ps-tile .ps-chip {left:auto;right:4px;top:4px;font-size:10px; padding:2px 5px}
.ps-implants .ps-tile.pick .ps-icon {transform:translateY(4px)}
.ps-implants .ps-side {padding:clamp(13px,2.3vh,24px) 0 0; margin:clamp(12px,2.7vh,30px) 0 0; border-top:1px solid #d8c69d57; border-left:0; overflow:visible; flex:1}
.ps-rider-title {display:flex;align-items:center;justify-content:space-between;gap:12px; margin-bottom:clamp(6px,1vh,12px)}
.ps-rider-title h3 {font-size:clamp(25px,4vh,42px);letter-spacing:-.02em}
.ps-rider-title .ps-kind {margin:0; font:12px var(--mono); letter-spacing:.12em; text-transform:uppercase; color:#f6c780}
.ps-rider-title .muted {color:#bfcac8}
.ps-implants .ps-side p {font-size:clamp(15px,2.08vh,20px);line-height:1.4;color:#dedfd9; margin:0 0 clamp(8px,1.5vh,18px)}
.ps-implants .ps-side p.quiet {border-left:2px solid #dfb167; padding:6px 14px;color:#f1d8ad;font-size:clamp(14px,1.85vh,18px)}
.ps-implants .ps-facts {display:flex;gap:6%;font-size:13px; margin-bottom:clamp(9px,1.65vh,18px)}
.ps-implants .ps-facts div {flex:auto; align-items:center}
.ps-implants .ps-facts b {white-space:nowrap}
.ps-implants .ps-facts div {padding-block:clamp(6px,1.1vh,13px); border-bottom:1px solid #e9e4d622}
.ps-implants .ps-facts b {color:#85dbe6}
.ps-implants .ps-acts {margin-top:0}
.ps-implants .ps-act {min-height:42px;box-sizing:border-box}
.ps-implants .adjuster {border:1px solid #c1cbb838; margin-bottom:clamp(6px,1.6vh,16px)}
@media(max-width:970px){
  .ps-implants .ps-tab {letter-spacing:.075em;padding:8px}
  .ps-implants .ps-top {gap:10px}
  .ps-implants .ps-meters {gap:11px}
  .ps-implants .ps-meter {min-width:82px}
  .ps-implants .ps-node {font-size:10px; top:5px;left:5px}
  .ps-implants .ps-grid.four .ps-tile {padding-top:16px}
  .ps-implants .ps-tile .ps-name {font-size:11px}
}
@media(max-height:610px) and (min-width:661px) {
  #inv-modal .sheet.ps-implants {width:96vw;column-gap:14px}
  .ps-implants .ps-top {padding:0 0 6px;margin-bottom:6px}
  .ps-implants .ps-tab {margin-bottom:-8px;padding-block:0}
  .ps-implants .ps-return {padding:5px 9px}
  .ps-implants .ps-grid.four .ps-tile {min-height:76px;padding:4px 1px}
  .ps-implants .ps-tile .ps-icon {width:28px}
  .ps-implants .ps-tile .ps-state {margin-top:2px}
  .ps-implants .ps-rider-head {font-size:10px;padding:2px 0 8px}
  .ps-implants .ps-side {padding-top:9px; margin-top:9px}
  .ps-implants .ps-side p,.ps-implants .ps-side p.quiet {font-size:13px;margin-bottom:7px}
  .ps-implants .ps-rider-title h3 {font-size:21px}
  .ps-implants .ps-facts {font-size:12px}
  .ps-implants .ps-acts {position:static;padding:0;background:transparent}
}
@media(max-height:460px) and (min-width:661px) {
  #inv-modal .sheet.ps-implants {height:96dvh}
  .ps-implants .ps-rider-head {padding-bottom:5px}
  .ps-implants .ps-list {padding-bottom:3px}
  .ps-implants .ps-grid.four {gap:4px}
  .ps-implants .ps-grid.four .ps-tile {min-height:54px;padding:3px 1px}
  .ps-implants .ps-tile .ps-icon {width:24px}
  .ps-implants .ps-tile .ps-state {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(100%)}
  .ps-implants .ps-tile.pick::after {content:'◆';position:absolute;top:3px;right:5px;color:#f8c576;font-size:10px}
  .ps-implants .ps-side {padding-top:5px; margin-top:6px}
  .ps-implants .ps-side p,.ps-implants .ps-side p.quiet {font-size:13px; line-height:1.25;margin-bottom:5px}
  .ps-implants .ps-rider-title {margin:0 0 4px}
  .ps-implants .ps-rider-title h3 {font-size:19px}
  .ps-implants .ps-facts {margin-bottom:5px; font-size:11px}
  .ps-implants .ps-facts div {padding-block:3px}
  .ps-implants .ps-act {font-size:12px;padding:4px 7px}
  .ps-implants .ps-top {padding-bottom:3px; margin-bottom:5px}
  .ps-implants .ps-tab {min-height:34px;margin-bottom:-5px}
  #inv-modal .ps-implants .m-foot {font-size:10px}
}
@media(max-height:369px) and (min-width:661px),(pointer:coarse) and (max-height:460px) {
  #inv-modal .ps-implants .m-foot {display:none}
  .ps-implants .ps-rider-head {display:none}
  .ps-implants .ps-grid.four .ps-tile {min-height:47px}
  .ps-implants .ps-tile .ps-icon {width:21px}
  .ps-implants .ps-act {min-height:40px}
}
@media(max-width:660px) {
  #inv-modal .sheet.ps-implants {grid-template:min-content minmax(190px,39%) minmax(180px,1fr) auto / 1fr;overflow-y:auto;width:95vw;height:96dvh}
  .ps-implants .ps-top {padding:0 0 7px;gap:5px;flex-wrap:wrap;margin-bottom:5px}
  .ps-implants .ps-tabs {gap:1px}
  .ps-implants .ps-tab {padding:4px 6px; font-size:12px; margin-bottom:0}
  .ps-implants .ps-meters {display:flex;order:3;width:100%;margin-top:2px}
  .ps-implants .ps-meter {flex:1;display:flex;align-items:center;gap:6px; font-size:11px}
  .ps-implants .ps-meter i {flex:1;margin:0;height:4px}
  .ps-implants .ps-meter b {margin:0}
  .ps-implants .ps-return {margin-left:auto;font-size:12px;padding:4px 8px}
  .ps-implants .adjuster {grid-row:2; margin-bottom:3px}
  .ps-implants .ps-list {grid-row:3}
  .ps-implants .ps-rider-head {font-size:11px;padding:5px 0}
  .ps-implants .ps-grid.four .ps-tile {min-height:77px;padding:5px 0}
  .ps-implants .ps-tile .ps-icon {width:28px}
  .ps-implants .ps-tile .ps-state {margin:1px 0 0}
  .ps-implants .ps-tile .ps-chip {font-size:9px;padding:0 3px;right:0;top:0}
  .ps-implants .ps-tile.pick .ps-icon {width:23px}
  .ps-implants .ps-side {padding-top:8px;margin-top:8px}
  .ps-implants .ps-side p,.ps-implants .ps-side p.quiet {font-size:14px;margin-bottom:6px}
  .ps-implants .ps-facts {font-size:12px;margin-bottom:7px}
  .ps-implants .ps-rider-title h3 {font-size:22px}
  #inv-modal .ps-implants .m-foot {font-size:10px; padding:3px 0}
}
@media(max-width:1079px) {
  .ps-implants .ps-facts {gap:3%}
  .ps-implants .ps-facts div {gap:3px}
}
@media(max-width:820px) {
  .ps-implants .ps-facts {font-size:11px}
  .ps-implants .ps-top {column-gap:6px}
  .ps-implants .ps-meters {gap:9px}
}
@media(max-width:660px) and (max-height:760px) {
  #inv-modal .sheet.ps-implants {grid-template-rows:min-content minmax(180px,31%) minmax(180px,1fr) auto}
  .ps-implants .ps-grid.four .ps-tile {min-height:61px;padding-block:3px}
  .ps-implants .ps-tile .ps-icon {width:19px}
  .ps-implants .ps-tile.pick .ps-icon {width:18px}
  .ps-implants .ps-side {margin-top:5px;padding-top:5px}
  .ps-implants .ps-rider-head {padding:3px 0}
  .ps-implants .ps-list {padding-bottom:2px}
  .ps-implants .ps-facts div {padding-block:3px}
  .ps-implants .ps-top {padding-bottom:3px;margin-bottom:3px}
}
@media(max-width:660px) and (pointer:coarse){#inv-modal .ps-implants .m-foot{display:none}}
`;
