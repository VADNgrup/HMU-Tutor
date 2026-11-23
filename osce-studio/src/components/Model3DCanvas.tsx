'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export type Position3D = [number, number, number];

export type ModelMarker = {
  id: string;
  label: string;
  position3D?: Position3D;
  number?: string;
  tone?: 'idle' | 'selected' | 'correct' | 'incorrect' | 'anchor' | 'active';
};

type Props = {
  src: string;
  title: string;
  markers?: ModelMarker[];
  editMode?: boolean;
  placementEnabled?: boolean;
  activePlacementId?: string | null;
  onSurfacePick?: (position: Position3D) => void;
  onMarkerClick?: (id: string) => void;
  compact?: boolean;
};

function makeBadge(label: string, tone: ModelMarker['tone']): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) return new THREE.Sprite();
  const color = tone === 'correct' ? '#218764'
    : tone === 'incorrect' ? '#c75d4d'
      : tone === 'selected' ? '#176b56'
        : tone === 'anchor' ? '#cf8c35'
          : tone === 'active' ? '#6b55b3'
            : '#197b68';
  context.beginPath();
  context.arc(64, 64, 52, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
  context.lineWidth = 8;
  context.strokeStyle = '#fff';
  context.stroke();
  context.font = '700 54px Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#fff';
  context.fillText(label.slice(0, 3), 64, 67);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, sizeAttenuation: true }));
  sprite.renderOrder = 10;
  return sprite;
}

