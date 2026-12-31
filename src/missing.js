// missing.js: the replies Varga doesn't think of. In four exchanges with Calder
// a thin empty line sits where another answer would be. It can't be chosen and
// nothing explains it here. The words are kept for the level that does
// (FULL-STORY.md, "The ninth rider").
export const MISSING = {
  'mara:riders2': 'Then take them out.',
  'linePump:hello': 'I won\'t be opening anything for you.',
  'lineCamp:told': 'Take my name off that.',
  'lineCamp:empty': 'No. Wait. That isn\'t true.',
};

// The empty line for this exchange, or null. It sits above the last reply when
// there are several, and below a lone one.
export function gapIn(id, nodeId, state, count) {
  if (!MISSING[id + ':' + nodeId] || (state.story && state.story.defied === 'yes')) return null;
  const line = document.createElement('div');
  line.className = 'dlg-gap'; line.setAttribute('aria-hidden', 'true');
  line.style.cssText = 'height:15px;margin:3px 0;border-bottom:1px solid rgba(232,224,200,.16);pointer-events:none';
  return { at: count > 1 ? count - 1 : 1, line };
}
