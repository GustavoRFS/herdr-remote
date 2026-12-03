import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAppTheme } from '@/theme/ThemeProvider';
import type { PaneNavigation, PaneDirection } from './layoutTree';
import type { HerdrPane } from '@/lib/herdr/types';

const icons = { left: ArrowLeft, right: ArrowRight, up: ArrowUp, down: ArrowDown };

export function PaneIndicators({ navigation, panes, onMove }: {
  navigation?: PaneNavigation;
  panes: HerdrPane[];
  onMove: (direction: PaneDirection) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const directions = (['left', 'up', 'down', 'right'] as const).filter((direction) => navigation?.neighbors[direction]);
  if (directions.length === 0) return null;
  return (
    <View className="h-8 flex-row items-center justify-end">
      <View className="flex-row items-center gap-0.5">
        {directions.map((direction) => {
          const Icon = icons[direction];
          const neighbor = panes.find((pane) => pane.pane_id === navigation?.neighbors[direction]);
          const badgeColor = neighbor?.agent_status === 'blocked' ? colors.destructive : neighbor?.agent_status === 'done' ? colors.success : undefined;
          return <ArrowControl key={direction} Icon={Icon} color={colors.primary} badgeColor={badgeColor} accessibilityLabel={t(`workspace.direction.${direction}`)} onPress={() => onMove(direction)} />;
        })}
      </View>
    </View>
  );
}

function ArrowControl({ Icon, color, badgeColor, accessibilityLabel, onPress }: { Icon: typeof ArrowLeft; color: string; badgeColor?: string; accessibilityLabel: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} className="relative h-7 w-7 items-center justify-center rounded-lg active:bg-muted"><Icon size={16} color={color} />{badgeColor && <View className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full border border-background" style={{ backgroundColor: badgeColor }} />}</Pressable>;
}
