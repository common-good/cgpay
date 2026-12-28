<script lang="ts">
  import { onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import { env } from '$env/dynamic/public'
  import type { PageData } from './$types'
  import Icon from '$lib/components/Icon.svelte'
  import ShareVotes from '$lib/components/ShareVotes.svelte'
  import Dashboard, { type Notice } from '$lib/components/Dashboard.svelte'
  import { transferNotice, undoNotice, type InfoResponse, type InfoTx, type UndoResult } from '$lib/info'
  import { phpUrl } from '$lib/utils'
  import { inApp, appUrl } from '$lib/app-shell'
  import { STEP_TITLES, stepHref } from '$lib/steps'

  let { data }: { data: PageData } = $props()
  const ASKS = { // what the dashboard asks an active account for: page, title, why
    photo: ['/settings/photo', 'Add your photo', 'for sellers to see when you pay with your QR code or card.'],
    logo: ['/settings/photo', "Add your company's picture or logo", 'for customers to see when they pay you.'],
    crumbs: ['/community/crumbs', 'Share when you receive', 'by giving a small percentage of each payment to your community.'],
    backing: ['/settings/backing', 'Make a backing promise', 'so your community can make investments, loans and grants.']
  }

  let answered = $state(false) // the question about sharing votes
  let loading = $state(true)
  let error = $state<string | null>(null)
  let info = $state<InfoResponse | null>(null)
  let hasCamera = $state(false)
  let app = $state(false)
  let message = $state<Notice | null>(null)

  // Where the PHP member site lives. Menu items link to /<lowercased category> on this host.
  // Empty string = no PHP target configured; we render the menu as disabled.
  const phpBase = env.PUBLIC_PHP_BASE_URL ?? ''

  // A device's camera list can come back empty for a moment (seen with Chromium's fake camera), so look a few times before settling on the PHP links.
  async function detectCamera(tries = 4): Promise<boolean> {
    if (!navigator.mediaDevices?.enumerateDevices) return false
    for (let i = 0; i < tries; i++) {
      try {
        if ((await navigator.mediaDevices.enumerateDevices()).some(device => device.kind === 'videoinput')) return true
      } catch (cameraError) {
        console.warn('Could not detect a camera; keeping the PHP transaction links.', cameraError)
        return false
      }
      if (i < tries - 1) await new Promise(resolve => setTimeout(resolve, 500))
    }
    return false
  }

  function transactionUrl(intent: 'pay' | 'charge'): string {
    if (app) return appUrl({ intent, acct: data.user?.uid }, env.PUBLIC_APP_URL)
    const pwaBase = data.cgpayPwaUrl.replace(/\/+$/, '')
    return hasCamera && pwaBase
      ? `${pwaBase}/handoff#intent=${intent}`
      : `/tx/${intent}`
  }

  /**
   * Fetch the dashboard data from the server and display it.
   * @param bool quiet: if true, keep showing the current data and ignore errors (a refresh)
   */
  async function loadInfo(quiet = false) {
    try {
      const res = await fetch('/api/me/info?limit=20', { cache: 'no-store' })
      if (res.status === 401) {
        await goto('/login')
        return
      }
      if (!res.ok) {
        if (quiet) return
        const body = await res.json().catch(() => ({}))
        error = body.message ?? `Failed to load dashboard (${res.status})`
        return
      }
      info = await res.json()
    } catch {
      if (!quiet) error = 'Network error - please try again.'
    } finally {
      loading = false
    }
  }

  // A message to show once, as text: from the store app's screens in the address (#msg=kind:text), or from the legacy app in a cookie (see setDashboardMessage in its handoff.js).
  function takeMessage(): Notice | null {
    const hash = new URLSearchParams(location.hash.slice(1))
    let raw = hash.get('msg')
    if (raw !== null) {
      hash.delete('msg')
      history.replaceState(history.state, '', location.pathname + location.search + (hash.size ? '#' + hash : '')) // not $app/navigation's replaceState, which throws before the router is up (this runs in onMount); keeping history.state keeps SvelteKit's
    } else {
      const found = document.cookie.split('; ').find(c => c.startsWith('cgpay-msg='))
      const parts = location.hostname.split('.'), ip = /^\d+(\.\d+){3}$/.test(location.hostname)
      const domains = ['', ...(ip ? [] : parts.slice(0, -1).map((_, i) => `; domain=.${parts.slice(i).join('.')}`))] // whichever scope the sender chose (the legacy app's is the whole site)
      for (const d of domains) document.cookie = `cgpay-msg=; path=/; max-age=0${d}`
      if (!found) return null
      raw = decodeURIComponent(found.slice('cgpay-msg='.length))
    }
    const m = raw.match(/^(error|info):([\s\S]*)$/)
    return { kind: m?.[1] === 'error' ? 'error' : 'info', text: (m ? m[2] : '').slice(0, 600) }
  }

  onMount(async () => {
    message = takeMessage()
    app = inApp()
    detectCamera().then(found => hasCamera = found) // without a camera this takes a moment; the account info need not wait
    await loadInfo()
  })

  // Returning from the legacy app (Back button, restored page): show current balance and transactions.
  function onPageShow(e: PageTransitionEvent) { if (e.persisted) loadInfo(true) }
  function onVisible() { if (document.visibilityState === 'visible' && info) loadInfo(true) }

  const link = (path: string) => phpBase ? phpUrl(path) : ''

  // Undo a transaction the member confirmed on the dashboard, then show what the server did and the list as it is now.
  async function undo(t: InfoTx) {
    let r: UndoResult
    try {
      const res = await fetch('/api/me/undo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ xid: t.xid }) })
      if (res.status === 401) return void await goto('/login')
      r = res.ok ? await res.json() : { ok: false, message: (await res.json().catch(() => ({}))).message }
    } catch { r = { ok: false, message: 'Network error - please try again.' } }
    message = undoNotice(t, r)
    await loadInfo(true)
  }

  // POST to one of this member's /api/me endpoints: the answer, or {ok: false, message} when it fails (signed out: to the sign-in page).
  async function post(path: string, body: object): Promise<{ ok: boolean, message?: string }> {
    try {
      const res = await fetch(`/api/me/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      if (res.status === 401) { await goto('/login'); return { ok: false, message: 'Sign in again, please.' } }
      return res.ok ? await res.json() : { ok: false, message: (await res.json().catch(() => ({}))).message ?? 'That could not be done just now.' }
    } catch { return { ok: false, message: 'Network error - please try again.' } }
  }

  // The Transfer sheet: a request that is in shows a notice and the new pending amount; a refusal stays in the sheet.
  async function transfer(amount: number, cat?: number) {
    const r = await post('transfer', { amount, cat })
    if (!r.ok) return r.message || 'That transfer is not possible.'
    message = { kind: 'info', text: transferNotice(amount) }
    await loadInfo(true)
    return ''
  }

  async function cancelTransfers(way: 'in' | 'out') {
    const r = await post('transfer-cancel', { way })
    message = r.ok ? { kind: 'info', text: `Your transfer ${way === 'in' ? 'from' : 'to'} your bank is canceled.` } : { kind: 'error', text: r.message ?? '' }
    await loadInfo(true)
  }
</script>

{#snippet setupCard()}
  {@const s = data.setup!}
  <a class="alert alert-info setup" href={stepHref(s.next)} data-testid="setup-card">
    <span><strong>Finish setting up your account</strong> (<span data-testid="setup-left">{s.left}</span> {s.left === 1 ? 'step' : 'steps'} left). Next: {STEP_TITLES[s.next] ?? s.next}</span>
    <Icon name="chevron" size={20} />
  </a>
{/snippet}

{#snippet askCard()}
  {@const [href, title, why] = ASKS[data.ask as keyof typeof ASKS]}
  <a class="alert alert-info setup" {href} data-testid="{data.ask}-card">
    <span><strong>{title}</strong>, {why}</span>
    <Icon name="chevron" size={20} />
  </a>
{/snippet}

{#snippet top()}
  {#if data.setup}{@render setupCard()}{:else if data.ask}{@render askCard()}{/if}
  {#if data.askSharing && !answered}<ShareVotes ask onanswer={() => answered = true} />{/if}
{/snippet}

<svelte:window onpageshow={onPageShow} onvisibilitychange={onVisible} />

<div class="dash">
  {#if loading}
    <main class="centered"><p class="muted">Loading...</p></main>
  {:else if error}
    <main class="centered">
      <div class="alert alert-error" role="alert"><Icon name="alert" size={20} /><p><strong>Something went wrong</strong><br />{error}</p></div>
    </main>
  {:else if info}
    <Dashboard {info} {top} cardHref={data.card ? '/card' : undefined} notice={message} ondismiss={() => message = null} {link}
      payHref={transactionUrl('pay')} receiveHref={transactionUrl('charge')} transferHref={link('get')} onundo={undo} ontransfer={transfer} oncancel={cancelTransfers} />
  {/if}
</div>

<style>
  .dash { flex: 1; display: flex; flex-direction: column; }
  .setup { text-decoration: none; margin-bottom: var(--sp-4); }
  .centered { flex: 1; display: grid; place-items: center; padding: var(--sp-6) var(--gutter); }
</style>