export function Model3DCanvas({
  src,
  title,
  markers = [],
  editMode = false,
  placementEnabled = false,
  activePlacementId = null,
  onSurfacePick,
  onMarkerClick,
  compact = false,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onSurfacePick, onMarkerClick });
  const options = useRef({ markers, editMode, placementEnabled, activePlacementId });
  const markerRootRef = useRef<THREE.Group | null>(null);
  const centerRef = useRef(new THREE.Vector3());
  const modelSizeRef = useRef(1);
  const [error, setError] = useState('');
  const [modelReady, setModelReady] = useState(false);

  useEffect(() => { callbacks.current = { onSurfacePick, onMarkerClick }; }, [onSurfacePick, onMarkerClick]);
  useEffect(() => { options.current = { markers, editMode, placementEnabled, activePlacementId }; }, [markers, editMode, placementEnabled, activePlacementId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let animationFrame = 0;
    let modelRoot: THREE.Group | null = null;
    let markerRoot: THREE.Group | null = null;
    let modelCenter = new THREE.Vector3();
    let modelSize = 1;
    setModelReady(false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f4f6f2');
    const camera = new THREE.PerspectiveCamera(37, 1, 0.001, 100);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setError('Thiết bị/trình duyệt không hỗ trợ WebGL để hiển thị model 3D.');
      return () => { cancelled = true; };
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.className = 'model-3d-webgl';
    renderer.domElement.setAttribute('aria-label', title);
    renderer.domElement.setAttribute('role', 'img');
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.minDistance = 0.05;
    controls.maxDistance = 10;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb5a894, 2.1));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
    keyLight.position.set(-2, 3, 4);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xe1eaf4, 1.15);
    fillLight.position.set(3, 1, -3);
    scene.add(fillLight);

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const loader = new GLTFLoader();
    loader.load(src, (gltf) => {
      if (cancelled) return;
      const content = gltf.scene;
      content.traverse((object) => {
        if (object instanceof THREE.Mesh && object.geometry && !object.geometry.getAttribute('normal')) {
          object.geometry.computeVertexNormals();
        }
      });
      const bounds = new THREE.Box3().setFromObject(content);
      bounds.getCenter(modelCenter);
      centerRef.current.copy(modelCenter);
      const dimensions = bounds.getSize(new THREE.Vector3());
      modelSize = Math.max(dimensions.x, dimensions.y, dimensions.z, 0.1);
      modelSizeRef.current = modelSize;
      modelRoot = new THREE.Group();
      modelRoot.position.copy(modelCenter).negate();
      modelRoot.add(content);
      scene.add(modelRoot);
      markerRoot = new THREE.Group();
      markerRootRef.current = markerRoot;
      scene.add(markerRoot);
      camera.position.set(0, dimensions.y * 0.04, modelSize * 2.8);
      camera.near = modelSize / 1000;
      camera.far = modelSize * 40;
      camera.updateProjectionMatrix();
      controls.target.set(0, 0, 0);
      controls.minDistance = modelSize * 0.7;
      controls.maxDistance = modelSize * 9;
      controls.update();
      setError('');
      setModelReady(true);
    }, undefined, () => {
      if (!cancelled) {
        setError('Không tải được mô hình 3D. Kiểm tra file GLB và đường dẫn asset.');
        setModelReady(false);
      }
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downAt: [number, number] | null = null;
    const pickFromEvent = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
    };
    const onPointerDown = (event: PointerEvent) => { downAt = [event.clientX, event.clientY]; };
    const onPointerUp = (event: PointerEvent) => {
      if (!downAt || !modelRoot || !markerRoot) return;
      const distance = Math.hypot(event.clientX - downAt[0], event.clientY - downAt[1]);
      downAt = null;
      if (distance > 5) return;
      pickFromEvent(event);
      const markerHits = raycaster.intersectObjects(markerRoot.children, true);
      const hitMarker = markerHits.find((hit) => typeof hit.object.userData.markerId === 'string');
      if (hitMarker && !options.current.placementEnabled) {
        callbacks.current.onMarkerClick?.(hitMarker.object.userData.markerId as string);
        return;
      }
      if (options.current.editMode && options.current.placementEnabled) {
        const meshHits = raycaster.intersectObject(modelRoot, true);
        const hit = meshHits.find((item) => item.object instanceof THREE.Mesh);
        if (hit) {
          const original = hit.point.clone().add(modelCenter);
          callbacks.current.onSurfacePick?.([
            Math.round(original.x * 10000) / 10000,
            Math.round(original.y * 10000) / 10000,
            Math.round(original.z * 10000) / 10000,
          ]);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const animate = () => {
      animationFrame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelled = true;
      cancelAnimationFrame(animationFrame);
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      markerRoot?.traverse((object) => {
        if (object instanceof THREE.Sprite) {
          object.material.map?.dispose();
          object.material.dispose();
        }
      });
      markerRootRef.current = null;
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [src, title]);

  useEffect(() => {
    const root = markerRootRef.current;
    if (!root) return;
    for (const child of [...root.children]) {
      const sprite = child as THREE.Sprite;
      if (sprite.material instanceof THREE.SpriteMaterial) {
        sprite.material.map?.dispose();
        sprite.material.dispose();
      }
    }
    root.clear();
    for (const marker of markers) {
      if (!marker.position3D) continue;
      const active = marker.id === activePlacementId;
      const sprite = makeBadge(marker.number ?? marker.label, active ? 'active' : marker.tone);
      sprite.position.set(
        marker.position3D[0] - centerRef.current.x,
        marker.position3D[1] - centerRef.current.y,
        marker.position3D[2] - centerRef.current.z,
      );
      sprite.scale.setScalar(modelSizeRef.current * (active ? 0.17 : 0.13));
      sprite.userData.markerId = marker.id;
      root.add(sprite);
    }
  }, [markers, activePlacementId, src, modelReady]);

  return (
    <div className={`model-3d-canvas ${editMode ? 'is-editing' : ''} ${compact ? 'is-compact' : ''}`} ref={hostRef}>
      {error ? <div className="model-3d-error" role="alert">{error}</div> : null}
      {!modelReady && !error ? <span className="model-3d-loading">Đang tải model 3D…</span> : null}
      <span className="model-3d-hint">Xoay để xem · cuộn để phóng to</span>
    </div>
  );
}
