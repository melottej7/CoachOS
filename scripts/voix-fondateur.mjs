#!/usr/bin/env node
/**
 * D-223 · Découpe l’enregistrement du fondateur (une seule prise, phrases lues dans l’ordre de VOICE_CLIPS,
 * environ deux secondes de silence entre deux phrases) en un fichier par phrase, prêt pour l’appli.
 *
 *   node scripts/voix-fondateur.mjs ~/Downloads/voix.m4a          → écrit apps/web/public/voix/fondateur/*.m4a
 *   node scripts/voix-fondateur.mjs ~/Downloads/voix.m4a --essai  → affiche seulement le découpage
 *   node scripts/voix-fondateur.mjs ~/Downloads/voix.m4a --retirer=13,20  → écarte des prises ratées (numéros du découpage)
 *
 * Outils : afconvert (fourni avec macOS). Le volume de chaque phrase est égalisé.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VOICE_CLIPS } from '../packages/domain/src/voice-clips.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [input, ...flags] = process.argv.slice(2);
const dryRun = flags.includes('--essai');
const dropped = new Set((flags.find((f) => f.startsWith('--retirer='))?.slice(10) ?? '').split(',').filter(Boolean).map(Number));
if (!input) { console.error('Usage : node scripts/voix-fondateur.mjs <enregistrement.m4a> [--essai]'); process.exit(1); }

const RATE = 44100;
const work = mkdtempSync(path.join(tmpdir(), 'voix-'));
try {
  const wav = path.join(work, 'tout.wav');
  execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${RATE}`, '-c', '1', input, wav]);
  const samples = readPcm(readFileSync(wav));

  // Énergie par fenêtre de 20 ms ; le seuil suit le niveau de la prise (pièce calme ou non).
  const win = Math.round(RATE * 0.02);
  const energy = [];
  for (let i = 0; i + win <= samples.length; i += win) {
    let sum = 0;
    for (let j = i; j < i + win; j++) sum += samples[j] * samples[j];
    energy.push(Math.sqrt(sum / win));
  }
  const sorted = [...energy].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
  const loud = sorted[Math.floor(sorted.length * 0.95)] ?? 1;
  const threshold = floor + (loud - floor) * 0.08;

  // Une phrase = de la voix séparée de la suivante par au moins 0,9 s de silence ; moins de 0,25 s = un bruit.
  const minGap = Math.round(0.9 / 0.02);
  const minLen = Math.round(0.25 / 0.02);
  const segments = [];
  let start = -1;
  let quiet = 0;
  energy.forEach((e, k) => {
    if (e > threshold) { if (start < 0) start = k; quiet = 0; }
    else if (start >= 0 && ++quiet >= minGap) { const end = k - quiet + 1; if (end - start >= minLen) segments.push([start, end]); start = -1; quiet = 0; }
  });
  if (start >= 0 && energy.length - start >= minLen) segments.push([start, energy.length]);
  if (dropped.size) {
    const kept = segments.filter((_, k) => !dropped.has(k + 1));
    console.log(`Prises écartées : ${[...dropped].join(', ')}.`);
    segments.splice(0, segments.length, ...kept);
  }

  console.log(`Phrases trouvées : ${segments.length} (attendues : ${VOICE_CLIPS.length}).`);
  segments.forEach(([a, b], k) => console.log(`  ${String(k + 1).padStart(2)}. ${(a * 0.02).toFixed(1)} s → ${(b * 0.02).toFixed(1)} s · ${VOICE_CLIPS[k]?.text ?? '(en trop)'}`));
  if (segments.length !== VOICE_CLIPS.length) {
    console.error('\nLe nombre ne correspond pas : une phrase sautée, répétée, ou un silence trop court. Rien n’est écrit.');
    process.exit(2);
  }
  if (dryRun) process.exit(0);

  const out = path.join(root, 'apps/web/public/voix/fondateur');
  mkdirSync(out, { recursive: true });
  const pad = Math.round(RATE * 0.12);
  segments.forEach(([a, b], k) => {
    const from = Math.max(0, a * win - pad);
    const to = Math.min(samples.length, b * win + pad);
    const clip = samples.slice(from, to);
    // Volume égalisé (crête à −3 dB), fondu de 15 ms aux bords pour éviter les clics.
    const peak = clip.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
    const gain = 0.708 / peak;
    const fade = Math.round(RATE * 0.015);
    for (let i = 0; i < clip.length; i++) {
      const edge = Math.min(1, i / fade, (clip.length - 1 - i) / fade);
      clip[i] = clip[i] * gain * edge;
    }
    const tmp = path.join(work, `${k}.wav`);
    writeFileSync(tmp, writePcm(clip));
    execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '96000', tmp, path.join(out, `${VOICE_CLIPS[k].id}.m4a`)]);
  });
  const ids = VOICE_CLIPS.map((c) => `  '${c.id}',`).join('\n');
  writeFileSync(path.join(root, 'apps/web/components/voice-founder.ts'),
    `// D-223 · Écrit par scripts/voix-fondateur.mjs : phrases enregistrées par le fondateur (apps/web/public/voix/fondateur).\n// Une phrase absente de cette liste est dite par la synthèse vocale.\nexport const FOUNDER_VOICE_IDS: readonly string[] = [\n${ids}\n];\n`);
  console.log(`\n${segments.length} fichiers écrits dans apps/web/public/voix/fondateur.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

function readPcm(buf) {
  let p = 12;
  while (p + 8 <= buf.length) {
    const id = buf.toString('ascii', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    if (id === 'data') {
      const out = new Float32Array(Math.floor(size / 2));
      for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(p + 8 + i * 2) / 32768;
      return out;
    }
    p += 8 + size + (size % 2);
  }
  throw new Error('Fichier WAV sans données');
}

function writePcm(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
