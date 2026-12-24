'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

function readValue(key, fallback) {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored === null) return fallback;

    try {
      return JSON.parse(stored);
    } catch {
      return stored;
    }
  } catch {
    return fallback;
  }
}

function serialize(value) {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(initialValue);
  const valueRef = useRef(initialValue);

  useEffect(() => {
    const storedValue = readValue(key, initialValue);
    valueRef.current = storedValue;
    setValue(storedValue);
  }, [key, initialValue]);

  const updateValue = useCallback(
    nextValue => {
      const next = typeof nextValue === 'function' ? nextValue(valueRef.current) : nextValue;
      valueRef.current = next;
      setValue(next);
      try {
        window.localStorage.setItem(key, serialize(next));
      } catch {
        // Keep the in-memory preference when storage is unavailable.
      }
    },
    [key],
  );

  return [value, updateValue];
}
