import type { AxiosInstance } from 'axios'
import { describe, expect, it, vi } from 'vitest'

import { AkariApiHttpApiAxiosHelper } from './api'

function createHttpMock() {
  const get = vi.fn().mockResolvedValue({ data: {} })
  const http = {
    defaults: { baseURL: undefined },
    get
  } as unknown as AxiosInstance

  return { get, http }
}

describe('Akari API HTTP helper', () => {
  it('uses Chinese for notice requests by default', () => {
    const { get, http } = createHttpMock()
    const api = new AkariApiHttpApiAxiosHelper(http)

    api.getLatestNotice()

    expect(get).toHaveBeenNthCalledWith(1, '/notice/v1/latest', {
      params: { lang: 'zh-CN' },
      signal: undefined
    })
  })

  it('maps each allowlisted config resource to its API path', () => {
    const { get, http } = createHttpMock()
    const api = new AkariApiHttpApiAxiosHelper(http)

    api.getConfig('sgp/league-servers')

    expect(get).toHaveBeenCalledWith('/config/v1/sgp/league-servers', {
      signal: undefined
    })

    api.getConfig('app/feature-gates')

    expect(get).toHaveBeenCalledWith('/config/v1/app/feature-gates', {
      signal: undefined
    })
  })

  it('maps contact channels to the public website content path', () => {
    const { get, http } = createHttpMock()
    const api = new AkariApiHttpApiAxiosHelper(http)

    api.getContactChannels()

    expect(get).toHaveBeenCalledWith('/website/v1/contact-channels', {
      signal: undefined
    })
  })
})
