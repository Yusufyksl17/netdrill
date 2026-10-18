import type { KeyboardEvent } from 'react';
import { getSettings } from '@/app/settings';

/**
 * Mechanical keyboard sound for the command terminals.
 *
 * Real CC0 recordings (see src/assets/keys/CREDITS.md), trimmed so each starts on the
 * keystroke itself and levelled to the same loudness. Samples are fetched and decoded once
 * per pack, when a terminal gets focus, so the first key press doesn't wait.
 */

export type SoundPack = 'deep' | 'tactile' | 'office';
export const SOUND_PACKS: readonly SoundPack[] = ['deep', 'tactile', 'office'];

type KeyKind = 'key' | 'space' | 'enter' | 'backspace';

const URLS = import.meta.glob('../assets/keys/*/*.wav', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** The pack's sample URLs: round-robin key takes plus optional Enter/Backspace recordings. */
export function packFiles(pack: SoundPack): {
  downs: string[];
  enter?: string;
  backspace?: string;
} {
  const prefix = `../assets/keys/${pack}/`;
  const files = Object.keys(URLS)
    .filter((p) => p.startsWith(prefix))
    .sort();
  const named = (name: string) => {
    const p = files.find((f) => f === `${prefix}${name}.wav`);
    return p ? URLS[p] : undefined;
  };
  return {
    downs: files.filter((f) => f.slice(prefix.length).startsWith('down-')).map((f) => URLS[f]!),
    enter: named('enter'),
    backspace: named('backspace'),
  };
}

export function keyKindOf(key: string): KeyKind {
  if (key === ' ' || key === 'Spacebar') return 'space';
  if (key === 'Enter') return 'enter';
  if (key === 'Backspace' || key === 'Delete') return 'backspace';
  return 'key';
}

/** Perceived loudness grows roughly with the square of the gain, so low settings stay usable. */
export function volumeGain(volume: number): number {
  const v = Math.min(1, Math.max(0, volume));
  return v * v;
}

interface Bank {
  downs: AudioBuffer[];
  enter?: AudioBuffer;
  backspace?: AudioBuffer;
}

let ctx: AudioContext | undefined;
const banks = new Map<SoundPack, Bank>();
const loading = new Map<SoundPack, Promise<void>>();
let last = -1;

function context(): AudioContext | undefined {
  if (ctx) return ctx;
  try {
    if (typeof window === 'undefined' || !window.AudioContext) return undefined;
    ctx = new AudioContext({ latencyHint: 'interactive' });
  } catch {
    return undefined;
  }
  return ctx;
}

async function decode(ac: AudioContext, url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  return ac.decodeAudioData(await res.arrayBuffer());
}

function load(ac: AudioContext, pack: SoundPack): Promise<void> {
  let p = loading.get(pack);
  if (p) return p;
  const files = packFiles(pack);
  p = Promise.all([
    Promise.all(files.downs.map((u) => decode(ac, u))),
    files.enter ? decode(ac, files.enter) : undefined,
    files.backspace ? decode(ac, files.backspace) : undefined,
  ])
    .then(([downs, enter, backspace]) => {
      banks.set(pack, { downs, enter, backspace });
    })
    .catch(() => {
      // Offline or blocked: stay silent and try again on the next focus.
      loading.delete(pack);
    });
  loading.set(pack, p);
  return p;
}

/** Gets the sound ready (audio context + samples) so the first key press plays at once. */
export function preloadKeySound(pack: SoundPack = getSettings().keyPack): Promise<void> {
  const ac = context();
  if (!ac) return Promise.resolve();
  return load(ac, pack);
}

/** Plays one key sound now, whatever the on/off setting (the Profile preview uses it too). */
export function playKeySound(
  key: string,
  pack: SoundPack = getSettings().keyPack,
  volume: number = getSettings().keyVolume,
): void {
  const ac = context();
  if (!ac || volume <= 0) return;
  if (ac.state === 'suspended') void ac.resume();
  const bank = banks.get(pack);
  if (!bank || bank.downs.length === 0) {
    void load(ac, pack);
    return;
  }
  const kind = keyKindOf(key);
  // Small pitch and level spread so fast typing doesn't sound like a machine gun.
  let rate = 0.97 + Math.random() * 0.06;
  let level = 0.88 + Math.random() * 0.12;
  let buf: AudioBuffer;
  if (kind === 'enter' && bank.enter) buf = bank.enter;
  else if (kind === 'backspace' && bank.backspace) buf = bank.backspace;
  else {
    let i = Math.floor(Math.random() * bank.downs.length);
    if (i === last) i = (i + 1) % bank.downs.length;
    last = i;
    buf = bank.downs[i]!;
    // Big keys sound a little deeper, Backspace a little lighter.
    if (kind === 'space') {
      rate *= 0.88;
      level *= 1.1;
    } else if (kind === 'enter') rate *= 0.9;
    else if (kind === 'backspace') rate *= 1.04;
  }

  const src = ac.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const gain = ac.createGain();
  gain.gain.value = volumeGain(volume) * level;
  src.connect(gain).connect(ac.destination);
  src.start();
}

/** onKeyDown helper for terminal inputs: plays only when the setting is on. */
export function keySound(e: KeyboardEvent<HTMLElement>): void {
  if (e.repeat) return;
  const s = getSettings();
  if (s.keySound) playKeySound(e.key, s.keyPack, s.keyVolume);
}

/** onFocus helper for terminal inputs. */
export function warmKeySound(): void {
  if (getSettings().keySound) void preloadKeySound();
}
