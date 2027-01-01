// Web Audio procedural synthesizer for ice rumble, sweeping, river glide, and impacts.

const GAIN_FLOOR = 0.0001;

const LOOP_PRESETS = [
  { id: 'rumble', freq: 140, q: 0.9 },
  { id: 'sweep', freq: 1280, q: 1.5 },
  { id: 'river', freq: 620, q: 1.3 },
];

function clampUnit(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clampBetween(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

/** Synthesize a 2-second pink-weighted noise buffer via Paul Kellet's filter bank. */
function synthesizePinkNoise(audioCtx) {
  const sr = audioCtx.sampleRate;
  const buf = audioCtx.createBuffer(1, sr * 2, sr);
  const out = buf.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < out.length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
    b6 = white * 0.115926;
  }
  return buf;
}

function mountLoopChannel(audioCtx, buffer, preset) {
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = preset.freq;
  filter.Q.value = preset.q;

  const gain = audioCtx.createGain();
  gain.gain.value = GAIN_FLOOR;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  src.start();

  return { gain, filter };
}

function steerChannel(channel, now, gainTarget, freqTarget, gainTc, freqTc = gainTc) {
  channel.gain.gain.setTargetAtTime(gainTarget, now, gainTc);
  if (freqTarget !== null) {
    channel.filter.frequency.setTargetAtTime(freqTarget, now, freqTc);
  }
}

export function createAudioEngine() {
  let audioCtx = null;
  let sharedNoise = null;
  let ready = false;
  let muted = false;
  let strokeClock = 0;
  const channels = Object.create(null);

  function canEmitSound() {
    return ready && audioCtx !== null && !muted;
  }

  function unlock() {
    if (ready) {
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return;
    }

    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;

    try {
      audioCtx = new Ctor();
      sharedNoise = synthesizePinkNoise(audioCtx);
      for (const preset of LOOP_PRESETS) {
        channels[preset.id] = mountLoopChannel(audioCtx, sharedNoise, preset);
      }
      ready = true;
    } catch {
      audioCtx = null;
    }
  }

  function muteAllLoops(tc) {
    const now = audioCtx.currentTime;
    for (const preset of LOOP_PRESETS) {
      steerChannel(channels[preset.id], now, GAIN_FLOOR, null, tc);
    }
  }

  function updateContinuous(maxStoneSpeed, isSweeping, dt, riverImmersion = 0) {
    if (!ready || !audioCtx) return;
    const now = audioCtx.currentTime;

    if (muted) {
      steerChannel(channels.rumble, now, GAIN_FLOOR, null, 0.05);
      steerChannel(channels.sweep, now, GAIN_FLOOR, null, 0.04);
      steerChannel(channels.river, now, GAIN_FLOOR, null, 0.05);
      return;
    }

    const normSpeed = clampUnit(maxStoneSpeed / 14);
    const wet = clampUnit(riverImmersion);

    const rumbleGain = normSpeed > 0.02
      ? (0.025 + normSpeed * 0.14) * (1 - wet * 0.35)
      : GAIN_FLOOR;
    steerChannel(channels.rumble, now, rumbleGain, 105 + normSpeed * 130, 0.06);

    const riverGain = normSpeed > 0.03 && wet > 0.1
      ? 0.095 * normSpeed * wet
      : GAIN_FLOOR;
    steerChannel(channels.river, now, riverGain, 480 + normSpeed * 420 + wet * 180, 0.06);

    if (isSweeping && normSpeed > 0.03) {
      strokeClock += dt * 15;
      const pulse = 0.45 + 0.55 * Math.abs(Math.sin(strokeClock));
      steerChannel(channels.sweep, now, 0.09 * pulse, 1050 + 480 * pulse, 0.025, 0.03);
    } else {
      steerChannel(channels.sweep, now, GAIN_FLOOR, null, 0.04);
    }
  }

  function playCollision(impulse, inRiver = false) {
    if (!canEmitSound()) return;
    const now = audioCtx.currentTime;
    const power = clampBetween(impulse / 11.5, 0.14, 1);

    const tone = audioCtx.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(980, now);
    tone.frequency.exponentialRampToValueAtTime(340, now + 0.085);

    const toneEnv = audioCtx.createGain();
    toneEnv.gain.setValueAtTime(0.001, now);
    toneEnv.gain.linearRampToValueAtTime(0.22 * power, now + 0.004);
    toneEnv.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);

    tone.connect(toneEnv);
    toneEnv.connect(audioCtx.destination);
    tone.start(now);
    tone.stop(now + 0.13);

    if (!sharedNoise) return;
    const burst = audioCtx.createBufferSource();
    burst.buffer = sharedNoise;

    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = inRiver ? 1150 : 1850;
    bp.Q.value = inRiver ? 1.1 : 2.4;

    const burstEnv = audioCtx.createGain();
    burstEnv.gain.setValueAtTime(0.24 * power, now);
    burstEnv.gain.exponentialRampToValueAtTime(0.001, now + (inRiver ? 0.14 : 0.055));

    burst.connect(bp);
    bp.connect(burstEnv);
    burstEnv.connect(audioCtx.destination);
    burst.start(now, Math.random() * 1.2, inRiver ? 0.16 : 0.07);
  }

  function playCrowdSwell(intensity = 0.7) {
    if (!canEmitSound() || !sharedNoise) return;
    const now = audioCtx.currentTime;
    const level = clampBetween(intensity, 0.25, 1);

    const src = audioCtx.createBufferSource();
    src.buffer = sharedNoise;
    src.loop = true;

    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.linearRampToValueAtTime(840, now + 0.45);
    bp.frequency.linearRampToValueAtTime(560, now + 1.45);
    bp.Q.value = 0.85;

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(GAIN_FLOOR, now);
    env.gain.linearRampToValueAtTime(0.13 * level, now + 0.32);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 1.65);

    src.connect(bp);
    bp.connect(env);
    env.connect(audioCtx.destination);
    src.start(now);
    src.stop(now + 1.7);
  }

  function playUiTick(pitch = 460) {
    if (!canEmitSound()) return;
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, now + 0.04);

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.032, now);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);

    osc.connect(env);
    env.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function toggleMute() {
    muted = !muted;
    if (muted && ready && audioCtx) {
      muteAllLoops(0.03);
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
    isMuted: () => muted,
  };
}
