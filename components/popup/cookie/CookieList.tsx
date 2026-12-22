import React, { useState } from 'react';
import { Tag, Tooltip, Empty, Spin, Popconfirm } from 'antd';
import {
  DeleteOutlined,
  CopyOutlined,
  DownOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { CookieItem, CookieInput } from '@/hooks/useCookies';
import { CookieEditForm } from './CookieEditForm';

interface CookieListProps {
  cookies: CookieItem[];
  loading: boolean;
  currentDomain: string;
  /** 新增模式：在列表顶部显示表单 */
  adding: boolean;
  onAddSave: (cookie: CookieInput) => Promise<void>;
  onAddCancel: () => void;
  onSave: (oldCookie: CookieItem, next: CookieInput) => Promise<void>;
  onDelete: (cookie: CookieItem) => void;
  onCopyValue: (cookie: CookieItem) => void;
}

/** 过期时间格式化为简短摘要 */
function formatExpiration(cookie: CookieItem): string {
  if (cookie.session || !cookie.expirationDate || cookie.expirationDate <= 0) return 'Session';
  const date = new Date(cookie.expirationDate * 1000);
  if (Number.isNaN(date.getTime())) return 'Session';
  return date.toLocaleString();
}

export const CookieList: React.FC<CookieListProps> = ({
  cookies,
  loading,
  currentDomain,
  adding,
  onAddSave,
  onAddCancel,
  onSave,
  onDelete,
  onCopyValue,
}) => {
  const { t } = useTranslation();
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Spin size="small" tip={t('common.status.loading')} />
      </div>
    );
  }

  if (cookies.length === 0 && !adding) {
    return <Empty description={t('popup.cookie.empty')} className="py-6" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  const handleSave = async (oldCookie: CookieItem, next: CookieInput) => {
    setSavingKey(oldCookie.key);
    try {
      await onSave(oldCookie, next);
      setExpandedKey(null);
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="flex flex-col gap-1 p-2">
      {adding && (
        <div className="rounded-md border border-blue-200 bg-blue-50/30 px-2 py-1.5">
          <CookieEditForm
            cookie={null}
            defaultDomain={currentDomain}
            onSave={onAddSave}
            onCancel={onAddCancel}
          />
        </div>
      )}

      {cookies.map((cookie) => {
        const expanded = expandedKey === cookie.key;
        return (
          <div
            key={cookie.key}
            className={`rounded-md border transition-colors ${
              expanded ? 'border-blue-200 bg-white' : 'border-transparent hover:border-gray-200 hover:bg-gray-50'
            }`}
          >
            {/* 折叠态：整行可点击展开 */}
            <div
              className="flex items-center gap-1 px-2 py-1.5 cursor-pointer"
              onClick={() => setExpandedKey(expanded ? null : cookie.key)}
              role="button"
              aria-expanded={expanded}
            >
              <span className="text-gray-400 shrink-0">
                {expanded ? <DownOutlined style={{ fontSize: 10 }} /> : <RightOutlined style={{ fontSize: 10 }} />}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-body font-medium text-gray-800 break-all">
                    {cookie.name}
                  </span>
                  {cookie.secure && <Tag color="green" className="text-micro leading-tight px-1 py-0 m-0">S</Tag>}
                  {cookie.httpOnly && <Tag color="orange" className="text-micro leading-tight px-1 py-0 m-0">H</Tag>}
                  {!cookie.hostOnly && <Tag className="text-micro leading-tight px-1 py-0 m-0">域</Tag>}
                  {cookie.session && <Tag className="text-micro leading-tight px-1 py-0 m-0">会话</Tag>}
                </div>
                <Tooltip title={cookie.value} placement="topLeft" mouseEnterDelay={0.5}>
                  <div className="text-muted text-gray-500 truncate mt-0.5">
                    {cookie.value || <span className="text-gray-300 italic">(空值)</span>}
                  </div>
                </Tooltip>
                <div className="text-micro text-gray-400 truncate mt-0.5">
                  {cookie.domain}{cookie.path} · {formatExpiration(cookie)}
                </div>
              </div>
              {/* 常驻操作按钮（不依赖 hover） */}
              <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                <Tooltip title={t('popup.cookie.tooltips.copyValue')}>
                  <button
                    onClick={() => onCopyValue(cookie)}
                    className="p-1 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded transition-colors cursor-pointer border-none bg-transparent"
                  >
                    <CopyOutlined style={{ fontSize: 12 }} />
                  </button>
                </Tooltip>
                <Popconfirm
                  title={t('popup.cookie.confirmDelete', { name: cookie.name })}
                  onConfirm={() => onDelete(cookie)}
                  okText={t('common.actions.confirm')}
                  cancelText={t('common.actions.cancel')}
                >
                  <Tooltip title={t('common.actions.delete')}>
                    <button className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors cursor-pointer border-none bg-transparent">
                      <DeleteOutlined style={{ fontSize: 12 }} />
                    </button>
                  </Tooltip>
                </Popconfirm>
              </div>
            </div>

            {/* 展开态：行内编辑表单 */}
            {expanded && (
              <div className="px-2 pb-2 border-t border-gray-100" onClick={(e) => e.stopPropagation()}>
                <CookieEditForm
                  cookie={cookie}
                  defaultDomain={currentDomain}
                  onSave={(next) => handleSave(cookie, next)}
                  onCancel={() => setExpandedKey(null)}
                  saving={savingKey === cookie.key}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
