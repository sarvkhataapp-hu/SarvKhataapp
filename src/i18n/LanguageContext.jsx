import { createContext, useContext, useState, useCallback } from 'react';
import { translations } from './translations';

const STORAGE_KEY = 'sarvkhata_lang';

const LanguageContext = createContext({
  lang: 'en',
  setLang: () => {},
  t: (key, fallback) => fallback || key,
});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  const setLang = useCallback((nextLang) => {
    const safe = nextLang === 'hi' ? 'hi' : 'en';
    setLangState(safe);
    try {
      localStorage.setItem(STORAGE_KEY, safe);
    } catch {
      // ignore storage errors
    }
  }, []);

  const t = useCallback(
    (key, fallback) => {
      return translations[lang]?.[key] ?? translations.en?.[key] ?? fallback ?? key;
    },
    [lang]
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

