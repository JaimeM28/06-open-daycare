export const allergyLabels = {
  peanut: "Maní",
  tree_nuts: "Frutos secos",
  milk: "Leche",
  lactose: "Lactosa",
  egg: "Huevo",
  gluten: "Gluten",
  soy: "Soja",
  fish: "Pescado",
  shellfish: "Mariscos",
} as const;

export type AllergyTag = keyof typeof allergyLabels;

export function isAllergyTag(value: unknown): value is AllergyTag {
  return typeof value === "string" && Object.hasOwn(allergyLabels, value);
}

export type ChildRecord = {
  id: string;
  room_id: string;
  full_name: string;
  birth_date: string;
  enrolled_at: string;
  medical_notes: string | null;
  allergy_tags: AllergyTag[];
  photo_consent: boolean;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
};

export type ChildSummary = Pick<ChildRecord, "id" | "room_id" | "full_name" | "birth_date" | "allergy_tags"> & { parent_children?: { count: number }[] };

export type ChildFormValues = {
  name: string;
  birthDate: string;
  enrollmentDate: string;
  roomId: string;
  allergies: string[];
  notes: string;
  photoConsent: boolean;
};

export type ChildFormErrors = Partial<Record<keyof ChildFormValues, string>>;
export type ChildCreationResult = { success: true } | { success: false; error: string; fields?: ChildFormErrors };
