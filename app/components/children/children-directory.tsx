"use client";

import { useState } from "react";
import type { ChildSummary } from "@/app/lib/children/model";
import { getBusinessToday } from "@/app/lib/children/dates";
import { getRoomLabels, type Room } from "@/app/lib/rooms/model";
import { FeedIcon } from "@/app/components/feed/feed-icons";
import { ChildCard } from "./child-card";
import { AddChildModal } from "./add-child-modal";

function normalizeSearch(value: string) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

export function ChildrenDirectory({ items, rooms, today }: { items: ChildSummary[]; rooms: Room[]; today: string }) {
  const [search, setSearch] = useState("");
  const [isAddingChild, setIsAddingChild] = useState(false);
  const [formToday, setFormToday] = useState(today);
  const [message, setMessage] = useState("");
  const query = normalizeSearch(search);
  const filteredChildren = items.filter((child) => normalizeSearch(child.full_name).includes(query));
  const roomLabels = getRoomLabels(rooms);
  const groups = rooms.map((room) => ({ room, children: filteredChildren.filter((child) => child.room_id === room.id) }))
    .filter((group) => group.children.length > 0);

  function openModal() {
    setMessage("");
    setFormToday(getBusinessToday());
    setIsAddingChild(true);
  }

  function handleSuccess() {
    setIsAddingChild(false);
    setMessage("Niño guardado correctamente.");
  }

  return (
    <>
      <header className="mb-[22px] flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1 text-[12.5px] font-extrabold tracking-[0.8px] text-[#D9583C]">GESTIÓN</div>
          <h1 className="font-heading text-[30px] font-semibold">Niños</h1>
        </div>
        <button type="button" disabled={rooms.length === 0} onClick={openModal} className="flex cursor-pointer items-center gap-2 rounded-[14px] bg-[linear-gradient(180deg,#F4977E,#EE8164)] px-[18px] py-[11px] text-[14.5px] font-extrabold text-white shadow-[0_8px_18px_-8px_rgba(238,129,100,0.7)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-60">
          <FeedIcon name="plus" size={17} strokeWidth={2.4} />
          Agregar niño
        </button>
      </header>
      <p role="status" className={message ? "mb-4 text-sm font-bold" : "sr-only"}>{message}</p>
      {rooms.length === 0 && <p className="mb-4 rounded-[14px] border border-border bg-surface p-4 text-sm text-muted">Para agregar niños, un administrador debe crear una sala de tu guardería.</p>}
      <label className="mb-[22px] flex items-center gap-[11px] rounded-[14px] border border-border bg-surface px-4 py-3 focus-within:ring-2 focus-within:ring-accent">
        <FeedIcon name="search" size={18} className="shrink-0 text-[#B0A290]" />
        <span className="sr-only">Buscar niño</span>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar niño…"
          className="min-w-0 flex-1 border-none bg-transparent px-[2px] py-px text-[15px] text-foreground outline-none placeholder:text-[#B6A99B]"
        />
      </label>
      {groups.map(({ room, children }) => <section key={room.id} aria-labelledby={`room-${room.id}`} className="mb-6">
        <div className="mb-[14px] flex items-center gap-3">
          <h2 id={`room-${room.id}`} className="min-w-0 break-words text-[12.5px] font-extrabold tracking-[0.8px]">SALA {roomLabels.get(room.id)}</h2>
          <span aria-live="polite" className="text-[13px] text-subtle">
            {children.length} {children.length === 1 ? "niño" : "niños"}
          </span>
          <span aria-hidden="true" className="h-px flex-1 bg-[#E7DAC8]" />
        </div>
        <div className="grid grid-cols-1 gap-[14px] md:grid-cols-2">
          {children.map((child) => <ChildCard key={child.id} child={child} today={today} />)}
        </div>
      </section>)}
      {filteredChildren.length === 0 && <p role="status" className="rounded-[18px] border border-border bg-surface p-6 text-center text-muted">{items.length === 0 ? "Todavía no hay niños registrados." : "No se encontraron niños."}</p>}
      {isAddingChild && <AddChildModal rooms={rooms} today={formToday} onClose={() => setIsAddingChild(false)} onSuccess={handleSuccess} />}
    </>
  );
}
