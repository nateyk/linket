/**
 * Shared text handling for the creator's product description. The
 * description is DATA (creator-authored), never passed through <Trans>.
 */

const DECK_MAX_LENGTH = 240;

export function plainTextDescription(value: string): string {
  const withBreaks = value.replace(
    /<br\b[^>]*>|<\/(?:p|div|li|h[1-6]|blockquote|pre|tr)\s*>/gi,
    '\n$&',
  );
  const text =
    typeof DOMParser !== 'undefined'
      ? (new DOMParser().parseFromString(withBreaks, 'text/html').body
          .textContent ?? '')
      : withBreaks.replace(/<[^>]*>/g, '');

  return text
    .replace(/[\t ]*\r?\n[\t ]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * First-paint deck line under the product H1: the description distilled to
 * at most two sentences and hard-capped at DECK_MAX_LENGTH characters
 * (cut on a word boundary, then ellipsized) so the header stays a header.
 *
 * Degrades gracefully: missing / blank / markup-only descriptions return
 * null so callers render no block at all — never an empty one. A short
 * description that already fits the cap also returns null: the Overview
 * section below renders it in full, so a deck would repeat the lead
 * sentence verbatim and read as filler. Only long descriptions earn a deck,
 * and the truncation (word-boundary cut + ellipsis) keeps it visibly a
 * teaser rather than a duplicate.
 */
export function productDeck(description?: string | null): string | null {
  const text = plainTextDescription(description ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;

  // Short descriptions live in full in the Overview — no deck, no duplicate.
  if (text.length <= DECK_MAX_LENGTH) return null;

  const sentences = (text.match(/[^.!?]+[.!?]*/g) ?? [text])
    .map(sentence => sentence.trim())
    .filter(Boolean);
  if (!sentences.length) return null;

  let deck = sentences[0];
  const second = sentences[1];
  if (second && `${deck} ${second}`.length <= DECK_MAX_LENGTH) {
    deck = `${deck} ${second}`;
  }

  if (deck.length > DECK_MAX_LENGTH) {
    deck = `${truncateOnWordBoundary(deck, DECK_MAX_LENGTH)}…`;
  }

  return deck;
}

function truncateOnWordBoundary(value: string, maxLength: number): string {
  const cut = value.slice(0, maxLength).trimEnd();
  const lastSpace = cut.lastIndexOf(' ');
  return lastSpace > 0 ? cut.slice(0, lastSpace) : cut;
}
