import Studio from '@/components/Studio';
import { passwordSet } from '@/lib/auth';
import { HOSTED } from '@/lib/hosted';

export const dynamic = 'force-dynamic';

export default function Home() {
  return <Studio passwordSet={HOSTED || passwordSet()} />;
}
