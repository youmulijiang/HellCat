import { useState, useEffect, useCallback } from 'react';

type BrowserCookie = {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: string;
  expirationDate?: number;
};

export interface CookieItem {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: 'no_restriction' | 'lax' | 'strict' | 'unspecified';
  expirationDate?: number;
  /** 用于标识的唯一key */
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
  sameSite: c.sameSite as CookieItem['sameSite'],
  expirationDate: c.expirationDate,
  key: `${c.domain}|${c.path}|${c.name}`,
});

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
  const removeCookieRaw = useCallback(async (cookie: CookieItem) => {
    const protocol = cookie.secure ? 'https' : 'http';
    const domain = cookie.domain.startsWith('.') ? cookie.domain.slice(1) : cookie.domain;
    const url = `${protocol}://${domain}${cookie.path}`;
    await browser.cookies.remove({ url, name: cookie.name });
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

  /** 添加或更新 cookie（不刷新列表，供批量操作复用） */
  const setCookieRaw = useCallback(async (cookie: Omit<CookieItem, 'key'>) => {
    const protocol = cookie.secure ? 'https' : 'http';
    const domain = cookie.domain.startsWith('.') ? cookie.domain.slice(1) : cookie.domain;
    const path = cookie.path.startsWith('/') ? cookie.path : `/${cookie.path}`;
    const url = `${protocol}://${domain}${path}`;

    await browser.cookies.set({
      url,
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
      expirationDate: cookie.expirationDate,
    });
  }, []);

  /** 添加或更新 cookie 并刷新列表 */
  const setCookie = useCallback(async (cookie: Omit<CookieItem, 'key'>) => {
    await setCookieRaw(cookie);
    await loadCookies();
  }, [setCookieRaw, loadCookies]);

  /** 导出所有 cookie 为 JSON 字符串 */
  const exportCookies = useCallback(() => {
    return JSON.stringify(cookies, null, 2);
  }, [cookies]);

  /** 批量写入 cookie 并刷新一次列表，返回成功写入的数量 */
  const importCookieItems = useCallback(async (items: Omit<CookieItem, 'key'>[]) => {
    let succeeded = 0;
    for (const item of items) {
      try {
        await setCookieRaw(item);
        succeeded += 1;
      } catch (err) {
        console.error('导入 Cookie 失败:', item.name, err);
      }
    }
    await loadCookies();
    return succeeded;
  }, [setCookieRaw, loadCookies]);

  /** 导入 cookie (JSON 字符串)，校验失败时抛出异常，批量写入后只刷新一次列表 */
  const importCookies = useCallback(async (json: string) => {
    const items: unknown = JSON.parse(json);
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('invalid_cookie_json');
    }
    for (const item of items) {
      if (!item || typeof item !== 'object' || typeof (item as { name?: unknown }).name !== 'string') {
        throw new Error('invalid_cookie_json');
      }
    }
    return importCookieItems(items as Omit<CookieItem, 'key'>[]);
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
    exportCookies,
    importCookieItems,
    importCookies,
  };
}

