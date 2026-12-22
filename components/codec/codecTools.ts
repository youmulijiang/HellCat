import CryptoJS from 'crypto-js';
import JSEncrypt from 'jsencrypt';
import {
  SignJWT,
  jwtVerify,
  decodeJwt,
  decodeProtectedHeader,
  importPKCS8,
  importSPKI,
} from 'jose';
import type { JWTPayload } from 'jose';
import i18n from '@/lib/i18n';

/** 工具分类 */
export type CodecCategory = 'encoding' | 'hash' | 'symmetric' | 'asymmetric' | 'jwt';

/** 动态参数项 */
export interface CodecOption {
  key: string;
  label: string;
  labelKey?: string;
  type: 'select' | 'input';
  choices?: { label: string; value: string }[];
  defaultValue?: string;
  placeholder?: string;
  width?: number;
}

/** 工具执行上下文：所有密钥、IV 和动态参数统一传入 */
export interface CodecContext {
  key: string;
  iv: string;
  publicKey: string;
  privateKey: string;
  options: Record<string, string>;
}

/** 工具定义 */
export interface CodecTool {
  key: string;
  label: string;
  labelKey?: string;
  category: CodecCategory;
  descriptionKey?: string;
  /** 通用密钥：口令 / HMAC 密钥 / JWT HS Secret */
  needKey?: boolean;
  needIV?: boolean;
  needPublicKey?: boolean;
  needPrivateKey?: boolean;
  /** 单向工具（摘要 / 签名） */
  oneWay?: boolean;
  options?: CodecOption[];
  encode: (input: string, ctx: CodecContext) => string | Promise<string>;
  decode?: (input: string, ctx: CodecContext) => string | Promise<string>;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function tr(key: string, fallback: string): string {
  const value = i18n.t(key);
  return typeof value === 'string' && value && value !== key ? value : fallback;
}

function err(key: string, fallback: string): never {
  throw new Error(tr(key, fallback));
}

// ==================== 通用字节工具 ====================

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(text: string): Uint8Array {
  const normalized = text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  try {
    const binary = atob(padded);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return err('devtools.codec.errors.invalidBase64', 'Invalid Base64 input');
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function bytesToHex(bytes: Uint8Array, separator = ''): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join(separator);
}

function hexToBytes(text: string): Uint8Array {
  const clean = text.trim().replace(/^0x/i, '').replace(/[\s:,\-]/g, '');
  if (!clean) return new Uint8Array();
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    return err('devtools.codec.errors.invalidHex', 'Invalid Hex input');
  }
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function parseBytes(text: string, format: string): Uint8Array {
  switch (format) {
    case 'hex':
      return hexToBytes(text);
    case 'base64':
    case 'base64url':
      return base64ToBytes(text);
    default:
      return encoder.encode(text);
  }
}

function formatBytes(bytes: Uint8Array, format: string): string {
  switch (format) {
    case 'hex':
      return bytesToHex(bytes);
    case 'base64url':
      return bytesToBase64Url(bytes);
    default:
      return bytesToBase64(bytes);
  }
}

function toBufferSource(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function uint8ToWordArray(bytes: Uint8Array): CryptoJS.lib.WordArray {
  return CryptoJS.enc.Hex.parse(bytesToHex(bytes));
}

function parseKey(ctx: CodecContext, allowedLengths?: number[]): Uint8Array {
  const bytes = parseBytes(ctx.key, ctx.options.keyFormat || 'utf8');
  if (!bytes.length) return err('devtools.codec.errors.keyRequired', 'Please enter a key');
  if (allowedLengths?.length && !allowedLengths.includes(bytes.length)) {
    const message = tr('devtools.codec.errors.invalidKeyLength', 'Key length does not match this algorithm. Check the key format.');
    throw new Error(`${message} (expected ${allowedLengths.join('/')} bytes, got ${bytes.length})`);
  }
  return bytes;
}

function parseIv(ctx: CodecContext, blockSize: number): CryptoJS.lib.WordArray {
  const bytes = parseBytes(ctx.iv, ctx.options.ivFormat || 'utf8');
  if (!bytes.length) return err('devtools.codec.errors.ivRequired', 'Please enter an IV for this mode');
  if (bytes.length !== blockSize) {
    const message = tr('devtools.codec.errors.invalidIvLength', 'IV length does not match this algorithm. Check the IV format.');
    throw new Error(`${message} (expected ${blockSize} bytes, got ${bytes.length})`);
  }
  return uint8ToWordArray(bytes);
}

function serializeCipher(params: CryptoJS.lib.CipherParams, format: string): string {
  switch (format) {
    case 'hex':
      return params.ciphertext.toString(CryptoJS.enc.Hex);
    case 'base64url':
      return bytesToBase64Url(hexToBytes(params.ciphertext.toString(CryptoJS.enc.Hex)));
    case 'openssl':
      return params.toString(CryptoJS.format.OpenSSL);
    default:
      return params.ciphertext.toString(CryptoJS.enc.Base64);
  }
}

function parseCipher(input: string, format: string): CryptoJS.lib.CipherParams {
  if (format === 'openssl') {
    try {
      return CryptoJS.format.OpenSSL.parse(input.trim());
    } catch {
      return err('devtools.codec.errors.invalidCiphertext', 'Invalid OpenSSL ciphertext');
    }
  }
  const bytes = format === 'hex'
    ? hexToBytes(input)
    : base64ToBytes(input);
  return CryptoJS.lib.CipherParams.create({ ciphertext: uint8ToWordArray(bytes) });
}

// ==================== 编码工具 ====================

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  while (output.length % 8) output += '=';
  return output;
}

function base32Decode(text: string): Uint8Array {
  const clean = text.trim().toUpperCase().replace(/\s/g, '').replace(/=+$/, '');
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) return err('devtools.codec.errors.invalidBase32', 'Invalid Base32 input');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

function base58Encode(bytes: Uint8Array): string {
  if (!bytes.length) return '';
  let value = 0n;
  for (const byte of bytes) value = value * 256n + BigInt(byte);
  let output = '';
  while (value > 0n) {
    output = BASE58_ALPHABET[Number(value % 58n)] + output;
    value /= 58n;
  }
  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) leadingZeros += 1;
  return '1'.repeat(leadingZeros) + output;
}

function base58Decode(text: string): Uint8Array {
  const clean = text.trim();
  if (!clean) return new Uint8Array();
  let value = 0n;
  for (const char of clean) {
    const index = BASE58_ALPHABET.indexOf(char);
    if (index < 0) return err('devtools.codec.errors.invalidBase58', 'Invalid Base58 input');
    value = value * 58n + BigInt(index);
  }
  const bytes: number[] = [];
  while (value > 0n) {
    bytes.unshift(Number(value & 255n));
    value >>= 8n;
  }
  let leadingZeros = 0;
  while (leadingZeros < clean.length && clean[leadingZeros] === '1') leadingZeros += 1;
  return new Uint8Array([...new Array(leadingZeros).fill(0), ...bytes]);
}

const HTML_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
  copy: '\u00a9', reg: '\u00ae', trade: '\u2122', hellip: '\u2026',
  mdash: '\u2014', ndash: '\u2013', laquo: '\u00ab', raquo: '\u00bb',
};

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);?/gi, (match, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X')) {
      const point = parseInt(code.slice(2), 16);
      return Number.isFinite(point) ? String.fromCodePoint(point) : match;
    }
    if (code.startsWith('#')) {
      const point = parseInt(code.slice(1), 10);
      return Number.isFinite(point) ? String.fromCodePoint(point) : match;
    }
    return HTML_ENTITIES[code.toLowerCase()] ?? match;
  });
}

