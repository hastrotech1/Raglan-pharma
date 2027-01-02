/**
 * The password every account starts with, given in the README. It is public on purpose: it lets
 * people see the login flow and protects nothing.
 */
export const SHARED_PASSWORD = 'RaglanOMS';

export const MIN_PASSWORD_LENGTH = 8;

/** On built-in data, new accounts must use this fictional company's address. With Appwrite, any address will do. */
export const EMAIL_DOMAIN = '@raglan.example';

/** Addresses ending in .example never have an inbox, by internet standard (RFC 2606). */
export const hasInbox = (email: string) => !email.trim().toLowerCase().endsWith('.example');

export const LOCATIONS = ['Head office', 'Warehouse', 'Territory A', 'Territory B'] as const;

/** A domain such as `company.com`, without the @. */
export const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** Null allows every domain. Checks the whole domain, so `company.com` does not let in `fake-company.com`. */
export const isAllowedAddress = (email: string, domain: string | null) => domain === null || email.trim().toLowerCase().endsWith(`@${domain}`);
