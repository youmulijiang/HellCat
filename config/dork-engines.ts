/**
 * Dork 搜索引擎注册表
 *
 * 扩展方式：
 *   1. 新增一个 DorkEngine 对象，填入 operators 和 searchUrl
 *   2. push 到 DORK_ENGINES 数组即可自动出现在 UI 中
 *
 * 每个 operator 代表一条 dork 语法规则，UI 会根据它自动渲染输入控件。
 * 不同引擎语法差异通过 separator / negateMode / joinWith / encoding 适配：
 *   - Google/Bing 类：site:value，空格连接，前缀 -
 *   - FOFA：domain="value"，&& 连接，取反 domain!="value"，查询需 base64
 */

// ─── 类型定义 ────────────────────────────────────────

/** 单条 dork 操作符 */
export interface DorkOperator {
  /** 操作符关键字，如 site / inurl */
  keyword: string;
  /** 文案 key（用于 UI 展示） */
  labelKey: string;
  /** 占位提示 key */
  placeholderKey: string;
  /** 值是否需要用引号包裹，默认 false */
  quoted?: boolean;
  /** 该操作符是否支持取反（NOT / -），默认 true */
  negatable?: boolean;
  /** 关键字与值的分隔符，默认 ':'（FOFA 用 '='） */
  separator?: string;
  /** 取反模式：prefix = -keyword:value；operator = keyword!=value（FOFA） */
  negateMode?: 'prefix' | 'operator';
}

/** 搜索引擎定义 */
export interface DorkEngine {
  /** 唯一标识（同时作为 Select option value） */
  id: string;
  /** 显示名称 */
  name: string;
  /** 引擎网格上的短标识（1-3 字符） */
  shortName: string;
  /** 引擎主题色（用于网格图标） */
  color: string;
  /** 引擎图标 URL 或 antd icon 名（可选） */
  icon?: string;
  /** 搜索 URL 模板，`{query}` 会被替换为生成的 dork 字符串 */
  searchUrl: string;
  /** 该引擎支持的 dork 操作符列表 */
  operators: DorkOperator[];
  /** 操作符之间的连接符，默认 ' '（FOFA 用 ' && '） */
  joinWith?: string;
  /** 取反前缀，默认 '-' */
  negativePrefix?: string;
  /** 查询串编码方式：uri（默认）| base64（FOFA 的 qbase64 参数） */
  encoding?: 'uri' | 'base64';
}

/** 常用 Dork 快捷模板：按 keyword 映射到输入值，当前引擎不支持的 keyword 自动忽略 */
export interface DorkTemplate {
  id: string;
  labelKey: string;
  values: Record<string, string>;
  freeText?: string;
}

// ─── 操作符构造助手（复用通用 i18n 文案） ────────────

function op(keyword: string, extra: Partial<DorkOperator> = {}): DorkOperator {
  return {
    keyword,
    labelKey: `popup.dork.operators.common.${keyword}.label`,
    placeholderKey: `popup.dork.operators.common.${keyword}.placeholder`,
    ...extra,
  };
}

/** FOFA 风格操作符：key="value"，用 = 分隔且值带引号 */
function fofaOp(keyword: string): DorkOperator {
  return op(keyword, { separator: '=', quoted: true, negateMode: 'operator' });
}

// ─── 通用搜索引擎 ────────────────────────────────────

const googleEngine: DorkEngine = {
  id: 'google',
  name: 'Google',
  shortName: 'G',
  color: '#4285f4',
  searchUrl: 'https://www.google.com/search?q={query}',
  operators: [
    { keyword: 'site', labelKey: 'popup.dork.operators.google.site.label', placeholderKey: 'popup.dork.operators.google.site.placeholder' },
    { keyword: 'inurl', labelKey: 'popup.dork.operators.google.inurl.label', placeholderKey: 'popup.dork.operators.google.inurl.placeholder' },
    { keyword: 'intitle', labelKey: 'popup.dork.operators.google.intitle.label', placeholderKey: 'popup.dork.operators.google.intitle.placeholder', quoted: true },
    { keyword: 'intext', labelKey: 'popup.dork.operators.google.intext.label', placeholderKey: 'popup.dork.operators.google.intext.placeholder', quoted: true },
    { keyword: 'filetype', labelKey: 'popup.dork.operators.google.filetype.label', placeholderKey: 'popup.dork.operators.google.filetype.placeholder' },
    { keyword: 'ext', labelKey: 'popup.dork.operators.google.ext.label', placeholderKey: 'popup.dork.operators.google.ext.placeholder' },
    { keyword: 'cache', labelKey: 'popup.dork.operators.google.cache.label', placeholderKey: 'popup.dork.operators.google.cache.placeholder' },
    { keyword: 'link', labelKey: 'popup.dork.operators.google.link.label', placeholderKey: 'popup.dork.operators.google.link.placeholder' },
    { keyword: 'related', labelKey: 'popup.dork.operators.google.related.label', placeholderKey: 'popup.dork.operators.google.related.placeholder' },
    { keyword: 'info', labelKey: 'popup.dork.operators.google.info.label', placeholderKey: 'popup.dork.operators.google.info.placeholder' },
  ],
};

