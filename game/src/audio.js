// Procedural WebAudio Curling & Meltwater Sound Engine:
// Synthesizes soft granite-on-pebble rumble, wet meltwater river glide hush,
// rhythmic broom swish, crisp granite collision clacks, and warm arena crowd swells.
// Soft organic filtering only (no harsh digital beeps), zero external files.

export function createAudioEngine() {
  let ctx = null;
  let muted = false;
  let initialized = false;
  let noiseBuffer = null;

  let rumbleGain = null;
  let rumbleFilter = null;

  let sweepGain = null;
  let sweepFilter = null;
  let sweepPhase = 0;

  let riverGain = null;
  let riverFilter = null;

  function createNoiseBuffer(audioCtx) {
    const sampleRate = audioCtx.sampleRate;
    const length = sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  function unlock() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      ctx = new AudioCtx();
      noiseBuffer = createNoiseBuffer(ctx);

      // 1. Stone rumble loop: low-pass granite roar on pebbled ice.
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = noiseBuffer;
      rumbleSrc.loop = true;

      rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'bandpass';
      rumbleFilter.frequency.value = 140;
      rumbleFilter.Q.value = 0.9;

      rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.0001;

      rumbleSrc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(ctx.destination);
      rumbleSrc.start();

      // 2. Sweeping broom swish loop.
      const sweepSrc = ctx.createBufferSource();
      sweepSrc.buffer = noiseBuffer;
      sweepSrc.loop = true;

      sweepFilter = ctx.createBiquadFilter();
      sweepFilter.type = 'bandpass';
      sweepFilter.frequency.value = 1280;
      sweepFilter.Q.value = 1.5;

      sweepGain = ctx.createGain();
      sweepGain.gain.value = 0.0001;

      sweepSrc.connect(sweepFilter);
      sweepFilter.connect(sweepGain);
      sweepGain.connect(ctx.destination);
      sweepSrc.start();

      // 3. Soft meltwater river glide stream hush when stone rides a blue channel.
      const riverSrc = ctx.createBufferSource();
      riverSrc.buffer = noiseBuffer;
      riverSrc.loop = true;

      riverFilter = ctx.createBiquadFilter();
      riverFilter.type = 'bandpass';
      riverFilter.frequency.value = 620;
      riverFilter.Q.value = 1.3;

      riverGain = ctx.createGain();
      riverGain.gain.value = 0.0001;

      riverSrc.connect(riverFilter);
      riverFilter.connect(riverGain);
      riverGain.connect(ctx.destination);
      riverSrc.start();

      initialized = true;
    } catch {
      // Ignore if audio is blocked prior to user gesture.
    }
  }

  function updateContinuous(maxStoneSpeed, isSweeping, dt, riverImmersion = 0) {
    if (!initialized || !ctx) return;
    const now = ctx.currentTime;

    if (muted) {
      rumbleGain.gain.setTargetAtTime(0.0001, now, 0.05);
      sweepGain.gain.setTargetAtTime(0.0001, now, 0.04);
      riverGain.gain.setTargetAtTime(0.0001, now, 0.05);
      return;
    }

    const speedNorm = Math.min(1, Math.max(0, maxStoneSpeed / 14.0));
    const wetBlend = Math.min(1, Math.max(0, riverImmersion));

    // Dry pebble rumble softens slightly when gliding on slick meltwater.
    const targetRumble =
      speedNorm > 0.02 ? (0.025 + speedNorm * 0.14) * (1 - wetBlend * 0.35) : 0.0001;
    rumbleGain.gain.setTargetAtTime(targetRumble, now, 0.06);
    rumbleFilter.frequency.setTargetAtTime(105 + speedNorm * 130, now, 0.06);

    // Gentle liquid stream glide sound when riding a carved river!
    const targetRiver = speedNorm > 0.03 && wetBlend > 0.1 ? 0.095 * speedNorm * wetBlend : 0.0001;
    riverGain.gain.setTargetAtTime(targetRiver, now, 0.06);
    riverFilter.frequency.setTargetAtTime(480 + speedNorm * 420 + wetBlend * 180, now, 0.06);

    // Rhythmic wet broom scrub swish while sweeping.
    if (isSweeping && speedNorm > 0.03) {
      sweepPhase += dt * 15.0;
      const stroke = 0.45 + 0.55 * Math.abs(Math.sin(sweepPhase));
      sweepGain.gain.setTargetAtTime(0.09 * stroke, now, 0.025);
      sweepFilter.frequency.setTargetAtTime(1050 + 480 * stroke, now, 0.03);
    } else {
      sweepGain.gain.setTargetAtTime(0.0001, now, 0.04);
    }
  }

  // Crisp granite-on-granite clack (+ soft water splash if collision occurs inside a river!).
  function playCollision(impulse, inRiver = false) {
    if (!initialized || !ctx || muted) return;
    const now = ctx.currentTime;
    const strength = Math.max(0.14, Math.min(1.0, impulse / 11.5));

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.085);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.22 * strength, now + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);

    if (noiseBuffer) {
      const click = ctx.createBufferSource();
      click.buffer = noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = inRiver ? 1150 : 1850;
      filt.Q.value = inRiver ? 1.1 : 2.4;

      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.24 * strength, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + (inRiver ? 0.14 : 0.055));

      click.connect(filt);
      filt.connect(cGain);
      cGain.connect(ctx.destination);
      click.start(now, Math.random() * 1.2, inRiver ? 0.16 : 0.07);
    }
  }

  // Warm arena crowd applause & murmur swell on end score or takeout.
  function playCrowdSwell(intensity = 0.7) {
    if (!initialized || !ctx || muted || !noiseBuffer) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.25, Math.min(1.0, intensity));

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(520, now);
    filt.frequency.linearRampToValueAtTime(840, now + 0.45);
    filt.frequency.linearRampToValueAtTime(560, now + 1.45);
    filt.Q.value = 0.85;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.13 * amp, now + 0.32);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.65);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 1.7);
  }

  // Soft muted wooden tap for UI cards & turn selection.
  function playUiTick(pitch = 460) {
    if (!initialized || !ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, now + 0.04);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.032, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function toggleMute() {
    muted = !muted;
    if (muted && initialized && ctx) {
      const now = ctx.currentTime;
      rumbleGain.gain.setTargetAtTime(0.0001, now, 0.03);
      sweepGain.gain.setTargetAtTime(0.0001, now, 0.03);
      riverGain.gain.setTargetAtTime(0.0001, now, 0.03);
    }
    return muted;
  }

  return {
    unlock,
    updateContinuous,
    playCollision,
    playCrowdSwell,
    playUiTick,
    toggleMute,
    isMuted() {
      return muted;
    },
  };
}
