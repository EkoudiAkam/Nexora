import { redirect } from 'next/navigation';
import { getCurrentUser, getCompanySettingsForUser } from '@/lib/auth';
import { sanitizeCompanySettingsForClient } from '@/lib/mailer';
import { SettingsClient } from './settings-client';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const settings = await getCompanySettingsForUser(user);
  const safeSettings = await sanitizeCompanySettingsForClient(settings);

  return (
    <SettingsClient initialSettings={JSON.parse(JSON.stringify(safeSettings))} />
  );
}
