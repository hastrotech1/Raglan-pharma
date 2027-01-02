import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogContent } from '@/src/components/ui/Dialog';

interface UnsavedChanges {
  setDirty: (dirty: boolean) => void;
  /** For leaving without a change of address, such as switching user. True means go ahead. */
  confirmLeave: () => Promise<boolean>;
}

const Context = createContext<UnsavedChanges | null>(null);

/** Asks before anything discards a half-finished form: links, the Back button, or closing the tab. */
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const dirty = useRef(false);
  const answer = useRef<((leave: boolean) => void) | null>(null);
  const [asking, setAsking] = useState(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty.current && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const setDirty = useCallback((next: boolean) => {
    dirty.current = next;
  }, []);
  const confirmLeave = useCallback(() => {
    if (!dirty.current) return Promise.resolve(true);
    setAsking(true);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
  }, []);

  function decide(leave: boolean) {
    if (leave) dirty.current = false;
    answer.current?.(leave);
    answer.current = null;
    setAsking(false);
    if (blocker.state === 'blocked') {
      if (leave) blocker.proceed();
      else blocker.reset();
    }
  }

  const value = useMemo(() => ({ setDirty, confirmLeave }), [setDirty, confirmLeave]);
  return (
    <Context.Provider value={value}>
      {children}
      <Dialog open={asking || blocker.state === 'blocked'} onOpenChange={(open) => !open && decide(false)}>
        <DialogContent title="Leave without saving?" description="What you have entered on this page will be lost.">
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => decide(false)}>
              Keep editing
            </Button>
            <Button variant="destructive" onClick={() => decide(true)}>
              Leave without saving
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Context.Provider>
  );
}

export function useUnsavedChanges(): UnsavedChanges {
  const value = useContext(Context);
  if (!value) throw new Error('useUnsavedChanges must be used inside UnsavedChangesProvider.');
  return value;
}
