import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as D from '../../src/lib/cg-defs'

// Evaluate the simple PHP constant expressions in defs.inc: numbers, 'strings', earlier constants, `.` and `+`.
function parseDefs(src: string) {
  const vals: Record<string, string | number> = {}
  for (const m of src.matchAll(/^const (\w+) = ([^\n]*)$/gm)) {
    try { vals[m[1]] = evalExpr(m[2], vals) } catch { /* not a simple expression: skipped */ }
  }
  return vals
}

function evalExpr(s: string, vals: Record<string, string | number>) {
  let i = 0, acc: string | number | undefined, op = ''
  const put = (v: string | number) => {
    acc = acc === undefined ? v : op === '.' ? String(acc) + String(v) : (acc as number) + (v as number)
  }
  const ws = () => { while (s[i] === ' ') i++ }
  for (ws(); i < s.length; ws()) {
    const c = s[i]
    if (c === "'") {
      let v = ''
      for (i++; s[i] !== "'"; i++) {
        if (i >= s.length) throw new Error('unterminated string')
        if (s[i] === '\\' && (s[i + 1] === "'" || s[i + 1] === '\\')) i++
        v += s[i]
      }
      i++; put(v)
    } else if (/[\d.]/.test(c) && (c !== '.' || /\d/.test(s[i + 1] ?? ''))) {
      const m = /^\d+(\.\d+)?/.exec(s.slice(i))!
      i += m[0].length; put(Number(m[0]))
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^\w+/.exec(s.slice(i))![0]
      if (!(m in vals)) throw new Error(`unknown ${m}`)
      i += m.length; put(vals[m])
    } else if (c === '.' || c === '+') { op = c; i++ }
    else if (c === ';' || (c === '/' && s[i + 1] === '/')) break
    else throw new Error(`cannot evaluate ${c}`)
  }
  if (acc === undefined) throw new Error('empty')
  return acc
}

const words = (v: unknown) => String(v).split(/[\s,]+/).filter(Boolean)
const defsPath = process.env.CG_DEFS_PATH || resolve(__dirname, '../../../../cg/cgmembers/rcredits/defs.inc')
const have = !!process.env.CG_DEFS_PATH || existsSync(defsPath) // a path given on purpose (as in CI) must exist: fail, never skip

describe('cg-defs module', () => {
  it('maps bit and step names to their numbers', () => {
    expect(D.bitNum('member')).toBe(0)
    expect(D.bitNum('roundup')).toBe(8)
    expect(D.bitNum('admin')).toBe(30)
    expect(D.stepNum('signup')).toBe(0)
    expect(D.stepNum('preferences')).toBe(10)
    expect(() => D.bitNum('nope')).toThrow()
    expect(() => D.stepNum('nope')).toThrow()
  })

  it('sets, clears and reads flag bits', () => {
    const f = D.setBit(0, 'ok')
    expect(f).toBe(4n)
    expect(D.hasBit(f, 'ok')).toBe(true)
    expect(D.hasBit(f, 'member')).toBe(false)
    expect(D.setBit(f, 'ok', false)).toBe(0n)
    expect(D.bitMask('member', 'co')).toBe(65n)
  })

  it('maps risk names to their numbers', () => {
    expect(D.riskNum('hasBank')).toBe(3)
    expect(D.hasRisk(8n, 'hasBank')).toBe(true)
    expect(D.hasRisk(0, 'hasBank')).toBe(false)
    expect(() => D.riskNum('nope')).toThrow()
  })

  it('gives each step its page', () => {
    expect(D.STEP_URL.agree).toBe('community/agreement')
    expect(D.STEP_URL.contact).toBe('settings/contact')
    expect(D.taskSteps('co')).toEqual(D.S_CO)
    expect(D.taskSteps('none')).toEqual([])
  })
})

describe.skipIf(!have)('cg-defs module matches PHP defs.inc', () => {
  const php = have ? parseDefs(readFileSync(defsPath, 'utf8')) : {}

  it('flag bits', () => {
    expect(D.B_LIST).toBe(php.B_LIST)
    for (const [k, n] of Object.entries(D.B)) {
      const name = ['B_' + k.toUpperCase(), 'B_' + k].find(x => x in php)
      if (name) expect(php[name], name).toBe(n)
    }
  })

  it('risk bits', () => {
    expect(D.K_ACCT_RISKS).toBe(php.K_ACCT_RISKS)
  })

  it('steps and tasks', () => {
    expect(D.S_ALL).toBe(php.S_ALL)
    expect(D.S_ONESTEP).toBe(php.S_ONESTEP)
    for (const k of ['S_PERSON', 'S_CARD', 'S_APP', 'S_CO', 'S_COAPP', 'S_SELL', 'S_VOTE', 'S_PARTNER', 'S_DROPPED'] as const) {
      expect(D[k], k).toEqual(words(php[k]))
    }
  })

  it('field lists and defaults', () => {
    for (const k of ['DATA_FLDS', 'PSECURE_FLDS', 'VSECURE_FLDS', 'SECURE_FLDS', 'CO_FLDS', 'R_HIDE_CHANGES', 'REL_FLAGS', 'REL_FLDS', 'MASTER_FLDS'] as const) {
      expect(D[k], k).toEqual(words(php[k]))
    }
    expect(D.CGF_LEGALNAME).toBe(php.CGF_LEGALNAME)
    expect(D.CGF_POSTALADDR).toBe(php.CGF_POSTALADDR)
    expect(D.R_MONEY_FLDS).toBe(php.R_MONEY_FLDS)
    expect(D.NOTICE_DFTS).toBe(php.NOTICE_DFTS)
    expect(D.NOTICE_DFTS_CTTY).toBe(php.NOTICE_DFTS_CTTY)
    expect(D.R_REGION_MAX).toBe(php.R_REGION_MAX)
  })

  it('gifts', () => {
    for (const k of ['INDIVIDUAL_GIFT', 'COMPANY_GIFT', 'B_GIFT', 'STATEMENT_GIFT'] as const) expect(D[k], k).toBe(php[k])
    expect(D.PERIODS).toEqual(words(php.PERIODS))
    const src = readFileSync(defsPath, 'utf8'), block = src.slice(src.indexOf("define('GIFT_LEVELS'"), src.indexOf(']);', src.indexOf("define('GIFT_LEVELS'")))
    const levels = [...block.matchAll(/^\s*(-?\d+) => t\('([^']+)'\)/gm)].map(m => [Number(m[1]), m[2]])
    expect(D.GIFT_LEVELS).toEqual(levels)
    expect(D.PERIODLY.join(' ')).toBe(src.match(/define\('PERIODLY', t\('([^']+)'\)\)/)![1])
  })

  it('photo sizes', () => {
    for (const k of ['R_PHOTO_WIDTH', 'R_PHOTO_HEIGHT', 'CO_PHOTO_FACTOR', 'THUMB_FACTOR'] as const) expect(D[k], k).toBe(php[k])
    const src = readFileSync(defsPath, 'utf8'), aspect = (k: string) => src.match(new RegExp(`^const ${k} = \\[(\\d+), (\\d+)\\]`, 'm'))!.slice(1).map(Number)
    expect(D.FACE_ASPECT).toEqual(aspect('FACE_ASPECT'))
    expect(D.CO_ASPECT).toEqual(aspect('CO_ASPECT'))
  })
})
