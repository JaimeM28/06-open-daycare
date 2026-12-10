const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const sharp = require("sharp");
const { load } = require("./spec-13-load.cjs");
const { validateAndSanitizeImage } = load("app/lib/posts/images.ts");
const { getRecipientSuffix, validatePostPayload, validatePhotoFiles } = load("app/lib/posts/validation.ts");
const hash = (value) => createHash("sha256").update(value).digest("hex");

async function main() {
  for (const [format, mime] of [["jpeg", "image/jpeg"], ["png", "image/png"], ["webp", "image/webp"]]) {
    const input = await sharp({ create: { width: 12, height: 8, channels: 3, background: "#C7E7F1" } }).toFormat(format).withMetadata({ orientation: 6 }).toBuffer();
    const output = await validateAndSanitizeImage(input, mime, hash(input));
    const metadata = await sharp(output).metadata();
    assert.equal(metadata.format, format);
    assert.equal(metadata.width, 8);
    assert.equal(metadata.height, 12);
    assert.equal(metadata.exif, undefined);
    await assert.rejects(() => validateAndSanitizeImage(input, mime, "0".repeat(64)));
    const truncated = input.subarray(0, Math.floor(input.length / 2));
    await assert.rejects(() => validateAndSanitizeImage(truncated, mime, hash(truncated)));
    await assert.rejects(() => validateAndSanitizeImage(input, mime === "image/png" ? "image/jpeg" : "image/png", hash(input)));
  }
  for (const input of [Buffer.alloc(0), Buffer.from("not an image"), Buffer.alloc(5_000_001)]) {
    await assert.rejects(() => validateAndSanitizeImage(input, "image/png", hash(input)));
  }
  const huge = await sharp({ create: { width: 6400, height: 6400, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(() => validateAndSanitizeImage(huge, "image/png", hash(huge)));
  assert(validatePostPayload({ mode: "children", roomId: null, childIds: ["f4000000-0000-4000-8000-000000000001"], type: "photo", text: "Solo texto", photos: [] }));
  assert.equal(validatePostPayload({}), false);
  const base = { mode: "children", roomId: null, childIds: ["f4000000-0000-4000-8000-000000000001"], type: "activity", text: "Valid", photos: [] };
  for (const text of ["", "   ", "x".repeat(3001), " leading"]) assert.equal(validatePostPayload({ ...base, text }), false);
  assert(validatePostPayload({ ...base, text: "😀".repeat(3000) }));
  assert.equal(validatePostPayload({ ...base, type: { toString: "malformed" } }), false);
  assert.equal(validatePostPayload({ ...base, mode: "room", roomId: base.childIds[0], childIds: { length: 0 } }), false);
  const colliding = [{ id: "10000000-0000-4000-8000-000000000001" }, { id: "20000000-0000-4000-8000-000000000001" }];
  assert.notEqual(getRecipientSuffix(colliding[0].id, colliding), getRecipientSuffix(colliding[1].id, colliding));
  assert(validatePhotoFiles(Array.from({ length: 6 }, () => new File(["x"], "a.png", { type: "image/png" }))));
  console.log("SPEC13 real image decoder: JPG/PNG/WebP, orientation, metadata removal, fingerprints, corrupted/oversized files and pixel limits passed");
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
