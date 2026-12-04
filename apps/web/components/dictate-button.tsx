'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/design';

/**
 * D-246 · « Dicter » : la reconnaissance vocale du navigateur (en français) ajoute ce qui est dit à la suite du texte.
 * Le bouton n’apparaît que si le navigateur sait reconnaître la voix ; sinon, le micro du clavier du téléphone suffit.
 * Même principe que la dictée d’une séance (IA-1, D-189).
 */
type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>; resultIndex: number }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
};
const recognitionCtor = (): (new () => Recognition) | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** Ajoute `said` à la fin de `text`, avec une espace, sans dépasser `max` caractères. */
export const appendSaid = (text: string, said: string, max: number) => `${text}${text && !/\s$/.test(text) ? ' ' : ''}${said.trim()}`.slice(0, max);

export function DictateButton({ onSaid, label = 'Dicter', disabled }: { onSaid: (said: string) => void; label?: string; disabled?: boolean }) {
  const [can, setCan] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const said = useRef(onSaid);
  said.current = onSaid;

  useEffect(() => { setCan(Boolean(recognitionCtor())); return () => rec.current?.stop(); }, []);
  if (!can) return null;

  function toggle() {
    if (listening) { rec.current?.stop(); return; }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = 'fr-BE'; r.interimResults = false; r.continuous = true;
    r.onresult = (e) => {
      let text = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i]!.isFinal) text += e.results[i]![0]!.transcript;
      if (text.trim()) said.current(text.trim());
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }

  return <Button icon="mic" aria-pressed={listening} disabled={disabled} onClick={toggle}>{listening ? 'Arrêter la dictée' : label}</Button>;
}
