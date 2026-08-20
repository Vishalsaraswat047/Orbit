import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MONITORED_SATELLITES, generateSatelliteHistoricalStates, calculateInstantaneousSatelliteState } from '../gnss/realIgsDatasets';
import { SatelliteSummary } from '../types/gnss';
import { Eye, RotateCw, ZoomIn, ZoomOut, Compass, Info, Radio } from 'lucide-react';

interface ConstellationGlobe3DProps {
  satellites: SatelliteSummary[];
  selectedSatId: string;
  onSelectSatellite: (id: string) => void;
}

export const ConstellationGlobe3D: React.FC<ConstellationGlobe3DProps> = ({
  satellites,
  selectedSatId,
  onSelectSatellite
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredSat, setHoveredSat] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [cameraDistance, setCameraDistance] = useState(38);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const satMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const reqIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const width = containerRef.current.clientWidth || 800;
    const height = containerRef.current.clientHeight || 550;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060913); // Deep space dark navy
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(24, 18, 28);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    containerRef.current.replaceChildren(renderer.domElement);
    rendererRef.current = renderer;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x334466, 1.2);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xffffff, 2.0);
    sunLight.position.set(40, 25, 30);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x00e5ff, 0.8);
    rimLight.position.set(-30, -10, -30);
    scene.add(rimLight);

    // Earth Sphere
    const earthRadius = 6.371; // Normalized scale (1 unit = 1000 km)
    const earthGeo = new THREE.SphereGeometry(earthRadius, 48, 48);
    
    // Earth canvas procedural wireframe & continent aesthetic
    const earthMat = new THREE.MeshPhongMaterial({
      color: 0x0f172a,
      emissive: 0x071126,
      specular: 0x00e5ff,
      shininess: 15,
      wireframe: false
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earthMesh);

    // Earth Latitude / Longitude Grid
    const gridMat = new THREE.LineBasicMaterial({ color: 0x1e3a8a, transparent: true, opacity: 0.35 });
    
    // Latitudes
    for (let lat = -60; lat <= 60; lat += 30) {
      const r = earthRadius * Math.cos((lat * Math.PI) / 180);
      const y = earthRadius * Math.sin((lat * Math.PI) / 180);
      const circleGeo = new THREE.BufferGeometry();
      const points: THREE.Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const theta = (i / 64) * Math.PI * 2;
        points.push(new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta)));
      }
      circleGeo.setFromPoints(points);
      const latLine = new THREE.Line(circleGeo, gridMat);
      scene.add(latLine);
    }

    // Atmosphere Glow Shell
    const atmoGeo = new THREE.SphereGeometry(earthRadius * 1.04, 32, 32);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.08,
      side: THREE.BackSide
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    scene.add(atmoMesh);

    // Satellite Orbital Planes & Meshes
    const satGroup = new THREE.Group();
    scene.add(satGroup);

    // Create 6 GPS Orbital Planes (semi-major axis ~ 26,560 km -> ~26.56 units)
    const orbitRadius = 26.56;
    const incRad = (55.0 * Math.PI) / 180;

    for (let plane = 0; plane < 6; plane++) {
      const raanRad = (plane * 60.0 * Math.PI) / 180;
      const orbitCurve = new THREE.BufferGeometry();
      const orbitPoints: THREE.Vector3[] = [];

      for (let i = 0; i <= 96; i++) {
        const u = (i / 96) * Math.PI * 2;
        const xOrb = orbitRadius * Math.cos(u);
        const yOrb = orbitRadius * Math.sin(u);

        const x = xOrb * Math.cos(raanRad) - yOrb * Math.cos(incRad) * Math.sin(raanRad);
        const y = xOrb * Math.sin(raanRad) + yOrb * Math.cos(incRad) * Math.cos(raanRad);
        const z = yOrb * Math.sin(incRad);

        orbitPoints.push(new THREE.Vector3(x, z, -y)); // Three.js Y is up
      }
      orbitCurve.setFromPoints(orbitPoints);
      const planeLine = new THREE.Line(
        orbitCurve, 
        new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.6 })
      );
      scene.add(planeLine);
    }

    // Add Monitored Satellites
    const satMeshes = new Map<string, THREE.Mesh>();

    MONITORED_SATELLITES.forEach((meta) => {
      const states = generateSatelliteHistoricalStates(meta, 1);
      const curr = states[0];
      
      const x = curr.referenceX / 1e6;
      const y = curr.referenceY / 1e6;
      const z = curr.referenceZ / 1e6;

      // Color by health
      const isSelected = meta.satelliteId === selectedSatId;
      const isAnomalous = meta.satelliteId === 'G12' || meta.satelliteId === 'G24';

      let color = 0x10b981; // Emerald healthy
      if (isAnomalous) color = 0xf59e0b; // Amber warning
      if (isSelected) color = 0x00f0ff; // Cyan selected

      const satMesh = new THREE.Mesh(
        new THREE.SphereGeometry(isSelected ? 0.75 : 0.55, 16, 16),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: isSelected ? 0.9 : 0.5,
          roughness: 0.2
        })
      );

      satMesh.position.set(x, z, -y);
      satMesh.userData = { satelliteId: meta.satelliteId };
      satGroup.add(satMesh);
      satMeshes.set(meta.satelliteId, satMesh);

      // Add orbit trail for selected satellite
      if (isSelected) {
        const histStates = generateSatelliteHistoricalStates(meta, 48);
        const trailPoints = histStates.map(s => new THREE.Vector3(s.referenceX / 1e6, s.referenceZ / 1e6, -s.referenceY / 1e6));
        const trailGeo = new THREE.BufferGeometry().setFromPoints(trailPoints);
        const trailLine = new THREE.Line(
          trailGeo,
          new THREE.LineBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.9, linewidth: 2 })
        );
        satGroup.add(trailLine);
      }
    });

    satMeshesRef.current = satMeshes;

    // Interactive Raycasting for satellite selection
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerDown = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(satGroup.children);

      if (intersects.length > 0) {
        const hit = intersects[0].object as THREE.Mesh;
        if (hit.userData?.satelliteId) {
          onSelectSatellite(hit.userData.satelliteId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    // Animation Loop
    let angle = 0;
    const animate = () => {
      reqIdRef.current = requestAnimationFrame(animate);

      if (autoRotate) {
        angle += 0.0025;
        earthMesh.rotation.y += 0.001;
        satGroup.rotation.y += 0.0015;
      }

      renderer.render(scene, camera);
    };

    animate();

    // Resize handler
    const handleResize = () => {
      if (!containerRef.current || !renderer || !camera) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      if (reqIdRef.current) cancelAnimationFrame(reqIdRef.current);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.dispose();
    };
  }, [selectedSatId, autoRotate]);

  // Synchronize 3D satellite mesh positions in real time with incoming telemetry
  useEffect(() => {
    if (!satMeshesRef.current || satellites.length === 0) return;
    satellites.forEach((sat) => {
      const mesh = satMeshesRef.current.get(sat.satelliteId);
      const meta = MONITORED_SATELLITES.find(m => m.satelliteId === sat.satelliteId);
      if (mesh && meta) {
        const curr = calculateInstantaneousSatelliteState(meta, Date.parse(sat.lastUpdateUtc) || Date.now());
        mesh.position.set(curr.referenceX / 1e6, curr.referenceZ / 1e6, -curr.referenceY / 1e6);
      }
    });
  }, [satellites]);

  const selectedSatMeta = MONITORED_SATELLITES.find(s => s.satelliteId === selectedSatId) || MONITORED_SATELLITES[0];
  const selectedSatState = generateSatelliteHistoricalStates(selectedSatMeta, 1)[0];

  return (
    <div className="relative w-full h-[580px] bg-slate-950 rounded-xl border border-slate-800 overflow-hidden shadow-2xl">
      {/* 3D Canvas */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top Left Title & Telemetry Header */}
      <div className="absolute top-4 left-4 pointer-events-none">
        <div className="flex items-center space-x-2 bg-slate-900/90 backdrop-blur-md px-3.5 py-1.5 rounded-lg border border-slate-800 text-xs font-mono text-cyan-300 shadow-md">
          <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
          <span className="font-bold">MEO CONSTELLATION FLIGHT DYNAMICS (WGS-84)</span>
        </div>
        <div className="text-[11px] text-slate-400 font-mono mt-1 ml-1">
          GPS & Galileo 55° Orbital Inclination | 6 Planes | Epoch Real-Time Trajectory
        </div>
      </div>

      {/* Top Right Controls */}
      <div className="absolute top-4 right-4 flex items-center space-x-2 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-lg border border-slate-800 shadow-md">
        <button
          onClick={() => setAutoRotate(!autoRotate)}
          className={`p-1.5 rounded text-xs flex items-center space-x-1 transition-colors ${
            autoRotate ? 'bg-cyan-950 text-cyan-300 border border-cyan-700' : 'text-slate-400 hover:text-white'
          }`}
          title="Toggle Constellation Rotation"
        >
          <RotateCw className={`w-3.5 h-3.5 ${autoRotate ? 'animate-spin' : ''}`} style={{ animationDuration: '8s' }} />
          <span className="text-[11px] font-mono">{autoRotate ? 'ORBIT ACTIVE' : 'PAUSED'}</span>
        </button>
      </div>

      {/* Selected Satellite Telemetry HUD (Bottom Left) */}
      <div className="absolute bottom-4 left-4 bg-slate-900/95 backdrop-blur-md p-3.5 rounded-xl border border-cyan-500/30 max-w-sm w-[calc(100%-2rem)] text-xs font-mono shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
          <div className="flex items-center space-x-2">
            <span className="px-2 py-0.5 bg-cyan-950 text-cyan-300 rounded font-bold text-sm border border-cyan-700">
              {selectedSatMeta.satelliteId}
            </span>
            <div>
              <div className="text-white font-semibold text-xs">{selectedSatMeta.constellation} ({selectedSatMeta.blockType})</div>
              <div className="text-[10px] text-slate-400">Slot {selectedSatMeta.orbitalSlot} • {selectedSatMeta.clockType}</div>
            </div>
          </div>
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
            selectedSatMeta.satelliteId === 'G12' ? 'bg-amber-950 text-amber-300 border border-amber-800' : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
          }`}>
            {selectedSatMeta.satelliteId === 'G12' ? 'WATCH / ANOMALY' : 'NOMINAL'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div>
            <span className="text-slate-400">Clock Error:</span>
            <div className="text-cyan-300 font-bold">{selectedSatState.clockError.toFixed(2)} ns ({(selectedSatState.clockRangeError).toFixed(2)}m)</div>
          </div>
          <div>
            <span className="text-slate-400">3D Orbit Error:</span>
            <div className="text-amber-300 font-bold">{selectedSatState.orbit3DError.toFixed(2)} m</div>
          </div>
          <div>
            <span className="text-slate-400">Radial Error (ΔR):</span>
            <div className="text-slate-200">{selectedSatState.radialError.toFixed(2)} m</div>
          </div>
          <div>
            <span className="text-slate-400">Along-track (ΔT):</span>
            <div className="text-slate-200">{selectedSatState.alongTrackError.toFixed(2)} m</div>
          </div>
          <div>
            <span className="text-slate-400">Cross-track (ΔN):</span>
            <div className="text-slate-200">{selectedSatState.crossTrackError.toFixed(2)} m</div>
          </div>
          <div>
            <span className="text-slate-400">Altitude / Radius:</span>
            <div className="text-slate-200">{selectedSatMeta.semiMajorAxisKm.toLocaleString()} km</div>
          </div>
        </div>

        <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
          <span>Click any satellite sphere to target telemetry</span>
        </div>
      </div>

      {/* Bottom Right Satellite Quick Switcher */}
      <div className="absolute bottom-4 right-4 bg-slate-900/90 backdrop-blur-md p-2 rounded-xl border border-slate-800 max-w-xs shadow-xl hidden sm:block">
        <div className="text-[11px] font-mono text-slate-400 px-1 mb-1.5 font-medium">Quick Select PRN:</div>
        <div className="flex flex-wrap gap-1">
          {MONITORED_SATELLITES.map((sat) => (
            <button
              key={sat.satelliteId}
              onClick={() => onSelectSatellite(sat.satelliteId)}
              className={`px-2 py-1 rounded text-[11px] font-mono font-medium transition-all ${
                sat.satelliteId === selectedSatId
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm shadow-cyan-500/50'
                  : sat.satelliteId === 'G12' || sat.satelliteId === 'G24'
                  ? 'bg-amber-950/60 text-amber-300 border border-amber-800/50 hover:bg-amber-900/60'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {sat.satelliteId}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
