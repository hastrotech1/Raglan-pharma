import { AnimatePresence, m } from 'motion/react';
import { X } from 'lucide-react';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useScenario } from '@/src/app/providers/ScenarioContext';
import { Button } from '@/src/components/ui/Button';

/** The current step of a guided scenario, with the buttons that move between people. */
export function ScenarioBar() {
  const { scenario, step, stepIndex, goToStep, leave } = useScenario();
  return (
    <AnimatePresence initial={false}>
      {scenario && step && (
        <m.div
          role="region"
          aria-label="Guided scenario"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className="overflow-hidden border-b border-green-300 bg-brand-soft no-print"
        >
          <div className="flex flex-col gap-3 px-4 py-3 sm:px-6 md:flex-row md:items-center lg:px-8">
            <div aria-live="polite" className="min-w-0 flex-1 text-sm">
              <p className="text-xs text-brand-deep">
                {scenario.title}, step {stepIndex + 1} of {scenario.steps.length}, as <strong>{ROLE_BY_CODE[step.role].label}</strong>
              </p>
              <p className="mt-0.5 font-bold text-ink">{step.action}</p>
              <p className="text-slate-700">{step.outcome}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="secondary" size="sm" disabled={stepIndex === 0} onClick={() => void goToStep(stepIndex - 1)}>
                Back
              </Button>
              {stepIndex < scenario.steps.length - 1 ? (
                <Button size="sm" onClick={() => void goToStep(stepIndex + 1)}>
                  Next: {ROLE_BY_CODE[scenario.steps[stepIndex + 1].role].shortLabel}
                </Button>
              ) : (
                <Button size="sm" onClick={leave}>
                  Finish
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={leave} aria-label="Leave scenario">
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
