<script lang="ts">
  import { untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import Sheet from '$lib/components/Sheet.svelte'
  import DescPicker, { descChoices } from '$lib/components/DescPicker.svelte'
  import { phpUrl } from '$lib/utils'
  import type { Cat, Found, Intent, PayResult, WhoChoice, WhoResult } from '$lib/pay'

  // The Pay or Charge form; the page makes a new one when the intent changes.
  // earliest: the earliest date (yyyy-mm-dd) an admin who may edit transactions can give one (dated then), as on PHP's form; null for today.
  let { intent, isell, nonmemberOk, earliest, cats }: { intent: Intent, isell: string[], nonmemberOk: boolean, earliest: string | null, cats: Cat[] } = $props()
  const paying = untrack(() => intent) === 'pay', word = paying ? 'Pay' : 'Charge'
  let q = $state(''), who = $state<{ uid: number, name: string } | null>(null), selling = $state<string[]>([])
  let amount = $state(''), isGift = $state(false), isLoan = $state(false), cat = $state('')
  let later = $state(false), repeat = $state(false), start = $state(''), periods = $state(1), period = $state('month'), end = $state('')
  let suggestions = $state<WhoChoice[]>([]), which = $state<WhoChoice[] | null>(null), asking = $state(false)
  let err = $state(''), busy = $state(false)
  const choices = $derived(descChoices(paying, selling, isell))
  let purpose = $state(paying ? '' : untrack(() => isell)[0] ?? ''), auto = '' // auto: the description filled in from the payee's list, replaced when another payee is chosen
  let timer: ReturnType<typeof setTimeout>, asked = 0

  const amt = () => Number(amount.replace(/[$,\s]/g, ''))
  const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const today = new Date().toLocaleDateString('en-CA') // yyyy-mm-dd, local
  const day = (ymd: string) => new Date(ymd + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const first = untrack(() => earliest) ?? today
  const delayed = $derived(later && start > today)
  const when = $derived([delayed ? `on ${day(start)}` : later && start && start < today ? `dated ${day(start)}` : '', repeat ? `every ${periods > 1 ? periods + ' ' + period + 's' : period}${end ? ' until ' + day(end) : ''}` : ''].filter(Boolean).join(', '))

  // POST to one of this member's /api/me endpoints: the answer, or {ok: false, message} when it fails (signed out: to the sign-in page).
  async function post<T>(path: string, body: object): Promise<T | { ok: false, message: string }> {
    try {
      const res = await fetch(`/api/me/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      if (res.status === 401) { await goto('/login'); return { ok: false, message: 'Sign in again, please.' } }
      return res.ok ? await res.json() : { ok: false, message: (await res.json().catch(() => ({}))).message ?? 'That could not be done just now.' }
    } catch { return { ok: false, message: 'Network error - please try again.' } }
  }

  // Suggestions while the member types (from 3 characters); only the answer to the latest question is shown.
  function typing() {
    who = null; clearTimeout(timer)
    const s = q.trim(), n = ++asked
    if (s.length < 3) return suggestions = []
    timer = setTimeout(async () => {
      const r = await post<WhoResult>('who', { intent: intent, q: s, list: 1 })
      if (n === asked) suggestions = r.ok && 'which' in r ? r.which : []
    }, 200)
  }

  // Take the account PHP found: its name, and (paying) its list of descriptions, the first filling For unless the member typed one;
  // where a category is needed, PHP's suggested description and category fill whatever is still empty.
  function take(r: Found) {
    who = { uid: r.uid, name: r.name }; q = r.name; suggestions = []; which = null; selling = r.selling
    if (paying && (!purpose || purpose === auto)) purpose = auto = choices[0] ?? ''
    if (r.purpose && !purpose) purpose = r.purpose
    if (r.cat && !cat && cats.some(c => c.id === r.cat)) cat = String(r.cat)
  }

  // Find the account by what was typed or picked; false (and the reason shown, or the choice offered) when it is not settled yet.
  async function find(body: object): Promise<boolean> {
    const r = await post<WhoResult>('who', { intent: intent, purpose, ...body })
    if (!r.ok) { err = r.message; return false }
    if ('which' in r) { which = r.which; return false }
    take(r); return true
  }

  // The answer to "Which account?", which Pay or Charge asked, so go on to the confirmation.
  async function pick(c: WhoChoice) { if (await find({ uid: c.uid })) ask() }

  function ask() {
    if (!(amt() > 0)) { err = 'The amount must be a positive number.'; return }
    if (isGift && isLoan) { err = 'A payment cannot be both a gift and a loan.'; return }
    if (cats.length && !cat) { err = 'Choose a category.'; return }
    if (isLoan && (delayed || repeat)) { err = 'A loan cannot be delayed or repeated.'; return }
    if (later && !start) { err = 'Choose a date, or today for now.'; return }
    if (repeat && !(periods >= 1)) { err = 'Repeat every 1 or more.'; return }
    asking = true
  }

  async function submit(e: Event) {
    e.preventDefault(); err = ''; clearTimeout(timer); asked++; suggestions = []
    if (who || await find({ q })) ask()
  }

  // Send it at once; PHP's answer goes to the dashboard as its notice (a refusal stays here).
  async function send() {
    asking = false; busy = true
    const r = await post<PayResult>('pay', { intent: intent, uid: who!.uid, amount: String(amt()), purpose, isGift: paying && isGift, isLoan: paying && isLoan,
      cat: cat ? Number(cat) : 0, start: later ? start : '', ...(repeat ? { periods, period, end } : {}) })
    busy = false
    if (!r.ok) { err = r.message; return }
    const text = [...('notes' in r ? r.notes ?? [] : []), r.message].join(' ')
    await goto('/#' + new URLSearchParams({ msg: `info:${text}` }))
  }
</script>

<svelte:head><title>{word} - Common Good</title></svelte:head>

<main class="container">
  <div class="page-head"><h1 data-testid="tx-title">{word}</h1></div>
  <form class="card stack pad" data-testid="tx-form" onsubmit={submit}>
    {#if err}<div class="alert alert-error" role="alert" data-testid="tx-error">{err}</div>{/if}
    <div class="field who">
      <label for="who">Who</label>
      <input id="who" data-testid="input-who" autocomplete="off" placeholder="Name, account ID, email or phone" bind:value={q} oninput={typing} required />
      {#if suggestions.length}
        <ul class="suggest list-rows card" data-testid="who-suggestions">
          {#each suggestions as s, i (s.uid)}<li><button type="button" class="row-link" data-testid="who-{i + 1}" onclick={() => { err = ''; find({ uid: s.uid }) }}>{s.name}</button></li>{/each}
        </ul>
      {/if}
    </div>
    <div class="field">
      <label for="amount">Amount</label>
      <input id="amount" data-testid="input-amount" inputmode="decimal" placeholder="$0.00" bind:value={amount} required />
    </div>
    <div class="field">
      <label for="description">For</label>
      <DescPicker {choices} bind:value={purpose} />
    </div>
    {#if cats.length}
      <div class="field">
        <label for="cat">Category</label>
        <select id="cat" data-testid="input-cat" bind:value={cat} required>
          <option value="">--- What budget category? ---</option>
          {#each cats as c (c.id)}<option value={String(c.id)}>{c.name}</option>{/each}
        </select>
      </div>
    {/if}
    {#if paying}
      <label class="check"><input type="checkbox" data-testid="isGift" bind:checked={isGift} /> This is a donation</label>
      <label class="check"><input type="checkbox" data-testid="isLoan" bind:checked={isLoan} /> This is a short-term loan</label>
    {/if}
    {#if later}
      <div class="field">
        <label for="start">Date</label>
        <input id="start" type="date" data-testid="input-start" min={first} bind:value={start} />
      </div>
    {/if}
    {#if repeat}
      <div class="field">
        <label for="periods">Every</label>
        <div class="every">
          <input id="periods" type="number" min="1" data-testid="input-periods" bind:value={periods} />
          <select data-testid="input-period" aria-label="Period" bind:value={period}>
            {#each ['day', 'week', 'month', 'year'] as p}<option value={p}>{p}s</option>{/each}
          </select>
        </div>
      </div>
      <div class="field">
        <label for="end">Ending</label>
        <input id="end" type="date" data-testid="input-end" min={first} bind:value={end} />
        <small class="muted">Leave blank for "never". You can end it at any time at <a href={phpUrl('history/recurring')}>History / Automated Payments</a>.</small>
      </div>
    {/if}
    {#if !later || !repeat}
      <div class="more">
        {#if !later}<button type="button" class="link" data-testid="btn-delay" onclick={() => { later = true; start = start || today }}>{earliest ? 'Schedule or date earlier' : 'Schedule'}</button>{/if}
        {#if !repeat}<button type="button" class="link" data-testid="btn-repeat" onclick={() => repeat = true}>Repeat</button>{/if}
      </div>
    {/if}
    <button class="btn btn-primary btn-block" data-testid="btn-submit" type="submit" disabled={busy}>{word}</button>
    {#if nonmemberOk}<a class="link" href={phpUrl(`tx/${intent}/nonmember=1`)} data-testid="php-tx">{word} a non-member</a>{/if}
  </form>
</main>

{#if which}
  <Sheet title="Which account?" onclose={() => which = null}>
    <ul class="list-rows" data-testid="which">
      {#each which as c, i (c.uid)}<li><button type="button" class="row-link" data-testid="which-{i + 1}" onclick={() => pick(c)}>{c.name}</button></li>{/each}
    </ul>
  </Sheet>
{/if}

{#if asking && who}
  <Sheet title={`${word} ${usd(amt())} to ${who.name}${when ? ' ' + when : ''}?`} onclose={() => asking = false}>
    <div class="btns">
      <button class="btn btn-primary" data-testid="btn-yes" onclick={send}>Yes</button>
      <button class="btn btn-secondary" data-testid="btn-no" onclick={() => asking = false}>No</button>
    </div>
  </Sheet>
{/if}

<style>
  .pad { padding: var(--sp-5); max-width: var(--form-max); }
  .who { position: relative; }
  .suggest { position: absolute; top: 100%; left: 0; right: 0; z-index: 10; margin-top: 4px; }
  .btns { display: flex; gap: var(--sp-3); }
  .btns .btn { flex: 1; }
  .every { display: flex; gap: var(--sp-2); }
  .every input { width: 6em; }
  .more { display: flex; gap: var(--sp-4); }
</style>
