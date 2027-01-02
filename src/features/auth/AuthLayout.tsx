import type { ReactNode } from 'react';
import { Building2 } from 'lucide-react';

const COMPANY_LINE = 'Raglan Pharmaceuticals Ltd · UK Wholesale Distribution';

function Logo() {
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand shadow-sm">
      <Building2 className="h-6 w-6 text-white" aria-hidden="true" />
    </span>
  );
}

/** The page around signing in and resetting a password. */
export function AuthLayout({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-white text-ink lg:grid-cols-2">
      <main className="flex min-h-screen flex-col justify-between">
        <div className="flex flex-col items-center px-6 pt-8 pb-4 text-center lg:hidden">
          <Logo />
          <p className="mt-3 text-lg font-bold tracking-tight">Raglan Pharmaceuticals</p>
          <p className="mt-1 text-xs font-semibold text-brand">Order Management System</p>
        </div>

        <div className="flex flex-1 flex-col justify-center px-6 py-6 sm:px-10 lg:px-16">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-6 hidden items-center gap-3 lg:flex">
              <Logo />
              <div>
                <p className="text-sm font-bold tracking-tight">Raglan Pharmaceuticals</p>
                <p className="text-xs font-semibold text-brand">Order Management System</p>
              </div>
            </div>

            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            <p className="mt-1.5 text-sm text-slate-600">{intro}</p>

            <div className="mt-6 space-y-5">
              {children}
            </div>
          </div>
        </div>

        <p className="mt-6 rounded-t-[15px] bg-brand px-6 py-6 text-center text-xs text-white lg:hidden">{COMPANY_LINE}</p>
      </main>

      <aside
        aria-label="About this system"
        className="on-brand hidden flex-col justify-between bg-brand p-12 text-white lg:sticky lg:top-0 lg:flex lg:h-screen xl:p-16"
      >
        <div>
          <p className="text-2xl leading-tight font-bold tracking-tight">
            Raglan
            <br />
            Pharmaceuticals
          </p>
          <p className="mt-1.5 text-sm font-semibold text-emerald-50">Order Management System</p>
        </div>
        <div className="max-w-lg">
          <h2 className="text-3xl leading-snug font-bold tracking-tight">Wholesale Pharmaceutical Order Operations</h2>
          <p className="mt-4 text-emerald-50">
            Centralised portal for field order capture, credit underwriting, warehouse verification, dispatch release, and sales ledger invoicing.
          </p>
        </div>
        <p className="text-xs text-emerald-50">{COMPANY_LINE}</p>
      </aside>
    </div>
  );
}
