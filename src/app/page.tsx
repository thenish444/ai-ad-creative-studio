import Studio from '@/components/Studio';
import { passwordSet } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default function Home() {
  return <Studio passwordSet={passwordSet()} />;
}
