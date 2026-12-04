import { describe, expect, it } from 'vitest';
import { normalizeDomain, parseCookieImport } from './cookieImport';

describe('normalizeDomain', () => {
  it('strips protocol, port, leading dots and lowercases', () => {
    expect(normalizeDomain('https://Example.COM:8443')).toBe('example.com');
    expect(normalizeDomain('.Sub.Example.com')).toBe('sub.example.com');
    expect(normalizeDomain('[::1]:8080')).toBe('::1');
  });
});

describe('parseCookieImport', () => {
  it('parses a raw HTTP request and infers domain from Host', () => {
    const input = [
      'POST /api/login HTTP/1.1',
      'Host: shop.example.com',
      'Cookie: session=abc123; theme=dark; token=a%3Db',
      'User-Agent: test',
      '',
      'a=1',
    ].join('\n');
    const result = parseCookieImport(input, 'fallback.com');
    expect(result.format).toBe('headers');
    expect(result.suggestedDomain).toBe('shop.example.com');
    expect(result.cookies).toHaveLength(3);
    expect(result.cookies[0]).toMatchObject({ name: 'session', value: 'abc123', path: '/', secure: true });
    expect(result.cookies[2].value).toBe('a%3Db');
  });

  it('parses a cURL command including -H Cookie and -b', () => {
    const input =
      `curl 'https://api.example.com/v1/user' \\\n` +
      `  -H 'Cookie: sid=xyz; lang=zh-CN' \\\n` +
      `  -H 'Accept: application/json' \\\n` +
      `  -b 'extra=1'`;
    const result = parseCookieImport(input, 'fallback.com');
    expect(result.format).toBe('curl');
    expect(result.suggestedDomain).toBe('api.example.com');
    expect(result.cookies.map((c) => c.name)).toEqual(['sid', 'lang', 'extra']);
    expect(result.cookies[0].secure).toBe(true);
  });

  it('parses Set-Cookie attributes', () => {
    const input =
      'HTTP/1.1 200 OK\n' +
      'Set-Cookie: auth=token123; Path=/admin; Domain=.example.com; Secure; HttpOnly; SameSite=None; Max-Age=3600';
    const result = parseCookieImport(input, 'fallback.com');
    expect(result.format).toBe('headers');
    expect(result.cookies[0]).toMatchObject({
      name: 'auth',
      value: 'token123',
      path: '/admin',
      domain: 'example.com',
      secure: true,
      httpOnly: true,
      sameSite: 'no_restriction',
    });
    expect(result.cookies[0].expirationDate).toBeGreaterThan(Date.now() / 1000);
  });

  it('parses a plain cookie string', () => {
    const result = parseCookieImport('a=1; b=two=three; quoted="hello"', 'current.test');
    expect(result.format).toBe('cookieString');
    expect(result.cookies).toHaveLength(3);
    expect(result.cookies[1].value).toBe('two=three');
    expect(result.cookies[2].value).toBe('hello');
    expect(result.cookies[0].domain).toBe('current.test');
  });

  it('parses exported JSON and stays backward compatible', () => {
    const json = JSON.stringify([
      { name: 'a', value: '1', domain: '.example.com', path: '/', secure: true, httpOnly: false, sameSite: 'lax', key: 'x' },
    ]);
    const result = parseCookieImport(json, 'fallback.com');
    expect(result.format).toBe('json');
    expect(result.cookies[0]).toMatchObject({ name: 'a', value: '1', domain: 'example.com' });
  });

  it('returns empty for unrelated text', () => {
    const result = parseCookieImport('hello world, no cookies here', 'current.test');
    expect(result.format).toBe('empty');
    expect(result.cookies).toHaveLength(0);
  });
});
