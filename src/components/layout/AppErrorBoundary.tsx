import { Component, type ReactNode } from 'react';

export interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export const GENERIC_PRODUCTION_ERROR_TITLE = 'Something interrupted this screen';
export const GENERIC_PRODUCTION_ERROR_BODY =
  'Your saved entries stay safe in your browser storage. Reload the page to continue.';

/**
 * Production-safe error boundary.
 * Always displays a generic recovery screen and never renders stack traces or internal errors.
 */
export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  public constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  public static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(): void {
    // Intentionally suppress stack-trace output in production UI and console.
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleGoHome = (): void => {
    window.location.hash = '#/';
    this.setState({ hasError: false });
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main
        role="alert"
        className="flex min-h-dvh items-center justify-center p-6"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="barya-card w-full max-w-md space-y-4 p-6">
          <h1
            className="font-display text-2xl font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            {GENERIC_PRODUCTION_ERROR_TITLE}
          </h1>
          <p
            className="text-sm leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {GENERIC_PRODUCTION_ERROR_BODY}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="barya-btn-primary px-4 text-sm"
            >
              Reload Barya
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="barya-btn-secondary px-4 text-sm"
            >
              Return Home
            </button>
          </div>
        </div>
      </main>
    );
  }
}
