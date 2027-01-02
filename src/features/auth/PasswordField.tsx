import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { FormField } from '@/src/components/forms/FormField';
import { Input } from '@/src/components/ui/FormControls';

/** A password box that can show what was typed. `input` takes the form library's register(). */
export function PasswordField({ label, error, hint, input }: { label: string; error?: string; hint?: string; input: InputHTMLAttributes<HTMLInputElement> }) {
  const [shown, setShown] = useState(false);
  return (
    <FormField label={label} error={error} hint={hint}>
      {(control) => (
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <Input {...control} type={shown ? 'text' : 'password'} autoComplete="off" className="pr-12 pl-9" {...input} />
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            className="absolute top-0 right-0 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:text-ink"
          >
            {shown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      )}
    </FormField>
  );
}
