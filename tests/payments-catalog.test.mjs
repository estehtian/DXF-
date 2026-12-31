import test from 'node:test';
import assert from 'node:assert/strict';
import { BILLING_CATALOG, getBillingProduct } from '../src/payments/catalog.js';

test('catalog exposes only server-owned products with integer IDR prices', () => {
  for (const product of Object.values(BILLING_CATALOG)) {
    assert.equal(product.currency, 'IDR');
    assert.equal(Number.isSafeInteger(product.amount), true);
    assert.ok(product.amount > 0);
  }
});

test('unknown and malformed product codes are rejected', () => {
  assert.equal(getBillingProduct('not-a-product'), null);
  assert.equal(getBillingProduct(null), null);
  assert.equal(getBillingProduct({ amount: 1 }), null);
});

test('GLB export is a separately priced entitlement', () => {
  assert.equal(getBillingProduct('export_glb').format, 'glb');
  assert.equal(getBillingProduct('export_glb').amount, 25000);
});

test('annual plan includes GLB while monthly plan does not', () => {
  assert.deepEqual(getBillingProduct('studio_monthly').formats, ['dxf', 'pdf', 'svg']);
  assert.deepEqual(getBillingProduct('studio_annual').formats, ['dxf', 'pdf', 'svg', 'glb']);
});
