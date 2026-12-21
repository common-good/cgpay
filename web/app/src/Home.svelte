<script lang="ts">
  import type { Snippet } from 'svelte'
  import SiteHeader, { type NavLink } from '$lib/components/SiteHeader.svelte'
  import Dashboard, { type Notice } from '$lib/components/Dashboard.svelte'
  import type { Item } from '$lib/components/AcctMenu.svelte'
  import type { InfoTx } from '$lib/info'
  import { menuPath } from '$lib/menu'
  import type { Kept } from './lib/info'

  // The app's home: the website's own header and dashboard, from the data the server gave last (kept on the phone), so it looks and works as the website does.
  // Its links are app addresses, caught here: #scan:pay or #scan:charge opens the card scanner (offline too); #live:<path> opens that page of the website
  // (php/<path>: of the member site) through onlive, which says when the internet cannot be reached. top: the app's own notices, above the dashboard; banner: above the header, as on the website (Manager Mode).
  // acctOpen: the account menu is open (the app opens it after a manager's unlock).
  type Props = {
    kept: Kept & { live: boolean }, name: string, photo: string | null, items: Item[], acctOpen?: boolean, notice: Notice | null, ondismiss: () => void, top?: Snippet, banner?: Snippet,
    onscan: (intent: 'pay' | 'charge') => void, onlive: (path: string) => void,
    onundo?: (t: InfoTx) => Promise<void>, ontransfer: (amount: number, cat?: number) => Promise<string>, oncancel?: (way: 'in' | 'out') => Promise<void>
  }
  let { kept, name, photo, items, acctOpen = $bindable(false), notice, ondismiss, top, banner, onscan, onlive, onundo, ontransfer, oncancel }: Props = $props()

  let open = $state(false)
  const live = (path: string) => `#live:${path}`
  const links = $derived<NavLink[]>([
    ...(kept.info.menu ?? ['Dashboard']).map(label => ({ label, href: label === 'Dashboard' ? live('') : live('php' + menuPath(label)), active: label === 'Dashboard' })),
    ...(kept.info.sponsored ? [{ label: 'Grants', href: live('grants') }] : [])
  ])
  const day = (ms: number) => new Date(ms).toDateString()
  const asOf = $derived(new Date(kept.at).toLocaleString('en-US', { hour: 'numeric', minute: '2-digit', ...(day(kept.at) === day(Date.now()) ? {} : { month: 'short', day: 'numeric' }) }))

  function caught(e: MouseEvent) {
    const href = (e.target as Element | null)?.closest('a')?.getAttribute('href') ?? ''
    const [, kind, rest] = href.match(/^#(scan|live):(.*)$/) ?? []
    if (!kind) return
    e.preventDefault(); open = false
    if (kind === 'scan') onscan(rest === 'pay' ? 'pay' : 'charge'); else onlive(rest)
  }
</script>

<div class="home" data-screen="home" onclickcapture={caught} role="presentation">
  {@render banner?.()}
  <SiteHeader {name} {links} {items} {photo} bind:open bind:acctOpen />
  <Dashboard info={kept.info} {notice} {ondismiss} {top} payHref="#scan:pay" receiveHref="#scan:charge" transferHref={live('php/get')} link={p => live('php/' + p)}
    {onundo} {ontransfer} {oncancel} offline={!kept.live} asOf={kept.live ? '' : asOf} />
</div>

<style>
  .home { min-height: 100dvh; display: flex; flex-direction: column; }
</style>
