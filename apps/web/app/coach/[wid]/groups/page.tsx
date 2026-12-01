import { redirect } from 'next/navigation';

/** D-230 (finitions de l’audit d’usage) : « /groups » sans groupe menait à une page introuvable ; les groupes vivent dans Calendrier › Groupes. */
export default async function GroupsIndex({ params }: { params: Promise<{ wid: string }> }) {
  const { wid } = await params;
  redirect(`/coach/${wid}/group-sessions`);
}
