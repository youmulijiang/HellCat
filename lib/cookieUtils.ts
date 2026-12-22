/**
 * Cookie 纯逻辑工具（不依赖浏览器 API，便于单元测试）
 */

export interface CookieIdentity {
  name: string;
  domain: string;
  path: string;
  hostOnly: boolean;
}

/** 构造 browser.cookies API 所需的 url：去前导点、补 path 斜杠 */
export function buildCookieUrl(cookie: {
  domain: string;
  path: string;
  secure: boolean;
}): string {
  const domain = cookie.domain.replace(/^\.+/, '').toLowerCase();
  const path = cookie.path.startsWith('/') ? cookie.path : `/${cookie.path}`;
  return `${cookie.secure ? 'https' : 'http'}://${domain}${path}`;
}

/** 从 domain 是否带前导点推导 hostOnly */
export function deriveHostOnly(cookie: { domain: string; hostOnly?: boolean }): boolean {
  return cookie.hostOnly ?? !cookie.domain.startsWith('.');
}

/** 从 expirationDate 推导 session（undefined / -1 / 0 均为会话 Cookie） */
export function deriveSession(cookie: { expirationDate?: number; session?: boolean }): boolean {
  return cookie.session ?? (!cookie.expirationDate || cookie.expirationDate === -1);
}

/**
 * 判断编辑前后 Cookie 身份是否变化。
 * name / domain / path / hostOnly 是 Cookie 的唯一标识，
 * 任一变化都必须先删除旧 Cookie 再写入新 Cookie，否则会留下重复条目。
 */
export function isCookieIdentityChanged(oldCookie: CookieIdentity, next: Omit<CookieIdentity, 'hostOnly'> & { hostOnly?: boolean }): boolean {
  return (
    oldCookie.name !== next.name ||
    oldCookie.domain !== next.domain ||
    oldCookie.path !== next.path ||
    oldCookie.hostOnly !== deriveHostOnly(next)
  );
}