const base64Tool: CodecTool = {
  key: 'base64', label: 'Base64', category: 'encoding',
  encode: (input) => bytesToBase64(encoder.encode(input)),
  decode: (input) => decoder.decode(base64ToBytes(input)),
};

const base64UrlTool: CodecTool = {
  key: 'base64url', label: 'Base64URL', category: 'encoding',
  encode: (input) => bytesToBase64Url(encoder.encode(input)),
  decode: (input) => decoder.decode(base64ToBytes(input)),
};

const urlTool: CodecTool = {
  key: 'url', label: 'URL Encode', category: 'encoding',
  encode: (input) => encodeURIComponent(input),
  decode: (input) => decodeURIComponent(input),
};

const hexTool: CodecTool = {
  key: 'hex', label: 'Hex', category: 'encoding',
  options: [{
    key: 'separator', label: 'Separator', labelKey: 'devtools.codec.fields.separator',
    type: 'select', defaultValue: 'space',
    choices: [
      { label: 'None', value: 'none' },
      { label: 'Space', value: 'space' },
      { label: 'Colon', value: 'colon' },
      { label: '0x', value: '0x' },
    ],
  }],
  encode: (input, ctx) => {
    const bytes = encoder.encode(input);
    if (ctx.options.separator === '0x') {
      return Array.from(bytes).map((byte) => `0x${byte.toString(16).padStart(2, '0')}`).join(' ');
    }
    const separator = ctx.options.separator === 'colon' ? ':' : ctx.options.separator === 'space' ? ' ' : '';
    return bytesToHex(bytes, separator);
  },
  decode: (input) => decoder.decode(hexToBytes(input)),
};

