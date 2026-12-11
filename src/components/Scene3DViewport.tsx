import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Scene3DConfig, Scene3DObject } from '../engine/types';

interface Scene3DViewportProps {
  config: Scene3DConfig;
  currentTime: number;
  isPlaying: boolean;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  className?: string;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildTextTexture(text: string, colorHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = colorHex;
  ctx.font = '800 112px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text || 'CAPCUTPLUS', 512, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildMaterial(obj: Scene3DObject, isSoftwareGl: boolean): THREE.Material {
  const col = new THREE.Color(obj.color || '#06B6D4');
  switch (obj.materialPreset) {
    case 'chrome':
      return new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        metalness: 0.95,
        roughness: 0.12,
        clearcoat: 0.8,
      });
    case 'gold':
      return new THREE.MeshPhysicalMaterial({
        color: 0xfbbf24,
        metalness: 0.94,
        roughness: 0.16,
        clearcoat: 0.7,
      });
    case 'glass':
      return new THREE.MeshPhysicalMaterial({
        color: col,
        metalness: 0.05,
        roughness: 0.08,
        transmission: isSoftwareGl ? 0 : 0.9,
        transparent: true,
        opacity: isSoftwareGl ? 0.55 : 1,
        ior: 1.55,
      });
    case 'neon':
      return new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.6,
        roughness: 0.25,
        metalness: 0.2,
      });
    case 'matte':
    default:
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.72,
        metalness: 0.15,
      });
  }
}

/**
 * Composite multi-part 3D objects (3-6 parts per hero prop with varied roughness/metalness).
 */
function buildCompositeObject(obj: Scene3DObject, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const primaryMat = buildMaterial(obj, isSoftwareGl);
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.6,
    roughness: 0.45,
  });

  if (obj.kind === 'text3d') {
    const label = (obj.text || 'STUDIO').slice(0, 18);
    // Extruded beveled 3D backing plaque + bevel frame + crisp front typography face
    const shape = new THREE.Shape();
    const bw = Math.max(2.4, label.length * 0.36);
    const bh = 0.92;
    const r = 0.14;
    shape.moveTo(-bw / 2 + r, -bh / 2);
    shape.lineTo(bw / 2 - r, -bh / 2);
    shape.quadraticCurveTo(bw / 2, -bh / 2, bw / 2, -bh / 2 + r);
    shape.lineTo(bw / 2, bh / 2 - r);
    shape.quadraticCurveTo(bw / 2, bh / 2, bw / 2 - r, bh / 2);
    shape.lineTo(-bw / 2 + r, bh / 2);
    shape.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, bh / 2 - r);
    shape.lineTo(-bw / 2, -bh / 2 + r);
    shape.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + r, -bh / 2);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: obj.extrudeDepth || 0.3,
      bevelEnabled: true,
      bevelThickness: obj.bevelSize || 0.04,
      bevelSize: obj.bevelSize || 0.04,
      bevelSegments: 3,
    });
    extrudeGeo.center();
    const slab = new THREE.Mesh(extrudeGeo, primaryMat);
    slab.castShadow = !isSoftwareGl;
    group.add(slab);

    // Accent metallic trim ring
    const trimGeo = new THREE.BoxGeometry(bw + 0.12, 0.06, (obj.extrudeDepth || 0.3) + 0.14);
    const topTrim = new THREE.Mesh(trimGeo, accentMat);
    topTrim.position.y = bh / 2 + 0.04;
    const botTrim = new THREE.Mesh(trimGeo, accentMat);
    botTrim.position.y = -bh / 2 - 0.04;
    group.add(topTrim, botTrim);

    // Crisp front & back text plates
    const tex = buildTextTexture(label, obj.materialPreset === 'chrome' || obj.materialPreset === 'gold' ? '#0B0D12' : '#FFFFFF');
    const faceMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const faceGeo = new THREE.PlaneGeometry(bw * 0.92, bh * 0.8);
    const front = new THREE.Mesh(faceGeo, faceMat);
    front.position.z = (obj.extrudeDepth || 0.3) / 2 + (obj.bevelSize || 0.04) + 0.02;
    group.add(front);
  } else if (obj.kind === 'torus') {
    const core = new THREE.Mesh(new THREE.TorusKnotGeometry(0.75, 0.22, 96, 16), primaryMat);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.04, 12, 48), accentMat);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.025, 12, 48), primaryMat);
    outerRing.rotation.x = Math.PI / 3;
    group.add(core, innerRing, outerRing);
  } else if (obj.kind === 'studioRing') {
    const outer = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.08, 16, 64), primaryMat);
    const mid = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.05, 16, 48), accentMat);
    mid.rotation.y = Math.PI / 4;
    const hub = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 1), primaryMat);
    group.add(outer, mid, hub);
  } else if (obj.kind === 'pillar') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 0.25, 24), accentMat);
    base.position.y = -0.8;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.4, 24), primaryMat);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.6, 0.22, 24), accentMat);
    cap.position.y = 0.8;
    group.add(base, shaft, cap);
  } else {
    const prism = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 0), primaryMat);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.03, 12, 48), accentMat);
    halo.rotation.x = Math.PI / 2.4;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 16), primaryMat);
    cap.position.y = 1.15;
    group.add(prism, halo, cap);
  }

  group.position.set(obj.x, obj.y, obj.z);
  group.rotation.set(obj.rotX, obj.rotY, obj.rotZ);
  group.scale.setScalar(obj.scale || 1);
  return group;
}

