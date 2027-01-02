import { AnimatePresence, m } from 'motion/react';
import { X } from 'lucide-react';
import { useGuide } from '@/src/app/providers/GuideContext';
import { Button } from '@/src/components/ui/Button';

/** The current step of the open guide. */
export function GuideBar() {
  const { guide, step, stepIndex, goToStep, leave } = useGuide();
  return (
    <AnimatePresence initial={false}>
      {guide && step && (
        <m.div
          role="region"
          aria-label="Guide"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className="overflow-hidden border-b border-green-300 bg-brand-soft no-print"
        >
          <div className="flex flex-col gap-3 px-4 py-3 sm:px-6 md:flex-row md:items-center lg:px-8">
            <div aria-live="polite" className="min-w-0 flex-1 text-sm">
              <p className="text-xs text-brand-deep">
                {guide.title}, step {stepIndex + 1} of {guide.steps.length}
              </p>
              <p className="mt-0.5 font-bold text-ink">{step.action}</p>
              <p className="text-slate-700">{step.outcome}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {stepIndex > 0 && (
                <Button variant="secondary" size="sm" onClick={() => goToStep(stepIndex - 1)}>
                  Back
                </Button>
              )}
              {stepIndex < guide.steps.length - 1 ? (
                <Button size="sm" onClick={() => goToStep(stepIndex + 1)}>
                  Next step
                </Button>
              ) : (
                <Button size="sm" onClick={leave}>
                  Finish
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={leave} aria-label="Close guide">
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
