/* eslint-disable @typescript-eslint/no-unused-expressions -- Función ejecutada por Playwright MCP. */
async (page) => {
  const base = "http://localhost:3221";
  const account = await (await page.request.get("http://127.0.0.1:3198/admin")).json();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/login?next=/ninos`);
  if (new URL(page.url()).pathname === "/login") {
    await page.getByLabel("EMAIL", { exact: true }).fill(account.email);
    await page.getByLabel("CONTRASEÑA", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  }
  await page.getByRole("heading", { name: "Niños", exact: true }).waitFor();
  const management = await page.context().newPage();
  try {
    await management.goto(`${base}/salas`);
    await management.getByRole("button", { name: "Crear sala", exact: true }).click();
    await management.getByLabel("NOMBRE DE LA SALA", { exact: true }).fill("SPEC10 SPEC11 Disposable");
    await management.getByRole("button", { name: "Guardar", exact: true }).click();
    await management.getByRole("dialog").waitFor({ state: "detached" });
    await management.getByRole("heading", { name: "SPEC10 SPEC11 Disposable", exact: true }).waitFor();
    await page.goto(`${base}/ninos`);
    await page.getByRole("button", { name: "Agregar niño", exact: true }).click();
    await page.getByLabel("NOMBRE COMPLETO", { exact: true }).fill("SPEC11 Recovered Fictional");
    await page.getByLabel("FECHA DE NACIMIENTO", { exact: true }).fill("01/01/2020");
    await page.getByLabel("SALA", { exact: true }).selectOption({ label: "SPEC10 SPEC11 Disposable" });
    await management.getByRole("button", { name: "Eliminar SPEC10 SPEC11 Disposable", exact: true }).click();
    await management.getByRole("button", { name: "Eliminar sala", exact: true }).click();
    await management.getByRole("dialog").waitFor({ state: "detached" });
    await management.getByRole("heading", { name: "SPEC10 SPEC11 Disposable", exact: true }).waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "La sala ya no está disponible" }).waitFor();
    if (await page.getByLabel("NOMBRE COMPLETO", { exact: true }).inputValue() !== "SPEC11 Recovered Fictional") throw new Error("Server error lost input");
    await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "alert");
    const availableRoom = (await page.locator('select[name="roomId"] option').allTextContents())
      .find((label) => label.startsWith("SPEC10 SPEC11 Sala"));
    if (!availableRoom) throw new Error("Available fixture room missing");
    await page.getByLabel("SALA", { exact: true }).selectOption({ label: availableRoom });
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.locator('main a[href^="/nino/"]').filter({ hasText: "SPEC11 Recovered Fictional" }).waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: "Agregar niño", exact: true }).click();
    await page.getByLabel("Hay consentimiento para tomar y compartir fotos.").scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: ".playwright-mcp/spec-11-mobile-bottom.png" });
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    return { deletedRoomRejected: true, valuesPreserved: true, serverErrorFocused: true, retryWithAvailableRoom: true, mobileFormScrollable: true };
  } finally {
    await management.close();
  }
}
