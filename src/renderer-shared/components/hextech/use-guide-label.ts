import type { Guide } from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'

export function useGuideLabel() {
  const { t } = useTranslation()
  const title = (guide: Guide) => (guide.kind === 'stats' ? t('hextech.stats') : guide.title)
  const source = (guide: Guide) =>
    guide.author ? '@' + guide.author : t('hextech.source.' + guide.kind)
  const detail = (guide: Guide) =>
    guide.how || (guide.kind === 'stats' ? t('hextech.statsNote') : t('hextech.noNotes'))
  return { title, source, detail }
}
