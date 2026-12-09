import Link from "next/link";
import { allergyLabels, type ChildSummary } from "@/app/lib/children/model";
import { calculateAge } from "@/app/lib/children/dates";
import { FeedIcon } from "@/app/components/feed/feed-icons";

export function ChildCard({ child, today }: { child: ChildSummary; today: string }) {
  const parentCount = child.parent_children?.[0]?.count ?? 0;
  return (
    <Link
      href={`/nino/${child.id}`}
      className="flex min-w-0 items-center gap-[14px] rounded-[18px] border border-border bg-surface p-4 shadow-[0_4px_14px_-12px_rgba(120,90,60,0.5)] transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-[#F2A78E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:max-lg:flex-wrap"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#CCD8F4] font-heading text-[19px] font-semibold text-[#4E72C8]">
        {Array.from(child.full_name)[0]?.toLocaleUpperCase("es")}
      </span>
      <div className="min-w-0 flex-1 md:max-lg:basis-[calc(100%_-_62px)]">
        <h3 className="break-words font-heading text-[16px] font-semibold">{child.full_name}</h3>
        <p className="text-[13px] text-subtle">
          {calculateAge(child.birth_date, today)} años · {parentCount === 0 ? "sin padres vinculados" : `${parentCount} ${parentCount === 1 ? "familiar vinculado" : "familiares vinculados"}`}
        </p>
      </div>
      {child.allergy_tags.length > 0 ? (
        <span className="max-w-[45%] shrink-0 break-words rounded-full bg-[#FBD8CC] px-[9px] py-[5px] text-[11px] font-extrabold text-[#D9684A]">
          {child.allergy_tags.map((tag) => allergyLabels[tag]).join(", ")}
        </span>
      ) : (
        <FeedIcon name="chevronRight" size={18} strokeWidth={2.2} className="shrink-0 text-[#CBB89F]" />
      )}
    </Link>
  );
}