const unicodeTool: CodecTool = {
  key: 'unicode', label: 'Unicode', category: 'encoding',
  // 支持 emoji 等非 BMP 字符（UTF-16 代理对）
  encode: (input) => Array.from(input).map((char) => {
    const point = char.codePointAt(0) ?? 0;
    if (point <= 0xffff) return `\\u${point.toString(16).padStart(4, '0')}`;
    const adjusted = point - 0x10000;
    const high = 0xd800 + (adjusted >> 10);
    const low = 0xdc00 + (adjusted & 0x3ff);
    return `\\u${high.toString(16)}\\u${low.toString(16)}`;
  }).join(''),
  decode: (input) => input.replace(/\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})/g, (_match, brace: string | undefined, plain: string | undefined) => {
    const point = parseInt(brace ?? plain ?? '', 16);
    return Number.isFinite(point) ? String.fromCodePoint(point) : '';
  }),
};

const htmlEntityTool: CodecTool = {
  key: 'html-entity', label: 'HTML Entity', category: 'encoding',
  encode: (input) => input.replace(/[&<>"']/g, (char) => (
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[char] ?? char
  )),
  decode: (input) => decodeHtmlEntities(input),
};

const base32Tool: CodecTool = {
  key: 'base32', label: 'Base32', category: 'encoding',
  encode: (input) => base32Encode(encoder.encode(input)),
  decode: (input) => decoder.decode(base32Decode(input)),
};

const base58Tool: CodecTool = {
  key: 'base58', label: 'Base58', category: 'encoding',
  encode: (input) => base58Encode(encoder.encode(input)),
  decode: (input) => decoder.decode(base58Decode(input)),
};

// ==================== 哈希 / HMAC ====================

type HashFn = (message: string, cfg?: object) => CryptoJS.lib.WordArray;
type HmacFn = (message: string, key: CryptoJS.lib.WordArray | string) => CryptoJS.lib.WordArray;

const HASH_ALGORITHMS = ['MD5', 'SHA1', 'SHA224', 'SHA256', 'SHA384', 'SHA512', 'SHA3-256', 'SHA3-512', 'RIPEMD160'];
const HMAC_ALGORITHMS = ['MD5', 'SHA1', 'SHA224', 'SHA256', 'SHA384', 'SHA512', 'SHA3-256', 'RIPEMD160'];

const HASH_FUNCTIONS: Record<string, HashFn> = {
  MD5: CryptoJS.MD5,
  SHA1: CryptoJS.SHA1,
  SHA224: CryptoJS.SHA224,
  SHA256: CryptoJS.SHA256,
  SHA384: CryptoJS.SHA384,
  SHA512: CryptoJS.SHA512,
  'SHA3-256': CryptoJS.SHA3,
  'SHA3-512': (message) => CryptoJS.SHA3(message, { outputLength: 512 }),
  RIPEMD160: CryptoJS.RIPEMD160,
};

const HMAC_FUNCTIONS: Record<string, HmacFn> = {
  MD5: CryptoJS.HmacMD5,
  SHA1: CryptoJS.HmacSHA1,
  SHA224: CryptoJS.HmacSHA224,
  SHA256: CryptoJS.HmacSHA256,
  SHA384: CryptoJS.HmacSHA384,
  SHA512: CryptoJS.HmacSHA512,
  'SHA3-256': (message, key) => CryptoJS.HmacSHA3(message, key),
  RIPEMD160: CryptoJS.HmacRIPEMD160,
};

function byteFormatChoices(): { label: string; value: string }[] {
  return [
    { label: 'UTF-8', value: 'utf8' },
    { label: 'Hex', value: 'hex' },
    { label: 'Base64', value: 'base64' },
    { label: 'Base64URL', value: 'base64url' },
  ];
}

function algorithmOptions(algorithms: string[] = HASH_ALGORITHMS): CodecOption[] {
  return [{
    key: 'algorithm', label: 'Algorithm', labelKey: 'devtools.codec.fields.algorithm',
    type: 'select', defaultValue: 'SHA256',
    choices: algorithms.map((algorithm) => ({ label: algorithm, value: algorithm })),
  }, {
    key: 'outputFormat', label: 'Output', labelKey: 'devtools.codec.fields.outputFormat',
    type: 'select', defaultValue: 'hex',
    choices: [
      { label: 'Hex', value: 'hex' },
      { label: 'Base64', value: 'base64' },
      { label: 'Base64URL', value: 'base64url' },
    ],
  }];
}

