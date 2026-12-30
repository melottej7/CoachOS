#!/usr/bin/env node
/**
 * Notifications du téléphone : fabrique une paire de clés neuve et la met dans le presse-papiers, une clé après l’autre,
 * prête à coller dans Vercel. Rien n’est affiché ni enregistré. Lancer : node scripts/cles-notifications.mjs
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline/promises';

const { generateVAPIDKeys } = createRequire(import.meta.url)('web-push');
const { publicKey, privateKey } = generateVAPIDKeys();
const copy = (text) => {
  const r = spawnSync('pbcopy', { input: text });
  if (r.status !== 0) { console.error('Le presse-papiers n’a pas répondu. Relance la commande.'); process.exit(1); }
};
const rl = createInterface({ input: process.stdin, output: process.stdout });

copy(publicKey);
await rl.question('\n1 sur 2 · VAPID_PUBLIC_KEY est copiée.\n    Dans Vercel, ouvre VAPID_PUBLIC_KEY, vide la case Value, colle (Cmd+V), enregistre.\n    Puis reviens ici et appuie sur Entrée. ');
copy(privateKey);
await rl.question('\n2 sur 2 · VAPID_PRIVATE_KEY est copiée.\n    Dans Vercel, ouvre VAPID_PRIVATE_KEY, vide la case Value, colle (Cmd+V), enregistre.\n    Puis reviens ici et appuie sur Entrée. ');
copy('');
rl.close();
console.log('\nTerminé, le presse-papiers est vidé. Dernière étape dans Vercel : Deployments › « ⋯ » du premier › Redeploy.\n');
