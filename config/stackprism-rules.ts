/**
 * StackPrism 技术栈规则匹配引擎
 *
 * 规则数据来源：stackprism-v1.3.70 的 rules/ 目录（见 config/data/*.json），
 * 提取时递归展开 defaults 规则组、剔除运行时无用字段，并按 StackPrism 的
 * hints 机制保留快速过滤线索。规则仅用于技术栈识别，请遵守原项目许可约定。
 */
import pageRulesJson from './data/fingerprint-page-rules.json';
import headerRulesJson from './data/fingerprint-header-rules.json';
import type { FingerprintItem } from '@/types/info-collect';

/** 单条 StackPrism 规则（JSON 展开后的精简结构） */
export interface StackRule {
  name: string;
  category?: string;
  kind?: string;
  confidence?: '高' | '中' | '低' | string;
  matchType?: string;
  resourceOnly?: boolean;
  resourceHints?: string[];
  patterns?: string[];
  globals?: string[];
  selectors?: string[];
  classPrefixes?: string[];
  classNames?: string[];
  cssVariables?: string[];
  minCssVariableMatches?: number;
  versionFrom?: string;
  url?: string;
  hints?: string[];
}

/** 页面探针采集到的数据（由注入脚本回传） */
export interface PageProbeData {
  resourceUrls: string[];
  globals: string[];
  selectors: string[];
  classes: string[];
  cssVariables: string[];
  metaGenerator: string;
  title: string;
}

export const STACK_PAGE_RULES = pageRulesJson as StackRule[];
export const STACK_HEADER_RULES = headerRulesJson as StackRule[];

/** StackPrism 分类 → HellCat 指纹 type */
const CATEGORY_TYPE: Record<string, string> = {
  前端框架: 'framework',
  'UI 框架': 'framework',
  构建与运行时: 'builder',
  前端库: 'component',
  前端组件: 'component',
  网站程序: 'app',
  '网站源码线索': 'app',
  'CMS / 博客': 'app',
  '主题 / 模板': 'app',
  Web服务器: 'server',
  'Web 服务器': 'server',
  后端语言: 'technology',
  'CDN / 云服务': 'component',
  '探针 / 监控': 'security',
  '安全 / DevOps': 'security',
  编程语言: 'technology',
};

function typeForRule(rule: StackRule): string {
  if (rule.category && CATEGORY_TYPE[rule.category]) return CATEGORY_TYPE[rule.category];
  if (rule.category?.includes('服务')) return 'server';
  if (rule.category?.includes('框架')) return 'framework';
  if (rule.category?.includes('库')) return 'component';
  return 'technology';
}

/** 正则编译缓存：规则里的 pattern 是字符串，避免重复 new RegExp */
const regexCache = new Map<string, RegExp | null>();
function compilePattern(pattern: string): RegExp | null {
  if (regexCache.has(pattern)) return regexCache.get(pattern) ?? null;
  try {
    const re = new RegExp(pattern, 'i');
    regexCache.set(pattern, re);
    return re;
  } catch {
    regexCache.set(pattern, null);
    return null;
  }
}

/** 从匹配文本中提取版本号 */
function extractVersion(text: string): string {
  const match = /\d+(?:\.\d+){1,4}/.exec(text);
  return match?.[0] ?? '';
}

interface RuleHit {
  detail: string;
  source: string;
}

/** 判断单条页面规则是否命中 */
function matchPageRule(rule: StackRule, probe: PageProbeData): RuleHit | null {
  const metaText = `${probe.title}\n${probe.metaGenerator}`.toLowerCase();
  const resourceText = probe.resourceUrls.join('\n').toLowerCase();
  const globalText = probe.globals.join('\n').toLowerCase();
  const selectorText = probe.selectors.join('\n').toLowerCase();
  const classText = probe.classes.join(' ').toLowerCase();
  const cssText = probe.cssVariables.join('\n').toLowerCase();
  if (rule.globals?.length) {
    const hit = rule.globals.find((name) => probe.globals.includes(name));
    if (hit) return { detail: '', source: `window.${hit}` };
  }

  if (rule.selectors?.length) {
    const hit = rule.selectors.find((selector) => probe.selectors.includes(selector));
    if (hit) return { detail: '', source: hit };
  }

  if (rule.cssVariables?.length) {
    const hits = rule.cssVariables.filter((variable) =>
      probe.cssVariables.some((name) => name === variable || name.startsWith(variable)),
    );
    const minimum = rule.minCssVariableMatches ?? 1;
    if (hits.length >= minimum) return { detail: `${hits.length} 个变量`, source: 'CSS 变量' };
  }

  if (rule.classPrefixes?.length) {
    const hit = rule.classPrefixes.find((prefix) =>
      probe.classes.some((name) => name.startsWith(prefix)),
    );
    if (hit) return { detail: '', source: `class 前缀 ${hit}` };
  }

  if (rule.classNames?.length) {
    const hit = rule.classNames.find((name) => probe.classes.includes(name));
    if (hit) return { detail: '', source: `class ${hit}` };
  }

  if (rule.patterns?.length) {
    // hints 只用于 patterns 的快速过滤；globals/selectors 等结构化维度已在上文命中
    const haystack = `${resourceText}\n${globalText}\n${selectorText}\n${classText}\n${cssText}\n${metaText}`;
    if (rule.hints?.length && !rule.hints.some((hint) => haystack.includes(hint.toLowerCase()))) {
      return null;
    }
    const targets: Array<[string, string]> = [];
    for (const url of probe.resourceUrls) targets.push([url, '资源 URL']);
    if (!rule.resourceOnly) {
      if (probe.title) targets.push([probe.title, '页面标题']);
      if (probe.metaGenerator) targets.push([probe.metaGenerator, 'meta generator']);
    }
    for (const [text, source] of targets) {
      if (!text) continue;
      for (const pattern of rule.patterns) {
        const re = compilePattern(pattern);
        if (!re) continue;
        const match = re.exec(text);
        if (match) return { detail: extractVersion(text) || extractVersion(match[0]), source };
      }
    }
  }

  return null;
}

