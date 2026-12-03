const notificationActionPaths =
  /^\/(?:account-settings|admin|agent\/conversations|billing|csv\/download|dashboard|hc|myportal|pricing|users)(?:\/|$)/;

export function notificationActionPath(
  action: string | undefined,
  origin = window.location.origin,
): string | undefined {
  if (!action || !/^(?:\/(?!\/)|https?:\/\/)/i.test(action)) {
    return;
  }

  if (/[\\\s]/.test(action)) {
    return;
  }

  let url: URL;
  try {
    url = new URL(action, origin);
  } catch {
    return;
  }
  if (
    url.origin !== origin ||
    url.username ||
    url.password ||
    !notificationActionPaths.test(url.pathname) ||
    /%(?:2f|5c|25)/i.test(url.pathname)
  ) {
    return;
  }

  return url.pathname + url.search + url.hash;
}

const escapedCharacters: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&apos;': "'",
  '&#039;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&nbsp;': '\u00a0',
};

export function decodeNotificationText(text: string): string {
  return text.replace(
    /&(?:amp|quot|apos|#039|lt|gt|nbsp);/g,
    entity => escapedCharacters[entity],
  );
}
