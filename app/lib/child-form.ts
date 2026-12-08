import { isRoomId } from "@/app/lib/rooms/model";
import { isAllergyTag, type ChildFormErrors, type ChildFormValues } from "./children/model";
import { parseFormDate } from "./children/dates";

export type { ChildFormErrors, ChildFormValues } from "./children/model";

export function validateChildForm(values: ChildFormValues, today: string): ChildFormErrors {
  const errors: ChildFormErrors = {};
  if (typeof values.name !== "string" || !values.name.trim()) {
    errors.name = "Ingresá el nombre completo.";
  }
  const birthDate = typeof values.birthDate === "string" ? parseFormDate(values.birthDate) : null;
  const enrollmentDate = typeof values.enrollmentDate === "string" ? parseFormDate(values.enrollmentDate) : null;
  if (!birthDate) errors.birthDate = "Ingresá una fecha válida con formato dd/mm/aaaa.";
  else if (birthDate > today) errors.birthDate = "La fecha de nacimiento no puede ser futura.";
  if (!enrollmentDate) errors.enrollmentDate = "Ingresá una fecha válida con formato dd/mm/aaaa.";
  else if (enrollmentDate > today) errors.enrollmentDate = "La fecha de ingreso no puede ser futura.";
  else if (birthDate && enrollmentDate < birthDate) errors.enrollmentDate = "El ingreso no puede ser anterior al nacimiento.";
  if (!isRoomId(values.roomId)) errors.roomId = "Seleccioná una sala válida.";
  if (!Array.isArray(values.allergies) || !values.allergies.every(isAllergyTag)) {
    errors.allergies = "Seleccioná alergias del catálogo.";
  }
  if (typeof values.notes !== "string") errors.notes = "Las notas médicas no son válidas.";
  if (typeof values.photoConsent !== "boolean") errors.photoConsent = "Indicá si hay consentimiento de fotos.";
  return errors;
}