export const Scene3DViewport: React.FC<Scene3DViewportProps> = ({
  config,
  currentTime,
  isPlaying,
  onCanvasReady,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const configRef = useRef(config);
  const timeRef = useRef(currentTime);
  const playingRef = useRef(isPlaying);
  const gltfInputRef = useRef<HTMLInputElement | null>(null);
  const [gltfStatus, setGltfStatus] = useState<string>('');
  const sceneObjectsRef = useRef<THREE.Group | null>(null);
  const importedRootRef = useRef<THREE.Group | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const isSoftwareRef = useRef<boolean>(true);

  configRef.current = config;
  timeRef.current = currentTime;
  playingRef.current = isPlaying;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    isSoftwareRef.current = isSoftwareGl;

    const width = Math.max(320, mount.clientWidth || 640);
    const height = Math.max(220, mount.clientHeight || 360);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    onCanvasReady?.(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, configRef.current.cameraElevation, configRef.current.cameraDistance);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;

    // 3-point warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
    const keyLight = new THREE.DirectionalLight(0xfff1e0, 2.2);
    keyLight.position.set(4, 6, 5);
    keyLight.castShadow = !isSoftwareGl;
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-4, 3, -5);
    scene.add(hemi, keyLight, rimLight);

    // Soft contact shadow disc
    const shadowGeo = new THREE.CircleGeometry(2.4, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = -1.25;
    scene.add(contactShadow);

    const objectsRoot = new THREE.Group();
    sceneObjectsRef.current = objectsRoot;
    scene.add(objectsRoot);

    const importedRoot = new THREE.Group();
    importedRootRef.current = importedRoot;
    scene.add(importedRoot);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } catch {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const cfg = configRef.current;

        // Sync lighting preset
        if (cfg.lightingPreset === 'warmSunset') {
          keyLight.color.setHex(0xfdba74);
          rimLight.color.setHex(0xf43f5e);
        } else if (cfg.lightingPreset === 'coolMoonlight') {
          keyLight.color.setHex(0x93c5fd);
          rimLight.color.setHex(0x818cf8);
        } else if (cfg.lightingPreset === 'dramaticRim') {
          keyLight.color.setHex(0xffffff);
          rimLight.color.setHex(0x06b6d4);
        } else {
          keyLight.color.setHex(0xfff1e0);
          rimLight.color.setHex(0x38bdf8);
        }

        scene.fog = cfg.fogEnabled ? new THREE.FogExp2(0x0b0d12, 0.06) : null;

        // Animate spin synced with timeline time
        objectsRoot.children.forEach((child, idx) => {
          const objCfg = cfg.objects[idx];
          if (objCfg?.animateSpin) {
            child.rotation.y = objCfg.rotY + timeRef.current * 0.7;
          }
        });

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || playingRef.current) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;

    controls.addEventListener('change', requestRender);

    const handleResize = () => {
      if (!mount || disposed) return;
      const w = Math.max(320, mount.clientWidth);
      const h = Math.max(220, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
      onCanvasReady?.(null);
    };
  }, []);

  // Rebuild 3D objects when config changes
  useEffect(() => {
    const root = sceneObjectsRef.current;
    if (!root) return;
    while (root.children.length > 0) {
      const child = root.children[0];
      root.remove(child);
    }
    for (const obj of config.objects) {
      root.add(buildCompositeObject(obj, isSoftwareRef.current));
    }
    requestRenderRef.current();
  }, [config]);

  useEffect(() => {
    requestRenderRef.current();
  }, [currentTime, isPlaying]);

  const handleImportGltf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      setGltfStatus('Invalid format: select a .glb or .gltf file.');
      return;
    }
    if (file.size > 35 * 1024 * 1024) {
      setGltfStatus('Model exceeds 35 MB browser safety limit.');
      return;
    }
    setGltfStatus('Loading 3D model...');
    const url = URL.createObjectURL(file);
    const loader = new GLTFLoader();
    try {
      const gltf = await loader.loadAsync(url);
      if (importedRootRef.current) {
        importedRootRef.current.clear();
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = box.getSize(new THREE.Vector3()).length() || 1;
        const scale = 2.2 / size;
        gltf.scene.scale.setScalar(scale);
        importedRootRef.current.add(gltf.scene);
      }
      setGltfStatus(`Loaded ${file.name}`);
      requestRenderRef.current();
    } catch {
      setGltfStatus('Failed to parse GLTF/GLB asset.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className={`relative w-full h-full bg-[#090B10] rounded-lg overflow-hidden ${className}`}>
      <div ref={mountRef} className="w-full h-full min-h-[240px]" data-testid="threejs-canvas-container" />
      <div className="absolute bottom-3 left-3 flex items-center gap-2">
        <input
          ref={gltfInputRef}
          type="file"
          accept=".glb,.gltf"
          onChange={handleImportGltf}
          className="hidden"
          aria-label="Import GLB or GLTF 3D model"
        />
        <button
          type="button"
          onClick={() => gltfInputRef.current?.click()}
          className="px-3 py-1.5 rounded-md bg-slate-900/90 border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors"
        >
          Import GLB/GLTF
        </button>
        {gltfStatus && <span className="text-xs text-slate-300 bg-slate-900/80 px-2 py-1 rounded">{gltfStatus}</span>}
      </div>
    </div>
  );
};
