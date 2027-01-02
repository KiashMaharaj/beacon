// Run only against the fictional pilot build described in PILOT.md. Auth and REST transport are test doubles.
const { chromium } = require('playwright'),
  c = require('@sparticuz/chromium').default,
  assert = require('node:assert/strict');
const setup = require(process.cwd() + '/scripts/pilot-db.cjs');
(async () => {
  const { db, as, ids } = await setup();
  await db.exec("reset role;create table if not exists auth.sessions(id uuid,user_id uuid,not_after timestamptz);create table if not exists auth.mfa_factors(user_id uuid,status text,factor_type text)");
  await db.exec('reset role;'+require('node:fs').readFileSync('supabase/ops/client_directory.sql','utf8'));
  await db.exec('reset role;'+['insights','branch_review','community_events'].map(n=>require('node:fs').readFileSync('supabase/ops/'+n+'.sql','utf8')).join('\n'));
  if(process.env.COVERS)await db.exec('reset role;'+require('fs').readFileSync('supabase/ops/event_covers.sql','utf8'));
  const logos=process.env.TEST_LOGOS==='1';
  if(logos) await db.exec('reset role;'+require('node:fs').readFileSync('supabase/ops/directory_logos.sql','utf8'));
  const b = await chromium.launch({
    executablePath: await c.executablePath(),
    args: ['--no-sandbox'],
  });
  const root = 'http://127.0.0.1:3040';
  const requests=[];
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
    p.setDefaultTimeout(18000);
    if(process.env.PERF)await p.addInitScript(()=>{
      window.shifts=0;
      new PerformanceObserver(entries=>{for(const entry of entries.getEntries()) if(!entry.hadRecentInput) window.shifts+=entry.value}).observe({type:'layout-shift',buffered:true});
    });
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
      if(process.env.PERF && table==='client_desk'){
        requests.push(body.op);
        await new Promise(done=>setTimeout(done,180));
      }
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
          'events','branch_review','client_desk','directory_logos', 'report_contact',
          'community_reports',
          'sightings',
          'pet_reports',
          'care_requests',
          'provider_profiles',
          'pet_care',
          'provider_workspace', 'pet_connections', 'account_setting',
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
          if(table==='events')return reply((await db.query('select public.events($1,$2) as value',[body.op,body.args])).rows[0].value);
          if(table==='branch_review')return reply((await db.query('select branch_review($1,$2,$3) as value',[body.op,body.item||'',body.code||''])).rows[0].value);
          if(table==='client_desk')return reply((await db.query('select client_desk($1,$2) as value',[body.op,body.args])).rows[0].value);
          if(table==='directory_logos') return reply((await db.query('select directory_logos($1,$2,$3) as value',[body.op,body.places,body.pixels])).rows[0].value);
          if (table === 'account_setting') return reply((await db.query('select account_setting($1,$2) as value',[body.op,body.val])).rows[0].value);
          if (table === 'pet_connections') return reply((await db.query('select pet_connections($1,$2,$3,$4,$5) as value',[body.op,body.target,body.pet,body.consent,body.pg])).rows[0].value);
          if (table === 'provider_workspace') return reply((await db.query('select provider_workspace($1,$2,$3,$4) as value',[body.section,body.term,body.status_filter,body.page_number])).rows[0].value);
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
          console.log('Fixture adapter error', table);
          return r.fulfill({ status: 400, json: { message: 'fixture failed' } });
        }
      });
      await q;
    });
    return p;
  }
  let click = (t) => page.getByText(t, { exact: true }).first().click();
  async function legacy(){
    await click('Settings');
    await click('Manage one-off sharing');
  }
  async function checkPrimary(){
    assert.doesNotMatch(await page.locator('body').innerText(),/request records|record pack|one-off request|record shares|record requests/i);
    assert.equal(await page.getByRole('button',{name:'Inbox',exact:true}).count(),0);
  }
  const ordinary=process.env.UNVERIFIED==='1';
  async function shot(name) {
    await page.waitForTimeout(400);
    if(process.env.SPACING){
      const style=await page.addStyleTag({content:'* {line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important} p {margin-bottom:2em!important}'});
      const delta=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      console.log('spacing',name,delta);
      await style.evaluate(el=>el.remove());
    }
    const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log(name, excess);
    assert.equal(excess, 0);
    await page.screenshot({
      path: '/tmp/fix' + (ordinary?'ordinary':'verified') + (process.env.DARK ? 'dark' : 'light') + name + '.jpg',
    });
  }
  async function checkAvatar(){
    const photo=page.locator('summary').filter({hasText:'Edit profile'});
    await page.getByRole('button',{name:'Change profile photo'}).waitFor();
    await page.waitForFunction(()=>!document.querySelector('input[type=file]').disabled);
    await shot('AfterAvatar');
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Change profile photo'}).click()]);
    await chooser.setFiles([]);
    assert.equal(await photo.evaluate(el=>el.parentElement.open),true);
    const upload=page.locator('input[type=file][accept="image/png,image/jpeg"]');
    await page.waitForFunction(()=>!document.querySelector('input[type=file]').disabled);
    await upload.setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('no')});
    await page.getByText(/Choose a valid JPEG/).waitFor();
    const PNG=require('pngjs').PNG;
    const pic=new PNG({width:120,height:120});
    for(let y=0;y<120;y++)for(let x=0;x<120;x++){
      const silhouette=(x-60)**2+(y-43)**2<22**2||(x-60)**2+(y-118)**2<43**2;
      pic.data.set(silhouette?[249,222,160,255]:[27,91,76,255],(120*y+x)*4);
    }
    await upload.setInputFiles({name:'fictional.png',mimeType:'image/png',buffer:PNG.sync.write(pic)});
    await page.getByRole('img',{name:'Unsaved photo preview'}).waitFor();
    await shot('photoPreview');
    await click('Cancel');
    assert.equal(await page.getByRole('img',{name:'Unsaved photo preview'}).count(),0);
    await upload.setInputFiles({name:'fictional.png',mimeType:'image/png',buffer:PNG.sync.write(pic)});
    await click('Save photo');
    await page.getByText('Private photo saved.').waitFor();
    await page.reload();
    await page.getByRole('img',{name:'Your private profile picture'}).waitFor();
    await photo.press('Enter');
    await shot('portrait');
    await click('Remove profile photo');
    await click('Cancel');
    await page.getByRole('img',{name:'Your private profile picture'}).waitFor();
    await click('Remove profile photo');
    await click('Confirm removal');
    await page.getByText(/Photo removed from your profile/).waitFor();
    await photo.press('Enter');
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
    await page.getByText('Beacon for Businesses',{exact:true}).first().waitFor();
    assert.doesNotMatch(await page.locator('body').innerText(),/Durban|founding|pilot/i);
    await shot('partner');
    await click('Boarding');
    await page.getByText(/Willow · Overnight stay/).waitFor();
    await click('Clinics');
    await page.getByText(/Pepper · Routine visit/).waitFor();
    await page.getByText(/Set up my business/).click();
    await page.fill('#name', 'Test');
    await shot('welcome');
    await signup(0);
    await page.getByText('Find my business or enter details below').click();
    await page.getByLabel('Find your branch in South Africa').fill('sherwood vetcare');
    await page.getByRole('button',{name:/VetCare Animal Clinic/}).click();
    assert.equal(await page.inputValue('[name=business]'),'VetCare Animal Clinic');
    assert.equal(await page.inputValue('[name=town]'),'Durban');
    await page.getByText('Find my business or enter details below').click();
    await page.fill('[name=business]', 'Willow Pet Care');
    await page.fill('[name=town]', 'Gqeberha');
    await page.check('input[type=checkbox]');
    await shot('setup');
    await click('Save business profile');
    await page.getByText('Check listing').waitFor();await checkPrimary();
    await shot('empty');
    await click('Settings');
    await page.getByText(/Free trial.*ends/).waitFor();
    await page.getByText('Local presence · Gqeberha').waitFor();
    assert.doesNotMatch(await page.locator('body').innerText(),/Durban|founding|pilot/i);
    await shot('growth');
    const settings=page.locator('summary').filter({hasText:'Business settings'});
    await settings.press('Enter');
    const interest=page.getByLabel('My plan preference');
    if(ordinary){
      const endpoint='**/rest/v1/rpc/account_setting**';
      await page.route(endpoint,r=>r.fulfill({status:503,json:{message:'fixture offline'},headers:{'access-control-allow-origin':'*'}}));
      await interest.selectOption('starter');
      const error = page.getByRole('status').filter({hasText:'Trial status unavailable'});
      await error.waitFor();
      await checkPrimary();
      assert.equal(await page.getByText(/Free trial.*ends/).count(),0);
      await shot('unavailable');
      await page.unroute(endpoint);
      await error.getByRole('button',{name:'Refresh'}).click();
      await settings.waitFor();
      await settings.press('Enter');
    }
    await interest.selectOption('starter');
    await page.getByText(/Preference saved/).waitFor();
    const listing=page.getByLabel('Public listing URL');
    await listing.fill('https://www.google.com.evil.invalid/maps/place/a');
    await click('Save listing');
    await page.getByText(/Short links are unsupported/).waitFor();
    const address='https://www.google.com/maps/place/Fictional+Willow';
    await listing.fill(address);
    await click('Save listing');
    const external=page.getByText(/Open listing on Google Maps/);
    await external.waitFor();
    assert.equal(await external.getAttribute('href'),address);
    assert.equal(await external.getAttribute('rel'),'noopener noreferrer');
    await settings.evaluate(el=>el.scrollIntoView({block:'start'}));
    await shot('plan');
    await click('Disconnect listing');
    await page.getByText('Listing disconnected.').waitFor();
    await interest.selectOption('decline');
    await page.getByText(/Preference saved/).waitFor();
    await settings.press('Enter');
    await page.getByRole('button',{name:'Clients',exact:true}).focus();
    await page.keyboard.press('Enter');
    await page.getByText('Check listing').waitFor();await checkPrimary();
    await click('Check listing');
    await page.getByLabel('Allow visit confirmations').click();
    await page.waitForSelector('input[type=checkbox]:checked');
    await page.getByLabel('Find your branch in South Africa').fill('clinic');
    await page.getByRole('button',{name:/Clinic.*Vets/i}).first().click();
    await shot('listing');
    await click('Request independent review');
    await page.getByText(/Review pending/).waitFor();
    await click('Withdraw request');
    await page.getByText(/Last review/).waitFor();
    await q;
    if(!ordinary) await db.exec(
      "reset role;insert into verified_places values('fictional-test',now()+interval '1 day');insert into beacon_pilot.directory select account,'fictional-test',business from provider_profiles",
    );
    if(process.env.DIRECT==='1'){
      await page.goto(root+'/business');
      await page.getByText('Verified branch',{exact:true}).waitFor();
      await click('Invite client');
      await page.fill('[name=email]','user1@example.invalid');
      await click('Create private link');
      const code=page.getByTestId('connection-code');
      const png=require('pngjs').PNG.sync.read(await code.screenshot());
      const url=require('jsqr')(new Uint8ClampedArray(png.data),png.width,png.height)?.data;
      assert(url?.startsWith(root+'/connect#'));
      assert.equal(await page.getByLabel('Private connection link').inputValue(),url);
      const family=page=await actor(1,Number(process.env.OWNER_WIDTH||390));
      await page.goto(url);
      await page.waitForFunction(()=>!location.hash);
      await click('Create a free account');
      await signup(1);
      await page.fill('[name=name]','Juniper');
      await click('Save private pet');
      await page.getByLabel('Your display name').fill('Sam Example');
      assert(await page.getByRole('button',{name:'Connect pet',exact:true}).isDisabled());
      await shot('directConsent');
      await page.getByLabel(/I agree to share/).check();
      await click('Connect pet');
      await page.getByText('Pet connected').waitFor();
      await page.getByText(/Service reminders are off/).waitFor();
      await page.getByRole('link',{name:/My providers/}).click();
      await page.locator('summary').filter({hasText:'Sharing preferences'}).click();
      await click('Allow service reminders');
      await page.getByText(/reminders on/).first().waitFor();
      page=provider;
      await click('Clients');
      const row=page.getByRole('button',{name:/Juniper.*Sam Example/});
      await row.waitFor();
      await page.getByPlaceholder('Pet, owner or species').fill('nobody');
      await page.getByText('No matching pets.').waitFor();
      await page.getByPlaceholder('Pet, owner or species').fill('Sam');
      await row.press('Enter');
      await click('Log visit');
      await page.getByText('Visit logged.').waitFor();
      assert.equal(await page.locator('details[open] > summary').filter({hasText:'Manage connection'}).count(),0);
      await page.getByLabel(/Follow-up date/).fill(new Date(Date.now()+7*86400000).toISOString().slice(0,10));
      await click('Post service reminder');
      await page.getByText(/Service follow-up ·/).first().waitFor();
      await checkPrimary(); await shot('directVisit');
      await click('All connected pets');
      await page.getByLabel('Sort by').selectOption('recent');
      await page.getByRole('combobox',{name:'Filter',exact:true}).selectOption('due');
      await row.waitFor();
      await checkPrimary(); await shot('directDirectory');
      await click('Overview');
      await row.waitFor();
      await checkPrimary(); await shot('directOverview');
      const findPet=page.getByRole('searchbox',{name:'Find a client or pet'});
      await findPet.fill('nonexistent');
      await page.getByText('No matching pets.').waitFor();
      await findPet.fill('Sam');
      await row.waitFor();
      const dueFilter=page.getByLabel('Filter care queue');
      await dueFilter.selectOption('past');
      await page.getByText('No matching pets.').waitFor();
      await dueFilter.selectOption('due');
      await row.waitFor();
      await click('Log visit');
      assert(await findPet.evaluate(el=>document.activeElement===el));
      await row.press('Enter');
      await page.getByLabel('Visit date').waitFor();
      await click('All connected pets');
      await row.waitFor();
      assert.equal(await findPet.inputValue(),'Sam');
      assert.equal(await dueFilter.inputValue(),'due');
      page=family;
      await page.goto(root+'/providers');
      await page.getByText(/Service follow-up/).first().waitFor();
      await shot('directOwner');
      page.on('dialog',d=>d.accept());
      await click('Unlink');
      await page.getByText('Pet unlinked.').waitFor();
      await page.goto(url);
      await page.getByText(/This link is unavailable/).waitFor();
      await shot("directRevoked");
      page=provider;
      await page.goto(root+"/business");
      await click("Clients");
      await page.getByText(/No connected pets yet/).waitFor();
      assert.equal(await row.count(),0);
      page=family;
      if(process.env.AVATAR_QA){
        await page.goto(root+'/profile');
        await checkAvatar();

        console.log('PASS private photo draft, cancel, save, reload, detach');
      }
      if(process.env.PAIR_QA){
        const fake = [1,2].map(i=>({id:'00000000-0000-4000-8000-00000000000'+i,name:'Test pet '+i,kind:'missing',species:'dog',status:'active',has_photo:true,last_seen_at:new Date().toISOString(),created_at:new Date().toISOString()}));
        await page.route('https://pilot.invalid/rest/v1/rpc/community_reports**',r=>r.fulfill({json:fake,headers:{'access-control-allow-origin':'*'}}));
        await page.route('https://pilot.invalid/rest/v1/sightings**',r=>r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}));
        const sharp=require('sharp');
        const images=await Promise.all([6,16].map(async sigma=>sharp({create:{width:360,height:480,channels:3,noise:{type:'gaussian',mean:110,sigma}}}).jpeg({quality:85}).toBuffer()));
        console.log('JPEG lengths',images.map(v=>v.length));
        let batches=0,workers=0,mode='hit';
        await page.route('https://pilot.invalid/rest/v1/rpc/member_report_cards**',async r=>{
          batches++;
          assert.deepEqual(r.request().postDataJSON().targets.sort(),fake.map(x=>x.id));
          const json=Object.fromEntries(fake.slice(0,mode==='hit'?2:1).map((x,i)=>[x.id,images[i].toString('base64')]));
          return r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
        });
        await page.route('**/api/report-photo/**',r=>{
          workers++;
          return r.fulfill({contentType:'image/jpeg',body:images[1]});
        });
        const cdp=await page.context().newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:1250000,uploadThroughput:500000});
        for(let trial=0;trial<4;trial++){
          if(trial===3)mode='miss';
          await page.goto(root+'/community');
          await page.waitForFunction(()=>Array.from(document.images).filter(i=>(i.src.startsWith('data:image/jpeg')||i.src.includes('/api/report-photo/'))&&i.naturalWidth===360).length>=2,null,{timeout:9000});
          const metric=await page.evaluate(async()=>{
            const imgs=[...document.images].filter(i=>i.naturalWidth===360);
            await Promise.all(imgs.map(i=>i.decode()));
            await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            return Math.round(performance.now());
          });
          console.log('PAIR',trial,metric,batches,workers);
          assert.equal(batches,trial+1);
          assert.equal(workers,mode==='hit'?0:1);
        }
        return;
      }
      if(process.env.SESSION_QA){
        const fake = [1,2].map(i=>({id:'00000000-0000-4000-8000-00000000000'+i,name:'Test pet '+i,kind:'missing',species:'dog',status:'active',has_photo:true,last_seen_at:new Date().toISOString(),created_at:new Date().toISOString()}));
        await page.route('https://pilot.invalid/rest/v1/rpc/community_reports**',r=>r.fulfill({json:fake,headers:{'access-control-allow-origin':'*'}}));
        await page.route('https://pilot.invalid/rest/v1/sightings**',r=>r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}));
        await page.route('**/api/report-photo/**',r=>r.fulfill({status:404,body:''}));
        await page.goto(root+'/community');
        await page.getByRole('button',{name:'Retry photo for Test pet 1'}).waitFor();
        await page.getByRole('button',{name:'Retry photo for Test pet 2'}).waitFor();
        let checks=0;
        await page.route('https://pilot.invalid/auth/v1/user',r=>{
          checks++;
          return r.fulfill({status:403,json:{code:403,error_code:'session_not_found',msg:'Session not found'},headers:{'access-control-allow-origin':'*','x-supabase-api-version':'2024-01-01'}});
        });
        await page.getByRole('button',{name:'Retry photo for Test pet 1'}).click();
        await page.waitForURL('**/welcome?mode=login&next=finder**');
        assert.equal(checks,1);
        await page.getByRole('button',{name:'Log in',exact:true}).first().waitFor();
        console.log('PASS valid session retains retry, session_not_found returns to login with finder',new URL(page.url()).searchParams.get('reason'));
        return;
      }
      await page.addInitScript(()=>{
        window.shifts=0;
        new PerformanceObserver(list=>{for(const e of list.getEntries()) if(!e.hadRecentInput) window.shifts+=e.value}).observe({type:'layout-shift',buffered:true});
      });
      if(process.env.HUB_WIDTH)await page.setViewportSize({width:+process.env.HUB_WIDTH,height:860});
      await page.goto(root+'/community');
      await page.getByText('All reports').waitFor();
      await shot('communityHome');
      console.log('Community initial unexpected layout shift sum',await page.evaluate(()=>window.shifts));
      for(const [name,path] of [['Report missing','/report/missing'],['Found a pet','/report/found']]){
        assert.equal(await page.getByRole('link',{name,exact:true}).getAttribute('href'),path);
      }
      const hub=page.getByRole('button',{name:'Community',exact:true});
      await click('What to do if your pet goes missing');
      await page.getByText('Find an SPCA').waitFor();
      await shot('missingHelp');
      await click('What to do if your pet goes missing');
      await click('All reports');
      await hub.waitFor();
      await shot('lostFound');
      await hub.click();
      for(const section of ['Moments','Questions','Care guides']){
        await click(section);
        await hub.waitFor();
        await shot(section.replace(' ',''));
        await page.goBack();
        await page.getByText('All reports').waitFor();
      }
      await page.getByRole('button',{name:'View all events'}).click();
      const area=page.getByRole('searchbox');
      await area.fill('Cape Town');
      await click('Search');
      await page.getByText('No events here on this page. Try another town or choose All areas.').waitFor();
      await shot('alternateCity');
      await click('All areas');
      await area.fill('Westville');
      await click('Search');
      if(Date.now()<Date.parse('2027-01-23T20:00:00+02:00')){
        const poster=page.getByRole('img',{name:/Padel Paws poster/});
        await poster.waitFor();
        await poster.evaluate(image=>image.decode());
        const openPoster=page.getByRole('button',{name:/Open full Padel Paws/});
        const lightbox=page.getByRole('dialog',{name:'Event poster'});
        for(const method of ['close','escape','back']){
          await openPoster.click();
          await lightbox.waitFor();
          if(method==='close'){await shot('fullPoster');await page.getByRole('button',{name:'Close poster'}).click()}
          else if(method==='escape')await page.keyboard.press('Escape');
          else await page.goBack();
          await lightbox.waitFor({state:'hidden'});
          assert.equal(await area.inputValue(),'Westville');
          assert(await openPoster.evaluate(el=>el===document.activeElement));
        }
        await page.evaluate(()=>window.scrollTo(0,0));
        await shot('poster');
        await page.getByText('Family activities and entry').click();
        await page.getByText('Venue details').waitFor();
        await shot('padel');
        await page.getByText('Family activities and entry').click();
      }
      await page.getByText('Submit an event').click();
      await page.fill('[name=title]','Fictional Pet Day');
      await page.fill('[name=venue]','Fictional Hall');
      await page.fill('[name=area]','Fictional Town');
      if(process.env.COVERS){
        await page.fill('[name=summary]','Family games');
        const picker=page.locator('input[type=file]');
        await picker.setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('no')});
        await page.getByText(/Choose a valid JPEG/).waitFor();
        const PNG=require('pngjs').PNG;
        const pic=new PNG({width:180,height:220});
        for(let i=0;i<pic.data.length;i+=4)pic.data.set(i%720<280?[22,82,70,255]:[237,170,90,255],i);
        const file={name:'example.png',mimeType:'image/png',buffer:PNG.sync.write(pic)};
        await picker.setInputFiles(file);await click('Remove image');await picker.setInputFiles(file);
        await page.getByText('Replace image').waitFor();
      }else assert.equal(await page.locator('input[type=file]').count(),0);
      await shot('submitEvent');
      await page.fill('[name=start]',new Date(Date.now()+604800000).toISOString().slice(0,16));
      await page.getByLabel(/I have permission/).check();
      await click('Submit for review');
      await page.getByText('Fictional Pet Day').waitFor();
      if(process.env.COVERS)await page.getByRole('img',{name:'Event cover'}).waitFor();
      await shot('events');
      await click('Cancel listing');
      await page.getByText(/SAST · Cancelled/).waitFor();
      page=provider;
      await click('Clients');
      await page.getByText(/No connected pets yet/).waitFor();
      assert.equal(await row.count(),0);
      await click('Invite client');
      await page.fill('[name=email]','user1@example.invalid');
      await click('Create private link');
      const repeat=await page.getByLabel('Private connection link').inputValue();
      assert.notEqual(repeat,url);
      if(process.env.RELOGIN==='1'){
        for(const index of [2,1]){
          page=await actor(index,390);
          await page.goto(repeat);
          await page.getByRole('link',{name:'Sign in',exact:true}).click();
          await page.fill('#email','user'+index+'@example.invalid');
          await page.fill('#password','fictional123');
          await page.click('button[type=submit]');
          await page.waitForURL('**/connect');
          if(index===2) await page.getByText(/This link is unavailable/).waitFor();
        }
        console.log('Login target and wrong-account check passed');
        page.on('dialog',d=>d.accept());
      }else{
        page=family;
        await page.goto(repeat);
      }
      await page.locator('select option').filter({hasText:'Juniper'}).waitFor({state:'attached'});
      await click('Decline invitation');
      await page.getByText('Invitation declined').waitFor();
      await q;
      await db.exec('reset role');
      assert.equal((await db.query('select count(*)::int n from care_requests')).rows[0].n,0);
      if(process.env.ROSTER==='1'){
        // Isolated fictional clients spanning two pages, using the same consent API.
        for(let n=0;n<23;n++){
          await as(0);
          const call=async(op,args)=>(await db.query('select client_desk($1,$2) as v',[op,args])).rows[0].v;
          const index=n===0||n===22?1:ids.length;
          if(index!==1){
            ids.push(crypto.randomUUID());
            await db.exec('reset role');
            await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[ids[index],'user'+index+'@example.invalid']);
            await as(index);
            await db.exec("insert into pet_care(owner_id,pets) values(auth.uid(),'[]') on conflict do nothing");
            await as(0);
          }
          const id=await call('create',{email:'user'+index+'@example.invalid'});
          await as(index);
          const {expires,...identity}=await call('preview',{id});
          const name=['Arlo','Bella','Charlie','Daisy the exceptionally long named fictional terrier','Enzo','Finn','Ginger','Honey','Indigo','Jasper','Kiki','Lola','Milo','Nala','Olive','Poppy','Quinn','Ruby','Sunny','Toby','Uma','Violet','Willow'][n];
          const pet={id:crypto.randomUUID(),name,species:n%2?'cat':'dog',breed:'',birth:'',chip:'',colour:'',clinic:'',events:[]};
          await db.query("update pet_care set pets=pets || $1::jsonb where owner_id=auth.uid()",[JSON.stringify([pet])]);
          const client=index===1?'Alex Example':['Lindi Sample','Casey Test','Sam Example'][n%3];
          assert(await call('accept',{id,identity:{...identity,name,species:pet.species},pet:pet.id,client,agree:true}));
        }
        await db.exec(`reset role;
          with ranked as (select id,row_number() over(order by snapshot->>'name')::int n from beacon_pilot.pet_links where revoked_at is null)
          update beacon_pilot.pet_links l set linked_at=now()-interval '90 days',service_allowed=true,due=case when n%3<>0 then current_date+n end from ranked where l.id=ranked.id;
          insert into beacon_pilot.client_visits(link_id,visited,service)
          select id,current_date-row_number() over(order by snapshot->>'name')::int,'Consultation' from beacon_pilot.pet_links where revoked_at is null;`);
        await db.exec(`reset role;insert into beacon_pilot.client_visits(link_id,visited,service)
          select id,current_date-n,'Grooming' from beacon_pilot.pet_links cross join generate_series(30,51,2) n where snapshot->>'name'='Willow' and revoked_at is null;
          insert into beacon_pilot.client_visits(link_id,visited,service)
          select id,current_date-30,'Daycare' from beacon_pilot.pet_links where snapshot->>'name'='Willow' and revoked_at is null;
          update beacon_pilot.pet_links set due=current_date-2 where snapshot->>'name'='Willow' and revoked_at is null;`);
        page=provider;
        await page.goto(root+'/business');
        await page.getByText('Care queue').waitFor();
        await page.getByRole('button',{name:/Overdue.*Willow/}).waitFor();
        await page.getByText(/Counts for this page only/).waitFor();
        await shot('fullQueue');
        await click('Show more pets');
        await click('Show first four');
        requests.length=0;
        const opened=Date.now();
        await click('Clients');
        await page.getByRole('button',{name:/Arlo/}).waitFor();
        await checkPrimary();
        const width=page.viewportSize().width;
        const ready=Date.now()-opened;
        await shot('many'+width);
        if(!process.env.PERF){
          const filter=page.getByRole('combobox',{name:'Filter',exact:true});
          await filter.selectOption('repeat');
          await page.getByRole('button',{name:/Willow/}).waitFor();
          assert.equal(await page.getByRole('button',{name:/Bella/}).count(),0);
          await filter.selectOption('');
          await page.getByRole('button',{name:/Bella/}).waitFor();
        }
        await page.getByRole('button',{name:/Willow/}).count().then(n=>assert.equal(n,0));
        const find=Date.now();
        await page.getByPlaceholder('Pet, owner or species').fill('Willow');
        await page.getByRole('button',{name:/Willow/}).press('Enter');
        await page.getByText('Log visit').waitFor();
        if(process.env.PERF) console.log('METRIC',width,ready,Date.now()-find,requests.join(','),await page.evaluate(()=>window.shifts));
        if(process.env.BASELINE)return;
        await page.getByText(/Overdue ·/).waitFor();
        await page.getByText(/13 visit days/).waitFor();
        await page.getByText('Daycare · Grooming').first().waitFor();
        await shot('detail'+width);
        await click('Next page');
        await page.getByText('Previous page').waitFor();
        await click('All connected pets');
        await page.getByRole('button',{name:/Willow/}).waitFor();
        assert.equal(await page.getByPlaceholder('Pet, owner or species').inputValue(),'Willow');
        await page.getByRole('combobox',{name:'Filter',exact:true}).selectOption('past');
        await page.getByRole('button',{name:/Willow/}).waitFor();
        if(process.env.NAVCHECK){
          page=family;
          await page.goto(root+'/providers');
          const back=page.getByRole('link',{name:'Go back',exact:true});
          await back.waitFor();
          const box=await back.boundingBox();
          assert(box.width>=44 && box.height>=44);
          await back.press('Enter');
          await page.waitForURL('**/profile');
          await click('My providers');
          await back.waitFor();
          await back.press('Enter');
          await page.waitForURL('**/profile');
          for(const name of ['home','care','discover','community','planner','profile']){
            await page.goto(root+'/'+name);
            await page.locator('nav').first().waitFor();
            await shot('reflow'+name+width);
            assert.doesNotMatch(await page.locator('body').innerText(), /could not load|unable to load/i);
          }
          console.log('PASS direct fallback and internal keyboard Back');
        }
        console.log('PASS 23 pets, search beyond page one, keyboard selection',width);
      }
      console.log('PASS direct QR, signup, consent, visit, reminders, directory, unlink, replay, zero packs');
      return;
    }
    if(logos&&!ordinary){
      await page.goto(root+'/business');
      await click('Settings');
      await settings.press('Enter');
      const logo=page.getByLabel(/Choose logo/);
      const TilePNG=require('pngjs').PNG;
      const testIcon=new TilePNG({width:100,height:80});
      for(let i=0;i<8000;i++)testIcon.data.set(i%100<50?[27,91,76,255]:[245,163,60,255],4*i);
      await logo.setInputFiles({name:'tile.png',mimeType:'image/png',buffer:TilePNG.sync.write(testIcon)});
      const publish=page.getByRole('button',{name:'Publish logo'});
      await publish.waitFor();
      assert(await publish.isDisabled());
      await page.getByLabel(/permission to publish/).check();
      await publish.scrollIntoViewIfNeeded();
      await shot('logo');
      await publish.click();
      await page.getByText('Logo published.').waitFor();
      await click('Withdraw logo');
      await page.getByText('Logo withdrawn.').waitFor();
      await settings.press('Enter');
    }
    await legacy();await click('New one-off request');
    await page.fill('[name=email]', 'user1@example.invalid');
    await page.check('input[type=checkbox]');
    const decision=page.waitForResponse(res=>res.url().includes('/rpc/pet_connections') && res.request().method()==='POST' && res.request().postDataJSON().op==='offer');
    await click('Create invitation link');
    const url = await page.getByLabel('Invitation link').inputValue();
    assert(url.startsWith(root + '/invite#'));
    const offer=await decision;
    assert(offer.ok());
    let destination=url;
    if(ordinary){
      assert((await offer.json())===null);
      assert.equal(await page.getByTestId('invite-qr').count(),0);
    }else{
    const png=require('pngjs').PNG.sync.read(await page.getByTestId('invite-qr').screenshot());
    const decoded=require('jsqr')(new Uint8ClampedArray(png.data),png.width,png.height);
    assert(decoded?.data===url);
    destination=decoded.data;
    }
    await page.goto(root+'/business');
    await legacy();await page.getByLabel('Request status').selectOption('Requested');
    await page.getByText('View invitation').waitFor();
    assert.equal(await page.getByLabel('Request status').inputValue(),'Requested');
    await shot('waiting');
    const owner = (page = await actor(1, Number(process.env.OWNER_WIDTH || 1366)));
    await page.goto(destination);
    await page.waitForFunction(()=>location.hash==='');
    await shot('accept');
    await click('Create an account');
    await signup(1);
    await click('Accept and view request');
    await page.fill('[name=name]', 'Maple');
    await click('Save pet and continue');
    if(!ordinary){
    await page.getByLabel('Pet to link').selectOption({index:1});
    assert(await page.getByText('Link pet',{exact:true}).isDisabled());
    await page.getByLabel(/Show Maple/).check();
    await page.getByText(/Connect with Willow/).evaluate(el=>el.scrollIntoView({block:'start'}));
    await shot('consent');
    await click('Link pet');
    await page.getByText(/Pet linked/).waitFor();
    }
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
      await legacy();await page.getByRole('button', { name: /Submitted/ }).click();
      await page.getByText('Mark reviewed').waitFor();
    }
    await review();
    if(ordinary){
      await page.getByText(/Maple/).first().waitFor();
      await shot('standalone');
      await click('Mark reviewed');
      await page.getByText(/Review saved/).waitFor();
      await page.goto(root+'/business');
      await click('Clients');
      await page.getByText('Branch verification required').waitFor();await checkPrimary();await legacy();
      await page.getByText('View visit details').waitFor();
      await shot('independent');
      page=owner;
      await page.goto(root+'/profile');
      await click('My providers');
      await page.getByText(/Open a verified provider/).waitFor();
      assert.equal(await page.getByRole('link',{name:'More',exact:true}).getAttribute('aria-current'),'page');
      await shot('moreselected');
      console.log('PASS unverified invitation, no QR, independent pack, no automatic connection, trial retry and More');
      return;
    }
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

    await page.getByText('View visit details').waitFor();
    await shot('dashboard');
    await click('Clients');
    await page.getByRole('button',{name:/Maple.*Owner not shared/}).waitFor();
    await shot('roster');
    const linked=page.getByPlaceholder('Pet, owner or species');
    await linked.fill('nobody');
    await page.getByText(/No matching pets/).waitFor();
    await linked.fill('maple');
    await page.getByRole('button',{name:/Maple.*Owner not shared/}).waitFor();
    await legacy();
    const search=page.getByLabel('Search by pet, email or service');
    await search.fill('nonexistent');
    await page.getByText('No matches').waitFor();
    await search.fill('maple');
    await page.getByText('View visit details').waitFor();
    await shot('clients');
    await legacy();
    await page.getByLabel('Request status').selectOption('Reviewed');
    await page.getByText('View visit details').waitFor();
    await page.getByText('View visit details').waitFor();
    await page.getByRole('button', { name: /Reviewed/ }).click();
    await shot('pet-detail');
    page.on('dialog', (d) => d.accept());
    await page
      .getByLabel('Suggest a follow-up')
      .fill(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
    await click('Suggest date');
    await page.getByText('Withdraw suggestion').waitFor();
    await click('Record today’s visit');
    await page.getByText(/Awaiting owner confirmation/).waitFor();
    await click('Back to workspace');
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
    await checkAvatar();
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
    await page.getByLabel('Suburb or town').fill('Sherwood');
    await page.getByRole('button',{name:/Sherwood.*Durban/}).click();
    await page.getByLabel('Search places').fill('VetCare');
    await page.getByText('VetCare Animal Clinic',{exact:true}).first().waitFor();
    assert.equal(await page.getByRole('link',{name:/reviews on Google/i}).count(),0);
    const maps=page.getByRole('link',{name:/Directions/}).first();
    assert.match(new URL(await maps.getAttribute('href')).searchParams.get('destination'), /VetCare Animal Clinic.*36 Jersey Road/);
    await maps.scrollIntoViewIfNeeded();
    await shot('sherwood');
    await page.getByRole('group',{name:'Place categories'}).getByText('Picks',{exact:true}).click();
    assert.equal(await page.getByLabel('Search places').inputValue(),'VetCare');
    await page.getByRole('button',{name:/^Filters/}).press('Enter');
    await page.getByLabel('Search radius').selectOption('50');
    await click('Change area');
    await click('Keep current area');
    assert.equal(await page.getByLabel('Search radius').inputValue(),'50');
    assert.equal(await page.getByLabel('Search places').inputValue(),'VetCare');
    await page.getByLabel('Search radius').selectOption('25');
    await page.getByRole('button',{name:/^Filters/}).click();
    await page.getByRole('group',{name:'Place categories'}).getByText('Vets',{exact:true}).click();
    await page.getByLabel('Search places').fill('');
    await click('Change area');
    await page.getByLabel('Suburb or town').fill('Cape Town');
    await page
      .getByRole('button', { name: /Cape Town/i })
      .first()
      .click();
    await page.locator('summary').filter({hasText:'Care actions'}).first().waitFor();
    await page
      .getByRole('button', { name: /^Save / })
      .first()
      .click();
    await shot('results');
    await page.getByRole('button', { name: /Saved · 1/ }).click();
    const actions=page.locator('summary').filter({hasText:'Care actions'}).first();
    if(!await actions.evaluate(el=>el.parentElement.open)) await actions.click();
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
        await page.goBack();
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
    await page.goto(root+'/profile');
    await click('My providers');
    await page.getByText(/1 confirmed on this page/).waitFor();
    assert.equal(await page.getByRole('link',{name:'More',exact:true}).getAttribute('aria-current'),'page');
    const expand=async term=>{
      const el=page.locator('summary').filter({hasText:term}).first();
      await el.waitFor({state:'visible'});

      if(!await el.evaluate(node=>node.parentElement.open))await el.press('Enter');
      await el.locator('..').locator(':scope > :nth-child(2)').waitFor({state:'visible'});
    };
    await expand('Sharing preferences');
    await click('Allow service reminders');
    await page.getByText(/Sharing preferences.*on/).waitFor();
    await expand('Sharing preferences');
    await click('Share missing status');
    await page.getByText(/Owner reports missing/).waitFor();
    page=provider;
    await page.goto(root+'/business');
    await click('Clients');
    await page.getByText(/Owner reports missing/).waitFor();
    await click('Visits');
    await page.getByText('Ready for a date').waitFor();
    await page.getByLabel(/Follow-up date/).waitFor();
    await page.getByLabel(/Follow-up date/).fill(new Date(Date.now()+7*86400000).toISOString().slice(0,10));
    await shot('post');
    await click('Post service reminder');
    await page.getByRole('status').filter({hasText:/Posted in My providers/}).waitFor();
    await click('Overview');
    await page.getByText('Care queue').waitFor();
    await page.evaluate(()=>scrollTo(0,0));
    await shot('service-overview');
    page=owner;
    await click('Refresh connections');
    await page.getByText(/Service follow-up/).waitFor();
    await shot('received');
    await page.getByRole('button',{name:'Dismiss reminder'}).press('Enter');
    await page.getByText(/Service follow-up/).waitFor({state:'hidden'});
    await page.getByText('Sharing preferences · reminders on',{exact:true}).waitFor();
    await expand('Sharing preferences');
    await page.getByRole('button',{name:'Stop reminders'}).press('Enter');
    await page.getByText('Connection updated.',{exact:true}).waitFor();
    await page.getByText('Sharing preferences · reminders off',{exact:true}).waitFor();
    await expand('Sharing preferences');
    await page.getByRole('button',{name:'Clear missing status'}).press('Enter');
    await page.getByText(/Owner reports missing/).waitFor({state:'hidden'});
    await expand('Beacon Neighbourhood');
    await page.getByLabel('Approximate region').selectOption('Eastern Cape');
    await click('Opt in to Eastern Cape preview');
    await page.getByLabel(/Edit sample tip/).fill('Refresh your pet photo.');
    await page.getByText('Beacon Neighbourhood · monthly preview').evaluate(el=>el.scrollIntoView({block:'center'}));
    await shot('digest');
    await click('Unsubscribe from preview');
    await page.getByText('Preview off').waitFor();
    await page.goto(root+'/requests');
    await page.getByRole('button',{name:/Reviewed/}).click();
    await click('Revoke and delete');
    await page.getByText(/Request removed/).waitFor();
    await page.goto(root+'/profile');
    await click('My providers');
    await page.getByText(/Maple.*since/).waitFor();
    await shot('providers');
    await click('Unlink');
    await page.getByText('Pet unlinked.').waitFor();
    await page.getByText(/Open a verified provider/).waitFor();
    await page.goto(root + '/home');
    await page.getByRole('link', { name: /Rewards/ }).click();
    await page.getByText('Rewards coming soon').waitFor();
    page = provider;
    await legacy();
    await page.getByText('No active requests').waitFor();
    await click('Clients');
    await legacy();
    await page.getByText('No active requests').waitFor();
    assert.equal(await page.getByText(/Maple/).count(),0);
    await page.route('**/rest/v1/rpc/provider_workspace**',r=>r.fulfill({status:503,json:{message:'fixture offline'},headers:{'access-control-allow-origin':'*'}}));
    await click('Refresh');
    await page.getByText(/Could not load active requests/).waitFor();
    await shot('error');
    await page.unroute('**/rest/v1/rpc/provider_workspace**');
    await click('Try again');
    await page.getByText('No active requests').waitFor();
    await click('Settings');
    await q;
    for(const [pet,service,i,stage] of [['Maple · dog','Boarding',1,'Submitted'],['Fig · cat','Grooming',2,'Reviewed'],['Coco · dog','Clinic',1,'Needs information'],['','Grooming',2,'Requested']]){
      await as(0);
      const id=(await db.query("insert into care_requests(business,service,owner_email,items) values('Willow Pet Care',$1,$2,'{Care routine}') returning id",[service,'user'+i+'@example.invalid'])).rows[0].id;
      if(!pet)continue;
      await as(i);
      await db.query('select accept_record_invite($1)',[id]);
      await db.query("update care_requests set stage='Submitted',packet=$1 where id=$2",[JSON.stringify({pet,details:[],dates:[],photos:[],note:''}),id]);
      if(stage!=='Submitted'){
        await as(0);
        await db.query("update care_requests set stage=$1,feedback='Please confirm the care routine' where id=$2",[stage,id]);
      }
    }
    await legacy();
    await page.getByText('View invitation').waitFor();
    await page.evaluate(()=>scrollTo(0,0));
    await shot('workspace');
    await click('Clients');
    await legacy();
    await page.getByLabel('Request status').selectOption('Reviewed');
    await page.getByText('View visit details').waitFor();
    assert.equal(await page.getByText('View invitation').count(),0);
    await shot('directory');
    await legacy();
    await page.getByLabel('Request status').selectOption('Needs information');
    await page.getByText('Check follow-up').waitFor();
    await shot('followup');
    await page.goto(root+'/profile');
    await page.getByText('Edit profile').waitFor();
    await page.locator('summary').filter({hasText:'Edit profile'}).press('Enter');
    await page.getByText('Choose photo',{exact:true}).waitFor();
    assert.equal(await page.getByRole('img',{name:'Your private profile picture'}).count(),0);
    await q;
    await db.exec(`reset role;update beacon_pilot.plans set started=now()-interval '91 days' where account='${ids[0]}'`);
    await page.goto(root+'/business');
    await click('Settings');
    await page.getByText(/Free trial.*ended/).waitFor();
    await click('Overview');
    await checkPrimary();await legacy();assert(await page.getByRole('button',{name:'New one-off request'}).isDisabled());
    await page.getByText('View visit details').first().waitFor();
    await shot('expired');

    await page.getByRole('link', { name: 'Discover', exact: true }).click();
    await page.getByRole('link', { name: 'Work', exact: true }).click();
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
    const vet=page.locator('[name=clinic]');
    await vet.fill('Chatsworth animal');
    await page.getByRole('option',{name:/Chatsworth Animal Clinic/}).first().waitFor();
    await vet.press('ArrowDown');
    await vet.press('Enter');
    assert.equal(await page.inputValue('[name=clinicId]'),'n10278577946');
    await vet.fill('Vetcare Sherwood');
    assert.equal(await page.inputValue('[name=clinicId]'),'');
    const option=page.getByRole('option',{name:/VetCare Animal Clinic/});
    await option.evaluate(el=>el.scrollIntoView({block:'center'}));
    await shot('clinics');
    await option.click();
    await click('No insurance');
    assert.equal(await page.inputValue('[name=insurance]'),'No insurance');
    await page.fill('[name=insurance]','medip');
    await page.getByRole('option',{name:/MediPet/}).click();
    const PNG=require('pngjs').PNG; const swatch=new PNG({width:100,height:100});
    swatch.data.fill(255);
    await page.locator('input[type=file]').last().setInputFiles({name:'swatch.png',mimeType:'image/png',buffer:PNG.sync.write(swatch)});
    const sampler=page.getByRole('button',{name:/Sample coat/});
    await sampler.press('Enter');
    await shot('sample');
    await click('Use White');
    await page.fill('[name=colour]','White and grey');
    await sampler.click();
    await page.getByText(/Your colour is unchanged/).waitFor();
    assert.equal(await page.inputValue('[name=colour]'),'White and grey');
    await click('Dismiss');
    await page.fill('[name=birth]', '2021-05-10');
    await click('Save pet');
    await page.getByText('Juniper', { exact: true }).first().waitFor();
    await click('Edit ID');
    await page.getByText('Delete profile',{exact:true}).waitFor({state:'hidden'});
    assert.equal(await page.inputValue('[name=clinicId]'),'za-vetcare-sherwood');
    assert.equal(await page.inputValue('[name=insurance]'),'MediPet');
    await click('Manage pet');
    let confirmation='';
    page.once('dialog',async d=>{confirmation=d.message();await d.dismiss()});
    await click('Delete profile');
    assert.match(confirmation,/Juniper/);
    const warning=page.getByText('Before deleting a pet');
    await warning.scrollIntoViewIfNeeded();
    assert.equal(await page.getByText('Review and unlink providers').getAttribute('href'),'/providers');
    assert.equal(await page.getByText('Review and revoke shared packs').getAttribute('href'),'/requests');
    await shot('retention');
    await click('Cancel');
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
    await page.getByRole('button',{name:/^Filters/}).click();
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
    await guest.route('https://pilot.invalid/rest/v1/rpc/guest_report_preview**', (r) =>
      r.fulfill({
        json: { name: 'Pip', kind: 'missing', species: 'dog', days: 1, province: 'Gauteng', jpg: null },
        headers: { 'access-control-allow-origin': '*' },
      }),
    );
    await guest.goto(root + '/pets/' + sample.id);
    await guest
      .getByText(/Missing · /)
      .first()
      .waitFor();
    await guest.getByText('Pip', {exact:true}).waitFor();
    assert.doesNotMatch(await guest.locator('body').innerText(), /Private location|Sprout/);
    await guest.getByText(/Sign in to view details/).click();
    await guest.waitForURL('**/welcome**');
    assert.equal(new URL(guest.url()).searchParams.get('next'), '/pets/' + sample.id);
    await guest.unroute('https://pilot.invalid/rest/v1/rpc/guest_report_preview**');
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
    console.log(e.message.split('\n').slice(0,3).join(' ').replace(/#[a-f0-9-]{36}/ig,'#redacted').slice(0,200));
    console.log(
      e.name, e.stack?.match(/pilot-browser[.]cjs:[0-9]+/g),
      new URL(page.url()).pathname,
    );
    process.exitCode = 1;
  } finally {
    await b.close();
    await db.close();
  }
})();
