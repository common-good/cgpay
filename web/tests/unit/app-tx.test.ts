import { describe, it, expect, vi, beforeEach } from 'vitest'

const kv = new Map<string, unknown>()
let cap = Infinity // how many entries the phone has room for
vi.mock('../../app/src/storage', () => ({
  store: {
    get: async (k: string) => kv.get(k),
    set: async (k: string, v: unknown) => { if (!kv.has(k) && kv.size >= cap) throw new Error('full'); kv.set(k, v) },
    del: async (k: string) => { kv.delete(k) },
    all: async (p: string) => [...kv].filter(([k]) => k.startsWith(p)).sort(([a], [b]) => a < b ? -1 : 1),
    keys: async (p: string) => [...kv.keys()].filter(k => k.startsWith(p)).sort()
  }
}))

const { cachePhoto, cacheProfile, dropUnused, enqueue, flush, keepLast, lastTx, makeTransfer, offlinePhoto, refusals, sendTransfer, twin, undoLast, unqueue, waiting } = await import('../../app/src/lib/tx')
const { dashData } = await import('../../app/src/lib/info')
const { identity, unreachable } = await import('../../app/src/lib/api')
const { parseQr } = await import('../../app/src/lib/qr')

const d = { accountId: 'L6VMDCC0' } as any
const card = { acct: 'NEWZPD', main: 'NEWZPD', code: 'xyz' }
const tx = (n: number) => ({ actorId: 'A', otherId: 'B', amount: '1.00', description: 'x', created: n, proof: `proof${n}`, offline: true, pending: false })
const reply = (body: string, status = 200) => new Response(body, { status })
type Answer = string | [string, number] | (() => Promise<Response>)
const answer = (...bodies: Answer[]) => {
  const f = vi.fn(async (_url: string, _init: RequestInit) => { const b = bodies.shift() ?? '{"ok":true}'; return typeof b === 'string' ? reply(b) : Array.isArray(b) ? reply(...b) : b() })
  vi.stubGlobal('fetch', f)
  return f
}

beforeEach(() => { kv.clear(); cap = Infinity; kv.set('secure:token', 'test.tok'); vi.unstubAllGlobals() })

describe('unreachable', () => {
  it('is true only when no answer came', () => {
    expect(unreachable(new TypeError('Failed to fetch'))).toBe(true)
    expect(unreachable(new DOMException('slow', 'TimeoutError'))).toBe(true)
    expect(unreachable(new SyntaxError('Unexpected token <'))).toBe(false)
    expect(unreachable(new Error('404'))).toBe(false)
  })
})

describe('identity', () => {
  it('fails as a server error, not as offline, when the answer is an error page or has no limit', async () => {
    for (const b of ['<html>Fatal error</html>', '{"name":"Dee"}']) {
      answer(b)
      const er = await identity(d, card).catch(e => e)
      expect(er.message).toBe('502')
      expect(unreachable(er)).toBe(false)
    }
  })
  it('returns the limit as a number', async () => {
    answer('{"name":"Dee","limit":"12.5"}')
    expect((await identity(d, card)).limit).toBe(12.5)
  })
  it('asks the live site with the token, as the account acting, about the card scanned', async () => {
    const f = answer('{"limit":1}')
    await identity(d, card)
    expect(f.mock.calls[0][0]).toMatch(/\/api\/app\/identity$/)
    expect(JSON.parse(f.mock.calls[0][1].body as string)).toEqual({ token: 'test.tok', actorId: 'L6VMDCC0', otherId: 'NEWZPDxyz' })
  })
  it('fails with the status when the server refuses', async () => {
    answer(['{"error":"failed"}', 404])
    expect((await identity(d, card).catch(e => e)).message).toBe('404')
  })
})

