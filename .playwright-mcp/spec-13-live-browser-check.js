async (page) => {
  const origin = 'http://localhost:3124';
  const account = async (label) => (await page.request.get(`http://127.0.0.1:3198/${label}`)).json();
  const login = async (label) => {
    const fixture = await account(label);
    await page.goto(`${origin}/login`);
    await page.locator('#login-email:visible').fill(fixture.email);
    await page.locator('#login-password:visible').fill(fixture.password);
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    await page.getByRole('heading', { name: /Buenas,/ }).waitFor();
  };
  const logout = async () => {
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
    await page.locator('#login-email:visible').waitFor();
  };
  await page.context().clearCookies();
  await page.setViewportSize({ width: 1440, height: 900 });
  await login('admin');
  await page.locator('article').filter({ hasText: 'SPEC13 browser real image' }).waitFor();
  await page.getByText('Las imágenes no están disponibles porque cambió el consentimiento de algún destinatario.', { exact: true }).first().waitFor();
  await page.reload();
  await page.locator('article').filter({ hasText: 'SPEC13 browser real image' }).waitFor();
  await logout();
  await login('admin');
  await page.locator('article').filter({ hasText: 'SPEC13 browser real image' }).waitFor();
  await logout();
  await login('otherAdmin');
  await page.getByText('Todavía no hay publicaciones.', { exact: false }).waitFor();
  if (await page.locator('article:visible').count()) throw new Error('Another daycare retained private posts');
  await logout();
  await page.context().clearCookies();
  return { passed: true, realServices: true, reloadAndLoginPersistence: true, changedAccountIsolation: true, revokedPhotosHidden: true };
}
