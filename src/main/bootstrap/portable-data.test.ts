import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

import { configureWindowsDataPaths } from './portable-data'

it('uses the original userData and lock directory for an explicitly linked portable build', () => {
  const root = mkdtempSync(join(tmpdir(), 'Akari shared profile '))
  const original = join(root, 'win-unpacked')
  const second = join(root, 'another', 'win-unpacked')
  const paths = new Map<string, string>()
  const app = {
    isPackaged: true,
    getAppPath: () => second,
    getPath: () => join(second, 'LeagueAkari.exe'),
    setPath: (name: string, dir: string) => {
      paths.set(name, dir)
    }
  }
  try {
    mkdirSync(second, { recursive: true })
    writeFileSync(join(second, 'LeagueAkari.db'), 'isolated')
    writeFileSync(
      join(second, 'akari-profile.json'),
      JSON.stringify({ directory: '../../win-unpacked' })
    )
    expect(() => configureWindowsDataPaths(app)).toThrow()
    expect(paths.size).toBe(0)
    mkdirSync(original)
    writeFileSync(join(original, 'LeagueAkari.db'), 'original')
    configureWindowsDataPaths(app)
    expect(paths.get('userData')).toBe(original)
    expect(paths.get('sessionData')).toBe(join(original, 'AkariCache'))
    expect(readFileSync(join(paths.get('userData')!, 'LeagueAkari.db'), 'utf8')).toBe('original')
    expect(readFileSync(join(second, 'LeagueAkari.db'), 'utf8')).toBe('isolated')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

it('keeps an existing portable profile beside the executable across restarts', () => {
  const root = mkdtempSync(join(tmpdir(), 'League Akari portable '))
  const paths = new Map<string, string>()
  const app = {
    isPackaged: true,
    getAppPath: () => join(root, 'resources', 'app.asar'),
    getPath: (name: string) => {
      if (name === 'exe') return join(root, 'LeagueAkari.exe')
      throw new Error(`Unexpected path: ${name}`)
    },
    setPath: (name: string, dir: string) => {
      paths.set(name, dir)
    }
  }

  try {
    writeFileSync(join(root, 'LeagueAkari.db'), 'existing database')
    configureWindowsDataPaths(app)
    configureWindowsDataPaths(app)

    expect(paths.get('userData')).toBe(root)
    expect(paths.get('sessionData')).toBe(join(root, 'AkariCache'))
    expect(existsSync(join(root, 'AkariCache'))).toBe(true)
    expect(readFileSync(join(root, 'LeagueAkari.db'), 'utf8')).toBe('existing database')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
