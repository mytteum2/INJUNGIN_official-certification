import { isIP } from 'node:net';

export function normalizeIp(value: string | null | undefined) {
  const ip = value?.trim().toLowerCase();
  if (!ip || isIP(ip) === 0) return null;
  return ip.startsWith('::ffff:') && isIP(ip.slice(7)) === 4 ? ip.slice(7) : ip;
}

export function clientIp(headers: Headers) {
  const headerName = (process.env.CLIENT_IP_HEADER ?? 'x-real-ip').trim().toLowerCase();
  const value = headers.get(headerName);
  const candidate = headerName === 'x-forwarded-for' ? value?.split(',')[0] : value;
  const ip = normalizeIp(candidate);
  if (ip) return ip;

  if (process.env.NODE_ENV !== 'production') {
    const host = headers.get('host')?.trim().toLowerCase();
    if (host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return '127.0.0.1';
    if (host && /^\[::1\](:\d+)?$/.test(host)) return '::1';
  }
  return null;
}
