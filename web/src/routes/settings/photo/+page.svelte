<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { page } from '$app/state'
  import { STEP_TITLES, goNext, saveStep } from '$lib/steps'

  let { data } = $props()
  const [W, H] = data.co ? [400, 300] : [300, 400] // the box on the page; the saved photo is data.sizes.photo (a multiple of it)
  const MAX_B64 = 460_000 // about 345K of JPEG: the server takes up to 360K

  let img = $state<HTMLImageElement | null>(null)
  let zoom = $state(1), angle = $state(0), dx = $state(0), dy = $state(0)
  let canvas = $state<HTMLCanvasElement>()
  let error = $state<string | null>(null)
  let saving = $state(false)
  let drag: { x: number, y: number } | null = null

  // Draw the chosen picture into a w x h canvas, as it shows in the box: rotated, at least covering the box, zoomed and moved
  function draw(c: HTMLCanvasElement, w: number, h: number) {
    const ctx = c.getContext('2d')!, k = w / W, side = angle % 180 !== 0
    const [iw, ih] = side ? [img!.naturalHeight, img!.naturalWidth] : [img!.naturalWidth, img!.naturalHeight]
    const s = Math.max(W / iw, H / ih) * zoom * k
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.save()
    ctx.translate(w / 2 + dx * k, h / 2 + dy * k)
    ctx.rotate(angle * Math.PI / 180)
    ctx.scale(s, s)
    ctx.drawImage(img!, -img!.naturalWidth / 2, -img!.naturalHeight / 2)
    ctx.restore()
  }

  $effect(() => { if (img && canvas) void [zoom, angle, dx, dy], draw(canvas, W, H) })

  function choose(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0]
    error = null
    if (!f) return
    if (!f.type.startsWith('image/')) { error = 'That is not an image file.'; return }
    const i = new Image(), url = URL.createObjectURL(f)
    i.onload = () => { [img, zoom, angle, dx, dy] = [i, 1, 0, 0, 0]; URL.revokeObjectURL(url) }
    i.onerror = () => { error = 'That image could not be read. Try another file.'; URL.revokeObjectURL(url) }
    i.src = url
  }

  const down = (e: PointerEvent) => { drag = { x: e.clientX - dx, y: e.clientY - dy }; (e.target as Element).setPointerCapture(e.pointerId) }
  const move = (e: PointerEvent) => { if (drag) [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y] }

  function jpeg(c: HTMLCanvasElement, max: number) {
    let q = 0.9, s = c.toDataURL('image/jpeg', q)
    while (s.length > max && q > 0.35) s = c.toDataURL('image/jpeg', q -= 0.1)
    return s
  }

  async function submit(e: Event) {
    e.preventDefault()
    error = null
    if (!img && !data.photo) { error = 'Choose a photo.'; return }
    let body: object = { keep: true }
    if (img) {
      const [pw, ph] = data.sizes.photo, [tw, th] = data.sizes.thumb
      const big = Object.assign(document.createElement('canvas'), { width: pw, height: ph })
      const small = Object.assign(document.createElement('canvas'), { width: tw, height: th })
      draw(big, pw, ph)
      small.getContext('2d')!.drawImage(big, 0, 0, tw, th)
      body = { photo: jpeg(big, MAX_B64), thumb: jpeg(small, 20_000) }
    }
    saving = true
    const r = await saveStep('photo', body)
    if ('next' in r) goNext(r.next === '/' && page.url.searchParams.get('then') === 'card' ? '/card' : r.next) // came to add a photo for the card: on to the card
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.photo} - Common Good</title></svelte:head>

<StepShell title={data.co ? 'Company photo' : 'Your photo'} step="photo" progress={data.progress} {error} {saving} label={img ? 'Save photo' : 'Continue'} onsubmit={submit}>
  {#if data.co}
    <p>Choose a picture to represent your company in Common Good promotions.</p>
  {:else}
    <p>Choose a recent color photo of yourself, for sellers to see when they scan your QR code or card. It is encrypted, and other members see it only when you pay them or they pay you.</p>
    <ul class="muted">
      <li>Just you (crop other people out), in color.</li>
      <li>Your full face, clearly (no sunglasses, eyes open).</li>
      <li>The top of your head and your chin, with a little space above and below.</li>
    </ul>
  {/if}

  <label class="btn btn-secondary choose">
    {data.photo || img ? 'Choose a new photo' : 'Choose a photo'}
    <input type="file" accept="image/*" data-testid="photo-file" onchange={choose} />
  </label>

  <div class="box" style:width="{W}px" style:height="{H}px">
    {#if img}
      <canvas bind:this={canvas} width={W} height={H} data-testid="photo-crop" onpointerdown={down} onpointermove={move} onpointerup={() => drag = null}></canvas>
    {:else if data.photo}
      <img src={data.photo} alt="Your current photo" data-testid="photo-now" width={W} height={H} />
    {/if}
  </div>

  {#if img}
    <p class="muted">Drag the picture to move it.</p>
    <div class="tools">
      <label>Size <input type="range" min="1" max="4" step="0.01" bind:value={zoom} data-testid="photo-zoom" /></label>
      <button type="button" class="btn btn-ghost" data-testid="btn-rotate" onclick={() => angle = (angle + 90) % 360}>Rotate</button>
    </div>
  {/if}
</StepShell>

<style>
  .choose { position: relative; align-self: flex-start; }
  .choose input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .box { max-width: 100%; border: 1px solid var(--border, #ccc); background: #f4f4f4; margin: 0 auto; overflow: hidden; }
  .box canvas { touch-action: none; cursor: grab; display: block; }
  .box img { display: block; }
  .tools { display: flex; gap: var(--sp-3); align-items: center; justify-content: center; }
  ul { margin: 0; padding-left: 1.2em; }
</style>
