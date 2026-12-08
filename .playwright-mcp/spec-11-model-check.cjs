/* eslint-disable @typescript-eslint/no-require-imports -- Verificación local sin un runner adicional. */
const assert = require("node:assert/strict");
const { loadModule } = require("./supabase-ssr-check.cjs");

function loadChildrenModules() {
  const rooms = loadModule("app/lib/rooms/model.ts");
  const model = loadModule("app/lib/children/model.ts");
  const dates = loadModule("app/lib/children/dates.ts");
  const form = loadModule("app/lib/child-form.ts", {
    "@/app/lib/rooms/model": rooms, "./children/model": model, "./children/dates": dates,
  });
  const repository = loadModule("app/lib/children/repository.ts", {
    "@/app/lib/child-form": form, "@/app/lib/rooms/model": rooms, "./dates": dates,
  });
  return { rooms, model, dates, form, repository };
}

function checkModel() {
  const { model, dates, form } = loadChildrenModules();
  assert.equal(dates.getBusinessToday(new Date("2026-12-09T02:59:59Z")), "2026-12-08");
  assert.equal(dates.getBusinessToday(new Date("2026-12-09T03:00:00Z")), "2026-12-09");
  for (const value of ["29/02/2023", "31/04/2024", "00/01/2020", "01/13/2020", "01/01/0000", "1/1/2020", "2020-01-01"]) {
    assert.equal(dates.parseFormDate(value), null, "Invalid date accepted");
  }
  assert.equal(dates.parseFormDate("29/02/2000"), "2000-02-29");
  assert.equal(dates.parseFormDate("29/02/1900"), null);
  assert.equal(dates.parseFormDate("01/01/0001"), "0001-01-01");
  assert.equal(dates.formatCalendarDate("2020-02-29"), "29/02/2020");
  assert.equal(dates.calculateAge("2020-12-09", "2026-12-08"), 5);
  assert.equal(dates.calculateAge("2020-12-08", "2026-12-08"), 6);
  assert.equal(Object.keys(model.allergyLabels).length, 9);
  for (const tag of Object.keys(model.allergyLabels)) assert.equal(model.isAllergyTag(tag), true);
  for (const tag of ["Maní", "unknown", "toString", null, 1]) assert.equal(model.isAllergyTag(tag), false);
  const input = {
    name: "  SPEC11 Fictional Child  ", birthDate: "29/02/2020", enrollmentDate: "08/12/2026",
    roomId: "c3000000-0000-4000-8000-000000000001", allergies: [], notes: "", photoConsent: false,
  };
  const today = "2026-12-08";
  assert.equal(Object.keys(form.validateChildForm(input, today)).length, 0);
  for (const [field, value] of [
    ["name", " \t "], ["birthDate", "09/12/2026"], ["birthDate", "29/02/2023"],
    ["enrollmentDate", "09/12/2026"], ["enrollmentDate", "28/02/2020"],
    ["roomId", "Soles"], ["allergies", ["Maní"]], ["allergies", "milk"],
    ["notes", null], ["photoConsent", "false"],
  ]) assert.ok(form.validateChildForm({ ...input, [field]: value }, today)[field], `Invalid ${field} accepted`);
  for (const zone of ["UTC", "Pacific/Kiritimati", "America/Los_Angeles"]) {
    const previous = process.env.TZ;
    try {
      process.env.TZ = zone;
      assert.equal(dates.parseFormDate("29/02/2020"), "2020-02-29");
      assert.equal(dates.getBusinessToday(new Date("2026-12-09T01:00:00Z")), today);
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  }
  console.log("SPEC11 model: calendar dates, timezone boundary, age, catalog and form validation passed");
}

module.exports = { loadChildrenModules };
if (require.main === module) checkModel();
