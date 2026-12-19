import { describe, expect, it } from 'vitest';
import { completeAccountDeletionJob } from '../src/account-deletion.js';
import { UnconfiguredPhotoStorage } from '../src/photo-services.js';

describe('account deletion while image storage is unconfigured', () => {
  it('keeps image cleanup pending without touching the database', async () => {
    const storage = new UnconfiguredPhotoStorage();
    expect(storage.configured).toBe(false);
    await expect(completeAccountDeletionJob('11111111-1111-4111-8111-111111111111', storage))
      .resolves.toBe(false);
  });
});
