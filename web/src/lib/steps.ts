// A step's page has the same path on both sites (STEP_URL); the steps not in NODE_STEPS are still PHP pages.

import { STEP_URL } from './cg-defs'
import { phpUrl } from './utils'

export const STEP_TITLES: Record<string, string> = {
  verifyemail: 'Verify your email', verifyid: 'Verify your identity', ssn: 'Verify your identity', fund: 'Connect your bank account',
  contact: 'Contact information', agree: 'The Common Good Agreement', donate: 'Donate', preferences: 'Account preferences',
  company: 'Company information', photo: 'Photo', backing: 'Backing', crumbs: 'Crumbs'
}
export const NODE_STEPS = ['contact', 'preferences']

export const stepHref = (step: string) => NODE_STEPS.includes(step) ? `/${STEP_URL[step]}` : phpUrl(STEP_URL[step])

async function post(path: string, body: object): Promise<{ next: string | null } | { error: string }> {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) return { error: (await res.json().catch(() => ({})))?.message ?? `Could not save (${res.status}). Try again.` }
    return { next: (await res.json()).next }
  } catch {
    return { error: 'Network error - please try again.' }
  }
}

export const saveStep = (step: string, body: object) => post(`/api/step/${step}`, body) as Promise<{ next: string } | { error: string }>

/** "Skip for now": the step goes to the end of the steps left; next is where to go then. */
export async function skipStep(step: string): Promise<{ next: string } | { error: string }> {
  const r = await post(`/api/step/${step}/skip`, {})
  return 'next' in r ? { next: r.next ? stepHref(r.next) : '/' } : r
}
