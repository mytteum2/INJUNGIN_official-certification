import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { AddressManager } from '@/components/address-manager';
import { BackButton } from '@/components/back-button';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await pageUser();
  const addresses = await db.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
  });

  return <>
    <BackButton fallbackHref="/mypage" />
    <h1>배송지 관리</h1>
    <AddressManager addresses={addresses} />
  </>;
}
