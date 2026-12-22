/**
 * 全局错误边界
 *
 * React 中任意子组件渲染抛错（含 React.lazy 分包加载失败）都会卸载整棵组件树，
 * 在 Popup/DevTools 这种单页小窗口里表现为整窗白屏。此组件把异常限制在局部，
 * 展示可重试的降级界面，避免用户遇到无提示的白屏。
 */
import React from 'react';
import i18n from '@/lib/i18n';

const TEXT = {
  zh: {
    title: '界面加载失败',
    description: '发生了意外错误，可尝试重新加载。若持续出现，请检查浏览器控制台。',
    retry: '重新加载',
    detail: '错误详情',
  },
  en: {
    title: 'Failed to load interface',
    description: 'An unexpected error occurred. Try reloading. Check the browser console if it persists.',
    retry: 'Reload',
    detail: 'Error details',
  },
};

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Hellcat] 界面渲染异常:', error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ error: null });
  };

  private toggleDetail = (): void => {
    const el = document.getElementById('hellcat-error-detail');
    if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
  };

  render(): React.ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    const text = i18n.resolvedLanguage?.startsWith('zh') ? TEXT.zh : TEXT.en;
    return (
      <div
        style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          height: '100%', minHeight: 200, padding: 16, textAlign: 'center', gap: 10,
        }}
      >
        <div style={{ fontSize: 28, lineHeight: 1 }}>⚠️</div>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#1f2937' }}>{text.title}</div>
        <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.6 }}>{text.description}</div>
        <button
          type="button"
          onClick={this.handleRetry}
          style={{
            fontSize: 12, padding: '4px 14px', border: '1px solid #1677ff', borderRadius: 4,
            color: '#1677ff', background: 'transparent', cursor: 'pointer',
          }}
        >
          {text.retry}
        </button>
        <button
          type="button"
          onClick={this.toggleDetail}
          style={{ fontSize: 11, color: '#9ca3af', background: 'none', border: 'none', cursor: 'pointer' }}
        >
          {text.detail}
        </button>
        <pre
          id="hellcat-error-detail"
          style={{
            display: 'none', width: '100%', maxHeight: 160, overflow: 'auto', margin: 0,
            fontSize: 10, color: '#ef4444', textAlign: 'left', whiteSpace: 'pre-wrap', wordBreak: 'break-all',
          }}
        >
          {error.message}
        </pre>
      </div>
    );
  }
}
