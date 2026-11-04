import { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}
interface State {
  error: Error | null;
}

/** 捕获页面运行时错误，避免白屏 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, background: '#fff', borderRadius: 8 }}>
          <h3 style={{ color: '#cf1322' }}>页面出错了</h3>
          <p>错误信息：</p>
          <pre style={{ whiteSpace: 'pre-wrap', background: '#f5f5f5', padding: 12, borderRadius: 6 }}>
            {this.state.error.message}
          </pre>
          <p style={{ color: '#888' }}>把这个错误信息截图或复制给我，我来修。</p>
        </div>
      );
    }
    return this.props.children;
  }
}
