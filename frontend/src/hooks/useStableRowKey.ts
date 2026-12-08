import { useCallback, useRef } from 'react';

export function useStableRowKey() {
  const keys = useRef(new WeakMap<object, number>());
  const nextKey = useRef(0);

  return useCallback((row: object) => {
    const existingKey = keys.current.get(row);
    if (existingKey !== undefined) return existingKey;

    const key = nextKey.current;
    nextKey.current += 1;
    keys.current.set(row, key);
    return key;
  }, []);
}
