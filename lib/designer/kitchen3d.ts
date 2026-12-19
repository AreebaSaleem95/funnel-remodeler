import type * as THREE from "three";
import { COUNTERTOPS, FINISHES, findById, type KitchenDesignState } from "@/lib/designer/config";

const ROOM = { w: 6, d: 4.6, h: 2.7 };
const BASE = { depth: 0.62, height: 0.88, top: 0.04 };
const WALL_UNIT = { depth: 0.35, bottom: 1.45, height: 0.7 };
const TALL = { width: 0.9, height: 2.2 };

const BACK_Z = -ROOM.d / 2;
const LEFT_X = -ROOM.w / 2;
const HOME = { azimuth: 0.62, polar: 1.05, distance: 8.2 };

const PLASTER = "#ebe3d8";
const FLOOR_TONE = "#cbbfae";

export interface MountedKitchen3D {
  update: (design: KitchenDesignState) => void;
  reset: () => void;
  dispose: () => void;
}

/**
 * Dynamically imports Three.js + OrbitControls and mounts the interactive 3D kitchen
 * into `host`. Throws if WebGL is unavailable so the caller retains the photo fallback.
 * Properly cleans up GPU resources, observers, and listeners on `dispose()`.
 */
export async function mountKitchen3D(
  host: HTMLElement,
  initialDesign: KitchenDesignState,
): Promise<MountedKitchen3D> {
  const [THREE_MOD, controlsMod] = await Promise.all([
    import("three"),
    import("three/examples/jsm/controls/OrbitControls.js"),
  ]);
  const T = THREE_MOD;
  const { OrbitControls } = controlsMod;

  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.className = "block size-full touch-none";
  host.append(renderer.domElement);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, 1, 0.1, 60);
  const target = new T.Vector3(0, 0.9, -0.4);

  scene.add(new T.HemisphereLight("#fff8ef", "#a89b8a", 1.6));
  const sun = new T.DirectionalLight("#fff3e2", 2.2);
  sun.position.set(5, 7, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -5;
  sun.shadow.camera.right = 5;
  sun.shadow.camera.top = 5;
  sun.shadow.camera.bottom = -5;
  scene.add(sun);

  const roomMat = new T.MeshStandardMaterial({ color: PLASTER, roughness: 0.95 });
  const floorMat = new T.MeshStandardMaterial({ color: FLOOR_TONE, roughness: 0.9 });
  const floorGeo = new T.PlaneGeometry(ROOM.w, ROOM.d);
  const backGeo = new T.PlaneGeometry(ROOM.w, ROOM.h);
  const leftGeo = new T.PlaneGeometry(ROOM.d, ROOM.h);

  const floor = new T.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;

  const backWall = new T.Mesh(backGeo, roomMat);
  backWall.position.set(0, ROOM.h / 2, BACK_Z);
  backWall.receiveShadow = true;

  const leftWall = new T.Mesh(leftGeo, roomMat);
  leftWall.position.set(LEFT_X, ROOM.h / 2, 0);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.receiveShadow = true;

  scene.add(floor, backWall, leftWall);

  const mats = {
    cabinet: new T.MeshStandardMaterial({ roughness: 0.55 }),
    countertop: new T.MeshStandardMaterial({ roughness: 0.35 }),
    plinth: new T.MeshStandardMaterial({ color: "#3a312a", roughness: 0.8 }),
    groove: new T.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.18 }),
    led: new T.MeshStandardMaterial({
      color: "#fff1d6",
      emissive: "#ffd9a0",
      emissiveIntensity: 1.4,
    }),
    cord: new T.MeshStandardMaterial({ color: "#231d18" }),
    shade: new T.MeshStandardMaterial({
      color: "#f4efe8",
      roughness: 0.6,
      side: T.DoubleSide,
    }),
    oak: new T.MeshStandardMaterial({ color: "#c49a6c", roughness: 0.7 }),
  };

  function box(w: number, h: number, d: number, material: THREE.Material) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function baseRun(
    length: number,
    pos: { x: number; z: number; angle?: number },
  ) {
    const group = new T.Group();
    const carcass = box(length, BASE.height - 0.1, BASE.depth, mats.cabinet);
    carcass.position.y = 0.1 + (BASE.height - 0.1) / 2;
    const plinth = box(length - 0.04, 0.1, BASE.depth - 0.06, mats.plinth);
    plinth.position.set(0, 0.05, -0.03);
    const top = box(length + 0.02, BASE.top, BASE.depth + 0.03, mats.countertop);
    top.position.set(0, BASE.height + BASE.top / 2, 0.015);
    group.add(carcass, plinth, top);

    const doors = Math.max(1, Math.round(length / 0.6));
    for (let i = 1; i < doors; i += 1) {
      const line = box(0.008, BASE.height - 0.16, 0.004, mats.groove);
      line.position.set(
        -length / 2 + (length / doors) * i,
        0.1 + (BASE.height - 0.1) / 2,
        BASE.depth / 2 + 0.002,
      );
      group.add(line);
    }
    group.position.set(pos.x, 0, pos.z);
    group.rotation.y = pos.angle ?? 0;
    return group;
  }

  function wallUnits(
    length: number,
    pos: { x: number; z: number; angle?: number; led: boolean },
  ) {
    const group = new T.Group();
    const unit = box(length, WALL_UNIT.height, WALL_UNIT.depth, mats.cabinet);
    unit.position.y = WALL_UNIT.bottom + WALL_UNIT.height / 2;
    group.add(unit);
    if (pos.led) {
      const strip = box(length - 0.1, 0.015, 0.04, mats.led);
      strip.position.set(0, WALL_UNIT.bottom - 0.01, WALL_UNIT.depth / 2 - 0.05);
      group.add(strip);
    }
    group.position.set(pos.x, 0, pos.z);
    group.rotation.y = pos.angle ?? 0;
    return group;
  }

  function pendant(x: number, z: number) {
    const group = new T.Group();
    const cord = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.9), mats.cord);
    cord.position.y = ROOM.h - 0.45;
    const shade = new T.Mesh(new T.ConeGeometry(0.2, 0.22, 32, 1, true), mats.shade);
    shade.position.y = ROOM.h - 1.0;
    const bulb = new T.Mesh(new T.SphereGeometry(0.05, 16, 12), mats.led);
    bulb.position.y = ROOM.h - 1.08;
    group.add(cord, shade, bulb);
    group.position.set(x, 0, z);
    return group;
  }

  function stool(x: number, z: number) {
    const group = new T.Group();
    const seat = new T.Mesh(new T.CylinderGeometry(0.19, 0.19, 0.05, 24), mats.oak);
    seat.position.y = 0.66;
    seat.castShadow = true;
    group.add(seat);
    for (const [dx, dz] of [
      [0.12, 0.12],
      [-0.12, 0.12],
      [0.12, -0.12],
      [-0.12, -0.12],
    ]) {
      const leg = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.64), mats.oak);
      leg.position.set(dx, 0.32, dz);
      leg.castShadow = true;
      group.add(leg);
    }
    group.position.set(x, 0, z);
    return group;
  }

  function buildKitchen(design: KitchenDesignState) {
    const kitchen = new T.Group();
    const ext = new Set(design.extras);
    const backZ = BACK_Z + BASE.depth / 2;
    const hasPantry = ext.has("pantry");
    const runStart =
      LEFT_X + (design.layout === "l-shape" || design.layout === "u-shape" ? BASE.depth : 0.3);
    const runEnd = ROOM.w / 2 - 0.5;
    const backStart = hasPantry ? runStart + TALL.width : runStart;
    const backLength = runEnd - backStart;
    const backCentre = backStart + backLength / 2;

    kitchen.add(baseRun(backLength, { x: backCentre, z: backZ }));
    kitchen.add(
      wallUnits(backLength, {
        x: backCentre,
        z: BACK_Z + WALL_UNIT.depth / 2,
        led: ext.has("led"),
      }),
    );

    if (ext.has("backsplash")) {
      const splashHeight = WALL_UNIT.bottom - BASE.height - BASE.top;
      const splash = box(backLength, splashHeight, 0.02, mats.countertop);
      splash.position.set(
        backCentre,
        BASE.height + BASE.top + splashHeight / 2,
        BACK_Z + 0.011,
      );
      kitchen.add(splash);
    }

    if (hasPantry) {
      const tall = box(TALL.width, TALL.height, BASE.depth, mats.cabinet);
      tall.position.set(runStart + TALL.width / 2, TALL.height / 2, backZ);
      kitchen.add(tall);
    }

    const sideLength = 2.6;
    const sideZ = BACK_Z + BASE.depth + sideLength / 2;
    if (design.layout === "l-shape" || design.layout === "u-shape") {
      kitchen.add(
        baseRun(sideLength, { x: LEFT_X + BASE.depth / 2, z: sideZ, angle: Math.PI / 2 }),
      );
    }
    if (design.layout === "u-shape") {
      kitchen.add(
        baseRun(sideLength, { x: runEnd - BASE.depth / 2, z: sideZ, angle: -Math.PI / 2 }),
      );
    }
    if (design.layout === "galley") {
      kitchen.add(baseRun(backLength, { x: backCentre, z: BACK_Z + 2.0, angle: Math.PI }));
    }

    const lightZ = design.layout === "galley" ? BACK_Z + 1.4 : BACK_Z + 2.1;
    if (design.layout === "island") {
      const islandZ = BACK_Z + 2.15;
      const island = baseRun(2.4, { x: backCentre, z: islandZ, angle: Math.PI });
      const overhang = box(2.42, BASE.top, 0.35, mats.countertop);
      overhang.position.set(0, BASE.height + BASE.top / 2, -BASE.depth / 2 - 0.15);
      island.add(overhang);
      kitchen.add(island);
      for (const dx of [-0.75, 0, 0.75]) {
        kitchen.add(stool(backCentre + dx, islandZ + 0.75));
      }
    }
    if (ext.has("pendants")) {
      for (const dx of [-0.75, 0, 0.75]) {
        kitchen.add(pendant(backCentre + dx, lightZ));
      }
    }
    return kitchen;
  }

  function disposeGroup(group: THREE.Group) {
    group.traverse((obj) => {
      if ("geometry" in obj && obj.geometry && typeof (obj.geometry as THREE.BufferGeometry).dispose === "function") {
        (obj.geometry as THREE.BufferGeometry).dispose();
      }
    });
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enablePan = false;
  controls.minDistance = 5;
  controls.maxDistance = 12;
  controls.minPolarAngle = 0.45;
  controls.maxPolarAngle = 1.4;
  controls.minAzimuthAngle = -0.2;
  controls.maxAzimuthAngle = 1.45;

  let disposed = false;
  const render = () => {
    if (!disposed) renderer.render(scene, camera);
  };
  controls.addEventListener("change", render);

  function placeCamera({ azimuth, polar, distance }: typeof HOME) {
    const offset = new T.Vector3().setFromSpherical(new T.Spherical(distance, polar, azimuth));
    camera.position.copy(target).add(offset);
    controls.update();
  }

  let kitchen: THREE.Group | null = null;
  function update(design: KitchenDesignState) {
    if (disposed) return;
    mats.cabinet.color.set(findById(FINISHES, design.finish).swatch);
    mats.countertop.color.set(findById(COUNTERTOPS, design.countertop).color);
    if (kitchen) {
      scene.remove(kitchen);
      disposeGroup(kitchen);
    }
    kitchen = buildKitchen(design);
    scene.add(kitchen);
    render();
  }

  function resize() {
    if (disposed) return;
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const spherical = new T.Spherical().setFromVector3(camera.position.clone().sub(target));
    const step = 0.12;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => {
        spherical.theta -= step;
      },
      ArrowRight: () => {
        spherical.theta += step;
      },
      ArrowUp: () => {
        spherical.phi -= step;
      },
      ArrowDown: () => {
        spherical.phi += step;
      },
      "+": () => {
        spherical.radius -= 0.5;
      },
      "=": () => {
        spherical.radius -= 0.5;
      },
      "-": () => {
        spherical.radius += 0.5;
      },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
    placeCamera({
      azimuth: T.MathUtils.clamp(spherical.theta, controls.minAzimuthAngle, controls.maxAzimuthAngle),
      polar: T.MathUtils.clamp(spherical.phi, controls.minPolarAngle, controls.maxPolarAngle),
      distance: T.MathUtils.clamp(spherical.radius, controls.minDistance, controls.maxDistance),
    });
  };

  host.addEventListener("keydown", onKeyDown);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);

  placeCamera(HOME);
  update(initialDesign);
  resize();

  return {
    update,
    reset: () => placeCamera(HOME),
    dispose: () => {
      disposed = true;
      host.removeEventListener("keydown", onKeyDown);
      resizeObserver.disconnect();
      controls.removeEventListener("change", render);
      controls.dispose();
      if (kitchen) {
        scene.remove(kitchen);
        disposeGroup(kitchen);
      }
      floorGeo.dispose();
      backGeo.dispose();
      leftGeo.dispose();
      roomMat.dispose();
      floorMat.dispose();
      Object.values(mats).forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
