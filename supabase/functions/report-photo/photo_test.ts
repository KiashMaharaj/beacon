import assert from 'node:assert/strict';
import { handler } from './handler.ts';
import { clean } from './image.ts';
import { imageSize } from 'npm:image-size@2.4.0';
const id = '00000000-0000-4000-8000-000000000001';
const owner = '00000000-0000-4000-8000-000000000002';
const base = 'https://pilot.invalid';
const locator = base + '/storage/v1/object/public/pet-photos/' + owner + '/' + id + '.jpg';
const input = (format: string) => Deno.readFileSync(Deno.env.get('PHOTO_FIXTURES') + '/' + format);
for (const format of ['jpeg', 'png', 'webp']) {
  Deno.test('private derivative ' + format, () => {
    const source = input(format);
    assert(new TextDecoder().decode(source).includes('private fixture'));
    const jpg = clean(source);
    const meta = imageSize(jpg);
    assert.equal(meta.type, 'jpg');
    assert.equal(Math.max(meta.width, meta.height), 1200);
    assert.equal(Math.min(meta.width, meta.height), 600);
    if (format === 'jpeg') assert.equal(meta.height, 1200);
    assert(
      !/Exif|private fixture|ICC_PROFILE|http:\/\/ns.adobe/.test(new TextDecoder().decode(jpg)),
    );
  });
}
Deno.test('invalid content', () => {
  for (const bytes of [new Uint8Array([255, 216, 255]), new TextEncoder().encode('<svg/>')]) {
    assert.throws(() => clean(bytes));
  }
});
for (const kind of ['report', 'sighting']) {
  for (
    const mode of [
      'ok',
      'guest',
      'invalid-token',
      'unconfirmed',
      'unrelated',
      'revoked',
      'wrong-folder',
      'external',
      'oversize',
      'no-projection',
    ]
  ) {
    Deno.test(kind + ' ' + mode, async () => {
      let downloads = 0, checks = 0;
      const send = async (url: RequestInfo | URL, init?: RequestInit) => {
        const path = String(url).slice(base.length);
        const auth = new Headers(init?.headers).get('authorization');
        const privileged = path.startsWith('/storage/') || path.startsWith('/rest/v1/pet_reports');
        if (auth !== (privileged ? 'Bearer private' : 'Bearer caller')) {
          throw Error('unexpected credentials');
        }
        if (mode === 'invalid-token') return new Response(null, { status: 401 });
        if (path === '/auth/v1/user') {
          return Response.json({ id: owner, email_confirmed_at: mode !== 'unconfirmed' });
        }
        if (path.startsWith('/rest/v1/rpc/')) {
          checks++;
          if (mode === 'no-projection') return new Response(null, { status: 404 });
          return Response.json(
            mode === 'unrelated' || (checks > 1 && mode === 'revoked')
              ? []
              : [{ id, has_photo: true }],
          );
        }
        if (path.startsWith('/rest/v1/')) {
          if (kind === 'sighting' && (mode === 'unrelated' || (checks > 1 && mode === 'revoked'))) {
            return Response.json([]);
          }
          return Response.json([{
            reporter_id: owner,
            photo_url: mode === 'wrong-folder'
              ? locator.replace(owner, id)
              : mode === 'external'
              ? locator.replace('pilot', 'external')
              : locator,
          }]);
        }
        assert.equal(
          path,
          '/storage/v1/object/authenticated/pet-photos/' + owner + '/' + id + '.jpg',
        );
        downloads++;
        return new Response(mode === 'oversize' ? new Uint8Array(8388609) : input('jpeg'));
      };
      const run = handler(base, 'public', 'private', clean, send as typeof fetch);
      const res = await run(
        new Request(base + '?kind=' + kind + '&id=' + id, {
          method: 'POST',
          headers: { authorization: mode === 'guest' ? '' : 'Bearer caller' },
        }),
      );
      assert.equal(res.status, mode === 'ok' ? 200 : 404);
      assert.equal(downloads, ['ok', 'revoked', 'oversize'].includes(mode) ? 1 : 0);
      assert.equal(res.headers.get('cache-control'), 'private, no-store');
      if (mode !== 'ok') assert.equal(await res.text(), '');
    });
  }
}
for (const fixture of ['camera-low','camera-high']) {
  Deno.test('legacy phone JPEG ' + fixture, () => {
    const raw = input(fixture);
    assert(raw.length < 8388608);
    const result = clean(raw);
    const { width, height, type } = imageSize(result);
    assert.deepEqual([width,height,type],[756,1008,'jpg']);
    assert(!/Exif|private fixture|ICC_PROFILE|http:\/\/ns.adobe/.test(new TextDecoder().decode(result)));
    assert.throws(() => clean(raw.slice(0,raw.length/2)));
  });
}
Deno.test('reject oversized, progressive and non-JPEG legacy inputs', () => {
  for(const name of ['over-pixels','over-width','large-png','progressive']) assert.throws(()=>clean(input(name)));
  assert.throws(()=>clean(new Uint8Array(8388609)));
});

