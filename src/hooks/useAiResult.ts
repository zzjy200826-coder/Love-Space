import { useEffect, useState, type DependencyList } from "react";

export function useAiResult<T>(loader: () => Promise<T>, fallback: T, deps: DependencyList, delayMs = 250): T {
  const [result, setResult] = useState<T>(fallback);

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      loader()
        .then((next) => {
          if (alive) {
            setResult(next);
          }
        })
        .catch((error: unknown) => {
          console.warn("DeepSeek AI request failed", error);
          if (alive) {
            setResult(fallback);
          }
        });
    }, delayMs);

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return result;
}
