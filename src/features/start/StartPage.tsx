import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { navItemForPath } from '@/src/app/config/navigation';
import { ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useScenario } from '@/src/app/providers/ScenarioContext';
import { useDemoSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { SCENARIOS } from '@/src/mock/scenarios';
import { errorMessage } from '@/src/services/errors';
import type { RoleCode } from '@/src/types/domain';

/** Simulated sign-in. It asks for no email or password, so nobody types a real one. */
export default function StartPage() {
  const navigate = useNavigate();
  const from: unknown = useLocation().state?.from;
  const { usersQuery, switchRole, preferences } = useDemoSession();
  const { start } = useScenario();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Choose a role | Raglan OMS demo';
  }, []);

  async function choose(role: RoleCode) {
    try {
      await switchRole(role);
      const target = typeof from === 'string' && from !== '/' ? from : preferences.defaultLandingRoute;
      const allowed = navItemForPath(target.split('?')[0])?.roles.includes(role);
      navigate(allowed ? target : '/', { replace: true });
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header className="bg-brand-dark px-4 py-8 text-white sm:px-6 sm:py-10">
        <div className="mx-auto max-w-5xl">
          <p className="text-sm font-semibold text-emerald-100">Raglan Pharmaceuticals order management prototype</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Whose screens do you want to see?</h1>
          <p className="mt-2 max-w-2xl text-emerald-50">
            Choose a role to begin. You can change it at any time. This is a simulated sign-in with no password, and every record is
            mock data.
          </p>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-10 px-4 py-8 sm:px-6">
        {error && (
          <Notice tone="danger" alert title="Could not start">
            {error}
          </Notice>
        )}
        <QueryView query={usersQuery}>
          {(users) => (
            <ul className="grid gap-3 sm:grid-cols-2">
              {ROLE_DEFINITIONS.map((role) => (
                <li key={role.code}>
                  <button
                    type="button"
                    onClick={() => void choose(role.code)}
                    className="group flex h-full w-full cursor-pointer items-center justify-between gap-4 rounded-lg border border-slate-300 bg-white p-4 text-left transition-colors hover:border-brand hover:bg-brand-soft/40"
                  >
                    <span>
                      <span className="block font-bold text-ink">{role.label}</span>
                      <span className="mt-0.5 block text-sm text-slate-600">{role.summary}</span>
                      <span className="mt-1.5 block text-xs text-slate-600">
                        as {users.find((u) => u.id === role.defaultUserId)?.displayName}
                      </span>
                    </span>
                    <ArrowRight className="h-5 w-5 shrink-0 text-brand transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </QueryView>
        <section aria-labelledby="scenarios">
          <h2 id="scenarios" className="text-lg font-bold">
            Or follow a guided scenario
          </h2>
          <p className="mt-1 text-sm text-slate-600">Each one resets the demo data, switches roles for you and says what to do at every step.</p>
          <ul className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {SCENARIOS.map((scenario) => (
              <li key={scenario.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-bold">{scenario.title}</p>
                  <p className="text-sm text-slate-600">{scenario.summary}</p>
                </div>
                <Button variant="secondary" onClick={() => void start(scenario)} aria-label={`Start scenario: ${scenario.title}`}>
                  Start
                </Button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
