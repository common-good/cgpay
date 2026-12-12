<script lang="ts">
  import '$lib/styles/app.css'
  import { afterNavigate, goto, invalidateAll, onNavigate } from '$app/navigation'
  import { page } from '$app/state'
  import { env } from '$env/dynamic/public'
  import { appVersion } from '$lib/version'
  import favicon from '$lib/assets/favicon.svg'
  import { onMount } from 'svelte'
  import { inApp, appUrl } from '$lib/app-shell'
  import { isDemoSite } from '$lib/demo'
  import { type Item } from '$lib/components/AcctMenu.svelte'
  import SiteHeader, { type NavLink } from '$lib/components/SiteHeader.svelte'
  import ManagerBanner from '$lib/components/ManagerBanner.svelte'
  import PhpMessages from '$lib/components/PhpMessages.svelte'

  let { data, children } = $props()
  let app = $state(false)
  onMount(() => { app = inApp(); if (app) register() })

  // A cash register's live session ends when the register locks again (after REGISTER_IDLE_MS without a touch, see PHP's appGate): then the page goes back to the app's own (locked) screens,
  // which lock it again when they start. Until then the page shows the app's Manager Mode banner. Touches on the banner itself do not count as use.
  const REGISTER_IDLE_MS = 120000
  let until = $state(0)
  const back = () => location.assign(appUrl({}, env.PUBLIC_APP_URL))
  function register() {
    const key = 'register', mark = (on: boolean) => { try { on ? sessionStorage.setItem(key, '1') : sessionStorage.removeItem(key) } catch { /* no storage: the server still ends the session */ } }
    let was = false; try { was = !!sessionStorage.getItem(key) } catch { /* as above */ }
    if (!data.user?.register) { mark(false); if (was && !data.user) back(); return }
    mark(true)
    let t: ReturnType<typeof setTimeout> | undefined
    const used = (e?: Event) => { if (e?.target instanceof Element && e.target.closest('.manager-banner')) return; clearTimeout(t); t = setTimeout(back, REGISTER_IDLE_MS); until = Date.now() + REGISTER_IDLE_MS }
    used()
    for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, used, { passive: true })
  }

  // Hide the app header on preview routes (they use their own layout + white-bg TopNav).
  const isPreview = $derived(page.url.pathname.startsWith('/preview'))
  const isLogin   = $derived(page.url.pathname.startsWith('/login'))
  const showHeader = $derived(!isPreview && !(app && isLogin)) // the login card carries the brand itself

  const phpBase = env.PUBLIC_PHP_BASE_URL ?? ''
  const PHP_PATH: Record<string, string> = {
    Dashboard: '/dashboard', History: '/history', Community: '/community',
    Settings: '/settings', Company: '/co'
  }
  const NODE_PATH: Record<string, string> = { Admin: '/admin' }
  function menuHref(label: string): string {
    if (!phpBase) return ''
    return phpBase.replace(/\/$/, '') + (PHP_PATH[label] ?? `/${label.toLowerCase()}`)
  }

  const activeLabel = $derived.by(() => {
    const p = page.url.pathname
    if (p === '/') return 'Dashboard'
    if (p.startsWith('/grants')) return 'Grants'
    if (p.startsWith('/admin')) return 'Admin'
    return ''
  })

  // In the store app, changing account, settings and signing out belong to the app's own screens (they work offline and keep the app's token in step).
  const acctItems = $derived<Item[]>(app ? [
    { id: 'accounts', label: 'Change account', href: appUrl({ screen: 'accounts' }, env.PUBLIC_APP_URL) },
    { id: 'settings', label: 'Settings', href: appUrl({ screen: 'settings' }, env.PUBLIC_APP_URL) },
    { id: 'feedback', label: 'Feedback', href: '/feedback' },
    { id: 'signout', label: 'Sign out', href: appUrl({ screen: 'signout' }, env.PUBLIC_APP_URL) }
  ] : [
    { id: 'accounts', label: 'Change account', href: menuHref('Dashboard') }, // the member site's dashboard has its account switcher
    { id: 'settings', label: 'Settings', href: menuHref('Settings') },
    { id: 'card', label: 'Print your card', href: '/card' },
    { id: 'feedback', label: 'Feedback', href: '/feedback' },
    { id: 'signout', label: 'Sign out', onclick: signOut }
  ])

  // Cross-fade between pages where the browser supports it; app.css shortens it to nothing under reduced motion.
  onNavigate(nav => {
    if (!document.startViewTransition || nav.from?.url.pathname === nav.to?.url.pathname) return
    return new Promise(done => document.startViewTransition(async () => { done(); await nav.complete }))
  })

  // Phones: the menu folds behind a button and opens as a panel over the page.
  let menuOpen = $state(false)
  afterNavigate(() => menuOpen = false)

  const navLinks = $derived<NavLink[]>(data.user ? [
    ...data.user.menu.map(label => ({ label, href: NODE_PATH[label] ?? (label === 'Dashboard' && menuHref(label) ? '/' : menuHref(label)), active: label === activeLabel, testid: `nav-${label.toLowerCase()}` })),
    ...(app ? [{ label: 'Scan', href: appUrl({ screen: 'home', acct: data.user.uid }, env.PUBLIC_APP_URL), testid: 'nav-app' }] : []),
    ...(data.user.sponsored ? [{ label: 'Grants', href: '/grants', active: activeLabel === 'Grants' }] : [])
  ] : [])

  const built = $derived.by(() => {
    if (!appVersion.builtAt) return null
    const d = new Date(appVersion.builtAt), h = d.getHours()
    return { md: `${d.getMonth() + 1}/${d.getDate()}/`, yr: String(d.getFullYear()), hm: `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}` }
  })

  async function signOut() {
    try {
      await fetch('/api/logout', { method: 'POST' })
    } catch (e) {
      // Network failure clearing the server-side cookie. Still navigate to /login so
      // the UI reflects the user's intent; the stale cookie will expire, or the next
      // successful logout call will clear it. Logged so a repro shows up in devtools.
      console.warn('[signOut] /api/logout failed; proceeding to /login anyway:', e)
    }
    await invalidateAll()
    goto('/login')
  }
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<div class="shell">
{#if isDemoSite(phpBase)}<div class="demo-banner" data-testid="demo-banner">DEMO: no money here is real</div>{/if}
{#if until}<ManagerBanner {until} onexit={back} />{/if}
{#if showHeader}
  <SiteHeader name={data.user && !isLogin ? data.user.name : ''} links={navLinks} items={acctItems} photo={phpBase ? phpBase.replace(/\/$/, '') + '/account-thumb' : null} bind:open={menuOpen} />
{/if}

<div class="shell-main"><PhpMessages messages={data.messages ?? []} />{@render children()}</div>

<footer class="app-version" title="Currently deployed build">
  <span>{appVersion.branch}</span>
  <span>{appVersion.sha}</span>
  {#if built}<span>{built.md}<span class="cc">{built.yr.slice(0, 2)}</span>{built.yr.slice(2)} {built.hm}</span>{/if}
</footer>
</div>

<style>
  .shell { min-height: 100dvh; display: flex; flex-direction: column; }
  .shell-main { flex: 1; display: flex; flex-direction: column; }
  .demo-banner { padding: 4px 16px; text-align: center; font-weight: 700; letter-spacing: 0.1em; background: #f5b301; color: #1a1f1c; }

  .app-version {
    display: flex; gap: 0.6em; overflow: hidden; white-space: nowrap;
    justify-content: center; padding: var(--sp-3) var(--gutter);
    font: var(--fs-xs)/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--cg-text-subtle);
  }
  .app-version > span { flex: none; }
  @media (max-width: 420px) { .app-version { justify-content: flex-start; } }
  @media (max-width: 359px) { .cc { display: none; } }
</style>
