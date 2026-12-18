// Mountain ambience, evolving Japanese generative score, and tactile sound effects for Kirieizan.

import { ambience } from '../engine/ambience';
import { audioContext, audioOutput, beep, isMuted } from '../engine/audio';
import { music } from '../engine/music';
import { CHAPTERS } from './config';
import type { SoundEvent, TrailGround } from './config';

const air = ambience({
  wind: { kind: 'wind', tone: 0.88 },
  leaves: { kind: 'leaves', pan: -0.25 },
  birds: { kind: 'birds', pan: 0.35, tone: 0.94 },
  drips: { kind: 'drips', pan: 0.2 },
  hum: { kind: 'hum', tone: 0.92 },
});

const score = music();

let started = false;
let activeChapter = -1;
let stepToggle = 0;
let lastBrushMs = -1000;

/** Pentatonic stone chimes for the five Gorinto pagodas (Hirajoshi D4..D5). */
const STONE_NOTES = [293.66, 329.63, 349.23, 440, 466.16, 587.33] as const;

export function beginAudio(chapterIndex: number): void {
  const ch = CHAPTERS[chapterIndex] ?? CHAPTERS[0];
  if (!ch) return;
  if (!started) {
    started = true;
    air.volume(0.62, 1.5);
    score.volume(0.55, 1.5);
    activeChapter = -1;
  }
  if (activeChapter !== ch.index) {
    activeChapter = ch.index;
    air.set(ch.air, 2.8);
    score.play(ch.mood);
  }
}

export function syncAudioChapter(chapterIndex: number): void {
  if (!started || activeChapter === chapterIndex) return;
  const ch = CHAPTERS[chapterIndex];
  if (!ch) return;
  activeChapter = chapterIndex;
  air.set(ch.air, 3.0);
  score.play(ch.mood);
}

export function hushAudio(): void {
  if (!started) return;
  air.hush(1.8);
  score.stop(2.2);
  started = false;
  activeChapter = -1;
}

function playStep(ground: TrailGround): void {
  stepToggle = 1 - stepToggle;
  if (ground === 'stone') {
    beep(132 + stepToggle * 18, 0.045, 'triangle', 0.022, -45);
  } else if (ground === 'moss') {
    beep(84 + stepToggle * 8, 0.055, 'sine', 0.018, -22);
  } else {
    // Cedar needles: soft crisp rustle
    beep(240 + stepToggle * 30, 0.04, 'triangle', 0.016, -95);
  }
}

function playWindSwish(intensity: number): void {
  const ctx = audioContext();
  if (!ctx || isMuted()) return;
  const now = ctx.currentTime * 1000;
  if (now - lastBrushMs < 130) return;
  lastBrushMs = now;
  const freq = 320 + Math.min(1, intensity) * 240;
  beep(freq, 0.09, 'sine', 0.015, 90);
}

function playCoin(fingertip: boolean): void {
  if (fingertip) {
    beep(1174.66, 0.14, 'triangle', 0.045, 0, 0);
    beep(1760, 0.32, 'sine', 0.04, 0, 0.06);
    beep(2349.32, 0.45, 'sine', 0.03, 0, 0.14);
  } else {
    beep(1318.5, 0.06, 'triangle', 0.032, -80, 0);
    beep(1975.5, 0.09, 'sine', 0.024, 0, 0.03);
  }
}

function playShutter(): void {
  const ctx = audioContext();
  const out = audioOutput() ?? ctx?.destination;
  if (ctx && out && !isMuted()) {
    try {
      const t = ctx.currentTime;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.045), ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let s = 9187;
      for (let i = 0; i < ch.length; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        const env = Math.exp(-i / (ch.length * 0.25));
        ch[i] = (s / 2147483648 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2100;
      const g = ctx.createGain();
      g.gain.value = 0.16;
      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(t);
    } catch {
      /* fallback below */
    }
  }
  beep(880, 0.025, 'square', 0.022, -320, 0);
  beep(520, 0.03, 'triangle', 0.022, -160, 0.035);
}

export function playEvents(events: readonly SoundEvent[]): void {
  for (const ev of events) {
    switch (ev.kind) {
      case 'step':
        playStep(ev.ground);
        break;
      case 'fogBrush':
        playWindSwish(ev.intensity);
        break;
      case 'puddle':
        beep(680, 0.08, 'sine', 0.038, 420);
        beep(1046.5, 0.18, 'sine', 0.022, 0, 0.05);
        break;
      case 'kiss':
        beep(293.66, 0.55, 'sine', 0.032, 0, 0);
        beep(440, 0.6, 'triangle', 0.025, 0, 0.09);
        beep(587.33, 0.75, 'sine', 0.024, 0, 0.18);
        break;
      case 'lantern':
        beep(220, 0.22, 'triangle', 0.036, 110);
        beep(523.25, 0.45, 'sine', 0.028, 0, 0.08);
        break;
      case 'stele':
        beep(329.63, 0.42, 'triangle', 0.032, 0, 0);
        beep(659.25, 0.5, 'sine', 0.022, 0, 0.1);
        break;
      case 'gorinto': {
        const note = STONE_NOTES[ev.index % STONE_NOTES.length] ?? 293.66;
        beep(note, 0.45, 'triangle', 0.036, 0, 0);
        beep(note * 2, 0.55, 'sine', 0.018, 0, 0.04);
        break;
      }
      case 'breathIn':
        beep(164.81, 2.6, 'sine', 0.025, 65);
        break;
      case 'breathOut':
        beep(220, 3.0, 'sine', 0.02, -75);
        break;
      case 'breathComplete':
        beep(392, 0.75, 'triangle', 0.028, 0, 0);
        beep(587.33, 0.9, 'sine', 0.025, 0, 0.16);
        break;
      case 'pagodaReveal':
        beep(440, 0.45, 'triangle', 0.028, 0, 0);
        beep(587.33, 0.55, 'sine', 0.026, 0, 0.1);
        beep(880, 0.75, 'sine', 0.02, 0, 0.22);
        break;
      case 'bell':
        score.bell(38, 0.85);
        beep(146.83, 1.4, 'sine', 0.04, 0, 0);
        break;
      case 'coin':
        playCoin(ev.fingertip);
        break;
      case 'cloudBreak':
        beep(523.25, 0.5, 'sine', 0.026, 0, 0);
        beep(659.25, 0.65, 'triangle', 0.024, 0, 0.12);
        beep(783.99, 0.8, 'sine', 0.02, 0, 0.24);
        break;
      case 'celebrate':
        beep(523.25, 0.25, 'triangle', 0.032, 0, 0);
        beep(659.25, 0.3, 'triangle', 0.03, 0, 0.09);
        beep(783.99, 0.45, 'sine', 0.032, 0, 0.18);
        beep(1046.5, 0.65, 'sine', 0.028, 0, 0.28);
        break;
      case 'deer':
        beep(293.66, 0.7, 'sine', 0.026, 0, 0);
        beep(440, 0.9, 'sine', 0.022, 0, 0.2);
        break;
      case 'shutter':
        playShutter();
        break;
    }
  }
}
