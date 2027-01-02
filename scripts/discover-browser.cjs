// Production build with the isolated pilot settings. No customer session, outgoing contact or real GPS.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const root = 'http://127.0.0.1:3040',
  baseline = !!process.env.BASELINE;
(async () => {
  const browser = await chromium.launch({
    executablePath: await require('@sparticuz/chromium').default.executablePath(),
    args: ['--no-sandbox'],
  });
  try {
    for (const [width, theme] of [
      [390, 'light'],
      [360, 'dark'],
      [1366, 'dark'],
      [320, 'light'],
      [1366, 'light'],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        colorScheme: theme,
        reducedMotion: 'reduce',
        isMobile: width < 500,
        hasTouch: width < 500,
      });
      page.setDefaultTimeout(8000);
      const errors = [],
        counts = { tiles: 0, directory: 0, google: 0 };
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(() => {
        window.cls = 0;
        new PerformanceObserver((data) => {
          for (const e of data.getEntries()) if (!e.hadRecentInput) window.cls += e.value;
        }).observe({ type: 'layout-shift', buffered: true });
        window.ask = 0;
        Object.defineProperty(navigator, 'geolocation', {
          value: {
            getCurrentPosition(_ok, denied) {
              window.ask++;
              denied({ code: 1 });
            },
          },
        });
      });
      let fail = width === 320;
      await page.route('**/*', (r) => {
        const u = new URL(r.request().url());
        if (u.origin === root) {
          if (u.pathname === '/places.json') {
            counts.directory++;
            if (fail) {
              fail = false;
              return r.abort();
            }
          }
          return r.continue();
        }
        if (u.origin === 'https://pilot.invalid') {
          const user = {
            email: 'tester@example.invalid',
            id: '00000000-0000-4000-8000-000000000001',
            aud: 'authenticated',
            role: 'authenticated',
            app_metadata: {},
            user_metadata: {},
          };
          return r.fulfill({
            json: u.pathname.startsWith('/auth/')
              ? u.pathname.endsWith('/user')
                ? user
                : {
                    user,
                    access_token: 'fixture',
                    refresh_token: 'fixture',
                    token_type: 'bearer',
                    expires_in: 3600,
                  }
              : [],
            headers: { 'access-control-allow-origin': '*' },
          });
        }
        if (
          u.hostname === 'maps.googleapis.com' ||
          u.hostname === 'maps.google.com' ||
          u.pathname.startsWith('/maps/')
        )
          counts.google++;
        if (u.hostname === 'tile.openstreetmap.org') {
          counts.tiles++;
          if (process.env.STREETS && width !== 320) return r.continue();
          if (width !== 320)
            return r.fulfill({
              contentType: 'image/svg+xml',
              body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#dce8d9"/><text x="14" y="90" fill="#41604a">Test tile</text></svg>',
            });
        }
        return r.abort();
      });
      const btn = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
      const shot = async (name) => {
        assert(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'overflow ' + width,
        );
        await page.screenshot({
          path: '/tmp/d-' + (baseline ? 'old' : 'new') + width + theme + name + '.jpg',
          quality: 88,
        });
      };
      try {
        await page.goto(root + '/welcome?mode=login&next=discover');
        await page.fill('#email', 'tester@example.invalid');
        await page.fill('#password', 'test-fixture');
        await page.click('button[type=submit]');
        await page.waitForURL('**/discover');
        if (width === 320) await btn('Retry loading directory').click();
        await btn('Cape Town').first().waitFor();
        assert.equal(await page.evaluate(() => window.ask), 0);
        await btn('Use my location').click();
        await page.getByText(/Location unavailable/).waitFor();
        await page.getByLabel('Suburb or town').fill('Westville');
        const choose = btn(/Westville.*Durban/).first();
        await choose.waitFor();
        const t = await page.evaluate(() => performance.now());
        await choose.press('Enter');
        await btn('Save Westville Veterinary Hospital').waitFor();
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        );
        const elapsed = Math.round((await page.evaluate(() => performance.now())) - t);
        if (!baseline) {
          await page.locator('.leaflet-container, [data-failed]').first().waitFor();
          if (width === 320) {
            await btn('Retry map').waitFor();
            await btn('Retry map').click();
            await btn('Retry map').waitFor();
          } else await page.locator('.leaflet-tile-loaded,[data-failed]').first().waitFor();
        }
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(350);
        await shot('area');
        console.log(
          width,
          theme,
          elapsed,
          'ms',
          counts,
          await page.evaluate(() => ({
            cls: window.cls,
            bytes: performance
              .getEntriesByType('resource')
              .reduce((n, x) => n + x.encodedBodySize, 0),
          })),
        );
        if (baseline) continue;
        if (process.env.STREETS && width !== 320) continue;
        if (width !== 320) {
          const marker = page.locator('.leaflet-marker-icon').first();
          await marker.focus();
          await marker.press('Enter');
          assert.equal(
            await page.evaluate(() => document.activeElement.getAttribute('aria-label')),
            'Westville Veterinary Hospital',
          );
          await btn('Show Westville Veterinary Hospital on map').click();
          assert.equal(await page.evaluate(() => document.activeElement.id), 'discover-map');
          assert.equal(await page.getByText(/emergency care listed/).count(), 0);
        }
        await btn('Hide map').click();
        assert.equal(await page.locator('.leaflet-container').count(), 0);
        await btn('Save Westville Veterinary Hospital').click();
        await btn(/Saved · 1/).click();
        await btn('Save Westville Veterinary Hospital').waitFor();
        await btn('Vets').click();
        await btn(/^Filters/).click();
        await page.getByLabel('Search radius').selectOption('50');
        await page.getByLabel('Search places').fill('Westville');
        await btn('Change area').click();
        await btn('Keep current area').click();
        assert.equal(await page.getByLabel('Search radius').inputValue(), '50');
        assert.equal(await page.getByLabel('Search places').inputValue(), 'Westville');
        await page.getByLabel('Verified Beacon businesses only').check();
        await page.getByText(/No matching listings/).waitFor();
        await page.getByLabel('Verified Beacon businesses only').uncheck();
        await btn(/^Filters/).click();
        await btn('Change area').click();
        await page.getByLabel('Suburb or town').fill('Sherwood');
        await btn(/Sherwood.*Durban/)
          .first()
          .click();
        await page.getByLabel('Search places').fill('VetCare');
        const trigger = btn('Directions').first();
        await trigger.press('Enter');
        const modal = page.getByRole('dialog', { name: 'Choose a map' });
        await modal.waitFor();
        await shot('directions');
        const dir = modal.getByRole('link', { name: 'Google Maps' });
        assert.match(
          new URL(await dir.getAttribute('href')).searchParams.get('destination'),
          /36 Jersey Road/,
        );
        for (const [app, key] of [
          ['Waze', 'q'],
          ['Apple Maps', 'daddr'],
        ]) {
          const u = new URL(await modal.getByRole('link', { name: app }).getAttribute('href'));
          assert.match(u.searchParams.get(key), /36 Jersey Road/);
        }
        await page.keyboard.press('Escape');
        await modal.waitFor({ state: 'hidden' });
        assert(await trigger.evaluate((e) => e === document.activeElement));
        await trigger.click();
        await modal.waitFor();
        await page.goBack();
        await modal.waitFor({ state: 'hidden' });
        assert.equal(await page.getByLabel('Search places').inputValue(), 'VetCare');
        await page.locator('summary').filter({ hasText: 'Care actions' }).first().press('Enter');
        assert.match(
          await page
            .getByText(/Add to pet timeline/)
            .first()
            .getAttribute('href'),
          /provider=za-vetcare-sherwood/,
        );
        assert.equal(counts.google, 0);
        assert.deepEqual(errors, []);
      } catch (e) {
        console.error((await page.locator('body').innerText()).slice(0, 480));
        throw e;
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(
    e.message.slice(0, 350),
    e.stack
      .split('\n')
      .filter((s) => s.includes('.cjs'))
      .slice(-2),
  );
  process.exitCode = 1;
});
