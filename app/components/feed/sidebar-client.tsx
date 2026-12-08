"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { FeedIcon, type FeedIconName } from "./feed-icons";
import { MobileNavigation } from "./mobile-navigation";
import { usePosts } from "./posts-provider";
import type { AccessUser } from "@/app/lib/auth/access-context";
import { LogoutButton } from "@/app/components/auth/logout-button";

const navigationItems: { label: string; icon: FeedIconName }[] = [
  { label: "Avisos", icon: "bell" },
  { label: "Mi cuenta", icon: "user" },
];

export type SidebarSection = "feed" | "children" | "rooms";

const pageLinks: { label: string; icon: FeedIconName; href: string; section: SidebarSection }[] = [
  { label: "Feed", icon: "home", href: "/", section: "feed" },
  { label: "Niños", icon: "children", href: "/ninos", section: "children" },
  { label: "Salas", icon: "sun", href: "/salas", section: "rooms" },
];

function SidebarBrand({ daycareName, compact = false }: { daycareName: ReactNode; compact?: boolean }) {
  return (
      <div className={`flex items-center gap-[11px] ${compact ? "min-w-0 flex-1" : "px-2 pt-1 pb-[22px]"}`}>
        <div className="flex size-[38px] shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(155deg,#F8C3A8,#F2937A)] text-white">
          <FeedIcon name="sun" size={21} strokeWidth={2.2} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-heading text-[17px] leading-none font-semibold">
            OpenDayCare
          </div>
          <div className="mt-0.5 text-[11.5px] wrap-break-word text-subtle">{daycareName}</div>
        </div>
      </div>
  );
}

function SidebarContent({ activeSection, daycareName, user }: { activeSection: SidebarSection; daycareName: ReactNode; user: AccessUser }) {
  const { openPostForm } = usePosts();
  return (
    <>
      <SidebarBrand daycareName={daycareName} />
      <button
        type="button"
        data-create-post
        onClick={openPostForm}
        className="mb-[18px] flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[linear-gradient(180deg,#F4977E,#EE8164)] p-3 text-[14.5px] font-extrabold text-white shadow-[0_8px_18px_-8px_rgba(238,129,100,0.75)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <FeedIcon name="plus" size={17} strokeWidth={2.4} />
        Nueva publicación
      </button>

      <nav aria-label="Navegación principal" className="flex flex-1 flex-col gap-1">
        {pageLinks.filter(({ section }) => section !== "rooms" || user.role === "admin").map(({ label, icon, href, section }) => (
          <Link
            key={section}
            href={href}
            aria-current={activeSection === section ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-[11px] text-[14.5px] focus-visible:outline-2 focus-visible:outline-accent ${activeSection === section ? "bg-accent-soft font-extrabold text-[#D9583C]" : "font-semibold text-[#6E6359]"}`}
          >
            <FeedIcon name={icon} />
            {label}
          </Link>
        ))}
        {navigationItems.map(({ label, icon }) => (
          <button
            key={icon}
            type="button"
            disabled
            className="flex cursor-default items-center gap-3 rounded-xl px-3 py-[11px] text-left text-[14.5px] font-semibold text-[#6E6359]"
          >
            <FeedIcon name={icon} />
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-2.5 border-t border-border pt-[14px]">
        <div className="flex items-center gap-[11px] px-2 py-1.5">
          <div className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-[#F2937A] font-heading text-[16px] font-semibold text-white">
            {Array.from(user.fullName.trim())[0]?.toLocaleUpperCase("es")}
          </div>
          <div className="min-w-0 flex-1">
            <div className="wrap-break-word text-[14px] font-extrabold">{user.fullName}</div>
            <div className="text-[12px] text-subtle">{user.role === "admin" ? "Administrador/a" : "Personal"}</div>
          </div>
          <LogoutButton />
        </div>
      </div>
    </>
  );
}

export function SidebarClient({ activeSection, daycareName, user }: { activeSection: SidebarSection; daycareName: ReactNode; user: AccessUser }) {
  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-border bg-surface px-4 py-6 md:flex">
        <SidebarContent activeSection={activeSection} daycareName={daycareName} user={user} />
      </aside>
      <MobileNavigation brand={<SidebarBrand daycareName={daycareName} compact />}>
        <SidebarContent activeSection={activeSection} daycareName={daycareName} user={user} />
      </MobileNavigation>
    </>
  );
}
