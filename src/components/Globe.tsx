import React, { useRef, useMemo, useState, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { Stars, Html, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { HistoricalMarker } from '../services/historyService';
import { getCountryDisplayName, LanguageCode, UI_TRANSLATIONS } from '../utils/countryNames';

interface GlobeProps {
  onCountryClick: (country: string | null) => void;
  selectedCountry: string | null;
  targetCoords?: { lat: number; lng: number } | null;
  isSimulating?: boolean;
  markers?: HistoricalMarker[];
  language: LanguageCode;
}

const UP_VECTOR = new THREE.Vector3(0, 1, 0);
const _targetCamVec = new THREE.Vector3();

// Convert lat/lon to 3D position on sphere surface
const getCoords = (lat: number, lng: number, r: number): [number, number, number] => {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return [
    -(r * Math.sin(phi) * Math.cos(theta)),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  ];
};

// Point in Polygon check
const isPointInPolygon = (point: [number, number], polygon: any) => {
  if (!polygon || !polygon.length) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0], yi = polygon[i][1];
    const xj = polygon[j][0], yj = polygon[j][1];
    const intersect = ((yi > point[1]) !== (yj > point[1])) &&
      (point[0] < (xj - xi) * (point[1] - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
};

interface MarkerMeta {
  colorClass: string;
  swatchColor: string;
  labelKey: 'markerFigure' | 'markerArchitecture' | 'markerObject';
}

const MARKER_META: Record<HistoricalMarker['type'], MarkerMeta> = {
  figure: {
    colorClass: 'text-amber-400',
    swatchColor: '#f59e0b',
    labelKey: 'markerFigure',
  },
  architecture: {
    colorClass: 'text-emerald-400',
    swatchColor: '#10b981',
    labelKey: 'markerArchitecture',
  },
  object: {
    colorClass: 'text-sky-400',
    swatchColor: '#38bdf8',
    labelKey: 'markerObject',
  },
};

interface SharedMarkerAssets {
  hitSphere: THREE.SphereGeometry;
  hitMat: THREE.MeshBasicMaterial;
  baseRing: THREE.TorusGeometry;
  pedestalMat: THREE.MeshStandardMaterial;
  // Figure parts
  figBase: THREE.CylinderGeometry;
  figTorso: THREE.CylinderGeometry;
  figCollar: THREE.TorusGeometry;
  figHead: THREE.SphereGeometry;
  figMat: THREE.MeshStandardMaterial;
  figRingMat: THREE.MeshBasicMaterial;
  // Architecture parts
  archPlinth: THREE.BoxGeometry;
  archBody: THREE.BoxGeometry;
  archCornice: THREE.BoxGeometry;
  archRoof: THREE.ConeGeometry;
  archMat: THREE.MeshStandardMaterial;
  archStoneMat: THREE.MeshStandardMaterial;
  archRingMat: THREE.MeshBasicMaterial;
  // Object parts
  objBase: THREE.CylinderGeometry;
  objStem: THREE.CylinderGeometry;
  objRelic: THREE.OctahedronGeometry;
  objOrbit: THREE.TorusGeometry;
  objMat: THREE.MeshStandardMaterial;
  objMetalMat: THREE.MeshStandardMaterial;
  objRingMat: THREE.MeshBasicMaterial;
}

function createSharedMarkerAssets(): SharedMarkerAssets {
  return {
    hitSphere: new THREE.SphereGeometry(0.14, 12, 12),
    hitMat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    baseRing: new THREE.TorusGeometry(0.068, 0.008, 8, 28),
    pedestalMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72, metalness: 0.25 }),

    // Figure: sculpted bust/statue silhouette (amber gold)
    figBase: new THREE.CylinderGeometry(0.044, 0.052, 0.024, 16),
    figTorso: new THREE.CylinderGeometry(0.03, 0.022, 0.088, 12),
    figCollar: new THREE.TorusGeometry(0.028, 0.007, 8, 16),
    figHead: new THREE.SphereGeometry(0.028, 16, 16),
    figMat: new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.65,
    }),
    figRingMat: new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.7 }),

    // Architecture: multi-tiered temple/monument (emerald teal)
    archPlinth: new THREE.BoxGeometry(0.095, 0.02, 0.095),
    archBody: new THREE.BoxGeometry(0.072, 0.065, 0.072),
    archCornice: new THREE.BoxGeometry(0.086, 0.012, 0.086),
    archRoof: new THREE.ConeGeometry(0.064, 0.058, 4),
    archMat: new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#059669',
      emissiveIntensity: 0.42,
      roughness: 0.3,
      metalness: 0.55,
    }),
    archStoneMat: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75, metalness: 0.12 }),
    archRingMat: new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.7 }),

    // Object: artifact crystal on stand with orbital ring (sky sapphire)
    objBase: new THREE.CylinderGeometry(0.04, 0.048, 0.022, 16),
    objStem: new THREE.CylinderGeometry(0.009, 0.013, 0.046, 10),
    objRelic: new THREE.OctahedronGeometry(0.044, 0),
    objOrbit: new THREE.TorusGeometry(0.062, 0.006, 8, 28),
    objMat: new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.5,
      roughness: 0.2,
      metalness: 0.72,
    }),
    objMetalMat: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.32, metalness: 0.85 }),
    objRingMat: new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.7 }),
  };
}

