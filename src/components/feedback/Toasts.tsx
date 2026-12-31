import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';

interface Toast {
  id: number;
  tone: 'success' | 'danger';
  title: string;
  description?: string;
}

const ToastContext = createContext<{ pushToast: (toast: Omit<Toast, 'id'>) => void } | null>(null);
const VISIBLE_MS = 7000;

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider.');
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const pushToast = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = nextId.current++;
      setToasts((all) => [...all.slice(-2), { ...toast, id }]);
      // Errors stay until dismissed, so nobody misses one.
      if (toast.tone === 'success') setTimeout(() => dismiss(id), VISIBLE_MS);
    },
    [dismiss],
  );
  const value = useMemo(() => ({ pushToast }), [pushToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex flex-col gap-2 no-print sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96">
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const Icon = toast.tone === 'success' ? CheckCircle2 : AlertTriangle;
            return (
              <m.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-auto flex items-start gap-3 rounded-lg border border-slate-300 bg-white p-3.5 shadow-md"
              >
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${toast.tone === 'success' ? 'text-brand' : 'text-danger'}`} aria-hidden="true" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-bold text-ink">{toast.title}</p>
                  {toast.description && <p className="mt-0.5 text-slate-600">{toast.description}</p>}
                </div>
                <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss message" className="-m-1 rounded p-1.5 text-slate-600 hover:bg-slate-100">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </m.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
