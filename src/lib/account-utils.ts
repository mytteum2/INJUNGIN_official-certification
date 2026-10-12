export type ContactType = 'email' | 'phone';

export function normalizeContact(type: ContactType, value: string) {
  const trimmed = value.trim();
  return type === 'email' ? trimmed.toLowerCase() : trimmed.replace(/[\s()-]/g, '');
}

export function maskAccountId(value: string) {
  const [local, domain] = value.split('@');
  if (domain) {
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
  }
  if (value.length <= 2) return `${value[0] ?? ''}*`;
  return `${value.slice(0, 2)}${'*'.repeat(Math.max(2, value.length - 2))}`;
}
