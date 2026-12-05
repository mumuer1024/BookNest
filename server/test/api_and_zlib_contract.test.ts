import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { AppConfig } from '../src/config.js'
import { BookNestDb } from '../src/db.js'
import { ZlibAdapter } from '../src/zlib/adapter.js'

function createTempConfig(): { config: AppConfig; cleanup: () => void } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'booknest-test-'))
  const repoRoot = path.resolve(process.cwd(), '..')
  const localToolWin = path.join(repoRoot, '.tools', 'zlib.exe')
  const localToolUnix = path.join(repoRoot, '.tools', 'zlib')
  const zlibBin = fs.existsSync(localToolWin) ? localToolWin : fs.existsSync(localToolUnix) ? localToolUnix : 'zlib'

  const zlibHome = path.join(tmpDir, 'zlib-home')
  const zlibConfigDir = path.join(zlibHome, '.config', 'zlib')
  const downloadsDir = path.join(tmpDir, 'downloads')
  const stagingDir = path.join(downloadsDir, '.staging')
  const coverCacheDir = path.join(tmpDir, 'cache')
  fs.mkdirSync(zlibConfigDir, { recursive: true })
  fs.mkdirSync(stagingDir, { recursive: true })
  fs.mkdirSync(coverCacheDir, { recursive: true })

  return {
    config: {
      port: 0,
      host: '127.0.0.1',
      dataDir: tmpDir,
      dbPath: path.join(tmpDir, 'booknest.db'),
      zlibHome,
      zlibConfigDir,
      downloadsDir,
      stagingDir,
      coverCacheDir,
      zlibBin,
      webDistDir: path.join(tmpDir, 'nonexistent-dist'),
    },
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  }
}

test('Fastify auth flow, rate limit, & SQLite persistence', async () => {
  const { config, cleanup } = createTempConfig()
  const db = new BookNestDb(config.dbPath)
  const app = createApp({ config, db })

  try {
    const statusRes = await app.inject({ method: 'GET', url: '/api/auth/status' })
    assert.equal(statusRes.statusCode, 200)
    assert.deepEqual(statusRes.json(), { configured: false, authenticated: false })

    const blockedRes = await app.inject({ method: 'GET', url: '/api/downloads/tasks' })
    assert.equal(blockedRes.statusCode, 401)

    const setupRes = await app.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: { password: 'my-private-password' },
    })
    assert.equal(setupRes.statusCode, 200)
    const setCookie = setupRes.headers['set-cookie']
    assert.ok(setCookie, 'Expected session cookie on setup')
    const cookieHeader = Array.isArray(setCookie) ? setCookie[0].split(';')[0] : setCookie.split(';')[0]

    // Second setup must be rejected
    const setupAgain = await app.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: { password: 'another-password' },
    })
    assert.equal(setupAgain.statusCode, 409)

    const tasksRes = await app.inject({
      method: 'GET',
      url: '/api/downloads/tasks',
      headers: { cookie: cookieHeader },
    })
    assert.equal(tasksRes.statusCode, 200)
    assert.deepEqual(tasksRes.json(), { tasks: [] })

    await app.inject({ method: 'POST', url: '/api/auth/logout' })

    // Verify login rate limiting after 5 failed attempts
    for (let i = 0; i < 5; i++) {
      const badLogin = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { password: 'wrong-password' },
      })
      assert.equal(badLogin.statusCode, 401)
    }
    const rateLimited = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { password: 'wrong-password' },
    })
    assert.equal(rateLimited.statusCode, 429)
  } finally {
    await app.close()
    db.db.close()
    cleanup()
  }
})

