// Procedural sound for the sheet — no audio files, everything synthesized.
//
// Three looping noise beds run for the whole session once unlocked:
// granite rumble on pebbled ice, broom swish while sweeping, and the
// softer hush of a stone gliding inside a meltwater river. Their gains
// and filter frequencies are steered per frame from stone speed, sweep
// state, and river immersion. One-shot sounds (stone clack, crowd swell,
// UI tap) are short envelopes built on demand.
//
// Browsers refuse to start an AudioContext before a user gesture, so the
// engine stays inert until unlock() is called from an input handler;
// every public method is a safe no-op before that, and while muted.

const SILENCE = 0.0001; // gain floor: exponential ramps cannot target 0

// Pink-noise-ish colouring coefficients (Paul Kellet's filter bank).
// Each row is [feedback, input gain] for one one-pole section; the last
// section is fed from the previous white sample instead, as in the
// original recipe, which is why it is handled separately below.
const PINK_SECTIONS = [
  [0.99886, 0.0555179],
  [0.99332, 0.0750759],
  [0.969, 0.153852],
  [0.8665, 0.3104856],
  [0.55, 0.5329522],
  [-0.7616, -0.016898],
];
const PINK_WHITE_MIX = 0.5362;
const PINK_TAIL_GAIN = 0.115926;
const PINK_OUTPUT_SCALE = 0.045;

