// Phalanx targets in the held pistol's local frame, in millimetres. The
// knuckles stay on the skin rig. The middle and end joints close onto the
// wood on the right, then the support fingers wrap over those knuckles.
import * as THREE from 'three';

const fingers = {
  R: [
    [[1,-8,-18], [-20,-4,-40], [-26,-9,-65]],
    [[24,-11,-106], [12,-13,-125], [-3,-17,-113]],
    [[-5,-43,-97], [-23,-41,-76], [-22,-39,-54]],
    [[0,-62,-96], [-21,-61,-84], [-23,-60,-61]],
    [[0,-80,-92], [-16,-79,-84], [-22,-79,-65]],
  ],
  L: [
    [[-29,-22,-43], [-26,-19,-73], [-22,-22,-96]],
    [[-19,-43,-113], [5,-44,-115], [25,-47,-108]],
    [[-11,-61,-114], [17,-61,-111], [31,-63,-91]],
    [[-13,-78,-108], [10,-78,-108], [28,-78,-98]],
    [[-10,-97,-95], [5,-96,-94], [21,-94,-84]],
  ],
};

// Around a 62 mm barrel. The thumb comes back across the near face while
// the four fingers pass behind it. The square jammer has a wider shoulder.
const barrel = [
  [[16,32,42], [-12,28,40], [-30,23,29]],
  [[-6,29,-43], [-28,30,-31], [-40,30,-12]],
  [[-8,9,-43], [-34,10,-24], [-42,9,-3]],
  [[1,-12,-42], [-25,-11,-34], [-39,-11,-15]],
  [[13,-30,-42], [-4,-31,-42], [-20,-30,-36]],
];
const pod = [
  [[17,34,42], [-13,27,40], [-34,22,31]],
  [[-3,30,-39], [-27,29,-38], [-42,30,-18]],
  [[-4,10,-40], [-32,10,-35], [-43,10,-12]],
  [[2,-11,-41], [-23,-11,-40], [-41,-11,-22]],
  [[16,-30,-39], [0,-30,-41], [-18,-31,-39]],
];

// Compute rest-relative rotations once. Solving along the real bind axes
// preserves the lengths of the little finger and both thumbs.
export function fitFingers(arm, pose, basis, grip = 'contact') {
  const v = (...a) => new THREE.Vector3(...a);
  const orientation = basis(v(...pose.f), v(...pose.p), new THREE.Quaternion());
  const hand = orientation.clone().multiply(arm.restHand);
  const wrist = v(...pose.at).sub(v(arm.palm, .012, 0).applyQuaternion(orientation)).multiplyScalar(1000);
  const scale = arm.hand.getWorldScale(v()).x * 1000;
  const targets = grip === 'barrel' ? barrel : grip === 'pod' ? pod : fingers[arm.side];
  for (let i = 0; i < 5; i++) bind(i, targets[i], grip);
  if (grip !== 'contact') return;
  // Extending the unposed finger still cuts across the trigger guard.
  if (arm.side === 'R') bind(1, [[23,-6,-105], [21,-1,-129], [19,0,-149]], 'clear');
  function bind(i, targets, key) {
    const base = i * 3;
    const point = arm.joints[base].b.position.clone().applyQuaternion(hand).multiplyScalar(scale).add(wrist);
    let parent = hand;
    for (let j = 0; j < 3; j++) {
      const joint = arm.joints[base + j];
      const child = j === 2 ? joint.b : arm.joints[base + j + 1].b;
      const along = child.position.clone().normalize();
      if (j === 2) along.applyQuaternion(joint.rest.clone().invert());
      const natural = parent.clone().multiply(joint.rest);
      const toward = v(...targets[j]).sub(point).normalize();
      const turn = new THREE.Quaternion().setFromUnitVectors(along.applyQuaternion(natural), toward);
      const world = turn.multiply(natural);
      joint[key] = parent.clone().invert().multiply(world);
      parent = world;
      point.addScaledVector(toward, child.position.length() * scale);
    }
  }
}
