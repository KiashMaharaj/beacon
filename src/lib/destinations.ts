const reportPath = /^\/pets\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}(?:\/sighting)?$/i;
const destinations = {
  family: '/family',
  connect: '/connect',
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
  if (key && reportPath.test(key)) return key;
  return key && Object.prototype.hasOwnProperty.call(destinations, key)
    ? destinations[key as keyof typeof destinations]
    : '/home';
}
export function safeDestination(path: string) {
  if (path && reportPath.test(path)) return path;
  return Object.values(destinations).find((url) => url === path) ?? '/home';
}
export function loginPath(path: string) {
  if (path && reportPath.test(path)) return '/welcome?mode=login&next=' + encodeURIComponent(path);
  const key = Object.entries(destinations).find(([, url]) => url === path)?.[0] ?? 'home';
  return '/welcome?mode=login&next=' + key;
}
