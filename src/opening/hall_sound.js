// The same two quick knocks and one late reply under the hall count and
// the file that explains why Calder sent him. No voice or subtitle added.
export function stairwell(audio, delay=0) {
  audio.own('impact.metal',{gain:-16, rate:.59, delay});
  audio.own('impact.metal',{gain:-18, rate:.61, delay:delay+.34});
  audio.own('impact.metal',{gain:-20, rate:.55, delay:delay+.96});
}

// Three wordless voices sharing the hand-pump rhythm. Harmonic weights
// approximate a closed 'oo' vowel. Each singer breathes a little late and
// drifts by a few cents. The whole group feeds the existing ambience bus.
export function hallVoices(ctx,destination) {
  const breath=ctx.createGain();
  breath.gain.value=1;
  breath.connect(destination);
  for(const [pitch,delay,gain] of [[109.68,.07,.28],[146.96,.21,.26],[219.5,.31,.14]]){
    const real=new Float32Array(40),imag=new Float32Array(40);
    for(let i=1;i<imag.length;i++) {
      const hz=pitch*i;
      const formant=(centre,spread)=>Math.exp(-.5*((hz-centre)/spread)**2);
      imag[i]=(.36+formant(315,96)*1.7+formant(862,151)*.92+formant(2310,218)*.52)/i;
    }
    const voice=ctx.createOscillator(), shape=ctx.createGain();
    voice.setPeriodicWave(ctx.createPeriodicWave(real,imag));
    voice.frequency.value=pitch;
    const vibrato=ctx.createOscillator(), width=ctx.createGain();
    vibrato.frequency.value=4.2+delay*3;
    width.gain.value=4.5;
    vibrato.connect(width).connect(voice.detune);
    const phrase=ctx.createOscillator(), depth=ctx.createGain();
    // An attack and a rest for each stroke, with an audible breath between.
    phrase.frequency.value=2.1/(Math.PI*2);
    depth.gain.value=.46*gain;shape.gain.value=.5*gain;
    phrase.connect(depth).connect(shape.gain);
    voice.connect(shape).connect(breath);
    const start=ctx.currentTime+delay;
    voice.start(start);vibrato.start(start);phrase.start(start);
  }
  return breath;
}
