// The app's settings, kept on the phone (they survive sign-out: they belong to the phone, not the member).
import { store } from '../storage'

// lockAccount: changing account asks for the password (only when the member has more than one account); lockSettings: opening Settings does.
export type Settings = { frontCamera: boolean, lockAccount: boolean, lockSettings: boolean }
const DFT: Settings = { frontCamera: false, lockAccount: false, lockSettings: false }

/** The settings. The one lock of earlier versions (locked) becomes both locks, and is dropped at the next change. */
export async function settings(): Promise<Settings> {
  const { locked, ...s } = (await store.get<Partial<Settings> & { locked?: boolean }>('settings')) ?? {}
  return { ...DFT, ...(locked ? { lockAccount: true, lockSettings: true } : {}), ...s }
}

export const setSetting = async (k: keyof Settings, v: boolean) => store.set('settings', { ...await settings(), [k]: v })

/** Whether the setting is a lock, whose turning off needs the password. */
export const isLock = (k: keyof Settings) => k === 'lockAccount' || k === 'lockSettings'