function formatWordArray(value: CryptoJS.lib.WordArray, format: string): string {
  switch (format) {
    case 'base64':
      return value.toString(CryptoJS.enc.Base64);
    case 'base64url':
      return bytesToBase64Url(hexToBytes(value.toString(CryptoJS.enc.Hex)));
    default:
      return value.toString(CryptoJS.enc.Hex);
  }
}

const hashTool: CodecTool = {
  key: 'hash', label: 'Hash', category: 'hash', oneWay: true,
  options: algorithmOptions(),
  encode: (input, ctx) => {
    const algorithm = ctx.options.algorithm || 'SHA256';
    const fn = HASH_FUNCTIONS[algorithm];
    if (!fn) return err('devtools.codec.errors.unsupportedAlgorithm', `Unsupported hash: ${algorithm}`);
    return formatWordArray(fn(input), ctx.options.outputFormat || 'hex');
  },
};

const hmacTool: CodecTool = {
  key: 'hmac', label: 'HMAC', category: 'hash', oneWay: true, needKey: true,
  options: [
    ...algorithmOptions(HMAC_ALGORITHMS),
    {
      key: 'keyFormat', label: 'Key format', labelKey: 'devtools.codec.fields.keyFormat',
      type: 'select', defaultValue: 'utf8',
      choices: byteFormatChoices(),
    },
  ],
  encode: (input, ctx) => {
    const algorithm = ctx.options.algorithm || 'SHA256';
    const fn = HMAC_FUNCTIONS[algorithm];
    if (!fn) return err('devtools.codec.errors.unsupportedAlgorithm', `Unsupported HMAC: ${algorithm}`);
    const key = uint8ToWordArray(new Uint8Array(parseKey(ctx)));
    return formatWordArray(fn(input, key), ctx.options.outputFormat || 'hex');
  },
};

// ==================== 对称加密 ====================

type CipherConfig = NonNullable<Parameters<typeof CryptoJS.AES.encrypt>[2]>;

const MODE_MAP: Record<string, unknown> = {
  CBC: CryptoJS.mode.CBC,
  ECB: CryptoJS.mode.ECB,
  CFB: CryptoJS.mode.CFB,
  OFB: CryptoJS.mode.OFB,
  CTR: CryptoJS.mode.CTR,
};

const PADDING_MAP: Record<string, unknown> = {
  PKCS7: CryptoJS.pad.Pkcs7,
  AnsiX923: CryptoJS.pad.AnsiX923,
  ISO10126: CryptoJS.pad.Iso10126,
  ISO97971: CryptoJS.pad.Iso97971,
  Zero: CryptoJS.pad.ZeroPadding,
  None: CryptoJS.pad.NoPadding,
};

interface SymmetricSpec {
  key: string;
  label: string;
  cipher: typeof CryptoJS.AES;
  blockSize: number;
  keyLengths: number[];
}

function symmetricOptions(spec: SymmetricSpec): CodecOption[] {
  const modes = spec.key === 'aes'
    ? ['CBC', 'ECB', 'CFB', 'OFB', 'CTR', 'GCM']
    : ['CBC', 'ECB', 'CFB', 'OFB', 'CTR'];
  return [
    {
      key: 'mode', label: 'Mode', labelKey: 'devtools.codec.fields.mode',
      type: 'select', defaultValue: 'CBC', width: 96,
      choices: modes.map((mode) => ({ label: mode, value: mode })),
    },
    {
      key: 'padding', label: 'Padding', labelKey: 'devtools.codec.fields.padding',
      type: 'select', defaultValue: 'PKCS7', width: 108,
      choices: Object.keys(PADDING_MAP).map((padding) => ({ label: padding, value: padding })),
    },
    {
      key: 'keyFormat', label: 'Key format', labelKey: 'devtools.codec.fields.keyFormat',
      type: 'select', defaultValue: 'utf8', width: 104,
      choices: byteFormatChoices(),
    },
    {
      key: 'ivFormat', label: 'IV format', labelKey: 'devtools.codec.fields.ivFormat',
      type: 'select', defaultValue: 'utf8', width: 104,
      choices: byteFormatChoices(),
    },
    {
      key: 'outputFormat', label: 'Output', labelKey: 'devtools.codec.fields.outputFormat',
      type: 'select', defaultValue: 'base64', width: 104,
      choices: [
        { label: 'Base64', value: 'base64' },
        { label: 'Hex', value: 'hex' },
        { label: 'Base64URL', value: 'base64url' },
        { label: 'OpenSSL', value: 'openssl' },
      ],
    },
  ];
}

