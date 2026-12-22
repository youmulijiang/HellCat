import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Input, Select, Button, Tabs, message, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  SwapOutlined,
  CopyOutlined,
  ClearOutlined,
  LockOutlined,
  UnlockOutlined,
  KeyOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import {
  ALL_CODEC_TOOLS,
  CODEC_CATEGORIES,
  generateRsaKeyPair,
  getDefaultOptions,
} from './codecTools';
import type { CodecCategory, CodecContext, CodecTool } from './codecTools';

const { TextArea } = Input;
const STORAGE_KEY = 'hellcat_codec_state';

interface StoredCodecState {
  category?: CodecCategory;
  tool?: string;
  options?: Record<string, string>;
}

function readStoredState(): StoredCodecState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredCodecState) : {};
  } catch {
    return {};
  }
}

/**
 * 编码解码 / 加密解密 模块主布局
 */
export const CodecLayout: React.FC = () => {
  const { t } = useTranslation();
  const stored = useMemo(readStoredState, []);
  const initialTool = ALL_CODEC_TOOLS.find((tool) => tool.key === stored.tool)?.key ?? 'base64';

  const [activeCategory, setActiveCategory] = useState<CodecCategory>(stored.category ?? 'encoding');
  const [selectedTool, setSelectedTool] = useState(initialTool);
  const [options, setOptions] = useState<Record<string, string>>(() => ({
    ...getDefaultOptions(ALL_CODEC_TOOLS.find((tool) => tool.key === initialTool)),
    ...(stored.options ?? {}),
  }));
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [iv, setIv] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  const [keySize, setKeySize] = useState('2048');
  const [busy, setBusy] = useState<'encode' | 'decode' | 'generate' | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);

  const currentTool: CodecTool = ALL_CODEC_TOOLS.find((tool) => tool.key === selectedTool) ?? ALL_CODEC_TOOLS[0];
  const categoryTools = ALL_CODEC_TOOLS.filter((tool) => tool.category === activeCategory);

  // 只保存工具选择与参数，不持久化密钥/私钥
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ category: activeCategory, tool: selectedTool, options }));
    } catch {
      // 隐私模式下 localStorage 可能不可用，忽略即可
    }
  }, [activeCategory, selectedTool, options]);

  const copyText = useCallback(async (text: string, successKey: string, failKey: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      message.success(t(successKey));
    } catch {
      message.error(t(failKey));
    }
  }, [t]);

  const run = useCallback(async (action: 'encode' | 'decode') => {
    if (!currentTool || (action === 'decode' && !currentTool.decode)) return;
    if (!input.trim()) {
      message.warning(t('devtools.codec.messages.emptyInput'));
      return;
    }
    setBusy(action);
    const started = performance.now();
    try {
      const ctx: CodecContext = { key: secretKey, iv, publicKey, privateKey, options };
      const result = action === 'encode'
        ? await currentTool.encode(input, ctx)
        : await currentTool.decode!(input, ctx);
      setOutput(result || t('devtools.codec.messages.emptyResult'));
      setElapsed(Math.round(performance.now() - started));
    } catch (err) {
      setOutput(`Error: ${err instanceof Error ? err.message : String(err)}`);
      setElapsed(null);
    } finally {
      setBusy(null);
    }
  }, [currentTool, input, secretKey, iv, publicKey, privateKey, options, t]);

  const handleToolChange = (key: string) => {
    const tool = ALL_CODEC_TOOLS.find((item) => item.key === key);
    setSelectedTool(key);
    setOptions(getDefaultOptions(tool));
    setOutput('');
    setElapsed(null);
  };

  const handleCategoryChange = (category: string) => {
    const next = category as CodecCategory;
    setActiveCategory(next);
    const first = ALL_CODEC_TOOLS.find((tool) => tool.category === next);
    if (first) handleToolChange(first.key);
  };

  const handleSwap = () => {
    if (!output) return;
    setInput(output);
    setOutput('');
    setElapsed(null);
  };

  const handleGenerateKeys = async () => {
    setBusy('generate');
    try {
      const size = Number(keySize) as 2048 | 3072 | 4096;
      const pair = await generateRsaKeyPair(size);
      setPublicKey(pair.publicKey);
      setPrivateKey(pair.privateKey);
      message.success(t('devtools.codec.keyGeneration.success'));
    } catch (err) {
      message.error(t('devtools.codec.keyGeneration.failed', { message: err instanceof Error ? err.message : String(err) }));
    } finally {
      setBusy(null);
    }
  };

  const setOption = (key: string, value: string) => setOptions((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="flex flex-col h-full bg-white">
      {/* 顶部标题栏 */}
      <div className="flex items-center px-3 py-1.5 border-b border-gray-200 bg-[#fafafa]">
        <LockOutlined className="mr-1.5 text-blue-500" />
        <span className="font-semibold text-xs text-gray-700 tracking-wide">CODEC / CRYPTO</span>
        {currentTool.descriptionKey && (
          <span className="ml-2 text-[11px] text-gray-400 flex items-center gap-1">
            <InfoCircleOutlined />
            {t(currentTool.descriptionKey)}
          </span>
        )}
      </div>

      {/* 分类 Tabs */}
      <Tabs
        activeKey={activeCategory}
        onChange={handleCategoryChange}
        size="small"
        className="px-3"
        items={CODEC_CATEGORIES.map((category) => ({ key: category.key, label: t(category.labelKey) }))}
      />

      {/* 工具选择 + 密钥 / IV / 动态参数 */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 border-b border-gray-200 bg-[#fafafa]">
        <Select
          value={selectedTool}
          onChange={handleToolChange}
          size="small"
          style={{ width: 160 }}
          options={categoryTools.map((tool) => ({
            value: tool.key,
            label: tool.labelKey ? t(tool.labelKey) : tool.label,
          }))}
        />

        {currentTool.needKey && (
          <Input.Password
            size="small"
            placeholder={t('devtools.codec.fields.secretKey')}
            value={secretKey}
            onChange={(event) => setSecretKey(event.target.value)}
            style={{ width: 170 }}
            prefix={<LockOutlined />}
          />
        )}

        {currentTool.needIV && (
          <Input
            size="small"
            placeholder={t('devtools.codec.fields.iv')}
            value={iv}
            onChange={(event) => setIv(event.target.value)}
            style={{ width: 150 }}
          />
        )}

        {currentTool.options?.map((option) => {
          const value = options[option.key] ?? option.defaultValue ?? option.choices?.[0]?.value ?? '';
          return (
            <div key={option.key} className="flex items-center gap-1">
              <span className="text-[11px] text-gray-500 whitespace-nowrap">
                {option.labelKey ? t(option.labelKey) : option.label}
              </span>
              {option.type === 'select' ? (
                <Select
                  size="small"
                  style={{ width: option.width ?? 110 }}
                  value={value}
                  onChange={(next) => setOption(option.key, next)}
                  options={option.choices}
                />
              ) : (
                <Input
                  size="small"
                  style={{ width: option.width ?? 120 }}
                  placeholder={option.placeholder}
                  value={value}
                  onChange={(event) => setOption(option.key, event.target.value)}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* 公钥 / 私钥输入 */}
      {(currentTool.needPublicKey || currentTool.needPrivateKey) && (
        <div className="flex gap-2 px-3 py-1.5 border-b border-gray-200">
          {currentTool.needPublicKey && (
            <div className="flex-1">
              <div className="text-[11px] text-gray-500 mb-0.5">{t('devtools.codec.fields.publicKey')}</div>
              <TextArea
                rows={2}
                placeholder="-----BEGIN PUBLIC KEY-----"
                value={publicKey}
                onChange={(event) => setPublicKey(event.target.value)}
                className="!text-xs font-mono"
              />
            </div>
          )}
          {currentTool.needPrivateKey && (
            <div className="flex-1">
              <div className="text-[11px] text-gray-500 mb-0.5">{t('devtools.codec.fields.privateKey')}</div>
              <TextArea
                rows={2}
                placeholder="-----BEGIN PRIVATE KEY-----"
                value={privateKey}
                onChange={(event) => setPrivateKey(event.target.value)}
                className="!text-xs font-mono"
              />
            </div>
          )}
        </div>
      )}

      {/* RSA 密钥对生成 */}
      {activeCategory === 'asymmetric' && (
        <div className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-200 bg-[#fafafa]">
          <KeyOutlined className="text-blue-500" />
          <span className="text-[11px] text-gray-500">{t('devtools.codec.keyGeneration.label')}</span>
          <Select
            size="small"
            value={keySize}
            onChange={setKeySize}
            style={{ width: 90 }}
            options={[2048, 3072, 4096].map((size) => ({ label: String(size), value: String(size) }))}
          />
          <Button size="small" loading={busy === 'generate'} onClick={handleGenerateKeys}>
            {t('devtools.codec.keyGeneration.button')}
          </Button>
        </div>
      )}

      {/* 输入/输出区域 + 操作按钮 */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col border-r border-gray-200">
          <div className="flex items-center justify-between px-3 py-1 text-xs text-gray-500 bg-[#fafafa] border-b border-gray-100">
            <span>Input</span>
            <Button
              type="link"
              size="small"
              className="!h-5 !px-1"
              onClick={() => void copyText(input, 'common.feedback.copySuccess', 'common.feedback.copyFailed')}
            >
              {t('devtools.codec.copyInput')}
            </Button>
          </div>
          <TextArea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                event.preventDefault();
                void run(event.shiftKey ? 'decode' : 'encode');
              }
            }}
            placeholder={t('devtools.codec.inputPlaceholder')}
            className="!flex-1 !border-0 !rounded-none !resize-none font-mono !text-xs"
          />
        </div>

        <div className="flex flex-col items-center justify-center gap-2 px-2 bg-[#fafafa]">
          <Tooltip title={currentTool.oneWay ? t('devtools.codec.generateHash') : t('devtools.codec.encode')}>
            <Button
              type="primary"
              size="small"
              icon={<LockOutlined />}
              loading={busy === 'encode'}
              onClick={() => void run('encode')}
            >
              {currentTool.oneWay ? 'Hash' : 'Encode'}
            </Button>
          </Tooltip>
          {currentTool.decode && (
            <Tooltip title={t('devtools.codec.decode')}>
              <Button
                size="small"
                icon={<UnlockOutlined />}
                loading={busy === 'decode'}
                onClick={() => void run('decode')}
              >
                Decode
              </Button>
            </Tooltip>
          )}
          <Tooltip title={t('devtools.codec.swapInputOutput')}>
            <Button size="small" icon={<SwapOutlined />} onClick={handleSwap} />
          </Tooltip>
          <Tooltip title={t('devtools.codec.copyOutput')}>
            <Button
              size="small"
              icon={<CopyOutlined />}
              onClick={() => void copyText(output, 'common.feedback.copySuccess', 'common.feedback.copyFailed')}
            />
          </Tooltip>
          <Tooltip title={t('common.actions.clear')}>
            <Button
              size="small"
              icon={<ClearOutlined />}
              onClick={() => { setInput(''); setOutput(''); setElapsed(null); }}
            />
          </Tooltip>
        </div>

        <div className="flex-1 flex flex-col">
          <div className="flex items-center justify-between px-3 py-1 text-xs text-gray-500 bg-[#fafafa] border-b border-gray-100">
            <span>Output</span>
            {elapsed !== null && <span>{elapsed} ms</span>}
          </div>
          <TextArea
            value={output}
            readOnly
            placeholder={t('devtools.codec.outputPlaceholder')}
            className="!flex-1 !border-0 !rounded-none !resize-none font-mono !text-xs"
          />
        </div>
      </div>

      <div className="px-3 py-1 text-[10px] text-gray-400 border-t border-gray-100">
        {t('devtools.codec.shortcutHint')}
      </div>
    </div>
  );
};
