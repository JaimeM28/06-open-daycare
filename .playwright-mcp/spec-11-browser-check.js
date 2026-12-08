/* eslint-disable @typescript-eslint/no-unused-expressions -- Función ejecutada por Playwright MCP. */
async (page) => {
  const base = "http://localhost:3221";
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const login = async (role) => {
    const account = await (await page.request.get(`http://127.0.0.1:3198/${role}`)).json();
    await page.goto(`${base}/login?next=/ninos`);
    await page.getByLabel("EMAIL", { exact: true }).fill(account.email);
    await page.getByLabel("CONTRASEÑA", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  };
  const logout = async () => {
    await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    await page.getByLabel("EMAIL", { exact: true }).waitFor();
  };
  const add = page.getByRole("button", { name: "Agregar niño", exact: true });
  const save = page.getByRole("button", { name: "Guardar", exact: true });
  const cards = page.locator('main a[href^="/nino/"]');
  const fill = async (name) => {
    await page.getByLabel("NOMBRE COMPLETO", { exact: true }).fill(name);
    await page.getByLabel("FECHA DE NACIMIENTO", { exact: true }).fill("29/02/2020");
    await page.getByLabel("FECHA DE INGRESO", { exact: true }).fill("01/03/2020");
  };

  await page.context().clearCookies();
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const path of ["/ninos", "/nino/not-a-uuid"]) {
    const response = await page.request.get(`${base}${path}`, { maxRedirects: 0 });
    check(response.status() === 307, "Guest accessed children");
  }
  await login("admin");
  await page.getByRole("heading", { name: "Niños", exact: true }).waitFor();
  check(await add.isDisabled(), "No-room creation not blocked");
  await page.getByText("Para agregar niños, un administrador debe crear una sala de tu guardería.").waitFor();
  check(await cards.count() === 0, "Fixtures appeared in persistent directory");

  await page.goto(`${base}/salas`);
  for (let index = 0; index < 2; index += 1) {
    await page.getByRole("button", { name: "Crear sala", exact: true }).click();
    await page.getByLabel("NOMBRE DE LA SALA", { exact: true }).fill("SPEC10 SPEC11 Sala");
    await save.click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.waitForFunction((count) => document.querySelectorAll('ul[aria-label="Salas de tu guardería"] > li').length === count, index + 1);
  }
  await page.goto(`${base}/ninos`);
  await add.click();
  check(await page.getByLabel("Hay consentimiento para tomar y compartir fotos.").isChecked() === false, "Consent default is not false");
  check(/^\d{2}\/\d{2}\/\d{4}$/.test(await page.getByLabel("FECHA DE INGRESO", { exact: true }).inputValue()), "Enrollment default is missing");
  const roomNames = await page.locator('select[name="roomId"] option').allTextContents();
  check(roomNames.length === 2 && roomNames[0] !== roomNames[1], "Duplicate room labels ambiguous");
  await save.click();
  await page.locator("#child-name-error").waitFor();
  await fill("  SPEC11 Ámbar Fictional  ");
  await page.getByLabel("FECHA DE NACIMIENTO", { exact: true }).fill("29/02/2023");
  await save.click();
  await page.locator("#child-birth-date-error").waitFor();
  await page.getByLabel("FECHA DE NACIMIENTO", { exact: true }).fill("29/02/2020");
  await page.getByLabel("FECHA DE INGRESO", { exact: true }).fill("28/02/2020");
  await save.click();
  await page.locator("#child-enrollment-date-error").filter({ hasText: "anterior" }).waitFor();
  await page.getByLabel("FECHA DE INGRESO", { exact: true }).fill("01/03/2020");
  await page.getByLabel("Maní", { exact: true }).check();
  await page.getByLabel("Lactosa", { exact: true }).check();
  await page.getByLabel("NOTAS MÉDICAS", { exact: true }).fill("SPEC11 nota ficticia");

  let release;
  let started;
  let posts = 0;
  const held = new Promise((resolve) => { release = resolve; });
  const intercepted = new Promise((resolve) => { started = resolve; });
  const delayWrite = async (route) => {
    if (route.request().method() === "POST") {
      posts += 1;
      started();
      await held;
    }
    await route.continue();
  };
  await page.route(`${base}/ninos`, delayWrite);
  try {
    await save.click();
    await intercepted;
    check(await page.getByRole("button", { name: "Guardando…", exact: true }).isDisabled(), "Save not blocked");
    check(await page.getByRole("button", { name: "Cancelar", exact: true }).isDisabled(), "Cancel not blocked");
    await page.keyboard.press("Escape");
    check(await page.getByRole("dialog").count() === 1, "Pending modal closed");
    await page.locator("dialog form").dispatchEvent("submit");
    check(posts === 1, "Repeated submission sent a second request");
  } finally {
    release();
  }
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.unroute(`${base}/ninos`, delayWrite);
  await page.getByText("Niño guardado correctamente.", { exact: true }).waitFor();
  await cards.filter({ hasText: "SPEC11 Ámbar Fictional" }).waitFor();
  const childPath = await cards.first().getAttribute("href");
  check(/^\/nino\/[0-9a-f-]{36}$/.test(childPath), "Profile does not use UUID");

  await add.click();
  await fill("SPEC11 Discarded");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  check(await cards.count() === 1, "Cancel saved a child");
  await add.click();
  check(await page.getByLabel("NOMBRE COMPLETO", { exact: true }).inputValue() === "", "Canceled draft retained");
  await fill("SPEC11 Bruno Fictional");
  await page.getByLabel("SALA", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Hay consentimiento para tomar y compartir fotos.").check();
  await save.click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.waitForFunction(() => document.querySelectorAll('main a[href^="/nino/"]').length === 2);
  check(await page.locator('main section[aria-labelledby^="room-"]').count() === 2, "Children not grouped by room");
  await page.getByRole("searchbox", { name: "Buscar niño" }).fill("ambar");
  check(await cards.count() === 1, "Accent-insensitive search failed");
  await page.getByRole("searchbox", { name: "Buscar niño" }).fill("");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".playwright-mcp/spec-11-desktop.png" });
  await page.reload();
  await cards.filter({ hasText: "SPEC11 Ámbar Fictional" }).waitFor();
  await page.goto(`${base}${childPath}`);
  await page.getByRole("heading", { name: "SPEC11 Ámbar Fictional", exact: true }).waitFor();
  await page.getByText("Maní, Lactosa", { exact: true }).waitFor();
  await page.getByText("SPEC11 nota ficticia", { exact: true }).waitFor();
  check(await page.getByRole("button", { name: "Vincular padre", exact: true }).isDisabled(), "Real child invites enabled");
  check(await page.locator("article").count() === 0, "Fixture posts appeared in profile");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".playwright-mcp/spec-11-profile-desktop.png" });
  await logout();
  await login("admin");
  await cards.filter({ hasText: "SPEC11 Ámbar Fictional" }).waitFor();
  await logout();

  await login("staff");
  await cards.filter({ hasText: "SPEC11 Ámbar Fictional" }).waitFor();
  check(await page.getByRole("link", { name: "Salas", exact: true }).count() === 0, "Staff can manage rooms");
  await add.click();
  await fill("SPEC11 Staff Fictional");
  await save.click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await cards.filter({ hasText: "SPEC11 Staff Fictional" }).waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  await add.click();
  await fill("SPEC11 Mobile Discarded");
  await page.evaluate(() => document.fonts.ready);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Mobile horizontal overflow");
  await page.screenshot({ path: ".playwright-mcp/spec-11-mobile.png" });
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.goto(`${base}${childPath}`);
  await page.getByRole("heading", { name: "SPEC11 Ámbar Fictional", exact: true }).waitFor();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Mobile profile overflow");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".playwright-mcp/spec-11-profile-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/`);
  await page.getByRole("heading", { name: "Buenas, Caro", exact: true }).waitFor();
  check(await page.locator('a[href^="/nino/"]').count() === 0, "Demo feed links to real profiles");
  await logout();

  await login("otherAdmin");
  await page.getByRole("heading", { name: "Niños", exact: true }).waitFor();
  check(await cards.count() === 0, "Changing accounts retained another daycare's children");
  for (const path of [childPath, "/nino/mateo-fernandez", "/nino/not-a-uuid", "/nino/temporary-00000000-0000-4000-8000-000000000001", "/nino/00000000-0000-4000-8000-000000000001"]) {
    await page.goto(`${base}${path}`);
    await page.getByRole("heading", { name: "404", exact: true }).waitFor();
  }
  await page.goto(`${base}/ninos`);
  await logout();
  for (const role of ["parent", "pending"]) {
    await login(role);
    await page.locator("#login-error").filter({ hasText: "Tu cuenta no tiene acceso" }).waitFor();
  }
  return { guestDenied: true, emptyWithoutFixtures: true, noRoomsBlocked: true, persistentCreation: true,
    duplicateRoomLabels: true, groupedSearch: true, consentAndAllergies: true, cancelDiscards: true,
    doubleSubmitBlocked: true, pendingCannotClose: true, persistenceAfterLogin: true, staffCreation: true,
    realProfile: true, mobile: true, noDemoLinks: true, crossTenantDenied: true, invalidIdsNotFound: true,
    parentAndPendingDenied: true };
}
