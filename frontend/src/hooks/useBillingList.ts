import { useEffect, useState } from 'react';

export function useBillingList<Query, Result>(
  load: (query: Query, signal: AbortSignal) => Promise<Result>,
  query: Query,
) {
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadFailed(false);
    const timer = window.setTimeout(async () => {
      try {
        const page = await load(query, controller.signal);
        if (!controller.signal.aborted) setResult(page);
      } catch {
        if (!controller.signal.aborted) setLoadFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [load, query, requestVersion]);

  return { result, loading, loadFailed, reload: () => setRequestVersion((version) => version + 1) };
}
