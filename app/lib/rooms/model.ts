export type Room = {
  id: string;
  daycare_id: string;
  name: string;
  created_at: string;
};

export type RoomMutation =
  | { operation: "create"; name: string }
  | { operation: "rename"; id: string; name: string }
  | { operation: "delete"; id: string };

export type RoomMutationResult = { success: true } | { success: false; error: string };

export function validateRoomName(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return "Ingresá el nombre de la sala.";
  if (Array.from(value.trim()).length > 80) return "El nombre puede tener hasta 80 caracteres.";
  return null;
}

export function isRoomId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function getRoomLabels(rooms: Room[]): Map<string, string> {
  const groups = new Map<string, Room[]>();
  for (const room of rooms) {
    const key = room.name.toLocaleLowerCase("es");
    const group = groups.get(key) ?? [];
    group.push(room);
    groups.set(key, group);
  }

  const labels = new Map<string, string>();
  for (const group of groups.values()) {
    for (const room of group) {
      let suffixLength = 8;
      while (group.some((other) => other.id !== room.id && other.id.slice(-suffixLength) === room.id.slice(-suffixLength))) {
        suffixLength += 1;
      }
      labels.set(room.id, group.length > 1 ? `${room.name} · ${room.id.slice(-suffixLength)}` : room.name);
    }
  }
  return labels;
}
