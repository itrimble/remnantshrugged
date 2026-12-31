// Time is a fraction of the individual gesture, never a wall clock. The
// plunger reaches its stop before the fingers feel the impulse.
export function ramp(t, start, end) {
  const k = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return k * k * (3 - 2 * k);
}

function beat(t, start, peak, end) {
  return ramp(t, start, peak) * ramp(t, end, peak);
}

export function surge(t) {
  return beat(t, .323, .39, .466) + .56 * beat(t, .47, .52, .636);
}

// A glance at the valve, an involuntary start, then the smaller aftershock.
// This only drives the view, never the player's aim or their movement.
export function recoil(t) {
  return -.42 * beat(t,.11,.29,.39) + beat(t,.335,.393,.47)
    - .48 * beat(t,.439,.533,.705) + .14 * beat(t,.58,.69,.82);
}

// Each port sends the wrist in a different direction. These metre offsets
// are in camera space, before the arm solver places the elbow and cuff.
const NERVE_OFFSET = {
  surefoot: [-.010, .017, .005], hush: [-.006, .0195, .004],
  tidelung: [.002, .0205, .003], secondLook: [.008, .016, .005],
  ballast: [.011, .0155, .004], mend: [.006, -.017, .004],
  steady: [-.007, .0185, .005], bulwark: [0, .015, .006],
};

export function nerve(pose, id, t, first, reduced) {
  if (reduced || t <= .22 || t >= .68) return pose;
  const strength = first ? 1 : .54;
  const hit = surge(t), catchUp = beat(t, .39, .465, .54);
  const load = beat(t, .22, .313, .37);
  const recoil = strength * (hit - .56 * catchUp - .45 * load);
  const push = NERVE_OFFSET[id];
  pose.at[0] += push[0] * recoil;
  pose.at[1] += push[1] * recoil;
  pose.at[2] += push[2] * recoil;
  const paired = id === 'secondLook' || id === 'steady';
  for (let finger = 0; finger < 5; finger++) {
    if (paired && finger > 0 && finger < 3) continue;
    const u = t - Math.abs(1 - finger) * .013;
    const release = beat(u, .29, .371, .446);
    const seize = beat(u, .37, .449, .54);
    const kick = beat(u, .454, .525, .63);
    const bend = strength * (.12 * load - .45 * release + .4 * seize - .24 * kick);
    pose.c[finger] = Math.max(0, Math.min(1, pose.c[finger] + bend));
  }
  return pose;
}

// His empty hand starts towards the latch. It recoils before he can grab it.
// The right hand stays on its prop when the player is armed or carrying.
export function flinch(hands, t) {
  const reach = ramp(t, .072, .334) * ramp(t, .882, .67);
  if (reach === 0) return 0;
  const shock = surge(t), jerk = ramp(t, .335, .45) * ramp(t, .8, .56);
  const close = beat(t, .435, .59, .775);
  const curl = [.42,.19,.25,.43,.58].map((v, i) =>
    Math.max(.04, Math.min(.95, v + close * (.32 + .08 * i) - shock * .39)));
  hands.toward('R', {
    at: [.055 + .116 * jerk + .02 * shock, -.113 - .022 * jerk + .042 * shock, -.292 - .038 * jerk + .011 * shock],
    f: [-.97 + jerk * .64, .32 + .4 * shock, -.48 - .38 * jerk],
    p: [-.19 - .68 * jerk, .9 - jerk * .24, .48],
    c: curl, t: .18 + .31 * close,
  }, reach);
  return reach;
}
