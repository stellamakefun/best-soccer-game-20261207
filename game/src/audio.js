// Synthesised sound: every effect is built from oscillators and filtered noise
// in WebAudio, so the game loads no audio files and makes no network request.
// The context starts on the first user gesture; muted games stay silent.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  /** Create the context (call from a user gesture). Safe to call repeatedly. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** A short tone that slides from one frequency to another. */
  tone(from, to, seconds, type, volume, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  /** Filtered noise: a kick thump, a crowd swell, a whistle's breath. */
  noise(seconds, filterFreq, volume, when = 0, type = 'bandpass') {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(t0);
    source.stop(t0 + seconds);
  }

  /** Boot or pass: a low thump. */
  kick(power = 1) {
    this.tone(160, 55, 0.09, 'sine', 0.5 * power);
    this.noise(0.06, 900, 0.25 * power, 0, 'lowpass');
  }

  /** Referee's whistle: two blasts, the second longer. */
  whistle(long = false) {
    const blast = (when, seconds) => {
      this.tone(2350, 2250, seconds, 'square', 0.12, when);
      this.tone(2950, 2900, seconds, 'square', 0.06, when);
    };
    blast(0, long ? 0.7 : 0.28);
    if (long) blast(0.8, 0.7);
    else blast(0.36, 0.28);
  }

  /** The crowd roars: a swell of noise with a rising whistle underneath. */
  cheer() {
    this.noise(1.6, 1100, 0.5);
    this.noise(1.2, 2600, 0.22, 0.1);
    this.tone(520, 880, 0.5, 'triangle', 0.08, 0.05);
  }

  /** A short click for menus. */
  click() {
    this.tone(880, 660, 0.06, 'triangle', 0.15);
  }
}
