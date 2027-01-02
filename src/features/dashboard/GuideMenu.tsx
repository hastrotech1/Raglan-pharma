import { useNavigate } from 'react-router-dom';
import { BookOpen, ChevronDown } from 'lucide-react';
import { useGuide } from '@/src/app/providers/GuideContext';
import { Button } from '@/src/components/ui/Button';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/src/components/ui/Menu';

/** The signed-in role's own guides, one click from its dashboard. */
export function GuideMenu() {
  const navigate = useNavigate();
  const { guides, start } = useGuide();
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="secondary" size="lg">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          My guide
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </Button>
      </MenuTrigger>
      <MenuContent>
        <MenuLabel>Choose a task to be shown each step.</MenuLabel>
        {guides.map((guide) => (
          <MenuItem key={guide.id} onSelect={() => start(guide)}>
            <span>
              <span className="block font-semibold">{guide.title}</span>
              <span className="block text-xs text-slate-600">{guide.summary}</span>
            </span>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem onSelect={() => navigate('/guide')}>Statuses and open decisions</MenuItem>
      </MenuContent>
    </Menu>
  );
}
