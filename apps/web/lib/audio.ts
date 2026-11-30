interface AudioState {
  audioCtx: AudioContext | null;
  master: GainNode | null;
  musicGain: GainNode | null;
  noise: AudioBuffer | null;
  musicTimer: number;
  musicNextIdx: number;
  musicLoopStart: number;
  lastPlayed: Record<string, number>;
  muted: boolean;
}

const KEY = "__shooter_audio__";
const MUTE_KEY = "shooter.muted";

function getState(): AudioState {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = globalThis as any;
  if (!g[KEY]) {
    g[KEY] = {
      audioCtx: null,
      master: null,
      musicGain: null,
      noise: null,
      musicTimer: 0,
      musicNextIdx: 0,
      musicLoopStart: 0,
      lastPlayed: {},
      muted: typeof localStorage !== "undefined" && localStorage.getItem(MUTE_KEY) === "1",
    };
  }
  return g[KEY] as AudioState;
}

function ctx(): AudioContext {
  const s = getState();
  if (!s.audioCtx || s.audioCtx.state === "closed") {
    const c = new AudioContext();
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    const master = c.createGain();
    master.gain.value = s.muted ? 0 : 1;
    master.connect(limiter);
    limiter.connect(c.destination);
    const noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    s.audioCtx = c;
    s.master = master;
    s.noise = noise;
    s.musicGain = null;
  }
  return s.audioCtx;
}

export function initAudio() {
  const c = ctx();
  if (c.state === "suspended") c.resume();
}

export function suspendAudio() {
  getState().audioCtx?.suspend();
}

export function resumeAudio() {
  getState().audioCtx?.resume();
}

export function setMuted(m: boolean) {
  const s = getState();
  s.muted = m;
  localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  if (s.master) s.master.gain.value = m ? 0 : 1;
}

export function isMuted() {
  return getState().muted;
}

function envelope(c: AudioContext, out: AudioNode, at: number, duration: number, volume: number): GainNode {
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
  gain.connect(out);
  return gain;
}

function tone(
  fromHz: number,
  toHz: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  delay = 0,
  out?: AudioNode,
  at?: number
) {
  const s = getState();
  const c = ctx();
  const start = (at ?? c.currentTime) + delay;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(fromHz, start);
  if (toHz !== fromHz) osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), start + duration);
  osc.connect(envelope(c, out ?? s.master!, start, duration, volume));
  osc.start(start);
  osc.stop(start + duration);
}

function noise(duration: number, volume: number, filterType: BiquadFilterType, filterHz: number, delay = 0) {
  const s = getState();
  const c = ctx();
  const start = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = s.noise;
  const filter = c.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterHz;
  src.connect(filter);
  filter.connect(envelope(c, s.master!, start, duration, volume));
  src.start(start, Math.random() * (1 - duration), duration);
}

// Minimum seconds between repeats, so a large squad does not stack dozens of voices per frame.
const THROTTLE: Record<string, number> = { shoot: 0.06, hit: 0.05, kill: 0.04 };

function vary(hz: number) {
  return hz * (0.94 + Math.random() * 0.12);
}

