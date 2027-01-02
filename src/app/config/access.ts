/**
 * The password every account starts with, given in the README. It is public on purpose: it lets
 * people see the login flow and protects nothing.
 */
export const SHARED_PASSWORD = 'RaglanOMS';

export const MIN_PASSWORD_LENGTH = 8;

/** New accounts must use a company address. */
export const EMAIL_DOMAIN = '@raglan.example';

export const LOCATIONS = ['Head office', 'Warehouse', 'Territory A', 'Territory B'] as const;
