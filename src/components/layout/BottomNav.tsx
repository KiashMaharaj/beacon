'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HeartIcon, HomeIcon, MapPinIcon, SearchIcon, UserIcon } from '@/components/ui/icons';

const items = [
  { href: '/home', label: 'Home', icon: HomeIcon, paths: ['/home', '/planner'] },
  { href: '/care', label: 'My pets', icon: HeartIcon, paths: ['/care'] },
  { href: '/discover', label: 'Discover', icon: MapPinIcon, paths: ['/discover'] },
  {
    href: '/community',
    label: 'Community',
    icon: SearchIcon,
    paths: ['/community', '/nearby', '/pets', '/report', '/alerts'],
  },
  { href: '/profile', label: 'Profile', icon: UserIcon, paths: ['/profile','/business','/requests'] },
];
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg bg-gradient-to-t from-cream-50 px-1 sm:px-3 pb-[max(0.7rem,env(safe-area-inset-bottom))] pt-3 dark:from-stone-950 lg:static lg:mx-0 lg:max-w-none lg:bg-none lg:p-0"
    >
      <div className="grid grid-cols-[1fr_1fr_1.17fr_1.53fr_1fr] lg:flex lg:gap-2 lg:border-none lg:bg-transparent lg:shadow-none lg:dark:bg-transparent rounded-[1.6rem] border border-harbor-100 bg-white/95 p-1.5 shadow-float backdrop-blur-lg dark:border-stone-700 dark:bg-stone-900/95">
        {items.map(({ href, label, icon: Icon, paths }) => {
          const active = paths.some((p) => pathname === p || pathname.startsWith(p + '/'));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={
                'flex flex-col items-center gap-1 rounded-2xl py-2 text-xs tracking-tight lg:tracking-normal font-bold lg:flex-row lg:gap-2 lg:px-3 lg:text-sm ' +
                (active
                  ? 'bg-harbor-800 text-white dark:bg-harbor-100 dark:text-harbor-900'
                  : 'text-ink-muted hover:bg-harbor-50 dark:text-stone-300 dark:hover:bg-stone-800')
              }
            >
              <Icon className="h-6 w-6" aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
