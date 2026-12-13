import { isNight, season, type World } from "./sim";

export type Mix = { music: number; nature: number; effects: number };
export const defaultMix: Mix = { music: 28, nature: 30, effects: 45 };
export function savedMix(): Mix {
  try {
    const mix = JSON.parse(localStorage.genesisMix);
    if (
      Object.keys(defaultMix).every(
        (k) => Number.isFinite(mix[k]) && mix[k] >= 0 && mix[k] <= 100,
      )
    )
      return mix;
  } catch {}
  return { ...defaultMix, effects: localStorage.sound === "off" ? 0 : 45 };
}

// Each bar has a bass, a sustained interval, and a plucked melody. Seasons
// change both the cadence and register. Audio never consumes world randomness.
const motif = [
  [0, 2, 4, 6, 5, 4, 2, 1],
  [2, 4, 5, 7, 6, 5, 4, 2],
  [5, 4, 2, 1, 0, -1, 0, 2],
  [2, 0, -1, -3, -1, 0, 2, 0],
];
function pitch(note: number) {
  return 440 * 2 ** ((note - 69) / 12);
}
function degree(i: number) {
  return 60 + 12 * Math.floor(i / 5) + [0, 2, 4, 7, 9][((i % 5) + 5) % 5];
}
export class Soundscape {
  private ctx?: AudioContext;
  private bus!: Record<keyof Mix, GainNode>;
  private wind!: BiquadFilterNode;
  private gust!: GainNode;
  private mix = savedMix();
  private bar = 0;
  private next = 0;
  private weather = "晴れ";
  private night = false;
  private season = 0;
  private lastEvent = "";
  private noise!: AudioBuffer;
  start() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext());
      const master = c.createDynamicsCompressor();
      master.connect(c.destination);
      const input = () => {
        const gain = c.createGain();
        gain.connect(master);
        return gain;
      };
      this.bus = { nature: input(), music: input(), effects: input() };
      this.set(this.mix);
      const buffer = (this.noise = c.createBuffer(
        1,
        c.sampleRate * 4,
        c.sampleRate,
      ));
      const samples = buffer.getChannelData(0);
      for (let j = 0; j < samples.length; j++)
        samples[j] = Math.random() * 2 - 1;
      const loop = c.createBufferSource();
      loop.buffer = buffer;
      loop.loop = true;
      this.wind = c.createBiquadFilter();
      this.wind.type = "lowpass";
      this.gust = c.createGain();
      this.gust.gain.value = 0;
      loop.connect(this.wind).connect(this.gust).connect(this.bus.nature);
      loop.start();
      this.next = c.currentTime + 0.15;
      this.background();
      setInterval(() => this.background(), 550);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) c.suspend();
        else c.resume();
      });
    }
    if (this.ctx.state === "suspended" && !document.hidden) this.ctx.resume();
  }
  set(mix: Mix) {
    this.mix = mix;
    localStorage.genesisMix = JSON.stringify(mix);
    if (this.ctx)
      for (const key of Object.keys(mix) as (keyof Mix)[]) {
        this.bus[key].gain.setTargetAtTime(
          mix[key] / 100,
          this.ctx.currentTime,
          0.045,
        );
      }
  }
  private tone(
    bus: keyof Mix,
    frequency: number,
    delay: number,
    length: number,
    level: number,
    wave: OscillatorType = "sine",
    end = frequency,
  ) {
    const c = this.ctx!;
    const t = c.currentTime + delay,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(frequency, t);
    o.frequency.exponentialRampToValueAtTime(end, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + Math.min(length * 0.12, 0.12));
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.bus[bus]);
    o.start(t);
    o.stop(t + length + 0.02);
  }
  click() {
    if (!this.ctx || !this.mix.effects) return;
    this.tone("effects", 660, 0, 0.14, 0.07);
    this.tone("effects", 990, 0.045, 0.19, 0.035);
  }
  private background() {
    const c = this.ctx!;
    if (c.state !== "running" || c.currentTime + 0.7 < this.next) return;
    const offset = Math.max(0, this.next - c.currentTime);
    const bar = this.bar++,
      s = this.season,
      beat = (this.night ? 0.61 : 0.49) + s * 0.025;
    this.next = c.currentTime + offset + beat * 8;
    const bass = [0, -2, -1, -3][(bar + s) % 4];
    if (this.mix.music) {
      for (const k of [bass - 10, bass - 5, bass - 2])
        this.tone("music", pitch(degree(k)), offset, beat * 10, 0.115);
      const seq = motif[(bar + s) % 4];
      seq.forEach((n, j) => {
        if ((this.night && j % 2) || (j === 5 && bar % 3)) return;
        const f = pitch(degree(n + (s === 2 ? -1 : 0)));
        this.tone("music", f, offset + beat * j, beat * 3, 0.085, "triangle");
        this.tone("music", 2 * f, offset + beat * j, 0.45, 0.025);
      });
    }
    const rain = this.weather === "雨";
    this.wind.frequency.setTargetAtTime(
      rain ? 4600 : this.night ? 380 : 660 + (bar % 4) * 95,
      c.currentTime,
      0.7,
    );
    this.gust.gain.setTargetAtTime(
      rain ? 0.18 : 0.09 + Math.sin(bar) * 0.034,
      c.currentTime,
      0.6,
    );
    if (!this.night && !rain && s !== 3 && bar % 3 === 1) {
      this.tone("nature", 1850, 0.6, 0.2, 0.04, "sine", 2890);
      this.tone("nature", 2430, 0.86, 0.17, 0.03, "sine", 2100);
    }
  }
  update(w: World) {
    this.season = season(w);
    this.weather = w.weather;
    this.night = isNight(w);
    const h = w.hazards.at(-1);
    if (!this.ctx || !h) return;
    const key = [w.seed, w.t - h.age, h.i, h.name].join("/");
    if (key === this.lastEvent) return;
    this.lastEvent = key;
    const c = this.ctx,
      rumble = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      g = c.createGain();
    rumble.buffer = this.noise;
    filter.frequency.value = h.name === "雷" ? 1450 : 235;
    g.gain.value = 0.72;
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 2);
    rumble.connect(filter).connect(g).connect(this.bus.effects);
    rumble.start();
    rumble.stop(c.currentTime + 2);
    this.tone("effects", 118, 0, 1.7, 0.28, "sine", 36);
  }
}
