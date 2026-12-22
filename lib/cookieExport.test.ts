import { describe, expect, it } from 'vitest';
import { serializeCookies } from './cookieExport';
import { parseCookieImport } from './cookieImport';

const cookies = [
  {
    name: 'Cookie',
    value: 'text',
    domain: '.example.com',
    path: '/',
    secure: false,
    httpOnly: false,
    sameSite: 'lax' as const,
    hostOnly: false,
    session: true,
    key: 'a',
  },
  {
    name: 'auth',
    value: 'token',
    domain: 'example.com',
    path: '/admin',
    secure: true,
    httpOnly: true,
    sameSite: 'strict' as const,
    hostOnly: true,
    session: false,
    expirationDate: 1735689600,
    key: 'b',
  },
];

describe('serializeCookies', () => {
  it('exports Header String', () => {
    expect(serializeCookies(cookies, 'headerString')).toBe('Cookie=text; auth=token');
  });

  it('exports JSON with full fields', () => {
    const json = JSON.parse(serializeCookies(cookies, 'json'));
    expect(json).toHaveLength(2);
    expect(json[0]).toMatchObject({ name: 'Cookie', value: 'text', domain: '.example.com' });
    expect(json[1]).toMatchObject({ name: 'auth', hostOnly: true, expirationDate: 1735689600 });
  });

  it('exports Netscape with hostOnly/secure/expiration flags', () => {
    const lines = serializeCookies(cookies, 'netscape').split('\n');
    expect(lines[0]).toBe('# Netscape HTTP Cookie File');
    expect(lines[4]).toBe('.example.com\tTRUE\t/\tFALSE\t0\tCookie\ttext');
    expect(lines[5]).toBe('#HttpOnly_example.com\tFALSE\t/admin\tTRUE\t1735689600\tauth\ttoken');
  });

  it('round-trips Netscape export through the importer', () => {
    const parsed = parseCookieImport(serializeCookies(cookies, 'netscape'), 'fallback.com');
    expect(parsed.format).toBe('netscape');
    expect(parsed.cookies).toHaveLength(2);
    expect(parsed.cookies[0]).toMatchObject({
      name: 'Cookie', value: 'text', domain: 'example.com', hostOnly: false, httpOnly: false,
    });
    expect(parsed.cookies[1]).toMatchObject({
      name: 'auth', value: 'token', domain: 'example.com', path: '/admin',
      secure: true, httpOnly: true, hostOnly: true, expirationDate: 1735689600,
    });
  });
});
