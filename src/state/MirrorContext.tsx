import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

interface MirrorContextValue {
  values: Record<string, unknown>;
  scaleFactor: number;
  viewportSize: { width: number; height: number } | null;
  isRemoteMirror: boolean;
  readOnly: boolean;
  setValue: <T>(key: string, updater: T | ((prev: T) => T), initial: T) => void;
}

const MirrorContext = createContext<MirrorContextValue | null>(null);

interface MirrorProviderProps {
  children: ReactNode;
  scaleFactor?: number;
  viewportSize?: { width: number; height: number } | null;
  isRemoteMirror?: boolean;
  readOnly?: boolean;
  externalValues?: Record<string, unknown>;
  onValuesChange?: (nextValues: Record<string, unknown>) => void;
}

export function MirrorProvider({
  children,
  scaleFactor = 1,
  viewportSize = null,
  isRemoteMirror = false,
  readOnly = false,
  externalValues,
  onValuesChange,
}: MirrorProviderProps) {
  const [localValues, setLocalValues] = useState<Record<string, unknown>>({});
  const values = externalValues ?? localValues;
  const latestRef = useRef(values);
  latestRef.current = values;

  const onValuesChangeRef = useRef(onValuesChange);
  onValuesChangeRef.current = onValuesChange;

  const setValue = useCallback(
    <T,>(key: string, updater: T | ((prev: T) => T), initial: T) => {
      if (readOnly) return;
      const prevMap = latestRef.current;
      const currentVal =
        key in prevMap ? (prevMap[key] as T) : initial;
      const nextVal =
        typeof updater === 'function'
          ? (updater as (p: T) => T)(currentVal)
          : updater;
      if (Object.is(currentVal, nextVal) && key in prevMap) return;
      const nextMap = { ...prevMap, [key]: nextVal };
      latestRef.current = nextMap;
      if (externalValues === undefined) {
        setLocalValues(nextMap);
      }
      onValuesChangeRef.current?.(nextMap);
    },
    [readOnly, externalValues]
  );

  const ctx = useMemo<MirrorContextValue>(
    () => ({
      values,
      scaleFactor,
      viewportSize,
      isRemoteMirror,
      readOnly,
      setValue,
    }),
    [values, scaleFactor, viewportSize, isRemoteMirror, readOnly, setValue]
  );

  return (
    <MirrorContext.Provider value={ctx}>{children}</MirrorContext.Provider>
  );
}

/**
 * Drop-in replacement for useState inside MansionOS apps so their live internal
 * UI state mirrors 1:1 between the Chromebook and the Admin Live Screen viewer.
 */
export function useMirrorState<T>(
  key: string,
  initialValue: T | (() => T)
): [T, (updater: T | ((prev: T) => T)) => void] {
  const ctx = useContext(MirrorContext);
  const initialRef = useRef<{ value: T } | null>(null);
  if (initialRef.current === null) {
    initialRef.current = {
      value:
        typeof initialValue === 'function'
          ? (initialValue as () => T)()
          : initialValue,
    };
  }
  const initial = initialRef.current.value;
  const [fallbackState, setFallbackState] = useState<T>(initial);

  const setMirrored = useCallback(
    (updater: T | ((prev: T) => T)) => {
      if (!ctx) {
        setFallbackState(updater);
        return;
      }
      ctx.setValue<T>(key, updater, initial);
    },
    [ctx, key, initial]
  );

  if (!ctx) {
    return [fallbackState, setMirrored];
  }

  const value =
    key in ctx.values ? (ctx.values[key] as T) : initial;
  return [value, setMirrored];
}

export function useMirrorEnvironment() {
  const ctx = useContext(MirrorContext);
  return {
    scaleFactor: ctx?.scaleFactor ?? 1,
    viewportSize: ctx?.viewportSize ?? null,
    isRemoteMirror: ctx?.isRemoteMirror ?? false,
    readOnly: ctx?.readOnly ?? false,
  };
}
