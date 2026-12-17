import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';

import pt from './locales/pt.json';
import en from './locales/en.json';
import es from './locales/es.json';

// expo-localization retorna tags BCP 47 ex: "en-US", "pt-BR", "es-MX"
function getSupportedLanguage(): string {
  const locales = Localization.getLocales();
  if (!locales || locales.length === 0) return 'en';

  for (const locale of locales) {
    const lang = locale.languageCode?.toLowerCase();
    if (lang === 'pt') return 'pt';
    if (lang === 'es') return 'es';
    if (lang === 'en') return 'en';
  }

  // Nenhum idioma suportado encontrado → inglês
  return 'en';
}

const deviceLang = getSupportedLanguage();

i18n
  .use(initReactI18next)
  .init({
    compatibilityJSON: 'v3',
    resources: {
      pt: { translation: pt },
      en: { translation: en },
      es: { translation: es },
    },
    lng: deviceLang,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
export { useTranslation } from 'react-i18next';