/** 把命中的规则转成指纹条目 */
function toFingerprint(rule: StackRule, hit: RuleHit, source: string): FingerprintItem {
  return {
    name: rule.name,
    type: typeForRule(rule),
    detail: hit.detail,
    source: `${source} · ${hit.source}`,
    description: [rule.category, rule.kind].filter(Boolean).join(' / '),
    category: rule.category ?? '',
    kind: rule.kind ?? '',
    confidence: rule.confidence ?? '',
    version: hit.detail,
  };
}

/** 用 StackPrism 规则匹配页面探针数据 */
export function matchStackPageRules(probe: PageProbeData, source = '页面探测'): FingerprintItem[] {
  const found: FingerprintItem[] = [];
  const seen = new Set<string>();
  for (const rule of STACK_PAGE_RULES) {
    if (seen.has(rule.name)) continue;
    const hit = matchPageRule(rule, probe);
    if (!hit) continue;
    seen.add(rule.name);
    found.push(toFingerprint(rule, hit, source));
  }
  return found;
}

/** 从规则中提取需要在页面上下文探测的 globals / selectors（注入脚本按需采集） */
export function collectProbeTargets() {
  const globals = new Set<string>();
  const selectors = new Set<string>();
  const classPrefixes = new Set<string>();
  const classNames = new Set<string>();
  const cssVariables = new Set<string>();
  for (const rule of STACK_PAGE_RULES) {
    rule.globals?.forEach((value) => globals.add(value));
    rule.selectors?.forEach((value) => selectors.add(value));
    rule.classPrefixes?.forEach((value) => classPrefixes.add(value));
    rule.classNames?.forEach((value) => classNames.add(value));
    rule.cssVariables?.forEach((value) => cssVariables.add(value));
  }
  return {
    globals: [...globals],
    selectors: [...selectors],
    classPrefixes: [...classPrefixes],
    classNames: [...classNames],
    cssVariables: [...cssVariables],
  };
}

/** 用 StackPrism 规则匹配响应头与 Cookie（background 侧） */
export function matchStackHeaderRules(
  headers: Record<string, string>,
  cookieNames: string[] = [],
): FingerprintItem[] {
  const found: FingerprintItem[] = [];
  const seen = new Set<string>();
  const headerText = Object.entries(headers)
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n');
  const lowerAll = `${headerText}\n${cookieNames.join('\n')}`.toLowerCase();

  for (const rule of STACK_HEADER_RULES) {
    if (seen.has(rule.name)) continue;
    if (rule.hints?.length && !rule.hints.some((hint) => lowerAll.includes(hint.toLowerCase()))) {
      continue;
    }
    if (!rule.patterns?.length) continue;
    let hit: RuleHit | null = null;
    for (const [name, value] of Object.entries(headers)) {
      const text = `${name}: ${value}`;
      for (const pattern of rule.patterns) {
        const re = compilePattern(pattern);
        if (!re) continue;
        const match = re.exec(value) ?? re.exec(text);
        if (match) {
          hit = { detail: extractVersion(value) || extractVersion(match[0]), source: name };
          break;
        }
      }
      if (hit) break;
    }
    if (!hit) {
      for (const cookie of cookieNames) {
        for (const pattern of rule.patterns) {
          const re = compilePattern(pattern);
          if (!re?.test(cookie)) continue;
          hit = { detail: '', source: 'Cookie' };
          break;
        }
        if (hit) break;
      }
    }
    if (!hit) continue;
    seen.add(rule.name);
    found.push(toFingerprint(rule, hit, '响应头'));
  }
  return found;
}
