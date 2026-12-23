<script lang="ts">
  import { onMount } from 'svelte'
  import { isLock, settings, setSetting, type Settings } from './lib/settings'
  import { several } from './lib/accounts'
  import { ownerOperated, selfServe, setSelfServe } from './lib/register'
  import type { Account } from './lib/accounts'

  // The app's settings, kept on the phone. co: the company account in use, when its manager may choose whether it is a cash register here (the owner-operated setting).
  // authed: the password (or a manager's unlock) opened these settings; without it, turning a lock off goes to onlockoff, which asks for the password first.
  let { co = null, onownerop, authed = false, onlockoff, onclose }: { co?: Account | null, onownerop?: (on: boolean) => Promise<boolean>, authed?: boolean, onlockoff?: (k: keyof Settings) => void, onclose?: () => void } = $props()
  let s = $state<Settings>(), own = $state(false), saving = $state(false), error = $state(''), multi = $state(false)
  let self = $state(false)
  onMount(async () => { [s, multi] = await Promise.all([settings(), several()]); if (co) { own = (await ownerOperated()).includes(co.uid); self = (await selfServe()).includes(co.uid) } })
  const LABELS: [keyof Settings, string][] = [['frontCamera', 'Use the front camera'], ['lockAccount', 'Require sign-in to change account'], ['lockSettings', 'Require sign-in to change settings']]
  const shown = $derived(LABELS.filter(([k]) => k !== 'lockAccount' || multi)) // changing account needs no lock with only one account

  // A box shows its setting only once the phone has kept it (and for setOwn the server agrees), so leaving at once cannot lose the change unseen.
  async function set(k: keyof Settings, box: HTMLInputElement) {
    const on = box.checked
    box.checked = s![k]
    if (isLock(k) && !on && !authed) return onlockoff?.(k)
    await setSetting(k, on); s![k] = on
  }

  async function setSelf(box: HTMLInputElement) {
    const on = box.checked
    box.checked = self
    await setSelfServe(co!.uid, on); self = on
  }

  async function setOwn(box: HTMLInputElement) {
    const on = box.checked
    box.checked = own; error = ''; saving = true
    if (await onownerop?.(on)) own = on; else error = 'No connection. Connect to the internet to change this.'
    saving = false
  }
</script>

<h1>This device</h1>
{#if s}
  {#each shown as [k, label]}
    <label class="check"><input type="checkbox" data-testid="set-{k}" checked={s[k]} onchange={e => set(k, e.currentTarget)} /> {label}</label>
  {/each}
  {#if co}
    <label class="check"><input type="checkbox" data-testid="set-ownerOperated" checked={own} disabled={saving} onchange={e => setOwn(e.currentTarget)} /> Act as a personal account on this device (no cash register lock)</label>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    <label class="check"><input type="checkbox" data-testid="set-selfServe" checked={self} onchange={e => setSelf(e.currentTarget)} /> Self-serve: customers scan their own card and pay on this device</label>
  {/if}
  {#if onclose}<button class="close" data-testid="btn-close-account" onclick={onclose}>Close my account</button>{/if}
{/if}

<style>
  .check { display: flex; align-items: center; gap: 8px; padding: 12px 0; border-bottom: 1px solid #e4e8e4; }
  .err { color: #b3261e; }
  .close { margin-top: 24px; color: #b3261e; }
</style>
