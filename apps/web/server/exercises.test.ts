import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { catalogExercise, defaultTips, shownTips, STARTER_EXERCISES } from '@coachos/domain';
import { openDatabase, setDb } from './db/client';
import { USERS, WORKSPACE_A, WORKSPACE_B } from './db/fixtures';
import { AppError } from './errors';
import { addMachineExercises, addStarterExercises, createExercise, setExerciseFavorite, finishExerciseClipUpload, removeExerciseClip, startExerciseClipUpload, updateExercise, uploadExerciseClip } from './commands/exercises';
import { listExercises, readExercise, readExerciseClip } from './repo/exercises';
import { setVideoStore, type VideoStore } from './storage/video-store';

// D-096 : bibliothèque d’exercices de musculation, vidéos privées à l’espace.

const meta = (actorId: string) => ({ actorId, idempotencyKey: randomUUID(), requestId: randomUUID(), workspaceId: WORKSPACE_A });
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof AppError) return e.code; throw e; }
}
/** En-tête MP4 minimal (boîte « ftyp ») suivi d’octets quelconques. */
const mp4 = () => Uint8Array.from([0, 0, 0, 24, ...Buffer.from('ftypisom'), 0, 0, 2, 0, ...Buffer.from('isomiso2mp41'), ...new Array(200).fill(7)]);

beforeAll(async () => {
  setDb(await openDatabase());
});

