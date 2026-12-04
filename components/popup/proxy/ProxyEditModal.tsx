import React, { useEffect } from 'react';
import { Modal, Form, Input, Select, InputNumber } from 'antd';
import { useTranslation } from 'react-i18next';
import type { ProxyScheme } from '@/types/proxy';
import { DEFAULT_PORTS } from '@/types/proxy';

interface ProxyEditModalProps {
  open: boolean;
  editingProfile?: {
    name: string;
    scheme: ProxyScheme;
    host: string;
    port: number;
    username?: string;
    password?: string;
    bypassList?: string[];
  } | null;
  onOk: (data: {
    name: string; scheme: ProxyScheme; host: string; port: number;
    username?: string; password?: string; bypassList?: string[];
  }) => void;
  onCancel: () => void;
}

export const ProxyEditModal: React.FC<ProxyEditModalProps> = ({
  open, editingProfile, onOk, onCancel,
}) => {
  const { t } = useTranslation();
  const [form] = Form.useForm();

  useEffect(() => {
    if (open) {
      if (editingProfile) {
        form.setFieldsValue({
          ...editingProfile,
          bypassText: editingProfile.bypassList?.join('\n') ?? '',
        });
      } else {
        form.resetFields();
        form.setFieldsValue({ scheme: 'http', port: 80, bypassText: '' });
      }
    }
  }, [open, editingProfile, form]);

  const handleSchemeChange = (scheme: ProxyScheme) => {
    const currentPort = form.getFieldValue('port');
    const defaults = Object.values(DEFAULT_PORTS);
    if (!currentPort || defaults.includes(currentPort)) {
      form.setFieldValue('port', DEFAULT_PORTS[scheme]);
    }
  };

  return (
    <Modal
      title={editingProfile ? t('popup.proxy.modal.editTitle') : t('popup.proxy.modal.addTitle')}
      open={open}
      onOk={() => form.validateFields().then(values => {
        const { bypassText, ...rest } = values;
        const bypassList = bypassText
          ? bypassText.split('\n').map((s: string) => s.trim()).filter(Boolean)
          : undefined;
        onOk({ ...rest, bypassList });
      })}
      onCancel={onCancel}
      width={360}
      okText={t('common.actions.save')}
      cancelText={t('common.actions.cancel')}
      destroyOnClose
    >
      <Form form={form} layout="vertical" size="small" className="mt-3">
        <Form.Item name="name" label={t('common.fields.name')} rules={[{ required: true, message: t('popup.proxy.validation.nameRequired') }]}>
          <Input placeholder={t('popup.proxy.modal.namePlaceholder')} />
        </Form.Item>
        <div className="flex gap-2">
          <Form.Item name="scheme" label={t('common.fields.protocol')} className="w-28"
            rules={[{ required: true }]}>
            <Select onChange={handleSchemeChange}
              options={[
                { label: 'HTTP', value: 'http' },
                { label: 'HTTPS', value: 'https' },
                { label: 'SOCKS4', value: 'socks4' },
                { label: 'SOCKS5', value: 'socks5' },
              ]}
            />
          </Form.Item>
          <Form.Item name="host" label={t('common.fields.host')} className="flex-1"
            rules={[{ required: true, message: t('popup.proxy.validation.hostRequired') }]}> 
            <Input placeholder="127.0.0.1" />
          </Form.Item>
          <Form.Item name="port" label={t('common.fields.port')} className="w-20"
            rules={[{ required: true, message: t('popup.proxy.validation.portRequired') }]}> 
            <InputNumber min={1} max={65535} className="w-full" />
          </Form.Item>
        </div>
        <div className="flex gap-2">
          <Form.Item name="username" label={t('popup.proxy.modal.usernameOptional')} className="flex-1">
            <Input placeholder={t('popup.proxy.modal.optionalPlaceholder')} />
          </Form.Item>
          <Form.Item name="password" label={t('popup.proxy.modal.passwordOptional')} className="flex-1">
            <Input.Password placeholder={t('popup.proxy.modal.optionalPlaceholder')} />
          </Form.Item>
        </div>
        <div className="text-micro text-orange-400 -mt-1 mb-2">
          {t('popup.proxy.modal.credentialsHint')}
        </div>
        <Form.Item name="bypassText" label={t('popup.proxy.modal.bypassListOptional')}>
          <Input.TextArea
            rows={4}
            placeholder={t('popup.proxy.modal.bypassPlaceholder')}
            className="text-muted"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

