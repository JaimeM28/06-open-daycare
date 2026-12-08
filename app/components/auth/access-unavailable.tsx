"use client";

export function AccessUnavailable({ retry }: { retry?: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-sm text-center">
        <p role="alert" className="mb-5 text-muted">No pudimos verificar tu acceso. Reintentá en unos momentos.</p>
        <button type="button" onClick={retry ?? (() => window.location.reload())}
          className="cursor-pointer rounded-xl bg-accent px-5 py-3 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          Reintentar
        </button>
      </div>
    </main>
  );
}
