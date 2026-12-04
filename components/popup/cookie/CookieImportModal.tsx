import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Input, Switch, Alert, Tag, Typography, Space } from 'antd';
import { useTranslation } from 'react-i18next';
import { parseCookieImport, type CookieImportFormat } from '@/lib/cookieImport';
import type { CookieItem } from '@/hooks/useCookies';

const { Text } = Typography;

interface CookieImportModalProps {
  open: boolean;
  currentDomain: string;
  onCancel: () => void;
  onImport: (cookies: Omit<CookieItem, 'key'>[]) => Promise<number>;
}

const FORMAT_LABELS: Record<CookieImportFormat, string> = {
  json: 'JSON',
  curl: 'cURL',
  headers: 'HTTP Headers',
  cookieString: 'Cookie String',
  empty: '-',
};

export const CookieImportModal: React.FC<CookieImportModalProps> = ({
  open,
  currentDomain,
  onCancel,
  onImport,
}) => {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [domain, setDomain] = useState(currentDomain);
  const [overwriteDomain, setOverwriteDomain] = useState(true);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (open) {
      setText('');
      setDomain(currentDomain);
      setOverwriteDomain(true);
      setImporting(false);
    }
  }, [open, currentDomain]);

  const result = useMemo(() => parseCookieImport(text, currentDomain), [text, currentDomain]);
  const hasCookies = result.cookies.length > 0;

  useEffect(() => {
    if (hasCookies && result.suggestedDomain) {
      setDomain(result.suggestedDomain);
    }
  }, [hasCookies, result.suggestedDomain]);

  const handleImport = async () => {
    if (!hasCookies) return;
    setImporting(true);
    try {
      const items = result.cookies.map((c): Omit<CookieItem, 'key'> => ({
        name: c.name,
        value: c.value,
        domain: overwriteDomain ? domain : c.domain,
        path: c.path,
        secure: c.secure,
        httpOnly: c.httpOnly,
        sameSite: c.sameSite,
        expirationDate: c.expirationDate,
      }));
      await onImport(items);
      onCancel();
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      title={t('popup.cookie.importModal.title')}
      open={open}
      onCancel={onCancel}
      onOk={handleImport}
      okText={t('popup.cookie.importModal.importButton')}
      cancelText={t('common.actions.cancel')}
      okButtonProps={{ disabled: !hasCookies, loading: importing }}
      width={520}
      destroyOnClose
    >
      <div className="flex flex-col gap-3 mt-3">
        <Text type="secondary" className="text-muted">
          {t('popup.cookie.importModal.description')}
        </Text>
        <Input.TextArea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('popup.cookie.importModal.placeholder')}
          rows={7}
          autoSize={{ minRows: 7, maxRows: 12 }}
        />

        {hasCookies ? (
          <Alert
            type="success"
            showIcon
            message={t('popup.cookie.importModal.parsedCount', {
              count: result.cookies.length,
              format: FORMAT_LABELS[result.format],
            })}
          />
        ) : text.trim() ? (
          <Alert type="warning" showIcon message={t('popup.cookie.importModal.noCookies')} />
        ) : null}

        {hasCookies && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Text className="text-muted">{t('popup.cookie.importModal.domainOverride')}</Text>
              <Space size={6}>
                <Text type="secondary" className="text-muted">
                  {t('popup.cookie.importModal.overwrite')}
                </Text>
                <Switch size="small" checked={overwriteDomain} onChange={setOverwriteDomain} />
              </Space>
            </div>
            <Input
              size="small"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              disabled={!overwriteDomain}
              placeholder=".example.com"
            />
            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto rounded border border-gray-100 p-1.5 bg-gray-50/50">
              {result.cookies.map((c, i) => (
                <Tag key={`${c.name}-${i}`} className="m-0 text-muted max-w-full">
                  <span className="font-medium">{c.name}</span>
                  <span className="text-gray-400">=</span>
                  <span className="break-all">{c.value.length > 40 ? `${c.value.slice(0, 40)}…` : c.value}</span>
                </Tag>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
