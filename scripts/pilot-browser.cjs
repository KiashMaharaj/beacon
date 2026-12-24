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
      colorScheme: process.env.DARK ? 'dark' : 'light',
      reducedMotion: process.env.DARK ? 'reduce' : 'no-preference',
    });
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => {
      throw e;
    });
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
        ![
          'report_contact',
          'community_reports',
          'sightings',
          'pet_reports',
          'care_requests',
          'provider_profiles',
          'pet_care',
          'visit_history',
          'care_followup',
          'care_network',
          'accept_record_invite',
        ].includes(table)
      )
        return reply([]);
      q = q.then(async () => {
        try {
          await as(i);
          if (table === 'report_contact') {
            const { rows } = await db.query('select report_contact($1) as value', [body.target]);
            return reply(rows[0].value);
          }
          if (table === 'community_reports') {
            const { rows } = await db.query('select * from community_reports($1,$2,$3)', [
              body.target ?? null,
              body.before_time ?? null,
              body.before_id ?? null,
            ]);
            return reply(rows.map((r) => r.community_reports));
          }
          if (table === 'visit_history')
            return reply(
              (await db.query('select visit_history($1) as value', [body.before_id ?? null]))
                .rows[0].value,
            );
          if (table === 'care_followup')
            return reply(
              (
                await db.query('select care_followup($1,$2,$3,$4) as value', [
                  body.op,
                  body.target ?? null,
                  body.proposed_day ?? null,
                  body.pet_id ?? null,
                ])
              ).rows[0].value,
            );
          if (table === 'care_network')
            return reply(
              (
                await db.query('select care_network($1,$2,$3) as value', [
                  body.op,
                  body.target ?? null,
                  body.choice ?? null,
                ])
              ).rows[0].value,
            );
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
    const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log(name, excess);
    assert.equal(excess, 0);
    await page.screenshot({
      path: '/tmp/' + (process.env.DARK ? 'dark' : 'light') + name + '.jpg',
    });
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
    await page.fill('#name', 'Test');
    await shot('welcome');
    await signup(0);
    await page.fill('[name=business]', 'Sample Clinic');
    await page.fill('[name=town]', 'Test Town');
    await page.check('input[type=checkbox]');
    await shot('setup');
    await click('Save business profile');
    await click('Manage listing & visits');
    await page.getByLabel('Allow visit confirmations').click();
    await page.waitForSelector('input[type=checkbox]:checked');
    await page.getByText('Match a directory listing').click();
    await page.getByLabel('Find business').fill('clinic');
    await page
      .getByRole('button', { name: /^Suggest / })
      .first()
      .click();
    await page.getByText(/Private suggestion/).waitFor();
    await shot('listing');
    await q;
    await db.exec(
      "reset role;insert into verified_places values('fictional-test',now()+interval '1 day');insert into beacon_pilot.directory select account,'fictional-test',business from provider_profiles",
    );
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
    await page.getByRole('button', { name: /Needs information/ }).click();
    await click('Send in-app reminder');
    await page.getByText(/Reminder from provider/).waitFor();
    page = owner;
    await click('Refresh');
    await page.getByRole('button', { name: /Needs information/ }).click();
    await send('15 April');
    await review();
    await click('Mark reviewed');
    await page.getByText(/Review saved/).waitFor();
    await shot('dashboard');
    await page.getByRole('button', { name: /Reviewed/ }).click();
    page.on('dialog', (d) => d.accept());
    await page
      .getByLabel('Suggest a follow-up')
      .fill(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
    await click('Suggest date');
    await page.getByText('Withdraw suggestion').waitFor();
    await click('Record today’s visit');
    await page.getByText(/Awaiting owner confirmation/).waitFor();
    await click('← Back to inbox');
    page = owner;
    await click('Refresh');
    await page.getByRole('button', { name: /Reviewed/ }).click();
    await page.getByText(/Allow visit confirmations in More/).click();
    await page.getByLabel('Allow visit confirmations').click();
    await page.waitForSelector('input[type=checkbox]:checked');
    await page.getByText('My record requests', { exact: false }).first().click();
    await page.getByRole('button', { name: /Reviewed/ }).click();
    await click('Confirm I attended');
    await page.getByText(/Confirmed visit/).waitFor();
    await page.goto(root + '/home');
    await page.getByText(/Review date/).click();
    await page.getByLabel('Choose pet').selectOption({ index: 1 });
    await shot('proposal');
    await click('Add to timeline');
    await page.getByText('View timeline').click();
    await page.getByText('Accepted suggestion', { exact: false }).first().waitFor();
    await shot('confirmed');
    await page.goto(root + '/profile');
    await page.getByText('Visit settings').waitFor();
    assert.doesNotMatch(await page.locator('body').innerText(), /earned|points|level [0-9]/i);
    await shot('more');
    await page.getByLabel('Allow visit confirmations').click();
    await page.waitForSelector('input[type=checkbox]:not(:checked)');
    await page.getByLabel('Allow visit confirmations').click();
    await page.waitForSelector('input[type=checkbox]:checked');
    await click('Rewards · Coming soon');
    await page.getByText('Rewards coming soon').waitFor();
    assert.doesNotMatch(
      await page.locator('body').innerText(),
      /points|level [0-9]|visit history/i,
    );
    await shot('rewards');
    await click('Back to home');
    await page.getByText('Maple', { exact: true }).waitFor();
    await shot('home');
    const reminder = await page.getByText('Add reminder', { exact: true }).boundingBox();
    assert(reminder && reminder.y + reminder.height < page.viewportSize().height - 74);
    await click('Save a moment');
    await page.waitForFunction(
      () => document.querySelector('select[name=title]')?.value === 'Favourite memory',
    );
    await page.goto(root + '/home');
    await click('Add history');
    await page.selectOption('select[name=title]', 'Adoption day');
    await click('Save record');
    await page.getByText('Adoption day', { exact: true }).first().waitFor();
    await shot('history');
    await page.goto(root + '/home');
    await click('Add reminder');
    await page.selectOption('select[name=title]', 'NexGard');
    await page.fill('input[name=date]', '2029-07-07');
    await page.getByLabel(/I checked the date/).check();
    await click('Enter an unlisted business');
    await page.getByLabel('Business name').fill('Fictional Vet');
    await click('Save reminder');
    await page.getByText('NexGard', { exact: true }).first().waitFor();
    await page.goto(root + '/home');
    await page.getByText(/more scheduled/).click();
    await page.getByText('NexGard').first().waitFor();
    await page
      .getByText(/Fictional Vet/)
      .first()
      .waitFor();
    await shot('schedule');
    await page.getByText('Lost Mode', { exact: true }).click();
    await click('Start missing report');
    await page.waitForURL('**/report/missing');
    await shot('lost');
    await page.goto(root + '/discover?category=Vets');
    await page.getByLabel('Suburb or town').fill('Cape Town');
    await page
      .getByRole('button', { name: /Cape Town/i })
      .first()
      .click();
    await page.getByText('Add to pet timeline →').first().waitFor();
    await page
      .getByRole('button', { name: /^Save / })
      .first()
      .click();
    await shot('results');
    await page.getByRole('button', { name: /Saved · 1/ }).click();
    await page.getByText('Add to pet timeline →').first().click();
    await page
      .getByText(/ · Discover$/)
      .first()
      .waitFor();
    await page.fill('input[name=date]', '2029-08-08');
    await page.getByLabel(/I checked the date/).check();
    await shot('linked');
    await click('Save reminder');
    await page
      .getByText(/View provider/)
      .last()
      .click();
    const prepare = page.locator('details[open]').getByText('Prepare records', { exact: true });
    await prepare.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await prepare.click();
    await page.waitForURL('**/requests?create=1*');
    for (const path of ['discover', 'community', 'planner']) {
      await page.goto(root + '/' + path);
      await page.locator('nav').first().waitFor();
      await shot(path);
      if (path === 'community') {
        await click('Questions');
        await click('How can I help with a sighting?');
        await page.getByText('Browse reports').waitFor();
        await shot('questions');
        await click('Moments');
        await click('Save a private moment →');
        await page.waitForFunction(
          () => document.querySelector('select[name=title]')?.value === 'Favourite memory',
          null,
          { timeout: 8000 },
        );
        await page.getByText('Save record').waitFor();
      }
    }
    await page.goto(root + '/requests');
    await page.getByRole('button', { name: /Reviewed/ }).click();
    page.on('dialog', (d) => d.accept());
    await click('Revoke and delete');
    await page.getByText(/Request removed/).waitFor();
    await page.goto(root + '/home');
    await page.getByRole('link', { name: /Rewards/ }).click();
    await page.getByText('Rewards coming soon').waitFor();
    page = provider;
    await click('Refresh');
    await page.getByText('No requests yet.').waitFor();
    await page.getByRole('link', { name: 'Discover', exact: true }).click();
    await page.getByRole('link', { name: 'Inbox', exact: true }).click();
    await page.waitForURL('**/business');
    page = await actor(2, process.env.DARK ? 1280 : 375);
    await page.goto(root);
    await page
      .getByText(/Start free/)
      .first()
      .click();
    await page.getByRole('button', { name: /Pet owner/ }).click();
    await signup(2);
    await page
      .getByText(/Create a pet ID/)
      .first()
      .click();
    await page.fill('input[name=name]', 'Juniper');
    await click('Photo and pet details');
    await page.fill('[name=birth]', '2021-05-10');
    await click('Save pet');
    await page.getByText('Juniper', { exact: true }).first().waitFor();
    await page.getByRole('link', { name: 'Home', exact: true }).click();
    await page.getByText('10 May').waitFor();
    await shot('birthday');
    await click('Log a visit →');
    await page.selectOption('select[name=title]', 'Vet appointment');
    await click('Enter an unlisted business');
    await page.getByLabel('Business name').fill('Example Practice');
    await click('Save record');
    await page
      .getByText(/Example Practice/)
      .first()
      .waitFor();
    await page.goto(root + '/home');
    await page.getByText('Example Practice', { exact: true }).waitFor({ state: 'attached' });
    if (!(await page.getByText('Example Practice', { exact: true }).isVisible()))
      await page.getByText(/more scheduled/).click();
    await page.getByText('Example Practice', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Add pet', exact: true }).click();
    await page.fill('input[name=name]', 'Pip');
    await click('Save pet');
    await page.getByText('Pip', { exact: true }).first().waitFor();
    await page.goto(root + '/home');
    const selector = page.getByLabel('Selected pet');
    await selector.selectOption({ label: 'Juniper' });
    await page.getByText('Example Practice', { exact: true }).waitFor({ state: 'attached' });
    if (!(await page.getByText('Example Practice', { exact: true }).isVisible()))
      await page.getByText(/more scheduled/).click();
    await page.getByText('Example Practice', { exact: true }).waitFor();
    await shot('household');
    await selector.selectOption({ label: 'Pip' });
    await page.getByText('Log a visit →').waitFor();
    assert.equal(await page.getByText('Example Practice', { exact: true }).count(), 0);
    await selector.selectOption({ label: 'Juniper' });
    page = await actor(2, process.env.DARK ? 360 : 1280);
    await page.goto(root);
    await page
      .getByText(/Start free/)
      .first()
      .click();
    await page.getByRole('button', { name: /Explore/ }).click();
    await signup(2);
    await page.waitForURL('**/discover');
    await page.getByRole('button', { name: 'Cape Town', exact: true }).first().click();
    await page.getByLabel('Verified Beacon businesses only').check();
    await shot('explore');
    await page.getByRole('link', { name: 'More', exact: true }).click();
    await click('Pet owner home');
    await page.getByText('Life with Juniper').waitFor();
    page = await actor(1, Number(process.env.OWNER_WIDTH || 1366));
    await page.goto(root + '/rewards');
    await page.waitForURL('**/welcome?mode=login&next=rewards');
    await page.fill('#email', 'user1@example.invalid');
    await page.fill('#password', 'fictional123');
    await page.click('button[type=submit]');
    await page.getByText('Rewards coming soon').waitFor();
    await shot('return');
    // Synthetic neighbourhood report. No requests to any external tile service.
    const sample = {
      id: ids[2],
      reporter_id: ids[0],
      kind: 'missing',
      status: 'active',
      species: 'dog',
      name: 'Sprout',
      size: 'medium',
      contact_pref: 'in_app',
      last_seen_lat: -34.08,
      last_seen_lng: 18.45,
      location_label: 'Example area',
      created_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
    };
    await q;
    await as(0);
    await db.query(
      "insert into pet_reports(id,reporter_id,kind,species,name,colour,last_seen_lat,last_seen_lng,location_label) values($1,$2,'missing','dog','Sprout','black',-34.0811,18.4503,'Private location')",
      [sample.id, ids[0]],
    );
    const guest = await actor(2, 360);
    await guest.route('https://pilot.invalid/rest/v1/rpc/community_reports**', (r) =>
      r.fulfill({
        json: [{ id: sample.id, kind: 'missing', species: 'dog' }],
        headers: { 'access-control-allow-origin': '*' },
      }),
    );
    await guest.goto(root + '/pets/' + sample.id);
    await guest
      .getByText(/Missing · /)
      .first()
      .waitFor();
    await guest.getByText(/Sign in to view details/).click();
    await guest.waitForURL('**/welcome**');
    assert.equal(new URL(guest.url()).searchParams.get('next'), '/pets/' + sample.id);
    await guest.unroute('https://pilot.invalid/rest/v1/rpc/community_reports**');
    await guest.fill('#email', 'user2@example.invalid');
    await guest.fill('#password', 'fictional123');
    await guest.click('button[type=submit]');
    await guest.waitForURL('**/pets/' + sample.id);
    await guest.getByText('Last seen here').waitFor();
    assert.doesNotMatch(await guest.locator('body').innerText(), /Private location/);
    await guest.getByRole('button', { name: 'Contact', exact: true }).first().click();
    await guest.getByText(/No contact details are available/).waitFor();
    await guest.keyboard.press('Escape');
    await guest.route('https://pilot.invalid/rest/v1/rpc/report_contact**', (r) =>
      r.fulfill({
        status: 400,
        json: { message: 'contact_limit' },
        headers: { 'access-control-allow-origin': '*' },
      }),
    );
    await guest.getByRole('button', { name: 'Contact', exact: true }).first().click();
    await guest.getByText(/Contact lookup limit reached/).waitFor();
    await guest.keyboard.press('Escape');
    await guest.getByText('I saw this pet', { exact: true }).first().click();
    await guest.fill('#notes', 'Fictional sighting');
    await guest.getByText('Send sighting', { exact: true }).click();
    await guest.getByText('Thank you!').waitFor();
    await guest.close();
    let offline = true;
    await page.route('https://tile.openstreetmap.org/**', (r) =>
      offline
        ? process.env.DARK
          ? r.fulfill({ status: 429, body: 'Too many requests' })
          : r.abort()
        : r.fulfill({
            contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="ivory"/></svg>',
          }),
    );
    await page.goto(root + '/pets/' + sample.id, { timeout: 65000, waitUntil: 'domcontentloaded' });
    await page.getByText('Last seen here').waitFor();
    await page.getByText('Map unavailable right now.').waitFor();
    assert(await page.getByText('Open in Maps').isVisible());
    offline = false;
    await click('Retry map');
    await page.locator('.leaflet-tile-loaded').first().waitFor();
    await page.locator('.beacon-pin').first().waitFor();
    await page.getByText('OpenStreetMap contributors').waitFor();
    const filter = await page
      .locator('.beacon-streets')
      .evaluate((el) => getComputedStyle(el).filter);
    assert.equal(filter !== 'none', !!process.env.DARK);
    await shot('map');
    await page.goto(root + '/report/missing');
    await page.locator('.leaflet-tile-loaded').first().waitFor();
    await page.locator('.leaflet-container').click();
    await page.locator('.beacon-pin').first().waitFor();
    await page.context().clearPermissions();
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'geolocation', {
        value: { getCurrentPosition: (_, fail) => fail() },
      }),
    );
    await click('Use my location');
    await page
      .getByText(/Location unavailable/)
      .first()
      .waitFor();
    await provider.goto(root + '/pets/' + sample.id);
    await provider
      .getByText(/Fictional sighting/)
      .first()
      .waitFor();
    await provider.getByText('Edit report', { exact: true }).click();
    await provider.getByText('Phone', { exact: true }).click();
    await provider.fill('#contactValue', '0123456789');
    assert.equal(await provider.evaluate(()=>document.documentElement.scrollWidth),provider.viewportSize().width);
    await provider.getByText('Save changes', { exact: true }).click();
    await provider.getByText(/Confirm sharing or choose/).waitFor();
    const consent = provider.getByRole('checkbox', { name: /I agree to share/ });
    await consent.check();
    await provider.fill('#contactValue', '0123456788');
    assert.equal(await consent.isChecked(), false);
    await consent.check();
    await provider.getByText('Save changes', { exact: true }).click();
    await provider.getByText('Edit report', { exact: true }).waitFor();
    await q;
    await as(1);
    const lookup = async () =>
      (await db.query('select report_contact($1) as result', [sample.id])).rows[0].result;
    assert.equal((await lookup()).value, '0123456788');
    await provider.getByText('Edit report', { exact: true }).click();
    await provider.getByText('Sightings only', { exact: true }).click();
    await provider.getByText('Save changes', { exact: true }).click();
    await provider.getByText('Edit report', { exact: true }).waitFor();
    await q;
    await as(1);
    assert.equal(await lookup(), null);
    console.log('PASS browser contact consent reset, opt-in and withdrawal');
    await provider.getByText('Mark found', { exact: true }).click();
    await provider.getByText(/Yes, reunited/).click();
    await provider
      .getByText(/Reunited with their family/)
      .first()
      .waitFor({ state: 'attached' });
    await page.goto(root + '/pets/' + sample.id);
    await page.getByText(/This pet isn't here/).waitFor();
    await q;
    await as(1);
    assert.equal(
      (await db.query('select * from community_reports($1)', [sample.id])).rows.length,
      0,
    );
    await page.route('https://pilot.invalid/rest/v1/rpc/community_reports**', (r) =>
      r.fulfill({
        status: 503,
        json: { message: 'unavailable' },
        headers: { 'access-control-allow-origin': '*' },
      }),
    );
    await page.goto(root + '/nearby');
    await page.getByText('Retry reports').waitFor();
    assert.equal(await page.getByText('Nothing here yet').count(), 0);
    await page.unroute('https://pilot.invalid/rest/v1/rpc/community_reports**');
    await click('Retry reports');
    await page.getByText('Nothing here yet').waitFor();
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
