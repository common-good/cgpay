<script module lang="ts">
  export type Notice = { kind: 'info' | 'error', text: string, icon?: string }
</script>

<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import { canUndo, mark, undoKind, type InfoResponse, type InfoTx } from '$lib/info'
  import Icon from './Icon.svelte'
  import Sheet from './Sheet.svelte'
  import TxRow from './TxRow.svelte'
  import TransferSheet from './TransferSheet.svelte'
  import { fmtMoney } from '$lib/money'

  // The member's dashboard: welcome and balance, the Pay / Receive / Transfer tiles with their pending lines, recent activity, quick actions and the footer links.
  // Used by the web app's home page and the store app's home screen, which differ only in where the tiles and links go.
  // link: the address of a member-site page ('' when there is none, which shows the link as unavailable).
  // onundo: undo a transaction the member confirmed (the page calls the server and shows the outcome); without it no undo icon shows.
  // clock: the time now in unix seconds, as the server counts it (default: the browser's clock corrected by the info answer's asOf).
  // cardHref: where Print your card goes (in a new tab), when the account has a card to print.
  // ontransfer, oncancel: what the Transfer sheet does (see TransferSheet); without ontransfer, or without the bank info, the Transfer tile goes to transferHref.
  // offline, asOf: the data is as of asOf (a time of day), not now.
  type Props = {
    info: InfoResponse, notice?: Notice | null, ondismiss?: () => void, top?: Snippet,
    payHref: string, receiveHref: string, transferHref: string, txOff?: boolean, link: (path: string) => string, cardHref?: string,
    onundo?: (t: InfoTx) => Promise<void>, clock?: () => number,
    ontransfer?: (amount: number, cat?: number) => Promise<string>, oncancel?: (way: 'in' | 'out') => Promise<void>, offline?: boolean, asOf?: string
  }
  let { info, notice = null, ondismiss, top, payHref, receiveHref, transferHref, txOff = false, link, cardHref, onundo, clock, ontransfer, oncancel, offline = false, asOf = '' }: Props = $props()

  let modal = $state<'pay' | 'receive' | 'transfer' | null>(null)
  let undoing = $state<InfoTx | null>(null), busy = $state(false)

  const skew = $derived(info.asOf ? info.asOf - Date.now() / 1000 : 0)
  const nowSecs = () => clock ? clock() : Date.now() / 1000 + skew
  let tick = $state(0)
  onMount(() => { tick = nowSecs(); const i = setInterval(() => tick = nowSecs(), 5000); return () => clearInterval(i) }) // the icons go when their 15 minutes run out
  const undoable = (t: InfoTx) => !!onundo && tick > 0 && canUndo(t, tick)

  async function confirmUndo() {
    if (!undoing || busy) return
    busy = true
    try { await onundo?.(undoing) } finally { busy = false; undoing = null }
  }
  const done = $derived(info.txs.filter(t => !t.pending))

  const pendingItems = (pay: boolean): InfoTx[] => info.txs.filter(t => t.pending && (pay ? t.amount < 0 : t.amount > 0))

  function transferLabel(): string {
    const { pendingTransferIn: inAmt, pendingTransferOut: outAmt } = info.summary
    if (inAmt === 0 && outAmt === 0) return ''
    if (inAmt > 0 && outAmt === 0) return `Pending: ${fmtMoney(inAmt)} in`
    if (outAmt > 0 && inAmt === 0) return `Pending: ${fmtMoney(outAmt)} out`
    return `Pending: ${fmtMoney(inAmt)} in / ${fmtMoney(outAmt)} out`
  }

  const firstName = (fullName: string) => fullName.split(' ')[0]
  const help = $derived(link('help') || 'mailto:support@commongood.earth')
</script>

