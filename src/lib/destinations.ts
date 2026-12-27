const destinations = {
  invite: '/invite',
  business: '/business',
  providers: '/providers',
  requests: '/requests',
  home: '/home',
  rewards: '/rewards',
  care: '/care',
  planner: '/planner',
  discover: '/discover',
  finder: '/community',
  nearby: '/nearby',
  missing: '/report/missing',
  found: '/report/found',
  profile: '/profile',
  alerts: '/alerts',
} as const;
export function destination(key: string | null): string {
  return key && Object.prototype.hasOwnProperty.call(destinations, key)
    ? destinations[key as keyof typeof destinations]
    : '/home';
}
export function safeDestination(path: string) {
  return Object.values(destinations).find((url) => url === path) ?? '/home';
}
export function loginPath(path: string) {
  const key = Object.entries(destinations).find(([, url]) => url === path)?.[0] ?? 'home';
  return '/welcome?mode=login&next=' + key;
}
