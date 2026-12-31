// water.js: whether her head is under. Wading is not enough: the channel in the
// pump gallery is two feet of water, and she can breathe perfectly well in it.
export const CHANNEL_TOP = 1.35;

export function headUnder(world, area, feet, eyeY) {
  if (area === 'pump') return eyeY < CHANNEL_TOP && world.isWading(feet);
  return eyeY < world.waterLevel && world.groundHeight(feet.x, feet.z) < world.waterLevel;
}
