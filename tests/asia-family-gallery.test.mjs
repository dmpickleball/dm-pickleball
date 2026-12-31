import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('family gallery requests the family photos endpoint exactly once',()=>{
const s=readFileSync(new URL('../public/asia2027live.js',import.meta.url),'utf8');
assert.ok(s.includes("'/api/locations?action=asia-family-'+action"));
assert.ok(s.includes("await api('photos')"));
assert.ok(!s.includes("await api('asia-photos')"));
});
