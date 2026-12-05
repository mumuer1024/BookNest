import fs from 'node:fs'
import path from 'node:path'

export interface AppConfig {
  port: number
  host: string
  dataDir: string
  dbPath: string
  zlibHome: string
  zlibConfigDir: string
  downloadsDir: string
  stagingDir: string
  coverCacheDir: string
  zlibBin: string
  webDistDir: string
  initialPassword?: string
}

export function loadConfig(): AppConfig {
  const cwd = process.cwd()
  const repoRoot = path.basename(cwd) === 'server' ? path.resolve(cwd, '..') : cwd
  const dataDir = path.resolve(process.env.BOOKNEST_DATA_DIR || path.join(repoRoot, 'data'))
  const zlibHome = path.join(dataDir, 'zlib-home')
  const zlibConfigDir = path.join(zlibHome, '.config', 'zlib')
  const downloadsDir = path.resolve(process.env.ZLIB_DOWNLOAD_DIR || path.join(dataDir, 'downloads'))
  const stagingDir = path.join(downloadsDir, '.staging')
  const coverCacheDir = path.join(dataDir, 'cache', 'covers')
  const appDir = path.join(dataDir, 'app')

  for (const dir of [appDir, zlibHome, zlibConfigDir, downloadsDir, stagingDir, coverCacheDir]) {
    fs.mkdirSync(dir, { recursive: true })
  }

  const localToolWin = path.join(repoRoot, '.tools', 'zlib.exe')
  const localToolUnix = path.join(repoRoot, '.tools', 'zlib')
  const defaultBin = fs.existsSync(localToolWin)
    ? localToolWin
    : fs.existsSync(localToolUnix)
      ? localToolUnix
      : 'zlib'

  return {
    port: Number(process.env.PORT || 3000),
    host: process.env.HOST || '127.0.0.1',
    dataDir,
    dbPath: path.join(appDir, 'booknest.db'),
    zlibHome,
    zlibConfigDir,
    downloadsDir,
    stagingDir,
    coverCacheDir,
    zlibBin: process.env.ZLIB_BIN || defaultBin,
    webDistDir: path.join(repoRoot, 'web', 'dist'),
    initialPassword: process.env.BOOKNEST_PASSWORD,
  }
}
