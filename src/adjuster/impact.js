// Three physical stops, sampled against the hands' playhead. Pausing a
// shift between stops postpones the next sound as well as the next pose.
export function governor(audio, mark, first, speaking) {
  if (!audio?._ok()) return;
  const k = (first ? 1 : .48) * (speaking ? .26 : 1);
  if (mark === .235) {
    audio._noise(.076, 'bandpass', 3700, .095 * k, 1.4);
    audio._tone(1330, .046, 'sine', .044 * k, 990);
  } else if (mark === .355) {
    audio._tone(144, .205, 'sine', .29 * k, 51);
    audio._noise(.177, 'bandpass', 1370, .145 * k, .83);
    audio._tone(2670, .087, 'triangle', .031 * k, 460);
  } else {
    audio._tone(102, .177, 'sine', .14 * k, 44);
    audio._noise(.053, 'lowpass', 907, .072 * k);
  }
}

// Kick the view for one draw only. The next shot, raycast or save must
// see the player's true aim, including after an interrupted draw.
export function renderView(engine) {
  if (engine.insert?.shot) engine.insert.render();
  else if (engine.startle && !engine.cameraOverride && !engine.paused) {
    const cam = engine.camera;
    engine._beforeKick.copy(cam.quaternion);
    try {
      cam.rotateX(.036 * engine.startle);
      cam.rotateZ(.023 * engine.startle);
      cam.updateMatrixWorld();
      engine.post.render();
    } finally {
      cam.quaternion.copy(engine._beforeKick);
      cam.updateMatrixWorld();
    }
  }
  else engine.post.render();
}
