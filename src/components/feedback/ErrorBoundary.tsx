import { Component, type ReactNode } from 'react';
import { ErrorState } from '@/src/components/feedback/StateDisplays';

/** Keeps the navigation usable if a page fails while drawing. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <ErrorState error={new Error('This page stopped working.')} onRetry={() => this.setState({ error: null })} />;
  }
}
