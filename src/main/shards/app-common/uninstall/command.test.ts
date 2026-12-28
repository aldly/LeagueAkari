import { describe, expect, test } from 'vitest'

import { createUninstallUpdaterArguments } from './command'

describe('uninstall command arguments', () => {
  test('only removes the portable directory, including when its name has spaces', () => {
    const args = createUninstallUpdaterArguments({
      locale: 'en',
      appIds: ['league-akari', 'league-akari-dev'],
      appPath: String.raw`C:\League Akari`
    })

    expect(args.slice(args.indexOf('--dirs-to-remove'))).toEqual([
      '--dirs-to-remove',
      String.raw`C:\League Akari`
    ])
  })
})