function getCipherConfig(spec: SymmetricSpec, ctx: CodecContext): CipherConfig {
  const mode = ctx.options.mode || 'CBC';
  const config: CipherConfig = {
    mode: MODE_MAP[mode] ?? CryptoJS.mode.CBC,
    padding: PADDING_MAP[ctx.options.padding || 'PKCS7'] ?? CryptoJS.pad.Pkcs7,
  };
  if (mode !== 'ECB') config.iv = parseIv(ctx, spec.blockSize);
  return config;
}

function decryptToUtf8(plain: CryptoJS.lib.WordArray): string {
  try {
    return plain.toString(CryptoJS.enc.Utf8);
  } catch {
    return err('devtools.codec.errors.decryptionFailed', 'Decryption failed: wrong key/IV/padding, or plaintext is not UTF-8');
  }
}

async function aesGcm(input: string, ctx: CodecContext, decode: boolean): Promise<string> {
  const key = new Uint8Array(parseKey(ctx, [16, 24, 32]));
  const ivBytes = ctx.iv.trim()
    ? new Uint8Array(parseBytes(ctx.iv, ctx.options.ivFormat || 'utf8'))
    : new Uint8Array(12);
  if (ivBytes.length === 0 || ivBytes.length > 16) {
    return err('devtools.codec.errors.invalidIvLength', 'AES-GCM IV must be 1-16 bytes (12 recommended)');
  }
  const format = ctx.options.outputFormat || 'base64';
  const ciphertext = decode
    ? (format === 'hex' ? hexToBytes(input) : base64ToBytes(input))
    : null;
  const usage: KeyUsage = decode ? 'decrypt' : 'encrypt';
  try {
    const cryptoKey = await crypto.subtle.importKey('raw', toBufferSource(key), { name: 'AES-GCM' }, false, [usage]);
    if (ciphertext) {
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: toBufferSource(ivBytes) }, cryptoKey, toBufferSource(ciphertext),
      );
      return decoder.decode(plain);
    }
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toBufferSource(ivBytes) }, cryptoKey, toBufferSource(encoder.encode(input)),
    );
    return formatBytes(new Uint8Array(encrypted), format);
  } catch (error) {
    if (error instanceof Error && error.message.includes('must be')) throw error;
    return err('devtools.codec.errors.decryptionFailed', 'AES-GCM failed: check key, IV and ciphertext');
  }
}

function createSymmetricTool(spec: SymmetricSpec): CodecTool {
  return {
    key: spec.key,
    label: spec.label,
    category: 'symmetric',
    needKey: true,
    needIV: true,
    options: symmetricOptions(spec),
    encode: async (input, ctx) => {
      if (spec.key === 'aes' && ctx.options.mode === 'GCM') return aesGcm(input, ctx, false);
      const config = getCipherConfig(spec, ctx);
      const key = uint8ToWordArray(new Uint8Array(parseKey(ctx, spec.keyLengths)));
      const cipherParams = spec.cipher.encrypt(input, key, config);
      return serializeCipher(cipherParams, ctx.options.outputFormat || 'base64');
    },
    decode: async (input, ctx) => {
      if (spec.key === 'aes' && ctx.options.mode === 'GCM') return aesGcm(input, ctx, true);
      const config = getCipherConfig(spec, ctx);
      const key = uint8ToWordArray(new Uint8Array(parseKey(ctx, spec.keyLengths)));
      const cipherParams = parseCipher(input, ctx.options.outputFormat || 'base64');
      return decryptToUtf8(spec.cipher.decrypt(cipherParams, key, config));
    },
  };
}

const aesTool = createSymmetricTool({ key: 'aes', label: 'AES', cipher: CryptoJS.AES, blockSize: 16, keyLengths: [16, 24, 32] });
const desTool = createSymmetricTool({ key: 'des', label: 'DES', cipher: CryptoJS.DES, blockSize: 8, keyLengths: [8] });
const tripleDesTool = createSymmetricTool({ key: '3des', label: '3DES', cipher: CryptoJS.TripleDES, blockSize: 8, keyLengths: [16, 24] });

