import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/primitives';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'حدث خطأ غير متوقع في الواجهة' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-dvh items-center justify-center bg-slate-50 p-6 dark:bg-slate-950"
        >
          <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-xl dark:border-rose-900 dark:bg-slate-900">
            <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-rose-500" />
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
              حدث عطل مؤقت في العرض
            </h1>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {this.state.message}
            </p>
            <Button className="mt-5" onClick={() => window.location.reload()}>
              <RotateCcw className="h-4 w-4" /> إعادة تحميل التطبيق
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