describe('flush', () => {
  it('deletes a queued transaction on a clear yes, marks it with the reason when the server refuses it, and keeps it to send again on anything else (a fault, an error page)', async () => {
    for (const [i, t] of [1, 2, 3, 4, 5, 6, 7].entries()) kv.set(`tx:${i}`, tx(t))
    answer('{"ok":true}', ['{"error":"failed"}', 502], '{"ok":false,"message":"no funds"}', '{}', ['{"error":"bad-request","message":"bad proof"}', 400], ['{"error":"bad-actor"}', 403], '{"ok":false}')
    expect(await flush()).toBe(false)
    const errs = [...kv.entries()].filter(([k]) => k.startsWith('tx:')).map(([k, v]) => [k, (v as any).error])
    expect(errs).toEqual([['tx:1', undefined], ['tx:2', 'no funds'], ['tx:3', undefined], ['tx:4', 'bad proof'], ['tx:5', 'bad-actor'], ['tx:6', 'refused']])
    expect(await waiting()).toBe(2)
  })
  it('sends each transaction with the token to the live site', async () => {
    kv.set('tx:0', tx(0))
    const f = answer('{"ok":true}')
    await flush()
    expect(f.mock.calls[0][0]).toMatch(/\/api\/app\/tx$/)
    expect(JSON.parse(f.mock.calls[0][1].body as string)).toEqual({ token: 'test.tok', ...tx(0) })
  })
  it.each<[string, Answer]>([
    ['there is no connection', async () => { throw new TypeError('Failed to fetch') }],
    ['the sign-in no longer works', ['{"error":"bad-token"}', 401]],
    ['the live site cannot reach its own server', ['{"error":"unavailable"}', 502]]
  ])('keeps everything, unmarked, and says so when %s', async (_, a) => {
    kv.set('tx:0', tx(0)); kv.set('tx:1', tx(1))
    const f = answer(a)
    expect(await flush()).toBe(true)
    expect(f).toHaveBeenCalledTimes(1)
    expect(await waiting()).toBe(2)
  })
  it('never sends a transaction twice when called again during a run', async () => {
    kv.set('tx:0', tx(0))
    let release = () => {}
    const f = answer(() => new Promise(ok => release = () => ok(reply('{"ok":true}'))))
    const runs = [flush(), flush(), flush()]
    await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    kv.set('tx:1', tx(1)) // queued during the run: the next run sends it
    release()
    await Promise.all(runs)
    expect(f).toHaveBeenCalledTimes(2)
    expect(await waiting()).toBe(0)
    expect([...kv.keys()].filter(k => k.startsWith('tx:'))).toEqual([])
  })
})

describe('refusals', () => {
  it('tells each refused transaction once, with the name saved for the account, and nothing about the others', async () => {
    const who = { name: 'Dee Four', agent: '', location: '', limit: 1, selling: [], isell: [] }
    kv.set('acct:test:B', { who, h: '', t: 1 })
    const at = new Date(2026, 10, 3, 12).getTime() / 1000
    kv.set('tx:1', { ...tx(at), amount: '40.00', error: 'That account is not active.' })
    kv.set('tx:2', { ...tx(at), amount: '-5.00', otherId: 'C', error: 'bad-actor' })
    kv.set('tx:3', tx(at))
    kv.set('tx:4', { ...tx(at), amount: '-1.00', otherId: 'C', error: 'refused' })
    expect(await refusals()).toEqual([
      ['tx:1', 'Charge of $40.00 to Dee Four on Nov 3: That account is not active.'],
      ['tx:2', 'Payment of $5.00 to C on Nov 3: You may not act for that account.'],
      ['tx:4', 'Payment of $1.00 to C on Nov 3: No reason was given.']
    ])
  })
})