const rc4Tool: CodecTool = {
  key: 'rc4', label: 'RC4', category: 'symmetric', needKey: true,
  options: [
    {
      key: 'keyFormat', label: 'Key format', labelKey: 'devtools.codec.fields.keyFormat',
      type: 'select', defaultValue: 'utf8', choices: byteFormatChoices(),
    },
    {
      key: 'outputFormat', label: 'Output', labelKey: 'devtools.codec.fields.outputFormat',
      type: 'select', defaultValue: 'base64',
      choices: [
        { label: 'Base64', value: 'base64' },
        { label: 'Hex', value: 'hex' },
        { label: 'Base64URL', value: 'base64url' },
        { label: 'OpenSSL', value: 'openssl' },
      ],
    },
  ],
  encode: (input, ctx) => {
    const key = uint8ToWordArray(new Uint8Array(parseKey(ctx)));
    return serializeCipher(CryptoJS.RC4.encrypt(input, key), ctx.options.outputFormat || 'base64');
  },
  decode: (input, ctx) => {
    const key = uint8ToWordArray(new Uint8Array(parseKey(ctx)));
    return decryptToUtf8(CryptoJS.RC4.decrypt(parseCipher(input, ctx.options.outputFormat || 'base64'), key));
  },
};

// ==================== 非对称加密 ====================

function pemToDer(pem: string): Uint8Array {
  const match = /-----BEGIN ([A-Z ]+)-----\s*([\s\S]*?)-----END \1-----/.exec(pem.trim());
  if (!match) return err('devtools.codec.errors.invalidPem', 'Invalid PEM key');
  return base64ToBytes(match[2]);
}

function rsaPaddingOptions(): CodecOption[] {
  return [{
    key: 'padding', label: 'Padding', labelKey: 'devtools.codec.fields.padding',
    type: 'select', defaultValue: 'pkcs1', width: 150,
    choices: [
      { label: 'PKCS#1 v1.5', value: 'pkcs1' },
      { label: 'OAEP (SHA-256)', value: 'oaep' },
    ],
  }];
}

async function rsaOaepDecrypt(input: string, privateKey: string): Promise<string> {
  const match = /-----BEGIN ([A-Z ]+)-----/.exec(privateKey.trim());
  if (match?.[1] !== 'PRIVATE KEY') {
    return err(
      'devtools.codec.errors.oaepPrivateKeyFormat',
      'OAEP decryption needs a PKCS#8 private key (BEGIN PRIVATE KEY). Generate one in this panel or convert your key.',
    );
  }
  try {
    const key = await crypto.subtle.importKey(
      'pkcs8', toBufferSource(pemToDer(privateKey)), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt'],
    );
    const plain = await crypto.subtle.decrypt(
      { name: 'RSA-OAEP' }, key, toBufferSource(base64ToBytes(input.trim())),
    );
    return decoder.decode(plain);
  } catch (error) {
    if (error instanceof Error && error.message.includes('BEGIN PRIVATE KEY')) throw error;
    return err('devtools.codec.errors.rsaFailed', 'RSA-OAEP decryption failed: check private key and ciphertext');
  }
}

const rsaTool: CodecTool = {
  key: 'rsa', label: 'RSA', category: 'asymmetric', needPublicKey: true, needPrivateKey: true,
  options: rsaPaddingOptions(),
  encode: (input, ctx) => {
    if (!ctx.publicKey.trim()) return err('devtools.codec.errors.publicKeyRequired', 'Please enter a public key');
    const rsa = new JSEncrypt();
    rsa.setPublicKey(ctx.publicKey);
    const result = ctx.options.padding === 'oaep' ? rsa.encryptOAEP(input) : rsa.encrypt(input);
    if (!result) return err('devtools.codec.errors.rsaFailed', 'RSA encryption failed: check public key and input length');
    return result;
  },
  decode: async (input, ctx) => {
    if (!ctx.privateKey.trim()) return err('devtools.codec.errors.privateKeyRequired', 'Please enter a private key');
    if (ctx.options.padding === 'oaep') return rsaOaepDecrypt(input, ctx.privateKey);
    const rsa = new JSEncrypt();
    rsa.setPrivateKey(ctx.privateKey);
    const result = rsa.decrypt(input.trim());
    if (!result) return err('devtools.codec.errors.rsaFailed', 'RSA decryption failed: check private key and padding');
    return result;
  },
};

