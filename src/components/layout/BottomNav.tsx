'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HeartIcon, CalendarIcon, SearchIcon, UserIcon } from '@/components/ui/icons';

const items = [
  { href: '/care', label: 'My pets', icon: HeartIcon, paths: ['/care'] },
  { href: '/planner', label: 'Planner', icon: CalendarIcon, paths: ['/planner'] },
  {
    href: '/home',
    label: 'Lost & found',
    icon: SearchIcon,
    paths: ['/home', '/nearby', '/pets', '/report', '/alerts'],
  },
  { href: '/profile', label: 'Profile', icon: UserIcon, paths: ['/profile'] },
];
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg bg-gradient-to-t from-cream-50 px-3 pb-[max(0.7rem,env(safe-area-inset-bottom))] pt-3 dark:from-stone-950"
    >
      <div className="grid grid-cols-4 rounded-[1.6rem] border border-harbor-100 bg-white/95 p-1.5 shadow-float backdrop-blur-lg dark:border-stone-700 dark:bg-stone-900/95">
        {items.map(({ href, label, icon: Icon, paths }) => {
          const active = paths.some((p) => pathname === p || pathname.startsWith(p + '/'));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={
                'flex flex-col items-center gap-1 rounded-[1.2rem] py-2 text-[11px] font-bold ' +
                (active
                  ? 'bg-harbor-100 text-harbor-900 dark:bg-harbor-900 dark:text-harbor-100'
                  : 'text-ink-muted hover:bg-harbor-50 dark:text-stone-300 dark:hover:bg-stone-800')
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
