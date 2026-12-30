// The words from "Definitions" in login.mdx, in that order. Rich.astro labels them, and a folded Action.astro lists them.
export const words = ['Visitor', 'User', 'Customer', 'Staff', 'Educator', 'Hash', 'Cookie', 'Session'];
/** Splits a line into plain text (even places) and `code`, ⇒ or one of the words (odd places). */
export const split = (text: string) => text.split(new RegExp(`(\`[^\`]+\`|⇒|\\b(?:${words.join('|')})s?\\b)`, 'i'));
