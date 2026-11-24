import * as Sentry from '@sentry/nextjs';
import React from 'react';

interface Props {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  /** Optional hook for the caller to log the error; a throw inside it never reaches the page. */
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
}

interface State {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    Sentry.captureReactException(error, errorInfo);
    try {
      this.props.onError?.(error, errorInfo);
    } catch {
      // logging must never break the boundary
    }
    if (process.env.NODE_ENV === 'production') {
      // const throttledsplunkInstance = throttle(splunkInstance('error').sendEvent, 2000);
      // throttledsplunkInstance({
      //   group: 'frontend_error_logging',
      //   type: 'unhandled_exceptions_with_error_boundary',
      //   event: {
      //     error: {
      //       message: error.message,
      //       stack: error.stack,
      //       name: error.name,
      //     },
      //     errorInfo,
      //   },
      // });
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
