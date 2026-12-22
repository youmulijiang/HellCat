/**
 * Fingerprint Detector - 注入到页面 main world 的脚本
 * 采集独立世界无法读取的 window 全局变量、DOM 选择器、class 与 CSS 变量，
 * 通过 postMessage 回传给 info-collect content script。
 */
export default defineUnlistedScript(() => {
  interface ProbeTargets {
    globals?: string[];
    selectors?: string[];
    cssVariables?: string[];
  }

  /** 支持点号路径的全局变量检测 */
  function hasGlobal(path: string): boolean {
    try {
      const parts = path.split('.');
      let current: unknown = window;
      for (const part of parts) {
        if (current == null || typeof current !== 'object' || !(part in current)) return false;
        current = (current as Record<string, unknown>)[part];
      }
      return current !== undefined;
    } catch {
      return false;
    }
  }

  function collect(targets: ProbeTargets) {
    const resourceUrls = new Set<string>();

    document.querySelectorAll('script[src]').forEach((el) => {
      const src = (el as HTMLScriptElement).src;
      if (src) resourceUrls.add(src);
    });
    document.querySelectorAll('link[rel~="stylesheet"]').forEach((el) => {
      const href = (el as HTMLLinkElement).href;
      if (href) resourceUrls.add(href);
    });
    try {
      performance.getEntriesByType('resource').forEach((entry) => {
        const name = (entry as PerformanceResourceTiming).name;
        if (name) resourceUrls.add(name);
      });
    } catch {
      /* 某些页面禁用 resource timing */
    }
    document.querySelectorAll('img[src]').forEach((el) => {
      const src = (el as HTMLImageElement).src;
      if (src) resourceUrls.add(src);
    });

    const globals = (targets.globals ?? []).filter(hasGlobal);

    const selectors = (targets.selectors ?? []).filter((selector) => {
      try {
        return Boolean(document.querySelector(selector));
      } catch {
        return false;
      }
    });

    const classes = new Set<string>();
    const elements = document.querySelectorAll('[class]');
    const limit = Math.min(elements.length, 1500);
    for (let i = 0; i < limit; i += 1) {
      elements[i].classList.forEach((name) => classes.add(name));
    }

    const cssVariables = new Set<string>();
    try {
      for (const root of [document.documentElement, document.body]) {
        if (!root) continue;
        const style = getComputedStyle(root);
        for (let i = 0; i < style.length; i += 1) {
          const name = style.item(i);
          if (name?.startsWith('--')) cssVariables.add(name);
        }
      }
    } catch {
      /* getComputedStyle 可能抛错 */
    }
    const cssTargets = targets.cssVariables ?? [];
    const filteredCssVariables = [...cssVariables]
      .filter((name) => cssTargets.some((target) => name === target || name.startsWith(target)))
      .slice(0, 500);

    const metaGenerator =
      document.querySelector('meta[name="generator"]')?.getAttribute('content') ?? '';

    return {
      resourceUrls: [...resourceUrls].slice(0, 500),
      globals,
      selectors,
      classes: [...classes].slice(0, 1500),
      cssVariables: filteredCssVariables,
      metaGenerator,
      title: document.title,
    };
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data?.type !== 'HELLCAT_FINGERPRINT_PROBE_REQUEST') return;
    try {
      const data = collect(event.data.targets ?? {});
      window.postMessage({ type: 'HELLCAT_FINGERPRINT_PROBE_RESULT', data }, '*');
    } catch (error) {
      window.postMessage({ type: 'HELLCAT_FINGERPRINT_PROBE_ERROR', error: String(error) }, '*');
    }
  });
});
