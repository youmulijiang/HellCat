import { describe, expect, it } from 'vitest';
import {
  SCAN_SECTION_KEYS,
  createEmptyScanResults,
  normalizeScanResults,
} from './info-collect';

describe('normalizeScanResults', () => {
  it('为 null / 非对象输入返回结构完整的空结果', () => {
    for (const input of [null, undefined, 42, 'oops', []]) {
      const result = normalizeScanResults(input);
      for (const key of SCAN_SECTION_KEYS) {
        expect(Array.isArray(result[key]), `key=${key}`).toBe(true);
      }
    }
  });

  it('补齐旧版 content script 缺失的分类字段（白屏根因）', () => {
    // 旧版结果只有 19 类，缺少 fingers / routes / thirdPartyLibs / windowsPaths
    const legacy = {
      domains: [{ value: 'example.com', source: 'page' }],
      cookies: [{ value: 'session=abc', source: 'page' }],
    };
    const result = normalizeScanResults(legacy);
    expect(result.domains).toHaveLength(1);
    expect(result.cookies).toHaveLength(1);
    expect(result.fingers).toEqual([]);
    expect(result.routes).toEqual([]);
    expect(result.thirdPartyLibs).toEqual([]);
    expect(result.windowsPaths).toEqual([]);
    expect(Object.keys(result)).toHaveLength(SCAN_SECTION_KEYS.length);
  });

  it('过滤非法条目并补齐条目字段', () => {
    const result = normalizeScanResults({
      urls: [
        { value: 'https://a.com', source: 'page' },
        { value: 123, source: 'page' }, // 非法：value 非字符串
        null, // 非法：空值
      ],
      fingers: [
        { name: 'Nginx', type: 'server', detail: '1.24' },
        { name: 42, type: 'server' }, // 非法：name 非字符串
      ],
      domains: 'not-an-array', // 非法：非数组
    });
    expect(result.urls).toEqual([{ value: 'https://a.com', source: 'page' }]);
    expect(result.fingers).toEqual([
      { name: 'Nginx', type: 'server', detail: '1.24', source: '', description: '' },
    ]);
    expect(result.domains).toEqual([]);
  });

  it('不改变合法完整结果的内容', () => {
    const original = createEmptyScanResults();
    original.fingers.push({
      name: 'Webpack',
      type: 'builder',
      detail: '5.x',
      source: 'page',
      description: '前端构建工具',
    });
    original.ips.push({ value: '1.2.3.4', source: 'js' });
    const result = normalizeScanResults(original);
    expect(result).toEqual(original);
  });
});
