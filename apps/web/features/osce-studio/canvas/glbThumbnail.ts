import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

function disposeSceneResources(root: THREE.Object3D) {
  root.traverse((obj) => {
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
}

export async function captureGlbThumbnail(file: File): Promise<File | null> {
  if (typeof window === "undefined") return null;
  if (!file.name.toLowerCase().endsWith(".glb")) return null;

  const objectUrl = URL.createObjectURL(file);
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;

  try {
    const width = 480;
    const height = 360;
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    scene = new THREE.Scene();
    scene.background = new THREE.Color("#f4f6f2");

    scene.add(new THREE.HemisphereLight(0xffffff, 0xb5a894, 2.0));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(-2, 3, 4);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xe1eaf4, 1.1);
    fillLight.position.set(3, 1, -3);
    scene.add(fillLight);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.001, 2000);
    const loader = new GLTFLoader();

    const gltf = await Promise.race([
      loader.loadAsync(objectUrl),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]);

    if (!gltf) return null;

    gltf.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry && !obj.geometry.getAttribute("normal")) {
        obj.geometry.computeVertexNormals();
      }
    });

    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    if (bounds.isEmpty()) return null;

    const center = bounds.getCenter(new THREE.Vector3());
    const dimensions = bounds.getSize(new THREE.Vector3());
    const maxDim = Math.max(dimensions.x, dimensions.y, dimensions.z, 0.1);

    const root = new THREE.Group();
    root.position.copy(center).negate();
    root.add(gltf.scene);
    scene.add(root);

    camera.position.set(maxDim * 0.42, dimensions.y * 0.14, maxDim * 2.15);
    camera.near = Math.max(maxDim / 1000, 0.001);
    camera.far = Math.max(maxDim * 40, 100);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);

    const blob = await new Promise<Blob | null>((resolve) =>
      renderer?.domElement.toBlob((b) => resolve(b), "image/png", 0.92)
    );
    if (!blob) return null;

    return new File([blob], "preview.png", { type: "image/png" });
  } catch {
    return null;
  } finally {
    if (scene) disposeSceneResources(scene);
    renderer?.dispose();
    URL.revokeObjectURL(objectUrl);
  }
}
