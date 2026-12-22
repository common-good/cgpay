// The website's menu items (from PHP's whoami, or the store app's kept data): where each label goes on the member site.
const PHP_PATH: Record<string, string> = { Dashboard: '/dashboard', History: '/history', Community: '/community', Settings: '/settings', Company: '/co', Admin: '/sadmin' }
export const menuPath = (label: string) => PHP_PATH[label] ?? `/${label.toLowerCase()}`
