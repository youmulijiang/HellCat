import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Empty,
  Input,
  Segmented,
  Tag,
  Tooltip,
  message,
} from 'antd';
import {
  AppstoreOutlined,
  CodeOutlined,
  CopyOutlined,
  DownOutlined,
  FileOutlined,
  GlobalOutlined,
  ReloadOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { FingerprintItem, InfoItem, ScanResults } from '@/types/info-collect';
import {
  SCAN_SECTION_GROUPS,
  SCAN_SECTION_KEYS,
  createEmptyScanResults,
  normalizeScanResults,
} from '@/types/info-collect';
import { FINGER_TYPE_LABELS } from '@/config/info-collect-fingerprints';

/** 各分类标签颜色 */
const SECTION_COLORS: Record<string, string> = {
  fingers: 'purple',
  domains: 'blue',
  absoluteApis: 'cyan',
  apis: 'geekblue',
  ips: 'orange',
  phones: 'red',
  emails: 'green',
  idcards: 'volcano',
  jwts: 'purple',
  cookies: 'magenta',
  credentials: 'magenta',
  idKeys: 'gold',
  companies: 'volcano',
  urls: 'lime',
  githubUrls: 'purple',
  routes: 'cyan',
  jsFiles: 'default',
  vueFiles: 'geekblue',
  imageFiles: 'default',
  docFiles: 'default',
  moduleFiles: 'default',
  thirdPartyLibs: 'blue',
  windowsPaths: 'orange',
};

/** 分组图标 */
const GROUP_ICONS: Record<string, React.ReactNode> = {
  tech: <CodeOutlined />,
  assets: <GlobalOutlined />,
  sensitive: <SafetyCertificateOutlined />,
  files: <FileOutlined />,
};

/** 指纹条目的可搜索文本 */
function fingerprintText(item: FingerprintItem): string {
  return [
    item.name, item.type, item.category, item.kind, item.confidence,
    item.version, item.detail, item.source, item.description,
  ].filter(Boolean).join(' ');
}

export const InfoCollectPanel: React.FC = () => {
  const { t } = useTranslation();
  const [results, setResults] = useState<ScanResults>(createEmptyScanResults());
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  /** 当前面板对应的活动标签页，用于过滤其他标签页 content script 的广播 */
  const activeTabIdRef = useRef<number | undefined>(undefined);

  /** 从 content script 获取扫描结果 */
  const fetchResults = useCallback(async () => {
    try {
      setLoading(true);
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) return;
      activeTabIdRef.current = tab.id;
      // 先触发按需扫描（content script 默认不自动扫描，打开面板才开始）
      await browser.tabs.sendMessage(tab.id, { action: 'startInfoCollect' }).catch(() => undefined);
      const response = await browser.tabs.sendMessage(tab.id, {
        action: 'getInfoCollectResults',
      });
      if (response?.results) {
        setResults(normalizeScanResults(response.results));
        setProgress(typeof response.progress === 'number' ? response.progress : 0);
      }
    } catch {
      /* content script 可能未加载 */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchResults();
    const listener = (
      msg: unknown,
      sender: { tab?: { id?: number } } | undefined,
    ) => {
      if (!msg || typeof msg !== 'object') return;
      const message = msg as { action?: unknown; results?: unknown; progress?: unknown };
      if (message.action !== 'infoCollectUpdate') return;
      // content script 用 runtime.sendMessage 广播，其他标签页的结果也会到达 Popup。
      // 只接受当前活动标签页的更新，避免串数据或旧版脚本的异常结构触发渲染错误。
      if (sender?.tab?.id == null || sender.tab.id !== activeTabIdRef.current) return;
      setResults(normalizeScanResults(message.results));
      setProgress(typeof message.progress === 'number' ? message.progress : 0);
    };
    browser.runtime.onMessage.addListener(listener);
    // Popup 打开期间切换标签页时，同步数据源到新活动标签页
    const handleActivated = () => { void fetchResults(); };
    browser.tabs.onActivated.addListener(handleActivated);
    return () => {
      browser.runtime.onMessage.removeListener(listener);
      browser.tabs.onActivated.removeListener(handleActivated);
    };
  }, [fetchResults]);

  const stats = useMemo(() => {
    let total = 0;
    let categories = 0;
    for (const key of SCAN_SECTION_KEYS) {
      const count = results[key]?.length ?? 0;
      total += count;
      if (count > 0) categories += 1;
    }
    return { total, categories, fingers: results.fingers?.length ?? 0 };
  }, [results]);

  const copyText = useCallback((text: string, successKey: string, params?: Record<string, unknown>) => {
    navigator.clipboard.writeText(text)
      .then(() => message.success(t(successKey, params)))
      .catch(() => message.error(t('common.feedback.copyFailed')));
  }, [t]);

  /** 复制分类下所有值 */
  const copySection = (key: keyof ScanResults) => {
    const values = (results[key] ?? [])
      .map((item) => {
        if (key === 'fingers') {
          const fp = item as FingerprintItem;
          const version = fp.version || fp.detail;
          return version ? `${fp.name} (${version})` : fp.name;
        }
        return (item as InfoItem).value;
      })
      .join('\n');
    if (!values) return;
    copyText(values, 'popup.infoCollect.messages.copiedSection', { count: results[key]?.length ?? 0 });
  };

  const toggleSection = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const matchesSearch = (key: keyof ScanResults, item: InfoItem | FingerprintItem) => {
    if (!searchKeyword) return true;
    if (key === 'fingers') {
      return fingerprintText(item as FingerprintItem).toLowerCase().includes(searchKeyword.toLowerCase());
    }
    return (item as InfoItem).value.toLowerCase().includes(searchKeyword.toLowerCase());
  };

  const renderItem = (key: keyof ScanResults, item: InfoItem | FingerprintItem, idx: number) => {
    if (key === 'fingers') {
      const fp = item as FingerprintItem;
      const confidenceColor = fp.confidence === '高' ? 'green' : fp.confidence === '中' ? 'gold' : 'default';
      const extra = [fp.category, fp.kind].filter(Boolean).join(' / ');
      return (
        <div key={idx} className="flex items-center gap-1.5 px-1 py-1 hover:bg-gray-50 rounded text-body">
          <Tooltip title={`${extra || fp.description}\n${fp.source}`}>
            <span className="font-medium truncate max-w-[92px] shrink-0">{fp.name}</span>
          </Tooltip>
          <Tag className="m-0 text-micro shrink-0 max-w-[90px] truncate" title={extra}>
            {fp.category || FINGER_TYPE_LABELS[fp.type] || fp.type}
          </Tag>
          {fp.confidence && (
            <Tag color={confidenceColor} className="m-0 text-micro shrink-0">{fp.confidence}</Tag>
          )}
          {(fp.version || fp.detail) && (
            <span className="text-muted truncate flex-1" title={fp.version || fp.detail}>
              {fp.version ? `v${fp.version}` : fp.detail}
            </span>
          )}
          <Tooltip title={fp.source}>
            <span className="text-micro text-gray-400 truncate max-w-[72px] shrink-0">{fp.source}</span>
          </Tooltip>
        </div>
      );
    }
    const info = item as InfoItem;
    return (
      <div key={idx} className="flex items-center justify-between group px-1 py-0.5 hover:bg-gray-50 rounded text-body">
        <Tooltip title={t('popup.infoCollect.tooltips.source', { source: info.source })} placement="topLeft">
          <span className="truncate flex-1 mr-2 cursor-default">{info.value}</span>
        </Tooltip>
        <CopyOutlined
          className="text-gray-300 group-hover:text-blue-500 cursor-pointer flex-shrink-0"
          onClick={() => copyText(info.value, 'common.feedback.copySuccess')}
        />
      </div>
    );
  };

  const renderSection = (key: keyof ScanResults) => {
    const items = (results[key] ?? []).filter((item) => matchesSearch(key, item));
    if (!items.length) return null;
    const isCollapsed = collapsed.has(key);
    return (
      <div key={key} className="border border-gray-200 rounded-md mb-1.5 overflow-hidden">
        <div
          className="flex items-center justify-between px-2 py-1.5 bg-gray-50 cursor-pointer hover:bg-gray-100"
          onClick={() => toggleSection(key)}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {isCollapsed
              ? <RightOutlined className="text-micro text-gray-400" />
              : <DownOutlined className="text-micro text-gray-400" />}
            <span className="text-body truncate">{t(`popup.infoCollect.sections.${key}`)}</span>
            <Tag color={SECTION_COLORS[key]} className="m-0 text-micro">{items.length}</Tag>
          </div>
          <Tooltip title={t('popup.infoCollect.tooltips.copyAll')}>
            <CopyOutlined
              className="text-gray-400 hover:text-blue-500"
              onClick={(e) => { e.stopPropagation(); copySection(key); }}
            />
          </Tooltip>
        </div>
        {!isCollapsed && (
          <div className="max-h-44 overflow-y-auto px-1 py-1">
            {items.map((item, idx) => renderItem(key, item, idx))}
          </div>
        )}
      </div>
    );
  };

  const groupOptions = [
    { label: t('popup.infoCollect.groups.all'), value: 'all' },
    ...SCAN_SECTION_GROUPS.map((group) => ({ label: t(group.labelKey), value: group.key })),
  ];

  const visibleGroups = SCAN_SECTION_GROUPS.filter(
    (group) => activeGroup === 'all' || group.key === activeGroup,
  );

  return (
    <div className="flex flex-col h-full gap-1.5">
      {/* 搜索与刷新 */}
      <div className="flex items-center gap-1.5">
        <Input
          size="small"
          placeholder={t('popup.infoCollect.searchPlaceholder')}
          prefix={<SearchOutlined className="text-gray-400" />}
          value={searchKeyword}
          onChange={(e) => setSearchKeyword(e.target.value)}
          allowClear
          className="flex-1"
        />
        <Button size="small" icon={<ReloadOutlined spin={loading} />} onClick={fetchResults}>
          {t('common.actions.refresh')}
        </Button>
      </div>

      {/* 统计概览 */}
      <div className="flex items-center gap-1.5">
        <div className="flex-1 bg-blue-50 rounded px-2 py-1">
          <div className="text-micro text-gray-500">{t('popup.infoCollect.overview.total')}</div>
          <div className="text-body font-medium">{stats.total}</div>
        </div>
        <div className="flex-1 bg-cyan-50 rounded px-2 py-1">
          <div className="text-micro text-gray-500">{t('popup.infoCollect.overview.categories')}</div>
          <div className="text-body font-medium">{stats.categories}</div>
        </div>
        <div className="flex-1 bg-purple-50 rounded px-2 py-1">
          <div className="text-micro text-gray-500">{t('popup.infoCollect.overview.fingers')}</div>
          <div className="text-body font-medium">{stats.fingers}</div>
        </div>
        <div className="flex-1 bg-gray-50 rounded px-2 py-1">
          <div className="text-micro text-gray-500">{t('popup.infoCollect.overview.progress')}</div>
          <div className="text-body font-medium">{progress}%</div>
        </div>
      </div>

      {/* 分组切换 */}
      <Segmented
        size="small"
        block
        options={groupOptions}
        value={activeGroup}
        onChange={(value) => setActiveGroup(String(value))}
      />

      {/* 分类结果 */}
      <div className="flex-1 overflow-y-auto pr-0.5">
        {visibleGroups.map((group) => {
          const sections = group.sections.filter((key) =>
            (results[key] ?? []).some((item) => matchesSearch(key, item)),
          );
          if (!sections.length) return null;
          const groupCount = sections.reduce((sum, key) => sum + (results[key]?.length ?? 0), 0);
          return (
            <div key={group.key} className="mb-2">
              <div className="flex items-center gap-1.5 px-0.5 py-1 text-muted">
                {GROUP_ICONS[group.key] ?? <AppstoreOutlined />}
                <span>{t(group.labelKey)}</span>
                <span className="text-micro text-gray-400">({groupCount})</span>
              </div>
              {sections.map((key) => renderSection(key))}
            </div>
          );
        })}
        {stats.total === 0 && !loading && (
          <Empty description={t('popup.infoCollect.empty')} className="mt-8" />
        )}
      </div>
    </div>
  );
};