test('ZlibAdapter enforces .env whitelist and newline rejection', async () => {
  const { config, cleanup } = createTempConfig()
  const adapter = new ZlibAdapter(config)
  try {
    await assert.rejects(() => adapter.updateDotEnv({ ARBITRARY_KEY: '1' }))
    await assert.rejects(() => adapter.updateDotEnv({ ZLIB_PROXY: 'http://127.0.0.1:7890\nZLIB_DOMAIN=evil.com' }))
    await adapter.updateDotEnv({ ZLIB_PROXY: 'http://127.0.0.1:7890' })
    assert.equal(adapter.readDotEnv().ZLIB_PROXY, 'http://127.0.0.1:7890')
  } finally {
    await adapter.restartMcp()
    cleanup()
  }
})

test('Real zlib binary contract matches zlib-version.json (CLI flags + MCP schemas)', async (t) => {
  const { config, cleanup } = createTempConfig()
  const requireBinary = Boolean(process.env.CI || process.env.BOOKNEST_REQUIRE_ZLIB === '1')
  if (!fs.existsSync(config.zlibBin)) {
    cleanup()
    if (requireBinary) {
      assert.fail(`Required zlib binary missing at ${config.zlibBin}`)
    }
    t.skip('zlib binary not present locally; set BOOKNEST_REQUIRE_ZLIB=1 or run in CI to enforce')
    return
  }

  const versionCfg = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), '..', 'zlib-version.json'), 'utf8'),
  ) as { version: string }

  const adapter = new ZlibAdapter(config)
  try {
    const version = await adapter.getVersion()
    assert.ok(version.includes(`v${versionCfg.version}`), `Expected v${versionCfg.version}, got ${version}`)

    const searchHelp = await adapter.runCli(['search', '--help'])
    for (const flag of ['--language', '--ext', '--page', '--count', '--from-year', '--to-year', '--exact', '--order', '--json']) {
      assert.match(searchHelp, new RegExp(flag))
    }

    const favHelp = await adapter.runCli(['favorites', '--help'])
    assert.match(favHelp, /--page/)
    assert.match(favHelp, /--json/)

    const popHelp = await adapter.runCli(['most-popular', '--help'])
    assert.match(popHelp, /--json/)
    assert.doesNotMatch(popHelp, /--page/)

    const recHelp = await adapter.runCli(['recommended', '--help'])
    assert.match(recHelp, /--json/)
    assert.doesNotMatch(recHelp, /--page/)

    const doctorHelp = await adapter.runCli(['doctor', '--help'])
    assert.match(doctorHelp, /--json/)
    assert.match(doctorHelp, /--proxy/)

    const loginHelp = await adapter.runCli(['login', '--help'])
    for (const flag of ['--cookies', '--domain', '--email', '--password']) {
      assert.match(loginHelp, new RegExp(flag))
    }

    const logoutHelp = await adapter.runCli(['logout', '--help'])
    assert.match(logoutHelp, /Delete the saved session/)

    // Verify MCP tool names & input schemas
    const client = await adapter.getMcpClient()
    const list = await client.listTools()
    const toolMap = new Map(list.tools.map((tool) => [tool.name, tool]))

    for (const required of [
      'search_books',
      'get_book',
      'get_profile',
      'download_book',
      'get_download_history',
      'delete_download_history',
      'check_domains',
    ]) {
      assert.ok(toolMap.has(required), `Missing expected MCP tool: ${required}`)
    }

    const searchProps = Object.keys((toolMap.get('search_books')?.inputSchema as { properties?: Record<string, unknown> })?.properties ?? {})
    for (const prop of ['query', 'page', 'count', 'extensions', 'languages', 'from_year', 'to_year', 'order']) {
      assert.ok(searchProps.includes(prop), `search_books missing schema property ${prop}`)
    }

    const getBookProps = Object.keys((toolMap.get('get_book')?.inputSchema as { properties?: Record<string, unknown> })?.properties ?? {})
    assert.ok(getBookProps.includes('id'))

    const dlProps = Object.keys((toolMap.get('download_book')?.inputSchema as { properties?: Record<string, unknown> })?.properties ?? {})
    assert.ok(dlProps.includes('id') && dlProps.includes('dir'))
  } finally {
    await adapter.restartMcp()
    cleanup()
  }
})
