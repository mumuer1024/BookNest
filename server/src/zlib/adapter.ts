import { execFile } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { AppConfig } from '../config.js'
import { redactUrls } from '../security.js'
import {
  mapCliExitError,
  mapMcpErrorText,
  normalizeBookDetail,
  normalizeDomainChecks,
  normalizeHistoryPage,
  normalizeSearchPage,
  normalizeUserProfile,
} from './normalize.js'
import {
  BookDetail,
  DomainCheckItem,
  HistoryPage,
  SearchPage,
  SearchParams,
  UserProfile,
  ZlibAdapterError,
} from './types.js'

const execFileAsync = promisify(execFile)

export type SessionState = 'authenticated' | 'session_expired' | 'unauthenticated'

const ALLOWED_ZLIB_ENV_KEYS = new Set([
  'ZLIB_PROXY',
  'ZLIB_DOMAIN',
  'ZLIB_DOWNLOAD_RETRIES',
  'ZLIB_SEARCH_EXTENSIONS',
])

const INHERITED_ENV_ALLOWLIST = [
  'PATH',
  'LANG',
  'LC_ALL',
  'TZ',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
  'SYSTEMROOT',
  'COMSPEC',
  'TEMP',
  'TMP',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'no_proxy',
]

export function buildSearchArgs(params: SearchParams): string[] {
  const args = [
    'search',
    params.query,
    '--json',
    '--page',
    String(params.page || 1),
    '--count',
    String(params.count || 20),
  ]
  if (params.extensions?.length) {
    for (const ext of params.extensions) args.push('--ext', ext)
  }
  if (params.languages?.length) {
    for (const lang of params.languages) args.push('--language', lang)
  }
  if (params.fromYear) args.push('--from-year', String(params.fromYear))
  if (params.toYear) args.push('--to-year', String(params.toYear))
  if (params.exact) args.push('--exact')
  if (params.order) args.push('--order', params.order)
  return args
}

export class ZlibAdapter {
  private mcpClient: Client | null = null
  private mcpTransport: StdioClientTransport | null = null
  private mcpConnectPromise: Promise<Client> | null = null
  private authQueue: Promise<unknown> = Promise.resolve()
  private sessionState: SessionState = 'unauthenticated'
  private onSessionExpiredCb?: () => void

  constructor(
    private readonly config: AppConfig,
    onSessionExpired?: () => void,
  ) {
    this.onSessionExpiredCb = onSessionExpired
    this.refreshInitialSessionState()
  }

  private get zlibEnv(): Record<string, string> {
    const env: Record<string, string> = {
      HOME: this.config.zlibHome,
      USERPROFILE: this.config.zlibHome,
    }
    for (const key of INHERITED_ENV_ALLOWLIST) {
      const val = process.env[key]
      if (val !== undefined) env[key] = val
    }
    return env
  }

  private get sessionFilePath(): string {
    return path.join(this.config.zlibConfigDir, 'session.json')
  }

  private get dotEnvFilePath(): string {
    return path.join(this.config.zlibConfigDir, '.env')
  }

  private refreshInitialSessionState(): void {
    if (fs.existsSync(this.sessionFilePath)) {
      this.sessionState = 'authenticated'
    } else {
      this.sessionState = 'unauthenticated'
    }
  }

  getSessionState(): SessionState {
    return this.sessionState
  }

  getActiveDomain(): string {
    try {
      if (fs.existsSync(this.sessionFilePath)) {
        const raw = JSON.parse(fs.readFileSync(this.sessionFilePath, 'utf8')) as { Domain?: string; domain?: string }
        return raw.Domain || raw.domain || ''
      }
    } catch {
      // ignore malformed session read
    }
    return ''
  }

  private handleAdapterError(err: ZlibAdapterError): never {
    if (err.code === 'SESSION_EXPIRED') {
      this.sessionState = 'session_expired'
      this.onSessionExpiredCb?.()
    } else if (err.code === 'AUTH_REQUIRED') {
      this.sessionState = 'unauthenticated'
    }
    throw err
  }

