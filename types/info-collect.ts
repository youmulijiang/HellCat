/** 信息收集扫描结果中每个条目 */
export interface InfoItem {
  /** 匹配到的内容 */
  value: string;
  /** 来源 URL */
  source: string;
}

/** 技术栈指纹条目（移植自 SnowEyes 的 FINGER / HEADERS / COOKIES 识别） */
export interface FingerprintItem {
  /** 识别到的技术名称，如 Nginx / Webpack / PHP */
  name: string;
  /** 类型：server / framework / technology / security / os / builder / component / panel */
  type: string;
  /** 识别细节，如版本号、组件名 */
  detail: string;
  /** 识别来源：响应头名称 / Cookie / 页面内容 / JS 文件 URL */
  source: string;
  /** 说明文字 */
  description: string;
  /** 技术分类（如 前端框架 / Web 服务器），来自 StackPrism 规则 */
  category?: string;
  /** 子类型（如 CMS / 监控面板） */
  kind?: string;
  /** 置信度：高 / 中 / 低 */
  confidence?: string;
  /** 识别到的版本号 */
  version?: string;
}

/**
 * 扫描结果分类
 * 分类与过滤器移植自 SnowEyes：domains/urls/githubUrls/cookies/companies 等
 * 为 SnowEyes 同名分类；jsFiles/vueFiles/imageFiles/docFiles/moduleFiles
 * 由 API 过滤器自动归类。
 * 本次补齐 fingers / routes / thirdPartyLibs / windowsPaths 四类，与 SnowEyes 22 类对齐。
 */
export interface ScanResults {
  fingers: FingerprintItem[];
  domains: InfoItem[];
  absoluteApis: InfoItem[];
  apis: InfoItem[];
  ips: InfoItem[];
  phones: InfoItem[];
  emails: InfoItem[];
  idcards: InfoItem[];
  jwts: InfoItem[];
  /** Cookie / 会话凭证 */
  cookies: InfoItem[];
  credentials: InfoItem[];
  idKeys: InfoItem[];
  /** 中文公司名 */
  companies: InfoItem[];
  urls: InfoItem[];
  /** GitHub 仓库 / 代码链接 */
  githubUrls: InfoItem[];
  /** Vue 路由（来自 VueCrack 检测结果联动） */
  routes: InfoItem[];
  /** 识别到的第三方 JS 库 */
  thirdPartyLibs: InfoItem[];
  /** Windows 本地路径泄露 */
  windowsPaths: InfoItem[];
  jsFiles: InfoItem[];
  /** .vue 文件引用 */
  vueFiles: InfoItem[];
  /** 图片 / 媒体文件引用 */
  imageFiles: InfoItem[];
  /** 文档 / 安装包文件引用 */
  docFiles: InfoItem[];
  /** ./ 相对模块引用 */
  moduleFiles: InfoItem[];
}

/** 可用普通 InfoItem 写入的分类（fingers 由指纹模块单独写入） */
export type InfoItemCategory = Exclude<keyof ScanResults, 'fingers'>;

/** 各分类顺序（决定 popup 展示顺序） */
export const SCAN_SECTION_KEYS: (keyof ScanResults)[] = [
  'fingers',
  'domains',
  'absoluteApis',
  'apis',
  'ips',
  'phones',
  'emails',
  'idcards',
  'jwts',
  'cookies',
  'credentials',
  'idKeys',
  'companies',
  'urls',
  'githubUrls',
  'routes',
  'jsFiles',
  'vueFiles',
  'imageFiles',
  'docFiles',
  'moduleFiles',
  'thirdPartyLibs',
  'windowsPaths',
];

