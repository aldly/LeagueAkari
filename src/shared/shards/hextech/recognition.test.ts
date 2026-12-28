import { describe, expect, it } from 'vitest'

import { TitleReader, openingFestival, readFestival } from './recognition'
import type { Catalog } from './types'

const catalog: Catalog = {
  patch: '16.24',
  seq: 29,
  digest: '',
  start: '',
  asOf: '',
  matches: 1,
  heroes: {},
  items: {},
  augments: Object.fromEntries(
    ['邦！', '缩小引擎', '亮出你的剑', '秘术冲拳', '秘术冲击'].map((name, i) => [
      i + 1,
      { name, tier: 'gold' as const, internal: '', icon: '', effect: '' }
    ])
  )
}

function read(reader: TitleReader, titles: string[]) {
  return reader.read(
    titles.map((title, i) => ({ x: i * 0.2, y: 0.18, w: 0.16, h: 0.48, footer: 0.19, title }))
  )
}

describe('on-device title recognition', () => {
  it('recovers short repeated names and one missing or misread glyph while rejecting ambiguous text', () => {
    const reader = new TitleReader(catalog, {})
    expect(reader.identify('邦 ！邦 ！邦 ！邦 ！')).toBe(1)
    expect(reader.identify('缩 小 引')).toBe(2)
    expect(reader.identify('亮 出 你 的 劍')).toBe(3)
    expect(reader.identify('秘术冲脚')).toBeNull()
    expect(reader.identify('缩引')).toBeNull()
  })

  it('requires agreement in the same slot, clears changed and duplicate titles, and rereads after a scoreboard or layout change', () => {
    const reader = new TitleReader(catalog, { 340: '特殊奖励' })
    const titles = ['邦', '缩小引擎', '亮出你的剑']
    const ids = (names: string[]) => read(reader, names).map((c) => c.id)
    expect(ids(titles)).toEqual([null, null, null])
    expect(ids(titles)).toEqual([1, 2, 3])
    titles[1] = '秘术冲拳'
    expect(ids(titles)).toEqual([1, null, 3])
    expect(ids(titles)).toEqual([1, 4, 3])
    titles.push('特殊奖励')
    expect(ids(titles)).toEqual([null, null, null, null])
    expect(read(reader, titles)[3]).toMatchObject({ id: 340, label: '特殊奖励' })
    ids([])
    expect(ids(titles)).toEqual([null, null, null, null])
    expect(ids(['邦', '邦', '亮出你的剑', '特殊奖励'])).toEqual([null, null, 3, 340])
  })

  it('recognizes an imperfect long announcement but keeps short labels, chat and numeric effects strict', () => {
    const events = [
      { name: '团队', rule: '', cues: ['我们的名字是五杀乐队', '赛季之星五杀乐队'] },
      { name: '花', rule: '', cues: ['友军阵亡时会掉落一支蜡烛'] },
      { name: '额外选择', rule: '', cues: ['从4个强化符文中选择'] }
    ]
    expect(readFestival('公告 | 我们的字是五杀乐队！', events)?.name).toBe('团队')
    expect(readFestival('游戏提示 友 军 阵 亡 时 刽 卓 落 一 支 蜡 烛', events)?.name).toBe('花')
    for (const text of [
      '赛季之星六杀乐队',
      '【 队 伍 】我们的名字是五杀乐队',
      '从3个强化符文中选择',
      '我们的字是五杀乐队 | 友军阵亡时会掉落一支蜡烛',
      '友军阵亡时掉落金币'
    ]) {
      expect(readFestival(text, events)).toBeNull()
    }
  })

  it('ignores chat and contradictory clues and infers the opening festival only from a complete early hand', () => {
    const reader = new TitleReader(catalog, { 340: '特殊奖励' })
    const events = [
      { name: '音乐大师', rule: '四选一', cues: ['从4个强化符文中选择'] },
      { name: 'K/DA', rule: '集齐', cues: ['点燃火焰'] }
    ]
    expect(readFestival('[队伍]点燃火焰', events)).toBeNull()
    expect(readFestival('点燃火焰|从4个强化符文中选择', events)).toBeNull()
    expect(readFestival('从 ４ 个强化符文中选择', events)?.name).toBe('音乐大师')
    const titles = ['邦', '缩小引擎', '亮出你的剑', '秘术冲拳']
    expect(openingFestival(read(reader, titles), 3, 40, events)).toBeNull()
    const verified = read(reader, titles)
    expect(openingFestival(verified, 3, 40, events)).toMatchObject({
      name: '音乐大师',
      inferred: true
    })
    expect(openingFestival(verified, 3, 93, events)).toBeNull()
    expect(openingFestival(verified, 6, 42, events)).toBeNull()
    verified[0].label = '特殊奖励'
    expect(openingFestival(verified, 3, 40, events)).toBeNull()
  })
})
