// Isolated production build: NEXT_PUBLIC_PET_FAMILY=1, NEXT_PUBLIC_SUPABASE_URL=https://pilot.invalid,
// NEXT_PUBLIC_SUPABASE_ANON_KEY=fixture. Auth/transport are doubles, SQL runs against local PGlite.
const { chromium } = require('playwright'),
  chrome = require('@sparticuz/chromium').default,
  assert = require('node:assert/strict');
(async () => {
  const root = 'http://127.0.0.1:3040';
  const b = await chromium.launch({
    executablePath: await chrome.executablePath(),
    args: ['--no-sandbox'],
  });
  let pages = [];
  try {
    for (const [width, theme] of [
      [360, 'dark'],
      [1366, 'light'],
      [390, 'light'],
      [1366, 'dark'],
    ]) {
      const { db, ids, as } = await require('./family-db.cjs')();
      let q = Promise.resolve(),
        errors = [];
      async function actor(i) {
        const p = await b.newPage({
          viewport: { width, height: 880 },
          isMobile: width < 600,
          hasTouch: width < 600,
          colorScheme: theme,
          reducedMotion: 'reduce',
        });
        pages.push(p);
        p.setDefaultTimeout(6000);
        p.on('pageerror', (e) => errors.push(e.message));
        await p.route('**/*', (r) =>
          new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
        );
        await p.route('https://pilot.invalid/**', async (r) => {
          const url = new URL(r.request().url()),
            t = url.pathname.split('/').pop(),
            body = r.request().postDataJSON() || {};
          const user = {
            id: ids[i],
            email: 'user' + i + '@example.invalid',
            role: 'authenticated',
            aud: 'authenticated',
            app_metadata: {},
            user_metadata: {},
            created_at: new Date().toISOString(),
          };
          const reply = (json) =>
            r.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
          if (url.pathname.startsWith('/auth/'))
            return reply(
              t === 'user'
                ? user
                : {
                    user,
                    access_token: 'fixture' + i,
                    refresh_token: 'fixture',
                    expires_in: 3600,
                    token_type: 'bearer',
                  },
            );
          if (!['pet_care', 'pet_family'].includes(t)) return reply([]);
          q = q
            .then(async () => {
              await as(i);
              if (t === 'pet_care')
                return reply((await db.query('select pets,revision from public.pet_care')).rows);
              const data = (
                await db.query('select public.pet_family($1,$2) as result', [body.op, body.args])
              ).rows[0].result;
              if (i !== 0) assert(!JSON.stringify(data).includes('PRIVATE'));
              return r.fulfill({
                body: JSON.stringify(data),
                contentType: 'application/json',
                headers: { 'access-control-allow-origin': '*' },
              });
            })
            .catch((e) => {
              errors.push(e.message);
              return r.abort();
            });
          await q;
        });
        return p;
      }
      async function login(p, i) {
        await p.fill('#email', 'user' + i + '@example.invalid');
        await p.fill('#password', 'fixture-123');
        await p.click('button[type=submit]');
      }
      async function shot(p, k) {
        await p.waitForTimeout(240);
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          k + ' overflow',
        );
        await p.screenshot({ path: '/tmp/family-' + k + width + theme + '.jpg' });
      }
      const btn = (p, name) => p.getByRole('button', { name, exact: true }),
        owner = await actor(0),
        member = await actor(1);
      await owner.goto(root + '/welcome?mode=login&next=care');
      await login(owner, 0);
      await owner.getByRole('link', { name: /Family · Maple/ }).press('Enter');
      await btn(owner, 'Invite a caregiver').click();
      await owner.getByLabel('Their Beacon email').fill('user1@example.invalid');
      await owner.getByLabel('Nickname for their updates').fill('Sam');
      await owner.getByRole('checkbox').check();
      await shot(owner, 'invite');
      await btn(owner, 'Create private link').click();
      const url = await owner.getByLabel('Private invitation link').inputValue();
      assert(url.startsWith(root + '/family#'));
      assert.equal(
        (await owner.locator('svg[title="Private Family invitation"],svg title').count()) > 0,
        true,
      );
      await member.goto(url);
      await member.getByRole('link', { name: 'Sign in', exact: true }).click();
      assert(!member.url().includes(url.split('#')[1]));
      await login(member, 1);
      await btn(member, 'Join Family').waitFor();
      await shot(member, 'consent');
      await member.getByRole('checkbox').press('Space');
      await btn(member, 'Join Family').press('Enter');
      await btn(member, 'Mark given').waitFor();
      await shot(member, 'timeline');
      const active = member.url();
      assert(!(await member.locator('body').innerText()).includes('PRIVATE'));
      for (const route of ['home', 'care', 'planner']) {
        await member.goto(root + '/' + route);
        const pet = member.getByRole('link', { name: /Maple/ }).first();
        await pet.waitFor();
        if (route === 'home') await shot(member, 'home');
        if (route === 'planner') await pet.click();
      }
      await btn(member, 'Mark given').click();
      await member.locator('input[type=date]').fill('2026-06-03');
      await member.getByRole('checkbox').check();
      await btn(member, 'Confirm given').click();
      await member.getByText(/Updated by You/).waitFor();
      await owner.reload();
      await owner.getByText(/Updated by Sam/).waitFor();
      await shot(owner, 'record');
      owner.once('dialog', (d) => d.accept());
      await btn(owner, 'Revoke access').click();
      await owner.getByText('Family access ended.').waitFor();
      await member.goto(active);
      await member.getByText('Family access unavailable').waitFor();
      assert.deepEqual(errors, []);
      console.log('PASS', width, theme);
      for (const p of pages) await p.close();
      pages = [];
      await db.close();
    }
  } catch (e) {
    for (const p of pages) console.error((await p.locator('body').innerText()).slice(0, 400));
    throw e;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(
    e.message,
    e.stack
      ?.split('\n')
      .filter((x) => x.includes('.cjs'))
      .slice(-2),
  );
  process.exitCode = 1;
});
