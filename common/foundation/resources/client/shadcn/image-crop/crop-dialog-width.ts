/**
 * Aspect-aware dialog width so square crops avoid dead side margins and wide
 * covers have horizontal room without bloated modal chrome.
 */
export function cropDialogWidthClass(aspect: number = 1): string {
  if (aspect <= 1.15) {
    return 'max-w-[min(calc(100vw-1.5rem),28rem)] sm:max-w-md';
  }
  if (aspect >= 2.5) {
    return 'max-w-[min(calc(100vw-1.5rem),42rem)] sm:max-w-2xl';
  }
  return 'max-w-[min(calc(100vw-1.5rem),36rem)] sm:max-w-xl';
}
