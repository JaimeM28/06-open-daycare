import { FeedIcon } from "@/app/components/feed/feed-icons";
export function LinkedParents() {
  return (
    <section className="rounded-2xl border border-border bg-surface px-[18px] py-4" aria-label="Padres vinculados">
      <h2 className="mb-[14px] text-[12.5px] font-extrabold tracking-[0.8px] text-[#8A7C6D]">
        PADRES VINCULADOS
      </h2>
      <div className="flex flex-col gap-[14px]">
        <p className="text-[14.5px] text-muted">Sin padres vinculados.</p>
        <button type="button" disabled aria-describedby="parent-link-unavailable" className="flex cursor-default items-center gap-3 rounded-sm pt-2 text-left opacity-60">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-[#D8CBBA] text-[#B0A290]">
            <FeedIcon name="plus" size={18} strokeWidth={2.2} />
          </span>
          <span className="text-[14.5px] font-extrabold text-[#C5503A]">
            Vincular padre
          </span>
        </button>
        <p id="parent-link-unavailable" className="text-xs text-muted">La vinculación de familiares todavía no está disponible.</p>
      </div>
    </section>
  );
}
