/**
 * 技术栈指纹识别规则
 * 移植自 SnowEyes v0.3.0 的 scanner.fingerprint.js / background.js：
 * - FINGER_PATTERNS：页面内容指纹（Webpack / Django / CDN 等）
 * - SERVER_HEADER_PATTERNS：响应头指纹（服务器 / 框架 / WAF / 操作系统等）
 * - COOKIE_FINGERPRINTS：Cookie 名称指纹（PHP / ASP.NET / Java）
 * 原实现版权归 SnowEyes 作者所有，本项目仅用于安全测试辅助。
 */
import type { FingerprintItem } from '@/types/info-collect';

/** 指纹类型中文标签（SnowEyes DESCRIPTIONS） */
export const FINGER_TYPE_LABELS: Record<string, string> = {
  framework: '框架',
  technology: '语言/技术',
  security: '安全应用/策略',
  server: '服务器',
  os: '操作系统',
  app: '应用',
  env: '环境',
  port: '端口',
  version: '版本',
  builder: '构建工具',
  appType: '应用类型',
  time: '时间',
  component: '组件',
  panel: '面板',
};

/** 页面内容指纹规则（SnowEyes PATTERNS.FINGER） */
export const FINGER_PATTERNS: Array<{
  class: string;
  name: string;
  pattern: RegExp;
  description: string;
  type: string;
  extType?: string;
  extName?: string;
}> = [
  {
    class: 'Webpack',
    name: 'Webpack页面特征',
    pattern: /(?:webpackJsonp|__webpack_require__|webpack-dev-server)/i,
    description: '构建工具，用于前端资源打包',
    type: 'builder',
  },
  {
    class: 'Webpack',
    name: 'Webpack文件特征',
    pattern: /(?:chunk|main|app|vendor|common)s?(?:[-.][a-f0-9]{8,20})+.(?:css|js)/i,
    description: '构建工具，用于前端资源打包',
    type: 'builder',
  },
  {
    class: 'VisualStudio',
    name: 'Visual Studio页面特征',
    pattern: /visual\sstudio/i,
    description: '开发工具，用于网页开发',
    type: 'builder',
  },
  {
    class: 'Cloudflare CDN',
    name: '页面特征',
    pattern: /cdnjs\.cloudflare\.com/i,
    description: '服务，用于网页加速',
    type: 'technology',
  },
  {
    class: 'jsDelivr CDN',
    name: '页面特征',
    pattern: /cdn\.jsdelivr\.net/i,
    description: '服务，用于网页加速',
    type: 'technology',
  },
  {
    class: 'Django',
    name: '页面特征',
    pattern: /csrfmiddlewaretoken/i,
    description: '框架',
    type: 'framework',
    extType: 'technology',
    extName: 'Python',
  },
];

/** 响应头指纹规则（SnowEyes HEADERS） */
export const SERVER_HEADER_PATTERNS: Array<{
  type: string;
  name: string;
  pattern: RegExp;
  header: string;
  value?: string;
  extType?: string;
  extName?: string;
}> = [
  { type: 'server', name: 'Apache', pattern: /apache\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'server', name: 'Apache Tomcat', pattern: /apache-(coyote)\/?([\d\.]+)?/i, header: 'server', value: 'component,version', extType: 'technology', extName: 'Java' },
  { type: 'server', name: 'Nginx', pattern: /nginx\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'server', name: 'IIS', pattern: /microsoft-iis\/?([\d\.]+)?/i, header: 'server', value: 'version', extType: 'os', extName: 'Windows' },
  { type: 'server', name: 'Jetty', pattern: /jetty\s?\/?\(?([0-9a-zA-Z.-]*)\)?/i, header: 'server', value: 'version', extType: 'technology', extName: 'Java' },
  { type: 'server', name: 'Resin', pattern: /resin\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'server', name: 'Cloudflare', pattern: /cloudflare\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'server', name: 'Varnish', pattern: /varnish\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'server', name: 'OpenResty', pattern: /openresty\/?([\d\.]+)?/i, header: 'server', value: 'version', extType: 'server', extName: 'Nginx' },
  { type: 'server', name: 'Tengine', pattern: /tengine\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'server', name: 'BWS', pattern: /bws\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'server', name: 'Zeus', pattern: /zeus\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'server', name: 'Server', pattern: /waf|server\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'component', name: 'OpenSSL', pattern: /openssl\s?\/?\(?([0-9a-zA-Z.-]*)\)?/i, header: 'server', value: 'version' },
  { type: 'component', name: 'Mod_wsgi', pattern: /mod_wsgi+\s?\/?\(?([0-9a-zA-Z.-]*)\)?/i, header: 'server', value: 'version' },
  { type: 'component', name: 'Mod_fcgid', pattern: /mod_fcgid+\s?\/?\(?([0-9a-zA-Z.-]*)\)?/i, header: 'server', value: 'version' },
  { type: 'component', name: 'Mod_log_rotate', pattern: /mod_log_rotate+\s?\/?\(?([0-9a-zA-Z.-]*)\)?/i, header: 'server', value: 'version' },
  { type: 'os', name: 'Windows', pattern: /win64|win32|win10|win7|win8|win11/i, header: 'server' },
  { type: 'os', name: 'Ubuntu', pattern: /ubuntu/i, header: 'server' },
  { type: 'os', name: 'Unix', pattern: /unix/i, header: 'server' },
  { type: 'framework', name: 'Spring', pattern: /([a-zA-Z0-9\.\-]+):([a-zA-Z0-9\-]+):(\d+)/i, header: 'x-application-context', value: 'app,env,port', extType: 'technology', extName: 'Java' },
  { type: 'framework', name: 'JFinal', pattern: /jfinal\s?\/?([\d\.]+)?/i, header: 'server', value: 'version', extType: 'technology', extName: 'Java' },
  { type: 'framework', name: 'ASP.NET', pattern: /[0-9.]+/i, header: 'x-aspnet-version', value: 'version' },
  { type: 'framework', name: 'ASP.NET', pattern: /asp\.net/i, header: 'x-powered-by' },
  { type: 'framework', name: 'ASP.NET MVC', pattern: /[0-9.]+/i, header: 'x-aspnetmvc-version', value: 'version' },
  { type: 'framework', name: 'Express', pattern: /express/i, header: 'x-powered-by', extType: 'technology', extName: 'Node.js' },
  { type: 'technology', name: 'PHP', pattern: /php\/?([\d\.]+)?/i, header: 'x-powered-by', value: 'version' },
  { type: 'technology', name: 'PHP', pattern: /PHPSESSID/i, header: 'set-cookie', value: 'version' },
  { type: 'technology', name: 'Java', pattern: /java/i, header: 'x-powered-by' },
  { type: 'technology', name: 'Java', pattern: /JSESSIONID|jeesite/i, header: 'set-cookie' },
  { type: 'technology', name: 'Python', pattern: /python\/?([\d\.]+)?/i, header: 'server', value: 'version' },
  { type: 'security', name: '安全狗', pattern: /^waf\/?([\d\.]+)?$/i, header: 'x-powered-by', value: 'version' },
  { type: 'security', name: 'Janusec', pattern: /janusec/i, header: 'x-powered-by' },
  { type: 'security', name: '360', pattern: /([a-zA-Z0-9\-\.]+)\s([0-9.]+)\s([A-Za-z0-9]+)$/i, header: 'x-safe-firewall', value: 'app,version,appType' },
  { type: 'security', name: 'HSTS', pattern: /max-age=(\d+)/i, header: 'strict-transport-security', value: 'time' },
  { type: 'panel', name: 'Plesk', pattern: /plesk/i, header: 'x-powered-by' },
];

