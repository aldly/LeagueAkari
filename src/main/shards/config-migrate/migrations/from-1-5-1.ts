import type { SecondaryWindowAutoShowStage } from '@shared/shards/window-manager'
import type { AppThemeSetting } from '@shared/types/app-theme'
import { Like } from 'typeorm'

import { Setting } from '../../storage/entities/Settings'
import { type MigrationContext, hasMigration, markMigration } from './context'

export const MIGRATION_FROM_151 = 'akari-migration-from-1.5.1'
export const BACKGROUND_MATERIAL_SETTING_KEY = 'window-manager-main/backgroundMaterial'

const OLD_AUX_WINDOW = 'window-manager-main/aux-window'
const OLD_OPGG_WINDOW = 'window-manager-main/opgg-window'
const SECONDARY_WINDOW = 'window-manager-main/secondary-window'

async function migrateSecondaryWindow({ manager }: MigrationContext) {
  const records = await manager.findBy(Setting, [
    { key: Like(`${OLD_AUX_WINDOW}/%`) },
    { key: Like(`${OLD_OPGG_WINDOW}/%`) }
  ])

  if (!records.length) {
    return
  }

  const saved = new Map(records.map((record) => [record.key, record.value]))
  const auxEnabled = saved.get(`${OLD_AUX_WINDOW}/enabled`) ?? true
  const opggEnabled = saved.get(`${OLD_OPGG_WINDOW}/enabled`) ?? true

  const autoShowStages: SecondaryWindowAutoShowStage[] = []
  if (auxEnabled && (saved.get(`${OLD_AUX_WINDOW}/autoShow`) ?? true)) {
    autoShowStages.push('lobby')
  }

  if (opggEnabled && (saved.get(`${OLD_OPGG_WINDOW}/autoShow`) ?? true)) {
    autoShowStages.push('champ-select')
  }

  autoShowStages.push('in-game')

  const settings = {
    enabled: auxEnabled || opggEnabled,
    autoShowStages
  }

  for (const [key, value] of Object.entries(settings)) {
    await manager.save(Setting.create(`${SECONDARY_WINDOW}/${key}`, value))
  }

  for (const key of ['trackedBounds', 'opacity', 'pinned', 'showShortcut']) {
    const value = saved.get(`${OLD_OPGG_WINDOW}/${key}`)

    if (value !== undefined) {
      await manager.save(Setting.create(`${SECONDARY_WINDOW}/${key}`, value))
    }
  }

  await manager.remove(records)
}

async function migrateBackgroundMaterialSetting({ manager }: MigrationContext) {
  const saved = await manager.findOneBy(Setting, { key: BACKGROUND_MATERIAL_SETTING_KEY })

  if (saved?.value === 'mica') {
    await manager.save(Setting.create(BACKGROUND_MATERIAL_SETTING_KEY, 'system'))
  }
}

async function migrateTheme({ manager }: MigrationContext) {
  const record = await manager.findOneBy(Setting, { key: 'app-common-main/theme' })

  if (typeof record?.value !== 'string') {
    return
  }

  const themes: Record<string, AppThemeSetting> = {
    default: { themeId: 'classic', mode: 'system' },
    light: { themeId: 'classic', mode: 'light' },
    dark: { themeId: 'classic', mode: 'dark' },
    sakura: { themeId: 'sakura', mode: 'light' },
    butter: { themeId: 'butter', mode: 'light' },
    mint: { themeId: 'mint', mode: 'light' },
    graphite: { themeId: 'graphite', mode: 'dark' },
    cyber: { themeId: 'cyber', mode: 'dark' },
    aurora: { themeId: 'aurora', mode: 'dark' }
  }

  if (Object.hasOwn(themes, record.value)) {
    record.value = themes[record.value]
    await manager.save(record)
  }
}

export async function migrateFrom151(context: MigrationContext) {
  await migrateTheme(context)

  if (await hasMigration(context.manager, MIGRATION_FROM_151)) {
    return
  }

  context.logger.info('Start migrating settings', MIGRATION_FROM_151)

  await migrateSecondaryWindow(context)
  await migrateBackgroundMaterialSetting(context)

  await markMigration(context.manager, MIGRATION_FROM_151)

  context.logger.info(`Migration completed, to ${MIGRATION_FROM_151}`)
}
