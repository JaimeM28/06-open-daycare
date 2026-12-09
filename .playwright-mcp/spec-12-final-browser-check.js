/* eslint-disable @typescript-eslint/no-unused-expressions -- Función ejecutada por Playwright MCP. */
async (page) => {
  const check = (value, message) => { if (!value) throw new Error(message); };
  const origin = 'http://localhost:3000';
  const childPath = '/nino/e4000000-0000-4000-8000-000000000001';
  const fixture = async (port, name) => {
    const response = await page.request.get(`http://127.0.0.1:${port}/${name}`);
    check(response.ok(), 'Fixture unavailable');
    return response.json();
  };
  const admin = await fixture(3198, 'admin');
  const staff = await fixture(3198, 'staff');
  async function login() {
    await page.goto(`${origin}/login?next=${childPath}`);
    await page.locator('#login-email:visible').fill(admin.email);
    await page.locator('#login-password:visible').fill(admin.password);
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    await page.getByRole('heading', { name: 'SPEC12 Fictional Child', exact: true }).waitFor();
  }
  async function checkFamily() {
    for (const name of ['SPEC12 new', 'SPEC10 parent', 'SPEC12 pending']) {
      await page.getByText(name, { exact: true }).waitFor();
    }
  }
  await page.context().clearCookies();
  for (const kind of ['new', 'existing']) {
    const account = await fixture(3197, kind);
    await page.goto('about:blank');
    await page.setViewportSize(kind === 'new' ? { width: 1440, height: 900 } : { width: 375, height: 812 });
    await page.goto(`${origin}/activar-cuenta#${account.credential}`);
    await page.getByRole('button', { name: 'Aceptar y vincular', exact: true }).waitFor();
    check(!page.url().includes('#'), 'Token remained in URL');
    await page.getByLabel('CONTRASEÑA', { exact: true }).fill(account.password);
    if (kind === 'new') await page.getByLabel('REPETIR CONTRASEÑA (SOLO SI CREÁS CUENTA)', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Aceptar y vincular', exact: true }).click();
    await page.getByRole('heading', { name: 'Vinculación confirmada', exact: true }).waitFor();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await login();
  await checkFamily();
  await page.reload();
  await checkFamily();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await page.locator('#login-email:visible').waitFor();
  await login();
  await checkFamily();

  await page.getByRole('button', { name: 'Vincular otro padre', exact: true }).click();
  await page.locator('#parent-name').fill('SPEC12 Retained Values');
  await page.locator('#parent-email:visible').fill(staff.email);
  await page.getByLabel('Tutor/a', { exact: true }).check();
  await page.getByRole('button', { name: 'Enviar invitación', exact: true }).click();
  const alert = page.getByRole('dialog').getByRole('alert');
  await alert.filter({ hasText: 'No se puede vincular esta cuenta' }).waitFor();
  check(await page.locator('#parent-name').inputValue() === 'SPEC12 Retained Values', 'Server error lost name');
  check(await page.locator('#parent-email:visible').inputValue() === staff.email, 'Server error lost email');
  check(await page.getByLabel('Tutor/a', { exact: true }).isChecked(), 'Server error lost relationship');
  check(await alert.evaluate(element => element === document.activeElement), 'Error did not receive focus');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  let writes = 0;
  const countWrite = request => { if (request.method() === 'POST') writes += 1; };
  page.on('request', countWrite);
  await page.getByRole('button', { name: 'Vincular otro padre', exact: true }).click();
  check(await page.locator('#parent-name').inputValue() === '', 'Cancel retained draft name');
  check(await page.locator('#parent-email:visible').inputValue() === '', 'Cancel retained draft email');
  check(await page.getByLabel('Mamá', { exact: true }).isChecked(), 'Cancel retained relationship draft');
  await page.locator('#parent-name').fill('SPEC12 Cancelled Draft');
  await page.locator('#parent-email:visible').fill('spec12-cancelled-draft@example.invalid');
  await page.getByRole('button', { name: 'Cerrar vinculación de padre', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  page.off('request', countWrite);
  check(writes === 0, 'Cancelling sent a POST');

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: 'Vincular otro padre', exact: true }).click();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile modal overflow');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  const parent = await fixture(3198, 'parent');
  await page.locator('#login-email:visible').fill(parent.email);
  await page.locator('#login-password:visible').fill(parent.password);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await page.locator('#login-error').filter({ hasText: 'Tu cuenta no tiene acceso' }).waitFor();
  return { acceptance: true, invitationsAndLinksAfterReload: true, invitationsAndLinksAfterLogoutLogin: true, serverErrorPreservesAllValues: true, accessibleErrorFocus: true, cancelWithoutPost: true, cancelDiscardsDraft: true, mobileModal: true, parentPortalDenied: true, realEmailsSent: 0 };
}
