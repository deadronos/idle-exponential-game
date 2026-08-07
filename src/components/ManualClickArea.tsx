// ManualClickArea — pure visual layer for floating "+X Quanta" texts.
//
// Click handling lives in App.tsx (on the section element) so the click is
// guaranteed to land on a stable DOM target regardless of any R3F stacking
// quirks. This component just receives click events via props and animates
// the floating numbers.

import { AnimatePresence, motion } from 'framer-motion';

export interface ClickFloater {
  id: number;
  x: number;
  y: number;
  text: string;
}

interface Props {
  floaters: ClickFloater[];
  onExpire: (id: number) => void;
  className?: string;
}

export function ManualClickArea({ floaters, onExpire, className = '' }: Props) {
  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <AnimatePresence>
        {floaters.map((f) => (
          <motion.div
            key={f.id}
            initial={{ opacity: 0, y: 0, scale: 0.85 }}
            animate={{ opacity: 1, y: -60, scale: 1.05 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
            className="float-text"
            style={{ left: f.x, top: f.y }}
            onAnimationComplete={() => onExpire(f.id)}
          >
            {f.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