describe('out of space', () => {
  const who = { name: 'Dee', agent: '', location: '', limit: 1, selling: [], isell: [] }
  beforeEach(() => { kv.delete('secure:token') })
  const keep = (...acctTs: [string, number][]) => { for (const [a, t] of acctTs) { kv.set(`acct:test:${a}`, { who, h: '', t }); kv.set(`photo:test:${a}`, { src: '', h: '' }) } }
  it('forgets the two least recently used accounts kept (profile and photo) to keep a transaction', async () => {
    keep(['A', 3], ['B', 1], ['C', 4], ['D', 2])
    cap = 8
    await enqueue(tx(1))
    expect([...kv.keys()].sort()).toEqual(['acct:test:A', 'acct:test:C', 'photo:test:A', 'photo:test:C', 'recent:test', 'tx:1:proof1'])
  })
  it('counts a profile as used when a transaction with it is accepted, unless it was seen online later', async () => {
    kv.set('acct:test:B', { who, h: '', t: 5000 }); kv.set('acct:test:C', { who, h: '', t: 1000 })
    kv.set('tx:9', { ...tx(3), otherId: 'B' }); kv.set('tx:8', { ...tx(2), otherId: 'C' })
    answer('{"ok":true}', '{"ok":true}')
    await flush()
    expect([(kv.get('acct:test:B') as any).t, (kv.get('acct:test:C') as any).t]).toEqual([5000, 2000])
  })
  it('fails when there is still no room, so the transaction is not taken for kept', async () => {
    cap = 0
    await expect(enqueue(tx(1))).rejects.toThrow()
  })
  it('never fails a scan for want of room to keep the profile', async () => {
    cap = 0
    await expect(cacheProfile(card, who)).resolves.toBeUndefined()
    expect(kv.size).toBe(0)
  })
})

describe('offline photos', () => {
  const who = { name: 'Dee', agent: '', location: '', limit: 1, selling: [], isell: [] }, other = { ...card, code: 'other' }
  const day = 86_400_000, now = 1000 * day
  const jpeg = new Uint8Array([0xff, 0xd8, 1, 2])
  it('come back only for the card code their profile was kept with', async () => {
    await cacheProfile(card, who); await cachePhoto(card, jpeg)
    const url = await offlinePhoto(card)
    expect(new Uint8Array(await (await fetch(url)).arrayBuffer())).toEqual(jpeg)
    expect(await offlinePhoto(other)).toBe('')
  })
  it('are kept per env', async () => {
    await cacheProfile(card, who); await cachePhoto(card, jpeg)
    vi.stubGlobal('localStorage', { getItem: () => 'demo' })
    expect(await offlinePhoto(card)).toBe('')
  })
  it('go with their profiles when not used for a year, checked at most once a day', async () => {
    kv.set('acct:test:A', { who, h: '', t: now - 366 * day }); kv.set('acct:test:B', { who, h: '', t: now - 364 * day })
    for (const a of 'ABC') kv.set(`photo:test:${a}`, { src: '', h: '' }) // C has no profile any more
    await dropUnused(now)
    expect([...kv.keys()].filter(k => !k.startsWith('unused') && !k.startsWith('secure:')).sort()).toEqual(['acct:test:B', 'photo:test:B'])
    kv.set('photo:test:A', { src: '', h: '' })
    await dropUnused(now + day / 2)
    expect(kv.has('photo:test:A')).toBe(true)
  })
})

describe('twin', () => {
  it('finds a transaction with the same account and amount, until it is undone', async () => {
    const k = await enqueue(tx(1))
    expect(await twin(tx(2))).toBe(true)
    expect(await twin({ ...tx(2), amount: '2.00' })).toBe(false)
    expect(await twin({ ...tx(2), amount: '-1.00' })).toBe(false)
    expect(await twin({ ...tx(2), otherId: 'C' })).toBe(false)
    await unqueue(k)
    expect(await twin(tx(2))).toBe(false)
  })

  it('forgets a transaction after 3 minutes, even once the server has it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      await enqueue(tx(1))
      answer()
      await flush()
      vi.setSystemTime(Date.now() + 179_000)
      expect(await twin(tx(2))).toBe(true)
      vi.setSystemTime(Date.now() + 2_000)
      expect(await twin(tx(2))).toBe(false)
    } finally { vi.useRealTimers() }
  })
})

