import { expect, type Frame, type Route } from '@playwright/test'
import type { App } from '../steps/fixtures'
import { acct, isNickname } from './accounts'
import { resolve } from './magic'
import { writeCameraVideo } from './camera'
import { qrOf, uidOf } from './accounts'
import { setPasscode } from './signin-codes'

// What the steps do in the browser. The only place that knows element ids (data-testid) and URLs.
// Checks are named so... and say what they were looking for when they fail.

// Where the Pay and Charge buttons lead when the device has a camera (the legacy app, see CGPAY_PWA_URL).
const LEGACY_APP = `http://localhost:${process.env.E2E_PWA_PORT ?? '3000'}`
// The transaction features run against the store app's bundled screens; E2E_SCREENS=legacy uses the legacy app instead (see playwright.config.ts).
const BUNDLED_MODE = process.env.E2E_SCREENS !== 'legacy'
// Where the tests serve the store app's bundled screens (PUBLIC_APP_URL in playwright.config.ts).
const BUNDLED = `http://localhost:${process.env.E2E_APP_PORT ?? '5180'}`

const REAL_WAIT_MAX = 5 // seconds

// An element id (like btn-signin or ckNum) starts with a lowercase letter and has no spaces or punctuation except - and _.
const STATUS_BAR = 40 // px
const looksLikeId = (s: string) => /^[a-z][A-Za-z0-9_-]*$/.test(s)

const phpBase = () => (process.env.PUBLIC_PHP_BASE_URL ?? 'http://localhost/cg/cgmembers').replace(/\/+$/, '')
const text = (app: App, v: unknown, field?: string) => String(resolve(v, field, app))
const hi = (app: App) => app.page.getByText(/^Hi, /)
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Everything but the store app's own files fails, as with no signal (the app's files come from the phone).
const cutOff = (r: Route) => new URL(r.request().url()).origin === BUNDLED ? r.continue() : r.abort('internetdisconnected')

// Put a value in the element with this id: choose it if the element is a select, otherwise type it.
async function setField(app: App, id: string, value: unknown) {
  const el = app.page.getByTestId(id)
  const v = text(app, value, id)
  const tag = await el.evaluate(e => e.tagName)
  if (tag === 'SELECT') await el.selectOption({ label: v })
  else if (tag === 'SPAN') await tapPad(app, 'c' + Math.round(+v * 100)) // the store app's amount pad
  else await el.fill(v)
}

/** Tap the amount pad's keys: digits, c (clear) and b (backspace). */
async function tapPad(app: App, keys: string) { for (const k of keys) await app.page.getByTestId('pad-' + k).click() }

// The page here did not fail on the server (see fixtures.ts). Playwright may report a page's reply after the address change,
// so wait for one for this page, but not long: a page reached without a server load has none. Each check starts afresh.
async function soLoaded(app: App, at: string, here: (path: string) => boolean) {
  await expect.poll(() => (app.seen ?? []).some(here), { timeout: 1000 }).toBe(true).catch(() => {})
  const failed = (app.failed ?? []).filter(here)
  app.failed = []; app.seen = []
  expect(failed, `${at}: the page failed on the server`).toEqual([])
}

async function checkSignedIn(app: App, who: string) {
  if (who === 'nobody') return await expect(hi(app), `signed in as "nobody"`).toHaveCount(0)
  await expect(hi(app), `signed in as "${who}"`).toHaveText(`Hi, ${isNickname(who) ? acct(who).fullName : who}`, { timeout: 15_000 }) // a full name for an account made in the scenario
}

