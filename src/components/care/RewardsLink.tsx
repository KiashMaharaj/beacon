import Link from 'next/link';

export function RewardsLink() {
  return (
    <Link href="/rewards" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold">
      Rewards <span className="text-xs font-normal opacity-80">· Coming soon</span>
    </Link>
  );
}