const rsaSignTool: CodecTool = {
  key: 'rsa-sign', label: 'RSA Sign / Verify', labelKey: 'devtools.codec.tools.rsaSign',
  category: 'asymmetric', needPublicKey: true, needPrivateKey: true,
  options: [{
    key: 'signature', label: 'Signature (Base64)', labelKey: 'devtools.codec.fields.signature',
    type: 'input', width: 220, placeholder: 'Paste signature to verify',
  }],
  encode: (input, ctx) => {
    if (!ctx.privateKey.trim()) return err('devtools.codec.errors.privateKeyRequired', 'Please enter a private key');
    const rsa = new JSEncrypt();
    rsa.setPrivateKey(ctx.privateKey);
    const signature = rsa.signSha256(input);
    if (!signature) return err('devtools.codec.errors.rsaFailed', 'RSA sign failed: check private key');
    return signature;
  },
  decode: (input, ctx) => {
    if (!ctx.publicKey.trim()) return err('devtools.codec.errors.publicKeyRequired', 'Please enter a public key');
    if (!ctx.options.signature?.trim()) return err('devtools.codec.errors.signatureRequired', 'Please paste the Base64 signature to verify');
    const rsa = new JSEncrypt();
    rsa.setPublicKey(ctx.publicKey);
    return rsa.verifySha256(input, ctx.options.signature.trim())
      ? tr('devtools.codec.messages.signatureValid', '✅ Signature valid')
      : tr('devtools.codec.messages.signatureInvalid', '❌ Signature invalid');
  },
};

/** 生成 RSA 密钥对（PKCS#8 私钥 + SPKI 公钥），可直接用于 OAEP / JWT RS 算法 */
export async function generateRsaKeyPair(bits: 2048 | 3072 | 4096): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSA-OAEP', modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['encrypt', 'decrypt'],
  );
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const wrap = (label: string, der: Uint8Array) => `-----BEGIN ${label}-----\n${bytesToBase64(der).match(/.{1,64}/g)?.join('\n') ?? ''}\n-----END ${label}-----`;
  return { publicKey: wrap('PUBLIC KEY', spki), privateKey: wrap('PRIVATE KEY', pkcs8) };
}

// ==================== JWT ====================

const JWT_ALGORITHMS = [
  'HS256', 'HS384', 'HS512',
  'RS256', 'RS384', 'RS512',
  'ES256', 'ES384', 'ES512',
];

function jwtOptions(): CodecOption[] {
  return [
    {
      key: 'algorithm', label: 'Algorithm', labelKey: 'devtools.codec.fields.algorithm',
      type: 'select', defaultValue: 'HS256', width: 104,
      choices: JWT_ALGORITHMS.map((algorithm) => ({ label: algorithm, value: algorithm })),
    },
    { key: 'expiresIn', label: 'Expires in (s)', labelKey: 'devtools.codec.fields.expiresIn', type: 'input', width: 120, placeholder: '3600' },
    { key: 'issuer', label: 'Issuer', labelKey: 'devtools.codec.fields.issuer', type: 'input', width: 120, placeholder: 'hellcat' },
    { key: 'audience', label: 'Audience', labelKey: 'devtools.codec.fields.audience', type: 'input', width: 120, placeholder: 'api' },
    { key: 'subject', label: 'Subject', labelKey: 'devtools.codec.fields.subject', type: 'input', width: 120, placeholder: 'user' },
    {
      key: 'ignoreExpiration', label: 'Ignore exp', labelKey: 'devtools.codec.fields.ignoreExpiration',
      type: 'select', defaultValue: 'no', width: 104,
      choices: [{ label: 'No', value: 'no' }, { label: 'Yes', value: 'yes' }],
    },
  ];
}

function jwtSecret(ctx: CodecContext): Uint8Array {
  if (!ctx.key.trim()) return err('devtools.codec.errors.secretKeyRequired', 'Please enter a Secret Key');
  return encoder.encode(ctx.key);
}

async function jwtPrivateKey(ctx: CodecContext, algorithm: string): Promise<CryptoKey> {
  if (!ctx.privateKey.trim()) return err('devtools.codec.errors.privateKeyRequired', 'Please enter a PKCS#8 private key for signing');
  try {
    return await importPKCS8(ctx.privateKey, algorithm);
  } catch {
    return err('devtools.codec.errors.invalidJwtKey', 'Invalid JWT private key: RS/ES requires a PKCS#8 PEM key');
  }
}

async function jwtPublicKey(ctx: CodecContext, algorithm: string): Promise<CryptoKey> {
  if (!ctx.publicKey.trim()) return err('devtools.codec.errors.publicKeyRequired', 'Please enter a public key for verification');
  try {
    return await importSPKI(ctx.publicKey, algorithm);
  } catch {
    return err('devtools.codec.errors.invalidJwtKey', 'Invalid JWT public key: RS/ES requires a SPKI PEM key');
  }
}

function describeClaims(payload: JWTPayload): string {
  const lines: string[] = [];
  const pushTime = (value: number | undefined, name: string) => {
    if (typeof value !== 'number') return;
    const expired = name === 'exp' && value * 1000 < Date.now();
    lines.push(`${name}: ${new Date(value * 1000).toLocaleString()}${expired ? ' (EXPIRED)' : ''}`);
  };
  pushTime(payload.iat, 'iat');
  pushTime(payload.nbf, 'nbf');
  pushTime(payload.exp, 'exp');
  return lines.length ? lines.join('\n') : '(no time claims)';
}