  private withAuthMutex<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.authQueue.then(fn, fn)
    this.authQueue = run.catch(() => {})
    return run
  }

  async runCli(args: string[], timeoutMs = 30000): Promise<string> {
    try {
      const { stdout } = await execFileAsync(this.config.zlibBin, args, {
        env: this.zlibEnv,
        timeout: timeoutMs,
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true,
      })
      return stdout
    } catch (err: unknown) {
      const e = err as { code?: number | string; stderr?: string; message?: string }
      const exitCode = typeof e.code === 'number' ? e.code : 1
      const stderr = e.stderr || e.message || 'CLI execution failed'
      return this.handleAdapterError(mapCliExitError(exitCode, stderr))
    }
  }

  async getMcpClient(): Promise<Client> {
    if (this.mcpClient) return this.mcpClient
    if (this.mcpConnectPromise) return this.mcpConnectPromise

    this.mcpConnectPromise = (async () => {
      const transport = new StdioClientTransport({
        command: this.config.zlibBin,
        args: ['mcp', '--allowed-dir', this.config.downloadsDir, '--log-level', 'warn'],
        env: this.zlibEnv as Record<string, string>,
      })
      const client = new Client({ name: 'booknest-backend', version: '0.1.0' })
      transport.onclose = () => {
        if (this.mcpClient === client) {
          this.mcpClient = null
          this.mcpTransport = null
        }
      }
      await client.connect(transport)
      this.mcpClient = client
      this.mcpTransport = transport
      return client
    })()

    try {
      return await this.mcpConnectPromise
    } finally {
      this.mcpConnectPromise = null
    }
  }

  async restartMcp(): Promise<void> {
    const transport = this.mcpTransport
    this.mcpClient = null
    this.mcpTransport = null
    if (transport) {
      await transport.close().catch(() => {})
    }
  }

  private async callMcpTool(
    name: string,
    args: Record<string, unknown>,
    onProgress?: (progress: number, total?: number) => void,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const client = await this.getMcpClient()
    const result = await client.callTool(
      { name, arguments: args },
      undefined,
      {
        signal,
        onprogress: onProgress
          ? (p) => onProgress(p.progress, p.total)
          : undefined,
      },
    )

    if (result.isError) {
      const contentArr = Array.isArray(result.content) ? result.content : []
      const text = contentArr
        .map((c) => (c && typeof c === 'object' && 'text' in c ? String(c.text) : ''))
        .join(' ')
      return this.handleAdapterError(mapMcpErrorText(text || `MCP tool ${name} failed`))
    }

    if (result.structuredContent && typeof result.structuredContent === 'object') {
      return result.structuredContent as Record<string, unknown>
    }

    const contentArr = Array.isArray(result.content) ? result.content : []
    const textPart = contentArr.find((c) => c && typeof c === 'object' && 'text' in c) as
      | { text?: string }
      | undefined
    if (textPart?.text) {
      return JSON.parse(textPart.text) as Record<string, unknown>
    }
    return {}
  }

  async getVersion(): Promise<string> {
    const out = await this.runCli(['version'], 5000)
    return out.trim()
  }

  async listMcpTools(): Promise<string[]> {
    const client = await this.getMcpClient()
    const list = await client.listTools()
    return list.tools.map((t) => t.name)
  }

  async searchBooks(params: SearchParams): Promise<SearchPage> {
    const args = buildSearchArgs(params)
    const out = await this.runCli(args)
    this.sessionState = 'authenticated'
    return normalizeSearchPage(JSON.parse(out) as Record<string, unknown>)
  }

  async getFeed(type: 'recommended' | 'most-popular' | 'favorites', page = 1): Promise<SearchPage> {
    const args = [type, '--json']
    if (type === 'favorites') {
      args.push('--page', String(page))
    }
    const out = await this.runCli(args)
    this.sessionState = 'authenticated'
    const parsed = JSON.parse(out)
    if (Array.isArray(parsed)) {
      return normalizeSearchPage({ books: parsed, page: 1, total_pages: 1 })
    }
    return normalizeSearchPage(parsed as Record<string, unknown>)
  }

  async getBookDetail(bookId: string): Promise<BookDetail> {
    const raw = await this.callMcpTool('get_book', { id: bookId })
    this.sessionState = 'authenticated'
    return normalizeBookDetail(raw)
  }

  async getProfile(): Promise<UserProfile> {
    const raw = await this.callMcpTool('get_profile', {})
    this.sessionState = 'authenticated'
    return normalizeUserProfile(raw, this.getActiveDomain())
  }

  async getHistory(page = 1, format?: string): Promise<HistoryPage> {
    const args: Record<string, unknown> = { page }
    if (format) args.format = format
    const raw = await this.callMcpTool('get_download_history', args)
    this.sessionState = 'authenticated'
    return normalizeHistoryPage(raw)
  }

  async deleteHistory(id: string): Promise<void> {
    await this.callMcpTool('delete_download_history', { id })
  }

  async downloadBook(
    bookId: string,
    destDir: string,
    onProgress?: (progress: number, total?: number) => void,
    signal?: AbortSignal,
  ): Promise<{ path: string; size?: number }> {
    const raw = await this.callMcpTool(
      'download_book',
      { id: bookId, dir: destDir },
      onProgress,
      signal,
    )
    return {
      path: String(raw.path || raw.file_path || ''),
      size: typeof raw.size === 'number' ? raw.size : undefined,
    }
  }

  async doctor(proxy?: string): Promise<DomainCheckItem[]> {
    const args = ['doctor', '--json']
    if (proxy) args.push('--proxy', proxy)
    const out = await this.runCli(args, 20000)
    return normalizeDomainChecks(JSON.parse(out))
  }

  async loginWithCookies(domain: string, cookieContent: string): Promise<void> {
    await this.withAuthMutex(async () => {
      const tmpFile = path.join(this.config.zlibConfigDir, `import-${crypto.randomUUID()}.txt`)
      try {
        fs.writeFileSync(tmpFile, cookieContent, { mode: 0o600 })
        await this.runCli(['login', '--cookies', tmpFile, '--domain', domain], 20000)
        this.sessionState = 'authenticated'
      } finally {
        fs.rmSync(tmpFile, { force: true })
      }
    })
  }

  async loginWithPassword(domain: string, email: string, password: string): Promise<void> {
    await this.withAuthMutex(async () => {
      await this.runCli(
        ['login', '--domain', domain, '--email', email, '--password', password],
        20000,
      )
      this.sessionState = 'authenticated'
    })
  }

  async logout(): Promise<void> {
    await this.withAuthMutex(async () => {
      await this.runCli(['logout'], 10000)
      this.sessionState = 'unauthenticated'
    })
  }

  readDotEnv(): Record<string, string> {
    const result: Record<string, string> = {}
    if (!fs.existsSync(this.dotEnvFilePath)) return result
    const lines = fs.readFileSync(this.dotEnvFilePath, 'utf8').split(/\r?\n/)
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const idx = trimmed.indexOf('=')
      if (idx === -1) continue
      result[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim()
    }
    return result
  }

  async updateDotEnv(updates: Record<string, string | undefined>): Promise<void> {
    await this.withAuthMutex(async () => {
      const current = this.readDotEnv()
      for (const [k, v] of Object.entries(updates)) {
        if (!ALLOWED_ZLIB_ENV_KEYS.has(k)) {
          throw new ZlibAdapterError('INVALID_ARGUMENT', `Disallowed setting key: ${k}`, 400)
        }
        if (v === undefined || v === '') {
          delete current[k]
        } else {
          if (/[\r\n\0]/.test(v)) {
            throw new ZlibAdapterError('INVALID_ARGUMENT', `Invalid control characters in ${k}`, 400)
          }
          current[k] = v
        }
      }
      const content = Object.entries(current)
        .filter(([k]) => ALLOWED_ZLIB_ENV_KEYS.has(k))
        .map(([k, v]) => `${k}=${v}`)
        .join('\n')
      fs.writeFileSync(this.dotEnvFilePath, content ? `${content}\n` : '', { mode: 0o600 })
    })
    await this.restartMcp()
  }

  static safeErrorMessage(err: unknown): string {
    if (err instanceof Error) return redactUrls(err.message)
    return 'Unexpected upstream error'
  }
}
