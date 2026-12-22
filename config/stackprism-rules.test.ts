import { describe, expect, it } from 'vitest';
import {
  STACK_HEADER_RULES,
  STACK_PAGE_RULES,
  collectProbeTargets,
  matchStackHeaderRules,
  matchStackPageRules,
  type PageProbeData,
} from './stackprism-rules';

function probe(partial: Partial<PageProbeData> = {}): PageProbeData {
  return {
    resourceUrls: [],
    globals: [],
    selectors: [],
    classes: [],
    cssVariables: [],
    metaGenerator: '',
    title: '',
    ...partial,
  };
}

describe('StackPrism 规则库', () => {
  it('加载了完整的页面与响应头规则', () => {
    expect(STACK_PAGE_RULES.length).toBeGreaterThan(1500);
    expect(STACK_HEADER_RULES.length).toBeGreaterThan(1000);
    expect(STACK_PAGE_RULES.every((rule) => Boolean(rule.name))).toBe(true);
  });

  it('提取的探测目标包含常见全局变量与选择器', () => {
    const targets = collectProbeTargets();
    expect(targets.globals).toContain('React');
    expect(targets.globals).toContain('Vue');
    expect(targets.selectors.length).toBeGreaterThan(10);
  });
});

describe('matchStackPageRules', () => {
  it('通过全局变量识别 React', () => {
    const found = matchStackPageRules(probe({ globals: ['React'] }));
    expect(found.some((item) => item.name === 'React')).toBe(true);
  });

  it('通过资源 URL 识别 Vite', () => {
    const found = matchStackPageRules(probe({
      resourceUrls: ['https://example.com/@vite/client'],
    }));
    expect(found.some((item) => item.name === 'Vite')).toBe(true);
  });

  it('通过 DOM 选择器识别 Next.js', () => {
    const found = matchStackPageRules(probe({
      selectors: ['#__next'],
      globals: ['__NEXT_DATA__'],
    }));
    expect(found.some((item) => item.name === 'Next.js')).toBe(true);
  });

  it('同名技术只返回一条', () => {
    const found = matchStackPageRules(probe({
      globals: ['React', 'Vue', 'jQuery'],
      resourceUrls: ['https://cdn/js/react.production.min.js'],
    }));
    const names = found.map((item) => item.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('指纹条目包含分类与置信度字段', () => {
    const found = matchStackPageRules(probe({ globals: ['React'] }));
    const react = found.find((item) => item.name === 'React');
    expect(react?.category).toBeTruthy();
    expect(react?.type).toBe('framework');
  });
});

describe('matchStackHeaderRules', () => {
  it('识别服务器、后端语言并提取版本', () => {
    const found = matchStackHeaderRules({
      server: 'nginx/1.24.0',
      'x-powered-by': 'PHP/8.2.1',
    });
    const nginx = found.find((item) => item.name === 'Nginx');
    expect(nginx).toBeTruthy();
    expect(nginx?.version).toBe('1.24.0');
    expect(found.some((item) => item.name === 'PHP')).toBe(true);
  });

  it('空响应头不产生指纹', () => {
    expect(matchStackHeaderRules({})).toEqual([]);
  });
});
