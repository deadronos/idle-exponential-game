// Quantum Foundry — R3F factory scene.
//
// We use one InstancedMesh per building shape. Each instance's matrix is
// updated per-frame to (a) layout buildings in a grid, (b) pulse with the
// total production rate. The conveyor is a separate mesh whose texture
// offset animates faster as production scales.
//
// Targets 60fps with 1000+ buildings. All geometry is low-poly; no textures
// are used (materials are MeshStandardMaterial with emissive).

import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGame } from '../game/state';
import { useDerived } from '../hooks/useDerived';
import { BUILDINGS, BUILDING_ORDER } from '../game/buildings';
import { PLANETS } from '../game/planets';
import type { BuildingId } from '../game/types';

// --- Layout -------------------------------------------------------------------

const TILE = 1.4; // spacing per building
const COLS = 32; // grid width per shape
const MAX_PER_SHAPE = COLS * 32; // up to 1024 per shape

/** Deterministic grid index for a building id and ordinal. */
function gridPos(ordinal: number): { x: number; z: number } {
  const col = ordinal % COLS;
  const row = Math.floor(ordinal / COLS);
  const x = (col - COLS / 2 + 0.5) * TILE;
  const z = (row - COLS / 2 + 0.5) * TILE;
  return { x, z };
}

// --- Building mesh ------------------------------------------------------------

interface BuildingMeshProps {
  id: BuildingId;
  count: number;
  rate: number; // per-second production for this shape (drives pulse speed)
}

function BuildingMesh({ id, count, rate }: BuildingMeshProps) {
  const def = BUILDINGS[id];
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  // Per-instance "phase" so they don't all pulse in sync.
  const phases = useMemo(() => {
    const arr = new Float32Array(MAX_PER_SHAPE);
    for (let i = 0; i < MAX_PER_SHAPE; i++) arr[i] = (i * 1.7) % (Math.PI * 2);
    return arr;
  }, []);

  useEffect(() => {
    if (!ref.current) return;
    ref.current.count = count;
  }, [count]);

  useFrame((state) => {
    if (!ref.current) return;
    const mesh = ref.current;
    const t = state.clock.getElapsedTime();
    // Pulse frequency scales gently with rate. Even at 0 rate we still bob
    // a tiny amount so the scene doesn't look frozen.
    const pulse = 1 + Math.min(0.18, rate * 0.004);
    const speed = 1 + Math.min(2.5, Math.log10(1 + rate));
    for (let i = 0; i < count; i++) {
      const { x, z } = gridPos(i);
      const ph = phases[i] ?? 0;
      const bob = Math.sin(t * speed * 2 + ph) * 0.05;
      const scale = 1 + Math.sin(t * speed * 1.2 + ph) * 0.05;
      dummy.position.set(x, 0.5 + bob, z);
      dummy.scale.setScalar(scale * pulse);
      dummy.rotation.set(0, ph, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  const geom = useMemo(() => makeGeometry(def.shape), [def.shape]);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: new THREE.Color(def.color).multiplyScalar(0.35),
        metalness: 0.4,
        roughness: 0.35,
        flatShading: true,
      }),
    [def.color],
  );

  return (
    <instancedMesh
      ref={ref}
      args={[geom, mat, MAX_PER_SHAPE]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
}

function makeGeometry(shape: 'cube' | 'cylinder' | 'sphere' | 'tower'): THREE.BufferGeometry {
  switch (shape) {
    case 'cube':
      return new THREE.BoxGeometry(0.9, 0.9, 0.9);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.4, 0.5, 1.1, 8);
    case 'sphere':
      return new THREE.IcosahedronGeometry(0.55, 0);
    case 'tower':
      return new THREE.CylinderGeometry(0.18, 0.32, 1.6, 6);
  }
}

// --- Conveyor belt ------------------------------------------------------------

function Conveyor({ speed }: { speed: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.getElapsedTime();
    // We use a parent <group> for the moving stripes so the ref is a Group.
    const inner = ref.current;
    inner.position.z = ((t * speed) % 1.4) - 0.7;
  });

  return (
    <group position={[0, 0.02, 0]}>
      {/* belt body — static */}
      <mesh receiveShadow>
        <boxGeometry args={[50, 0.04, 1.4]} />
        <meshStandardMaterial color="#222a44" metalness={0.5} roughness={0.6} />
      </mesh>
      {/* moving stripes — animated group */}
      <group ref={ref}>
        {Array.from({ length: 12 }).map((_, i) => (
          <mesh key={i} position={[(i - 6) * 1.6, 0.045, 0]}>
            <boxGeometry args={[0.6, 0.02, 1.3]} />
            <meshStandardMaterial color="#7df9ff" emissive="#7df9ff" emissiveIntensity={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// --- Planet ground ------------------------------------------------------------

function PlanetGround({ accent }: { accent: string }) {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[40, 64]} />
        <meshStandardMaterial color="#1a2342" metalness={0.1} roughness={0.85} />
      </mesh>
      {/* accent ring */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.005}>
        <ringGeometry args={[8, 8.04, 64]} />
        <meshBasicMaterial color={accent} />
      </mesh>
    </group>
  );
}

// --- Scene root ---------------------------------------------------------------

interface SceneProps {
  hoveredId: BuildingId | null;
}

function Scene({ hoveredId }: SceneProps) {
  const buildings = useGame((s) => s.buildings);
  const planets = useGame((s) => s.planets);
  const { rates } = useDerived();
  const planet = PLANETS[planets.active];

  // The "belt speed" is a visual proxy for the per-second Quanta rate.
  const beltSpeed = useMemo(() => 1 + Math.min(8, Math.log10(1 + rates.quanta)), [rates.quanta]);

  return (
    <>
      <color attach="background" args={[planet.palette.sky]} />
      <fog attach="fog" args={[planet.palette.sky, 18, 50]} />

      <ambientLight intensity={0.55} />
      <directionalLight
        position={[10, 12, 6]}
        intensity={1.1}
        color="#ffffff"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <pointLight position={[-8, 4, -8]} intensity={0.7} color={planet.palette.accent} />

      <PlanetGround accent={planet.palette.accent} />

      {/* Central conveyor loop — purely visual, scales with production. */}
      <group position={[0, 0, -8]}>
        <Conveyor speed={beltSpeed} />
      </group>

      {BUILDING_ORDER.map((id) => {
        const count = Math.min(MAX_PER_SHAPE, buildings[id].owned);
        if (count === 0) return null;
        // Approximate per-shape rate (Quanta + Energy + Matter summed).
        const out = rates.quanta + rates.energy + rates.matter;
        const rate = hoveredId === id ? out * 1.5 : out * (count / Math.max(1, count));
        return <BuildingMesh key={id} id={id} count={count} rate={rate} />;
      })}

      <OrbitControls
        enableDamping
        dampingFactor={0.08}
        maxPolarAngle={Math.PI / 2.1}
        minDistance={6}
        maxDistance={30}
      />
    </>
  );
}

// --- Canvas wrapper -----------------------------------------------------------

export function FactoryScene({ hoveredId }: { hoveredId: BuildingId | null }) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [10, 9, 14], fov: 45, near: 0.1, far: 200 }}
    >
      <Scene hoveredId={hoveredId} />
    </Canvas>
  );
}
