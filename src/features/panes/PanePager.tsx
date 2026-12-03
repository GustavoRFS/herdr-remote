import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { connectionKeys } from '@/features/connections/queries';
import { herdrClient } from '@/lib/herdr/HerdrClient';
import type { HerdrPane, HerdrPaneLayout } from '@/lib/herdr/types';
import { buildPaneNavigation, type PaneDirection } from './layoutTree';
import { PaneIndicators } from './PaneIndicators';
import { PaneView } from './PaneView';

export function PanePager({ connectionId, layout, panes, initialPaneId, isFocused }: {
  connectionId: string;
  layout: HerdrPaneLayout;
  panes: HerdrPane[];
  initialPaneId?: string;
  isFocused: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pager = useRef<PagerView>(null);
  const [paneId, setPaneId] = useState(initialPaneId && layout.panes.some((pane) => pane.pane_id === initialPaneId) ? initialPaneId : layout.focused_pane_id || layout.panes[0]?.pane_id || '');
  const paneNavigation = useMemo(() => buildPaneNavigation(layout, panes), [layout, panes]);
  const navigation = paneNavigation[paneId] ?? paneNavigation[layout.panes[0]?.pane_id ?? ''];
  const selectedLayoutPane = layout.panes.find((item) => item.pane_id === paneId);
  const metadata = panes.find((pane) => pane.pane_id === paneId);
  const previousId = navigation?.axis === 'vertical' ? navigation.neighbors.up : navigation?.neighbors.left;
  const nextId = navigation?.axis === 'vertical' ? navigation.neighbors.down : navigation?.neighbors.right;

  useEffect(() => {
    if (!layout.panes.some((item) => item.pane_id === paneId)) setPaneId(layout.focused_pane_id || layout.panes[0]?.pane_id || '');
  }, [layout, paneId]);

  useEffect(() => {
    for (const neighborId of [previousId, nextId]) {
      if (!neighborId) continue;
      const neighborLayout = layout.panes.find((pane) => pane.pane_id === neighborId);
      if (!neighborLayout) continue;
      const { width: columns, height: rows } = neighborLayout.rect;
      void queryClient.prefetchQuery({
        queryKey: connectionKeys.paneFrame(connectionId, neighborId, columns, rows),
        queryFn: () => herdrClient.readPaneFrame(connectionId, neighborId, columns, rows),
        staleTime: 800,
      });
    }
  }, [connectionId, layout.panes, nextId, previousId, queryClient]);

  function onPageSelected(event: PagerViewOnPageSelectedEvent) {
    if (event.nativeEvent.position === 0 && previousId) setPaneId(previousId);
    else if (event.nativeEvent.position === 2 && nextId) setPaneId(nextId);
    else pager.current?.setPageWithoutAnimation(1);
  }

  function move(direction: PaneDirection) {
    const neighbor = navigation?.neighbors[direction];
    if (neighbor) setPaneId(neighbor);
  }

  if (!metadata || !selectedLayoutPane) return <View className="flex-1 items-center justify-center"><Text className="text-muted-foreground">{t('connections.noWorkspaces')}</Text></View>;

  const page = (id: string | undefined, key: string) => {
    if (!id) return <View key={key} className="flex-1" />;
    const pane = panes.find((item) => item.pane_id === id);
    const paneLayout = layout.panes.find((item) => item.pane_id === id);
    if (!pane || !paneLayout) return <View key={key} className="flex-1" />;
    return <View key={id} className="min-h-0 flex-1"><PaneView connectionId={connectionId} pane={pane} active={isFocused && id === paneId} columns={paneLayout.rect.width} rows={paneLayout.rect.height} /></View>;
  };

  return (
    <View className="min-h-0 flex-1">
      <View className="px-2"><PaneIndicators navigation={navigation} panes={panes} onMove={move} /></View>
      <PagerView
        key={`${paneId}:${navigation?.axis ?? 'horizontal'}`}
        ref={pager}
        style={{ flex: 1, minHeight: 0 }}
        initialPage={1}
        orientation={navigation?.axis ?? 'horizontal'}
        overScrollMode="never"
        onPageSelected={onPageSelected}
      >
        {page(previousId, 'previous')}
        {page(paneId, 'current')}
        {page(nextId, 'next')}
      </PagerView>
    </View>
  );
}