export default {
  /** The browser says it is an Android phone (for requests from now on). */
  async androidPhone(app: App) {
    const ua = 'Mozilla/5.0 (Linux; Android 14; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
    await app.page.route('**/*', r => r.fallback({ headers: { ...r.request().headers(), 'user-agent': ua } }))
  },

  /** Request a path without following a redirect (the reply is kept for "location"). */
  async fetch(app: App, path: string) { app.lastFetch = await app.page.request.get('/' + path, { maxRedirects: 0 }) },

  /** The last fetch redirected here ("php:x" is page x of the PHP site). */
  async soLocation(app: App, url: string) {
    if (!app.lastFetch) throw new Error('location "...": use fetch "..." first')
    expect(app.lastFetch.headers()['location'], `location "${url}"`).toBe(url.replace(/^php:/, phpBase() + '/'))
  },

  /** The link with this id leads to this address ("php:x" is page x of the PHP site, "x" is page x of this site; a full URL as it is), in a new tab or not. */
  async soLinkGoesTo(app: App, id: string, url: string, newTab = false) {
    const el = app.page.getByTestId(id), at = `link "${id}" ${newTab ? 'opens' : 'goes to'} "${url}"`
    await expect(el, at).toHaveAttribute('href', url.startsWith('php:') ? url.replace(/^php:/, phpBase() + '/') : /^(https?|mailto):/.test(url) ? url : '/' + url)
    await (newTab ? expect(el, at).toHaveAttribute('target', '_blank') : expect(el, at).not.toHaveAttribute('target', '_blank'))
  },

  /** A phone-sized window, where the header's menu folds behind its button. */
  async narrowScreen(app: App) { await app.page.setViewportSize({ width: 390, height: 800 }) },

  /** The phone draws its status bar over the top of the page, and says so in the safe area (a phone's edge-to-edge screen). */
  async phoneStatusBar(app: App) {
    const cdp = await app.page.context().newCDPSession(app.page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: STATUS_BAR } } as never)
  },

  async soBelowStatusBar(app: App, id: string) {
    await expect.poll(async () => (await app.page.getByTestId(id).boundingBox())?.y, `below the status bar "${id}"`).toBe(STATUS_BAR)
  },

  /** The browser holds this cookie with this value ("" means it holds none). */
  async soCookie(app: App, name: string, value: string) {
    const hit = (await app.page.context().cookies()).find(c => c.name === name)
    expect(hit ? decodeURIComponent(hit.value) : '', `cookie "${name}"`).toBe(value)
  },

  /** Switch the signed-in person to act as a company (PHP does the switch; node follows via whoami). */
  async actingAs(app: App, who: string) {
    const php = (process.env.PUBLIC_PHP_BASE_URL ?? 'http://localhost/cg/cgmembers').replace(/\/+$/, '')
    await app.page.request.get(`${php}/change-account/acct=${acct(who).identifier}`, { maxRedirects: 0 }) // shares the page's cookies; PHP then redirects to a dashboard we don't need
    app.acting = who
    if (app.appToken) await this.appSignIn(app)
    await app.page.goto('/')
  },

  /**
   * Sign the store app's screens in by token as the member signed in on the live site, acting for the account the live site acts for:
   * put in the app's store what its own sign-in and choice of account would (the screens take no credentials from the dashboard).
   * The app starts in the test env (ownerOp:test, see the app's lib/register).
   */
  async appSignIn(app: App, as = app.acting ?? app.who) {
    if (!app.who || !as) return
    const req = app.page.request, a = acct(app.who), uid = uidOf(as)
    if (!app.appToken) app.appToken = (await (await req.post('/api/app/signin', { data: { identifier: a.fullName, password: a.password, label: 'test' } })).json()).token
    if (!app.appToken) throw new Error(`in the store app: signing the app in as "${app.who}" gave no token`)
    app.vars.set('token', app.appToken)
    const m = await (await req.post('/api/app/device', { data: { token: app.appToken } })).json()
    const device = m.accounts?.find((x: { uid: number }) => x.uid === uid)?.device
    if (!device) throw new Error(`in the store app: "${app.who}" cannot use the app for "${as}"`)
    const p = await app.page.context().newPage()
    await p.goto(BUNDLED + '/#screen=home')
    await p.evaluate(kv => new Promise((ok, no) => {
      const r = indexedDB.open('cgpay', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('kv')
      r.onsuccess = () => {
        const tx = r.result.transaction('kv', 'readwrite')
        for (const [k, v] of kv) tx.objectStore('kv').put(v, k as string)
        tx.oncomplete = () => { r.result.close(); ok(null) }
        tx.onerror = () => no(tx.error)
      }
    }), [['secure:token', app.appToken], ['member', m], ['acct', uid], ['device', device], ['ownerOp:test', [uid]]] as [string, unknown][]) // a company chosen here is owner-operated, not a cash register (cash-register.feature covers that)
    await p.close()
  },

  /**
   * Give the device a camera or take it away ("present" or "absent"). The browser has a fake camera, so "present" only waits
   * until the dashboard has found it (until then Pay and Receive lead to PHP); "absent" hides it, then reload so the dashboard notices.
   */
  async camera(app: App, state: string) {
    if (state !== 'present' && state !== 'absent') throw new Error(`camera "${state}": say "present" or "absent".`)
    if (state === 'present' && BUNDLED_MODE) return await this.inStoreApp(app) // the app's dashboard needs no camera test
    if (state === 'present') return await expect(app.page.getByTestId('btn-pay'), 'camera "present": the dashboard found the camera').toHaveAttribute('href', /\/handoff#intent=/)
    await app.page.addInitScript((hasCamera: boolean) => {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { enumerateDevices: async () => hasCamera ? [{ kind: 'videoinput' }] : [] }
      })
    }, false)
    await app.page.reload()
  },

  /** The camera sees this account's QR code (set before the scan page opens). */
  async cameraShows(app: App, who: string) { writeCameraVideo(who === 'nobody' ? '' : qrOf(who)) }, // a white picture, for "nobody"

  /** The page runs inside the store app's WebView, which marks its user agent (see web/app/capacitor.config.ts). */
  async inStoreApp(app: App) {
    await app.page.addInitScript(() => {
      const ua = navigator.userAgent + ' CGPayApp'
      Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => ua })
    })
    await app.page.reload()
    app.storeApp = true
    if (!app.page.url().includes('/login')) await this.appSignIn(app)
  },

  /** Choose a file for a file input: one of the app's own pictures in static/, so the tests need no picture of their own. */
  async choose(app: App, file: string, id: string) { await app.page.getByTestId(id).setInputFiles(`static/${file}`) },

  // Wait until it is enabled first: Playwright's own wait on a disabled button sometimes loses the click, the mouse events never
  // reaching the page (the signup button, enabled when the captcha's token arrives: 6 clicks lost in 20, none in 40 this way).
  // An item of the PHP site's header menus opens its menu first (as when hovering), and is clicked in the menu that opens.
  async click(app: App, id: string) {
    const all = app.page.getByTestId(id), el = all.filter({ visible: true }), menu = app.page.locator('.popmenu').filter({ has: all })
    if (await menu.count() && !await el.count()) await menu.first().locator('xpath=following-sibling::a').hover()
    await expect(el, `click "${id}"`).toBeEnabled({ timeout: 15_000 })
    await el.click()
  },

  async input(app: App, id: string, value: unknown) { await setField(app, id, value) },

  async pad(app: App, keys: string) { await tapPad(app, keys) },
  async type(app: App, text: string) { await app.page.keyboard.type(text) },

  /** Fill in several elements: a table with the element ids in the header row and the values in the one row below. Selects work too. */
  async inputRow(app: App, table: { raw(): string[][] }) {
    const [ids, values, ...extra] = table.raw()
    if (!values || extra.length) throw new Error('input: needs a header row with the element ids and exactly one row of values below it.')
    for (const [i, id] of ids.entries()) await setField(app, id, values[i])
  },

  /** Fill in a PHP page's form by field name (a table like input:'s) and submit it. A radio button gets the value checked. */
  async submitPhpForm(app: App, table: { raw(): string[][] }) {
    const [names, values] = table.raw(), form = app.page.locator('form', { has: app.page.locator(`[name="${names[0]}"]`) })
    for (const [i, k] of names.entries()) {
      const el = form.locator(`[name="${k}"]`), v = text(app, values[i], k)
      if (await el.first().getAttribute('type') === 'radio') await form.locator(`[name="${k}"][value="${v}"]`).check()
      else await el.fill(v)
    }
    await form.locator('[type="submit"]').click()
  },

  /**
   * Cut the connection (or restore it), as on a phone with no signal: every request but the store app's own files fails,
   * so the live site and PHP's API cannot be reached. A scan then starts from the app's own home screen.
   * (The browser's own offline switch is no use: a page loaded while it is on cannot fetch anything after it is off again.)
   */
  async network(app: App, on: boolean) {
    const ctx = app.page.context()
    app.offline = !on
    if (on) {
      await ctx.unroute('**/*', cutOff)
      for (const p of ctx.pages()) await p.evaluate(() => window.dispatchEvent(new Event('online'))) // what the browser does when the network returns
    } else await ctx.route('**/*', cutOff)
  },

  /** Turn multi-factor authentication on for this account, so signing in asks for the emailed passcode. */
  async mfaOn(app: App, who: string) { await app.testDb.mfaOn(uidOf(who)) },

  /**
   * Put the passcode emailed for the sign-in that asked for one into the variable "passcode" (the email itself is out of reach of a test):
   * set by the test when node made it (node keeps only its hash; its handle is 64 hex digits), else read from PHP's handle.
   */
  async passcodeEmailed(app: App) {
    await expect.poll(() => app.mfa, 'passcode emailed: the sign-in asked for one').toBeTruthy()
    app.vars.set('passcode', /^[0-9a-f]{64}$/.test(app.mfa!) ? await setPasscode(app.mfa!) : await app.testDb.passcode(app.mfa!))
  },

  /** Read the code PHP emailed to this new account for finishing its signup into the variables "qid" and "code" (the email itself is out of reach of a test). */
  async signupCodeEmailed(app: App, email: string) {
    const a = (await app.testDb.signups()).find(r => r.email === email)
    if (!a) throw new Error(`signup code emailed to "${email}": no account made by signing up has that email`)
    app.vars.set('qid', a.qid)
    app.vars.set('code', a.code)
  },

  async onPage(app: App, path: string) { await app.page.goto('/' + text(app, path)) },

  /** Open the link a reply carried (a field with a whole address, like the one-time link of app/enter). */
  async openReply(app: App, field: string) { await app.page.goto(String(app.reply?.[field])) },

  async onPhpPage(app: App, path: string) { await app.page.goto(`${phpBase()}/${path}`) },
  async press(app: App, key: string, n = 1) { for (let i = 0; i < n; i++) await app.page.keyboard.press(key) },

  async reload(app: App) { await app.page.reload() },

  /** Sign this member out of every device on the server, as from another phone: sign in there, then sign out everywhere. */
  async allSignedOut(app: App, who: string) {
    const req = app.page.request, a = acct(who)
    const { token } = await (await req.post('/api/app/signin', { data: { identifier: a.fullName, password: a.password, label: 'elsewhere' } })).json()
    if (!token) throw new Error(`all devices signed out for "${who}": signing in elsewhere gave no token`)
    expect((await req.post('/api/app/revoke', { data: { token, everywhere: true } })).ok(), 'all devices signed out: the server signed them out').toBeTruthy()
  },

  /** Open the store app's own screens on a phone with no account on it (each scenario's browser starts with empty storage). */
  /** The phone has no room left: every write to the bundled screens' store fails, now and after a reload (deleting still works). */
  async storageFull(app: App) {
    const full = () => { IDBObjectStore.prototype.put = () => { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError') } }
    await app.page.addInitScript(full)
    await app.page.evaluate(full)
  },

  /** The store app acts for this account, whatever the live site acts for (as after switching account on a PHP page). */
  async storeAppActsAs(app: App, who: string) { await this.appSignIn(app, who) },

  /** The store app is a build that starts at demo (VITE_START_ENV=demo), which the dev server serves module by module. */
  async storeAppForDemo(app: App) {
    await app.page.route('**/lib/env.ts*', async r => {
      const res = await r.fetch()
      await r.fulfill({ response: res, body: (await res.text()).replace('import.meta.env.VITE_START_ENV', "'demo'") })
    })
  },

  async storeAppNoAccount(app: App) { await this.storeAppOpens(app) },

  /** The legacy app's link to /moved (with the code kept by legacyMove) opens in the store app (a phone that has it), or in the browser (one that does not). */
  async legacyLink(app: App, where: string) {
    const code = encodeURIComponent(String(app.vars.get('moved')))
    if (where === 'browser') return void await app.page.goto(`/moved?c=${code}`)
    if (where !== 'store app') throw new Error(`legacy link opens in "${where}": say "browser" or "store app".`)
    await this.storeAppOpens(app, `/#claim=${code}`)
  },

  /**
   * Open the store app's own screens, as when the member opens the app (what the phone keeps stays); path: what the phone opens it with.
   * Pages it opens on the live site run in its WebView, which marks the user agent (see inStoreApp).
   */
  async storeAppOpens(app: App, path = '/') {
    if (!app.storeApp) await app.page.addInitScript(() => {
      const ua = navigator.userAgent + ' CGPayApp'
      Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => ua })
    })
    const go = async (url: string) => { // a navigation the last step started (such as the dashboard after a transaction) may still be on its way
      try { await app.page.goto(url) } catch (er) {
        if (!/interrupted by another navigation/.test(String(er))) throw er
        await app.page.waitForLoadState()
        await app.page.goto(url)
      }
    }
    if (path.includes('#')) await go('about:blank') // from one app screen to another only the # changes, which would not reload the app
    await go(BUNDLED + path)
    app.storeApp = true
  },

  /**
   * Scan this account's QR code to pay or charge it ("pay" or "charge"), starting from the dashboard: the camera shows the code,
   * then the dashboard's Pay or Charge button leads to the scanner (through the start page, which companies skip).
   */
  async scan(app: App, who: string, why: string) {
    const btn = { pay: 'btn-pay', charge: 'btn-receive' }[why]
    if (!btn) throw new Error(`scan "${who}" to "${why}": say "pay" or "charge".`)
    writeCameraVideo(qrOf(who))
    if (app.offline) await app.page.goto(BUNDLED + '/'); else await app.page.goto('/')
    if (BUNDLED_MODE || app.storeApp || app.offline) return await this.scanInBundled(app, btn)
    await this.camera(app, 'present')
    await app.page.getByTestId(btn).click()
    await app.page.waitForURL(/\/(tx-start|scan)$/, { timeout: 15_000 })
    if (app.page.url().endsWith('/tx-start')) await app.page.getByTestId('btn-scan').click()
    await app.page.waitForURL(/\/(tx|)$/, { timeout: 15_000 }) // the transaction page, or the dashboard when the scan fails
  },

  // The store app's bundled screens: the dashboard (in the app) opens them, the start page is skipped by companies, and a failed scan returns to the dashboard.
  async scanInBundled(app: App, btn: string) {
    if (!app.offline && !app.storeApp) await this.inStoreApp(app)
    let opened = app.page.url().startsWith(BUNDLED) // the screens can open, scan and fail back to the dashboard before a locator sees them
    const saw = (f: Frame) => { if (f === app.page.mainFrame() && f.url().startsWith(BUNDLED)) opened = true }
    app.page.on('framenavigated', saw)
    await app.page.getByTestId(btn).click()
    await expect.poll(() => opened, { message: 'scan: the bundled screens opened', timeout: 15_000 }).toBe(true)
    app.page.off('framenavigated', saw)
    const screen = (name: string) => app.page.locator(`[data-screen="${name}"]`), end = screen('tx').or(screen('switch')).or(app.page.getByTestId('balance'))
    const at = 'scan: the transaction screen, the switch screen, or the dashboard when the scan fails'
    await expect(screen('tx-start').or(end), at).toBeVisible({ timeout: 15_000 })
    if (await screen('tx-start').count()) { await app.page.getByTestId('btn-scan').click(); await expect(end, at).toBeVisible({ timeout: 15_000 }) }
  },

  /** Make the server act as demo (the store app switches to demo by a test card there), or not. */
  async serverIsDemo(app: App, on: boolean) { await app.testDb.demo(on) },

  /**
   * Let this many seconds pass. Up to REAL_WAIT_MAX they pass for real; longer waits jump the page's clock ahead (see the app fixture),
   * as if the device lay untouched that long, so a long timeout costs no testing time.
   */
  async wait(app: App, seconds: number) {
    if (seconds <= REAL_WAIT_MAX) return await new Promise(ok => setTimeout(ok, seconds * 1000))
    await app.page.waitForLoadState('networkidle') // what the last click started (an unlock, say) is done, so its timers start before the jump
    await app.page.clock.fastForward(seconds * 1000)
  },

  async select(app: App, id: string, label: string) { await setField(app, id, label) },

  /** The live site answers this /api/app endpoint as it should again (after serverErrorPage). */
  async serverAnswersAgain(app: App, endpoint: string) { await app.page.context().unroute(`**/api/app/${endpoint}`) },

  /** From now on the live site answers this /api/app endpoint with an error page (status 200, not JSON), as when a proxy in between fails. */
  async serverErrorPage(app: App, endpoint: string) {
    await app.page.context().route(`**/api/app/${endpoint}`, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>Fatal error</body></html>' }))
  },

  /** From now on the site's pages show this long before their scripts run, as on a slow phone. */
  async scriptsSlow(app: App, seconds: number) {
    await app.page.context().route('**/_app/immutable/**/*.js', async r => {
      await new Promise(ok => setTimeout(ok, seconds * 1000))
      await r.fallback().catch(() => {}) // the page may be gone by then
    })
  },

  /** From now on the live site refuses this /api/app endpoint with this error code, for a refusal the local server never gives. */
  async serverRefuses(app: App, endpoint: string, error: string) {
    await app.page.context().route(`**/api/app/${endpoint}`, r => r.fulfill({ status: 403, json: { error } }))
  },

  /** From now on the live site takes this long to answer this /api/app endpoint (no answer, if the connection is gone by then). */
  async serverSlow(app: App, endpoint: string, seconds: number) {
    await app.page.context().route(`**/api/app/${endpoint}`, async r => {
      await new Promise(ok => setTimeout(ok, seconds * 1000))
      await (app.offline ? r.abort('internetdisconnected') : r.fallback()).catch(() => {}) // the page may be gone by then
    })
  },

  /**
   * Make sure this person is signed in: run the app (for "nobody") or sign in through the form, with the standard password.
   * Fails if somebody else is already signed in.
   */
  async signedIn(app: App, who: string) {
    const { page } = app
    if (page.url() === 'about:blank') await page.goto('/')
    app.who = who === 'nobody' ? undefined : who
    if (who === 'nobody' || await hi(app).count()) return await checkSignedIn(app, who)
    await page.goto('/login')
    await page.getByTestId('identifier').fill(acct(who).fullName)
    await page.getByTestId('password').fill(acct(who).password ?? '')
    await page.getByTestId('btn-signin').click()
    await expect(page, `signed in as "${who}" (the dashboard)`).toHaveURL(/^[^/]+\/\/[^/]+\/$/, { timeout: 15_000 })
  },

  async browserCookie(app: App, name: string, value: string) {
    await app.page.context().addCookies([{ name, value, domain: 'localhost', path: '/', secure: true, httpOnly: true }])
  },

  /**
   * Leave a session cookie PHP does not know in the browser, which sends it ahead of the good one on API calls
   * (a longer path goes first). Online it is an older scope of the same name; locally a host has only one scope, so the path stands in.
   */
  async staleSessionCookie(app: App) {
    await app.page.context().addCookies([{ name: process.env.PHP_SSO_COOKIE_NAME as string, value: 'stale', domain: 'localhost', path: '/api', secure: true, httpOnly: true }])
  },

  /** The page's address (hash included) no longer mentions this, for example a parameter the page should have removed. */
  async soAddressHasNo(app: App, part: string) {
    await expect.poll(() => app.page.url(), `address has no "${part}"`).not.toContain(part)
  },

  /** The store app still holds this many transactions the server did not clearly accept (each kept with the reason). */
  async soAppKeepsRefused(app: App, n: number) {
    const count = () => app.page.evaluate(() => new Promise<number>((ok, no) => {
      const db = indexedDB.open('cgpay')
      db.onerror = () => no(db.error)
      db.onsuccess = () => {
        const q = db.result.transaction('kv').objectStore('kv').getAll(IDBKeyRange.bound('tx:', 'tx:\uffff'))
        q.onsuccess = () => ok(q.result.filter((t: { error?: string }) => t.error).length)
      }
    }))
    await expect.poll(count, { message: `the app keeps ${n} refused transactions` }).toBe(n)
  },

  /** The phone's battery is at this level, not charging (for pages loaded from now on). */
  async battery(app: App, pct: number) { await app.page.addInitScript(level => { (navigator as any).getBattery = async () => ({ level, charging: false }) }, pct / 100) },

  /** The browser's clock (the phone's, to the app) is this many hours behind the real time. */
  async phoneClockSlow(app: App, hours: number) { await app.page.clock.setSystemTime(Date.now() - hours * 3600_000) },

  /** The checkbox is ticked (yes) or not. */
  async soChecked(app: App, id: string, yes = true) {
    const el = app.page.getByTestId(id)
    await (yes ? expect(el, `checked "${id}"`).toBeChecked({ timeout: 10_000 }) : expect(el, `unchecked "${id}"`).not.toBeChecked({ timeout: 10_000 }))
  },

  async soError(app: App, message: string) {
    await expect(app.page.getByRole('alert').filter({ hasText: message }).first(), `error "${message}"`).toBeVisible({ timeout: 10_000 })
  },

  async soFocusOn(app: App, id: string) { await expect(app.page.getByTestId(id), `focus on "${id}"`).toBeFocused() },

  async soOnPage(app: App, path: string) {
    const here = new RegExp(`^[^/]+//[^/]+/${escapeRegExp(path)}$`), screen = app.page.locator(`[data-screen="${path}"]`)
    if ((BUNDLED_MODE || app.storeApp) && ['signin', 'home', 'tx-start', 'scan', 'switch', 'tx', 'accounts', 'settings', 'unlock'].includes(path)) {
      if (app.storeApp) return await expect(screen, `on page "${path}" (bundled screen)`).toBeVisible({ timeout: 15_000 })
      return await expect(async () => {
        if (!here.test(app.page.url()) || app.page.url().startsWith(BUNDLED)) await expect(screen).toBeVisible({ timeout: 500 })
      }, `on page "${path}" (bundled screen or this site's page)`).toPass({ timeout: 15_000 })
    }
    if (app.storeApp && !path) await expect(app.page, 'on page "" (left the bundled screens)').not.toHaveURL(new RegExp(`^${escapeRegExp(BUNDLED)}`), { timeout: 15_000 })
    await expect(app.page, `on page "${path}"`).toHaveURL(here, { timeout: 15_000 })
    await soLoaded(app, `on page "${path}"`, p => p === '/' + path.split('?')[0])
  },

  // A page on the PHP member site, by its path below PUBLIC_PHP_BASE_URL.
  async soOnPhpPage(app: App, path: string) {
    await expect(app.page, `on PHP page "${path}"`).toHaveURL(new RegExp(`/cgmembers/${escapeRegExp(path)}$`), { timeout: 15_000 })
    await soLoaded(app, `on PHP page "${path}"`, p => p.endsWith(`/cgmembers/${path}`))
  },

  /** The Pay and Charge buttons lead to the legacy app ("legacy app"), node's Pay and Charge form ("form") or the store app's bundled screens ("bundled screens"). */
  async soPayAndChargeGoTo(app: App, where: string) {
    const link = (n: number) => app.page.locator('.actions .action-btn').nth(n)
    const at = `pay and charge go to "${where}"`
    if (where === 'legacy app') {
      await expect(link(0), at).toHaveAttribute('href', `${LEGACY_APP}/handoff#intent=pay`)
      await expect(link(1), at).toHaveAttribute('href', `${LEGACY_APP}/handoff#intent=charge`)
    } else if (where === 'form') {
      await expect(link(0), at).toHaveAttribute('href', '/tx/pay')
      await expect(link(1), at).toHaveAttribute('href', '/tx/charge')
    } else if (where === 'bundled screens') {
      for (const [n, intent] of [[0, 'pay'], [1, 'charge']] as const) await expect(link(n), at).toHaveAttribute('href', new RegExp(`^${BUNDLED}/#intent=${intent}&acct=\\d+$`))
    } else throw new Error(`${at}: say "legacy app", "form" or "bundled screens".`)
  },

  /** Define a variable as the 6 digits in the newest email, read on the Show email page in a tab of its own. */
  async setVarFromEmail(app: App, name: string) {
    const p = await app.page.context().newPage()
    await p.goto('/show-email')
    await expect(async () => { await p.getByTestId('email-1').click(); await expect(p.getByTestId('email-body')).toBeVisible({ timeout: 500 }) }, 'the newest email opens').toPass()
    const body = p.frameLocator('[data-testid="email-body"]').locator('body')
    await expect(body, `var "${name}" is the code in the newest email: it has a 6-digit code`).toHaveText(/\b\d{6}\b/) // waits for the frame to load
    app.vars.set(name, (await body.innerText()).match(/\b\d{6}\b/)![0])
    await p.close()
  },

  /** The email open on the Show email page has this text. */
  async soEmailShows(app: App, what: string) { await expect(app.page.frameLocator('[data-testid="email-body"]').getByText(text(app, what)).first(), `email shows "${what}"`).toBeVisible() },

  /** The open email's frame allows no scripts, and no access to the page around it. */
  async soEmailRunsNoScripts(app: App) {
    const box = app.page.getByTestId('email-body')
    await expect(box, 'email runs no scripts').toHaveAttribute('sandbox', /./)
    await expect(box, 'email runs no scripts').not.toHaveAttribute('sandbox', /allow-(scripts|same-origin)/)
  },

  /** Something is visible: an element if the text looks like an element id, otherwise literal text. */
  async soSee(app: App, what: string) {
    const v = text(app, what)
    if (looksLikeId(v)) await expect(app.page.getByTestId(v), `see "${v}" (as an element id)`).toBeVisible()
    else await expect(app.page.getByText(v).first(), `see "${v}" (as text)`).toBeVisible()
  },

  async soDisabled(app: App, id: string) { await expect(app.page.getByTestId(id), `disabled "${id}"`).toBeDisabled() },

  /** Something is not visible (not there, or hidden): an element if the text looks like an element id, otherwise literal text. */
  async soSeeNot(app: App, what: string) {
    const v = text(app, what)
    if (looksLikeId(v)) await expect(app.page.getByTestId(v).filter({ visible: true }), `see not "${v}" (as an element id)`).toHaveCount(0)
    else await expect(app.page.getByText(v).filter({ visible: true }), `see not "${v}" (as text)`).toHaveCount(0)
  },

  /** The page can scroll: no sheet or menu holds it still (see lockScroll). */
  async soPageScrolls(app: App) { await expect(app.page.locator('html'), 'page scrolls').not.toHaveCSS('overflow-y', 'hidden') },

  /** The last call to /api/<op> carried something in this field. */
  async soSentWith(app: App, op: string, field: string) { await expect.poll(() => app.posted?.[op]?.[field], `sent "${op}" with "${field}"`).toBeTruthy() },

  async soSignedIn(app: App, who: string) { await checkSignedIn(app, who) },

  /** The element's text (a field's value) is exactly this. Literal text is fine for a first version of a test; later, mark the text and check the marker. */
  async soText(app: App, id: string, value: string) {
    const el = app.page.getByTestId(id)
    const [v, at] = [text(app, value, id), `text "${id}": "${value}"`]
    if (await el.evaluate(e => ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName))) await expect(el, at).toHaveValue(v, { timeout: 10_000 })
    else await expect(el, at).toHaveText(v, { timeout: 10_000 })
  }
}
