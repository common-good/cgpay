<script lang="ts">
  import type { Device } from '$lib/app-shell'
  import { receiveQr } from './lib/qr'

  // What a locked cash register offers on its home: charging and the company's QR to receive, and Pay / Refund (which asks for a manager).
  // self: customers scan their own card to pay, so nothing else shows.
  let { device, self, onscan, onpay }: { device: Device, self: boolean, onscan: () => void, onpay: () => void } = $props()
</script>

<section class="card">
  {#if self}
    <button class="btn btn-primary btn-block" data-testid="btn-self-pay" onclick={onscan}>Scan your card to pay {device.name}</button>
  {:else}
    <h1>Show to Receive</h1>
    {#await receiveQr(device) then qr}<img data-testid="qr" src={qr} alt="Receive" />{/await}
    <button class="btn btn-primary btn-block" data-testid="btn-scan" onclick={onscan}>Scan to Charge</button>
    <button class="btn btn-secondary btn-block" data-testid="btn-pay" onclick={onpay}>Pay / Refund</button>
  {/if}
</section>

<style>
  .card { display: grid; gap: var(--sp-3); padding: var(--sp-5); }
  h1 { font-size: var(--fs-lg); text-align: center; }
  img { display: block; margin: 0 auto; width: 260px; max-width: 100%; }
</style>
