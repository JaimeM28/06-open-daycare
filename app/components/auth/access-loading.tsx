export function AccessLoading() {
  return (
    <div role="status" className="flex min-h-screen items-center justify-center bg-background p-6">
      <span aria-hidden="true" className="size-9 animate-spin rounded-full border-[3px] border-accent/20 border-t-accent motion-reduce:animate-none" />
      <span className="sr-only">Cargando…</span>
    </div>
  );
}