describe('undoLast', () => {
  it('forgets a transaction not sent yet, and queues the reversal of one sent', async () => {
    const k = await enqueue(tx(1)); await keepLast(k, tx(1), 'Dee')
    expect(await undoLast()).toBe(true)
    expect(await waiting()).toBe(0)
    const k2 = await enqueue(tx(2)); answer(); await flush(); await keepLast(k2, tx(2), 'Dee')
    expect(await undoLast()).toBe(true)
    const q = [...kv].filter(([key]) => key.startsWith('tx:'))
    expect(q).toEqual([[`${k2}:u`, expect.objectContaining({ amount: '-1.00', proof: 'proof2', created: 2, undo: true })]])
    expect(await undoLast()).toBe(false)
  })

  it('is too late after 15 minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      await keepLast('tx:1:proof1', tx(1), 'Dee')
      vi.setSystemTime(Date.now() + 14 * 60_000)
      expect(await lastTx()).not.toBe(null)
      vi.setSystemTime(Date.now() + 2 * 60_000)
      expect(await lastTx()).toBe(null)
      expect(await undoLast()).toBe(false)
    } finally { vi.useRealTimers() }
  })
})

describe('parseQr', () => {
  it('takes an address part in lowercase, keeping the card code as it is', () => {
    expect(parseQr('http://6vm.rc4.me/KDJJ34kjdfKJ4', false)).toEqual(parseQr('HTTP://6VM.RC4.ME/KDJJ34kjdfKJ4', false))
    expect(() => parseQr('HTTP://6VM.RC4.ME/kdjj34', false)).toThrow()
  })
})

describe('makeTransfer', () => {
  it('makes a transaction with the bank, proved without a card code, with the category when there is one', async () => {
    const t = await makeTransfer(d, 'AAAAJV', -50, 9100)
    const hex = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('')
    expect(t).toMatchObject({ actorId: 'L6VMDCC0', otherId: 'AAAAJV', amount: '-50.00', description: 'bank transfer', offline: true, pending: false, cat: 9100 })
    expect(t.proof).toBe(await hex(`L6VMDCC0-50.00AAAAJV${t.created}`))
    expect('cat' in await makeTransfer(d, 'AAAAJV', 100)).toBe(false)
  })
  it('goes out with its category like any queued transaction', async () => {
    await enqueue(await makeTransfer(d, 'AAAAJV', -50, 9100))
    const f = answer('{"ok":true}')
    await flush()
    expect(JSON.parse(f.mock.calls[0][1].body as string)).toMatchObject({ otherId: 'AAAAJV', amount: '-50.00', cat: 9100 })
  })
})

describe('sendTransfer', () => {
  it('sends at once with a connection', async () => {
    answer('{"ok":true}')
    expect(await sendTransfer(await makeTransfer(d, 'AAAAJV', 100))).toEqual({ error: '', queued: false })
    expect(await waiting()).toBe(0)
  })
  it('keeps it to send later without one', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    expect(await sendTransfer(await makeTransfer(d, 'AAAAJV', -40))).toEqual({ error: '', queued: true })
    expect(await waiting()).toBe(1)
  })
  it('gives the server\'s reason for a refusal and forgets the transfer', async () => {
    answer('{"ok":false,"message":"Choose a category."}')
    expect(await sendTransfer(await makeTransfer(d, 'AAAAJV', -40))).toEqual({ error: 'Choose a category.', queued: false })
    expect(await refusals()).toEqual([])
  })
  it('names a refused transfer as one in the refusals', async () => {
    await enqueue(await makeTransfer(d, 'AAAAJV', -40))
    answer('{"ok":false,"message":"Too much."}')
    await flush()
    expect((await refusals())[0][1]).toMatch(/^Transfer of \$40\.00 to your bank on .*: Too much\.$/)
  })
})

describe('dashData', () => {
  it('keeps what the server says, and gives it back as of then when the server cannot be reached', async () => {
    answer('{"name":"Citre","balance":12,"txs":[]}')
    expect(await dashData(d)).toMatchObject({ info: { name: 'Citre', balance: 12 }, live: true })
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    expect(await dashData(d)).toMatchObject({ info: { name: 'Citre', balance: 12 }, live: false })
  })
  it('takes an error page with status 200 for no answer, and keeps what it had', async () => {
    answer('{"name":"Citre","balance":12,"txs":[]}')
    await dashData(d)
    answer('<html><body>Fatal error</body></html>')
    expect(await dashData(d)).toMatchObject({ info: { name: 'Citre', balance: 12 }, live: false })
  })
  it('gives nothing offline when nothing was kept', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    expect(await dashData(d)).toBeNull()
  })
})
