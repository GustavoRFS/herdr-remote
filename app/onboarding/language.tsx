import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaView, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { ChoiceCard } from '@/components/ui/choice-card';
import { usePreferencesStore } from '@/state/preferences';

export default function LanguageOnboarding() {
  const router = useRouter();
  const { t } = useTranslation();
  const language = usePreferencesStore((state) => state.language);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 justify-center gap-7 px-6 py-8">
        <View>
          <Text className="text-3xl font-bold text-foreground">{t('onboarding.languageTitle')}</Text>
          <Text className="mt-2 text-base text-muted-foreground">{t('onboarding.languageDescription')}</Text>
        </View>
        <View className="gap-3">
          <ChoiceCard title="Português (Brasil)" description="Idioma português brasileiro" selected={language === 'pt-BR'} onPress={() => setLanguage('pt-BR')} />
          <ChoiceCard title="English" description="English language" selected={language === 'en'} onPress={() => setLanguage('en')} />
        </View>
        <Button label={t('common.continue')} onPress={() => router.push('/onboarding/theme')} />
      </View>
    </SafeAreaView>
  );
}
