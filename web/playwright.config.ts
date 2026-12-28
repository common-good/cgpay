import { defineConfig, devices } from '@playwright/test'
import { defineBddProject } from 'playwright-bdd'
import { existsSync } from 'node:fs'
import { CAMERA_FILE, writeCameraVideo } from './tests/support/camera'

// The PHP server runs in this time zone; magic dates in the tests (%now0, %ymd, ...) must agree with it wherever the tests run.
process.env.TZ = 'America/New_York'

// The steps read settings from .env (the session cookie's name, and DB_* and PHP_SSO_SECRET for the data steps). Values already exported win.
try { process.loadEnvFile('.env') } catch { /* no .env: CI, or everything is exported */ }
process.env.VOTE_SECRET ||= 'e2e-vote-secret' // the ballot steps and the server have to agree on one
// Ports of the preview server and the legacy app. Concurrent local test slots each set their own (E2E_PORT, E2E_PWA_PORT in .env).
const PORT = process.env.E2E_PORT ?? '4173'
const PWA = process.env.E2E_PWA_PORT ?? '3000'
const APP = process.env.E2E_APP_PORT ?? '5180' // the store app's bundled screens (web/app)
// The transaction features run against the bundled screens. E2E_SCREENS=legacy runs them through the legacy app instead, which cannot pass any more: it refuses real (RC2.ME) cards, and every env but demo shows those.
const LEGACY = process.env.E2E_SCREENS === 'legacy'

// The BDD browser has a fake camera that plays this file (a step rewrites it to show a QR code; see camera.ts).
if (!existsSync(CAMERA_FILE)) writeCameraVideo('')
const fakeCamera = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${CAMERA_FILE}`]

// Always called, so `bddgen` finds its config even when the project is skipped.
const bddProject = defineBddProject({
  name: 'bdd',
  features: ['tests/features/**/*.feature', ...(LEGACY ? [] : ['!tests/features/dashboard-handoff.feature'])], // the handoff to the legacy app exists only in legacy mode
  steps: 'tests/steps/**/*.ts',
  tags: LEGACY ? 'not @bundled' : undefined, // @bundled: only the bundled screens do this (the legacy app is going away)
  matchKeywords: true // the same step text can mean setup/action after Given and When, and a check after Then
})

// E2E tests hit the running SvelteKit app in a real browser. We spin up
// `npm run preview` (production build) rather than dev, because that's
// what actually ships. Uses .env.test if present, otherwise falls back
// to whatever's in .env.
export default defineConfig({
  tsconfig: './tests/tsconfig.json', // lets the tests import server code from src (cry.ts, ...) without SvelteKit
  testDir: './tests/e2e',
  expect: { timeout: 10_000 }, // pages hop between two dev servers and the PHP test server; 5 seconds is sometimes not enough
  fullyParallel: false, // rate-limiter uses in-memory state; parallel tests trip each other
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  workers: 1, // fullyParallel:false alone still runs spec *files* in parallel
  projects: [
    // Legacy plain-Playwright specs. Being replaced gradually by the Gherkin (bdd) project below.
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    },
    // Skipped in CI: the testDb fixture needs the PHP test endpoint (local WAMP), which CI lacks.
    // Uses localhost, not 127.0.0.1: a signed-in flow needs the SSO cookie, whose domain (derived from PUBLIC_PHP_BASE_URL) is 'localhost' locally.
    ...(process.env.CI ? [] : [{ ...bddProject, use: { ...devices['Desktop Chrome'], baseURL: process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`, launchOptions: { args: fakeCamera } } }])
  ],
  webServer: [{
    // Build is run as a separate CI step so failures surface visibly;
    // locally, the `&&` fallback keeps the test:e2e flow one-command.
    command: process.env.CI
      ? `npm run preview -- --host 127.0.0.1 --port ${PORT}`
      : `npm run build && NODE_ENV=test npm run preview -- --host 127.0.0.1 --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    // The BDD sign-in scenarios exceed the login limit of 5 attempts per minute. The limiter ignores
    // E2E_RATE_LIMIT_MAX in production, and vite preview defaults NODE_ENV to production, hence NODE_ENV=test.
    env: {
      E2E_RATE_LIMIT_MAX: '1000',
      E2E_FAKE_USER: '1',
      VOTE_SECRET: process.env.VOTE_SECRET,
      E2E_FAKE_STRIPE: '1', // Stripe Identity in memory; scenarios send its answers as signed webhook calls (E2E_STRIPE_SECRET in tests/support/api.ts)
      STRIPE_IDENTITY_WEBHOOK_SECRET: 'whsec_e2e',
      E2E_FAKE_IRS: '1', // IRS TIN Matching in memory (irs.ts): it answers by the SSN's last 4 digits
      CGPAY_PWA_URL: `http://localhost:${PWA}`,
      PUBLIC_APP_URL: `http://localhost:${APP}`
    },
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe'
  },
  // The legacy app, which the dashboard hands off to (port 3000), pointed at the local PHP. Local only: CI skips the BDD project.
  ...(process.env.CI ? [] : [...(LEGACY ? [{
    command: `npm run dev -- --port ${PWA}`,
    cwd: '..',
    url: `http://localhost:${PWA}`,
    reuseExistingServer: true,
    env: { VITE_TEST_API_URL: process.env.TEST_API_URL ?? 'http://localhost/cg/cgmembers/api/' },
    timeout: 120_000,
    stdout: 'pipe' as const,
    stderr: 'pipe' as const
  }] : []), {
    // The store app's bundled screens, served from a port instead of the app package.
    command: `npm run dev -- --port ${APP} --strictPort`,
    cwd: 'app',
    url: `http://localhost:${APP}`,
    reuseExistingServer: true,
    env: { VITE_LIVE_URL: process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`, VITE_DEMO_URL: process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`, VITE_TX_TIMEOUT_S: '6' }, // a shorter summary timeout, so a test can wait it out
    timeout: 120_000,
    stdout: 'pipe' as const,
    stderr: 'pipe' as const
  }])]
})
