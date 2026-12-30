import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/**
 * Client Supabase lié aux cookies de la requête (flux PKCE). Dans un composant serveur,
 * l’écriture de cookie est impossible : le proxy rafraîchit la session avant le rendu.
 */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Composant serveur : lecture seule, le proxy s’en charge.
        }
      },
    },
  });
}

/**
 * Client sans cookie ni session, pour la seule demande « Mot de passe oublié ». Sans PKCE, le lien de l’e-mail ne dépend
 * plus d’un secret gardé par le navigateur qui a fait la demande : il s’ouvre depuis n’importe quel appareil.
 */
export function supabaseRecoveryRequest() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export { safeNext } from '@coachos/domain';
