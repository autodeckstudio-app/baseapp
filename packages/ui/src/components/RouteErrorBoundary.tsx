import { Component, type ReactNode } from "react";
import { RouteErrorScreen } from "./RouteErrorScreen.js";
import { isChunkLoadFailure, reloadOnceAfterChunkFailure } from "./route-error.js";

type State = { failed: boolean };

/** Keeps a crash or a missing chunk from leaving a blank page: one silent reload for a chunk, then a message with Reload. */
export class RouteErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("route crashed", error);
    if (isChunkLoadFailure(error)) reloadOnceAfterChunkFailure();
  }

  private retry = () => {
    this.setState({ failed: false });
  };

  private reload = () => {
    const loc = (globalThis as { location?: { reload: () => void } }).location;
    if (loc) loc.reload();
    else this.retry();
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return <RouteErrorScreen onReload={this.reload} onRetry={this.retry} />;
  }
}
