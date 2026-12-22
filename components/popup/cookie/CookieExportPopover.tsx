import React, { useState } from 'react';
import { Button, Popover, Tooltip } from 'antd';
import { ExportOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { CookieExportFormat } from '@/lib/cookieExport';

interface CookieExportPopoverProps {
  onExport: (format: CookieExportFormat) => void;
  disabled?: boolean;
}

/** 参考 Cookie-Editor 的 Export As 菜单：JSON / Header String / Netscape */
export const CookieExportPopover: React.FC<CookieExportPopoverProps> = ({ onExport, disabled }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  const handleExport = (format: CookieExportFormat) => {
    setOpen(false);
    onExport(format);
  };

  const content = (
    <div className="w-[248px]">
      <div className="text-body font-medium text-gray-700 mb-2">
        {t('popup.cookie.exportMenu.title')}
      </div>
      <div className="flex gap-1">
        <Button
          size="small"
          className="text-micro px-1 flex-1"
          onClick={() => handleExport('json')}
        >
          {t('popup.cookie.exportMenu.json')}
        </Button>
        <Button
          size="small"
          className="text-micro px-1 flex-1"
          onClick={() => handleExport('headerString')}
        >
          {t('popup.cookie.exportMenu.headerString')}
        </Button>
        <Button
          size="small"
          className="text-micro px-1 flex-1"
          onClick={() => handleExport('netscape')}
        >
          {t('popup.cookie.exportMenu.netscape')}
        </Button>
      </div>
    </div>
  );

  return (
    <Popover content={content} trigger="click" placement="bottomRight" open={open} onOpenChange={setOpen}>
      <Tooltip title={t('popup.cookie.tooltips.export')}>
        <Button type="text" size="small" icon={<ExportOutlined />} disabled={disabled} />
      </Tooltip>
    </Popover>
  );
};
