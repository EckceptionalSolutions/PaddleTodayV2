import { useRef, useState } from 'react';

// Keep the in-flight guard alive across tab changes, even while the section is unmounted.
export function useSectionRetry(refetch: () => Promise<unknown>) {
  const inFlight = useRef(false);
  const [retrying, setRetrying] = useState(false);
  function retry() {
    if (inFlight.current) return;
    inFlight.current = true;
    setRetrying(true);
    void refetch().finally(() => {
      inFlight.current = false;
      setRetrying(false);
    });
  }
  return { retrying, retry };
}
