import React, { useState } from 'react';
import { Button, message, Popconfirm, Input, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  PlusOutlined,
  DeleteOutlined,
  CopyOutlined,
  ReloadOutlined,
  ImportOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  useCookies,
  type CookieItem,
  type CookieInput,
  type CookieImportResult,
} from '@/hooks/useCookies';
import { serializeCookies, type CookieExportFormat } from '@/lib/cookieExport';
import { CookieList } from './CookieList';
import { CookieImportModal } from './CookieImportModal';
import { CookieExportPopover } from './CookieExportPopover';

const EXPORT_FORMAT_LABELS: Record<CookieExportFormat, string> = {
  json: 'JSON',
  headerString: 'Header String',
  netscape: 'Netscape',
};

export const CookiePanel: React.FC = () => {
  const { t } = useTranslation();
  const {
    cookies,
    currentDomain,
    loading,
    loadCookies,
    removeCookie,
    removeAllCookies,
    setCookie,
    updateCookie,
    importCookieItems,
  } = useCookies();

  const [adding, setAdding] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');

  const filteredCookies = searchKeyword
    ? cookies.filter((c) =>
        [c.name, c.value, c.domain, c.path].some((field) =>
          field.toLowerCase().includes(searchKeyword.toLowerCase()),
        ),
      )
    : cookies;

  const handleAddSave = async (cookie: CookieInput) => {
    try {
      await setCookie(cookie);
      setAdding(false);
      message.success(t('common.feedback.saveSuccess'));
    } catch {
      message.error(t('common.feedback.saveFailed'));
    }
  };

  const handleSave = async (oldCookie: CookieItem, next: CookieInput) => {
    try {
      await updateCookie(oldCookie, next);
      message.success(t('common.feedback.saveSuccess'));
    } catch {
      message.error(t('common.feedback.saveFailed'));
    }
  };

  const handleDelete = async (cookie: CookieItem) => {
    await removeCookie(cookie);
    message.success(t('common.feedback.deleteSuccess'));
  };

  /** 统一剪贴板写入，失败时不误报成功 */
  const copyToClipboard = async (
    text: string,
    successKey: string,
    params?: Record<string, string | number>,
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success(t(successKey, params));
    } catch {
      message.error(t('common.feedback.copyFailed'));
    }
  };

  const handleCopyValue = (cookie: CookieItem) => {
    void copyToClipboard(cookie.value, 'common.feedback.copySuccess');
  };

  const handleCopyAll = () => {
    const text = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    void copyToClipboard(text, 'popup.cookie.messages.copiedAll');
  };

  /** 按 Cookie-Editor 的三种格式导出到剪贴板 */
  const handleExport = (format: CookieExportFormat) => {
    const text = serializeCookies(cookies, format);
    void copyToClipboard(text, 'popup.cookie.messages.exportedFormat', {
      format: EXPORT_FORMAT_LABELS[format],
    });
  };

  /** 显示导入结果：成功数 + 失败明细 */
  const showImportResult = (result: CookieImportResult) => {
    if (result.failed.length) {
      message.warning(
        t('popup.cookie.messages.importedWithFailures', {
          count: result.succeeded,
          failed: result.failed.join(', '),
        }),
      );
    } else {
      message.success(t('popup.cookie.messages.importedCount', { count: result.succeeded }));
    }
  };

  /** 从请求头 / cURL / Cookie 字符串导入 */
  const handleImportParsed = async (items: CookieInput[]): Promise<number> => {
    const result = await importCookieItems(items);
    showImportResult(result);
    return result.succeeded;
  };

  const handleDeleteAll = async () => {
    await removeAllCookies();
    message.success(t('popup.cookie.messages.deletedAll'));
  };

  return (
    <div className="flex flex-col h-full">
      {/* 域名信息 + 精简操作栏 */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 bg-gray-50/50">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-muted font-medium text-gray-700 truncate">
            {currentDomain || t('popup.cookie.unknownDomain')}
          </span>
          <span className="text-micro text-gray-400 shrink-0">
            {searchKeyword ? `${filteredCookies.length}/${cookies.length}` : `(${cookies.length})`}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <Tooltip title={t('common.actions.refresh')}>
            <Button type="text" size="small" icon={<ReloadOutlined />} onClick={() => void loadCookies()} />
          </Tooltip>
          <Tooltip title={t('common.actions.add')}>
            <Button type="text" size="small" icon={<PlusOutlined />} onClick={() => setAdding((v) => !v)} />
          </Tooltip>
          <Tooltip title={t('popup.cookie.tooltips.copyAll')}>
            <Button type="text" size="small" icon={<CopyOutlined />} onClick={handleCopyAll} />
          </Tooltip>
          <Tooltip title={t('popup.cookie.tooltips.import')}>
            <Button
              type="text"
              size="small"
              icon={<ImportOutlined />}
              onClick={() => setImportModalOpen(true)}
            />
          </Tooltip>
          <CookieExportPopover onExport={handleExport} disabled={cookies.length === 0} />
          <Popconfirm
            title={t('popup.cookie.confirmDeleteAllCount', { count: cookies.length })}
            onConfirm={handleDeleteAll}
            okText={t('common.actions.confirm')}
            cancelText={t('common.actions.cancel')}
          >
            <Tooltip title={t('popup.cookie.tooltips.deleteAll')}>
              <Button type="text" size="small" danger icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </div>
      </div>

      {/* 搜索栏 */}
      <div className="px-3 py-1.5 border-b border-gray-100">
        <Input
          size="small"
          placeholder={t('popup.cookie.searchPlaceholder')}
          prefix={<SearchOutlined className="text-gray-300" />}
          value={searchKeyword}
          onChange={(e) => setSearchKeyword(e.target.value)}
          allowClear
        />
      </div>

      {/* Cookie 列表（行内展开编辑） */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <CookieList
          cookies={filteredCookies}
          loading={loading}
          currentDomain={currentDomain}
          adding={adding}
          onAddSave={handleAddSave}
          onAddCancel={() => setAdding(false)}
          onSave={handleSave}
          onDelete={(cookie) => void handleDelete(cookie)}
          onCopyValue={handleCopyValue}
        />
      </div>

      <CookieImportModal
        open={importModalOpen}
        currentDomain={currentDomain}
        onCancel={() => setImportModalOpen(false)}
        onImport={handleImportParsed}
      />
    </div>
  );
};
