import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DOMAIN } from '@/src/app/config/access';
import { FormField } from '@/src/components/forms/FormField';
import { Section } from '@/src/components/layout/Section';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import type { EmailLinks } from '@/src/services/contracts';
import type { OnboardingSettings } from '@/src/types/domain';

/** Lets an administrator close the sign-up page, open it again in an emergency, and limit who can join by domain. */
export function JoiningSection({ links }: { links: EmailLinks }) {
  const settings = useQuery({ queryKey: ['onboarding'], queryFn: () => links.getSettings() });
  return settings.data ? <JoiningForm key={settings.data.emailDomain} links={links} settings={settings.data} /> : null;
}

function JoiningForm({ links, settings }: { links: EmailLinks; settings: OnboardingSettings }) {
  const { adminSignUpOpen: open, emailDomain } = settings;
  const [typed, setTyped] = useState(emailDomain ?? '');
  const domain = typed.trim().toLowerCase().replace(/^@/, '') || null;
  const wrong = domain !== null && !DOMAIN.test(domain);
  const save = useAction({
    run: (next: OnboardingSettings) => links.saveSettings(next),
    success: () => ({ title: 'Saved', description: 'This applies to everyone from now on.' }),
    failureTitle: 'Not saved',
  });
  return (
    <Section title="Who can join" description="Applies to everyone, not only this browser.">
      <p className="text-sm">
        <strong>Administrator sign-up is {open ? 'open' : 'closed'}.</strong>{' '}
        {open ? 'Anyone with the link who confirms their email becomes an administrator. Close it before real data goes in.' : 'New administrators are added in Administration.'}
      </p>
      <Button className="mt-3" variant={open ? 'outlineDanger' : 'secondary'} disabled={save.isPending} onClick={() => save.mutate({ adminSignUpOpen: !open, emailDomain })}>
        {open ? 'Close sign-up' : 'Open sign-up'}
      </Button>
      <form
        noValidate
        className="mt-6 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!wrong) save.mutate({ adminSignUpOpen: open, emailDomain: domain });
        }}
      >
        <FormField label="Company email domain" hint="Leave empty to accept any address, such as Gmail or Yahoo." error={wrong ? 'Enter a domain such as company.com.' : undefined} className="min-w-64 flex-1">
          {(field) => <Input {...field} autoComplete="off" placeholder="company.com" value={typed} onChange={(e) => setTyped(e.target.value)} />}
        </FormField>
        <Button type="submit" variant="secondary" disabled={save.isPending || wrong || domain === emailDomain}>
          Save domain
        </Button>
      </form>
    </Section>
  );
}
