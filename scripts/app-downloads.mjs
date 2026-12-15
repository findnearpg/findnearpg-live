export function validateStoreSettings(apps) {
  for (const audience of ['renter', 'owner']) {
    const { googlePlayPublished, appStoreId } = apps[audience];
    if (typeof googlePlayPublished !== 'boolean' || typeof appStoreId !== 'string' ||
        (appStoreId && !/^[1-9]\d*$/.test(appStoreId))) {
      throw new Error('Check the store publication settings for ' + audience);
    }
  }
}
