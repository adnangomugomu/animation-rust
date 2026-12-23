"use client";

import { useEffect, useRef, useState } from "react";
import StageIcon from "./StageIcon";

type ViewerApi = {
  start: () => void;
  stop: () => void;
  renderOnce: () => void;
};

export default function ModelViewer({
  url,
  heightClass = "h-[320px]",
}: {
  url: string;
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<ViewerApi | null>(null);
  const playingRef = useRef(true);
  const [playing, setPlaying] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    playingRef.current = playing;
    const api = apiRef.current;
    if (!api) return;
    if (playing) {
      api.start();
    } else {
      api.stop();
    }
  }, [playing]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.hidden) setPlaying(false);
    }
    if (document.hidden) setPlaying(false);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};

    async function setup() {
      const container = containerRef.current;
      if (!container) return;

      try {
        const THREE = await import("three");
        const { GLTFLoader } = await import(
          "three/examples/jsm/loaders/GLTFLoader.js"
        );
        const { OrbitControls } = await import(
          "three/examples/jsm/controls/OrbitControls.js"
        );
        if (disposed) return;

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        renderer.domElement.style.display = "block";
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const width = Math.max(container.clientWidth, 1);
        const height = Math.max(container.clientHeight, 1);
        const camera = new THREE.PerspectiveCamera(40, width / height, 0.01, 1000);
        camera.position.set(2.2, 1.8, 3);

        scene.add(new THREE.HemisphereLight(0xffffff, 0x4a443c, 2.2));
        const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.4);
        keyLight.position.set(4, 8, 6);
        scene.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0xcfe0ff, 0.8);
        fillLight.position.set(-5, 3, -4);
        scene.add(fillLight);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.autoRotate = true;
        controls.autoRotateSpeed = 1.4;

        const loader = new GLTFLoader();
        loader.load(
          url,
          (gltf) => {
            if (disposed) return;
            const model = gltf.scene;
            scene.add(model);

            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z) || 1;
            const fov = (camera.fov * Math.PI) / 180;
            const distance = (maxDim / (2 * Math.tan(fov / 2))) * 1.7;
            camera.near = maxDim / 100;
            camera.far = maxDim * 100;
            camera.position.set(
              center.x + distance * 0.85,
              center.y + distance * 0.55,
              center.z + distance * 1.1,
            );
            camera.updateProjectionMatrix();
            controls.target.copy(center);
            controls.update();
            setLoading(false);
            if (!playingRef.current) {
              renderer.render(scene, camera);
            }
          },
          undefined,
          () => {
            if (disposed) return;
            setLoading(false);
            setError("Model GLB gagal dimuat.");
          },
        );

        let frameId = 0;
        let running = false;
        const renderFrame = () => {
          controls.update();
          renderer.render(scene, camera);
        };
        const loop = () => {
          if (!running) return;
          renderFrame();
          frameId = requestAnimationFrame(loop);
        };
        const start = () => {
          if (running || disposed) return;
          running = true;
          loop();
        };
        const stop = () => {
          running = false;
          if (frameId) {
            cancelAnimationFrame(frameId);
            frameId = 0;
          }
        };
        const renderOnce = () => {
          renderer.render(scene, camera);
        };
        const handleControlsChange = () => {
          if (!running) renderOnce();
        };
        controls.addEventListener("change", handleControlsChange);
        apiRef.current = { start, stop, renderOnce };
        if (playingRef.current) {
          start();
        } else {
          renderOnce();
        }

        const resizeObserver = new ResizeObserver(() => {
          const w = Math.max(container.clientWidth, 1);
          const h = Math.max(container.clientHeight, 1);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          if (!running) renderOnce();
        });
        resizeObserver.observe(container);

        cleanup = () => {
          stop();
          apiRef.current = null;
          controls.removeEventListener("change", handleControlsChange);
          resizeObserver.disconnect();
          controls.dispose();
          scene.traverse((object) => {
            const mesh = object as {
              geometry?: { dispose: () => void };
              material?: { dispose: () => void } | { dispose: () => void }[];
            };
            mesh.geometry?.dispose();
            if (Array.isArray(mesh.material)) {
              mesh.material.forEach((material) => material.dispose());
            } else {
              mesh.material?.dispose();
            }
          });
          renderer.dispose();
          renderer.domElement.remove();
        };
      } catch {
        if (!disposed) {
          setLoading(false);
          setError("Viewer 3D tidak dapat dimuat.");
        }
      }
    }

    setup();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [url]);

  return (
    <div
      className={`relative w-full overflow-hidden bg-elevated ${heightClass}`}
    >
      <div ref={containerRef} className="h-full w-full" />
      <button
        type="button"
        onClick={() => setPlaying((value) => !value)}
        aria-label={playing ? "Jeda animasi 3D" : "Putar animasi 3D"}
        title={
          playing
            ? "Jeda render agar hemat CPU"
            : "Lanjutkan rotasi dan render 3D"
        }
        className="absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface/95 px-2.5 py-1.5 text-xs font-medium text-ink shadow-sm backdrop-blur transition-colors hover:bg-elevated"
      >
        <StageIcon
          icon={playing ? "lucide:pause" : "lucide:play"}
          className="h-3.5 w-3.5"
        />
        {playing ? "Jeda" : "Putar"}
      </button>
      {loading && !error ? (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted">
          Memuat model 3D...
        </div>
      ) : null}
      {error ? (
        <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-danger">
          {error}
        </div>
      ) : null}
    </div>
  );
}
