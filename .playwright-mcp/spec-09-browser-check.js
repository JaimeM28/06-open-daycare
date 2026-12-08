/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP evalúa esta función desde el archivo. */
async (page) => {
  const base = "http://localhost:3220";
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const fixture = async (role) => (await page.request.get(`http://127.0.0.1:3198/${role}`)).json();
  const sessionCookies = async () => (await page.context().cookies()).filter((cookie) => /^sb-.*-auth-token(?:\.\d+)?$/.test(cookie.name));
  const login = async (role, path = "/") => {
    const account = await fixture(role);
    await page.getByLabel("EMAIL", { exact: true }).fill(account.email);
    await page.getByLabel("CONTRASEÑA", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
    await page.waitForURL(`${base}${path}`);
    await page.getByText(account.fullName, { exact: true }).waitFor({ state: "attached" });
    return account;
  };
  const logout = async () => {
    await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    await page.getByLabel("EMAIL", { exact: true }).waitFor();
    check((await sessionCookies()).length === 0, "Logout left auth cookies");
  };

  await page.setViewportSize({ width: 1440, height: 900 });
  if ((await sessionCookies()).length) {
    await page.goto(`${base}/`);
    await logout();
  }
  await page.goto(`${base}/login`);
  check(await page.getByLabel("EMAIL", { exact: true }).inputValue() === "", "Login email is not initially empty");

  for (const path of ["/", "/ninos", "/nino/mateo-fernandez", "/nino/nonexistent"]) {
    const response = await page.request.get(`${base}${path}`, { maxRedirects: 0 });
    check(response.status() === 307, "Guest route not redirected");
    const target = new URL(response.headers().location, base);
    check(target.pathname === "/login" && target.searchParams.get("next") === path, "Destination not retained");
    check(!(await response.text()).includes("Mateo Fernández"), "Guest HTML includes private profile");
    const rsc = await page.request.get(`${base}${path}`, { maxRedirects: 0, headers: { RSC: "1" } });
    check(rsc.status() === 307, "Guest RSC not redirected");
  }
  const activation = await page.request.get(`${base}/activar-cuenta`, { maxRedirects: 0 });
  check(new URL(activation.headers().location, base).pathname === "/login", "Activation is not redirected");
  const forged = await page.request.get(`${base}/ninos`, {
    maxRedirects: 0, headers: { Cookie: "sb-wedsjbooobwsizvxzbnu-auth-token=not-a-session" },
  });
  check(forged.status() === 307, "Malformed cookie was accepted");

  await page.goto(`${base}/nino/mateo-fernandez`);
  await page.getByLabel("EMAIL", { exact: true }).waitFor();
  const staff = await login("staff", "/nino/mateo-fernandez");
  check(await page.getByText(staff.daycareName, { exact: true }).count() > 0, "Wrong daycare");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".playwright-mcp/spec-09-desktop.png" });

  const cookies = (await sessionCookies()).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  check(cookies.every((cookie) => cookie.expires > Date.now() / 1000), "Non-persistent auth cookies");
  const original = JSON.parse(Buffer.from(cookies.map((cookie) => cookie.value).join("").slice(7), "base64url").toString());
  const refreshToken = original.refresh_token;
  original.expires_at = Math.floor(Date.now() / 1000) - 60;
  const encoded = `base64-${Buffer.from(JSON.stringify(original)).toString("base64url")}`;
  let offset = 0;
  await page.context().addCookies(cookies.map((cookie) => {
    const value = encoded.slice(offset, offset + cookie.value.length);
    offset += cookie.value.length;
    return { ...cookie, value };
  }));
  await page.reload();
  await page.getByText(staff.fullName, { exact: true }).waitFor();
  const renewedCookies = (await sessionCookies()).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const renewed = JSON.parse(Buffer.from(renewedCookies.map((cookie) => cookie.value).join("").slice(7), "base64url").toString());
  check(renewed.refresh_token !== refreshToken && renewed.expires_at > Date.now() / 1000, "Real refresh did not rotate session");

  const reopened = await page.context().browser().newContext({ storageState: await page.context().storageState() });
  const reopenedPage = await reopened.newPage();
  await reopenedPage.goto(`${base}/ninos`);
  await reopenedPage.getByText(staff.fullName, { exact: true }).waitFor();
  await reopened.close();

  await page.getByRole("link", { name: "Niños", exact: true }).click();
  await page.getByRole("button", { name: "Agregar niño", exact: true }).click();
  await page.getByLabel("NOMBRE COMPLETO", { exact: true }).fill("SPEC09 Niño temporal");
  await page.getByLabel("FECHA DE NACIMIENTO", { exact: true }).fill("01/01/2025");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.getByText("SPEC09 Niño temporal", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Nueva publicación", exact: true }).click();
  await page.getByLabel("DESCRIPCIÓN", { exact: true }).fill("SPEC09 publicación temporal");
  await page.getByRole("button", { name: "Publicar", exact: true }).click();
  await page.getByText("SPEC09 publicación temporal", { exact: true }).waitFor();
  await logout();
  check(await page.getByText("SPEC09 publicación temporal", { exact: true }).count() === 0, "Logout retained protected content");
  await page.goBack();
  await page.getByLabel("EMAIL", { exact: true }).waitFor();
  await page.goto(`${base}/login?next=/`);
  await page.getByLabel("EMAIL", { exact: true }).waitFor();
  const admin = await login("admin");
  check(await page.getByText(admin.daycareName, { exact: true }).count() > 0, "Admin daycare incorrect");
  check(await page.getByText("SPEC09 publicación temporal", { exact: true }).count() === 0, "Cross-account post leak");
  await page.getByRole("link", { name: "Niños", exact: true }).click();
  await page.getByRole("heading", { name: "Niños", exact: true }).waitFor();
  check(await page.getByText("SPEC09 Niño temporal", { exact: true }).count() === 0, "Cross-account child leak");

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Abrir menú", exact: true }).click();
  await page.getByRole("dialog").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".playwright-mcp/spec-09-mobile-menu.png" });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Mobile overflow");
  await logout();
  check(await page.getByRole("dialog").count() === 0, "Logout left mobile dialog mounted");

  for (const role of ["parent", "pending", "missing"]) {
    const account = await fixture(role);
    await page.getByLabel("EMAIL", { exact: true }).fill(account.email);
    await page.getByLabel("CONTRASEÑA", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("#login-password")?.value === "" && document.querySelector('form[aria-busy="false"]'));
    await page.getByRole("alert").filter({ hasText: "Tu cuenta no tiene acceso a esta aplicación" }).waitFor();
    check((await sessionCookies()).length === 0, "Denied user has session");
    check(await page.getByLabel("EMAIL", { exact: true }).inputValue() === account.email, "Email lost after error");
  }

  await page.getByLabel("EMAIL", { exact: true }).fill(staff.email);
  await page.getByLabel("CONTRASEÑA", { exact: true }).fill("incorrect-for-test");
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Email o contraseña incorrectos." }).waitFor();
  check(await page.getByLabel("CONTRASEÑA", { exact: true }).inputValue() === "", "Password retained after error");
  await page.goto(`${base}/login?next=https://evil.invalid`);
  await page.getByLabel("EMAIL", { exact: true }).waitFor();
  await page.locator('input[name="next"]').evaluate((input) => { input.value = "https://evil.invalid"; });
  await login("staff");
  await page.getByRole("button", { name: "Abrir menú", exact: true }).click();
  await logout();

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".playwright-mcp/spec-09-mobile-login.png" });
  return { guestHtmlAndRsc: true, forgedCookieDenied: true, staffAndAdminLogin: true, returnDestination: true,
    realRefresh: true, persistentAndRestoredSession: true, desktopAndMobileLogout: true, crossAccountStateCleared: true,
    parentPendingMissingDenied: true, invalidPasswordGeneric: true, unsafeDestinationRejected: true, mobileOverflow: false };
}
