/**
 * Cleaners for what people type into the name and mobile number fields.
 * They run on every keystroke and paste, so the field only ever holds allowed characters.
 */

/** Letters (ñ and accents included), spaces, and the . - ' found in names like "Ma. Cruz-O'Neil". Drops digits and symbols. */
export const nameOnly = (v) => v.replace(/[^\p{L}\p{M} .'’-]/gu, '').replace(/ {2,}/g, ' ').trimStart();

/** Digits only, at most 11 (09XXXXXXXXX). A pasted +63 9XX… number becomes 09XX…. */
export const mobileOnly = (v) => {
  let d = v.replace(/\D/g, '');
  if (d.startsWith('639')) d = `0${d.slice(2)}`;
  return d.slice(0, 11);
};
