import Link from 'next/link';
import { useNetwork } from './Network';
import { level } from '@/lib/rewards';
export function RewardsLink() {
  const { state } = useNetwork();
  return (
    <Link
      href="/rewards"
      className="inline-flex items-center min-h-11 text-sm font-bold underline underline-offset-4"
    >
      Rewards
      {state?.points
        ? ' · ' +
          level(state.points).name +
          ' · ' +
          state.points +
          ' pt' +
          (state.points === 1 ? '' : 's')
        : ''}
    </Link>
  );
}
