import type { Session } from 'electron'

export const NETWORK_MAIN_NAMESPACE = 'network-main'
export const NETWORK_SESSION_PARTITION = 'network'

export type NetworkSession = Pick<Session, 'fetch'>
