"use client";

import { useRef, useState } from "react";
import { logout } from "@/app/lib/auth/actions";
import { FeedIcon } from "@/app/components/feed/feed-icons";

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const submitted = useRef(false);

  async function handleLogout() {
    if (submitted.current) return;
    submitted.current = true;
    setPending(true);
    try {
      const result = await logout();
      if (result.localCleared) {
        // La navegación completa elimina también las páginas retenidas por Activity.
        window.location.replace(result.error ? "/login?error=logout-unconfirmed" : "/login");
        return;
      }
      setError(result.error);
    } catch {
      setError("No pudimos cerrar la sesión. Reintentá.");
    }
    submitted.current = false;
    setPending(false);
  }

  return (
    <div>
      <button type="button" onClick={handleLogout} disabled={pending} aria-label="Cerrar sesión" title="Cerrar sesión"
        className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-background text-muted focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60">
        <FeedIcon name="logout" size={16} />
      </button>
      {pending && <span role="status" className="sr-only">Cerrando sesión…</span>}
      {error && <p role="alert" className="mt-2 max-w-40 text-xs text-[#C5413A]">{error}</p>}
    </div>
  );
}
