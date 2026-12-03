import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { usePreferencesStore } from '@/state/preferences';
import { useAppTheme } from '@/theme/ThemeProvider';
import { palettes, themeOptions, type ThemeName } from '@/theme/palettes';

export default function ThemeOnboarding() {
  const router = useRouter();
  const { t } = useTranslation();
  const themeName = usePreferencesStore((state) => state.themeName);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const setMode = usePreferencesStore((state) => state.setThemeMode);
  const { colors } = useAppTheme();

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pb-3 pt-5">
        <Text className="text-3xl font-bold text-foreground">{t('onboarding.themeTitle')}</Text>
        <Text className="mt-2 text-base text-muted-foreground">{t('onboarding.themeDescription')}</Text>
      </View>
      <ScrollView className="flex-1 px-6" contentContainerClassName="gap-3 pb-5">
        {themeOptions.map((theme) => {
          const palette = palettes[theme.name];
          return (
            <Card
              key={theme.name}
              className={`flex-row items-center gap-3 p-3 ${themeName === theme.name ? 'border-primary' : ''}`}
              onTouchEnd={() => { setTheme(theme.name as ThemeName); setMode('system'); }}
            >
              <View className="flex-row overflow-hidden rounded-lg">
                {[palette.background, palette.primary, palette.accent, palette.success].map((color) => <View key={color} style={{ backgroundColor: color }} className="h-10 w-5" />)}
              </View>
              <Text className="flex-1 text-base font-medium text-foreground">{theme.label}</Text>
              {themeName === theme.name && <Check size={20} color={colors.primary} />}
            </Card>
          );
        })}
        <Text className="pb-2 text-sm leading-5 text-muted-foreground">{t('onboarding.themeHint')}</Text>
      </ScrollView>
      <View className="px-6 pb-5 pt-3"><Button label={t('common.continue')} onPress={() => router.push('/onboarding/notifications')} /></View>
    </SafeAreaView>
  );
}