const bingEngine: DorkEngine = {
  id: 'bing',
  name: 'Bing',
  shortName: 'B',
  color: '#00809d',
  searchUrl: 'https://www.bing.com/search?q={query}',
  operators: [
    op('site'), op('inurl'), op('intitle', { quoted: true }), op('inbody', { quoted: true }),
    op('filetype'), op('domain'), op('linkdomain'),
  ],
};

const baiduEngine: DorkEngine = {
  id: 'baidu',
  name: '百度',
  shortName: '百',
  color: '#2932e1',
  searchUrl: 'https://www.baidu.com/s?wd={query}',
  operators: [
    op('site'), op('inurl'), op('intitle', { quoted: true }), op('intext', { quoted: true }),
    op('filetype'), op('ext'),
  ],
};

const duckduckgoEngine: DorkEngine = {
  id: 'duckduckgo',
  name: 'DuckDuckGo',
  shortName: 'D',
  color: '#de5833',
  searchUrl: 'https://duckduckgo.com/?q={query}',
  operators: [
    op('site'), op('inurl'), op('intitle', { quoted: true }), op('filetype'), op('ext'),
  ],
};

// ─── 代码托管 ────────────────────────────────────────

const githubEngine: DorkEngine = {
  id: 'github',
  name: 'GitHub',
  shortName: 'GH',
  color: '#24292f',
  searchUrl: 'https://github.com/search?q={query}&type=code',
  operators: [
    { keyword: 'org', labelKey: 'popup.dork.operators.github.org.label', placeholderKey: 'popup.dork.operators.github.org.placeholder' },
    { keyword: 'user', labelKey: 'popup.dork.operators.github.user.label', placeholderKey: 'popup.dork.operators.github.user.placeholder' },
    { keyword: 'repo', labelKey: 'popup.dork.operators.github.repo.label', placeholderKey: 'popup.dork.operators.github.repo.placeholder' },
    { keyword: 'path', labelKey: 'popup.dork.operators.github.path.label', placeholderKey: 'popup.dork.operators.github.path.placeholder' },
    { keyword: 'filename', labelKey: 'popup.dork.operators.github.filename.label', placeholderKey: 'popup.dork.operators.github.filename.placeholder' },
    { keyword: 'extension', labelKey: 'popup.dork.operators.github.extension.label', placeholderKey: 'popup.dork.operators.github.extension.placeholder' },
    { keyword: 'language', labelKey: 'popup.dork.operators.github.language.label', placeholderKey: 'popup.dork.operators.github.language.placeholder' },
    { keyword: 'in', labelKey: 'popup.dork.operators.github.in.label', placeholderKey: 'popup.dork.operators.github.in.placeholder' },
  ],
};

const giteeEngine: DorkEngine = {
  id: 'gitee',
  name: 'Gitee',
  shortName: 'Gi',
  color: '#c71d23',
  searchUrl: 'https://search.gitee.com/?skin=rec&type=repository&q={query}',
  operators: [
    op('repo'), op('user'), op('path'), op('filename'), op('language'),
  ],
};

// ─── 网络空间测绘 ────────────────────────────────────

const shodanEngine: DorkEngine = {
  id: 'shodan',
  name: 'Shodan',
  shortName: 'SH',
  color: '#1e88e5',
  searchUrl: 'https://www.shodan.io/search?query={query}',
  operators: [
    op('hostname'), op('net'), op('ip'), op('port'), op('product', { quoted: true }),
    op('vuln'), op('os', { quoted: true }),
  ],
};

