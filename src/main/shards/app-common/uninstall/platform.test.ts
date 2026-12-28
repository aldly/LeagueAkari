import { describe, expect, test } from 'vitest'

import { shouldUninstallWithUpdater } from './platform'

describe('uninstall platform guard', () => {
  test('only supports Windows x64', () => {
    expect(shouldUninstallWithUpdater('win32', 'x64')).toBe(true)
    expect(shouldUninstallWithUpdater('win32', 'arm64')).toBe(false)
    expect(shouldUninstallWithUpdater('darwin', 'x64')).toBe(false)
    expect(shouldUninstallWithUpdater('linux', 'x64')).toBe(false)
  })
})
