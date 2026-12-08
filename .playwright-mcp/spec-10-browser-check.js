/* eslint-disable @typescript-eslint/no-unused-expressions -- Función evaluada directamente por Playwright MCP. */
async (page) => {
  const base = "http://localhost:3220";
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const fixture = async (role) => (await page.request.get(`http://127.0.0.1:3198/${role}`)).json();
  const login = async (role) => {
    const account = await fixture(role);
    await page.goto(`${base}/login?next=/salas`);
    await page.getByLabel("EMAIL", { exact: true }).fill(account.email);
    await page.getByLabel("CONTRASEÑA", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
    return account;
  };
  const logout = async () => {
    await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    await page.getByLabel("EMAIL", { exact: true }).waitFor();
  };
  const saveName = async (name) => {
    await page.getByLabel("NOMBRE DE LA SALA", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
  };

  await page.context().clearCookies();
  await page.setViewportSize({ width: 1440, height: 900 });
  const guest = await page.request.get(`${base}/salas`, { maxRedirects: 0 });
  check(guest.status() === 307, "Guest route not protected");
  check(new URL(guest.headers().location, base).searchParams.get("next") === "/salas", "Destination lost");
  await login("admin");
  await page.getByRole("heading", { name: "Salas", exact: true }).waitFor();
  await page.getByText("Todavía no hay salas. Creá la primera para poder asignar niños.", { exact: true }).waitFor();
  check(await page.getByRole("link", { name: "Salas", exact: true }).count() === 1, "Admin navigation missing");
  await page.getByRole("button", { name: "Crear sala", exact: true }).click();
  await page.getByLabel("NOMBRE DE LA SALA", { exact: true }).fill("SPEC10 discarded");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  check(await page.getByRole("heading", { name: "SPEC10 discarded", exact: true }).count() === 0, "Cancel saved data");
  await page.getByRole("button", { name: "Crear sala", exact: true }).click();
  await page.getByLabel("NOMBRE DE LA SALA", { exact: true }).fill("   ");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.locator("#room-error").filter({ hasText: "Ingresá el nombre de la sala." }).waitFor();
  await page.getByLabel("NOMBRE DE LA SALA", { exact: true }).fill("A".repeat(81));
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.locator("#room-error").filter({ hasText: "hasta 80" }).waitFor();
  await saveName("  SPEC10 Room  ");
  await page.getByRole("heading", { name: "SPEC10 Room", exact: true }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "SPEC10 Room", exact: true }).waitFor();
  await page.getByRole("button", { name: "Renombrar SPEC10 Room", exact: true }).click();
  await saveName("SPEC10 Renamed");
  await page.getByRole("heading", { name: "SPEC10 Renamed", exact: true }).waitFor();
  await page.getByRole("button", { name: "Crear sala", exact: true }).click();
  await saveName("SPEC10 Renamed");
  const rows = page.getByRole("list", { name: "Salas de tu guardería" }).getByRole("listitem");
  await page.waitForFunction(() => document.querySelectorAll('ul[aria-label="Salas de tu guardería"] > li').length === 2);
  check(await rows.count() === 2, "Duplicate names rejected");
  const names = await rows.getByRole("heading").allTextContents();
  check(names[0] !== names[1] && names.every((name) => name.startsWith("SPEC10 Renamed · ")), "Duplicate labels ambiguous");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".playwright-mcp/spec-10-desktop.png" });
  await page.getByRole("button", { name: `Eliminar ${names[0]}`, exact: true }).click();
  check(await page.locator("#room-cancel").evaluate((el) => el === document.activeElement), "Deletion initial focus unsafe");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  check(await rows.count() === 2, "Delete cancel removed row");
  await page.getByRole("button", { name: `Eliminar ${names[0]}`, exact: true }).click();
  await page.getByRole("button", { name: "Eliminar sala", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.waitForFunction(() => document.querySelectorAll('ul[aria-label="Salas de tu guardería"] > li').length === 1);
  check(await rows.count() === 1, "Confirmed delete failed");

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Abrir menú", exact: true }).click();
  await page.getByRole("link", { name: "Salas", exact: true }).waitFor();
  await page.getByRole("link", { name: "Salas", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Mobile overflow");
  await page.getByRole("button", { name: "Crear sala", exact: true }).click();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".playwright-mcp/spec-10-mobile.png" });
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Abrir menú", exact: true }).click();
  await logout();
  await page.setViewportSize({ width: 1440, height: 900 });
  await login("otherAdmin");
  await page.getByRole("heading", { name: "Salas", exact: true }).waitFor();
  check(await page.getByRole("heading", { name: /SPEC10/ }).count() === 0, "Cross-tenant room leak");
  await logout();
  await login("staff");
  await page.waitForURL(`${base}/ninos`);
  check(await page.getByRole("link", { name: "Salas", exact: true }).count() === 0, "Staff navigation exposes management");
  await page.goto(`${base}/salas`);
  await page.waitForURL(`${base}/ninos`);
  await logout();
  for (const role of ["parent", "pending"]) {
    await login(role);
    await page.locator("#login-error").filter({ hasText: "Tu cuenta no tiene acceso" }).waitFor();
    check(new URL(page.url()).pathname === "/login", "Denied role accessed management");
  }
  return { guestDenied: true, adminCrud: true, trimmedName: true, persistence: true, duplicateLabels: true,
    deleteConfirmation: true, cancelAndValidation: true, mobileNavigation: true, crossTenantIsolation: true,
    staffManagementDenied: true, parentAndPendingDenied: true };
}
