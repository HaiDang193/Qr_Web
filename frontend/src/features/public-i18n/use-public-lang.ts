import { useCallback, useEffect, useState } from 'react';
import { PUBLIC_STRINGS, type Lang, type PublicStrings } from './strings';

const STORAGE_KEY = 'qrcare-public-lang';

function readSavedLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'vi';
  } catch {
    return 'vi';
  }
}

/**
 * The language a visitor picked on a public page. Vietnamese by default; the choice is
 * remembered on this device. While a page uses it, <html lang> follows so screen readers
 * pronounce the text correctly.
 */
export function usePublicLang(): { lang: Lang; t: PublicStrings; setLang: (lang: Lang) => void } {
  const [lang, setLangState] = useState<Lang>(readSavedLang);

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.lang;
    root.lang = lang;
    return () => {
      root.lang = previous;
    };
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage unavailable: the choice lasts for this visit only.
    }
  }, []);

  return { lang, t: PUBLIC_STRINGS[lang], setLang };
}
