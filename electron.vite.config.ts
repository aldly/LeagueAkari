import yaml from '@modyfi/vite-plugin-yaml'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import { defineConfig, swcPlugin } from 'electron-vite'
import { execFileSync } from 'node:child_process'
import { resolve } from 'path'
import vueDevTools from 'vite-plugin-vue-devtools'

const minify = process.env.NODE_ENV === 'production'
const MAIN_EXTERNALS = [
  'electron',
  'typeorm',
  'better-sqlite3',
  /^league-akari-native-win32(?:\/.*)?$/
]

// 在解析 League Client 的标签时，需要考虑到这些自创的元素
// 作为参考，列在下面，同时供模板使用
// 暂未实装
const LC_CUSTOM_TAGS = new Set([
  'mainText',
  'stats',
  'active',
  'passive',
  'attention',
  'rarityMythic',
  'rarityLegendary',
  'rarityGeneric',
  'keywordStealth', // 隐形
  'scaleArmor',
  'scaleMR',
  'scaleAD',
  'scaleAP',
  'feSteal', // 物理吸血
  'flavorText', // 小字彩蛋
  'rules',
  'status',
  'speed',
  'shield',
  'heang', // 似乎是和治疗相关的，回复生命值
  'scaleMana',
  'scalemana', // 不知道为什么有小写的，虽然在 HTML 中都会看作小写
  'magicDamage',
  'trueDamage',
  'physicalDamage',
  'ornnBonus',
  'buffedStat',
  'nerfedStat',
  'keywordMajor' // 关键词护卫
])

export default defineConfig({
  main: {
    plugins: [
      swcPlugin(),
      yaml(),
      {
        name: 'hextech-observer',
        buildStart() {
          if (process.platform !== 'win32') return
          for (const file of [
            'Observer.cs',
            'GameInput.cs',
            'ControlPointer.cs',
            'ScoreboardProbe.cs',
            'Recognition.cs',
            'Vision.cs',
            'FestivalBadge.cs',
            'festival-badge.png'
          ])
            this.addWatchFile(resolve('native/win32-x64/hextech/' + file))
        },
        writeBundle() {
          if (process.platform === 'win32')
            execFileSync(process.execPath, [resolve('scripts/build-hextech-observer.cjs')], {
              windowsHide: true,
              stdio: 'inherit'
            })
        }
      }
    ],
    build: {
      minify,
      rollupOptions: {
        external: MAIN_EXTERNALS
      }
    },
    resolve: {
      alias: {
        '@shared': resolve('src/shared'),
        '@main': resolve('src/main'),
        '@resources': resolve('resources')
      }
    }
  },
  preload: {
    plugins: [swcPlugin()],
    build: {
      minify,
      rollupOptions: {
        external: ['electron']
      }
    },
    resolve: {
      alias: {
        '@shared': resolve('src/shared'),
        '@renderer-shared': resolve('src/renderer-shared')
      }
    }
  },
  renderer: {
    resolve: {
      alias: {
        '@main-window': resolve('src/renderer/src-main-window'),
        '@secondary-window': resolve('src/renderer/src-secondary-window'),
        '@hextech-overlay': resolve('src/renderer/src-hextech-overlay'),
        '@shared': resolve('src/shared'),
        '@renderer-shared': resolve('src/renderer-shared')
      }
    },
    plugins: [
      yaml(),
      vue({
        template: { compilerOptions: { isCustomElement: (tag) => LC_CUSTOM_TAGS.has(tag) } }
      }),
      tailwindcss(),
      vueDevTools(),
      vueJsx({
        tsTransform: 'built-in',
        babelPlugins: [['@babel/plugin-syntax-decorators', { legacy: true }]]
      })
    ],
    build: {
      minify,
      rollupOptions: {
        input: {
          mainWindow: resolve(__dirname, 'src/renderer/main-window.html'),
          hextechOverlay: resolve(__dirname, 'src/renderer/hextech-overlay.html'),
          secondaryWindow: resolve(__dirname, 'src/renderer/secondary-window.html')
        }
      }
    }
  }
})
