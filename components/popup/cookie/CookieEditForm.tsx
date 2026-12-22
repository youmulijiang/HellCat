import React, { useEffect, useCallback } from 'react';
import { Form, Input, Switch, Select, DatePicker, Button } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import type { CookieItem, CookieInput } from '@/hooks/useCookies';

interface CookieEditFormProps {
  /** null 表示新增 */
  cookie: CookieItem | null;
  defaultDomain: string;
  onSave: (cookie: CookieInput) => Promise<void> | void;
  onCancel: () => void;
  saving?: boolean;
}

const SAME_SITE_OPTIONS = [
  { label: 'Unspecified', value: 'unspecified' },
  { label: 'Lax', value: 'lax' },
  { label: 'Strict', value: 'strict' },
  { label: 'None', value: 'no_restriction' },
];

/** Cookie 行内编辑表单（展开态复用） */
export const CookieEditForm: React.FC<CookieEditFormProps> = ({
  cookie,
  defaultDomain,
  onSave,
  onCancel,
  saving,
}) => {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const isEdit = !!cookie;
  const session = Form.useWatch('session', form);
  const hostOnly = Form.useWatch('hostOnly', form);

  useEffect(() => {
    if (cookie) {
      form.setFieldsValue({
        name: cookie.name,
        value: cookie.value,
        domain: cookie.domain.replace(/^\./, ''),
        path: cookie.path,
        secure: cookie.secure,
        httpOnly: cookie.httpOnly,
        sameSite: cookie.sameSite,
        session: cookie.session,
        hostOnly: cookie.hostOnly,
        expirationDate:
          cookie.expirationDate && cookie.expirationDate > 0
            ? dayjs.unix(cookie.expirationDate)
            : null,
      });
    } else {
      form.setFieldsValue({
        name: '',
        value: '',
        domain: defaultDomain.replace(/^\./, ''),
        path: '/',
        secure: false,
        httpOnly: false,
        sameSite: 'lax',
        session: true,
        hostOnly: true,
        expirationDate: null,
      });
    }
  }, [cookie, defaultDomain, form]);

  const handleSubmit = useCallback(async () => {
    const values = await form.validateFields();
    const domain = String(values.domain || '').trim().replace(/^\./, '');
    const next: CookieInput = {
      name: String(values.name || '').trim(),
      value: String(values.value ?? ''),
      domain: hostOnly ? domain : `.${domain}`,
      path: String(values.path || '/').trim() || '/',
      secure: !!values.secure,
      httpOnly: !!values.httpOnly,
      sameSite: values.sameSite,
      hostOnly: !!hostOnly,
      session: !!session,
      expirationDate:
        session || !values.expirationDate
          ? undefined
          : (values.expirationDate as dayjs.Dayjs).unix(),
    };
    await onSave(next);
  }, [form, hostOnly, session, onSave]);

  return (
    <Form form={form} layout="vertical" size="small" className="pt-1">
      <Form.Item
        name="name"
        label={t('common.fields.name')}
        rules={[{ required: true, whitespace: true, message: t('popup.cookie.validation.nameRequired') }]}
        className="mb-1.5"
      >
        <Input placeholder={t('popup.cookie.modal.namePlaceholder')} />
      </Form.Item>
      <Form.Item name="value" label={t('common.fields.value')} className="mb-1.5">
        <Input.TextArea placeholder={t('popup.cookie.modal.valuePlaceholder')} rows={2} />
      </Form.Item>
      <div className="flex gap-2">
        <Form.Item
          name="domain"
          label={t('common.fields.domain')}
          rules={[{ required: true, whitespace: true, message: t('popup.cookie.validation.domainRequired') }]}
          className="flex-1 mb-1.5"
        >
          <Input placeholder=".example.com" />
        </Form.Item>
        <Form.Item
          name="path"
          label={t('common.fields.path')}
          rules={[{ required: true, message: t('popup.cookie.validation.pathRequired') }]}
          className="w-24 mb-1.5"
        >
          <Input placeholder="/" />
        </Form.Item>
      </div>

      {/* 作用域与有效期：hostOnly / session 是浏览器 Cookie 的关键属性 */}
      <div className="flex items-center gap-4 py-1">
        <Form.Item name="hostOnly" label={t('popup.cookie.fields.hostOnly')} valuePropName="checked" className="mb-0">
          <Switch size="small" />
        </Form.Item>
        <Form.Item name="session" label={t('popup.cookie.fields.session')} valuePropName="checked" className="mb-0">
          <Switch size="small" />
        </Form.Item>
      </div>
      <div className="text-micro text-gray-400 -mt-1 mb-1.5 leading-tight">
        {hostOnly
          ? t('popup.cookie.hints.hostOnly')
          : t('popup.cookie.hints.domainScope')}
      </div>

      <div className="flex gap-2">
        <Form.Item name="sameSite" label={t('common.fields.sameSite')} className="flex-1 mb-1.5">
          <Select options={SAME_SITE_OPTIONS} />
        </Form.Item>
        <Form.Item
          name="expirationDate"
          label={t('common.fields.expirationDate')}
          className="flex-1 mb-1.5"
        >
          <DatePicker
            showTime
            className="w-full"
            disabled={!!session}
            placeholder={t('popup.cookie.modal.expirationPlaceholder')}
            format="YYYY-MM-DD HH:mm"
          />
        </Form.Item>
      </div>

      <div className="flex items-center gap-4">
        <Form.Item name="secure" label={t('common.fields.secure')} valuePropName="checked" className="mb-0">
          <Switch size="small" />
        </Form.Item>
        <Form.Item name="httpOnly" label={t('common.fields.httpOnly')} valuePropName="checked" className="mb-0">
          <Switch size="small" />
        </Form.Item>
      </div>

      <div className="flex justify-end gap-2 mt-2 pt-2 border-t border-gray-100">
        <Button size="small" onClick={onCancel}>{t('common.actions.cancel')}</Button>
        <Button size="small" type="primary" loading={saving} onClick={() => void handleSubmit()}>
          {t(isEdit ? 'common.actions.save' : 'common.actions.add')}
        </Button>
      </div>
    </Form>
  );
};