const jwtTool: CodecTool = {
  key: 'jwt', label: 'JWT', category: 'jwt', needKey: true, needPublicKey: true, needPrivateKey: true,
  descriptionKey: 'devtools.codec.descriptions.jwt',
  options: jwtOptions(),
  encode: async (input, ctx) => {
    let payload: JWTPayload;
    try {
      payload = JSON.parse(input) as JWTPayload;
    } catch {
      return err('devtools.codec.errors.invalidJson', 'JWT payload must be valid JSON');
    }
    const algorithm = ctx.options.algorithm || 'HS256';
    const builder = new SignJWT(payload).setProtectedHeader({ alg: algorithm, typ: 'JWT' }).setIssuedAt();
    if (ctx.options.expiresIn?.trim()) {
      const seconds = Number(ctx.options.expiresIn.trim());
      if (!Number.isFinite(seconds)) return err('devtools.codec.errors.invalidExpiresIn', 'Expires in must be a number of seconds');
      builder.setExpirationTime(Math.floor(Date.now() / 1000) + seconds);
    }
    if (ctx.options.issuer?.trim()) builder.setIssuer(ctx.options.issuer.trim());
    if (ctx.options.audience?.trim()) builder.setAudience(ctx.options.audience.trim());
    if (ctx.options.subject?.trim()) builder.setSubject(ctx.options.subject.trim());
    if (algorithm.startsWith('HS')) return builder.sign(jwtSecret(ctx));
    return builder.sign(await jwtPrivateKey(ctx, algorithm));
  },
  decode: async (input, ctx) => {
    const token = input.trim();
    const algorithm = ctx.options.algorithm || 'HS256';
    const header = decodeProtectedHeader(token);
    const payload = decodeJwt(token);
    const verifyOptions = {
      algorithms: [algorithm],
      ignoreExpiration: ctx.options.ignoreExpiration === 'yes',
    };
    const parts = [
      '=== HEADER ===',
      JSON.stringify(header, null, 2),
      '',
      '=== PAYLOAD ===',
      JSON.stringify(payload, null, 2),
      '',
      '=== CLAIMS ===',
      describeClaims(payload),
      '',
      '=== SIGNATURE ===',
    ];
    const hasKey = algorithm.startsWith('HS') ? Boolean(ctx.key.trim()) : Boolean(ctx.publicKey.trim());
    if (!hasKey) {
      parts.push(`⚠️ ${tr('devtools.codec.jwt.skippedVerification', 'No key provided; signature verification skipped')}`);
      return parts.join('\n');
    }
    try {
      const result = algorithm.startsWith('HS')
        ? await jwtVerify(token, jwtSecret(ctx), verifyOptions)
        : await jwtVerify(token, await jwtPublicKey(ctx, algorithm), verifyOptions);
      parts.push(tr('devtools.codec.jwt.signatureVerified', '✅ Signature verified (alg: {{alg}})').replace('{{alg}}', result.protectedHeader.alg ?? algorithm));
    } catch (error) {
      parts.push(`❌ ${tr('devtools.codec.jwt.signatureFailed', 'Signature verification failed: {{message}}').replace('{{message}}', error instanceof Error ? error.message : String(error))}`);
    }
    return parts.join('\n');
  },
};

// ==================== 导出 ====================

export const CODEC_CATEGORIES: { key: CodecCategory; labelKey: string }[] = [
  { key: 'encoding', labelKey: 'devtools.codec.categories.encoding' },
  { key: 'hash', labelKey: 'devtools.codec.categories.hash' },
  { key: 'symmetric', labelKey: 'devtools.codec.categories.symmetric' },
  { key: 'asymmetric', labelKey: 'devtools.codec.categories.asymmetric' },
  { key: 'jwt', labelKey: 'devtools.codec.categories.jwt' },
];

export const ALL_CODEC_TOOLS: CodecTool[] = [
  base64Tool, base64UrlTool, urlTool, hexTool, unicodeTool, htmlEntityTool, base32Tool, base58Tool,
  hashTool, hmacTool,
  aesTool, desTool, tripleDesTool, rc4Tool,
  rsaTool, rsaSignTool,
  jwtTool,
];

/** 初始化工具默认动态参数 */
export function getDefaultOptions(tool?: CodecTool): Record<string, string> {
  return Object.fromEntries((tool?.options ?? []).map((option) => [
    option.key,
    option.defaultValue ?? option.choices?.[0]?.value ?? '',
  ]));
}
