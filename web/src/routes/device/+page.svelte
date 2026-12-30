<script lang="ts">
  import { onMount } from 'svelte'
  import { enhance } from '$app/forms'
  import PassGate from '$lib/components/PassGate.svelte'
  import { deviceSets, setDevice, type DeviceSets } from '$lib/device'

  // This device: settings for this browser only. A lock turned off, or the page itself when its lock is on, needs the password first.
  let { data } = $props()
  let s = $state<DeviceSets>(), open = $state(false), pending = $state<keyof DeviceSets | ''>('')
  onMount(() => { s = deviceSets(); open = !s.lockSettings })

  function set(k: keyof DeviceSets, box: HTMLInputElement) {
    if (!box.checked) return void (box.checked = true, pending = k) // turning a lock off: password first
    setDevice(k, s![k] = true)
  }
  function unlocked() {
    if (pending) setDevice(pending, s![pending] = false)
    pending = ''; open = true
  }
</script>

<svelte:head><title>This device</title></svelte:head>

<main class="page-narrow" data-testid="device">
  <h1>This device</h1>
  <p class="muted">These settings are for this browser only.</p>
  {#if s && (!open || pending)}
    <PassGate why={pending ? 'Type your password to turn that lock off.' : 'Type your password to change this device\'s settings.'} onunlock={unlocked} />
  {:else if s}
    <div class="check-list">
      {#if data.several}
        <label class="check"><input type="checkbox" data-testid="set-lockAccount" checked={s.lockAccount} onchange={e => set('lockAccount', e.currentTarget)} /> Require sign-in to change account</label>
      {/if}
      <label class="check"><input type="checkbox" data-testid="set-lockSettings" checked={s.lockSettings} onchange={e => set('lockSettings', e.currentTarget)} /> Require sign-in to change settings</label>
      <form method="POST" action="?/trust" use:enhance={() => async ({ update }) => update({ reset: false })}>
        <label class="check"><input type="checkbox" data-testid="set-trust" checked={data.trusted} onchange={e => e.currentTarget.form?.requestSubmit()} /> Trust this device: signing in here skips the emailed passcode</label>
        <input type="hidden" name="on" value={data.trusted ? '0' : '1'} />
      </form>
    </div>
  {/if}
</main>
