import test from 'node:test';
import assert from 'node:assert/strict';
const source = await (await import('node:fs/promises')).readFile(new URL('../unpaid-products.js', import.meta.url), 'utf8');
const { unpaidProductAmount, unpaidProductsTotal } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('sums product lines only, excluding service fees', () => {
  assert.equal(unpaidProductAmount({
    status: 'confirmee', payment_status: 'en_attente',
    shoes_total: 18000, socks_total: 2000, laces_total: 1000, service_fee: 1500, total: 22500,
  }), 21000);
});

test('paid, refunded and cancelled payments do not contribute', () => {
  for (const payment_status of ['paye', 'a_rembourser', 'rembourse', 'annule']) {
    assert.equal(unpaidProductAmount({ status: 'confirmee', payment_status, shoes_total: 22000 }), 0);
  }
});

test('cancelled or refused orders do not contribute', () => {
  for (const status of ['annulee', 'refusee']) {
    assert.equal(unpaidProductAmount({ status, payment_status: 'en_attente', shoes_total: 22000 }), 0);
  }
});

test('aggregates active unpaid orders without courier collections or subscriptions', () => {
  assert.equal(unpaidProductsTotal([
    { status: 'confirmee', payment_status: 'en_attente', shoes_total: 22000 },
    { status: 'confirmee', payment_status: 'paye', shoes_total: 9000 },
    { status: 'annulee', payment_status: 'en_attente', shoes_total: 5000 },
  ]), 22000);
});

test('missing or invalid product values safely contribute zero', () => {
  assert.equal(unpaidProductAmount({ status: 'confirmee', payment_status: 'en_attente', shoes_total: null, socks_total: 'bad' }), 0);
});
