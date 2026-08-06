'use client';

import { useState } from 'react';

/**
 * The one way out of a session (§9.2, D17). It ends at `/login` through a full document load
 * rather than a router navigation: signing out has to leave nothing of the previous person
 * behind, and the App Router cache, the composer's open dialogs and every piece of client
 * state go with the document.
 */
export function SignOutButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // The endpoint answers 204 whether or not a session was there, so the only way to land
      // here is an unreachable server. The login screen is still the honest destination: it
      // says plainly whether the session survived, which staying on this page would not.
    }
    window.location.assign('/login');
  }

  return (
    <button className="text-button" type="button" disabled={pending} onClick={() => void signOut()}>
      {pending ? pendingLabel : label}
    </button>
  );
}
