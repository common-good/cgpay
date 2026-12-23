<script lang="ts">
  import { onMount } from 'svelte'
  import type { Device } from '$lib/app-shell'
  import { receiveQr } from './lib/qr'
  import { UNAVAILABLE } from './lib/info'

  // ontype opens the live site's page for typing it (false if the site cannot be reached).
  let { device, intent, onscan, ontype }: { device: Device, intent: string, onscan: () => void, ontype: () => Promise<boolean> } = $props()
  const paying = intent === 'pay'
  let qr = $state('')
  let err = $state('')
  const type = async () => { err = ''; if (!await ontype()) err = UNAVAILABLE }

  // Paying, the member shows the card made for them; receiving, one that names just the account.
  onMount(async () => { qr = paying ? device.qr : await receiveQr(device) })
</script>

<h1>Show to {paying ? 'Pay' : 'Receive'}</h1>
<section class="card stack pad">
  {#if qr}<img data-testid="qr" src={qr} alt={paying ? 'Pay' : 'Receive'} />{/if}
  {#if paying}<p class="muted">Note: Only requests by an individual require confirmation.</p>{/if}
  <button class="btn btn-primary btn-block" data-testid="btn-scan" onclick={onscan}>Scan to {paying ? 'Pay' : 'Charge'}</button>
  <button class="btn btn-secondary btn-block" data-testid="btn-type" onclick={type}>Type to {paying ? 'Pay' : 'Charge'}</button>
  {#if err}<p class="alert alert-error" role="alert" data-testid="type-offline">{err}</p>{/if}
</section>

<style>
  h1, .muted { text-align: center; }
  img { display: block; margin: 0 auto; width: 260px; max-width: 100%; }
</style>
