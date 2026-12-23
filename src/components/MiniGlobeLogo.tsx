import React, { useRef, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';

export const MiniGlobeLogo: React.FC = () => {
  return (
    <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#0a0a12] border border-white/10 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
      <Canvas camera={{ position: [0, 0, 2.5] }}>
        <ambientLight intensity={2} />
        <pointLight position={[5, 5, 5]} intensity={1} />
        <Suspense fallback={null}>
          <GlobeMesh />
        </Suspense>
      </Canvas>
    </div>
  );
};

const GlobeMesh: React.FC = () => {
  const meshRef = useRef<THREE.Mesh>(null);
  const texture = useTexture('https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_atmos_2048.jpg');

  return (
    <group>
      <mesh ref={meshRef}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshStandardMaterial map={texture} />
      </mesh>
      {/* Atmosphere glow */}
      <mesh scale={[1.1, 1.1, 1.1]}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshBasicMaterial color="#10b981" transparent opacity={0.1} side={THREE.BackSide} />
      </mesh>
    </group>
  );
};
