interface AudioState {
  audioCtx: AudioContext | null;
  musicGain: GainNode | null;
  musicPlaying: boolean;
  musicTimeouts: number[];
  muted: boolean;
}

const KEY = "__shooter_audio__";

function getState(): AudioState {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = globalThis as any;
  if (!g[KEY]) {
    g[KEY] = {
      audioCtx: null,
      musicGain: null,
      musicPlaying: false,
      musicTimeouts: [] as number[],
      muted: false,
    };
  }
  return g[KEY] as AudioState;
}

function ctx(): AudioContext {
  const s = getState();
  if (!s.audioCtx || s.audioCtx.state === "closed") {
    s.audioCtx = new AudioContext();
  }
  if (s.audioCtx.state === "suspended") {
    s.audioCtx.resume();
  }
  return s.audioCtx;
}

export function initAudio() {
  ctx();
}

export function setMuted(m: boolean) {
  getState().muted = m;
}

export function isMuted() {
  return getState().muted;
}

function playTone(freq: number, duration: number, type: OscillatorType = "square", volume = 0.15) {
  const s = getState();
  if (s.muted) return;
  const c = ctx();
  if (c.state !== "running") return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(c.currentTime);
  osc.stop(c.currentTime + duration);
}

function playNoise(duration: number, volume = 0.1, highpassHz = 0) {
  const s = getState();
  if (s.muted) return;
  const c = ctx();
  if (c.state !== "running") return;
  const bufferSize = Math.floor(c.sampleRate * duration);
  const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
  src.connect(gain);
  if (highpassHz > 0) {
    const filter = c.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = highpassHz;
    gain.connect(filter);
    filter.connect(c.destination);
  } else {
    gain.connect(c.destination);
  }
  src.start();
}

function sweep(fromHz: number, toHz: number, duration: number, type: OscillatorType = "square", volume = 0.2) {
  const s = getState();
  if (s.muted) return;
  const c = ctx();
  if (c.state !== "running") return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(fromHz, c.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), c.currentTime + duration);
  gain.gain.setValueAtTime(volume, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + duration);
}

export function playSound(event: string) {
  try {
    switch (event) {
      case "shoot":
        playTone(880, 0.04, "square", 0.08);
        playNoise(0.03, 0.05, 2000);
        break;
      case "hit":
        playTone(220, 0.04, "square", 0.12);
        break;
      case "kill":
        sweep(600, 180, 0.12, "sawtooth", 0.18);
        playNoise(0.06, 0.1, 500);
        break;
      case "gate":
        playTone(523, 0.08, "square", 0.2);
        setTimeout(() => playTone(784, 0.08, "square", 0.22), 40);
        setTimeout(() => playTone(1047, 0.12, "square", 0.22), 80);
        break;
      case "damage":
        sweep(300, 100, 0.25, "sawtooth", 0.25);
        playNoise(0.15, 0.15, 200);
        break;
      case "boss":
        sweep(60, 180, 0.6, "sawtooth", 0.35);
        setTimeout(() => playNoise(0.4, 0.2, 100), 150);
        break;
      case "gameOver":
        [440, 392, 349, 294].forEach((f, i) => {
          setTimeout(() => playTone(f, 0.3, "triangle", 0.3), i * 150);
        });
        break;
    }
  } catch {
    // ignore
  }
}

const MELODY: [number, number][] = [
  [440, 0.5], [0, 0.25], [440, 0.25], [523, 0.5], [440, 0.5], [659, 0.5], [587, 0.5], [523, 0.5],
  [440, 0.5], [0, 0.25], [440, 0.25], [523, 0.5], [587, 0.5], [659, 1], [0, 0.5],
  [349, 0.5], [392, 0.5], [440, 0.5], [523, 0.5], [587, 1], [523, 0.5], [440, 0.5],
  [392, 0.5], [349, 0.5], [330, 0.5], [392, 0.5], [440, 2],
];

const BASS: [number, number][] = [
  [110, 1], [110, 1], [82, 1], [110, 1],
  [87, 1], [82, 1], [73, 1], [82, 1],
];

const KICK_PATTERN = [1, 0, 0, 1, 0, 0, 1, 0];

export function startMusic(bpm = 150) {
  const s = getState();
  if (s.musicPlaying) return;
  const c = ctx();
  if (c.state !== "running") return;

  s.musicPlaying = true;
  s.musicGain = c.createGain();
  s.musicGain.gain.setValueAtTime(0.22, c.currentTime);
  s.musicGain.connect(c.destination);

  const beat = 60 / bpm;

  function scheduleLoop() {
    const st = getState();
    if (!st.musicPlaying) return;

    let mT = 0;
    for (const [freq, beats] of MELODY) {
      const d = beats * beat;
      if (freq > 0) {
        const t = mT;
        const id = window.setTimeout(() => {
          const inner = getState();
          if (!inner.musicPlaying || !inner.musicGain) return;
          const ac = ctx();
          if (ac.state !== "running") return;
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = "square";
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.16, ac.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d * 0.9);
          osc.connect(gain);
          gain.connect(inner.musicGain!);
          osc.start();
          osc.stop(ac.currentTime + d * 0.9);
        }, t * 1000);
        st.musicTimeouts.push(id);
      }
      mT += d;
    }

    let bT = 0;
    for (const [freq, beats] of BASS) {
      const d = beats * beat;
      if (freq > 0) {
        const t = bT;
        const id = window.setTimeout(() => {
          const inner = getState();
          if (!inner.musicPlaying || !inner.musicGain) return;
          const ac = ctx();
          if (ac.state !== "running") return;
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = "triangle";
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.14, ac.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d * 0.85);
          osc.connect(gain);
          gain.connect(inner.musicGain!);
          osc.start();
          osc.stop(ac.currentTime + d * 0.85);
        }, t * 1000);
        st.musicTimeouts.push(id);
      }
      bT += d;
    }

    const totalBeats = MELODY.reduce((a, [, b]) => a + b, 0);
    const stepsPerBeat = 2;
    const totalSteps = Math.round(totalBeats * stepsPerBeat);
    for (let step = 0; step < totalSteps; step++) {
      if (KICK_PATTERN[step % KICK_PATTERN.length]) {
        const t = (step / stepsPerBeat) * beat;
        const id = window.setTimeout(() => {
          const inner = getState();
          if (!inner.musicPlaying || !inner.musicGain) return;
          const ac = ctx();
          if (ac.state !== "running") return;
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(120, ac.currentTime);
          osc.frequency.exponentialRampToValueAtTime(40, ac.currentTime + 0.08);
          gain.gain.setValueAtTime(0.3, ac.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.1);
          osc.connect(gain);
          gain.connect(inner.musicGain!);
          osc.start();
          osc.stop(ac.currentTime + 0.12);
        }, t * 1000);
        st.musicTimeouts.push(id);
      }
    }

    const loopLen = totalBeats * beat;
    const id = window.setTimeout(scheduleLoop, loopLen * 1000);
    st.musicTimeouts.push(id);
  }

  scheduleLoop();
}

export function stopMusic() {
  const s = getState();
  s.musicPlaying = false;
  for (const id of s.musicTimeouts) clearTimeout(id);
  s.musicTimeouts = [];
  if (s.musicGain) {
    s.musicGain.gain.setValueAtTime(0, ctx().currentTime);
    s.musicGain = null;
  }
}
