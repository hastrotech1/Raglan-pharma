import type { ComponentProps } from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';

export const Tabs = TabsPrimitive.Root;

export function TabsList(props: ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200" {...props} />;
}

export function TabsTrigger(props: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className="-mb-px min-h-11 cursor-pointer whitespace-nowrap border-b-2 border-transparent px-3 text-sm font-semibold text-slate-600 transition-colors hover:text-ink focus-visible:-outline-offset-2 data-[state=active]:border-brand data-[state=active]:text-brand-dark sm:px-4"
      {...props}
    />
  );
}

export function TabsPanel(props: ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className="space-y-6" {...props} />;
}
