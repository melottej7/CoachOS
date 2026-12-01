'use client';

import { VOICE_CLIPS, voicePlan } from '@coachos/domain';
import { FOUNDER_VOICE_IDS } from '@/components/voice-founder';

/**
 * D-223 · Voix de « Suivre la séance » : les phrases fixes enregistrées (fondateur par défaut ; plus tard, la voix du coach),
 * le reste par la synthèse du téléphone, joués dans l’ordre. Une nouvelle annonce coupe la précédente.
 * Les enregistrements passent par le même AudioContext que les bips, débloqué au premier toucher de l’élève.
 */
export interface VoiceSource { ids: ReadonlySet<string>; url: (id: string) => string }

export const FOUNDER_VOICE: VoiceSource | null = FOUNDER_VOICE_IDS.length
  ? { ids: new Set(FOUNDER_VOICE_IDS), url: (id) => `/voix/fondateur/${id}.m4a` }
  : null;

const TEXT = new Map(VOICE_CLIPS.map((c) => [c.id, c.text]));
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let turn = 0;
let playing: AudioBufferSourceNode | null = null;

function load(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
  let p = buffers.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((b) => (b ? ctx.decodeAudioData(b) : null))
      .catch(() => null);
    buffers.set(url, p);
  }
  return p;
}

/** Charge les enregistrements à l’ouverture du suivi, pour qu’ils partent sans attente. */
export function preloadVoice(ctx: AudioContext | null, src: VoiceSource | null) {
  if (!ctx || !src) return;
  for (const id of src.ids) void load(ctx, src.url(id));
}

function synth(text: string, wait: boolean): Promise<void> {
  return new Promise((resolve) => {
    try {
      const s = window.speechSynthesis;
      if (!s) { resolve(); return; }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      u.rate = 1.05;
      const fr = s.getVoices().find((v) => v.lang?.toLowerCase().startsWith('fr'));
      if (fr) u.voice = fr;
      if (!wait) { s.speak(u); resolve(); return; }
      // Certains téléphones n’annoncent jamais la fin : on n’attend pas plus que la durée probable de la phrase.
      const guard = window.setTimeout(resolve, 900 + text.split(/\s+/).length * 450);
      u.onend = u.onerror = () => { window.clearTimeout(guard); resolve(); };
      s.speak(u);
    } catch { resolve(); }
  });
}

function playBuffer(ctx: AudioContext, buf: AudioBuffer): Promise<void> {
  return new Promise((resolve) => {
    try {
      const node = ctx.createBufferSource();
      node.buffer = buf;
      node.connect(ctx.destination);
      node.onended = () => { if (playing === node) playing = null; resolve(); };
      playing = node;
      node.start();
    } catch { resolve(); }
  });
}

export function stopVoice() {
  turn++;
  try { playing?.stop(); } catch { /* déjà fini */ }
  playing = null;
  try { window.speechSynthesis?.cancel(); } catch { /* voix indisponible */ }
}

/** Dit une annonce : enregistrements quand ils existent, synthèse sinon. */
export async function speakVoice(text: string, ctx: AudioContext | null, src: VoiceSource | null) {
  stopVoice();
  const mine = turn;
  const plan = ctx && src ? voicePlan(text, src.ids) : [{ say: text }];
  // Sans enregistrement, comportement d’avant (D-166) : une seule phrase de synthèse.
  if (plan.length === 1 && 'say' in plan[0]!) { void synth(plan[0].say, false); return; }
  for (const part of plan) {
    if (mine !== turn) return;
    if ('say' in part) { await synth(part.say, true); continue; }
    const buf = await load(ctx!, src!.url(part.clip));
    if (mine !== turn) return;
    if (buf && ctx!.state === 'running') await playBuffer(ctx!, buf);
    else await synth(TEXT.get(part.clip) ?? '', true);
  }
}
