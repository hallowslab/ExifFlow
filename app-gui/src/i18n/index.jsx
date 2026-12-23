import React, { createContext, useContext } from 'react';
import en from './en';
import pt from './pt';

const DICTIONARIES = { en, pt };

export function detectLanguage() {
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
  }
  return 'en';
}

export function resolveLanguage(preference) {
  if (preference && preference !== 'system' && DICTIONARIES[preference]) {
    return preference;
  }
  return detectLanguage();
}

export function createTranslator(language) {
  const dict = DICTIONARIES[language] || DICTIONARIES.en;
  return (key, params) => {
    let value = dict[key] !== undefined ? dict[key] : (DICTIONARIES.en[key] !== undefined ? DICTIONARIES.en[key] : key);
    if (params) {
      value = value.replace(/\{(\w+)\}/g, (_, name) => (params[name] !== undefined ? params[name] : `{${name}}`));
    }
    return value;
  };
}

const fallbackT = createTranslator('en');
export const LanguageContext = createContext(fallbackT);

export function useT() {
  return useContext(LanguageContext);
}
