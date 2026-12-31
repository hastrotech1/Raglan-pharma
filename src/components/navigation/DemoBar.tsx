import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { BookOpen, ChevronDown, FlaskConical, RotateCcw } from 'lucide-react';
import { useScenario } from '@/src/app/providers/ScenarioContext';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/components/feedback/Toasts';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/src/components/ui/Menu';
import { sessionService } from '@/src/services';

/** Always on screen, so nobody can mistake the prototype for a working system. */
export function DemoBar() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { resetDemoData } = useSession();
  const { leave } = useScenario();
  const { pushToast } = useToast();
  const [outage, setOutage] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  async function changeOutage(on: boolean) {
    setOutage(on);
    await sessionService.setOutage(on);
    await queryClient.resetQueries({ predicate: (query) => query.queryKey[0] !== 'demo-users' });
  }

  async function reset() {
    await resetDemoData();
    leave();
    setOutage(false);
    setConfirmReset(false);
    navigate('/');
    pushToast({ tone: 'success', title: 'Demo data reset', description: 'Every record is back to its starting point.' });
  }

  return (
    <div role="region" aria-label="Demonstration" className="flex h-8 items-center justify-between gap-3 bg-ink px-3 text-xs text-white no-print sm:px-6 lg:px-8">
      <p className="flex min-w-0 items-center gap-2">
        <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">
          <strong>Demo mode.</strong> Mock data and simulated sign-in.
          <span className="hidden md:inline"> No order, decision, dispatch or invoice here is real.</span>
        </span>
      </p>
      {outage && <strong className="shrink-0 text-amber-300">Outage on</strong>}
      <Menu>
        <MenuTrigger className="flex h-8 shrink-0 cursor-pointer items-center gap-1 font-semibold underline-offset-2 hover:underline focus-visible:outline-white">
          Demo controls
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={() => navigate('/demo-guide')}>
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Guided scenarios
          </MenuItem>
          <MenuCheckboxItem checked={outage} onCheckedChange={(on) => void changeOutage(on)}>
            <span className="block">Simulate an outage</span>
            <span className="block text-xs text-slate-600">Shows the error screens</span>
          </MenuCheckboxItem>
          <MenuSeparator />
          <MenuItem onSelect={() => setConfirmReset(true)}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset demo data
          </MenuItem>
        </MenuContent>
      </Menu>
      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent title="Reset demo data?" description="Orders and changes made in this browser will be lost. This cannot be undone.">
          <div className="flex justify-end gap-3">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={() => void reset()}>
              Reset demo data
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
