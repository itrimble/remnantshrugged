// The listening room can play the original MP3 directly. Use the same
// timing curve there as in the first-person dialogue.
export function vargaPace(seconds) {
  return seconds >= .22 && Number.isFinite(seconds) ? Math.min(1.30, 1.17 + seconds * .038) : 1;
}

// Shorten Varga's takes once when decoded. Moving the read head faster would
// pitch his voice up. Instead crossfade between matching glottal cycles (WSOLA).
// His low register needs a window longer than a full period at 50 Hz.
export function tighten(take, ctx) {
  const hz = take.sampleRate, length = take.length;
  const pace = vargaPace(length / hz);
  if (pace === 1) return take;
  const hop = Math.round(.032 * hz), radius = Math.round(.011 * hz);
  const size = Math.round(length / pace);
  const output = ctx.createBuffer(take.numberOfChannels, size, hz);
  const src = [], dst = [];
  for (let ch = 0; ch < take.numberOfChannels; ch++) {
    src.push(take.getChannelData(ch));
    dst.push(output.getChannelData(ch));
    dst[ch].set(src[ch].subarray(0, hop * 2));
  }
  // Match on one channel and use the same splice on both. Favour the
  // expected point in breaths or silence. Narrow the search at full rate.
  const x = src[0], y = dst[0], stride = Math.max(1, Math.round(hz / 5000));
  for (let at = hop; at + hop < size; at += hop) {
    const count = Math.min(2 * hop, size - at);
    const target = Math.min(length - count, Math.round(at * pace));
    let best = target, score = -Infinity;
    if (at + count === size) best = length - count;
    else {
      const low = Math.max(0, target - radius), high = Math.min(length - count, target + radius);
      const compare = pos => {
        let xy = 0, energy = 1e-9;
        for (let i = 0; i < hop; i += stride) {
          const a = x[pos + i], b = y[at + i];
          xy += a * b;
          energy += a * a + b * b;
        }
        const similarity = 2 * xy / energy - .04 * Math.abs(pos - target) / radius;
        if (similarity > score) { score = similarity; best = pos; }
      };
      compare(target);
      for (let p = low; p <= high; p += stride) compare(p);
      const coarse = best;
      for (let p = Math.max(low, coarse - stride + 1); p <= Math.min(high, coarse + stride - 1); p++) compare(p);
    }
    for (let ch = 0; ch < dst.length; ch++) {
      const out = dst[ch], input = src[ch];
      for (let i = 0; i < hop; i++) {
        const u = i / hop, f = u * u * (3 - 2 * u);
        out[at + i] += (input[best + i] - out[at + i]) * f;
      }
      out.set(input.subarray(best + hop, best + count), at + hop);
    }
  }
  return output;
}
