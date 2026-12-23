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

<section class="page">
  <h1>Show to {paying ? 'Pay' : 'Receive'}</h1>
  {#if qr}<img data-testid="qr" src={qr} alt={paying ? 'Pay' : 'Receive'} />{/if}
  {#if paying}<p>Note: Only requests by an individual require confirmation.</p>{/if}
  <div class="btns">
    <button data-testid="btn-scan" onclick={onscan}>Scan to {paying ? 'Pay' : 'Charge'}</button>
    <button class="alt" data-testid="btn-type" onclick={type}>Type to {paying ? 'Pay' : 'Charge'}</button>
  </div>
  {#if err}<p class="err" data-testid="type-offline">{err}</p>{/if}
</section>

<style>
  h1 { text-align: center; }
  img { display: block; margin: 0 auto; max-width: 100%; width: 260px; }
  p { text-align: center; font-size: 0.9rem; }
  .err { color: #b3261e; }
  .btns { display: flex; flex-direction: column; gap: 12px; margin-top: 16px; }
  .btns .alt { background: none; border: 1px solid #1e7a3a; color: #1e7a3a; }
</style>
