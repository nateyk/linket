const socialHosts = new Set([
  'facebook.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'linkedin.com',
]);

export function isGenericSocialHomepage(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      ['http:', 'https:'].includes(parsed.protocol) &&
      socialHosts.has(parsed.hostname.replace(/^www\./i, '')) &&
      parsed.pathname === '/'
    );
  } catch {
    return false;
  }
}