// The three continuous beds. `frequency`/`q` are the resting bandpass
// settings; updateContinuous() bends them with speed and immersion.
const BED_SPECS = {
  rumble: { frequency: 140, q: 0.9 },
  sweep: { frequency: 1280, q: 1.5 },
  river: { frequency: 620, q: 1.3 },
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function createAudioEngine() {
  let ctx = null;
  let noiseBuffer = null;
  let muted = false;
  let started = false;
  let sweepPhase = 0;
  const beds = {}; // name -> { gain, filter } once started

  /** Two seconds of coloured noise, shared by every sound in the game. */
  function buildNoiseBuffer(audioCtx) {
    const { sampleRate } = audioCtx;
    const buffer = audioCtx.createBuffer(1, sampleRate * 2, sampleRate);
    const samples = buffer.getChannelData(0);
    const sectionState = PINK_SECTIONS.map(() => 0);
    let delayedWhite = 0;

    for (let i = 0; i < samples.length; i += 1) {
      const white = Math.random() * 2 - 1;
      let coloured = delayedWhite + white * PINK_WHITE_MIX;
      for (let s = 0; s < PINK_SECTIONS.length; s += 1) {
        const [feedback, inputGain] = PINK_SECTIONS[s];
        sectionState[s] = feedback * sectionState[s] + white * inputGain;
        coloured += sectionState[s];
      }
      samples[i] = coloured * PINK_OUTPUT_SCALE;
      delayedWhite = white * PINK_TAIL_GAIN;
    }
    return buffer;
  }

  /** Start one looping noise bed through its own bandpass + gain. */
  function startBed(name) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = BED_SPECS[name].frequency;
    filter.Q.value = BED_SPECS[name].q;

    const gain = ctx.createGain();
    gain.gain.value = SILENCE;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    beds[name] = { gain, filter };
  }

  function setBed(name, level, frequency, timeConstant) {
    const bed = beds[name];
    const now = ctx.currentTime;
    bed.gain.gain.setTargetAtTime(level, now, timeConstant);
    if (frequency !== null) {
      bed.filter.frequency.setTargetAtTime(frequency, now, timeConstant);
    }
  }

  function silenceBeds(timeConstant) {
    for (const name of Object.keys(BED_SPECS)) {
      setBed(name, SILENCE, null, timeConstant);
    }
  }

  /**
   * Create the context and beds on first user gesture. Later calls only
   * resume a suspended context (tab switch, OS interruption).
   */
  function unlock() {
    if (started) {
      if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      ctx = new AudioCtx();
      noiseBuffer = buildNoiseBuffer(ctx);
      for (const name of Object.keys(BED_SPECS)) startBed(name);
      started = true;
    } catch {
      // Autoplay policy or no audio device: stay silent, game continues.
      ctx = null;
    }
  }

  /**
   * Per-frame steering of the three beds.
   * maxStoneSpeed: fastest stone on the sheet (world units/sec)
   * isSweeping:    brooms currently on the ice
   * dt:            frame delta, drives the broom-stroke rhythm
   * riverImmersion: 0 dry pebble … 1 fully inside a meltwater channel
   */
  function updateContinuous(maxStoneSpeed, isSweeping, dt, riverImmersion = 0) {
    if (!started || !ctx) return;
    if (muted) {
      setBed('rumble', SILENCE, null, 0.05);
      setBed('sweep', SILENCE, null, 0.04);
      setBed('river', SILENCE, null, 0.05);
      return;
    }

    const speed = clamp01(maxStoneSpeed / 14);
    const wet = clamp01(riverImmersion);
    const moving = speed > 0.02;

    // Granite roar, softened as meltwater takes over the contact patch.
    setBed(
      'rumble',
      moving ? (0.025 + speed * 0.14) * (1 - wet * 0.35) : SILENCE,
      105 + speed * 130,
      0.06,
    );

    // Liquid glide hush, only while actually riding a channel.
    setBed(
      'river',
      speed > 0.03 && wet > 0.1 ? 0.095 * speed * wet : SILENCE,
      480 + speed * 420 + wet * 180,
      0.06,
    );

    // Broom swish pulses with the stroke cycle rather than droning.
    if (isSweeping && speed > 0.03) {
      sweepPhase += dt * 15;
      const stroke = 0.45 + 0.55 * Math.abs(Math.sin(sweepPhase));
      setBed('sweep', 0.09 * stroke, null, 0.025);
      beds.sweep.filter.frequency.setTargetAtTime(
        1050 + 480 * stroke,
        ctx.currentTime,
        0.03,
      );
    } else {
      setBed('sweep', SILENCE, null, 0.04);
    }
  }

  /** Granite clack; wetter and duller when the hit happens in a river. */
  function playCollision(impulse, inRiver = false) {
    if (!started || !ctx || muted) return;
    const now = ctx.currentTime;
    const strength = Math.min(1, Math.max(0.14, impulse / 11.5));

    // Pitched body of the impact: a short falling triangle.
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(980, now);
    body.frequency.exponentialRampToValueAtTime(340, now + 0.085);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.22 * strength, now + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);
    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.13);

    // Noise transient on top — the actual "click", or a splash in water.
    if (!noiseBuffer) return;
    const click = ctx.createBufferSource();
    click.buffer = noiseBuffer;
    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.frequency.value = inRiver ? 1150 : 1850;
    clickFilter.Q.value = inRiver ? 1.1 : 2.4;
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.24 * strength, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + (inRiver ? 0.14 : 0.055));
    click.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(ctx.destination);
    click.start(now, Math.random() * 1.2, inRiver ? 0.16 : 0.07);
  }

  /** Warm crowd swell for takeouts and scored ends. */
  function playCrowdSwell(intensity = 0.7) {
    if (!started || !ctx || muted || !noiseBuffer) return;
    const now = ctx.currentTime;
    const amp = Math.min(1, Math.max(0.25, intensity));

    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;

    // Filter sweeps up as the crowd rises, then settles back.
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(840, now + 0.45);
    filter.frequency.linearRampToValueAtTime(560, now + 1.45);
    filter.Q.value = 0.85;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(SILENCE, now);
    gain.gain.linearRampToValueAtTime(0.13 * amp, now + 0.32);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.65);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + 1.7);
  }

  /** Soft wooden tap for cards and buttons. */
  function playUiTick(pitch = 460) {
    if (!started || !ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, now + 0.04);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function toggleMute() {
    muted = !muted;
    if (muted && started && ctx) silenceBeds(0.03);
    return muted;
  }

  return {
    unlock,
    updateContinuous,
    playCollision,
    playCrowdSwell,
    playUiTick,
    toggleMute,
    isMuted: () => muted,
  };
}
