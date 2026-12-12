import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveAccountUpload } from '../src/account-deletion.js';

describe('account deletion upload cleanup boundaries', () => {
  it('resolves a valid property-owned UUID photo beneath the upload root', () => {
    expect(resolveAccountUpload('C:/qa/uploads', '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.jpg'))
      .toBe(path.resolve('C:/qa/uploads', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222.jpg'));
  });

  it.each([
    '../secret.jpg',
    '11111111-1111-4111-8111-111111111111/../../secret.jpg',
    'C:\\secret.jpg',
    '11111111-1111-4111-8111-111111111111/not-a-uuid.jpg',
  ])('rejects unsafe upload reference %s', (reference) => {
    expect(() => resolveAccountUpload('C:/qa/uploads', reference)).toThrow('Unsafe account upload reference');
  });
});
