import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const rd = (p: string) => readFileSync(new URL('../../app/' + p, import.meta.url), 'utf8')
const gradle = rd('android/app/build.gradle')
const pbx = rd('ios/App/App.xcodeproj/project.pbxproj')
const all = (re: RegExp, s: string) => [...s.matchAll(re)].map(m => m[1])
const code = Number(gradle.match(/^\s*versionCode\s+(\d+)\s*$/m)?.[1])
const name = `${Math.floor(code / 100)}.${String(code % 100).padStart(2, '0')}`

describe('app version: Android and iPhone share one number', () => {
  it('Android versionName is computed from versionCode, not typed', () => {
    expect(code).toBeGreaterThan(426) // the legacy app got to 4.2.6
    expect(gradle).toMatch(/^\s*versionName\s+String\.format\("%d\.%02d",\s*versionCode\.intdiv\(100\),\s*versionCode % 100\)\s*$/m)
    expect(gradle).not.toMatch(/versionName\s+"/)
  })

  it('both iPhone build configurations carry the same name and build number', () => {
    const names = all(/MARKETING_VERSION = ([^;]+);/g, pbx)
    const builds = all(/CURRENT_PROJECT_VERSION = ([^;]+);/g, pbx)
    expect(names).toHaveLength(2)
    expect(builds).toHaveLength(2)
    expect(new Set(names).size).toBe(1)
    expect(new Set(builds).size).toBe(1)
  })

  it('iPhone equals Android (name 4.31 = build 431)', () => {
    expect(all(/MARKETING_VERSION = ([^;]+);/g, pbx)).toEqual([name, name])
    expect(all(/CURRENT_PROJECT_VERSION = ([^;]+);/g, pbx)).toEqual([String(code), String(code)])
  })
})
