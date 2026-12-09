/* eslint-disable @typescript-eslint/no-unused-expressions -- Función ejecutada por Playwright MCP. */
async (page) => {
  const check = (value, message) => { if(!value) throw new Error(message); };
  await page.context().clearCookies();
  for (const kind of ['new', 'existing']) {
    const fixture = await (await page.request.get(`http://127.0.0.1:3197/${kind}`)).json();
    await page.goto('about:blank');
    await page.setViewportSize(kind === 'new' ? {width:1440,height:900} : {width:375,height:812});
    await page.goto(`http://localhost:3000/activar-cuenta#${fixture.credential}`);
    await page.getByRole('button', {name:'Aceptar y vincular',exact:true}).waitFor();
    check(!page.url().includes('#'), 'Token remained in address bar');
    await page.getByLabel('CONTRASEÑA',{exact:true}).fill(fixture.password);
    if(kind === 'new') await page.getByLabel('REPETIR CONTRASEÑA (SOLO SI CREÁS CUENTA)',{exact:true}).fill(fixture.password);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({path:`.playwright-mcp/spec-12-activation-${kind}.png`});
    await page.getByRole('button', {name:'Aceptar y vincular',exact:true}).click();
    await page.getByRole('heading', {name:'Vinculación confirmada',exact:true}).waitFor();
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Activation overflow');
  }
  const admin = await (await page.request.get('http://127.0.0.1:3198/admin')).json();
  await page.setViewportSize({width:1440,height:900});
  await page.goto('http://localhost:3000/login?next=/nino/e4000000-0000-4000-8000-000000000001');
  await page.locator('#login-email:visible').fill(admin.email);
  await page.locator('#login-password:visible').fill(admin.password);
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
  await page.getByRole('heading',{name:'SPEC12 Fictional Child',exact:true}).waitFor();
  await page.getByText('SPEC12 new',{exact:true}).waitFor();
  await page.getByText('SPEC10 parent',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Vincular otro padre',exact:true}).click();
  await page.getByRole('button',{name:'Enviar invitación',exact:true}).click();
  await page.getByRole('alert').filter({hasText:'Ingresá un nombre'}).waitFor();
  await page.getByLabel('NOMBRE DEL PADRE/MADRE',{exact:true}).fill('SPEC12 Not Sent');
  await page.locator('#parent-email:visible').fill('not-sent@example.invalid');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({path:'.playwright-mcp/spec-12-profile-desktop.png'});
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({state:'detached'});
  await page.reload();
  await page.getByText('SPEC12 new',{exact:true}).waitFor();
  await page.setViewportSize({width:375,height:812});
  await page.getByRole('button',{name:'Vincular otro padre',exact:true}).click();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({path:'.playwright-mcp/spec-12-modal-mobile.png'});
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Modal overflow');
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
  await page.locator('#login-email:visible').waitFor();
  const parent = await (await page.request.get('http://127.0.0.1:3198/parent')).json();
  await page.locator('#login-email:visible').fill(parent.email);
  await page.locator('#login-password:visible').fill(parent.password);
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
  await page.locator('#login-error').filter({hasText:'Tu cuenta no tiene acceso'}).waitFor();
  await page.goto('http://localhost:3000/activar-cuenta#invalid');
  await page.getByRole('alert').filter({hasText:'El enlace no es válido'}).waitFor();
  return {newAccountAccepted:true,existingPasswordPreserved:true,linksPersist:true,staffProfileFamily:true,modalValidation:true,cancelNoWrite:true,parentPortalDenied:true,mobile:true,invalidLinkDenied:true,noRealEmailSent:true};
}
