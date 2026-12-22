import { describe, expect, it } from 'vitest';
import {
  DORK_ENGINES,
  DORK_TEMPLATES,
  buildDorkQuery,
  buildSearchUrl,
  type DorkEngine,
} from './dork-engines';

function getEngine(id: string): DorkEngine {
  const engine = DORK_ENGINES.find((e) => e.id === id);
  if (!engine) throw new Error(`missing engine ${id}`);
  return engine;
}

function values(map: Record<string, string>, negated: string[] = []) {
  return Object.fromEntries(
    Object.entries(map).map(([key, value]) => [key, { value, negated: negated.includes(key) }]),
  );
}

describe('Dork 引擎注册表', () => {
  it('包含多个搜索源且配置完整', () => {
    expect(DORK_ENGINES.length).toBeGreaterThanOrEqual(9);
    for (const engine of DORK_ENGINES) {
      expect(engine.id).toBeTruthy();
      expect(engine.name).toBeTruthy();
      expect(engine.shortName).toBeTruthy();
      expect(engine.searchUrl).toContain('{query}');
      expect(engine.operators.length).toBeGreaterThan(0);
    }
    expect(new Set(DORK_ENGINES.map((e) => e.id)).size).toBe(DORK_ENGINES.length);
  });

  it('每个模板的 labelKey 都有定义', () => {
    expect(DORK_TEMPLATES.length).toBeGreaterThan(0);
    for (const template of DORK_TEMPLATES) {
      expect(template.labelKey).toMatch(/^popup\.dork\.templates\./);
    }
  });
});

describe('buildDorkQuery', () => {
  it('生成 Google 通用语法与自由文本', () => {
    const google = getEngine('google');
    expect(buildDorkQuery(google, values({ site: 'example.com', inurl: 'admin' }), 'login'))
      .toBe('site:example.com inurl:admin login');
  });

  it('支持取反前缀', () => {
    const google = getEngine('google');
    expect(buildDorkQuery(google, values({ site: 'example.com', ext: 'php' }, ['ext']), ''))
      .toBe('site:example.com -ext:php');
  });

  it('quoted 操作符会给值加引号', () => {
    const google = getEngine('google');
    expect(buildDorkQuery(google, values({ intitle: 'login page', site: 'a.com' }), ''))
      .toBe('site:a.com intitle:"login page"');
  });

  it('FOFA 使用 = 分隔、&& 连接', () => {
    const fofa = getEngine('fofa');
    expect(buildDorkQuery(fofa, values({ domain: 'example.com', port: '443' }), ''))
      .toBe('domain="example.com" && port="443"');
  });

  it('FOFA 取反使用 keyword!=value', () => {
    const fofa = getEngine('fofa');
    expect(buildDorkQuery(fofa, values({ domain: 'example.com', title: '后台' }, ['domain']), ''))
      .toBe('domain!="example.com" && title="后台"');
  });

  it('忽略未填写的操作符', () => {
    const bing = getEngine('bing');
    expect(buildDorkQuery(bing, values({ site: '', inurl: 'api' }), ''))
      .toBe('inurl:api');
  });
});

describe('buildSearchUrl', () => {
  it('默认使用 URI 编码', () => {
    const google = getEngine('google');
    expect(buildSearchUrl(google, 'site:example.com a b'))
      .toBe('https://www.google.com/search?q=site%3Aexample.com%20a%20b');
  });

  it('FOFA 使用 base64 编码且支持中文', () => {
    const fofa = getEngine('fofa');
    const query = 'title="后台" && port="80"';
    const url = buildSearchUrl(fofa, query);
    const encoded = url.split('qbase64=')[1];
    expect(encoded).toBeTruthy();
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    expect(new TextDecoder().decode(bytes)).toBe(query);
  });
});
