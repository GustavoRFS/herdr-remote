import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { usePreferencesStore } from '@/state/preferences';

export default function IndexRoute() {
  const hydrated = usePreferencesStore((state) => state.hydrated);
  const complete = usePreferencesStore((state) => state.hasCompletedOnboarding);
  if (!hydrated) return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator /></View>;
  return <Redirect href={complete ? '/(drawer)' : '/onboarding/language'} />;
}
