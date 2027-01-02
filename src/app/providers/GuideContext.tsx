import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { GUIDES, type Guide, type GuideStep } from '@/src/app/config/guides';
import { canOpen } from '@/src/app/config/navigation';
import { useOptionalSession } from '@/src/app/providers/SessionContext';
import { readStored, writeStored } from '@/src/lib/storage';

const KEY = 'raglan-oms-guide';

interface Progress {
  guideId: string;
  stepIndex: number;
}

interface GuideValue {
  /** The signed-in role's guides, without any that this person's permissions do not open. */
  guides: Guide[];
  guide: Guide | null;
  step: GuideStep | null;
  stepIndex: number;
  start: (guide: Guide) => void;
  goToStep: (index: number) => void;
  leave: () => void;
}

const GuideContext = createContext<GuideValue | null>(null);

/** Keeps the open guide and its step. A guide shows only to the role it belongs to. */
export function GuideProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { activeUser } = useOptionalSession();
  const [progress, setProgress] = useState<Progress | null>(() => readStored<Progress | null>(KEY, null, 'visit'));

  const save = useCallback((next: Progress | null) => {
    setProgress(next);
    writeStored(KEY, next, 'visit');
  }, []);

  const open = useCallback(
    (guide: Guide, stepIndex: number) => {
      const step = guide.steps[stepIndex];
      if (!step) return;
      save({ guideId: guide.id, stepIndex });
      navigate(step.path);
    },
    [navigate, save],
  );

  const leave = useCallback(() => save(null), [save]);

  const value = useMemo<GuideValue>(() => {
    const guides = activeUser ? GUIDES[activeUser.roles[0]].filter((g) => g.steps.every((s) => canOpen(activeUser, s.path))) : [];
    const guide = guides.find((g) => g.id === progress?.guideId) ?? null;
    const stepIndex = progress?.stepIndex ?? 0;
    return {
      guides,
      guide,
      step: guide?.steps[stepIndex] ?? null,
      stepIndex,
      start: (next) => open(next, 0),
      goToStep: (index) => guide && open(guide, index),
      leave,
    };
  }, [activeUser, leave, open, progress]);
  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}

export function useGuide(): GuideValue {
  const value = useContext(GuideContext);
  if (!value) throw new Error('useGuide must be used inside GuideProvider.');
  return value;
}