Deno.test('16 MP baseline camera frames only, either orientation', () => {
  for (const name of ['portrait16', 'landscape16']) {
    const out = clean(input(name));
    const {width,height,type} = imageSize(out);
    assert.deepEqual([width,height], name === 'portrait16' ? [867,1156] : [1156,867]);
    assert.equal(type,'jpg');
    assert(!/Exif|private fixture|ICC_PROFILE/.test(new TextDecoder().decode(out)));
  }
  for (const name of ['near16','taller16','png16','progressive16']) {
    assert.throws(() => clean(input(name)));
  }
});
Deno.test('private card hit, replacement, closure and failed cache writes', async () => {
  for (const name of ['camera-high','portrait16']) {
    const src=input(name);
    let stored='', downloads=0, mode='ok', step=0;
    const send = (async (url:string, init:RequestInit)=>{
      const json=Response.json;
      if(url.endsWith('/auth/v1/user')) return json({id,email_confirmed_at:mode!=='expired'});
      if(url.includes('/community_reports?'))return json(mode==='revoke'&&++step===2?[]:[{id,has_photo:true}]);
      if(url.includes('/pet_reports?'))return json([{reporter_id:owner,photo_url:locator}]);
      if(url.endsWith('/private_report_card')){
        const {expected,payload}=JSON.parse(String(init.body));
        if(expected && mode==='replace')return json(null);
        if(payload && mode==='fail')return new Response(null,{status:503});
        if(payload)stored=payload;
        return json({stamp:'a',jpg:expected?null:stored});
      }
      downloads++;
      return new Response(src);
    }) as unknown as typeof fetch;
    const run=handler(base,'anon','service',clean,send,raw=>clean(raw,480));
    const call=async(m:string,status=200)=>{
      mode=m;step=0;
      const start=performance.now();
      const r=await run(new Request(base+'?id='+id+'&kind=report&view=card',{method:'POST',headers:{authorization:'Bearer fixture'}}));
      assert.equal(r.status,status);
      assert.equal(r.headers.get('cache-control'),'private, no-store');
      const out=new Uint8Array(await r.arrayBuffer());
      const ms=performance.now()-start;
      if(status===200){
        const {width,height}=imageSize(out);
        assert.equal(Math.max(width,height),480);
        assert(!/Exif|private fixture|ICC_PROFILE/.test(new TextDecoder().decode(out)));
      } else assert.equal(out.length,0);
      return [ms,out.length];
    };
    const [cold,size]=await call('cold');
    const warm=[];
    for(let i=0;i<5;i++)warm.push((await call('warm'))[0]);
    console.log('BENCH',name,src.length,size,Math.round(cold),warm.sort((a,b)=>a-b)[2]);
    await call('replace',404);await call('revoke',404);await call('expired',404);
    assert.equal(downloads,1);
    stored='';await call('fail');assert.equal(stored,'');
  }
});
