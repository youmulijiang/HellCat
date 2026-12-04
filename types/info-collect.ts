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
