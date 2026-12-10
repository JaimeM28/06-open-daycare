async (page) => {
  const origin = 'http://localhost:3123';
  const mock = 'http://127.0.0.1:4904/supabase';
  const headers = { Origin: origin };
  const check = (value, message) => { if (!value) throw new Error(message); };
  const mode = (value) => page.request.get(`${mock}/__mode/${value}`);
  const stats = async () => (await page.request.get(`${mock}/__stats`)).json();
  await page.request.get(`${mock}/__reset`);
  check((await page.request.get(`${origin}/api/posts`, { headers: { Cookie: '' } })).status() === 401, 'Anonymous API read accepted');
  const draft = { type: 'activity', text: 'SPEC13 direct API', mode: 'children', roomId: null,
    childIds: ['f4000000-0000-4000-8000-000000000001'], photos: [] };
  const id = await page.evaluate(() => crypto.randomUUID());
  check((await page.request.post(`${origin}/api/posts`, { headers: { Origin: 'https://foreign.example.invalid' }, data: { id, payload: draft } })).status() === 403, 'Cross-origin write accepted');
  check((await page.request.post(`${origin}/api/posts`, { headers, data: { id: 'invalid', payload: draft } })).status() === 400, 'Invalid UUID accepted');
  for (const value of ['parent', 'pending']) {
    await mode(value);
    check((await page.request.get(`${origin}/api/posts`)).status() === 403, 'Disallowed profile can read feed');
    check((await page.request.post(`${origin}/api/posts`, { headers, data: { id, payload: draft } })).status() === 403, 'Disallowed profile can publish');
  }
  await mode('timeout');
  const started = Date.now();
  check((await page.request.get(`${origin}/api/posts`)).status() === 503, 'Hanging dependency did not fail safely');
  check(Date.now() - started < 9000, 'Dependency timeout was not bounded');
  await mode('success');

  const malformed = Buffer.from('this is not a PNG');
  const sourceHash = await page.evaluate(async (text) => {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, '0')).join('');
  }, malformed.toString());
  const prepared = await (await page.request.post(`${origin}/api/posts`, { headers, data: { id, payload: { ...draft, photos: [{ mimeType: 'image/png', sourceHash }] } } })).json();
  const beforeUpload = await stats();
  const invalidImage = await page.request.post(`${origin}/api/posts/operations/${id}/uploads/${prepared.uploads[0].id}`, { headers: { ...headers, 'Content-Type': 'image/png' }, data: malformed });
  check(invalidImage.status() === 400, 'Corrupted image reached Storage');
  check((await stats()).uploads === beforeUpload.uploads, 'Rejected bytes were uploaded');
  await page.request.post(`${origin}/api/posts/operations/${id}`, { headers, data: { command: 'abort' } });
  const initialId = await page.evaluate(() => crypto.randomUUID());
  await page.request.post(`${origin}/api/posts`, { headers, data: { id: initialId, payload: draft } });
  await page.request.post(`${origin}/api/posts/operations/${initialId}`, { headers, data: { command: 'publish' } });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await page.locator('article:visible').first().waitFor();
  let release;
  let entered;
  const gate = new Promise((resolve) => { release = resolve; });
  const reached = new Promise((resolve) => { entered = resolve; });
  await page.route('**/api/posts/operations/*', async (route) => {
    if (route.request().method() === 'POST' && route.request().postDataJSON()?.command === 'publish') { entered(); await gate; }
    await route.continue();
  });
  await page.getByRole('button', { name: 'Compartí un momento…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { name: /Niño ficticio/ }).check();
  await dialog.locator('#post-text').fill('SPEC13 cierre bloqueado');
  await dialog.getByRole('button', { name: 'Publicar', exact: true }).click();
  await reached;
  check(await dialog.getByRole('button', { name: 'Cancelar', exact: true }).isDisabled(), 'Cancel enabled during write');
  check(await dialog.getByRole('button', { name: 'Publicar', exact: true }).isDisabled(), 'Double submit enabled');
  await page.keyboard.press('Escape');
  check(await dialog.isVisible(), 'Escape closed pending write');
  release();
  await dialog.waitFor({ state: 'hidden' });
  await page.unroute('**/api/posts/operations/*');

  const ids = await page.evaluate(() => Array.from({ length: 23 }, () => crypto.randomUUID()));
  for (const [index, operationId] of ids.entries()) {
    check((await page.request.post(`${origin}/api/posts`, { headers, data: { id: operationId, payload: { ...draft, text: `SPEC13 page ${index}` } } })).ok(), 'Pagination fixture prepare failed');
    check((await page.request.post(`${origin}/api/posts/operations/${operationId}`, { headers, data: { command: 'publish' } })).ok(), 'Pagination fixture publish failed');
  }
  await page.reload();
  await page.getByRole('button', { name: 'Cargar más', exact: true }).waitFor();
  check(await page.locator('article:visible').count() === 20, 'Initial feed not limited to 20');
  await mode('html-error');
  await page.getByRole('button', { name: 'Cargar más', exact: true }).click();
  await page.getByText('No pudimos cargar más publicaciones.', { exact: false }).waitFor();
  check(await page.locator('article:visible').count() === 20, 'Pagination failure discarded loaded posts');
  await mode('success');
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  const expectedCount = (await stats()).posts;
  await page.waitForFunction((expected) => document.querySelectorAll('article').length === expected, expectedCount);
  check(await page.locator('article:visible').count() === expectedCount, 'Pagination lost or duplicated posts');
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await page.locator('#login-email:visible').waitFor();
  await page.locator('#login-email:visible').fill('spec13@example.invalid');
  await page.locator('#login-password:visible').fill('synthetic-password');
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await page.getByRole('button', { name: 'Cargar más', exact: true }).waitFor();
  check(await page.locator('article:visible').count() === 20, 'New session retained old pagination');
  return { result: 'Passed: CSRF, denied roles, bounded timeout, real corrupt image rejection, pending-write lock, pagination retention and logout/login', stats: await stats() };
}
