"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Loader2, RotateCcw } from "lucide-react";
import type { Model3DMarker, Position3D } from "../types/studio.types";

interface Model3DCanvasProps {
  src: string;
  markers?: Model3DMarker[];
  placementEnabled?: boolean;
  activePlacementId?: string | null;
  onSurfacePick?: (position: Position3D) => void;
  onMarkerClick?: (id: string) => void;
  onReady?: () => void;
  onDropAsset?: (assetId: string) => void;
  className?: string;
}

function createMarkerSprite(label: string, tone: Model3DMarker["tone"]): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Sprite();

  const colorMap: Record<NonNullable<Model3DMarker["tone"]>, string> = {
    idle: "#0A3268",
    selected: "#1D4ED8",
    correct: "#059669",
    incorrect: "#DC2626",
    anchor: "#D97706",
    active: "#2563EB",
  };
  const fill = colorMap[tone || "idle"];

  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  ctx.font = "700 50px Roboto, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(label.slice(0, 3), 64, 66);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    depthTest: false,
    transparent: true,
    sizeAttenuation: true,
  });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 10;
  return sprite;
}

export function Model3DCanvas({
  src,
  markers = [],
  placementEnabled = false,
  activePlacementId = null,
  onSurfacePick,
  onMarkerClick,
  onReady,
  onDropAsset,
  className = "h-[460px]",
}: Model3DCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef({ onSurfacePick, onMarkerClick, onReady });
  const optionsRef = useRef({ placementEnabled });
  const markerRootRef = useRef<THREE.Group | null>(null);
  const centerRef = useRef(new THREE.Vector3());
  const sizeRef = useRef(1);
  const resetViewRef = useRef<(() => void) | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modelReady, setModelReady] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  callbacksRef.current = { onSurfacePick, onMarkerClick, onReady };
  optionsRef.current = { placementEnabled };

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !src) return;

    let disposed = false;
    setLoading(true);
    setError("");
    setModelReady(false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f4f6f2");

    const width = Math.max(host.clientWidth, 320);
    const height = Math.max(host.clientHeight, 320);
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.01, 5000);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setLoading(false);
      setError("Trình duyệt không hỗ trợ hiển thị mô hình 3D");
      callbacksRef.current.onReady?.();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;

    scene.add(new THREE.HemisphereLight(0xffffff, 0xb5a894, 1.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(-2, 3, 4);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xe1eaf4, 1.05);
    fillLight.position.set(3, 1, -3);
    scene.add(fillLight);

    const modelGroup = new THREE.Group();
    const markerGroup = new THREE.Group();
    scene.add(modelGroup);
    scene.add(markerGroup);
    markerRootRef.current = markerGroup;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;

    const fitCamera = () => {
      const box = new THREE.Box3().setFromObject(modelGroup);
      if (box.isEmpty()) return;
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.1);
      centerRef.current.copy(center);
      sizeRef.current = maxDim;

      const dist = maxDim * 2.05;
      camera.position.set(center.x, center.y + maxDim * 0.08, center.z + dist);
      camera.near = Math.max(maxDim * 0.001, 0.001);
      camera.far = Math.max(maxDim * 45, 100);
      camera.updateProjectionMatrix();
      controls.target.copy(center);
      controls.minDistance = maxDim * 0.4;
      controls.maxDistance = maxDim * 8;
      controls.update();
    };

    resetViewRef.current = fitCamera;

    const loader = new GLTFLoader();
    loader.load(
      src,
      (gltf) => {
        if (disposed) return;
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.geometry && !obj.geometry.getAttribute("normal")) {
            obj.geometry.computeVertexNormals();
          }
        });
        modelGroup.add(gltf.scene);
        fitCamera();
        setLoading(false);
        setModelReady(true);
        callbacksRef.current.onReady?.();
      },
      undefined,
      () => {
        if (disposed) return;
        setLoading(false);
        setError("Không thể tải mô hình 3D");
        callbacksRef.current.onReady?.();
      }
    );

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moved > 5) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      if (!optionsRef.current.placementEnabled && callbacksRef.current.onMarkerClick) {
        const markerHits = raycaster.intersectObjects(markerGroup.children, false);
        if (markerHits.length > 0) {
          const hitId = markerHits[0].object.userData?.markerId;
          if (typeof hitId === "string") {
            callbacksRef.current.onMarkerClick(hitId);
            return;
          }
        }
      }

      if (optionsRef.current.placementEnabled && callbacksRef.current.onSurfacePick) {
        const meshHits = raycaster.intersectObjects(modelGroup.children, true);
        const hit = meshHits.find((item) => item.object instanceof THREE.Mesh);
        if (hit) {
          const pt = hit.point;
          callbacksRef.current.onSurfacePick([
            Number(pt.x.toFixed(4)),
            Number(pt.y.toFixed(4)),
            Number(pt.z.toFixed(4)),
          ]);
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !host) return;
      const w = Math.max(host.clientWidth, 320);
      const h = Math.max(host.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(host);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();

      modelGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          materials.forEach((mat) => {
            if (!mat) return;
            const stdMat = mat as THREE.MeshStandardMaterial;
            stdMat.map?.dispose();
            stdMat.normalMap?.dispose();
            stdMat.roughnessMap?.dispose();
            stdMat.metalnessMap?.dispose();
            mat.dispose();
          });
        }
      });

      markerGroup.traverse((obj) => {
        if (obj instanceof THREE.Sprite) {
          obj.material.map?.dispose();
          obj.material.dispose();
        }
      });

      renderer.dispose();
      renderer.domElement.remove();
      markerRootRef.current = null;
      resetViewRef.current = null;
    };
  }, [src]);

  useEffect(() => {
    const root = markerRootRef.current;
    if (!root || !modelReady) return;

    while (root.children.length > 0) {
      const child = root.children[0] as THREE.Sprite;
      if (child.material?.map) child.material.map.dispose();
      if (child.material) child.material.dispose();
      root.remove(child);
    }

    const baseScale = Math.max(sizeRef.current * 0.064, 0.02);
    const activeScale = Math.max(sizeRef.current * 0.088, 0.028);

    markers.forEach((m, idx) => {
      if (!m.position3D || m.position3D.length < 3) return;
      const isActive = Boolean(activePlacementId && m.id === activePlacementId);
      const sprite = createMarkerSprite(
        m.number || String(idx + 1),
        isActive ? "active" : m.tone
      );
      sprite.position.set(m.position3D[0], m.position3D[1], m.position3D[2]);
      const sc = isActive ? activeScale : baseScale;
      sprite.scale.set(sc, sc, 1);
      sprite.userData = { markerId: m.id };
      root.add(sprite);
    });
  }, [markers, activePlacementId, modelReady]);

  return (
    <div
      onDragOver={(e) => {
        if (!onDropAsset) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        setDragOver(false);
        if (!onDropAsset) return;
        e.preventDefault();
        const assetId = e.dataTransfer.getData("application/x-osce-asset");
        if (assetId) onDropAsset(assetId);
      }}
      className={`relative w-full overflow-hidden border bg-[#f4f6f2] transition-colors ${
        dragOver ? "border-blue-600 ring-2 ring-blue-200" : "border-slate-200"
      } ${className}`}
    >
      <div
        ref={hostRef}
        className={`h-full w-full ${placementEnabled ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
      />
      {loading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#f4f6f2]/90 gap-2">
          <Loader2 className="h-6 w-6 animate-spin text-[#0A3268]" />
          <span className="text-xs font-medium text-slate-600">Đang tải mô hình 3D...</span>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#f4f6f2] p-4 text-sm text-rose-600">
          {error}
        </div>
      )}
      {modelReady && (
        <>
          <button
            type="button"
            onClick={() => resetViewRef.current?.()}
            className="absolute right-3 top-3 inline-flex items-center gap-1.5 border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Đặt lại góc nhìn</span>
          </button>
          <span className="pointer-events-none absolute bottom-2.5 left-3 border border-slate-200/80 bg-white/90 px-2.5 py-1 text-[11px] text-slate-600">
            {placementEnabled
              ? "Chạm trực tiếp lên bề mặt mô hình để đặt vị trí"
              : "Kéo chuột để xoay · Cuộn để phóng to / thu nhỏ"}
          </span>
        </>
      )}
    </div>
  );
}