const zoomeyeEngine: DorkEngine = {
  id: 'zoomeye',
  name: 'ZoomEye',
  shortName: 'Z',
  color: '#00a4a6',
  searchUrl: 'https://www.zoomeye.org/searchResult?q={query}',
  operators: [
    op('hostname'), op('ip'), op('port'), op('app'), op('os'), op('service'),
  ],
};

const fofaEngine: DorkEngine = {
  id: 'fofa',
  name: 'FOFA',
  shortName: 'F',
  color: '#2d8cf0',
  searchUrl: 'https://fofa.info/result?qbase64={query}',
  joinWith: ' && ',
  encoding: 'base64',
  operators: [
    fofaOp('domain'), fofaOp('host'), fofaOp('ip'), fofaOp('port'),
    fofaOp('title'), fofaOp('body'), fofaOp('cert'),
  ],
};

// ─── 引擎注册表（新引擎只需 push 到此数组） ──────────

export const DORK_ENGINES: DorkEngine[] = [
  googleEngine,
  bingEngine,
  baiduEngine,
  duckduckgoEngine,
  githubEngine,
  giteeEngine,
  shodanEngine,
  zoomeyeEngine,
  fofaEngine,
];

// ─── 快捷模板 ────────────────────────────────────────

export const DORK_TEMPLATES: DorkTemplate[] = [
  {
    id: 'admin',
    labelKey: 'popup.dork.templates.admin',
    values: { intitle: '后台管理', inurl: 'admin', title: '管理' },
  },
  {
    id: 'login',
    labelKey: 'popup.dork.templates.login',
    values: { intitle: 'login', inurl: 'login', title: '登录' },
  },
  {
    id: 'config',
    labelKey: 'popup.dork.templates.config',
    values: { filetype: 'xml', inurl: 'WEB-INF', filename: 'config' },
  },
  {
    id: 'backup',
    labelKey: 'popup.dork.templates.backup',
    values: { ext: 'bak', filetype: 'sql', filename: 'backup' },
  },
  {
    id: 'env',
    labelKey: 'popup.dork.templates.env',
    values: { filename: '.env', extension: 'env', inurl: '.env', body: 'SECRET_KEY' },
  },
  {
    id: 'api',
    labelKey: 'popup.dork.templates.api',
    values: { inurl: 'api', intitle: 'API', path: 'api', title: 'API' },
  },
  {
    id: 'database',
    labelKey: 'popup.dork.templates.database',
    values: { port: '3306', product: 'MySQL', app: 'MySQL' },
  },
  {
    id: 'camera',
    labelKey: 'popup.dork.templates.camera',
    values: { product: 'webcam', port: '80', title: 'Camera' },
  },
];

/**
 * 根据用户输入的 operatorValues 生成最终 dork 查询字符串
 *
 * @param engine       当前引擎
 * @param values       { [keyword]: { value: string; negated: boolean } }
 * @param freeText     自由文本（追加到最后）
 */
export function buildDorkQuery(
  engine: DorkEngine,
  values: Record<string, { value: string; negated: boolean }>,
  freeText: string,
): string {
  const parts: string[] = [];

  for (const op of engine.operators) {
    const entry = values[op.keyword];
    if (!entry?.value.trim()) continue;

    const separator = op.separator ?? ':';
    const val = op.quoted ? `"${entry.value.trim()}"` : entry.value.trim();
    const negated = entry.negated && op.negatable !== false;

    if (negated && op.negateMode === 'operator') {
      parts.push(`${op.keyword}!${separator}${val}`);
    } else {
      const prefix = negated ? (engine.negativePrefix ?? '-') : '';
      parts.push(`${prefix}${op.keyword}${separator}${val}`);
    }
  }

  if (freeText.trim()) {
    parts.push(freeText.trim());
  }

  return parts.join(engine.joinWith ?? ' ');
}

/** UTF-8 安全的 base64 编码（btoa 不直接支持中文） */
function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** 生成完整搜索 URL */
export function buildSearchUrl(engine: DorkEngine, query: string): string {
  const encoded = engine.encoding === 'base64' ? utf8ToBase64(query) : encodeURIComponent(query);
  return engine.searchUrl.replace('{query}', encoded);
}
