// Run only against the fictional pilot build described in PILOT.md. Auth and REST transport are test doubles.
const { chromium } = require('playwright'),
  c = require('@sparticuz/chromium').default,
  assert = require('node:assert/strict');
const setup = require(process.cwd() + '/scripts/pilot-db.cjs');
(async () => {
  const { db, as, ids } = await setup();
  const b = await chromium.launch({
    executablePath: await c.executablePath(),
    args: ['--no-sandbox'],
  });
  const root = 'http://127.0.0.1:3040';
  let q = Promise.resolve(),
    page;
  async function actor(i, width) {
    const p = await b.newPage({
      viewport: { width, height: 830 },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => console.log(e.message.slice(0, 100)));
    const email = 'user' + i + '@example.invalid',
      user = {
        id: ids[i],
        email,
        role: 'authenticated',
        aud: 'authenticated',
        app_metadata: {},
        user_metadata: {},
        created_at: new Date().toISOString(),
      };
    await p.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    );
    await p.route('https://pilot.invalid/**', async (r) => {
      const req = r.request(),
        url = new URL(req.url()),
        table = url.pathname.split('/').pop(),
        method = req.method(),
        body = req.postDataJSON() || {};
      const reply = (json) => r.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
      if (url.pathname.startsWith('/auth/'))
        return reply(
          table === 'user'
            ? user
            : {
                user,
                access_token: 'test' + i,
                refresh_token: 'fixture',
                expires_in: 3600,
                token_type: 'bearer',
              },
        );
      if (
        !['care_requests', 'provider_profiles', 'pet_care', 'accept_record_invite'].includes(table)
      )
        return reply([]);
      q = q.then(async () => {
        try {
          await as(i);
          if (table === 'accept_record_invite')
            return reply(
              (await db.query('select accept_record_invite($1) as ok', [body.locator])).rows[0].ok,
            );
          const cols = Object.keys(body),
            vals = Object.entries(body).map(([k, v]) =>
              ['pets', 'packet'].includes(k) ? JSON.stringify(v) : v,
            );
          const where = [];
          for (const [k, v] of url.searchParams)
            if (['owner_id', 'provider_id', 'stage', 'revisions', 'id', 'account'].includes(k)) {
              where.push(
                k + (v.startsWith('neq.') ? '<>' : '=') + '$' + vals.push(v.split('.')[1]),
              );
            }
          assert(cols.every((k) => /^[a-z_]+$/.test(k)));
          const clause = where.length ? ' where ' + where.join(' and ') : '';
          let stmt =
            method === 'GET'
              ? 'select * from ' + table + clause
              : method === 'POST'
                ? 'insert into ' +
                  table +
                  '(' +
                  cols +
                  ') values(' +
                  cols.map((k, j) => '$' + (j + 1)) +
                  ') returning *'
                : method === 'PATCH'
                  ? 'update ' +
                    table +
                    ' set ' +
                    cols.map((k, j) => k + '=$' + (j + 1)) +
                    clause +
                    ' returning *'
                  : 'delete from ' + table + clause + ' returning *';
          const rows = (await db.query(stmt, vals)).rows;
          return reply(req.headers().accept?.includes('object') ? rows[0] : rows);
        } catch (e) {
          console.log('adapter', e.message.slice(0, 120));
          return r.fulfill({ status: 400, json: { message: 'fixture failed' } });
        }
      });
      await q;
    });
    return p;
  }
  let click = (t) => page.getByText(t, { exact: true }).first().click();
  async function shot(name) {
    await page.waitForTimeout(400);
    console.log(name, await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
    await page.screenshot({ path: '/tmp/' + name + '.jpg' });
  }
  async function signup(i) {
    await page.fill('#name', 'Test');
    await page.fill('#email', 'user' + i + '@example.invalid');
    await page.fill('#password', 'fictional123');
    await page.click('button[type=submit]');
  }
  try {
    const provider = (page = await actor(0, Number(process.env.PROVIDER_WIDTH || 320)));
    await page.goto(root);
    await shot('landing');
    await page.locator('a[href="/for-business"]').first().click();
    await page.waitForURL('**/for-business');
    await shot('partner');
    await page.getByText(/Set up my business/).click();
    await signup(0);
    await page.fill('[name=business]', 'Sample Clinic');
    await page.fill('[name=town]', 'Test Town');
    await page.check('input[type=checkbox]');
    await shot('setup');
    await click('Save business profile');
    await click('New request');
    await page.fill('[name=email]', 'user1@example.invalid');
    await page.check('input[type=checkbox]');
    await click('Create invitation link');
    const url = await page.getByLabel('Invitation link').inputValue();
    assert(url.startsWith(root + '/invite#'));
    await shot('link');
    const owner = (page = await actor(1, Number(process.env.OWNER_WIDTH || 1366)));
    await page.goto(url);
    await shot('accept');
    await click('Create an account');
    await signup(1);
    await click('Accept and view request');
    await page.fill('[name=name]', 'Maple');
    await click('Save pet and continue');
    async function send(msg) {
      await page.getByLabel('Your answer').fill(msg);
      await shot('pack');
      await click('Review pack →');
      assert(await page.getByText('Share selected records').isDisabled());
      await page.getByLabel(/I verified/).check();
      await click('Share selected records');
      await page.getByText(/Selected records shared/).waitFor();
    }
    await send('Vaccination visit');
    async function review() {
      page = provider;
      await page.goto(root + '/business');
      await page.getByRole('button', { name: /Submitted/ }).click();
      await page.getByText('Mark reviewed').waitFor();
    }
    await review();
    await page.getByLabel('Feedback to owner').fill('Please confirm date');
    await click('Request more information');
    await page.getByText(/Review saved/).waitFor();
    page = owner;
    await click('Refresh');
    await page.getByRole('button', { name: /Needs information/ }).click();
    await send('15 April');
    await review();
    await click('Mark reviewed');
    await page.getByText(/Review saved/).waitFor();
    await shot('dashboard');
    page = owner;
    await click('Refresh');
    await page.getByRole('button', { name: /Reviewed/ }).click();
    page.on('dialog', (d) => d.accept());
    await click('Revoke and delete');
    await page.getByText(/Request removed/).waitFor();
    page = provider;
    await click('Refresh');
    await page.getByText('No requests yet.').waitFor();
    console.log('PASS pilot browser');
  } catch (e) {
    console.log(
      e.message.slice(0, 400),
      page.url(),
      (await page.locator('body').innerText()).slice(0, 550),
    );
    process.exitCode = 1;
  } finally {
    await b.close();
    await db.close();
  }
})();
