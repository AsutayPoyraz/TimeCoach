// src/utils/focusAudio.ts
// D3: Telif hakkı içermeyen, tarayıcı içi Web Audio API döngüsel odak sesleri:
// Yağmur Sesi, Kafe Ortamı ve Sınav Ortamı (YKS/LGS salon atmosferi).

import type { FocusSoundType } from '../types/timecoach';

class FocusSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeTimer: number | null = null;
  private currentType: FocusSoundType = 'sessiz';

  public start(type: FocusSoundType, volume = 0.28) {
    if (typeof window === 'undefined') return;
    if (type === 'sessiz') {
      this.stop();
      return;
    }
    if (this.currentType === type && this.ctx && this.ctx.state === 'running') {
      return;
    }

    this.stop();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(Math.max(0.02, volume), ctx.currentTime + 0.6);
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.currentType = type;

    if (type === 'yagmur') {
      this.buildRain(ctx, master);
    } else if (type === 'kafe') {
      this.buildCafe(ctx, master);
    } else if (type === 'sinav_ortami') {
      this.buildExamHall(ctx, master);
    }
  }

  public stop() {
    if (this.activeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.activeTimer);
      this.activeTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // yoksay
      }
    }
    this.activeNodes = [];
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.masterGain = null;
    this.currentType = 'sessiz';
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 4, pink = true): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (pink) {
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
        b6 = white * 0.115926;
      } else {
        output[i] = white * 0.15;
      }
    }
    return buffer;
  }

  private buildRain(ctx: AudioContext, master: GainNode) {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 5, true);
    src.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 0.6;

    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 2800;

    src.connect(band);
    band.connect(low);
    low.connect(master);
    src.start();
    this.activeNodes.push(src, band, low);
  }

  private buildCafe(ctx: AudioContext, master: GainNode) {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 6, true);
    src.loop = true;

    const warmLow = ctx.createBiquadFilter();
    warmLow.type = 'lowpass';
    warmLow.frequency.value = 650;

    // Hafif ortam dalgalanması
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.18;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(warmLow.frequency);

    src.connect(warmLow);
    warmLow.connect(master);
    src.start();
    lfo.start();
    this.activeNodes.push(src, warmLow, lfo, lfoGain);
  }

  private buildExamHall(ctx: AudioContext, master: GainNode) {
    // Çok hafif salon hava akımı
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 5, true);
    src.loop = true;

    const roomFilter = ctx.createBiquadFilter();
    roomFilter.type = 'lowpass';
    roomFilter.frequency.value = 340;

    const roomGain = ctx.createGain();
    roomGain.gain.value = 0.45;

    src.connect(roomFilter);
    roomFilter.connect(roomGain);
    roomGain.connect(master);
    src.start();
    this.activeNodes.push(src, roomFilter, roomGain);

    // Saniyede bir çok yumuşak sınav saati tik sesi
    this.activeTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const tickGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1250, now);
      tickGain.gain.setValueAtTime(0.03, now);
      tickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc.connect(tickGain);
      tickGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.04);
    }, 1000);
  }
}

export const focusSoundEngine = new FocusSoundEngine();
