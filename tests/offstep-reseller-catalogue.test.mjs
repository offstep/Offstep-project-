import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [catalogue, migration, cart] = await Promise.all([
  readFile(new URL('../availability.js', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/202612290001_offstep_reseller_catalogue.sql', import.meta.url), 'utf8'),
  readFile(new URL('../customer-app.js', import.meta.url), 'utf8'),
]);

test('catalogue RPC never serializes inventory variants, sizes or quantities', () => {
  assert.match(migration, /'colors'/);
  assert.doesNotMatch(migration, /'qty'\s*,|'size'\s*,|'variant_id'\s*,|'stock_qty'\s*,/i);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.offstep_public_catalogue\(\) TO anon/);
});

test('reseller catalogue only maps public product fields and photos', () => {
  assert.match(catalogue, /price_fcfa/);
  assert.match(catalogue, /colors:/);
  assert.match(catalogue, /photos:/);
  assert.doesNotMatch(catalogue, /data\.variants|v\.qty|v\.size|Disponible|Épuisé|Stock limité/);
});

test('requested sizes are a fixed commercial input, not inventory-derived', () => {
  assert.match(catalogue, /Array\.from\(\{ length: 11 \}, \(_, i\) => i \+ 36\)/);
  assert.match(catalogue, /requestedSize/);
  assert.doesNotMatch(catalogue, /variantsFor|variantId/);
});

test('basket and checkout guard do not disclose availability', () => {
  assert.match(cart, /Pointure souhaitée/);
  assert.match(cart, /Finalisation en préparation/);
  assert.doesNotMatch(cart, /disponible\(s\)|Stock insuffisant|variant\?\.qty/);
});
