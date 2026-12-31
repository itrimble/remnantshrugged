// Keep the expense stamp legible on the right. The left plate belongs to
// the person who issued it. No part of the receiver takes focus or clicks.
export const style = `
#ear-line {
  --image: clamp(214px, min(19vw, 31vh), 294px);
  --lip: 14px;
  --pane: polygon(0 0, calc(100% - var(--lip)) 0, 100% var(--lip), 100% 100%, var(--lip) 100%, 0 calc(100% - var(--lip)));
  --phosphor: #96f5e9;
  position: fixed; z-index: 37; top: max(22px, env(safe-area-inset-top)); left: max(26px, env(safe-area-inset-left));
  pointer-events: none; user-select: none; color: #fff8e6;
  filter: drop-shadow(0 5px 12px #02090c80);
}
#ear-line[hidden], #ear-line [hidden] { display: none }
#ear-line .line-glass {
  position: relative; isolation: isolate; overflow: hidden; width: var(--image); aspect-ratio: 10 / 7;
  clip-path: var(--pane); background: linear-gradient(120deg, #d8fff5, #526b69 49%, #b5ebe2);
}
#ear-line .line-room, #ear-line .line-film, #ear-line .line-etch {
  position: absolute; inset: 1px; clip-path: var(--pane);
}
#ear-line .line-room {
  background: radial-gradient(ellipse at 52% 35%, #51837e, #0d282f 69%, #041018);
}
#ear-line .line-room::before {
  content: ""; position: absolute; inset: -6%; opacity: .83; filter: blur(3.5px);
  background:
    radial-gradient(circle at 81% 42%, #ffefbd 0 1.5%, #ffae52 2%, #e889343e 5%, transparent 11%),
    radial-gradient(circle at 89% 42%, #ffde94 0 1%, #ff953990 2%, transparent 5%),
    radial-gradient(circle at 84% 65%, #ffc373 0 1.4%, transparent 3%),
    radial-gradient(ellipse at 17% 35%, #83ffff94, transparent 14%),
    linear-gradient(90deg, transparent 21%, #99fffa9e 22%, transparent 23%, transparent 76%, #010e11 77%, transparent 79%),
    repeating-linear-gradient(91deg, transparent 0 8%, #04101687 8% 11%, transparent 11% 16%),
    repeating-linear-gradient(-3deg, transparent 0 16%, #020d11a8 16% 20%, transparent 20% 23%);
}
#ear-line[data-contact="desk"] .line-room::before { transform: scaleX(-1); filter: blur(3px) hue-rotate(-12deg) }
#ear-line .line-film { filter: saturate(.79) contrast(1.06) }
#ear-line .line-film :is(canvas,img) { position: absolute; inset: 0; width: 100%; height: 100% }
#ear-line[data-picture="live"] img { visibility: hidden }
#ear-line .line-etch {
  background:
    linear-gradient(0deg, #031015 0%, #031015dd 9%, transparent 34%, transparent 76%, #04181961 100%),
    repeating-linear-gradient(transparent 0 2px, #011c241b 2px 3px),
    linear-gradient(110deg, #60fafa26, transparent 62%, #e3c7800b);
  box-shadow: inset 0 0 15px #67ffe731;
}
#ear-line .line-etch::after {
  content: ""; display: block; height: 28%; width: 6px; position: absolute; top: 40%; right: 3px;
  background: repeating-linear-gradient(#bcf8ef94 0 1px, transparent 1px 7px);
}
#ear-line .line-id {
  position: absolute; top: 7%; left: 5%; display: flex; align-items: center; gap: 5px;
  color: #dbfff7; text-shadow: 0 1px 3px #041218;
  font: 600 clamp(10px, .74vw, 12px)/1.1 var(--mono); letter-spacing: .11em; text-transform: uppercase;
}
#ear-line .line-id b { width: 6px; height: 6px; border-radius: 50%; background: var(--phosphor); box-shadow: 0 0 6px var(--phosphor) }
#ear-line[data-mode="ring"] { --phosphor: #ffc664 }
#ear-line .line-mark { position: absolute; width: 9%; top: 6%; right: 6%; stroke: #ffdda0; fill: none; stroke-width: 1.4 }
#ear-line .line-strip {
  display: flex; position: absolute; left: 8%; right: 5%; bottom: 5.5%; align-items: center;
  justify-content: space-between; gap: 6px; white-space: nowrap;
  font: clamp(16px, 1.43vw, 23px)/1.1 var(--serif); text-shadow: 0 1px 4px #000;
}
#ear-line .line-strip svg { width: 33%; min-width: 0; fill: none; stroke: var(--phosphor); stroke-width: 2.35 }
#ear-line .line-words {
  margin-top: 5px; width: var(--image); padding: 8px 13px;
  border-left: 2px solid var(--phosphor); background: linear-gradient(95deg, #04141af7, #06151be0);
  font: 16px/1.31 var(--serif); text-wrap: pretty;
}
#ear-line .line-words:empty { display: none }
#ear-line[data-mode="reply"] .line-words::before {
  content: 'I. VARGA'; color: #ffd386; font: 11px var(--mono); letter-spacing: .1em; margin-right: .75em;
}
body:has(#ear-line:not([hidden])) #debug { top: auto; bottom: 5%; left: auto; right: 22px; text-align: right }
body:has(#ear-line[data-mode="call"]:not([hidden])) :is(#toast,#lock-prompt,#focus-prompt) { display: none }
#dlg-modal .sheet.dlg-radio { border-left: 2px solid #96e9dd; background: linear-gradient(115deg,#06161bf7,#070e14e8) }
#dlg-modal .dlg-radio .m-kicker { color: #96e9dd }
#dlg-modal .dlg-radio .dlg-body { animation: none }
#dlg-modal .dlg-radio:has(.line-next) { border-color: #d5a75a }
#dlg-modal .dlg-radio:has(.line-next) .m-kicker { color: #ffd386 }
#dlg-modal .sheet .line-next { display: block; width: calc(100% + 44px); cursor: pointer; border: 0 }
#dlg-modal .sheet .line-next:is(:hover,:focus-visible) { color: #fff8e6 }
#dlg-modal .sheet:not(.dlg-radio):has(.line-next) .m-kicker { color: #ffd386 }
@media(max-width:680px) { #dlg-modal .sheet:not(.dlg-radio) .line-next { width: calc(100% + 28px) } }
@media (prefers-reduced-motion: no-preference) {
  #ear-line:not([hidden]) .line-glass { animation: tune-in .17s ease-out both }
  @keyframes tune-in { 0% { opacity: .38; filter: brightness(1.38) } 100% { opacity: 1; filter: brightness(1) } }
}
@media (max-width: 1090px), (max-height: 630px) {
  #ear-line { left: max(14px, env(safe-area-inset-left)); top: max(14px, env(safe-area-inset-top)); --image: clamp(146px, 22vw, 200px); --lip: 10px }
  #ear-line .line-words { width: max(var(--image), 186px); font-size: 14px; padding: 6px 10px }
  body:has(#ear-line:not([hidden])) #work-order { right: 14px; top: 14px; max-width: 53vw; font-size: 11px }
  body:has(#ear-line:not([hidden])) #toast { top: max(80px, 17vh); left: 62%; width: 53%; font-size: 13px; padding: 5px 9px }
}
@media (max-width: 900px) {
  body:has(#ear-line:not([hidden])) #lock-prompt { left: 37%; max-width: 19vw; font-size: 10px; padding: 3px 4px; white-space: normal; text-align: center }
}
@media (max-width: 630px) {
  #ear-line { top: max(9px, env(safe-area-inset-top)); left: max(8px, env(safe-area-inset-left)); --image: clamp(132px, 42vw, 171px) }
  #ear-line .line-strip { font-size: 14px }
  #ear-line .line-id { font-size: 9px; letter-spacing: .05em }
  #ear-line .line-words { width: min(82vw, 265px); padding: 5px 9px }
  body:has(#rider-pulse:not([hidden])) #ear-line .line-words { width:min(47vw,265px);font-size:13px;line-height:1.2 }
  body:has(#ear-line:not([hidden])) #work-order { right: 8px; top: 9px; max-width: 49vw }
  body:has(#ear-line:not([hidden])) #work-order .wo-stamp { font-size: 10px }
  body:has(#ear-line:not([hidden])) #lock-prompt { left: auto; right: 9px; transform: none; max-width: 48vw; top: 72px }
  body:has(#ear-line:not([hidden])) #toast { top: clamp(202px, 29vh, 254px); width: 90%; left: 50%; line-height: 1.2 }
  #dlg-modal .dlg-radio .m-kicker { letter-spacing: .15em }
  #dlg-modal .sheet.dlg-radio { max-height: calc(100dvh - 182px) }
}
@media (max-width: 630px) and (min-height: 531px) {
  body:has(#ear-line:not([hidden])):has(#rider-pulse:not([hidden])) #toast {
    top:203px;left:auto;right:9px;width:min(43vw,232px);transform:none;transition:opacity 180ms;
    font-size:12px;line-height:1.18;letter-spacing:.012em;padding:5px 7px;
  }
}
@media (max-height: 530px) {
  #ear-line { --image: 138px; top: max(8px, env(safe-area-inset-top)); left: max(10px, env(safe-area-inset-left)) }
  #ear-line .line-strip { font-size: 14px }
  #ear-line .line-id { font-size: 9px }
  #ear-line .line-words { width: min(275px, 44vw); font-size: 13px; padding: 4px 8px; line-height: 1.2 }
  body:has(#ear-line:not([hidden])) #lock-prompt { top: 10px; left: 155px; transform: none; max-width: min(196px, 49vw - 172px) }
  body:has(#ear-line:not([hidden])) #toast { top: 64px; left: calc(77.5% - 10px); width: 45vw; padding: 4px; line-height: 1.23 }
  #dlg-modal:has(.dlg-radio) { padding: 0 10px 8px; justify-content: flex-end }
  #dlg-modal .sheet.dlg-radio { max-height: calc(100dvh - 88px); width: calc(100vw - 182px); padding-inline: 12px }
  #dlg-modal .dlg-radio .m-foot { margin-inline: -12px; padding-inline: 12px }
  #dlg-modal .dlg-radio .line-next { width: calc(100% + 24px) }
}
@media (max-height: 360px) {
  #ear-line { --image: 124px }
  #ear-line .line-words { font-size: 12.5px }
  #ear-line .line-strip { font-size: 13px }
  body:has(#ear-line:not([hidden])) #hud .hud-area { display: none }
  body:has(#ear-line:not([hidden])) #hud :is(.hud-obj,.hud-hint) { font-size: 12px }
}
`;