export function playSound(event: string) {
  const s = getState();
  const c = s.audioCtx;
  if (!c || c.state !== "running" || s.muted) return;
  const gap = THROTTLE[event];
  if (gap) {
    if (c.currentTime - (s.lastPlayed[event] ?? -1) < gap) return;
    s.lastPlayed[event] = c.currentTime;
  }
  switch (event) {
    case "shoot": {
      const f = vary(880);
      tone(f, f * 0.6, 0.05, "square", 0.07);
      noise(0.03, 0.05, "highpass", 2000);
      break;
    }
    case "hit":
      tone(vary(220), 180, 0.04, "square", 0.1);
      break;
    case "kill":
      tone(vary(600), 180, 0.12, "sawtooth", 0.16);
      noise(0.06, 0.1, "highpass", 500);
      break;
    case "gate":
      tone(523, 523, 0.08, "square", 0.2);
      tone(784, 784, 0.08, "square", 0.22, 0.04);
      tone(1047, 1047, 0.12, "square", 0.22, 0.08);
      break;
    case "gateBad":
      tone(392, 392, 0.09, "square", 0.2);
      tone(294, 294, 0.09, "square", 0.2, 0.06);
      tone(196, 196, 0.16, "square", 0.2, 0.12);
      break;
    case "pickup":
      tone(660, 660, 0.07, "triangle", 0.28);
      tone(880, 880, 0.07, "triangle", 0.28, 0.06);
      tone(1320, 1320, 0.16, "triangle", 0.28, 0.12);
      break;
    case "shield":
      tone(1200, 300, 0.25, "triangle", 0.3);
      noise(0.12, 0.15, "highpass", 4000);
      break;
    case "fall":
      tone(700, 50, 0.7, "sine", 0.35);
      break;
    case "cannon":
      tone(110, 35, 0.3, "sawtooth", 0.4);
      noise(0.18, 0.35, "lowpass", 1200);
      break;
    case "spit":
      tone(520, 180, 0.16, "sawtooth", 0.16);
      break;
    case "wave":
      tone(392, 392, 0.12, "triangle", 0.3);
      tone(587, 587, 0.12, "triangle", 0.3, 0.1);
      tone(784, 784, 0.3, "triangle", 0.3, 0.2);
      break;
    case "damage":
      tone(300, 100, 0.25, "sawtooth", 0.25);
      noise(0.15, 0.15, "highpass", 200);
      break;
    case "explosion":
      tone(140, 30, 0.5, "sine", 0.5);
      noise(0.45, 0.4, "lowpass", 900);
      noise(0.08, 0.2, "highpass", 3000);
      break;
    case "boss":
      tone(60, 180, 0.6, "sawtooth", 0.35);
      noise(0.4, 0.2, "highpass", 100, 0.15);
      break;
    case "bossKill":
      tone(200, 30, 0.8, "sawtooth", 0.4);
      noise(0.7, 0.4, "lowpass", 700);
      tone(784, 1568, 0.4, "triangle", 0.25, 0.15);
      break;
    case "gameOver":
      [440, 392, 349, 294].forEach((f, i) => tone(f, f, 0.3, "triangle", 0.3, i * 0.15));
      break;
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

type Note = { beat: number; play: (out: AudioNode, at: number, beatSec: number) => void };

const LOOP_BEATS = MELODY.reduce((a, [, b]) => a + b, 0);

function buildScore(): Note[] {
  const notes: Note[] = [];
  let beat = 0;
  for (const [freq, beats] of MELODY) {
    if (freq > 0) {
      notes.push({ beat, play: (out, at, bs) => tone(freq, freq, beats * bs * 0.9, "square", 0.16, 0, out, at) });
    }
    beat += beats;
  }
  beat = 0;
  for (let i = 0; beat < LOOP_BEATS; i++) {
    const [freq, beats] = BASS[i % BASS.length];
    const len = Math.min(beats, LOOP_BEATS - beat);
    notes.push({ beat, play: (out, at, bs) => tone(freq, freq, len * bs * 0.85, "triangle", 0.14, 0, out, at) });
    beat += beats;
  }
  for (let step = 0; step < LOOP_BEATS * 2; step++) {
    if (KICK_PATTERN[step % KICK_PATTERN.length]) {
      notes.push({ beat: step / 2, play: (out, at) => tone(120, 40, 0.1, "sine", 0.3, 0, out, at) });
    }
  }
  return notes.sort((a, b) => a.beat - b.beat);
}

const SCORE = buildScore();

export function startMusic(bpm = 150) {
  const s = getState();
  if (s.musicTimer) return;
  const c = ctx();
  const beatSec = 60 / bpm;

  s.musicGain = c.createGain();
  s.musicGain.gain.value = 0.22;
  s.musicGain.connect(s.master!);
  s.musicNextIdx = 0;
  s.musicLoopStart = c.currentTime + 0.05;

  // Notes are placed on the AudioContext clock a little ahead of time; the timer only
  // has to wake up often enough to keep that window filled, so its jitter is inaudible.
  const fill = () => {
    const st = getState();
    if (!st.musicGain || c.state !== "running") return;
    const horizon = c.currentTime + 0.3;
    for (;;) {
      const note = SCORE[st.musicNextIdx];
      const at = st.musicLoopStart + note.beat * beatSec;
      if (at > horizon) break;
      if (at >= c.currentTime) note.play(st.musicGain, at, beatSec);
      st.musicNextIdx++;
      if (st.musicNextIdx >= SCORE.length) {
        st.musicNextIdx = 0;
        st.musicLoopStart += LOOP_BEATS * beatSec;
      }
    }
  };
  fill();
  s.musicTimer = window.setInterval(fill, 100);
}

export function stopMusic() {
  const s = getState();
  clearInterval(s.musicTimer);
  s.musicTimer = 0;
  if (s.musicGain && s.audioCtx) {
    s.musicGain.gain.setTargetAtTime(0, s.audioCtx.currentTime, 0.08);
  }
  s.musicGain = null;
}
