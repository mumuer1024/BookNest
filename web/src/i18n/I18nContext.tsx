import { createContext, useContext, useEffect, useState } from 'react'
import { Locale, messages, MessageTree } from '@/i18n/messages'

const LOCALE_STORAGE_KEY = 'booknest:locale'

interface I18nContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: MessageTree
  format: (template: string, vars: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

function getInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY)
    if (saved === 'en' || saved === 'zh-CN') return saved
  } catch {
    // ignore storage access errors
  }
  return 'zh-CN'
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getInitialLocale)

  const setLocale = (next: Locale) => {
    setLocaleState(next)
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next)
    } catch {
      // ignore storage access errors
    }
  }

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const format = (template: string, vars: Record<string, string | number>) => {
    return Object.entries(vars).reduce(
      (acc, [key, val]) => acc.replaceAll(`{${key}}`, String(val)),
      template,
    )
  }

  return (
    <I18nContext.Provider value={{ locale, setLocale, t: messages[locale] as MessageTree, format }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used within I18nProvider')
  return ctx
}
