/**
 * Cookie 导入解析器
 *
 * 支持从以下输入中自动提取 Cookie：
 * 1. 原始 HTTP 请求（请求行 + 请求头，含 Cookie / Set-Cookie）
 * 2. 仅请求头块（Cookie: a=1; b=2）
 * 3. cURL 命令（curl 'https://...' -H 'Cookie: ...' / -b '...'）
 * 4. 纯 Cookie 字符串（a=1; b=2）
 * 5. 导出的 JSON 数组（保持向后兼容）
 * 6. Netscape HTTP Cookie File（含 #HttpOnly_ 扩展）
 *
 * 本文件为纯函数，不依赖浏览器 API 与路径别名，便于单元测试。
 */

export type CookieSameSite = 'no_restriction' | 'lax' | 'strict' | 'unspecified';

export interface ParsedCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: CookieSameSite;
  expirationDate?: number;
  /** Netscape 格式可还原 hostOnly；其他格式不指定，由调用方决定 */
  hostOnly?: boolean;
}

export type CookieImportFormat = 'json' | 'netscape' | 'curl' | 'headers' | 'cookieString' | 'empty';

export interface CookieImportParseResult {
  cookies: ParsedCookie[];
  /** 从 Host 头 / URL 推断出的域名，作为导入表单的默认值 */
  suggestedDomain: string;
  format: CookieImportFormat;
}

const DEFAULT_SAME_SITE: CookieSameSite = 'lax';

function normalizeSameSite(value: unknown): CookieSameSite {
  const s = typeof value === 'string' ? value.toLowerCase() : '';
  if (s === 'none' || s === 'no_restriction') return 'no_restriction';
  if (s === 'strict') return 'strict';
  if (s === 'unspecified') return 'unspecified';
  return 'lax';
}

/** 规范化域名：去协议、去端口、去前导点、转小写 */
export function normalizeDomain(raw: string): string {
  let d = (raw || '').trim();
  if (!d) return '';
  if (/^https?:\/\//i.test(d)) {
    try {
      d = new URL(d).hostname;
    } catch {
      /* 保留原值继续处理 */
    }
  }
  if (d.startsWith('[')) {
    const end = d.indexOf(']');
    if (end > 0) return d.slice(1, end).toLowerCase();
  }
  d = d.split(':')[0].trim();
  return d.replace(/^\.+/, '').toLowerCase();
}

/** 解析 "a=1; b=2" 形式的键值对 */
function parseCookiePairs(raw: string, base: Partial<ParsedCookie>): ParsedCookie[] {
  const out: ParsedCookie[] = [];
  for (const segment of raw.split(';')) {
    const idx = segment.indexOf('=');
    if (idx <= 0) continue;
    const name = segment.slice(0, idx).trim();
    let value = segment.slice(idx + 1).trim();
    if (!name || /[\s;,]/.test(name)) continue;
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out.push({
      name,
      value,
      domain: base.domain ?? '',
      path: base.path ?? '/',
      secure: base.secure ?? true,
      httpOnly: base.httpOnly ?? false,
      sameSite: base.sameSite ?? DEFAULT_SAME_SITE,
      expirationDate: base.expirationDate,
    });
  }
  return out;
}

