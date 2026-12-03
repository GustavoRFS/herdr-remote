import type { HerdrPane, HerdrPaneLayout } from '@/lib/herdr/types';

export type PaneAxis = 'horizontal' | 'vertical';
export type PaneDirection = 'left' | 'right' | 'up' | 'down';
export type PaneNavigation = {
  paneId: string;
  axis: PaneAxis;
  neighbors: Partial<Record<PaneDirection, string>>;
};

function center(rect: { x: number; y: number; width: number; height: number }) {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

function overlap(startA: number, endA: number, startB: number, endB: number) {
  return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB));
}

function axisFromSplits(layout: HerdrPaneLayout, paneId: string): PaneAxis | null {
  const pane = layout.panes.find((item) => item.pane_id === paneId);
  if (!pane) return null;
  const point = center(pane.rect);
  const containing = layout.splits
    .filter((split) => point.x >= split.rect.x && point.x <= split.rect.x + split.rect.width && point.y >= split.rect.y && point.y <= split.rect.y + split.rect.height)
    .sort((left, right) => left.rect.width * left.rect.height - right.rect.width * right.rect.height);
  const nearest = containing[0];
  return nearest ? nearest.direction === 'right' ? 'horizontal' : 'vertical' : null;
}

function neighborsFor(layout: HerdrPaneLayout, paneId: string, panes: HerdrPane[]): Partial<Record<PaneDirection, string>> {
  const current = layout.panes.find((item) => item.pane_id === paneId);
  if (!current) return {};
  const candidate = (direction: PaneDirection) => layout.panes
    .filter((other) => other.pane_id !== paneId)
    .map((other) => {
      const rect = other.rect;
      let gap = Number.POSITIVE_INFINITY;
      let shared = 0;
      if (direction === 'left' && rect.x + rect.width <= current.rect.x) {
        gap = current.rect.x - (rect.x + rect.width);
        shared = overlap(rect.y, rect.y + rect.height, current.rect.y, current.rect.y + current.rect.height);
      }
      if (direction === 'right' && current.rect.x + current.rect.width <= rect.x) {
        gap = rect.x - (current.rect.x + current.rect.width);
        shared = overlap(rect.y, rect.y + rect.height, current.rect.y, current.rect.y + current.rect.height);
      }
      if (direction === 'up' && rect.y + rect.height <= current.rect.y) {
        gap = current.rect.y - (rect.y + rect.height);
        shared = overlap(rect.x, rect.x + rect.width, current.rect.x, current.rect.x + current.rect.width);
      }
      if (direction === 'down' && current.rect.y + current.rect.height <= rect.y) {
        gap = rect.y - (current.rect.y + current.rect.height);
        shared = overlap(rect.x, rect.x + rect.width, current.rect.x, current.rect.x + current.rect.width);
      }
      return { id: other.pane_id, gap, shared };
    })
    .filter((item) => Number.isFinite(item.gap) && item.shared > 0)
    .sort((left, right) => left.gap - right.gap || right.shared - left.shared)[0]?.id;

  const result: Partial<Record<PaneDirection, string>> = {};
  for (const direction of ['left', 'right', 'up', 'down'] as const) {
    const id = candidate(direction);
    if (id) result[direction] = id;
  }
  const known = new Set(panes.map((pane) => pane.pane_id));
  for (const direction of Object.keys(result) as PaneDirection[]) if (!known.has(result[direction] ?? '')) delete result[direction];
  return result;
}

export function buildPaneNavigation(layout: HerdrPaneLayout, panes: HerdrPane[]): Record<string, PaneNavigation> {
  const navigation: Record<string, PaneNavigation> = {};
  for (const pane of layout.panes) {
    const neighbors = neighborsFor(layout, pane.pane_id, panes);
    let axis = axisFromSplits(layout, pane.pane_id);
    if (!axis || (axis === 'horizontal' && !neighbors.left && !neighbors.right)) {
      if (neighbors.up || neighbors.down) axis = 'vertical';
      else axis ??= 'horizontal';
    }
    navigation[pane.pane_id] = { paneId: pane.pane_id, axis, neighbors };
  }
  return navigation;
}

export function firstPaneForTab(panes: HerdrPane[], tabId: string) {
  return panes.find((pane) => pane.tab_id === tabId)?.pane_id;
}
