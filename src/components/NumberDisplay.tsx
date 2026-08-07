// NumberDisplay — small, animated numeric readout.
// Uses the formatNumber helper from utils/number.

import { useEffect, useState } from 'react';
import { formatNumber } from '../utils/number';

interface Props {
  value: number;
  /** Tailwind color class, e.g. 'text-quanta'. */
  className?: string;
  /** Show /s suffix. */
  rate?: boolean;
  /** Animate changes with a brief flash. */
  flash?: boolean;
}

export function NumberDisplay({ value, className = '', rate = false, flash = true }: Props) {
  const [pulse, setPulse] = useState(false);
  const [last, setLast] = useState(value);

  useEffect(() => {
    if (!flash) return;
    if (value !== last) {
      setPulse(true);
      const id = window.setTimeout(() => setPulse(false), 220);
      setLast(value);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [value, last, flash]);

  const text = rate ? formatNumber(value) + '/s' : formatNumber(value);
  return (
    <span
      className={`numeric tabular-nums transition-colors duration-200 ${className} ${
        pulse ? 'text-accent' : ''
      }`}
    >
      {text}
    </span>
  );
}
