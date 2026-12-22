import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Input, Alert, Button, Switch, Space, Typography } from 'antd';
import { ArrowLeftOutlined, ImportOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { parseCookieImport, type CookieImportFormat } from '@/lib/cookieImport';
import type { CookieInput } from '@/hooks/useCookies';

const { Text } = Typography;

interface CookieImportModalProps {
  open: boolean;
  currentDomain: string;
  onCancel: () => void;
  onImport: (cookies: CookieInput[]) => Promise<number>;
}

const FORMAT_LABELS: Record<CookieImportFormat, string> = {
  json: 'JSON',
  netscape: 'Netscape',
  curl: 'cURL',
  headers: 'HTTP Headers',
  cookieString: 'Header String',
  empty: '-',
};

/** 与 Cookie-Editor Import 页一致的多格式示例，作为文本框占位提示 */
const EXAMPLE_PLACEHOLDER = `支持格式：JSON / Header String / Netscape

JSON:
[{"name":"Cookie","value":"text","domain":".example.com","path":"/"}]

Header String:
Cookie=text; Editor=yes

Netscape:
# Netscape HTTP Cookie File
.example.com	TRUE	/	FALSE	0	Cookie	text`;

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
      const items: CookieInput[] = result.cookies.map((c) => {
        const finalDomain = (overwriteDomain ? domain : c.domain).replace(/^\./, '');
        return {
          name: c.name,
          value: c.value,
          domain: finalDomain,
          path: c.path,
          secure: c.secure,
          httpOnly: c.httpOnly,
          sameSite: c.sameSite,
          expirationDate: c.expirationDate,
          hostOnly: c.hostOnly ?? false,
          session: !c.expirationDate,
        };
      });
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
      footer={null}
      width={400}
      centered
      destroyOnClose
    >
      <div className="flex flex-col gap-2">
        <div className="rounded bg-blue-50 text-blue-700 px-2 py-1.5 text-muted">
          {t('popup.cookie.importModal.supportedFormats')}
        </div>

        <Input.TextArea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={EXAMPLE_PLACEHOLDER}
          autoSize={{ minRows: 10, maxRows: 12 }}
          className="text-muted"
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

        {/* HellCat 保留的域名覆盖选项，兼容不同来源的 Cookie */}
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

        <div className="flex gap-2 mt-1">
          <Button block icon={<ArrowLeftOutlined />} onClick={onCancel}>
            {t('popup.cookie.importModal.backButton')}
          </Button>
          <Button
            block
            type="primary"
            icon={<ImportOutlined />}
            loading={importing}
            disabled={!hasCookies}
            onClick={() => void handleImport()}
          >
            {t('popup.cookie.importModal.importButton')}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
