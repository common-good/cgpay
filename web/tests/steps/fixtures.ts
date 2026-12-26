import { test as base, createBdd, defineParameterType } from 'playwright-bdd'
import type { Page, APIResponse, Response } from '@playwright/test'
import { TestDb } from '../support/test-db'
import { Vars, parseValue } from '../support/vars'
import { writeCameraVideo } from '../support/camera'
import resetCodes from '../support/reset-codes'

// What the steps work with: the page, the test database, the scenario's variables, and the time the scenario started (unix seconds).
export type App = { page: Page, testDb: TestDb, vars: Vars, now: number, reply?: Record<string, unknown>, storeApp?: boolean, offline?: boolean, mfa?: string, who?: string, acting?: string, appToken?: string, lastFetch?: APIResponse, posted?: Record<string, Record<string, unknown>>, failed?: string[], seen?: string[] }

type Fixtures = { testDb: TestDb, app: App }

// `testDb` is an auto fixture: it runs before every scenario, so each one starts
// from the default test accounts (the old app's Before() hook did the same).
export const test = base.extend<Fixtures>({
  testDb: [
    async ({ request }, use) => {
      const db = new TestDb(request)
      await db.initialize()
      await db.clearSignups()
      await resetCodes.clear()
      await use(db)
    },
    { auto: true }
  ],
  app: async ({ page, testDb, baseURL }, use) => {
    writeCameraVideo('') // every scenario starts with the camera seeing nothing (the file keeps what an earlier scenario showed)
    // The legacy app returns members to the dashboard PHP knows (cgpayUrl, a dev server); the tests run against their own server.
    await page.route('**/api/handoff', async route => {
      const res = await route.fetch()
      const body = JSON.stringify({ ...(await res.json()), dashboardUrl: baseURL })
      await route.fulfill({ response: res, body, headers: { ...res.headers(), 'content-length': String(Buffer.byteLength(body)) } })
    })
    await page.clock.install() // time flows as usual, but a long "wait" jumps it ahead
    const app: App = { page, testDb, vars: new Vars(), now: Math.floor(Date.now() / 1000) }
    // The store app's sign-in answers with an MFA handle when the member must give the emailed passcode; the test endpoint can read the passcode from it.
    page.on('request', r => { const op = r.method() === 'POST' && new URL(r.url()).pathname.match(/^\/api\/(.+)$/)?.[1]; if (op) (app.posted ??= {})[op] = r.postDataJSON() ?? {} })
    page.on('response', async res => { if (/\/api\/(app\/(signin|card)|login)$/.test(res.url())) app.mfa = (await res.json().catch(() => null))?.mfa ?? app.mfa })
    // Each page and page data reply, by path, and those that failed on the server, for "on page". Page data is read here, before
    // the page gets it, because a reply's body is not always still readable from a response event.
    const saw = (path: string, bad: boolean) => { (app.seen ??= []).push(path); if (bad) (app.failed ??= []).push(path) }
    page.on('response', res => { if (isPage(page, res)) saw(new URL(res.url()).pathname, res.status() >= 500) })
    await page.route('**/__data.json*', async route => {
      const res = await route.fetch(), body = await res.text(), { 'content-length': _, 'content-encoding': __, ...headers } = res.headers()
      saw(new URL(route.request().url()).pathname.slice(0, -'/__data.json'.length) || '/', res.status() >= 500 || dataFailed(body))
      await route.fulfill({ response: res, body, headers })
    })
    await use(app)
  }
})

function isPage(page: Page, res: Response) {
  try { return res.request().resourceType() === 'document' && res.frame() === page.mainFrame() } catch { return false }
}

// Page data from a load that threw: SvelteKit answers that with status 200 and an error node (in the first line of a streamed
// reply; a thrown error has no status).
function dataFailed(body: string) {
  try {
    const nodes: ({ type?: string, status?: number } | null)[] = JSON.parse(body.split('\n')[0]).nodes ?? []
    return nodes.some(n => n?.type === 'error' && !(Number(n.status) < 500))
  } catch { return false }
}

export const { Given, When, Then } = createBdd(test)

// A step that works as setup (Given) or as an action (When). Checks are Then steps, with their own definitions.
export const GWhen = ((pattern: any, fn: any) => { Given(pattern, fn); When(pattern, fn) }) as unknown as typeof Given

// {value} in a step pattern: a quoted string, a number, or a JSON array or object.
defineParameterType({ name: 'value', regexp: /"[^"]*"|'[^']*'|-?\d+(?:\.\d+)?|\[.*\]|\{.*\}/, transformer: parseValue })