/** Cookie 名称指纹（SnowEyes COOKIES） */
export const COOKIE_FINGERPRINTS: Array<{ type: string; name: string; match: RegExp }> = [
  { type: 'technology', name: 'PHP', match: /PHPSESSID/i },
  { type: 'framework', name: 'ASP.NET', match: /ASP\.NET_SessionId|ASPSESSIONID/i },
  { type: 'technology', name: 'Java', match: /JSESSIONID|jeesite/i },
];

function typeLabel(type: string): string {
  return FINGER_TYPE_LABELS[type] ?? type;
}

/** 从页面/JS 内容中识别前端指纹 */
export function matchFingerprintsInContent(content: string, source: string): FingerprintItem[] {
  const found: FingerprintItem[] = [];
  const seen = new Set<string>();
  for (const rule of FINGER_PATTERNS) {
    if (seen.has(rule.name)) continue;
    if (!rule.pattern.test(content)) continue;
    seen.add(rule.name);
    found.push({
      name: rule.name,
      type: rule.type,
      detail: '',
      source,
      description: rule.description,
    });
    if (rule.extName) {
      found.push({
        name: rule.extName,
        type: rule.extType ?? 'technology',
        detail: '',
        source,
        description: `通过${rule.name}推断使用 ${rule.extName}`,
      });
    }
  }
  return found;
}

/**
 * 从响应头识别服务端指纹
 * @param headers 小写响应头名到值的映射
 */
export function identifyFromHeaders(headers: Record<string, string>): FingerprintItem[] {
  const found: FingerprintItem[] = [];
  const seen = new Set<string>();

  const add = (item: FingerprintItem) => {
    const key = `${item.type}:${item.name}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push(item);
  };

  for (const rule of SERVER_HEADER_PATTERNS) {
    const headerValue = headers[rule.header.toLowerCase()];
    if (!headerValue) continue;
    const matched = headerValue.match(rule.pattern);
    if (!matched) continue;
    const key = `${rule.type}:${rule.name}`;
    if (seen.has(key)) continue;

    const detailParts: string[] = [];
    if (rule.value && matched.length > 1) {
      const fields = rule.value.split(',');
      fields.forEach((field, index) => {
        const value = matched[index + 1];
        if (value) detailParts.push(`${typeLabel(field)}: ${value}`);
      });
    } else if (rule.value && matched[1]) {
      detailParts.push(`${typeLabel(rule.value)}: ${matched[1]}`);
    }

    add({
      name: rule.name,
      type: rule.type,
      detail: detailParts.join('; '),
      source: rule.header,
      description: `通过 ${rule.header} 识别到网站使用 ${rule.name}（${typeLabel(rule.type)}）`,
    });

    if (rule.extName) {
      add({
        name: rule.extName,
        type: rule.extType ?? 'technology',
        detail: '',
        source: rule.header,
        description: `通过 ${rule.name} 推断使用 ${rule.extName}`,
      });
    }
  }

  return found;
}

/** 从 Cookie 名称识别服务端技术 */
export function identifyFromCookies(cookieNames: string[]): FingerprintItem[] {
  const found: FingerprintItem[] = [];
  const seen = new Set<string>();
  for (const rule of COOKIE_FINGERPRINTS) {
    if (seen.has(`${rule.type}:${rule.name}`)) continue;
    const hit = cookieNames.find((name) => rule.match.test(name));
    if (!hit) continue;
    seen.add(`${rule.type}:${rule.name}`);
    found.push({
      name: rule.name,
      type: rule.type,
      detail: '',
      source: `Cookie: ${hit}`,
      description: `通过 Cookie 识别到网站使用 ${rule.name}（${typeLabel(rule.type)}）`,
    });
  }
  return found;
}