/** 解析单行 Set-Cookie（含 Path / Domain / Secure / HttpOnly / SameSite / Expires） */
function parseSetCookieLine(line: string, fallbackDomain: string): ParsedCookie | null {
  const raw = line.trim().replace(/^set-cookie\s*:\s*/i, '');
  const parts = raw.split(';');
  const first = parts.shift();
  if (!first) return null;
  const idx = first.indexOf('=');
  if (idx <= 0) return null;
  const name = first.slice(0, idx).trim();
  const value = first.slice(idx + 1).trim();
  if (!name || /[\s;,]/.test(name)) return null;

  let domain = fallbackDomain;
  let path = '/';
  let secure = false;
  let httpOnly = false;
  let sameSite = DEFAULT_SAME_SITE;
  let expirationDate: number | undefined;

  for (const attribute of parts) {
    const part = attribute.trim();
    const eq = part.indexOf('=');
    const key = (eq >= 0 ? part.slice(0, eq) : part).trim().toLowerCase();
    const val = eq >= 0 ? part.slice(eq + 1).trim() : '';
    switch (key) {
      case 'path':
        if (val) path = val;
        break;
      case 'domain': {
        const normalized = normalizeDomain(val);
        if (normalized) domain = normalized;
        break;
      }
      case 'secure':
        secure = true;
        break;
      case 'httponly':
        httpOnly = true;
        break;
      case 'samesite':
        sameSite = normalizeSameSite(val);
        break;
      case 'expires': {
        const time = Date.parse(val);
        if (!Number.isNaN(time)) expirationDate = Math.floor(time / 1000);
        break;
      }
      case 'max-age': {
        const seconds = Number(val);
        if (Number.isFinite(seconds)) {
          expirationDate = Math.floor(Date.now() / 1000) + seconds;
        }
        break;
      }
      default:
        break;
    }
  }

  return { name, value, domain, path, secure, httpOnly, sameSite, expirationDate };
}

/** 尝试解析导出的 JSON（数组或单个对象） */
function parseJson(text: string, currentDomain: string): CookieImportParseResult | null {
  try {
    const parsed: unknown = JSON.parse(text);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    const cookies: ParsedCookie[] = [];
    let domain = '';
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      if (typeof o.name !== 'string' || !o.name) continue;
      const itemDomain = typeof o.domain === 'string' ? normalizeDomain(o.domain) : '';
      if (itemDomain && !domain) domain = itemDomain;
      cookies.push({
        name: o.name,
        value: typeof o.value === 'string' ? o.value : String(o.value ?? ''),
        domain: itemDomain || currentDomain,
        path: typeof o.path === 'string' && o.path ? o.path : '/',
        secure: typeof o.secure === 'boolean' ? o.secure : true,
        httpOnly: typeof o.httpOnly === 'boolean' ? o.httpOnly : false,
        sameSite: normalizeSameSite(o.sameSite),
        expirationDate: typeof o.expirationDate === 'number' ? o.expirationDate : undefined,
      });
    }
    if (!cookies.length) return null;
    return { cookies, suggestedDomain: domain || currentDomain, format: 'json' };
  } catch {
    return null;
  }
}

/**
 * 解析 Netscape HTTP Cookie File（curl / Cookie-Editor 导出的标准格式）。
 * 字段以 Tab 分隔：domain、includeSubdomains、path、secure、expiration、name、value。
 * `#HttpOnly_` 前缀是 curl 的扩展，用于保留 HttpOnly 标记。
 */
function parseNetscape(text: string, currentDomain: string): CookieImportParseResult | null {
  const cookies: ParsedCookie[] = [];
  let suggestedDomain = '';

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    let httpOnly = false;
    let dataLine = line;
    if (/^#HttpOnly_/i.test(dataLine)) {
      httpOnly = true;
      dataLine = dataLine.replace(/^#HttpOnly_/i, '');
    } else if (dataLine.startsWith('#')) {
      continue;
    }

    const parts = dataLine.split('\t');
    if (parts.length < 7) continue;

    const [domainRaw, subRaw, pathRaw, secureRaw, expiryRaw, nameRaw, valueRaw] = parts;
    const name = nameRaw.trim();
    if (!name) continue;
    const domain = normalizeDomain(domainRaw);
    if (!domain) continue;
    if (!suggestedDomain) suggestedDomain = domain;

    const includeSubdomains = /^TRUE$/i.test(subRaw.trim());
    const expirationSeconds = Number(expiryRaw.trim());
    const expirationDate =
      Number.isFinite(expirationSeconds) && expirationSeconds > 0
        ? Math.floor(expirationSeconds)
        : undefined;

    cookies.push({
      name,
      value: valueRaw ?? '',
      domain,
      path: pathRaw.trim() || '/',
      secure: /^TRUE$/i.test(secureRaw.trim()),
      httpOnly,
      sameSite: 'unspecified',
      expirationDate,
      hostOnly: !includeSubdomains,
    });
  }

  if (!cookies.length) return null;
  return { cookies, suggestedDomain: suggestedDomain || currentDomain, format: 'netscape' };
}

