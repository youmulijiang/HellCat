import { describe, expect, it } from 'vitest';
import {
  ALL_CODEC_TOOLS,
  generateRsaKeyPair,
  getDefaultOptions,
} from './codecTools';
import type { CodecContext, CodecTool } from './codecTools';

function getTool(key: string): CodecTool {
  const found = ALL_CODEC_TOOLS.find((tool) => tool.key === key);
  if (!found) throw new Error(`Tool not found: ${key}`);
  return found;
}

function context(tool: CodecTool, overrides: Partial<CodecContext> = {}): CodecContext {
  return {
    key: '',
    iv: '',
    publicKey: '',
    privateKey: '',
    options: getDefaultOptions(tool),
    ...overrides,
  };
}

function withOptions(tool: CodecTool, options: Record<string, string>): CodecContext {
  return context(tool, { options: { ...getDefaultOptions(tool), ...options } });
}

describe('encoding tools', () => {
  it('Base64 handles UTF-8', async () => {
    const tool = getTool('base64');
    const ctx = context(tool);
    expect(await tool.encode('你好', ctx)).toBe('5L2g5aW9');
    expect(await tool.decode!('5L2g5aW9', ctx)).toBe('你好');
  });

  it('Base64URL is URL-safe', async () => {
    const tool = getTool('base64url');
    const ctx = context(tool);
    const encoded = await tool.encode('??>>', ctx);
    expect(encoded).not.toMatch(/[+/=]/);
    expect(await tool.decode!(encoded, ctx)).toBe('??>>');
  });

  it('Unicode round-trips non-BMP characters', async () => {
    const tool = getTool('unicode');
    const ctx = context(tool);
    expect(await tool.encode('A😀', ctx)).toBe('\\u0041\\ud83d\\ude00');
    expect(await tool.decode!('\\u0041\\ud83d\\ude00', ctx)).toBe('A😀');
  });

  it('HTML entity decoder supports numeric entities', async () => {
    const tool = getTool('html-entity');
    expect(await tool.decode!('&amp;&lt;&#x1F600;', context(tool))).toBe('&<😀');
  });

  it('Base32 and Base58 round-trip', async () => {
    const base32 = getTool('base32');
    const base58 = getTool('base58');
    expect(await base32.encode('hello', context(base32))).toBe('NBSWY3DP');
    expect(await base32.decode!('NBSWY3DP', context(base32))).toBe('hello');
    expect(await base58.encode('hello', context(base58))).toBe('Cn8eVZg');
    expect(await base58.decode!('Cn8eVZg', context(base58))).toBe('hello');
  });
});

describe('hash tools', () => {
  it('produces known SHA-256 / MD5 digests', async () => {
    const hash = getTool('hash');
    expect(await hash.encode('abc', withOptions(hash, { algorithm: 'MD5' })))
      .toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(await hash.encode('abc', withOptions(hash, { algorithm: 'SHA256' })))
      .toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('supports Base64 output and HMAC key formats', async () => {
    const hash = getTool('hash');
    expect(await hash.encode('abc', withOptions(hash, { algorithm: 'SHA256', outputFormat: 'base64' })))
      .toBe('ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=');

    const hmac = getTool('hmac');
    const ctx = withOptions(hmac, { keyFormat: 'hex', algorithm: 'SHA256' });
    ctx.key = '6b6579';
    const digest = await hmac.encode('The quick brown fox jumps over the lazy dog', ctx);
    expect(digest).toBe('f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
  });
});

describe('symmetric tools', () => {
  it('AES-CBC supports hex key/IV and hex output', async () => {
    const tool = getTool('aes');
    const ctx = withOptions(tool, { keyFormat: 'hex', ivFormat: 'hex', outputFormat: 'hex' });
    ctx.key = '000102030405060708090a0b0c0d0e0f';
    ctx.iv = '101112131415161718191a1b1c1d1e1f';
    const ciphertext = await tool.encode('hello hellcat', ctx);
    expect(ciphertext).toMatch(/^[0-9a-f]+$/);
    expect(await tool.decode!(ciphertext, ctx)).toBe('hello hellcat');
  });

  it('AES-256-GCM round-trips', async () => {
    const tool = getTool('aes');
    const ctx = withOptions(tool, { mode: 'GCM', keyFormat: 'hex', ivFormat: 'hex', outputFormat: 'base64' });
    ctx.key = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
    ctx.iv = '101112131415161718191a1b';
    const ciphertext = await tool.encode('gcm payload', ctx);
    expect(await tool.decode!(ciphertext, ctx)).toBe('gcm payload');
  });

  it('rejects wrong key lengths with a clear error', async () => {
    const tool = getTool('aes');
    const ctx = withOptions(tool, { keyFormat: 'utf8' });
    ctx.key = 'short';
    ctx.iv = '1234567890123456';
    await expect(tool.encode('x', ctx)).rejects.toThrow(/Key length|密钥长度/);
  });
});

describe('asymmetric tools', () => {
  it('RSA PKCS#1 and OAEP round-trip with generated keys', async () => {
    const pair = await generateRsaKeyPair(2048);
    const tool = getTool('rsa');
    for (const padding of ['pkcs1', 'oaep']) {
      const ctx = context(tool, {
        publicKey: pair.publicKey,
        privateKey: pair.privateKey,
        options: { ...getDefaultOptions(tool), padding },
      });
      const ciphertext = await tool.encode('secret message', ctx);
      expect(await tool.decode!(ciphertext, ctx)).toBe('secret message');
    }
  }, 30000);

  it('RSA sign / verify round-trips', async () => {
    const pair = await generateRsaKeyPair(2048);
    const tool = getTool('rsa-sign');
    const signCtx = context(tool, { privateKey: pair.privateKey });
    const signature = await tool.encode('data to sign', signCtx);
    const verifyCtx = context(tool, {
      publicKey: pair.publicKey,
      options: { ...getDefaultOptions(tool), signature },
    });
    expect(await tool.decode!('data to sign', verifyCtx)).toMatch(/valid|通过/);
  }, 30000);
});

describe('JWT tool', () => {
  it('signs and verifies HS256 with claims', async () => {
    const tool = getTool('jwt');
    const ctx = withOptions(tool, { algorithm: 'HS256', expiresIn: '3600', issuer: 'hellcat' });
    ctx.key = 'test-secret';
    const token = await tool.encode('{"sub":"1234"}', ctx);
    const decoded = await tool.decode!(token, ctx);
    expect(decoded).toMatch(/签名验证通过|Signature verified/);
    expect(decoded).toContain('"sub": "1234"');
    expect(decoded).toContain('exp:');
  });

  it('signs and verifies RS256 with generated PKCS#8 keys', async () => {
    const pair = await generateRsaKeyPair(2048);
    const tool = getTool('jwt');
    const options = { algorithm: 'RS256', expiresIn: '3600' };
    const signCtx = withOptions(tool, options);
    signCtx.privateKey = pair.privateKey;
    const token = await tool.encode('{"sub":"rsa-user"}', signCtx);
    const verifyCtx = withOptions(tool, options);
    verifyCtx.publicKey = pair.publicKey;
    expect(await tool.decode!(token, verifyCtx)).toMatch(/签名验证通过|Signature verified/);
  }, 30000);
});
