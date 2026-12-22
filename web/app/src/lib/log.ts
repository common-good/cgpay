// The app's own short log, kept on the phone and sent with Feedback (see logHash), so the tech team can see what went wrong: the last 200 lines.
// Errors and failed server calls only; never card codes, tokens or passwords.
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { store } from '../storage'

const KEY = 'log', MAX = 200
type Line = [number, string]
let chain: Promise<unknown> = Promise.resolve()

/** Add a line. Lines added at once keep their order; a log that cannot be written is only lost. */
export const log = (m: string) => chain = chain.then(async () => {
  const ls = (await store.get<Line[]>(KEY)) ?? []
  ls.push([Date.now(), m.slice(0, 300)])
  await store.set(KEY, ls.slice(-MAX))
}).catch(() => {})

/** The log as text, oldest line first. */
export const logText = async () => ((await store.get<Line[]>(KEY).catch(() => undefined)) ?? []).map(([t, m]) => `${new Date(t).toISOString()} ${m}`).join('\n')

/**
 * For the end of the website's Feedback address: the log, the app's version and the platform. The page cannot read the phone's store, and what follows a # never reaches a server by itself; its form sends them with the message.
 * Only the end of a long log: a phone may refuse a very long address.
 */
export async function logHash() {
  const version = Capacitor.isNativePlatform() ? (await App.getInfo()).version : 'web'
  return '#' + new URLSearchParams({ log: (await logText()).slice(-20_000), version, platform: Capacitor.getPlatform() })
}
