import { useState } from 'react'
import { BookMarked, Lock, ShieldAlert } from 'lucide-react'
import { api, ApiError } from '@/api/client'
import { useI18n } from '@/i18n/I18nContext'

interface PrivateLoginGateProps {
  configured: boolean
  onAuthenticated: () => void
}

export function PrivateLoginGate({ configured, onAuthenticated }: PrivateLoginGateProps) {
  const { locale, setLocale } = useI18n()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const isZh = locale === 'zh-CN'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!configured && password.length < 6) {
      setError(isZh ? '密码长度至少为 6 位。' : 'Password must be at least 6 characters.')
      return
    }
    if (!configured && password !== confirm) {
      setError(isZh ? '两次输入的密码不一致。' : 'Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      if (configured) {
        await api.authLogin(password)
      } else {
        await api.authSetup(password)
      }
      setPassword('')
      setConfirm('')
      onAuthenticated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : isZh ? '验证失败' : 'Authentication failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-page)] px-4 text-[var(--ink-primary)]">
      <div className="w-full max-w-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="font-display flex items-center gap-2 text-2xl font-semibold">
            <BookMarked className="h-5 w-5 text-[var(--accent)]" />
            <span>BookNest</span>
          </div>
          <button
            type="button"
            onClick={() => setLocale(isZh ? 'en' : 'zh-CN')}
            className="rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-meta text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            {isZh ? 'EN' : '中文'}
          </button>
        </div>

        <h1 className="mt-5 text-heading font-semibold">
          {configured
            ? isZh
              ? '解锁私人书库'
              : 'Unlock private library'
            : isZh
              ? '初始化访问密码'
              : 'Set up access password'}
        </h1>
        <p className="mt-1 text-meta text-[var(--ink-secondary)]">
          {configured
            ? isZh
              ? '请输入 BookNest 访问密码以继续。'
              : 'Enter your BookNest password to continue.'
            : isZh
              ? '首次启动请设置私人访问密码（至少 6 位）。'
              : 'Create a password (at least 6 characters) to protect this private instance.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="block text-meta font-medium text-[var(--ink-secondary)]">
              {isZh ? '访问密码' : 'Password'}
            </label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] py-2 pl-9 pr-3 text-body outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          {!configured && (
            <div>
              <label className="block text-meta font-medium text-[var(--ink-secondary)]">
                {isZh ? '确认密码' : 'Confirm password'}
              </label>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-3 py-2 text-body outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-md bg-[var(--status-danger-bg)] px-3 py-2 text-meta text-[var(--status-danger)]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-[var(--accent)] px-4 py-2 text-body font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {submitting
              ? isZh
                ? '正在验证...'
                : 'Verifying...'
              : configured
                ? isZh
                  ? '进入书库'
                  : 'Sign in'
                : isZh
                  ? '保存并进入'
                  : 'Save and continue'}
          </button>
        </form>
      </div>
    </div>
  )
}