function disposeSharedMarkerAssets(assets: SharedMarkerAssets) {
  Object.values(assets).forEach((resource) => {
    if (resource && typeof resource.dispose === 'function') {
      resource.dispose();
    }
  });
}

interface EventMarker3DProps {
  marker: HistoricalMarker;
  radius: number;
  assets: SharedMarkerAssets;
  language: LanguageCode;
  isHovered: boolean;
  onHoverChange: (hovered: boolean) => void;
}

const EventMarker3D: React.FC<EventMarker3DProps> = ({
  marker,
  radius,
  assets,
  language,
  isHovered,
  onHoverChange,
}) => {
  const scaleGroupRef = useRef<THREE.Group>(null);
  const relicRef = useRef<THREE.Mesh>(null);
  const orbitRef = useRef<THREE.Mesh>(null);

  const { position, quaternion } = useMemo(() => {
    const posArr = getCoords(marker.lat, marker.lng, radius + 0.012);
    const posVec = new THREE.Vector3(...posArr);
    const normal = posVec.clone().normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(UP_VECTOR, normal);
    return { position: posArr, quaternion: quat };
  }, [marker.lat, marker.lng, radius]);

  useFrame((_, delta) => {
    if (scaleGroupRef.current) {
      const targetScale = isHovered ? 1.38 : 1.0;
      const next = THREE.MathUtils.damp(scaleGroupRef.current.scale.x, targetScale, 12, delta);
      scaleGroupRef.current.scale.setScalar(next);
    }
    if (marker.type === 'object' && relicRef.current) {
      relicRef.current.rotation.y += delta * (isHovered ? 1.8 : 0.7);
    }
    if (marker.type === 'object' && orbitRef.current) {
      orbitRef.current.rotation.z += delta * 0.55;
    }
  });

  const meta = MARKER_META[marker.type] || MARKER_META.object;
  const t = UI_TRANSLATIONS[language];

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHoverChange(true);
    document.body.style.cursor = 'pointer';
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHoverChange(false);
    document.body.style.cursor = 'default';
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
  };

  return (
    <group position={position} quaternion={quaternion}>
      <group ref={scaleGroupRef}>
        {/* Ground anchor ring flush on globe surface */}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} geometry={assets.baseRing}>
          <primitive
            object={
              marker.type === 'figure'
                ? assets.figRingMat
                : marker.type === 'architecture'
                  ? assets.archRingMat
                  : assets.objRingMat
            }
            attach="material"
          />
        </mesh>

        {/* Figure: composite pedestal + bust/statue */}
        {marker.type === 'figure' && (
          <group>
            <mesh position={[0, 0.012, 0]} geometry={assets.figBase} material={assets.pedestalMat} />
            <mesh position={[0, 0.068, 0]} geometry={assets.figTorso} material={assets.figMat} />
            <mesh position={[0, 0.114, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={assets.figCollar} material={assets.objMetalMat} />
            <mesh position={[0, 0.148, 0]} geometry={assets.figHead} material={assets.figMat} />
          </group>
        )}

        {/* Architecture: stepped plinth + body + cornice + pyramid spire */}
        {marker.type === 'architecture' && (
          <group>
            <mesh position={[0, 0.01, 0]} geometry={assets.archPlinth} material={assets.archStoneMat} />
            <mesh position={[0, 0.052, 0]} geometry={assets.archBody} material={assets.archMat} />
            <mesh position={[0, 0.09, 0]} geometry={assets.archCornice} material={assets.archStoneMat} />
            <mesh position={[0, 0.125, 0]} rotation={[0, Math.PI / 4, 0]} geometry={assets.archRoof} material={assets.archMat} />
          </group>
        )}

        {/* Object: pedestal + stem + floating octahedron + orbital ring */}
        {marker.type === 'object' && (
          <group>
            <mesh position={[0, 0.011, 0]} geometry={assets.objBase} material={assets.pedestalMat} />
            <mesh position={[0, 0.045, 0]} geometry={assets.objStem} material={assets.objMetalMat} />
            <mesh ref={relicRef} position={[0, 0.112, 0]} rotation={[0.35, 0, 0.2]} geometry={assets.objRelic} material={assets.objMat} />
            <mesh ref={orbitRef} position={[0, 0.112, 0]} rotation={[Math.PI / 3, 0.4, 0]} geometry={assets.objOrbit} material={assets.objMetalMat} />
          </group>
        )}

        {/* Simplified transparent hitbox for effortless hovering */}
        <mesh
          position={[0, 0.09, 0]}
          geometry={assets.hitSphere}
          material={assets.hitMat}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
        />

        {/* Hover Tooltip */}
        {isHovered && (
          <Html
            position={[0, 0.24, 0]}
            center
            zIndexRange={[100, 0]}
            style={{ pointerEvents: 'none' }}
          >
            <div className="w-60 rounded-xl bg-[#0b0d17]/95 border border-white/15 px-3.5 py-2.5 shadow-2xl text-left">
              <div className="flex items-center gap-1.5 mb-1">
                <span
                  className="inline-block w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: meta.swatchColor }}
                />
                <span className={`text-[10px] font-semibold tracking-wide uppercase ${meta.colorClass}`}>
                  {t[meta.labelKey]}
                </span>
              </div>
              <div className="text-xs font-bold text-white leading-snug mb-1">
                {marker.title}
              </div>
              {marker.description && (
                <div className="text-[11px] text-white/70 leading-relaxed line-clamp-3">
                  {marker.description}
                </div>
              )}
            </div>
          </Html>
        )}
      </group>
    </group>
  );
};