/** 展示分组：让分类结果更易读 */
export const SCAN_SECTION_GROUPS: Array<{
  key: string;
  labelKey: string;
  sections: Array<keyof ScanResults>;
}> = [
  {
    key: 'tech',
    labelKey: 'popup.infoCollect.groups.tech',
    sections: ['fingers', 'thirdPartyLibs', 'windowsPaths'],
  },
  {
    key: 'assets',
    labelKey: 'popup.infoCollect.groups.assets',
    sections: ['domains', 'ips', 'urls', 'githubUrls', 'routes', 'absoluteApis', 'apis'],
  },
  {
    key: 'sensitive',
    labelKey: 'popup.infoCollect.groups.sensitive',
    sections: ['phones', 'emails', 'idcards', 'jwts', 'cookies', 'credentials', 'idKeys', 'companies'],
  },
  {
    key: 'files',
    labelKey: 'popup.infoCollect.groups.files',
    sections: ['jsFiles', 'vueFiles', 'imageFiles', 'docFiles', 'moduleFiles'],
  },
];

/** 归一化时用于校验单个普通条目 */
function isInfoItem(value: unknown): value is InfoItem {
  return Boolean(value && typeof value === 'object' && typeof (value as InfoItem).value === 'string');
}

/** 归一化时用于校验单条指纹 */
function isFingerprintItem(value: unknown): value is FingerprintItem {
  return Boolean(
    value
    && typeof value === 'object'
    && typeof (value as FingerprintItem).name === 'string'
    && typeof (value as FingerprintItem).type === 'string',
  );
}

/**
 * 把任意外部来源的扫描结果归一化为完整结构。
 *
 * Popup 的 results 来自 content script 的跨上下文消息：扩展更新后未重载的旧标签页、
 * 其他标签页的广播、或结构异常的消息，都可能缺少新增的 fingers/routes 等字段。
 * 若直接 setResults，渲染阶段访问 results.fingers.length / results[key].some() 会抛错，
 * 在没有错误边界时表现为整窗白屏。此处补齐所有分类并过滤非法条目。
 */
export function normalizeScanResults(input: unknown): ScanResults {
  const result = createEmptyScanResults();
  if (!input || typeof input !== 'object') return result;

  const raw = input as Record<string, unknown>;
  const mutable = result as unknown as Record<string, unknown>;
  for (const key of SCAN_SECTION_KEYS) {
    const value = raw[key];
    if (!Array.isArray(value)) continue;
    if (key === 'fingers') {
      mutable[key] = value.filter(isFingerprintItem).map((f) => {
        const normalized: FingerprintItem = {
          name: f.name,
          type: f.type,
          detail: typeof f.detail === 'string' ? f.detail : '',
          source: typeof f.source === 'string' ? f.source : '',
          description: typeof f.description === 'string' ? f.description : '',
        };
        if (typeof f.category === 'string') normalized.category = f.category;
        if (typeof f.kind === 'string') normalized.kind = f.kind;
        if (typeof f.confidence === 'string') normalized.confidence = f.confidence;
        if (typeof f.version === 'string') normalized.version = f.version;
        return normalized;
      });
    } else {
      mutable[key] = value.filter(isInfoItem).map((item) => ({
        value: item.value,
        source: typeof item.source === 'string' ? item.source : '',
      }));
    }
  }
  return result;
}

/** content → popup 扫描更新消息 */
export interface ScanUpdateMessage {
  action: 'infoCollectUpdate';
  results: ScanResults;
  progress: number;
}

/** popup → content 请求结果 */
export interface GetScanResultsRequest {
  action: 'getInfoCollectResults';
}

/** content → background 获取JS文件内容 */
export interface FetchJsRequest {
  action: 'fetchJsContent';
  url: string;
}

/** background → content 返回JS文件内容 */
export interface FetchJsResponse {
  content: string | null;
}

/** 创建空结果 */
export function createEmptyScanResults(): ScanResults {
  return {
    fingers: [],
    domains: [],
    absoluteApis: [],
    apis: [],
    ips: [],
    phones: [],
    emails: [],
    idcards: [],
    jwts: [],
    cookies: [],
    credentials: [],
    idKeys: [],
    companies: [],
    urls: [],
    githubUrls: [],
    routes: [],
    thirdPartyLibs: [],
    windowsPaths: [],
    jsFiles: [],
    vueFiles: [],
    imageFiles: [],
    docFiles: [],
    moduleFiles: [],
  };
}
