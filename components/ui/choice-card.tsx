import { Pressable, Text, View } from 'react-native';

import { cn } from '@/lib/utils';

export function ChoiceCard({ title, description, selected, onPress }: {
  title: string; description: string; selected: boolean; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} className={cn('rounded-2xl border p-4', selected ? 'border-primary bg-muted' : 'border-border bg-card')}>
      <View className="flex-row items-center justify-between gap-3">
        <Text className="flex-1 text-base font-semibold text-foreground">{title}</Text>
        <View className={cn('h-5 w-5 rounded-full border-2', selected ? 'border-primary bg-primary' : 'border-muted-foreground')} />
      </View>
      <Text className="mt-2 text-sm leading-5 text-muted-foreground">{description}</Text>
    </Pressable>
  );
}
