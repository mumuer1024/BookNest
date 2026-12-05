import { useEffect, useState } from 'react'
import { Activity, CheckCircle2, KeyRound, RefreshCw, ShieldAlert } from 'lucide-react'
import { api, ApiError } from '@/api/client'
import { useI18n } from '@/i18n/I18nContext'
import { Locale } from '@/i18n/messages'
import { DomainCheckItem, DuplicatePolicy, UserProfile } from '@/types/booknest'

interface SettingsViewProps {
  profile: UserProfile | null
  sessionExpired: boolean
  onOpenAuthModal: () => void
  duplicatePolicy: DuplicatePolicy
  onChangeDuplicatePolicy: (policy: DuplicatePolicy) => void
  onSettingsUpdated: () => void
}

export function SettingsView({
  profile,
  sessionExpired,
  onOpenAuthModal,
  duplicatePolicy,
  onChangeDuplicatePolicy,
  onSettingsUpdated,
}: SettingsViewProps) {
  const { t, locale, setLocale, format: fmt } = useI18n()
  const [downloadDir, setDownloadDir] = useState('/data/downloads')
  const [proxyUrl, setProxyUrl] = useState('')
  const [zlibVersion, setZlibVersion] = useState('v0.0.16')
  const [appVersion, setAppVersion] = useState('v0.1.0')
  const [activeDomain, setActiveDomain] = useState('')
  const [probing, setProbing] = useState(false)
  const [probeError, setProbeError] = useState<string | null>(null)
  const [domains, setDomains] = useState<DomainCheckItem[]>([])
  const [savedNotice, setSavedNotice] = useState(false)

  useEffect(() => {
    void api.getSettings().then((s) => {
      setDownloadDir(s.downloadDir)
      setProxyUrl(s.proxy)
      setZlibVersion(s.zlibVersion)
      setAppVersion(s.appVersion)
      setActiveDomain(s.activeDomain)
    }).catch(() => {})
  }, [sessionExpired])

  const handleRunDoctor = async () => {
    setProbing(true)
    setProbeError(null)
    try {
      const res = await api.runDoctor(proxyUrl)
      setDomains(res.domains)
    } catch (err) {
      setProbeError(err instanceof ApiError ? err.message : 'Doctor check failed')
    } finally {
      setProbing(false)
    }
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    await api.updateSettings({ proxy: proxyUrl, duplicatePolicy })
    setSavedNotice(true)
    onSettingsUpdated()
    setTimeout(() => setSavedNotice(false), 2500)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="border-b border-[var(--border-hairline)] pb-5">
        <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-body text-[var(--ink-secondary)]">
          {t.settings.subtitle}
        </p>
      </div>

      {/* Z-Library Account & Session */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-heading font-semibold text-[var(--ink-primary)]">
              {t.settings.sessionTitle}
            </h2>
            <p className="mt-1 text-meta text-[var(--ink-secondary)]">
              {t.settings.sessionDesc}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {sessionExpired ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--status-danger-bg)] px-2.5 py-1 text-meta font-medium text-[var(--status-danger)]">
                <ShieldAlert className="h-4 w-4" />
                {t.settings.statusExpired}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--status-success-bg)] px-2.5 py-1 text-meta font-medium text-[var(--status-success)]">
                <CheckCircle2 className="h-4 w-4" />
                {t.settings.statusAuthenticated}
              </span>
            )}
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-5 text-body sm:grid-cols-3">
          <div>
            <dt className="text-meta text-[var(--ink-muted)]">{t.settings.accountEmail}</dt>
            <dd className="mt-0.5 font-medium text-[var(--ink-primary)]">{profile?.email || '-'}</dd>
          </div>
          <div>
            <dt className="text-meta text-[var(--ink-muted)]">{t.settings.activeDomain}</dt>
            <dd className="mt-0.5 font-medium text-[var(--ink-primary)]">{activeDomain || profile?.domain || '-'}</dd>
          </div>
          <div>
            <dt className="text-meta text-[var(--ink-muted)]">{t.settings.dailyQuota}</dt>
            <dd className="tabular-nums mt-0.5 font-medium text-[var(--ink-primary)]">
              {profile?.quotaKnown
                ? fmt(t.settings.quotaLeft, {
                    remaining: profile.dailyRemaining,
                    allowed: profile.dailyAllowed,
                  })
                : '-'}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-hairline)] pt-4">
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-body font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            <KeyRound className="h-4 w-4" />
            {sessionExpired ? t.settings.reauthNow : t.settings.updateSession}
          </button>
        </div>
      </section>

      {/* Network, Proxy & Mirror Doctor */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-heading font-semibold text-[var(--ink-primary)]">
              {t.settings.networkTitle}
            </h2>
            <p className="mt-1 text-meta text-[var(--ink-secondary)]">
              {t.settings.networkDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunDoctor}
            disabled={probing}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3.5 py-1.5 text-meta font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${probing ? 'animate-spin' : ''}`} />
            {probing ? t.settings.probing : t.settings.runDoctor}
          </button>
        </div>

        <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-meta font-medium text-[var(--ink-secondary)]">
                {t.settings.proxyLabel}
              </label>
              <input
                type="text"
                value={proxyUrl}
                onChange={(e) => setProxyUrl(e.target.value)}
                placeholder="http://127.0.0.1:7890"
                className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-3 py-2 text-body text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-meta font-medium text-[var(--ink-secondary)]">
                {t.settings.downloadDirLabel}
              </label>
              <input
                type="text"
                value={downloadDir}
                readOnly
                className="mt-1.5 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-body text-[var(--ink-secondary)] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-meta font-medium text-[var(--ink-secondary)]">
                {t.settings.duplicateLabel}
              </label>
              <select
                value={duplicatePolicy}
                onChange={(e) => onChangeDuplicatePolicy(e.target.value as DuplicatePolicy)}
                className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-3 py-2 text-body text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
              >
                <option value="rename">{t.settings.dupRename}</option>
                <option value="skip">{t.settings.dupSkip}</option>
                <option value="overwrite">{t.settings.dupOverwrite}</option>
              </select>
            </div>

            <div>
              <label className="block text-meta font-medium text-[var(--ink-secondary)]">
                {t.settings.languagePref}
              </label>
              <select
                value={locale}
                onChange={(e) => setLocale(e.target.value as Locale)}
                className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-3 py-2 text-body text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
              >
                <option value="zh-CN">简体中文</option>
                <option value="en">English</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-body font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              {t.settings.savePrefs}
            </button>
            {savedNotice && (
              <span className="text-meta font-medium text-[var(--status-success)]">
                {t.settings.prefsSaved}
              </span>
            )}
          </div>
        </form>

        {probeError && (
          <div className="mt-4 rounded-md bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-meta text-[var(--status-danger)]">
            {probeError}
          </div>
        )}

        {domains.length === 0 && !probeError && (
          <div className="mt-5 border-t border-[var(--border-hairline)] pt-4 text-meta text-[var(--ink-muted)]">
            {t.settings.doctorNotRun}
          </div>
        )}

        {domains.length > 0 && (
          <div className="mt-6 overflow-x-auto border-t border-[var(--border-hairline)] pt-5">
            <table className="w-full text-left text-meta">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                  <th className="pb-2.5 font-medium">{t.settings.colMirror}</th>
                  <th className="pb-2.5 font-medium">{t.settings.colStatus}</th>
                  <th className="pb-2.5 font-medium">{t.settings.colHttpStatus}</th>
                  <th className="pb-2.5 font-medium text-right">{t.settings.colLatency}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {domains.map((item) => {
                  const isHealthy =
                    item.status.toLowerCase() === 'healthy' ||
                    item.status.toLowerCase().startsWith('available')
                  const isTimeout = Boolean(item.reason?.toLowerCase().includes('time'))

                  return (
                    <tr key={item.domain}>
                      <td className="py-2.5 font-medium text-[var(--ink-primary)]">{item.domain}</td>
                      <td className="py-2.5">
                        <span
                          className={
                            isHealthy
                              ? 'text-[var(--status-success)]'
                              : 'text-[var(--status-danger)]'
                          }
                        >
                          {isHealthy ? t.settings.statusHealthy : t.settings.statusUnavailable}
                        </span>
                        {item.reason && (
                          <span className="ml-2 text-[var(--ink-muted)]">({item.reason})</span>
                        )}
                      </td>
                      <td className="tabular-nums py-2.5 text-[var(--ink-secondary)]">
                        {typeof item.httpStatus === 'number' ? item.httpStatus : '—'}
                      </td>
                      <td className="tabular-nums py-2.5 text-right text-[var(--ink-secondary)]">
                        {typeof item.latencyMs === 'number'
                          ? `${item.latencyMs} ms`
                          : isHealthy
                            ? t.settings.latencyNotProvided
                            : isTimeout
                              ? t.settings.timeout
                              : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Version & Dependency Info */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-heading font-semibold text-[var(--ink-primary)]">
            {t.settings.runtimeTitle}
          </h2>
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-4 text-body sm:grid-cols-3">
          <div>
            <dt className="text-meta text-[var(--ink-muted)]">{t.settings.uiVersion}</dt>
            <dd className="tabular-nums mt-0.5 font-medium text-[var(--ink-primary)]">{appVersion}</dd>
          </div>
          <div>
            <dt className="text-meta text-[var(--ink-muted)]">{t.settings.zlibVersion}</dt>
            <dd className="tabular-nums mt-0.5 font-medium text-[var(--ink-primary)]">{zlibVersion}</dd>
          </div>
          <div>
            <dt className="text-meta text-[var(--ink-muted)]">{t.settings.dataMode}</dt>
            <dd className="mt-0.5 font-medium text-[var(--status-success)]">{t.settings.dataModeLive}</dd>
          </div>
        </dl>
      </section>
    </div>
  )
}
