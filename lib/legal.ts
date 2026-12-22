// Legal details for the Terms, Privacy page, footer and agreement records (Cleary suite legal
// baseline, docs/CLEARY_SUITE.md in Cleary Trading). Bump TERMS_VERSION when the Terms change
// materially; people confirm again at their next sign-in.
export const TERMS_VERSION = '2026-12-22';
export const TERMS_UPDATED = 'December 22, 2026';
// The Privacy Policy's own date. Privacy-only changes update this, not the Terms version.
export const PRIVACY_UPDATED = 'December 22, 2026';
export const LEGAL_OWNER = 'Bradley Cleary';
export const BRAND = 'Cleary Health';
export const LEGAL_NAME = `${LEGAL_OWNER}, doing business as ${BRAND}`;
// Public address for privacy requests. Set CONTACT_EMAIL in Vercel; pages fall back to "the administrator".
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL?.trim() || '';
export const GOVERNING_STATE = 'North Carolina';
export const COPYRIGHT_START = 2026;
export const FOOTER_LINE = 'Not medical advice. In an emergency, call 911.';
