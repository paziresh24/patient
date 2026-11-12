import { Component, useEffect, type ReactNode } from 'react';
import { reportFilterReady, trackFilter } from '@/modules/search/hooks/filterRollout';

/**
 * Around the redesigned filters: a crash inside them never takes the search page down (the part shows nothing instead), and a
 * visitor in the rollout reports it (`filter_error`), so a broken arm is seen within minutes and switched off.
 */
export class FilterErrorBoundary extends Component<{ where: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    trackFilter('filter_error', {
      where: this.props.where,
      message: String((error as { message?: unknown })?.message ?? error).slice(0, 160),
    });
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Placed in what a filter tap opens: its first paint reports how long the tap took to show it (see `markFilterOpen`). */
export const FilterReadyMark = ({ shown }: { shown: string }) => {
  useEffect(() => reportFilterReady(shown), [shown]);
  return null;
};
