import { Component, ReactNode } from "react";

interface Props {
  /** What is inside, for the log. */
  what: string;
  /** Shown in its place once it has stopped working; `retry` starts it again. */
  fallback: (error: Error, retry: () => void) => ReactNode;
  /** Called once, when it stops working. */
  onError?: () => void;
  children: ReactNode;
}

/**
 * Keeps a page or tool that breaks to itself. Without this, one bad render
 * would blank the whole app mid-lesson; with it, the teacher gets a message in
 * its place and the rest of ClassKernel carries on.
 */
export default class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`${this.props.what} crashed`, error);
    this.props.onError?.();
  }

  render() {
    const { error } = this.state;
    return error ? this.props.fallback(error, () => this.setState({ error: null })) : this.props.children;
  }
}

/** The same round a page of the app: what happened in its place, with Try again and any other way on (`actions`). */
export function PageBoundary({ name, actions, children }: { name: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <ErrorBoundary
      what={name}
      fallback={(error, retry) => (
        <div className="panel muted" role="alert">
          <b>{name}</b> stopped working: {error.message}. What you have saved is safe, and the rest of ClassKernel is
          unaffected.
          <div className="row button-row">
            <button onClick={retry}>Try again</button>
            {actions}
          </div>
        </div>
      )}
    >
      {children}
    </ErrorBoundary>
  );
}
