import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { m } from 'motion/react';
import { ErrorBoundary } from '@/src/components/feedback/ErrorBoundary';
import { DemoBar } from '@/src/components/navigation/DemoBar';
import { ScenarioBar } from '@/src/components/navigation/ScenarioBar';
import { DesktopSidebar, MobileSidebar } from '@/src/components/navigation/Sidebar';
import { TopBar } from '@/src/components/navigation/TopBar';
import { PageSkeleton } from '@/src/components/ui/Skeleton';

export function AppShell() {
  const { pathname } = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);

  // A new page starts at the top, and keyboard and screen-reader users start at its content.
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    setMobileNavOpen(false);
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink"
      >
        Skip to main content
      </a>
      <DesktopSidebar />
      <MobileSidebar open={mobileNavOpen} onOpenChange={setMobileNavOpen} />
      <div className="flex min-w-0 flex-1 flex-col">
        <DemoBar />
        <TopBar onOpenNavigation={() => setMobileNavOpen(true)} />
        <ScenarioBar />
        <main id="main-content" ref={mainRef} tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <m.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
                <Outlet />
              </m.div>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