describe('exercices de musculation (D-096)', () => {
  it('le coach crée et modifie ; ses élèves lisent ; un autre espace ne voit rien ; un élève n’écrit pas', async () => {
    const r = await createExercise(meta(USERS.marine), { name: ' Squat sauté ', muscle: 'legs', equipment: ['bodyweight', 'bodyweight'], instructions: 'Amortis la réception.', videoUrl: 'https://youtu.be/abcdefghijk' });
    expect(r.status).toBe(201);
    const { id } = r.body as { id: string };
    const ex = await readExercise(USERS.camille, WORKSPACE_A, id);
    expect(ex).toMatchObject({ name: 'Squat sauté', muscle: 'legs', equipment: ['bodyweight'], videoUrl: 'https://youtu.be/abcdefghijk', clipId: null });
    expect(await readExercise(USERS.hugo, WORKSPACE_A, id)).toBeNull();
    expect(await readExercise(USERS.lea, WORKSPACE_A, id)).toBeNull();
    expect(await codeOf(createExercise(meta(USERS.camille), { name: 'Pompes' }))).toBe('RESOURCE_NOT_VISIBLE');
    // Nom unique (sans tenir compte des majuscules), lien en https seulement.
    expect(await codeOf(createExercise(meta(USERS.marine), { name: 'squat SAUTÉ' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(createExercise(meta(USERS.marine), { name: 'Gainage', videoUrl: 'http://exemple.org/v' }))).toBe('INVALID_FIELDS');
    // Révision attendue, puis retrait : le nom redevient libre.
    expect(await codeOf(updateExercise({ ...meta(USERS.marine), exerciseId: id }, { name: 'Squat sauté', expectedRevision: 7 }))).toBe('CONFLICT_OR_QUOTA');
    await updateExercise({ ...meta(USERS.marine), exerciseId: id }, { name: 'Squat sauté', muscle: 'legs', expectedRevision: 1, archive: true });
    expect((await listExercises(USERS.marine, WORKSPACE_A)).some((e) => e.id === id)).toBe(false);
    expect((await createExercise(meta(USERS.marine), { name: 'Squat sauté' })).status).toBe(201);
  });

  it('favori (D-203) : le coach marque et retire, la révision ne bouge pas ; ni l’élève ni un autre espace n’y touchent', async () => {
    const { id } = (await createExercise(meta(USERS.marine), { name: 'Favori à tester' })).body as { id: string };
    expect((await readExercise(USERS.marine, WORKSPACE_A, id))?.favorite).toBe(false);
    const on = await setExerciseFavorite({ ...meta(USERS.marine), exerciseId: id }, { favorite: true });
    expect(on).toMatchObject({ status: 200, body: { id, favorite: true } });
    expect(await readExercise(USERS.marine, WORKSPACE_A, id)).toMatchObject({ favorite: true, revision: 1 });
    expect((await listExercises(USERS.marine, WORKSPACE_A)).find((e) => e.id === id)?.favorite).toBe(true);
    // Droits : l’élève de l’espace, le coach et l’élève d’un autre espace sont refusés ; l’étoile reste.
    for (const who of [USERS.camille, USERS.hugo, USERS.lea]) {
      expect(await codeOf(setExerciseFavorite({ ...meta(who), exerciseId: id }, { favorite: false }))).toBe('RESOURCE_NOT_VISIBLE');
    }
    expect((await readExercise(USERS.marine, WORKSPACE_A, id))?.favorite).toBe(true);
    expect(await codeOf(setExerciseFavorite({ ...meta(USERS.marine), exerciseId: id }, { favorite: 'oui' }))).toBe('INVALID_FIELDS');
    expect(await codeOf(setExerciseFavorite({ ...meta(USERS.marine), exerciseId: id }, { favorite: true, revision: 2 }))).toBe('INVALID_FIELDS');
    expect(await codeOf(setExerciseFavorite({ ...meta(USERS.marine), exerciseId: randomUUID() }, { favorite: true }))).toBe('RESOURCE_NOT_VISIBLE');
    await setExerciseFavorite({ ...meta(USERS.marine), exerciseId: id }, { favorite: false });
    expect((await readExercise(USERS.marine, WORKSPACE_A, id))?.favorite).toBe(false);
    // Un exercice retiré ne se marque plus.
    await updateExercise({ ...meta(USERS.marine), exerciseId: id }, { name: 'Favori à tester', expectedRevision: 1, archive: true });
    expect(await codeOf(setExerciseFavorite({ ...meta(USERS.marine), exerciseId: id }, { favorite: true }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('exercices de départ ajoutés une fois, sans doublon de nom', async () => {
    await createExercise(meta(USERS.marine), { name: 'POMPES' });
    const first = (await addStarterExercises(meta(USERS.marine))).body as { added: number; skipped: number };
    expect(first).toEqual({ added: STARTER_EXERCISES.length - 1, skipped: 1 });
    expect((await addStarterExercises(meta(USERS.marine))).body).toEqual({ added: 0, skipped: STARTER_EXERCISES.length });
    const list = await listExercises(USERS.camille, WORKSPACE_A);
    expect(list.filter((e) => e.starter)).toHaveLength(STARTER_EXERCISES.length - 1);
    // D-099 : chaque exercice de départ garde sa clé, même renommé ; le coach peut refuser la vidéo de base.
    const goblet = list.find((e) => e.name === 'Squat goblet')!;
    expect(goblet).toMatchObject({ starterKey: 'squat-goblet', useBaseVideo: true });
    await updateExercise({ ...meta(USERS.marine), exerciseId: goblet.id }, { name: 'Goblet squat (mon nom)', muscle: 'legs', expectedRevision: goblet.revision, useBaseVideo: false });
    expect(await readExercise(USERS.camille, WORKSPACE_A, goblet.id)).toMatchObject({ name: 'Goblet squat (mon nom)', starterKey: 'squat-goblet', useBaseVideo: false });
    expect(await codeOf(addStarterExercises(meta(USERS.camille)))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('D-179 : exercices de machine ajoutés avec réglages et consignes, sans doublon, par le seul coach de l’espace', async () => {
    await createExercise(meta(USERS.marine), { name: 'tirage vertical' });
    const r = (await addMachineExercises(meta(USERS.marine), { keys: ['presse-a-cuisses', 'tirage-vertical', 'developpe-machine', 'presse-a-cuisses'] })).body;
    expect(r).toMatchObject({ added: 2, skipped: 1 });
    const again = (await addMachineExercises(meta(USERS.marine), { keys: ['presse-a-cuisses'] })).body as { added: number; skipped: number; items: { key: string; id: string; name: string }[] };
    expect(again).toMatchObject({ added: 0, skipped: 1 });
    const press = (await listExercises(USERS.camille, WORKSPACE_A)).find((e) => e.starterKey === 'presse-a-cuisses')!;
    // D-181 : chaque exercice demandé revient avec son identifiant (déjà là ou ajouté), y compris celui du même nom écrit à la main.
    expect(again.items).toEqual([{ key: 'presse-a-cuisses', id: press.id, name: 'Presse à cuisses' }]);
    const items = (r as { items: { key: string; id: string; name: string }[] }).items;
    expect(items.map((x) => x.key)).toEqual(['presse-a-cuisses', 'tirage-vertical', 'developpe-machine']);
    expect(items[1]!.name).toBe('tirage vertical');
    expect(press).toMatchObject({ name: 'Presse à cuisses', muscle: 'legs', equipment: ['machine'], starter: false, useBaseVideo: true });
    expect(press.instructions).toContain('Réglages : Dossier');
    expect(await codeOf(addMachineExercises(meta(USERS.marine), { keys: ['inconnu'] }))).toBe('INVALID_FIELDS');
    expect(await codeOf(addMachineExercises(meta(USERS.marine), { keys: [] }))).toBe('INVALID_FIELDS');
    // Élève affecté, élève tiers, coach d’un autre espace : refusés.
    expect(await codeOf(addMachineExercises(meta(USERS.camille), { keys: ['rameur-ex'] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(addMachineExercises(meta(USERS.lea), { keys: ['rameur-ex'] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(addMachineExercises(meta(USERS.hugo), { keys: ['rameur-ex'] }))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(addMachineExercises({ ...meta(USERS.marine), workspaceId: WORKSPACE_B }, { keys: ['rameur-ex'] }))).toBe('RESOURCE_NOT_VISIBLE');
  });

  it('vidéo filmée : reconnue par son contenu, lue par l’élève de l’espace, remplacée puis retirée', async () => {
    const { id } = (await createExercise(meta(USERS.marine), { name: 'Rowing élastique maison' })).body as { id: string };
    const up = { actorId: USERS.marine, requestId: randomUUID(), workspaceId: WORKSPACE_A, exerciseId: id };
    expect(await codeOf(uploadExerciseClip(up, Uint8Array.from(Buffer.from('<html>pas une vidéo</html>'))))).toBe('INVALID_FIELDS');
    expect(await codeOf(uploadExerciseClip({ ...up, actorId: USERS.camille }, mp4()))).toBe('RESOURCE_NOT_VISIBLE');
    const first = (await uploadExerciseClip(up, mp4())).body as { clipId: string };
    const clip = await readExerciseClip(USERS.camille, WORKSPACE_A, id);
    expect(clip?.type).toBe('video/mp4');
    expect(clip?.bytes?.length).toBe(mp4().length);
    expect(await readExerciseClip(USERS.lea, WORKSPACE_A, id)).toBeNull();
    const second = (await uploadExerciseClip({ ...up, requestId: randomUUID() }, mp4())).body as { clipId: string };
    expect(second.clipId).not.toBe(first.clipId);
    const rev = (await readExercise(USERS.marine, WORKSPACE_A, id))!.revision;
    expect(rev).toBe(3);
    await removeExerciseClip({ ...meta(USERS.marine), exerciseId: id });
    expect(await readExerciseClip(USERS.camille, WORKSPACE_A, id)).toBeNull();
  });
});

/** Faux stockage en mémoire : ce que le téléphone a envoyé, et ce qui a été retiré. */
function memoryStore() {
  const files = new Map<string, Uint8Array>();
  const removed: string[] = [];
  const store: VideoStore = {
    uploadUrl: async (path) => `https://stockage.test/envoi/${path}?jeton=1`,
    head: async (path) => { const f = files.get(path); return f ? { size: f.length, head: f.slice(0, 4096) } : null; },
    readUrl: async (path, seconds) => `https://stockage.test/lecture/${path}?s=${seconds}`,
    remove: async (paths) => { for (const x of paths) { files.delete(x); removed.push(x); } },
  };
  return { store, files, removed };
}

describe('vidéo envoyée directement au stockage (D-173)', () => {
  it('lien d’envoi au seul coach, vidéo vérifiée puis rattachée, remplacée, retirée ; fichiers refusés supprimés', async () => {
    const { store, files, removed } = memoryStore();
    setVideoStore(store);
    try {
      const { id } = (await createExercise(meta(USERS.marine), { name: 'Fentes filmées' })).body as { id: string };
      const m = (actorId: string, workspaceId = WORKSPACE_A) => ({ ...meta(actorId), workspaceId, exerciseId: id });
      const want = { contentType: 'video/quicktime', size: 30 * 1024 * 1024 };
      // Droits : ni l’élève, ni le coach d’un autre espace ; taille et type bornés.
      expect(await codeOf(startExerciseClipUpload(m(USERS.camille), want))).toBe('RESOURCE_NOT_VISIBLE');
      expect(await codeOf(startExerciseClipUpload(m(USERS.hugo), want))).toBe('RESOURCE_NOT_VISIBLE');
      expect(await codeOf(startExerciseClipUpload(m(USERS.hugo, WORKSPACE_B), want))).toBe('RESOURCE_NOT_VISIBLE');
      expect(await codeOf(startExerciseClipUpload(m(USERS.marine), { ...want, size: 51 * 1024 * 1024 }))).toBe('INVALID_FIELDS');
      expect(await codeOf(startExerciseClipUpload(m(USERS.marine), { ...want, contentType: 'text/html' }))).toBe('INVALID_FIELDS');

      const start = async () => (await startExerciseClipUpload(m(USERS.marine), want)).body as { mode: string; clipId: string; uploadUrl: string };
      const a = await start();
      expect(a.mode).toBe('direct');
      expect(a.uploadUrl).toContain(`${WORKSPACE_A}/${a.clipId}`);
      // Rien d’envoyé, puis un faux fichier : refusés, le faux est supprimé du stockage.
      expect(await codeOf(finishExerciseClipUpload(m(USERS.marine), { clipId: a.clipId }))).toBe('INVALID_FIELDS');
      files.set(`${WORKSPACE_A}/${a.clipId}`, Uint8Array.from(Buffer.from('<html>pas une vidéo</html>')));
      expect(await codeOf(finishExerciseClipUpload(m(USERS.marine), { clipId: a.clipId }))).toBe('INVALID_FIELDS');
      expect(removed).toContain(`${WORKSPACE_A}/${a.clipId}`);

      // Une vraie vidéo : rattachée ; l’élève de l’espace la lit par le stockage, pas un autre espace ; l’élève ne la rattache pas.
      const b = await start();
      files.set(`${WORKSPACE_A}/${b.clipId}`, mp4());
      expect(await codeOf(finishExerciseClipUpload(m(USERS.camille), { clipId: b.clipId }))).toBe('RESOURCE_NOT_VISIBLE');
      const key = randomUUID();
      const done = await finishExerciseClipUpload({ ...m(USERS.marine), idempotencyKey: key }, { clipId: b.clipId });
      expect(done.body).toMatchObject({ id, clipId: b.clipId, revision: 2 });
      expect(await readExerciseClip(USERS.camille, WORKSPACE_A, id)).toEqual({ type: 'video/mp4', path: `${WORKSPACE_A}/${b.clipId}` });
      expect(await readExerciseClip(USERS.lea, WORKSPACE_B, id)).toBeNull();
      // Rejouée (même clé ou nouvelle) : même résultat, pas de doublon.
      expect((await finishExerciseClipUpload({ ...m(USERS.marine), idempotencyKey: key }, { clipId: b.clipId })).body).toEqual(done.body);
      expect((await finishExerciseClipUpload(m(USERS.marine), { clipId: b.clipId })).body).toMatchObject({ clipId: b.clipId, revision: 2 });

      // Remplacée : l’ancienne quitte le stockage ; retirée : la nouvelle aussi.
      const c = await start();
      files.set(`${WORKSPACE_A}/${c.clipId}`, mp4());
      await finishExerciseClipUpload(m(USERS.marine), { clipId: c.clipId });
      expect(removed).toContain(`${WORKSPACE_A}/${b.clipId}`);
      expect(files.has(`${WORKSPACE_A}/${b.clipId}`)).toBe(false);
      await removeExerciseClip({ ...meta(USERS.marine), exerciseId: id });
      expect(files.has(`${WORKSPACE_A}/${c.clipId}`)).toBe(false);
      expect(await readExerciseClip(USERS.camille, WORKSPACE_A, id)).toBeNull();

      // Stockage injoignable : repli sur l’envoi par CoachOS, sans erreur pour le coach.
      setVideoStore({ ...store, uploadUrl: async () => { throw new Error('storage_down'); } });
      expect((await startExerciseClipUpload(m(USERS.marine), want)).body).toEqual({ mode: 'server' });
      // Sans stockage (démonstration) : l’envoi passe par CoachOS, comme avant.
      setVideoStore(null);
      expect((await startExerciseClipUpload(m(USERS.marine), want)).body).toEqual({ mode: 'server' });
      expect(await codeOf(finishExerciseClipUpload(m(USERS.marine), { clipId: c.clipId }))).toBe('ACTION_FORBIDDEN_OR_FEATURE_DISABLED');
    } finally {
      setVideoStore(undefined);
    }
  });
});

describe('conseils de position et catalogue gainage et poids du corps (D-209)', () => {
  it('ajoutés depuis le sélecteur avec leurs consignes ; conseils CoachOS montrés à l’élève, modifiables et effaçables par le seul coach ; ses consignes jamais touchées', async () => {
    const r = await addMachineExercises(meta(USERS.marine), { keys: ['hollow-position-creuse', 'chaise', 'leg-extension'] });
    const items = (r.body as { items: { key: string; id: string }[] }).items;
    expect(r.body).toMatchObject({ added: 3, skipped: 0 });
    const id = items.find((x) => x.key === 'hollow-position-creuse')!.id;
    const ex = (await readExercise(USERS.camille, WORKSPACE_A, id))!;
    expect(ex).toMatchObject({ name: 'Hollow (position creuse)', muscle: 'core', equipment: ['mat', 'bodyweight'], starter: true, starterKey: 'hollow-position-creuse', tips: null });
    expect(ex.instructions).toBe(catalogExercise('hollow-position-creuse')!.instructions);
    expect(shownTips(ex)).toEqual(defaultTips('hollow-position-creuse'));
    const leg = (await readExercise(USERS.camille, WORKSPACE_A, items.find((x) => x.key === 'leg-extension')!.id))!;
    expect(shownTips(leg)).toHaveLength(3);
    expect(await codeOf(addMachineExercises(meta(USERS.marine), { keys: ['inconnu'] }))).toBe('INVALID_FIELDS');
    expect(await codeOf(addMachineExercises(meta(USERS.camille), { keys: ['chaise'] }))).toBe('RESOURCE_NOT_VISIBLE');

    const upd = (body: Record<string, unknown>, who: string = USERS.marine) => updateExercise({ ...meta(who), exerciseId: id }, { name: 'Hollow (position creuse)', muscle: 'core', equipment: ['mat'], ...body });
    // Les notes du coach : réécrites par lui seul ; les conseils absents de la demande ne bougent pas.
    await upd({ instructions: 'Mes notes à moi.', expectedRevision: 1 });
    expect(await readExercise(USERS.camille, WORKSPACE_A, id)).toMatchObject({ instructions: 'Mes notes à moi.', tips: null });
    // Ses conseils, un par ligne (puces retirées) ; ses notes restent.
    await upd({ instructions: 'Mes notes à moi.', tips: '- Reins au sol\n\n• Regarde tes pieds ', expectedRevision: 2 });
    let now = (await readExercise(USERS.camille, WORKSPACE_A, id))!;
    expect(now).toMatchObject({ instructions: 'Mes notes à moi.', tips: 'Reins au sol\nRegarde tes pieds' });
    expect(shownTips(now)).toEqual(['Reins au sol', 'Regarde tes pieds']);
    await upd({ instructions: 'Mes notes à moi.', expectedRevision: 3 });
    expect((await readExercise(USERS.camille, WORKSPACE_A, id))?.tips).toBe('Reins au sol\nRegarde tes pieds');
    // Effacés : l’élève n’en lit plus aucun.
    await upd({ instructions: 'Mes notes à moi.', tips: '', expectedRevision: 4 });
    now = (await readExercise(USERS.camille, WORKSPACE_A, id))!;
    expect(now.tips).toBe('');
    expect(shownTips(now)).toEqual([]);
    // Ceux de CoachOS repris tels quels : de nouveau suivis.
    await upd({ instructions: 'Mes notes à moi.', tips: defaultTips('hollow-position-creuse').join('\n'), expectedRevision: 5 });
    expect(await readExercise(USERS.camille, WORKSPACE_A, id)).toMatchObject({ tips: null, instructions: 'Mes notes à moi.' });
    // Droits et bornes : l’élève et un autre espace refusés ; sept lignes refusées ; rien n’a bougé.
    for (const who of [USERS.camille, USERS.hugo, USERS.lea]) expect(await codeOf(upd({ tips: 'Piraté', expectedRevision: 6 }, who))).toBe('RESOURCE_NOT_VISIBLE');
    expect(await codeOf(upd({ tips: 'a\nb\nc\nd\ne\nf\ng', expectedRevision: 6 }))).toBe('INVALID_FIELDS');
    expect(await readExercise(USERS.marine, WORKSPACE_A, id)).toMatchObject({ tips: null, revision: 6 });
    // Exercice créé par le coach : ses conseils, ou aucun.
    const own = (await createExercise(meta(USERS.marine), { name: 'Gainage maison', tips: 'Dos plaqué au sol' })).body as { id: string };
    expect(shownTips((await readExercise(USERS.camille, WORKSPACE_A, own.id))!)).toEqual(['Dos plaqué au sol']);
    const bare = (await createExercise(meta(USERS.marine), { name: 'Gainage sans conseil', tips: '' })).body as { id: string };
    expect((await readExercise(USERS.camille, WORKSPACE_A, bare.id))?.tips).toBeNull();
  });
});
