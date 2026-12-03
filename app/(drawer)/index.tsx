import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Computer, Plus, Settings2 } from 'lucide-react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConnectionReorderHandle } from '@/features/connections/ConnectionReorderHandle';
import { useConnectionsStore } from '@/state/connections';
import { useAppTheme } from '@/theme/ThemeProvider';

type RowLayout = { y: number; height: number };
type DragState = { id: string; offsetY: number; targetIndex: number };

export default function ConnectionsHome() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const profiles = useConnectionsStore((state) => state.profiles);
  const reorderProfiles = useConnectionsStore((state) => state.reorderProfiles);
  const rowLayouts = useRef<Record<string, RowLayout>>({});
  const [dragState, setDragState] = useState<DragState | null>(null);

  const getDropIndex = useCallback((connectionId: string, offsetY: number) => {
    const source = rowLayouts.current[connectionId];
    if (!source || profiles.length === 0) return -1;

    const draggedCenter = source.y + offsetY + source.height / 2;
    const targetIndex = profiles.reduce((count, profile) => {
      if (profile.id === connectionId) return count;
      const layout = rowLayouts.current[profile.id];
      return layout && draggedCenter > layout.y + layout.height / 2 ? count + 1 : count;
    }, 0);
    return Math.max(0, Math.min(profiles.length - 1, targetIndex));
  }, [profiles]);

  const startDrag = useCallback((connectionId: string) => {
    const targetIndex = profiles.findIndex((profile) => profile.id === connectionId);
    if (targetIndex < 0 || !rowLayouts.current[connectionId]) return;
    setDragState({ id: connectionId, offsetY: 0, targetIndex });
  }, [profiles]);

  const moveDrag = useCallback((connectionId: string, offsetY: number) => {
    setDragState((current) => current?.id === connectionId
      ? { id: connectionId, offsetY, targetIndex: getDropIndex(connectionId, offsetY) }
      : current);
  }, [getDropIndex]);

  const finishDrag = useCallback((connectionId: string, offsetY: number) => {
    const fromIndex = profiles.findIndex((profile) => profile.id === connectionId);
    const toIndex = getDropIndex(connectionId, offsetY);
    if (fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) reorderProfiles(fromIndex, toIndex);
    setDragState(null);
  }, [getDropIndex, profiles, reorderProfiles]);

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <ScrollView scrollEnabled={!dragState} className="flex-1" contentContainerClassName="gap-5 p-5 pb-10">
        <View className="rounded-3xl bg-muted p-5">
          <Text className="text-2xl font-bold text-foreground">Herdr Remote</Text>
          <Text className="mt-2 text-base leading-6 text-muted-foreground">{t('app.subtitle')}</Text>
          <View className="mt-4 flex-row flex-wrap gap-2">
            <View className="rounded-full bg-card px-3 py-1.5"><Text className="text-xs text-muted-foreground">SSH direto</Text></View>
            <View className="rounded-full bg-card px-3 py-1.5"><Text className="text-xs text-muted-foreground">LAN · VPN · Tailscale</Text></View>
          </View>
        </View>
        <View className="flex-row items-center justify-between">
          <Text className="text-xl font-bold text-foreground">{t('connections.title')}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.settings')} onPress={() => router.push('/(drawer)/settings')} className="h-11 w-11 items-center justify-center rounded-full bg-muted"><Settings2 size={20} color={colors.foreground} /></Pressable>
        </View>
        {profiles.length === 0 ? (
          <Card className="items-center gap-3 py-8">
            <View className="h-14 w-14 items-center justify-center rounded-2xl bg-muted"><Computer size={24} color={colors.primary} /></View>
            <Text className="text-center text-lg font-semibold text-foreground">{t('connections.emptyTitle')}</Text>
            <Text className="text-center text-sm leading-5 text-muted-foreground">{t('connections.emptyDescription')}</Text>
            <Button label={t('connections.add')} onPress={() => router.push('/(drawer)/connections/new')} className="mt-2 w-full" />
          </Card>
        ) : profiles.map((profile, index) => (
          <View
            key={profile.id}
            onLayout={(event) => {
              const { y, height } = event.nativeEvent.layout;
              rowLayouts.current[profile.id] = { y, height };
            }}
            style={dragState?.id === profile.id ? { transform: [{ translateY: dragState.offsetY }], zIndex: 2, elevation: 2 } : undefined}
          >
            <Card className="flex-row items-center gap-3">
              <ConnectionReorderHandle
                connectionId={profile.id}
                label={`${profile.name}. ${t('connections.reorder')}`}
                color={colors.mutedForeground}
                onDragStart={startDrag}
                onDragMove={moveDrag}
                onDragEnd={finishDrag}
              />
              <Pressable
                onPress={() => router.push({ pathname: '/(drawer)/connection/[connectionId]', params: { connectionId: profile.id, attempt: String(Date.now()) } })}
                className="flex-1 flex-row items-center gap-4 rounded-lg active:bg-muted"
              >
                <View className="h-12 w-12 items-center justify-center rounded-xl bg-muted"><Computer size={22} color={colors.primary} /></View>
                <View className="flex-1">
                  <Text className="font-semibold text-foreground">{profile.name}</Text>
                  <Text className="mt-1 text-sm text-muted-foreground">{profile.username}@{profile.host}:{profile.port}</Text>
                </View>
                <Text className="text-primary">›</Text>
              </Pressable>
            </Card>
          </View>
        ))}
        {profiles.length > 0 && <Button label={t('connections.add')} variant="outline" leading={<Plus size={18} color={colors.primary} />} onPress={() => router.push('/(drawer)/connections/new')} />}
      </ScrollView>
    </SafeAreaView>
  );
}
