import { useState, useEffect, useCallback } from 'react';
import type { CookieSameSite } from '@/lib/cookieImport';
import {
  buildCookieUrl,
  deriveHostOnly,
  deriveSession,
  isCookieIdentityChanged,
} from '@/lib/cookieUtils';

type BrowserCookie = {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: string;
  expirationDate?: number;
  hostOnly?: boolean;
  session?: boolean;
};

/** 写入 Cookie 的表单数据（hostOnly / session 可省略，由 hook 推导） */
export type CookieInput = Omit<CookieItem, 'key' | 'hostOnly' | 'session'> & {
  hostOnly?: boolean;
  session?: boolean;
};

export interface CookieItem {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: CookieSameSite;
  expirationDate?: number;
  /** domain 无前导点 = 仅当前主机可见；有前导点 = 父域共享 */
  hostOnly: boolean;
  /** 会话 Cookie（无过期时间） */
  session: boolean;
  /** 用于标识的唯一 key */
  key: string;
}

/** 将浏览器 cookie 转为内部格式 */
const toCookieItem = (c: BrowserCookie): CookieItem => ({
  name: c.name,
  value: c.value,
  domain: c.domain,
  path: c.path,
  secure: c.secure,
  httpOnly: c.httpOnly,
  sameSite: c.sameSite as CookieSameSite,
  expirationDate: c.expirationDate,
  hostOnly: deriveHostOnly(c),
  session: deriveSession(c),
  key: `${c.domain}|${c.path}|${c.name}`,
});


/** 批量导入结果 */
export interface CookieImportResult {
  succeeded: number;
  failed: string[];
}

export function useCookies() {
  const [cookies, setCookies] = useState<CookieItem[]>([]);
  const [currentUrl, setCurrentUrl] = useState('');
  const [currentDomain, setCurrentDomain] = useState('');
  const [loading, setLoading] = useState(false);

  /** 获取当前标签页信息 */
  const getCurrentTab = useCallback(async () => {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    return tabs[0];
  }, []);

  /** 加载当前域名的所有 cookie */
  const loadCookies = useCallback(async () => {
    setLoading(true);
    try {
      const tab = await getCurrentTab();
      if (!tab?.url) return;

      const url = new URL(tab.url);
      setCurrentUrl(tab.url);
      setCurrentDomain(url.hostname);

      const allCookies = await browser.cookies.getAll({ url: tab.url });
      setCookies(allCookies.map(toCookieItem));
    } catch (err) {
      console.error('加载Cookie失败:', err);
    } finally {
      setLoading(false);
    }
  }, [getCurrentTab]);

  /** 删除单个 cookie（不刷新列表，供批量操作复用） */
  const removeCookieRaw = useCallback(async (cookie: Pick<CookieItem, 'domain' | 'path' | 'secure' | 'name'>) => {
    await browser.cookies.remove({ url: buildCookieUrl(cookie), name: cookie.name });
  }, []);

  /** 删除单个 cookie 并刷新列表 */
  const removeCookie = useCallback(async (cookie: CookieItem) => {
    await removeCookieRaw(cookie);
    await loadCookies();
  }, [removeCookieRaw, loadCookies]);

  /** 删除所有 cookie（批量删除后只刷新一次列表） */
  const removeAllCookies = useCallback(async () => {
    await Promise.allSettled(cookies.map((c) => removeCookieRaw(c)));
    await loadCookies();
  }, [cookies, removeCookieRaw, loadCookies]);

  /**
   * 写入 cookie（不刷新列表）
   * hostOnly=true 时不传 domain 参数，让 Chrome 按 url 创建仅主机可见的 cookie；
   * hostOnly=false 时显式传带点的 domain，创建父域共享 cookie。
   * session=true 时不传 expirationDate，创建会话 cookie。
   */
  const setCookieRaw = useCallback(async (cookie: CookieInput) => {
    const hostOnly = deriveHostOnly(cookie);
    const session = deriveSession(cookie);
    const details: Parameters<typeof browser.cookies.set>[0] = {
      url: buildCookieUrl(cookie),
      name: cookie.name,
      value: cookie.value,
      path: cookie.path.startsWith('/') ? cookie.path : `/${cookie.path}`,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
    };
    if (!hostOnly) {
      details.domain = cookie.domain.startsWith('.') ? cookie.domain : `.${cookie.domain}`;
    }
    if (!session && cookie.expirationDate) {
      details.expirationDate = cookie.expirationDate;
    }
    await browser.cookies.set(details);
  }, []);

  /**
   * 编辑 cookie：name / domain / path / hostOnly 是 cookie 身份的一部分，
   * 变化时必须先删除旧 cookie 再写入新 cookie，否则会留下重复条目。
   * 写入失败时尝试恢复旧 cookie。
   */
  const updateCookie = useCallback(async (oldCookie: CookieItem, next: CookieInput) => {
    const identityChanged = isCookieIdentityChanged(oldCookie, next);

    if (identityChanged) {
      await removeCookieRaw(oldCookie);
      try {
        await setCookieRaw(next);
      } catch (err) {
        try {
          await setCookieRaw(oldCookie);
        } catch {
          /* 回滚失败不覆盖原始错误 */
        }
        throw err;
      }
    } else {
      await setCookieRaw(next);
    }
    await loadCookies();
  }, [removeCookieRaw, setCookieRaw, loadCookies]);

  /** 添加或更新 cookie 并刷新列表 */
  const setCookie = useCallback(async (cookie: CookieInput) => {
    await setCookieRaw(cookie);
    await loadCookies();
  }, [setCookieRaw, loadCookies]);

  /** 导出所有 cookie 为 JSON 字符串 */
  const exportCookies = useCallback(() => {
    return JSON.stringify(cookies, null, 2);
  }, [cookies]);

  /** 批量写入 cookie 并刷新一次列表，返回成功数与失败项名称 */
  const importCookieItems = useCallback(async (items: CookieInput[]): Promise<CookieImportResult> => {
    const failed: string[] = [];
    let succeeded = 0;
    for (const item of items) {
      try {
        await setCookieRaw(item);
        succeeded += 1;
      } catch (err) {
        console.error('导入 Cookie 失败:', item.name, err);
        failed.push(item.name);
      }
    }
    await loadCookies();
    return { succeeded, failed };
  }, [setCookieRaw, loadCookies]);

  /** 导入 cookie (JSON 字符串)，校验失败时抛出异常，批量写入后只刷新一次列表 */
  const importCookies = useCallback(async (json: string): Promise<CookieImportResult> => {
    const items: unknown = JSON.parse(json);
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('invalid_cookie_json');
    }
    for (const item of items) {
      if (!item || typeof item !== 'object' || typeof (item as { name?: unknown }).name !== 'string') {
        throw new Error('invalid_cookie_json');
      }
    }
    return importCookieItems(items as CookieInput[]);
  }, [importCookieItems]);

  useEffect(() => {
    void loadCookies();
    // Popup 打开期间切换标签页时自动刷新，使列表跟随当前活动 tab
    const handleActivated = () => { void loadCookies(); };
    browser.tabs.onActivated.addListener(handleActivated);
    return () => {
      browser.tabs.onActivated.removeListener(handleActivated);
    };
  }, [loadCookies]);

  return {
    cookies,
    currentUrl,
    currentDomain,
    loading,
    loadCookies,
    removeCookie,
    removeAllCookies,
    setCookie,
    updateCookie,
    exportCookies,
    importCookieItems,
    importCookies,
  };
}
