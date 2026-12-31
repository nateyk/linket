import {expect, type Page, type Route} from '@playwright/test';

/** Prove that a buyer can use a cold route even if unrelated route chunks
 * cannot download. CDP also records speculative modulepreload requests. */
export async function observeColdPublicBuyer(page: Page, unrelated: RegExp) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 120,
    downloadThroughput: 240 * 1024,
    uploadThroughput: 90 * 1024,
  });
  const requested: string[] = [];
  cdp.on('Network.requestWillBeSent', event => {
    const pathname = new URL(event.request.url).pathname;
    if (unrelated.test(pathname)) requested.push(pathname);
  });
  const matches = (url: URL) => unrelated.test(url.pathname);
  const abort = (route: Route) => route.abort();
  await page.route(matches, abort);
  return {
    assertNoUnrelatedRequests: () => expect(requested).toEqual([]),
    async dispose() {
      await page.unroute(matches, abort);
      await cdp.detach();
    },
  };
}
