import { describe, it, expect } from 'vitest';
import {
  buildCookieUrl,
  deriveHostOnly,
  deriveSession,
  isCookieIdentityChanged,
} from './cookieUtils';

describe('buildCookieUrl', () => {
  it('去掉前导点并补齐 path 斜杠', () => {
    expect(buildCookieUrl({ domain: '.Example.COM', path: 'api', secure: true }))
      .toBe('https://example.com/api');
  });

  it('非 secure 使用 http 协议', () => {
    expect(buildCookieUrl({ domain: 'a.com', path: '/', secure: false }))
      .toBe('http://a.com/');
  });
});

describe('deriveHostOnly', () => {
  it('domain 无前导点 = hostOnly', () => {
    expect(deriveHostOnly({ domain: 'example.com' })).toBe(true);
  });

  it('domain 带前导点 = 父域共享', () => {
    expect(deriveHostOnly({ domain: '.example.com' })).toBe(false);
  });

  it('显式指定优先于推导', () => {
    expect(deriveHostOnly({ domain: '.example.com', hostOnly: true })).toBe(true);
  });
});

describe('deriveSession', () => {
  it('无过期时间 = 会话 Cookie', () => {
    expect(deriveSession({})).toBe(true);
    expect(deriveSession({ expirationDate: 0 })).toBe(true);
  });

  it('Chrome 的 -1 表示会话 Cookie', () => {
    expect(deriveSession({ expirationDate: -1 })).toBe(true);
  });

  it('有过期时间 = 持久 Cookie', () => {
    expect(deriveSession({ expirationDate: 1735689600 })).toBe(false);
  });

  it('显式指定优先于推导', () => {
    expect(deriveSession({ expirationDate: 1735689600, session: true })).toBe(true);
  });
});

describe('isCookieIdentityChanged（编辑 bug 的核心判定）', () => {
  const original = { name: 'token', domain: 'example.com', path: '/', hostOnly: true };

  it('仅修改 value 不算身份变化', () => {
    // value 不在身份字段里，调用方不需要传 value
    expect(isCookieIdentityChanged(original, {
      name: 'token', domain: 'example.com', path: '/', hostOnly: true,
    })).toBe(false);
  });

  it('修改 name 必须删旧写新', () => {
    expect(isCookieIdentityChanged(original, {
      name: 'token2', domain: 'example.com', path: '/', hostOnly: true,
    })).toBe(true);
  });

  it('修改 domain 必须删旧写新', () => {
    expect(isCookieIdentityChanged(original, {
      name: 'token', domain: '.example.com', path: '/',
    })).toBe(true);
  });

  it('修改 path 必须删旧写新', () => {
    expect(isCookieIdentityChanged(original, {
      name: 'token', domain: 'example.com', path: '/api', hostOnly: true,
    })).toBe(true);
  });

  it('hostOnly 切换必须删旧写新', () => {
    expect(isCookieIdentityChanged(original, {
      name: 'token', domain: 'example.com', path: '/', hostOnly: false,
    })).toBe(true);
  });
});