/** 解析 cURL 命令 */
function parseCurl(text: string, currentDomain: string): CookieImportParseResult | null {
  const urlMatch = text.match(/https?:\/\/[^\s'"\\]+/i);
  const domain = urlMatch ? normalizeDomain(urlMatch[0]) : '';
  const secure = urlMatch ? /^https:/i.test(urlMatch[0]) : true;
  const chunks: string[] = [];

  const headerRe = /(?:-H|--header)\s+['"]([^'"]+)['"]/gi;
  let match: RegExpExecArray | null;
  while ((match = headerRe.exec(text))) {
    if (/^cookie\s*:/i.test(match[1].trim())) {
      chunks.push(match[1].replace(/^cookie\s*:\s*/i, ''));
    }
  }

  const cookieArgRe = /(?:-b|--cookie)\s+['"]([^'"]+)['"]/gi;
  while ((match = cookieArgRe.exec(text))) {
    // 无 '=' 的通常是 cookie jar 文件名，忽略
    if (match[1].includes('=')) chunks.push(match[1]);
  }

  const cookies = parseCookiePairs(chunks.join('; '), {
    domain: domain || currentDomain,
    secure,
  });
  if (!cookies.length) return null;
  return { cookies, suggestedDomain: domain || currentDomain, format: 'curl' };
}

/** 解析请求行 / 请求头块（含 Set-Cookie） */
function parseHeaders(text: string, currentDomain: string): CookieImportParseResult | null {
  let domain = '';
  const cookieChunks: string[] = [];
  const setCookies: ParsedCookie[] = [];

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();

    const requestLine = trimmed.match(/^[A-Z]+\s+(https?:\/\/\S+)/);
    if (requestLine && !domain) {
      domain = normalizeDomain(requestLine[1]);
      continue;
    }

    const host = trimmed.match(/^host\s*:\s*(.+)$/i);
    if (host && !domain) {
      domain = normalizeDomain(host[1]);
      continue;
    }

    if (/^set-cookie\s*:/i.test(trimmed)) {
      const cookie = parseSetCookieLine(trimmed, domain || currentDomain);
      if (cookie) setCookies.push(cookie);
      continue;
    }

    const cookie = trimmed.match(/^cookie\s*:\s*(.*)$/i);
    if (cookie) {
      if (cookie[1].trim()) cookieChunks.push(cookie[1].trim());
    }
  }

  if (setCookies.length) {
    return { cookies: setCookies, suggestedDomain: domain || currentDomain, format: 'headers' };
  }
  const cookies = parseCookiePairs(cookieChunks.join('; '), {
    domain: domain || currentDomain,
    secure: true,
  });
  if (!cookies.length) return null;
  return { cookies, suggestedDomain: domain || currentDomain, format: 'headers' };
}

/**
 * 主入口：解析粘贴的文本，返回 Cookie 列表与推断域名。
 * @param input 用户粘贴的原始文本
 * @param currentDomain 当前页面域名，作为无 Host/URL 时的兜底
 */
export function parseCookieImport(input: string, currentDomain: string): CookieImportParseResult {
  const text = (input || '').trim();
  if (!text) return { cookies: [], suggestedDomain: '', format: 'empty' };

  if (text.startsWith('[') || text.startsWith('{')) {
    const result = parseJson(text, currentDomain);
    if (result) return result;
  }

  // Netscape 文件按 Tab 分列，不会与 JSON / cURL / 请求头混淆，优先识别
  const netscapeResult = parseNetscape(text, currentDomain);
  if (netscapeResult) return netscapeResult;

  if (/^curl\s/i.test(text)) {
    const result = parseCurl(text, currentDomain);
    if (result) return result;
  }

  const headerResult = parseHeaders(text, currentDomain);
  if (headerResult) return headerResult;

  const plain = parseCookiePairs(text, { domain: currentDomain, secure: true });
  if (plain.length) return { cookies: plain, suggestedDomain: currentDomain, format: 'cookieString' };

  return { cookies: [], suggestedDomain: '', format: 'empty' };
}
