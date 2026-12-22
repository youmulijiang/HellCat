import React, { useState, useMemo, useCallback } from 'react';
import {
  Button,
  Checkbox,
  Input,
  Popover,
  Switch,
  Tooltip,
  message,
} from 'antd';
import {
  ApartmentOutlined,
  ClearOutlined,
  CopyOutlined,
  SearchOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { browser } from 'wxt/browser';
import {
  DORK_ENGINES,
  DORK_TEMPLATES,
  buildDorkQuery,
  buildSearchUrl,
  type DorkEngine,
  type DorkTemplate,
} from '@/config/dork-engines';

/** 每个操作符对应的用户输入状态 */
interface OperatorValue {
  value: string;
  negated: boolean;
}

type OperatorValues = Record<string, OperatorValue>;

/** 创建空的操作符值映射 */
function createEmptyValues(engine: DorkEngine): OperatorValues {
  const values: OperatorValues = {};
  for (const op of engine.operators) {
    values[op.keyword] = { value: '', negated: false };
  }
  return values;
}

export const DorkPanel: React.FC = () => {
  const { t } = useTranslation();
  const [engineId, setEngineId] = useState(DORK_ENGINES[0].id);
  const [operatorValues, setOperatorValues] = useState<OperatorValues>(
    () => createEmptyValues(DORK_ENGINES[0]),
  );
  const [freeText, setFreeText] = useState('');
  const [multiOpen, setMultiOpen] = useState(false);
  const [selectedEngines, setSelectedEngines] = useState<string[]>([]);

  const engine = useMemo(
    () => DORK_ENGINES.find((e) => e.id === engineId) ?? DORK_ENGINES[0],
    [engineId],
  );

  /** 切换引擎时重置表单 */
  const handleEngineChange = useCallback(
    (id: string) => {
      const next = DORK_ENGINES.find((e) => e.id === id) ?? DORK_ENGINES[0];
      setEngineId(id);
      setOperatorValues(createEmptyValues(next));
      setFreeText('');
    },
    [],
  );

  /** 应用快捷模板：只填当前引擎支持的操作符 */
  const handleApplyTemplate = useCallback(
    (template: DorkTemplate) => {
      const next = createEmptyValues(engine);
      for (const op of engine.operators) {
        const value = template.values[op.keyword];
        if (value) next[op.keyword] = { value, negated: false };
      }
      setOperatorValues(next);
      setFreeText(template.freeText ?? '');
    },
    [engine],
  );

  /** 更新单个操作符的值 */
  const updateValue = useCallback((keyword: string, value: string) => {
    setOperatorValues((prev) => ({
      ...prev,
      [keyword]: { ...prev[keyword], value },
    }));
  }, []);

  /** 切换取反 */
  const toggleNegate = useCallback((keyword: string) => {
    setOperatorValues((prev) => ({
      ...prev,
      [keyword]: { ...prev[keyword], negated: !prev[keyword]?.negated },
    }));
  }, []);

  /** 生成的 dork 查询 */
  const query = useMemo(
    () => buildDorkQuery(engine, operatorValues, freeText),
    [engine, operatorValues, freeText],
  );

  /** 复制 */
  const handleCopy = useCallback(() => {
    if (!query) return;
    navigator.clipboard.writeText(query)
      .then(() => message.success(t('common.feedback.copySuccess')))
      .catch(() => message.error(t('common.feedback.copyFailed')));
  }, [query, t]);

  /** 打开搜索 */
  const handleSearch = useCallback(() => {
    if (!query) {
      message.warning(t('popup.dork.messages.inputRequired'));
      return;
    }
    void browser.tabs.create({ url: buildSearchUrl(engine, query) });
  }, [engine, query, t]);

  /** 在多个引擎中打开同一查询 */
  const handleMultiSearch = useCallback(() => {
    if (!query || !selectedEngines.length) return;
    let opened = 0;
    for (const id of selectedEngines) {
      const target = DORK_ENGINES.find((e) => e.id === id);
      if (!target) continue;
      void browser.tabs.create({ url: buildSearchUrl(target, query) });
      opened += 1;
    }
    setMultiOpen(false);
    if (opened > 0) {
      message.success(t('popup.dork.messages.openedEngines', { count: opened }));
    }
  }, [query, selectedEngines, t]);

  /** 清空 */
  const handleClear = useCallback(() => {
    setOperatorValues(createEmptyValues(engine));
    setFreeText('');
  }, [engine]);

  const multiSearchContent = (
    <div className="w-[168px]">
      <div className="text-micro text-gray-400 mb-1">{t('popup.dork.labels.multiSearchHint')}</div>
      <Checkbox.Group
        value={selectedEngines}
        onChange={(values) => setSelectedEngines(values as string[])}
        options={DORK_ENGINES.map((e) => ({ label: e.name, value: e.id }))}
        className="grid grid-cols-2 gap-y-0.5 [&_.ant-checkbox-wrapper]:text-micro"
      />
      <div className="flex justify-end mt-2">
        <Button
          type="primary"
          size="small"
          onClick={handleMultiSearch}
          disabled={!selectedEngines.length || !query}
        >
          {t('common.actions.open')}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* 引擎网格 */}
      <div className="px-2 pt-1.5 pb-1 border-b border-gray-100">
        <div className="flex items-center justify-between mb-1">
          <span className="text-micro text-gray-400">{t('popup.dork.labels.engines')}</span>
          <div className="flex items-center gap-0.5">
            <Tooltip title={t('common.actions.clear')}>
              <Button type="text" size="small" icon={<ClearOutlined />} onClick={handleClear} className="!h-5 !w-5 !min-w-0 !p-0" />
            </Tooltip>
            <Popover content={multiSearchContent} title={t('popup.dork.labels.multiSearch')} open={multiOpen} onOpenChange={setMultiOpen} trigger="click" placement="bottomRight">
              <Tooltip title={t('popup.dork.tooltips.multiSearch')}>
                <Button type="text" size="small" icon={<ApartmentOutlined />} disabled={!query} className="!h-5 !w-5 !min-w-0 !p-0" />
              </Tooltip>
            </Popover>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {DORK_ENGINES.map((item) => {
            const active = item.id === engine.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleEngineChange(item.id)}
                className={`flex items-center gap-1 px-1 py-0.5 rounded border text-left transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 bg-white hover:bg-gray-50 hover:border-gray-300'
                }`}
                title={`${item.name} · ${item.operators.length} ${t('popup.dork.labels.operatorUnit')}`}
              >
                <span
                  className="flex items-center justify-center rounded text-micro font-bold text-white shrink-0"
                  style={{ backgroundColor: item.color, width: 18, height: 18 }}
                >
                  {item.shortName}
                </span>
                <span className={`text-micro truncate ${active ? 'text-blue-700 font-medium' : 'text-gray-600'}`}>
                  {item.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 快捷模板 */}
      <div className="px-2 py-1 border-b border-gray-100">
        <div className="flex items-center gap-1 mb-0.5 text-micro text-gray-400">
          <ThunderboltOutlined />
          <span>{t('popup.dork.labels.templates')}</span>
        </div>
        <div className="flex gap-1 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:h-0">
          {DORK_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => handleApplyTemplate(template)}
              className="shrink-0 px-1.5 py-0.5 rounded-full border border-gray-200 bg-white text-micro text-gray-600 hover:border-blue-400 hover:text-blue-600 transition-colors"
            >
              {t(template.labelKey)}
            </button>
          ))}
        </div>
      </div>

      {/* 操作符表单 */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
        {engine.operators.map((operator) => {
          const entry = operatorValues[operator.keyword];
          const negatable = operator.negatable !== false;
          return (
            <div key={operator.keyword} className="flex items-center gap-1.5">
              {negatable ? (
                <Tooltip title={entry?.negated ? t('popup.dork.tooltips.exclude') : t('popup.dork.tooltips.include')}>
                  <Switch
                    size="small"
                    checked={entry?.negated}
                    onChange={() => toggleNegate(operator.keyword)}
                    checkedChildren="-"
                    unCheckedChildren="+"
                    className="flex-shrink-0"
                  />
                </Tooltip>
              ) : (
                <span className="w-[44px] flex-shrink-0" />
              )}
              <Tooltip title={`${operator.keyword}:`} placement="topLeft">
                <span className="text-muted text-gray-500 w-[74px] text-right flex-shrink-0 truncate">
                  {t(operator.labelKey)}
                </span>
              </Tooltip>
              <Input
                size="small"
                placeholder={t(operator.placeholderKey)}
                value={entry?.value ?? ''}
                onChange={(e) => updateValue(operator.keyword, e.target.value)}
                className="flex-1 min-w-0"
              />
            </div>
          );
        })}

        {/* 自由文本 */}
        <div className="flex items-center gap-1.5 pt-1 border-t border-gray-100">
          <span className="w-[44px] flex-shrink-0" />
          <span className="text-muted text-gray-500 w-[74px] text-right flex-shrink-0">
            {t('popup.dork.labels.freeText')}
          </span>
          <Input
            size="small"
            placeholder={t('popup.dork.placeholders.freeText')}
            value={freeText}
            onChange={(e) => setFreeText(e.target.value)}
            className="flex-1 min-w-0"
          />
        </div>
      </div>

      {/* 底部预览与操作 */}
      <div className="px-2 py-1.5 border-t border-gray-100 bg-gray-50/50 shrink-0">
        <div className="flex items-center justify-between mb-0.5">
          <span className="text-micro text-gray-400">{t('popup.dork.labels.generatedQuery')}</span>
        </div>
        <div
          className={`text-body font-mono bg-white border border-gray-200 rounded px-2 py-1 min-h-[28px] max-h-16 overflow-y-auto break-all text-gray-700 ${
            query ? 'cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 transition-colors select-all' : ''
          }`}
          onClick={query ? handleCopy : undefined}
          title={query ? t('popup.dork.tooltips.clickToCopy') : undefined}
        >
          {query || <span className="text-gray-300 italic">{t('popup.dork.emptyPreview')}</span>}
        </div>
        <div className="flex items-center gap-1 mt-1.5">
          <Button size="small" icon={<CopyOutlined />} onClick={handleCopy} disabled={!query} className="flex-1">
            {t('common.actions.copy')}
          </Button>
          <Button type="primary" size="small" icon={<SearchOutlined />} onClick={handleSearch} disabled={!query} className="flex-1">
            {t('common.actions.search')}
          </Button>
        </div>
      </div>
    </div>
  );
};
