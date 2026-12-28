import { getTabbedPageTitlebarConfig } from '@main-window/components/TabbedPage.vue'
import type { MainWindowPageRoute } from '@main-window/routes/types'

export const hextechRoute = {
  name: 'hextech',
  path: '/hextech/:section?',
  component: () => import('./Hextech.vue'),
  meta: { titlebar: getTabbedPageTitlebarConfig }
} satisfies MainWindowPageRoute
