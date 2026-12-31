import { useSearchParams } from 'react-router-dom';

/** Keeps the open tab in the address (?tab=...), so a link can open it. The first tab is the default. */
export function useTab<T extends string>(tabs: readonly [T, ...T[]]) {
  const [params, setParams] = useSearchParams();
  const value = tabs.find((tab) => tab === params.get('tab')) ?? tabs[0];
  const onValueChange = (tab: string) => setParams(tab === tabs[0] ? {} : { tab }, { replace: true });
  return { value, onValueChange };
}
