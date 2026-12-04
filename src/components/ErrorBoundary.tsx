import { Component, type ErrorInfo, type ReactNode } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { parseFirestoreErrorMessage } from '../lib/firestoreError';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: parseFirestoreErrorMessage(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleSignOutAndReload = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore sign-out errors during recovery
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <p className="text-xs font-medium text-slate-500">LSA Attendance</p>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">
            Unable to load academy data
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">{this.state.message}</p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2 text-sm font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Reload Page
            </button>
            <button
              type="button"
              onClick={this.handleSignOutAndReload}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }
}
