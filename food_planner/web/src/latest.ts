// State that both a tap and a background read write to. The reading takes a
// while, and what it brings is as old as its start: if something was written
// meanwhile, or a later read was faster, it is thrown away.
import { useRef, useState } from "react";

export interface Latest<T> {
  value: T;
  /** The answer of a write, which is always newer than what is shown. */
  set: (value: T) => void;
  /**
   * Call when a read starts; what it returns takes the result and says whether
   * it was still wanted.
   */
  reading: () => (value: T) => boolean;
}

export function useLatest<T>(initial: T): Latest<T> {
  const [value, setValue] = useState(initial);
  const writes = useRef(0);
  const reads = useRef({ started: 0, shown: 0 });
  return {
    value,
    set: (next) => {
      writes.current += 1;
      setValue(next);
    },
    reading: () => {
      const at = writes.current;
      const read = ++reads.current.started;
      return (next) => {
        if (writes.current !== at || read < reads.current.shown) return false;
        reads.current.shown = read;
        setValue(next);
        return true;
      };
    },
  };
}
