import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { DECISIONS } from '@/src/app/config/decisions';
import { useGuide } from '@/src/app/providers/GuideContext';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Section } from '@/src/components/layout/Section';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { Button } from '@/src/components/ui/Button';
import { ORDER_STATUSES } from '@/src/types/domain';

export default function GuidePage() {
  const { guides, start } = useGuide();
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' });
  }, [hash]);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Guide' }]}
        title="Guide"
        description="Guides for your role, what each order status means, and the decisions that Raglan still has to make."
      />
      <Section title="Guides for your role" flush>
        <ul className="divide-y divide-slate-200">
          {guides.map((guide) => (
            <li key={guide.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="font-bold">{guide.title}</h3>
                <p className="text-sm text-slate-600">{guide.summary}</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                  {guide.steps.map((step) => (
                    <li key={step.action}>{step.action}</li>
                  ))}
                </ol>
              </div>
              <Button size="sm" onClick={() => start(guide)} aria-label={`Start guide: ${guide.title}`}>
                Start
              </Button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="The nine order statuses" description="Lines under a status, such as “On hold”, describe progress. They are not extra statuses.">
        <ol className="flex flex-wrap gap-2">
          {ORDER_STATUSES.map((status) => (
            <li key={status}>
              <StatusBadge status={status} />
            </li>
          ))}
        </ol>
      </Section>
      <Section
        title={`Decisions for Raglan (${DECISIONS.length})`}
        description="What the system does meanwhile is a stand-in, not a rule. The owners are the ones the architecture document proposes, except for OD-24 and OD-25."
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
                <span className="text-xs text-slate-600">For now: </span>
                {decision.currentBehaviour}
              </p>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
