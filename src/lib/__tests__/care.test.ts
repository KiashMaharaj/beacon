import {calendar, readBook, writeBook, type Pet} from '../care';

jest.mock('../supabase/client',()=>({ getBrowserClient:()=>null }));
const pet:Pet={id:'cb5123b2-6556-4019-99fe-1348d4899f16',name:'Milo',breed:'',species:'cat',birth:'',chip:'private',clinic:'',colour:'tan',events:[]};
beforeEach(()=>localStorage.clear());

it('persists care by account and prevents stale saves',async()=>{
  const initial=await readBook('a');
  await writeBook('a',initial,[pet]);
  expect((await readBook('a')).pets).toEqual([pet]);
  expect((await readBook('b')).pets).toEqual([]);
  await expect(writeBook('a',initial,[])).rejects.toThrow();
});
it('exports an all-day reminder without including private clinical notes',()=>{
  const event=calendar('Milo',{id:pet.id,title:'Checkup',date:'2028-02-01',source:'private'});
  expect(event).toContain('DTSTART;VALUE=DATE:20280201');
  expect(event).toContain('TRIGGER:-P1D');
  expect(event).not.toContain('private');
});
