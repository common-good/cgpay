import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'

// app.html holds a submit that no script has taken, until one does. So a form no script will ever take must say its method, or it would be held forever.
describe('forms', () => {
  it('each has an onsubmit handler or a method', () => {
    const forms = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.svelte')).flatMap(f => [...readFileSync(`src/${f}`, 'utf8').matchAll(/<form\b[^\n]*/g)].map(m => `${f}: ${m[0]}`))
    expect(forms.length).toBeGreaterThan(10)
    expect(forms.filter(s => !/onsubmit|method=/.test(s))).toEqual([])
  })
})
