// The account-setup steps as the member sees them, for pages on either side: their titles, which ones node serves,
// and saving one. A step's page has the same path on both sites (STEP_URL); the steps not in NODE_STEPS are PHP pages.

import { STEP_URL } from './cg-defs'
import { phpUrl } from './utils'

export const STEP_TITLES: Record<string, string> = {
  verifyemail: 'Verify your email', verifyid: 'Verify your identity', ssn: 'Verify your identity', fund: 'Connect your bank account',
  contact: 'Contact information', agree: 'The Common Good Agreement', donate: 'Donate', preferences: 'Account preferences',
  company: 'Company information', photo: 'Photo', backing: 'Backing', crumbs: 'Crumbs'
}
export const NODE_STEPS = ['preferences']

/** Where the member does a step: the node page if there is one, else the PHP page. */
export const stepHref = (step: string) => NODE_STEPS.includes(step) ? `/${STEP_URL[step]}` : phpUrl(STEP_URL[step])

/** Save a step through /api/step/<step>: where to go next (a PHP path), or the message to show. */
export async function saveStep(step: string, body: object): Promise<{ next: string } | { error: string }> {
  try {
    const res = await fetch(`/api/step/${step}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) return { error: (await res.json().catch(() => ({})))?.message ?? `Could not save (${res.status}). Try again.` }
    return { next: (await res.json()).next }
  } catch {
    return { error: 'Network error - please try again.' }
  }
}