export const Globe: React.FC<GlobeProps> = ({
  onCountryClick,
  selectedCountry,
  isSimulating,
  markers = [],
  language,
}) => {
  const globeRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const [geoData, setGeoData] = useState<any>(null);
  const [clickMarker, setClickMarker] = useState<[number, number, number] | null>(null);
  const [mouseDownPos, setMouseDownPos] = useState({ x: 0, y: 0 });
  const [hoveredMarkerIdx, setHoveredMarkerIdx] = useState<number | null>(null);

  const radius = 2.5;

  // Shared 3D geometries & materials for historical markers
  const markerAssets = useMemo(() => createSharedMarkerAssets(), []);
  useEffect(() => {
    return () => {
      disposeSharedMarkerAssets(markerAssets);
    };
  }, [markerAssets]);

  // Reset hover if markers list changes
  useEffect(() => {
    setHoveredMarkerIdx(null);
  }, [markers]);

  // Load GeoJSON
  useEffect(() => {
    fetch('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.features) {
          setGeoData(data);
        } else {
          console.error('Invalid GeoJSON data', data);
        }
      })
      .catch((err) => console.error('Failed to load GeoJSON', err));
  }, []);

  // Build country border geometries with proper disposal
  const borderGeometries = useMemo(() => {
    if (!geoData) return [];

    const items: { key: string; geometry: THREE.BufferGeometry; isSelected: boolean }[] = [];

    geoData.features.forEach((feature: any) => {
      const { geometry, properties } = feature;
      const englishName = properties.NAME || properties.name || properties.ADMIN;
      const name = getCountryDisplayName(englishName, language);
      const isSelected = selectedCountry === name;

      const coordinates = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;

      coordinates.forEach((multiPolygon: any, partIdx: number) => {
        if (!Array.isArray(multiPolygon)) return;
        multiPolygon.forEach((ring: any, ringIdx: number) => {
          if (!Array.isArray(ring)) return;
          const borderPoints: THREE.Vector3[] = [];
          for (let i = 0; i < ring.length - 1; i++) {
            const p1 = getCoords(ring[i][1], ring[i][0], radius + 0.01);
            const p2 = getCoords(ring[i + 1][1], ring[i + 1][0], radius + 0.01);
            borderPoints.push(new THREE.Vector3(...p1), new THREE.Vector3(...p2));
          }

          const borderGeom = new THREE.BufferGeometry().setFromPoints(borderPoints);
          items.push({
            key: `${englishName}-border-${partIdx}-${ringIdx}`,
            geometry: borderGeom,
            isSelected,
          });
        });
      });
    });

    return items;
  }, [geoData, selectedCountry, language]);

  useEffect(() => {
    return () => {
      borderGeometries.forEach((item) => item.geometry.dispose());
    };
  }, [borderGeometries]);

  const handleInteraction = (e: ThreeEvent<PointerEvent>) => {
    const dist = Math.hypot(e.clientX - mouseDownPos.x, e.clientY - mouseDownPos.y);
    if (dist > 20) return;

    if (geoData && e.uv && globeRef.current) {
      const { uv, point } = e;
      const lon = uv.x * 360 - 180;
      const lat = uv.y * 180 - 90;

      const localPoint = point.clone().applyMatrix4(globeRef.current.matrixWorld.clone().invert());
      setClickMarker([localPoint.x, localPoint.y, localPoint.z]);

      const found = geoData.features.find((feature: any) => {
        const { geometry } = feature;
        const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
        return polygons.some((rings: any) => isPointInPolygon([lon, lat], rings[0]));
      });

      if (found) {
        const englishName = found.properties.NAME || found.properties.name || found.properties.ADMIN || found.properties.admin;
        onCountryClick(getCountryDisplayName(englishName, language));
      } else {
        let nearest: any = null;
        let minDist = Infinity;
        geoData.features.forEach((f: any) => {
          const labelLat = f.properties.LABEL_Y !== undefined ? f.properties.LABEL_Y : (f.properties.lat || 0);
          const labelLon = f.properties.LABEL_X !== undefined ? f.properties.LABEL_X : (f.properties.lon || 0);
          const d = Math.hypot(labelLat - lat, labelLon - lon);
          if (d < minDist) {
            minDist = d;
            nearest = f;
          }
        });

        if (nearest && minDist < 25) {
          const englishName = nearest.properties.NAME || nearest.properties.name || nearest.properties.ADMIN || nearest.properties.admin;
          onCountryClick(getCountryDisplayName(englishName, language));
        } else {
          onCountryClick(null);
        }
      }
    }
  };

  const selectedPos = useMemo(() => {
    if (!selectedCountry || !geoData) return null;
    const found = geoData.features.find((f: any) => {
      const englishName = f.properties.NAME || f.properties.name || f.properties.ADMIN;
      return getCountryDisplayName(englishName, language) === selectedCountry;
    });
    if (found) {
      const lat = found.properties.LABEL_Y !== undefined ? found.properties.LABEL_Y : 0;
      const lng = found.properties.LABEL_X !== undefined ? found.properties.LABEL_X : 0;
      if (lat === 0 && lng === 0) {
        const coords = found.geometry.type === 'Polygon'
          ? found.geometry.coordinates[0][0]
          : found.geometry.coordinates[0][0][0];
        return getCoords(coords[1], coords[0], radius);
      }
      return getCoords(lat, lng, radius);
    }
    return null;
  }, [selectedCountry, geoData, language]);

  useFrame(() => {
    if (globeRef.current && isSimulating && selectedPos) {
      _targetCamVec.fromArray(selectedPos).normalize().multiplyScalar(radius + 1.5);
      camera.position.lerp(_targetCamVec, 0.05);
      camera.lookAt(0, 0, 0);
    }
  });

  const politicalMap = useTexture('https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_atmos_2048.jpg');

  return (
    <>
      <Stars radius={100} depth={50} count={2000} factor={4} saturation={0} fade speed={0.5} />
      <hemisphereLight args={['#c7e0ff', '#1e293b', 1.1]} />
      <directionalLight position={[8, 6, 6]} intensity={2.2} color="#fff7e6" />
      <directionalLight position={[-6, -4, -6]} intensity={0.9} color="#93c5fd" />

      {!geoData && (
        <Html center>
          <div className="bg-black/80 px-4 py-2 rounded-lg border border-white/15 text-[11px] text-white/80 tracking-wide whitespace-nowrap">
            {UI_TRANSLATIONS[language].loadingMap}
          </div>
        </Html>
      )}

      <group>
        <mesh
          ref={globeRef}
          onPointerDown={(e) => {
            setMouseDownPos({ x: e.clientX, y: e.clientY });
          }}
          onPointerUp={handleInteraction}
          onPointerMove={() => {
            if (hoveredMarkerIdx === null) {
              document.body.style.cursor = 'pointer';
            }
          }}
          onPointerOut={() => {
            document.body.style.cursor = 'default';
          }}
        >
          <sphereGeometry args={[radius, 64, 64]} />
          <meshBasicMaterial map={politicalMap} />

          {borderGeometries.map((item) => (
            <lineSegments key={item.key} geometry={item.geometry}>
              <lineBasicMaterial
                color="#ffffff"
                opacity={item.isSelected ? 1 : 0.4}
                transparent
                linewidth={item.isSelected ? 2 : 1}
              />
            </lineSegments>
          ))}

          {clickMarker && (
            <mesh position={clickMarker}>
              <sphereGeometry args={[0.02, 16, 16]} />
              <meshBasicMaterial color="#00ffcc" />
            </mesh>
          )}

          {selectedCountry && selectedPos && (
            <group position={selectedPos}>
              <Html distanceFactor={10} style={{ pointerEvents: 'none' }}>
                <div className="px-3 py-1.5 rounded-lg border border-white/40 bg-black/85 text-white text-[10px] font-bold whitespace-nowrap shadow-xl uppercase tracking-widest">
                  {selectedCountry}
                </div>
              </Html>
            </group>
          )}
        </mesh>

        {/* Historical Event 3D Markers */}
        {markers.map((marker, idx) => (
          <EventMarker3D
            key={`${marker.type}-${marker.lat}-${marker.lng}-${idx}`}
            marker={marker}
            radius={radius}
            assets={markerAssets}
            language={language}
            isHovered={hoveredMarkerIdx === idx}
            onHoverChange={(hovered) => {
              setHoveredMarkerIdx((prev) => (hovered ? idx : prev === idx ? null : prev));
            }}
          />
        ))}

        <mesh scale={[1.01, 1.01, 1.01]}>
          <sphereGeometry args={[radius, 64, 64]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.05} side={THREE.BackSide} />
        </mesh>
      </group>
    </>
  );
};
