// This browser's own settings (the web's version of the store app's This device screen), kept in its storage: they belong to the browser, not the member.
// lockAccount: changing account asks for the password; lockSettings: opening This device does. Turning either off asks for it too.
export type DeviceSets = { lockAccount: boolean, lockSettings: boolean }
const KEY = 'cg-device'

export function deviceSets(): DeviceSets {
  try { return { lockAccount: false, lockSettings: false, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { lockAccount: false, lockSettings: false } }
}

export const setDevice = (k: keyof DeviceSets, v: boolean) => localStorage.setItem(KEY, JSON.stringify({ ...deviceSets(), [k]: v }))
