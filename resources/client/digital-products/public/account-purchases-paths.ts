export const accountPurchasesPath = '/account/purchases';
const purchaseReturnKey = 'linket.account-purchases.return';
const purchasePath = /^\/account\/purchases(?:\/(?:courses\/\d+(?:\/lessons\/\d+)?|downloads\/[^/?#]+|audio\/[^/?#]+|orders\/[0-9a-fA-F-]+\/receipt))?\/?$/;

export function isAccountPurchasesPath(pathname: string) {
  return purchasePath.test(pathname);
}

export function safePurchaseReturn(value: string | null | undefined) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  try {
    const url = new URL(value, 'https://link.et');
    if (url.origin !== 'https://link.et' || !isAccountPurchasesPath(url.pathname)) {
      return null;
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

export function isPurchaseReceiptPath(value: string) {
  const safe = safePurchaseReturn(value);
  return !!safe && /\/orders\/[0-9a-fA-F-]+\/receipt(?:[?#]|$)/.test(safe);
}

export function rememberPurchaseReturn(value: string) {
  const target = safePurchaseReturn(value);
  if (!target) return;
  try {
    sessionStorage.setItem(purchaseReturnKey, target);
  } catch {
    // Normal sign-in remains available if storage is disabled.
  }
}

export function purchaseLoginLocation(target: string) {
  const safe = safePurchaseReturn(target);
  return safe ? '/login?' + new URLSearchParams({return_to: safe}).toString() : '/login';
}

export function readPurchaseReturn() {
  // Direct document loads and storage-restricted browsers can use the safe
  // query fallback. Unrelated routes cannot inject a stored redirect.
  if (typeof window !== 'undefined' && ['/login', '/register', '/verify-email'].includes(window.location.pathname)) {
    const direct = safePurchaseReturn(new URLSearchParams(window.location.search).get('return_to'));
    if (direct) return direct;
  }
  try {
    return safePurchaseReturn(sessionStorage.getItem(purchaseReturnKey));
  } catch {
    return null;
  }
}

export function clearPurchaseReturn() {
  try {
    sessionStorage.removeItem(purchaseReturnKey);
  } catch {
    // Storage may be unavailable.
  }
}

export function legacyPurchaseDestination(url: URL) {
  if (url.searchParams.get('recovery') === '1') return null;
  const section = url.searchParams.get('section');
  if (
    (url.pathname === '/myportal' || url.pathname === '/myportal/') &&
    (section === 'following' || section === 'settings')
  ) {
    return null;
  }
  const suffix = url.pathname.replace(/^\/myportal\/?/, '');
  return accountPurchasesPath +
    (suffix && suffix !== 'purchases' ? '/' + suffix : '') +
    url.search;
}

export function purchaseApiBase(account: boolean) {
  return account ? '/api/v1/account/purchases' : '/api/v1/public/my-portal';
}

export function purchaseActionBase(account: boolean) {
  return account ? purchaseApiBase(true) : purchaseApiBase(false) + '/purchases';
}

export function isAccountPurchaseSurface() {
  return typeof window !== 'undefined' && isAccountPurchasesPath(window.location.pathname);
}

/** Internal links from the legacy recovery shell stay in that explicit scope. */
export function purchasePageHref(legacyPath: string) {
  const url = new URL(legacyPath, 'https://link.et');
  if (isAccountPurchaseSurface()) {
    return legacyPurchaseDestination(url) ?? legacyPath;
  }
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('recovery') === '1') {
    url.searchParams.set('recovery', '1');
    return url.pathname + url.search + url.hash;
  }
  return legacyPath;
}
