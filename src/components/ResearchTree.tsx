// ResearchTree — three-branch research panel.
// The Automation branch is fully implemented; Physics/Exotics show stub
// nodes so the layout is exercised.

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
import { RESEARCH, RESEARCH_BY_BRANCH } from '../game/research';
import { useGame } from '../game/state';
import { formatNumber } from '../utils/number';
import type { ResearchBranch, SaveShape } from '../game/types';

const BRANCH_META: Record<ResearchBranch, { title: string; color: string; tagline: string }> = {
  automation: {
    title: 'Automation',
    color: '#7df9ff',
    tagline: 'Conveyors, AI, and self-replicating nanites.',
  },
  physics: {
    title: 'Physics',
    color: '#fbbf24',
    tagline: 'Relativistic coupling and exotic field theory.',
  },
  exotics: {
    title: 'Exotics',
    color: '#b388ff',
    tagline: 'Dark matter, wormholes, and beyond.',
  },
};

interface Props {
  onClose: () => void;
}

export function ResearchTree({ onClose }: Props) {
  return (
    <div className="panel flex h-full flex-col p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-lg tracking-widest text-accent">RESEARCH TREE</h2>
        <button className="btn" onClick={onClose}>Close (Esc)</button>
      </div>
      <p className="text-xs text-muted">
        Each node costs Quanta and may require prior nodes. Effects are permanent.
      </p>
      <div className="mt-3 flex-1 overflow-y-auto pr-1">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {(Object.keys(RESEARCH_BY_BRANCH) as ResearchBranch[]).map((branch) => (
            <BranchColumn key={branch} branch={branch} />
          ))}
        </div>
      </div>
    </div>
  );
}

function BranchColumn({ branch }: { branch: ResearchBranch }) {
  const meta = BRANCH_META[branch];
  const nodes = RESEARCH_BY_BRANCH[branch];
  return (
    <div className="rounded-md border border-border bg-bg/40 p-2">
      <div className="flex items-center justify-between">
        <div className="font-display text-sm" style={{ color: meta.color }}>
          {meta.title.toUpperCase()}
        </div>
      </div>
      <div className="mb-2 text-[10px] italic text-muted">{meta.tagline}</div>
      <div className="flex flex-col gap-2">
        {nodes.map((n) => (
          <ResearchNode key={n.id} nodeId={n.id} />
        ))}
      </div>
    </div>
  );
}

function ResearchNode({ nodeId }: { nodeId: string }) {
  const def = useMemo(() => RESEARCH.find((r) => r.id === nodeId)!, [nodeId]);
  const { purchased, resources } = useGame(
    useShallow((s: SaveShape) => ({ purchased: s.research.purchased, resources: s.resources })),
  );
  const buyResearch = useGame((s) => s.buyResearch);
  const isOwned = !!purchased[nodeId];
  const prereqMet = def.requires.every((r) => purchased[r]);
  const canAfford = resources.quanta >= def.cost;
  const interactive = !isOwned && prereqMet && canAfford;

  return (
    <motion.div
      whileHover={{ y: -1 }}
      className={`rounded-md border p-2 text-xs transition ${
        isOwned
          ? 'border-good/60 bg-good/5'
          : prereqMet
            ? 'border-border bg-panel2'
            : 'border-border/40 bg-bg/30 opacity-60'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="font-semibold text-text">T{def.tier} · {def.name}</div>
        <div className={`numeric text-[10px] ${isOwned ? 'text-good' : canAfford ? 'text-quanta' : 'text-bad'}`}>
          {isOwned ? '✓ Done' : formatNumber(def.cost)}
        </div>
      </div>
      <div className="mt-0.5 text-[10px] leading-snug text-muted">{def.description}</div>
      {def.requires.length > 0 && (
        <div className="mt-1 text-[9px] text-muted">
          Requires: {def.requires.map((r) => RESEARCH.find((x) => x.id === r)?.name).join(', ')}
        </div>
      )}
      <button
        className="btn btn-primary mt-1 w-full"
        disabled={!interactive}
        onClick={() => buyResearch(nodeId)}
      >
        {isOwned ? 'Researched' : prereqMet ? 'Research' : 'Locked'}
      </button>
    </motion.div>
  );
}
