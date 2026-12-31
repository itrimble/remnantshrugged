import { shrine } from './story/gate.js';
import { test } from './story/state.js';

export function canCloseGate(s) {
  return shrine.nodes.menu.opts.some(o => o.do?.g3 === 'shut' && test(o.if, s));
}

// The watch office keeps its old mail. The gauges alongside it read the barrier now.
export function barrierStatus(s = {}) {
  const drive = s.g3 === 'shut' ? 'SHUT. Bottom contact made.'
    : s.b2 !== 'cut' ? 'OPEN. Motor ready. Clock set for 02:10.'
    : canCloseGate(s)
      ? 'OPEN. Motor off. Hall standing by for one hydraulic stroke.'
      : 'OPEN. Motor off. Reset B-2 in the pump gallery.';
  const bars = s.kestrel === 'calder' ? 'Guard due off at 02:00. Relief roster blank.'
    : s.crew === 'thin' ? (s.allied ? 'Short crew. Extra hands coming from the hall.' : 'Short crew. Check Gate Two by hand.')
    : 'Night watch on the bars. Eleven nights of pay outstanding.';
  const pumps = s.crank === 'used' ? 'Bilge accumulator drained to shut Gate Three. Water rising on the hall floor.'
    : s.oake === 'threat' ? 'Handles still. Brake pressure falling.'
    : s.oake === 'dead' ? 'Pump strokes out of time. Brake pressure falling.'
    : s.crank === 'yes' ? 'Brake pressure steady. One stroke on Three will cost the hall its bilge pumps.'
    : 'Brake pressure steady. Forty-three people working the handles.';
  return [
    'GATE 3 · ' + drive,
    'GATES 1, 2, 4 · ' + bars,
    'TURBINE HALL · ' + pumps,
    'LOW WATER 02:10. Storm surge behind the morning tide. 11,000 Lowside households below the waterline.',
  ];
}
