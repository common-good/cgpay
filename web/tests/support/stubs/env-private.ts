// SvelteKit's $env/dynamic/private for code the tests import from src (see tests/tsconfig.json): playwright.config.ts loads .env into process.env.
export const env = process.env as Record<string, string | undefined>
