import assert from 'node:assert/strict';
import { drain } from './retired-photos.mjs';
const key = '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002.jpg';
let removes = 0,
  acks = 0,
  fail = true,
  candidate = key;
const client = {
  rpc: async (name, args) => {
    if (name === 'retired_photos') return { data: [{ object_key: candidate }] };
    assert.equal(name, 'finish_retired_photo');
    assert.equal(args.removed_key, key);
    acks++;
    return {};
  },
  storage: {
    from(bucket) {
      assert.equal(bucket, 'pet-photos');
      return {
        remove: async (paths) => {
          assert.deepEqual(paths, [key]);
          removes++;
          return { error: fail };
        },
      };
    },
  },
};
assert.equal(await drain(client), 1);
assert.equal(removes, 0);
await assert.rejects(drain(client, true), /incomplete/);
assert.equal(acks, 0);
fail = false;
await drain(client, true);
assert.equal(acks, 1);
assert.equal(removes, 2);
candidate = '../other';
await assert.rejects(drain(client, true), /Invalid key/);
assert.equal(removes, 2);
console.log('PASS cleanup dry run, failure, retry, acknowledgement and path checks');
