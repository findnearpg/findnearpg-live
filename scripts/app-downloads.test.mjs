import assert from 'node:assert/strict';
import test from 'node:test';
import { validateStoreSettings } from './app-downloads.mjs';

const renter = { googlePlayPublished: false, appStoreId: '' };
const owner = { googlePlayPublished: true, appStoreId: '123' };

test('store settings support published and upcoming apps', () => {
  validateStoreSettings({ renter, owner });
});

test('invalid publication settings fail the web export', () => {
  assert.throws(() => validateStoreSettings({ renter: { ...renter, googlePlayPublished: 'false' }, owner }), /renter/);
  assert.throws(() => validateStoreSettings({ renter, owner: { ...owner, appStoreId: 'invalid' } }), /owner/);
});
