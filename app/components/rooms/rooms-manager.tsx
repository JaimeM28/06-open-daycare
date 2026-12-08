"use client";

import { useRef, useState } from "react";
import { FeedIcon } from "@/app/components/feed/feed-icons";
import { getRoomLabels, type Room } from "@/app/lib/rooms/model";
import { RoomModal, type RoomModalState } from "./room-modal";

export function RoomsManager({ rooms }: { rooms: Room[] }) {
  const [modal, setModal] = useState<RoomModalState | null>(null);
  const [message, setMessage] = useState("");
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const labels = getRoomLabels(rooms);

  function openModal(state: RoomModalState) {
    setMessage("");
    setModal(state);
  }

  function handleSuccess(nextMessage: string) {
    setModal(null);
    setMessage(nextMessage);
    createButtonRef.current?.focus();
  }

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-extrabold tracking-wide text-[#D9583C]">GESTIÓN</p>
          <h1 className="font-heading text-[30px] font-semibold">Salas</h1>
          <p className="mt-2 text-sm text-muted">Organizá las salas de tu guardería.</p>
        </div>
        <button ref={createButtonRef} type="button" onClick={() => openModal({ operation: "create" })}
          className="flex cursor-pointer items-center gap-2 rounded-[14px] bg-[linear-gradient(180deg,#F4977E,#EE8164)] px-[18px] py-3 font-extrabold text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          <FeedIcon name="plus" size={18} /> Crear sala
        </button>
      </header>
      <p role="status" className="mb-4 text-sm font-bold text-foreground">{message}</p>
      {rooms.length === 0 ? (
        <p className="rounded-[18px] border border-border bg-surface p-6 text-center text-muted">Todavía no hay salas. Creá la primera para poder asignar niños.</p>
      ) : (
        <ul aria-label="Salas de tu guardería" className="space-y-3">
          {rooms.map((room) => {
            const label = labels.get(room.id) ?? room.name;
            return (
              <li key={room.id} className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-[18px] border border-border bg-surface p-5">
                <div className="flex min-w-0 flex-1 basis-40 items-center gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-[#C5503A]"><FeedIcon name="sun" size={23} /></span>
                  <h2 className="min-w-0 break-words font-heading text-xl font-semibold">{label}</h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" aria-label={`Renombrar ${label}`} onClick={() => openModal({ operation: "rename", room, label })}
                    className="cursor-pointer rounded-xl border border-border px-3 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-accent">Renombrar</button>
                  <button type="button" aria-label={`Eliminar ${label}`} onClick={() => openModal({ operation: "delete", room, label })}
                    className="cursor-pointer rounded-xl border border-border px-3 py-2 text-sm font-bold text-[#C5413A] focus-visible:outline-2 focus-visible:outline-accent">Eliminar</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {modal && <RoomModal state={modal} onClose={() => setModal(null)} onSuccess={handleSuccess} />}
    </>
  );
}
