/** Only a browser brings a left page back whole (`restored-page.web.ts`): nothing to do on a phone. */
export const reloadRestoredPage = (_stopWriting: () => void) => () => {}