{#snippet chevron()}<span class="row-end"><Icon name="chevron" size={18} /></span>{/snippet}
{#snippet pending(amt: string)}<span>Pending:</span> <span class="nowrap">{amt}<Icon name="chevron" size={14} /></span>{/snippet}

<main class="container">
  {@render top?.()}
  {#if notice}
    <div class="alert notice {notice.kind === 'error' ? 'alert-error' : 'alert-ok'}" role={notice.kind === 'error' ? 'alert' : 'status'} data-testid="notice-{notice.kind}">
      <Icon name={notice.icon ?? (notice.kind === 'error' ? 'alert' : 'check')} size={20} />
      <p>{#if notice.kind === 'error'}<strong>Something went wrong</strong>{/if}<span data-testid="msg">{notice.text}</span></p>
      <button type="button" class="notice-close" aria-label="Dismiss" data-testid="msg-close" onclick={ondismiss}><Icon name="x" size={18} /></button>
    </div>
  {/if}

  <div class="layout">
    <section class="card balance">
      <h1>Welcome back, {firstName(info.name)}</h1>
      <div class="bal">
        <span class="bal-label">Available funds</span>
        <span class="bal-value" data-testid="balance">{fmtMoney(info.balance)}</span>
        {#if asOf}<span class="bal-label" data-testid="as-of">as of {asOf}</span>{/if}
      </div>
      <div class="actions">
        <div class="action">
          <a class="action-btn" data-testid="btn-pay" href={payHref || '#'} aria-disabled={txOff || undefined}>
            <span class="action-icon out"><Icon name="upload" size={22} /></span>
            <span class="action-label">Pay</span>
          </a>
          {#if info.summary.pendingPay > 0}
            <button type="button" class="pending" data-testid="btn-pending-pay" onclick={() => modal = 'pay'}>{@render pending(fmtMoney(info.summary.pendingPay))}</button>
          {/if}
        </div>
        <div class="action">
          <a class="action-btn" data-testid="btn-receive" href={receiveHref || '#'} aria-disabled={txOff || undefined}>
            <span class="action-icon"><Icon name="download" size={22} /></span>
            <span class="action-label">Receive</span>
          </a>
          {#if info.summary.pendingReceive > 0}
            <button type="button" class="pending" data-testid="btn-pending-receive" onclick={() => modal = 'receive'}>{@render pending(fmtMoney(info.summary.pendingReceive))}</button>
          {/if}
        </div>
        <div class="action">
          {#snippet tile()}<span class="action-icon info"><Icon name="bank" size={22} /></span><span class="action-label">Transfer</span>{/snippet}
          {#if info.bank && ontransfer}
            <button type="button" class="action-btn" data-testid="btn-transfer" onclick={() => modal = 'transfer'}>{@render tile()}</button>
          {:else}
            <a class="action-btn" data-testid="btn-transfer" href={transferHref || '#'} aria-disabled={!transferHref || undefined}>{@render tile()}</a>
          {/if}
          {#if transferLabel()}<span class="pending static">{transferLabel()}</span>{/if}
        </div>
      </div>
    </section>

    <section class="card recent">
      <h2 class="card-title">Recent activity</h2>
      {#if done.length === 0}
        <p class="empty">No activity yet. Payments you make and receive will show up here.</p>
      {:else}
        <ul class="list-rows">
          {#each done as tx (tx.xid)}
            <TxRow {...tx} mark={mark(tx)}>
              {#snippet end()}{#if undoable(tx)}<button type="button" class="undo" aria-label="Undo" title="Undo (for 15 minutes)" data-testid="btn-undo" onclick={() => undoing = tx}><Icon name="undo" size={18} /></button>{/if}{/snippet}
            </TxRow>
          {/each}
        </ul>
      {/if}
    </section>

    <aside class="card quick" data-testid="quick-actions">
      <h2 class="card-title">Quick Actions</h2>
      <ul class="list-rows">
        {#if cardHref}
          <li><a class="row-link" href={cardHref} target="_blank" rel="noopener" data-testid="quick-card">
            <span class="icon-dot"><Icon name="download" size={18} /></span>
            <span class="row-text"><span class="row-title">Print your card</span><span class="row-sub">Your Common Good card, to pay with</span></span>{@render chevron()}
          </a></li>
        {/if}
        {#if info.sponsored}
          <li><a class="row-link" href="/grants" data-testid="quick-grants">
            <span class="icon-dot"><Icon name="plus" size={18} /></span>
            <span class="row-text"><span class="row-title">Expected Grants</span><span class="row-sub">View reported grants or tell us about incoming funding</span></span>{@render chevron()}
          </a></li>
        {/if}
        <li><a class="row-link" href={link('settings') || '#'} aria-disabled={!link('settings') || undefined} data-testid="quick-settings">
          <span class="icon-dot info"><Icon name="user" size={18} /></span>
          <span class="row-text"><span class="row-title">Profile & Settings</span><span class="row-sub">Update your account details</span></span>{@render chevron()}
        </a></li>
        <li><a class="row-link" href={help} data-testid="quick-support">
          <span class="icon-dot info"><Icon name="help" size={18} /></span>
          <span class="row-text"><span class="row-title">Contact Support</span><span class="row-sub">Our team is here for you</span></span>{@render chevron()}
        </a></li>
      </ul>
    </aside>
  </div>
</main>

<footer class="footer">
  <ul class="footer-links">
    <li><a data-testid="foot-donate" href={link('community/donate') || '#'}>Donate</a></li>
    <li><a data-testid="foot-invite" href={link('community/invite') || '#'}>Invite Someone</a></li>
    <li><a data-testid="foot-company" href={link('signup-co/relate=1') || '#'}>Open a Company Account</a></li>
    <li><a data-testid="foot-joint" href={link('prejoin') || '#'}>Make Joint Account</a></li>
    <li><a data-testid="foot-about" href="https://commongood.earth/about-us" target="_blank" rel="noopener">About Us</a></li>
    <li><a data-testid="foot-agreement" href={link('community/agreement') || '#'}>The Agreement</a></li>
    <li><a data-testid="foot-security" href="https://commongood.earth/about-us/privacy-and-security" target="_blank" rel="noopener">Security</a></li>
    <li><a data-testid="foot-help" href={help}>Help</a></li>
  </ul>
  <p class="copyright">copyright &copy; {new Date().getFullYear()} Common Good&reg;, a nonprofit organization</p>
</footer>

{#if undoing}
  {@const t = undoing}
  {@const kind = undoKind(t)}
  {@const amt = fmtMoney(Math.abs(t.amount))}
  {@const [title, go] = kind === 'pay' ? ['Undo this payment?', 'Undo payment'] : kind === 'dispute' ? ['Dispute this charge?', 'Dispute charge'] : t.byMe ? ['Undo this charge?', 'Undo charge'] : ['Give back this payment?', 'Give it back']}
  <Sheet {title} onclose={() => { if (!busy) undoing = null }}>
    <ul class="list-rows"><TxRow {...t} /></ul>
    <p data-testid="undo-what">
      {#if kind === 'pay'}If {t.counterparty}'s balance covers it, the {amt} comes back to you at once. If not, {t.counterparty} is asked to refund it.
      {:else if kind === 'dispute'}Common Good marks it disputed and tells {t.counterparty}.
      {:else}Common Good gives the {amt} back to {t.counterparty} at once.{/if}
    </p>
    <div class="btns">
      <button class="btn btn-primary" data-testid="btn-undo-go" disabled={busy} onclick={confirmUndo}>{go}</button>
      <button class="btn btn-secondary" data-testid="btn-undo-keep" disabled={busy} onclick={() => undoing = null}>Keep it</button>
    </div>
  </Sheet>
{/if}

{#if modal === 'transfer' && info.bank && ontransfer}
  <TransferSheet bank={info.bank} balance={info.balance} connectHref={link('settings/fund')} {offline} {asOf} onsend={ontransfer} {oncancel} onclose={() => modal = null} />
{:else if modal}
  {@const pay = modal === 'pay'}
  {@const items = pendingItems(pay)}
  {@const n = pay ? info.summary.pendingPayCount : info.summary.pendingReceiveCount}
  <Sheet title={pay ? 'Pending payments' : 'Pending receivables'} onclose={() => modal = null}>
    <ul class="list-rows">
      {#each items as tx}<TxRow {...tx} amount={pay ? -Math.abs(tx.amount) : Math.abs(tx.amount)} signed={false} />{/each}
    </ul>
    {#if n > items.length}<p class="muted" data-testid="pending-more">The newest {items.length} of {n}.</p>{/if}
    <button class="btn btn-secondary btn-block" onclick={() => modal = null}>Close</button>
  </Sheet>
{/if}

<style>
  .container { flex: 1; display: grid; gap: var(--sp-4); align-content: start; }

  .notice p { flex: 1; display: grid; gap: 2px; }
  .notice-close { border: 0; background: none; color: inherit; cursor: pointer; display: grid; place-items: center; width: var(--tap); height: var(--tap); margin: -12px -12px -12px 0; }

  .layout { display: grid; gap: var(--sp-4); align-items: start; }
  @media (max-width: 799px) { .quick { display: none; } } /* where the header's menu button shows, the account menu holds the quick actions */
  @media (min-width: 960px) {
    .layout { grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr); grid-template-areas: "bal quick" "recent recent"; gap: var(--sp-5); }
    .balance { grid-area: bal; }
    .quick { grid-area: quick; align-self: stretch; }
    .recent { grid-area: recent; }
  }

  .card-title { font-size: var(--fs-base); padding: var(--sp-4) var(--sp-4) var(--sp-2); }
  .empty { padding: var(--sp-2) var(--sp-4) var(--sp-5); color: var(--cg-text-muted); }
  .list-rows > li > .row-link { border-radius: 0; }
  .list-rows > li:last-child > .row-link { border-radius: 0 0 var(--r-md) var(--r-md); }

  .balance { padding: var(--sp-5) var(--sp-4) var(--sp-4); display: grid; gap: var(--sp-5); }
  .balance h1 { font-size: var(--fs-base); font-weight: 500; color: var(--cg-text-muted); letter-spacing: 0; }
  .bal { display: grid; gap: var(--sp-1); margin-top: calc(-1 * var(--sp-3)); }
  .bal-label { font-size: var(--fs-sm); color: var(--cg-text-muted); }
  .bal-value { font-size: var(--fs-num); font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; font-variant-numeric: tabular-nums; }

  .actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--sp-2); }
  .action { display: grid; grid-template-rows: 1fr auto; background: var(--cg-surface-2); border-radius: var(--r-md); overflow: hidden; }
  .action-btn {
    display: grid; justify-items: center; align-content: center; gap: var(--sp-2);
    min-height: 92px; padding: var(--sp-3) var(--sp-2); border: 0; background: none; font: inherit; cursor: pointer;
    color: var(--cg-text); text-align: center; text-decoration: none;
    transition: background-color var(--dur-fast), transform var(--dur-fast) var(--ease-out);
  }
  .action-btn:hover { text-decoration: none; }
  .action-btn:active { transform: scale(0.97); background: var(--cg-border); }
  @media (hover: hover) { .action-btn:hover, .pending:not(.static):hover { background: var(--cg-border); } }
  .action-icon { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: var(--cg-surface); color: var(--cg-green); box-shadow: var(--shadow-1); }
  .action-icon.out { color: var(--cg-out); }
  .action-icon.info { color: var(--cg-info); }
  .action-label { font-weight: 600; }
  .pending {
    display: block; width: 100%; min-height: var(--tap); padding: var(--sp-2); border: 0; border-top: 1px solid var(--cg-border-strong);
    background: none; color: var(--cg-text-muted); font: inherit; font-size: var(--fs-xs); line-height: 1.35; text-align: center; cursor: pointer;
    transition: background-color var(--dur-fast);
  }
  .pending :global(svg) { vertical-align: -2px; margin-left: 2px; }
  .pending.static { cursor: default; display: grid; place-items: center; }
  .nowrap { white-space: nowrap; }
  @media (min-width: 640px) {
    .balance { padding: var(--sp-5); }
    .action-btn { min-height: 112px; }
    .pending { font-size: var(--fs-sm); }
  }

  .undo {
    flex: none; display: grid; place-items: center; width: 34px; height: 34px; margin: -6px -6px -6px var(--sp-2); padding: 0;
    border-radius: 999px; border: 1px solid var(--cg-border-strong); background: var(--cg-surface); color: var(--cg-navy); cursor: pointer;
  }
  .btns { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-3); margin-top: var(--sp-2); }

  .footer { padding: var(--sp-5) var(--gutter) var(--sp-2); text-align: center; border-top: 1px solid var(--cg-border); }
  .footer-links { list-style: none; padding: 0; margin: 0 auto var(--sp-2); max-width: 44rem; display: flex; flex-wrap: wrap; justify-content: center; }
  .footer-links a { display: inline-block; padding: var(--sp-2) var(--sp-3); color: var(--cg-text-muted); font-size: var(--fs-sm); }
  .copyright { font-size: var(--fs-xs); color: var(--cg-text-subtle); }
</style>
