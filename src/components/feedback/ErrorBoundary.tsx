import { Component, type ReactNode } from 'react';
import { PageLoadError } from '@/src/app/router/lazyPage';
import { ErrorState } from '@/src/components/feedback/StateDisplays';

/** Keeps the navigation usable if a page fails while drawing. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // Drawing again cannot fetch a missing file. Only a reload can.
    if (error instanceof PageLoadError) return <ErrorState error={error} onRetry={() => window.location.reload()} />;
    return <ErrorState error={new Error('This page stopped working.')} onRetry={() => this.setState({ error: null })} />;
  }
}
