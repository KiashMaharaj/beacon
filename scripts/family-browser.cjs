// Isolated production build: NEXT_PUBLIC_PET_FAMILY=1, NEXT_PUBLIC_SUPABASE_URL=https://pilot.invalid,
// NEXT_PUBLIC_SUPABASE_ANON_KEY=fixture. Auth/transport are doubles, SQL runs against local PGlite.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const root = 'http://127.0.0.1:3040';
  const b = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH || (await require('@sparticuz/chromium').default.executablePath()),
    args: ['--no-sandbox'],
  });
  let pages = [];
  try {
    for (const [width, theme] of [
      [320, 'light'],
      [360, 'dark'],
      [1366, 'light'],
      [390, 'light'],
      [1366, 'dark'],
    ]) {
      const { db, ids, as } = await require('./household-db.cjs')();
      await db.exec("reset role;" + require('fs').readFileSync('supabase/ops/family_passes.sql','utf8'));
      // Fictional owner display data using Beacon's own generic pet illustration.
      const jpg = await require('sharp')('public/pet-care.webp').resize(260, 260).jpeg().toBuffer();
      const pixels = (
        await require('sharp')(jpg).resize(128, 128).removeAlpha().raw().toBuffer()
      ).toString('base64');
      const photos = process.env.NEXT_PUBLIC_FAMILY_PORTRAITS === '1';
      const memberPixels = (
        await require('sharp')(jpg).flop().resize(128, 128).removeAlpha().raw().toBuffer()
      ).toString('base64');
      if (photos) {
        await db.exec(require('fs').readFileSync('supabase/ops/family_portraits.sql', 'utf8'));
        for (const id of ids.slice(0, 2))
          await db.query(
            "insert into beacon_pilot.portraits(account,pixels) values($1,decode($2,'base64'))",
            [id, id === ids[0] ? pixels : memberPixels],
          );
      }
      const fixture = (await db.query('select pets from public.pet_care')).rows[0].pets;
      fixture[0].photo = 'data:image/jpeg;base64,' + jpg.toString('base64');
      fixture[1].name = 'Poppy';
      fixture[1].species = 'other';
      fixture[0].events[0].provider.name = 'Willow Vets';
      fixture[0].events[1] = {
        ...fixture[0].events[1],
        title: 'Annual check-up',
        done: '2026-04-03',
      };
      fixture[2].events[0].title = 'Tick and flea treatment';
      fixture[2].events[0].treatment = { category: 'Tick and flea', product: '' };
      const today = new Date().toISOString().slice(0, 10);
      fixture[0].events.push({
        id: '00000000-0000-4000-8000-000000000099',
        title: 'Grooming',
        date: today,
        time: '13:00',
        source: 'Added by you',
      });
      await db.query('update public.pet_care set pets=$1', [JSON.stringify(fixture)]);
      let q = Promise.resolve(),
        errors = [];
      async function actor(i) {
        const p = await b.newPage({
          timezoneId: 'UTC',
          viewport: { width, height: 880 },
          isMobile: width < 600,
          hasTouch: width < 600,
          colorScheme: theme,
          reducedMotion: 'reduce',
        });
        pages.push(p);
        p.setDefaultTimeout(13000);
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
            user_metadata: { full_name: i ? 'Sam Willow' : 'Alex Willow' },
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
          if (t === 'account_setting' && body.op === 'portrait') {
            return reply({ pixels: i ? (photos ? memberPixels : null) : pixels });
          }
          if (!['pet_care', 'pet_family', 'family_portraits'].includes(t)) return reply([]);
          q = q
            .then(async () => {
              await as(i);
              if (t === 'pet_care')
                return reply((await db.query('select pets,revision from public.pet_care')).rows);
              const data = (
                await db.query(
                  t === 'family_portraits'
                    ? 'select public.family_portraits($1,$2) as result'
                    : 'select public.pet_family($1,$2) as result',
                  [body.op, body.args],
                )
              ).rows[0].result;
              if (i !== 0) assert(!/PRIVATE|Poppy|data:image/.test(JSON.stringify(data)));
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
      await owner.getByRole('link', { name: /Family tree/ }).click();
      await owner.getByLabel('Family name').fill('The Willow family');
      await btn(owner, 'Create family').click();
      await btn(owner, 'Add family member').click();
      assert.equal(await owner.locator('input[type=email]').count(),0);
      await owner.getByLabel('Nickname for their updates').fill('Sam');
      await owner.getByLabel('Maple · dog').check();
      await owner.getByLabel('Ivy · cat').check();
      await owner.getByLabel(/Share these pets/).check();
      await shot(owner, 'invite');
      await btn(owner, 'Create private link').click();
      await owner.getByRole('dialog', {name:'Share invitation'}).waitFor();
      await owner.evaluate(() => {
        window.open = (dest) => { window.testDestination = dest; };
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.testCopy=s;}}});
      });
      const url = await owner.getByLabel('Private invitation link').inputValue();
      assert(url.startsWith(root + '/join-family.html#'));
      assert.equal(await owner.evaluate(()=>window.testDestination), undefined);
      await shot(owner, 'sheet');
      await btn(owner,'Copy link').press('Enter');
      assert.equal(await owner.evaluate(()=>window.testCopy),url);
      await btn(owner,'WhatsApp').click();
      const dest = new URL(await owner.evaluate(()=>window.testDestination));
      assert.equal(dest.origin,'https://wa.me');
      assert(dest.searchParams.get('text').endsWith(url));
      assert(!/Maple|Ivy|@|Sam/.test(dest.searchParams.get('text')));

      await owner.getByText('Show QR code').click();
      assert.equal(
        (await owner.locator('svg[title="Private Family invitation"],svg title').count()) > 0,
        true,
      );
      await owner.keyboard.press('Escape');
      await btn(owner,'Cancel link').waitFor();
      assert.equal(await owner.getByRole('dialog').count(),0);
      await member.goto(url);
      const signup=member.getByRole('link',{name:'Create account',exact:true});
      await signup.waitFor();
      assert.equal(member.url(),root+'/family');
      assert.equal(await signup.getAttribute('href'),'/welcome?mode=signup&next=family');
      if(width===320){
        await signup.click();
        await member.locator('#email').waitFor();
        await member.goBack();
      }
      await member.getByRole('link', { name: 'Sign in', exact: true }).click();
      assert(!member.url().includes(url.split('#')[1]));
      await login(member, 1);
      await btn(member, 'Join Family').waitFor();
      await member.evaluate(() => scrollTo(0, 0));
      assert(!/Maple|Ivy|Sam|Willow/.test(await member.locator('main').innerText()));
      await shot(member, 'consent');
      await member.getByRole('checkbox').press('Space');
      await btn(member, 'Join Family').press('Enter');
      await member.getByRole('link', { name: 'Ivy', exact: true }).waitFor();
      if (photos) {
        const share = 'Share my photo with this family',
          stop = 'Stop sharing my photo';
        const shared = (p) => p.getByRole('img', { name: 'Shared family photo' });
        await member.getByRole('link', { name: /Family tree/ }).click();
        await btn(member, share).waitFor();
        assert.equal(await shared(member).count(), 0);
        await btn(member, share).press('Enter');
        await btn(member, stop).waitFor();
        await owner.goto(root + '/family');
        await shared(owner).first().waitFor();
        await btn(owner, share).click();
        await btn(owner, stop).waitFor();
        await member.goto(root + '/family');
        await shared(member).waitFor();
        await shot(member, 'sharing');
        await btn(member, stop).click();
        await btn(member, share).waitFor();
        await owner.reload();
        await btn(owner, stop).waitFor();
        assert.equal(await shared(owner).count(), 0);
        await btn(member, share).click();
        await btn(member, stop).waitFor();
      }
      if (photos) await member.goto(root + '/home');
      await owner.goto(root + '/home');
      await owner.getByRole('link', { name: 'Ivy', exact: true }).waitFor();
      await owner.locator('img[src^="data:image/jpeg"]').first().waitFor();
      const myPhoto = owner.getByRole('img', { name: 'Your private profile picture' });
      await myPhoto.waitFor();
      assert.equal(await myPhoto.count(), 1);
      if (photos) await owner.getByRole('img', { name: 'Shared family photo' }).waitFor();
      await shot(owner, 'scrapbook');
      await owner.getByRole('link', { name: 'Maple', exact: true }).click();
      await owner.getByText('Care history', { exact: true }).waitFor();
      await owner.getByText('Annual check-up', { exact: true }).first().waitFor();
      await owner
        .getByText('Beacon ID', { exact: true })
        .first()
        .evaluate((e) =>
          window.scrollTo(0, e.closest('.pet-passport').getBoundingClientRect().top + scrollY - 80),
        );
      await shot(owner, 'passport');
      await owner.goto(root + '/family?pet=' + ids[3]);
      await member.getByRole('link', { name: 'Maple', exact: true }).click();
      await btn(member, 'Mark given').waitFor();
      await shot(member, 'timeline');
      const active = member.url();
      assert(!(await member.locator('body').innerText()).includes('PRIVATE'));
      for (const route of ['home', 'care', 'planner']) {
        await member.goto(root + '/' + route);
        const pet = member.getByRole('link', { name: /Maple/ }).first();
        await pet.waitFor();
        if (route === 'home') {
          await shot(member, 'home');
          if (photos) {
            await member.getByRole('img', { name: 'Shared family photo' }).waitFor();
            await member.getByRole('img', { name: 'Your private profile picture' }).waitFor();
          }
          assert.equal(await member.locator('canvas').count(), photos ? 2 : 0);
        }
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
      await owner.goto(root + '/profile');
      await myPhoto.waitFor();
      await shot(owner, 'more');
      await owner.getByRole('link', { name: /Planner/ }).press('Enter');
      await btn(owner, 'Maple').click();
      await owner.getByText('Grooming', { exact: true }).waitFor();
      await shot(owner, 'calendar');
      await owner.locator('button[aria-current=date]').press('Enter');
      assert.equal(await owner.getByText('Grooming', { exact: true }).count(), 1);
      await btn(owner, 'Show all dates').click();
      await btn(owner, 'Next week').press('Enter');
      await owner
        .getByRole('button', { name: /scheduled$/ })
        .first()
        .click();
      await btn(owner, 'Show all dates').click();
      await btn(owner, 'Completed').click();
      await owner.getByText('Annual check-up', { exact: true }).first().waitFor();
      await btn(owner, 'Ivy').click();
      assert.equal(await owner.getByText('Annual check-up', { exact: true }).count(), 0);
      await owner.goBack();
      await owner.getByText('Quick access').waitFor();
      await owner
        .getByRole('link', { name: /Pet Family/ })
        .first()
        .click();
      await owner.getByText('Family tree', { exact: true }).waitFor();
      await myPhoto.waitFor();
      assert.equal(await myPhoto.count(), 1);
      await shot(owner, 'tree');
      owner.once('dialog', (d) => d.accept());
      await btn(owner, 'Remove member').click();
      await owner.getByText('Family access ended.').waitFor();
      await member.goto(active);
      await member.getByText('Family access unavailable').waitFor();
      await owner.goto(root + '/community');
      await owner.getByRole('heading', { name: 'Upcoming events' }).waitFor();
      await shot(owner, 'community');
      await owner.goto(root + '/business');
      await owner.locator('main').waitFor();
      await shot(owner, 'business');
      assert.deepEqual(errors, []);
      console.log('PASS', width, theme);
      for (const p of pages) await p.close();
      pages = [];
      await db.close();
    }
  } catch (e) {
    for (const p of pages) console.error(new URL(p.url()).pathname);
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
