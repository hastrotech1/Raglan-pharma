import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDemoSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/components/feedback/Toasts';
import { readStored, writeStored } from '@/src/lib/storage';
import { errorMessage } from '@/src/services/errors';
import { SCENARIOS, type Scenario, type ScenarioStep } from '@/src/mock/scenarios';

const KEY = 'raglan-oms-demo-scenario';

interface Progress {
  scenarioId: string;
  stepIndex: number;
}

interface ScenarioValue {
  scenario: Scenario | null;
  step: ScenarioStep | null;
  stepIndex: number;
  start: (scenario: Scenario) => Promise<void>;
  goToStep: (index: number) => Promise<void>;
  leave: () => void;
}

const ScenarioContext = createContext<ScenarioValue | null>(null);

/** Guided demonstrations. Each step switches role and opens the page where the step happens. */
export function ScenarioProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { switchRole, resetDemoData } = useDemoSession();
  const { pushToast } = useToast();
  const [progress, setProgress] = useState<Progress | null>(() => readStored<Progress | null>(KEY, null));

  const save = useCallback((next: Progress | null) => {
    setProgress(next);
    writeStored(KEY, next);
  }, []);

  const open = useCallback(
    async (scenario: Scenario, stepIndex: number) => {
      const step = scenario.steps[stepIndex];
      if (!step) return;
      try {
        await switchRole(step.role);
        save({ scenarioId: scenario.id, stepIndex });
        navigate(step.path);
      } catch (error) {
        pushToast({ tone: 'danger', title: 'Could not open this step', description: errorMessage(error) });
      }
    },
    [navigate, pushToast, save, switchRole],
  );

  const leave = useCallback(() => save(null), [save]);

  const scenario = SCENARIOS.find((s) => s.id === progress?.scenarioId) ?? null;
  const stepIndex = progress?.stepIndex ?? 0;

  const value = useMemo<ScenarioValue>(
    () => ({
      scenario,
      step: scenario?.steps[stepIndex] ?? null,
      stepIndex,
      start: async (next) => {
        await resetDemoData();
        await open(next, 0);
      },
      goToStep: async (index) => {
        if (scenario) await open(scenario, index);
      },
      leave,
    }),
    [leave, open, resetDemoData, scenario, stepIndex],
  );
  return <ScenarioContext.Provider value={value}>{children}</ScenarioContext.Provider>;
}

export function useScenario(): ScenarioValue {
  const value = useContext(ScenarioContext);
  if (!value) throw new Error('useScenario must be used inside ScenarioProvider.');
  return value;
}
