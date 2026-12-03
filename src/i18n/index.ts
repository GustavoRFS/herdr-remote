import i18n from 'i18next';
import { getLocales } from 'expo-localization';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import ptBR from './locales/pt-BR.json';

const deviceLanguage = getLocales()[0]?.languageTag?.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';

void i18n.use(initReactI18next).init({
  compatibilityJSON: 'v4',
  resources: { en: { translation: en }, 'pt-BR': { translation: ptBR } },
  lng: deviceLanguage,
  fallbackLng: 'pt-BR',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
