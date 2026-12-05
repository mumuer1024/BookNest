import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Tabs from '@radix-ui/react-tabs'
import { KeyRound, ShieldAlert, X } from 'lucide-react'
import { api, ApiError } from '@/api/client'
import { useI18n } from '@/i18n/I18nContext'

interface AuthModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentDomain: string
  onAuthenticated: (domain: string, email: string) => void
}

export function AuthModal({
  open,
  onOpenChange,
  currentDomain,
  onAuthenticated,
}: AuthModalProps) {
  const { t } = useI18n()
  const [domain, setDomain] = useState(currentDomain || 'https://z-lib.gd')
  const [cookieText, setCookieText] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleCookieSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cookieText.trim()) {
      setError(t.auth.cookieEmptyError)
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const res = await api.zlibLogin({
        mode: 'cookies',
        domain: domain.trim(),
        cookies: cookieText,
      })
      setCookieText('')
      onAuthenticated(res.domain || domain, email)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password.trim()) {
      setError(t.auth.passwordEmptyError)
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const res = await api.zlibLogin({
        mode: 'password',
        domain: domain.trim(),
        email: email.trim(),
        password,
      })
      setPassword('')
      onAuthenticated(res.domain || domain, email.trim())
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-[var(--ink-primary)] shadow-2xl outline-none"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-5 w-5 text-[var(--accent)]" />
              <Dialog.Title className="text-heading font-semibold">
                {t.auth.title}
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t.drawer.close}
                className="rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <p className="mt-2 text-meta text-[var(--ink-secondary)]">
            {t.auth.subtitle}
          </p>

          <div className="mt-4">
            <label className="block text-meta font-medium text-[var(--ink-secondary)]">
              {t.auth.domainLabel}
            </label>
            <input
              type="url"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="https://z-lib.gd"
              className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-3 py-2 text-body text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <Tabs.Root defaultValue="cookies" className="mt-5">
            <Tabs.List className="grid grid-cols-2 rounded-md bg-[var(--bg-subtle)] p-1 text-meta">
              <Tabs.Trigger
                value="cookies"
                className="rounded-sm px-3 py-1.5 font-medium text-[var(--ink-secondary)] transition-colors duration-150 data-[state=active]:bg-[var(--bg-surface)] data-[state=active]:text-[var(--ink-primary)] data-[state=active]:shadow-xs"
              >
                {t.auth.tabCookies}
              </Tabs.Trigger>
              <Tabs.Trigger
                value="password"
                className="rounded-sm px-3 py-1.5 font-medium text-[var(--ink-secondary)] transition-colors duration-150 data-[state=active]:bg-[var(--bg-surface)] data-[state=active]:text-[var(--ink-primary)] data-[state=active]:shadow-xs"
              >
                {t.auth.tabPassword}
              </Tabs.Trigger>
            </Tabs.List>

            <Tabs.Content value="cookies" className="mt-4">
              <form onSubmit={handleCookieSubmit} className="space-y-3">
                <div>
                  <label className="block text-meta font-medium text-[var(--ink-secondary)]">
                    {t.auth.cookieLabel}
                  </label>
                  <textarea
                    rows={4}
                    value={cookieText}
                    onChange={(e) => setCookieText(e.target.value)}
                    placeholder="# Netscape HTTP Cookie File&#10;.z-lib.gd&#9;TRUE&#9;/&#9;TRUE&#9;..."
                    className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-3 py-2 text-meta text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                {error && (
                  <div className="flex items-center gap-2 rounded-md bg-[var(--status-danger-bg)] px-3 py-2 text-meta text-[var(--status-danger)]">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-md bg-[var(--accent)] px-4 py-2 text-body font-medium text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  {submitting ? t.auth.importingBtn : t.auth.importBtn}
                </button>
              </form>
            </Tabs.Content>

            <Tabs.Content value="password" className="mt-4">
              <form onSubmit={handlePasswordSubmit} className="space-y-3">
                <div>
                  <label className="block text-meta font-medium text-[var(--ink-secondary)]">
                    {t.auth.emailLabel}
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-3 py-2 text-body text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-meta font-medium text-[var(--ink-secondary)]">
                    {t.auth.passwordLabel}
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.auth.passwordPlaceholder}
                    className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-3 py-2 text-body text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                {error && (
                  <div className="flex items-center gap-2 rounded-md bg-[var(--status-danger-bg)] px-3 py-2 text-meta text-[var(--status-danger)]">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-md bg-[var(--accent)] px-4 py-2 text-body font-medium text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  {submitting ? t.auth.signingInBtn : t.auth.signInBtn}
                </button>
              </form>
            </Tabs.Content>
          </Tabs.Root>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
