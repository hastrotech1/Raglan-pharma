import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { DECISIONS } from '@/src/app/config/decisions';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useScenario } from '@/src/app/providers/ScenarioContext';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Section } from '@/src/components/layout/Section';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { Button } from '@/src/components/ui/Button';
import { SCENARIOS } from '@/src/mock/scenarios';
import { ORDER_STATUSES } from '@/src/types/domain';

const SIMULATED = [
  'Signing in. Anyone can choose any role, and hiding a button protects nothing.',
  'Credit decisions. A person clicks approve or reject. Nothing is scored.',
  'Email, client letters and invoice delivery. Nothing leaves this browser.',
  'Prices. They are placeholders, and no tax is worked out.',
  'Times. A demo clock moves six minutes with each action, so every run gives the same dates.',
];

export default function DemoGuidePage() {
  const { start } = useScenario();
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' });
  }, [hash]);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Demo guide' }]}
        title="Demo guide"
        description="Guided scenarios, what is simulated, and the decisions that Raglan still has to make."
      />
      <Section title="Guided scenarios" description="Starting one resets the demo data." flush>
        <ul className="divide-y divide-slate-200">
          {SCENARIOS.map((scenario) => (
            <li key={scenario.id} className="px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-64">
                  <h3 className="font-bold">{scenario.title}</h3>
                  <p className="text-sm text-slate-600">{scenario.summary}</p>
                </div>
                <Button size="sm" onClick={() => void start(scenario)} aria-label={`Start scenario: ${scenario.title}`}>
                  Start
                </Button>
              </div>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
                {scenario.steps.map((step) => (
                  <li key={step.action}>
                    <strong>{ROLE_BY_CODE[step.role].label}:</strong> {step.action}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="The nine order statuses" description="Lines under a status, such as “On hold”, describe progress. They are not extra statuses.">
          <ol className="flex flex-wrap gap-2">
            {ORDER_STATUSES.map((status) => (
              <li key={status}>
                <StatusBadge status={status} />
              </li>
            ))}
          </ol>
        </Section>
        <Section title="What is simulated">
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {SIMULATED.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Section>
      </div>
      <Section
        title={`Decisions for Raglan (${DECISIONS.length})`}
        description="What the prototype does meanwhile is a stand-in, not a rule. The owners are the ones the architecture document proposes, except for OD-24 and OD-25."
        flush
      >
        <ul className="divide-y divide-slate-200">
          {DECISIONS.map((decision) => (
            <li key={decision.id} id={decision.id} className="grid gap-x-6 gap-y-1 px-4 py-3.5 text-sm target:bg-brand-soft sm:px-5 md:grid-cols-[10rem_1fr_1fr]">
              <div>
                <h3 className="font-bold">{decision.topic}</h3>
                <p className="text-xs text-slate-600">{decision.id}</p>
              </div>
              <div>
                <p>{decision.question}</p>
                <p className="mt-0.5 text-xs text-slate-600">Proposed owner: {decision.owner}</p>
              </div>
              <p className="text-slate-700">
                <span className="text-xs text-slate-600">In this prototype: </span>
                {decision.prototypeDefault}
              </p>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
