import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";

export default function MemoryPlanet({ days, storyCount, wishCount, tone }: {
  days: number;
  storyCount: number;
  wishCount: number;
  tone: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useThreeKeepsakeScene(canvasRef, tone, days, storyCount, wishCount);

  return <canvas className="journal-planet__canvas" ref={canvasRef} aria-hidden="true" />;
}

function useThreeKeepsakeScene(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  tone: string,
  days: number,
  storyCount: number,
  wishCount: number
) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const context = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
    if (!context) {
      return;
    }

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reducedMotion = motionQuery.matches;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    } catch {
      return;
    }
    const stage = new THREE.Group();
    const prismGroup = new THREE.Group();
    const starGroup = new THREE.Group();
    let surfaceGrid: THREE.Mesh | null = null;
    let glowShell: THREE.Mesh | null = null;
    const accentColor = 0xff7b9d;
    const blueColor = 0x9de8ff;
    let animationFrame = 0;
    let pointerX = 0;
    let pointerY = 0;
    let contextLost = false;
    const start = performance.now();

    camera.position.set(0, 0.08, 6.35);
    scene.add(stage);
    stage.add(prismGroup, starGroup);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;

    const ambient = new THREE.AmbientLight(0xffefe2, 0.72);
    const key = new THREE.PointLight(accentColor, 52, 15);
    key.position.set(-3.2, 2.5, 4.8);
    const rim = new THREE.PointLight(blueColor, 42, 18);
    rim.position.set(3.4, -1.3, 4.6);
    scene.add(ambient, key, rim);

    prismGroup.position.set(0, 0.05, 0);

    const prismGeometry = createOrganicBlobGeometry(0.78);
    const prismMaterial = new THREE.MeshPhysicalMaterial({
      color: accentColor,
      roughness: 0.38,
      metalness: 0.16,
      clearcoat: 0.74,
      clearcoatRoughness: 0.22,
      emissive: accentColor,
      emissiveIntensity: 0.26
    });
    const prism = new THREE.Mesh(prismGeometry, prismMaterial);
    prism.rotation.set(0.34, -0.18, 0.2);
    prismGroup.add(prism);

    glowShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.98, 54, 34),
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    prismGroup.add(glowShell);

    surfaceGrid = new THREE.Mesh(
      new THREE.SphereGeometry(0.84, 28, 18),
      new THREE.MeshBasicMaterial({
        color: 0xfff0d4,
        transparent: true,
        opacity: 0.2,
        wireframe: true,
        depthWrite: false
      })
    );
    prismGroup.add(surfaceGrid);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 32, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0xfff0d7,
        roughness: 0.18,
        metalness: 0.04,
        clearcoat: 0.6,
        emissive: accentColor,
        emissiveIntensity: 0.26
      })
    );
    prismGroup.add(core);

    const heart = new THREE.Mesh(
      createHeartGeometry(0.34),
      new THREE.MeshPhysicalMaterial({
        color: 0x120910,
        roughness: 0.3,
        metalness: 0.02,
        clearcoat: 0.8,
        emissive: 0xff6f8d,
        emissiveIntensity: 0.18
      })
    );
    heart.position.set(0, 0.03, 0.42);
    heart.rotation.set(0.04, 0, Math.PI);
    prismGroup.add(heart);

    const orbitHalo = createOrbitHalo(accentColor, blueColor);
    const memorySatellites = createMemorySatellites(accentColor, blueColor);
    prismGroup.add(orbitHalo, memorySatellites);

    const signalParticles = createSignalParticles(340 + Math.min(days, 140), accentColor, blueColor);
    prismGroup.add(signalParticles);

    const starField = createStarField(reducedMotion ? 120 : 280, tone);
    starGroup.add(starField);

    const ribbons = createSignalRibbons(storyCount, wishCount, accentColor, blueColor);
    ribbons.forEach((ribbon) => prismGroup.add(ribbon));

    renderer.setClearColor(0x000000, 0);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
    };

    const draw = () => {
      if (contextLost) {
        return;
      }
      const elapsed = (performance.now() - start) / 1000;
      const breath = 1 + Math.sin(elapsed * 1.7) * 0.025;
      prismGroup.scale.setScalar(breath);
      prismGroup.rotation.y = elapsed * 0.48 + pointerX * 0.22;
      prismGroup.rotation.x = Math.sin(elapsed * 0.32) * 0.12 + pointerY * 0.1;
      prism.rotation.z = elapsed * 0.22;
      if (glowShell) {
        glowShell.scale.setScalar(1.05 + Math.sin(elapsed * 2.1) * 0.045);
      }
      if (surfaceGrid) {
        surfaceGrid.rotation.y = -elapsed * 0.76;
        surfaceGrid.rotation.x = elapsed * 0.18;
      }
      heart.scale.setScalar(1 + Math.sin(elapsed * 3.2) * 0.05);
      orbitHalo.rotation.z = elapsed * 0.28;
      orbitHalo.rotation.y = Math.sin(elapsed * 0.42) * 0.18;
      memorySatellites.rotation.y = -elapsed * 0.86;
      memorySatellites.rotation.z = elapsed * 0.18;
      signalParticles.rotation.y = -elapsed * 0.32;
      starGroup.rotation.y = elapsed * 0.045;
      ribbons.forEach((ribbon, index) => {
        ribbon.rotation.z += (index % 2 ? -0.0018 : 0.0022) * (reducedMotion ? 0 : 1);
        ribbon.rotation.x += (index % 2 ? 0.0005 : -0.0004) * (reducedMotion ? 0 : 1);
      });
      renderer.render(scene, camera);
      if (!canvas.dataset.ready) {
        canvas.dataset.ready = "true";
      }

      if (!reducedMotion) {
        animationFrame = window.requestAnimationFrame(draw);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      delete canvas.dataset.ready;
      window.cancelAnimationFrame(animationFrame);
    };

    const onContextRestored = () => {
      contextLost = false;
      draw();
    };

    resize();
    draw();

    const observer = new ResizeObserver(() => {
      resize();
      if (reducedMotion) {
        draw();
      }
    });
    observer.observe(canvas);
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      observer.disconnect();
      delete canvas.dataset.ready;
      renderer.dispose();
      disposeObject(scene);
    };
  }, [canvasRef, days, storyCount, tone, wishCount]);
}

function createOrganicBlobGeometry(radius: number) {
  const geometry = new THREE.SphereGeometry(radius, 54, 34);
  const position = geometry.getAttribute("position");
  const focusOffset = 0.25;

  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const wave =
      1 +
      Math.sin(x * 2.1 + focusOffset) * 0.08 +
      Math.cos(y * 2.7 - focusOffset) * 0.07 +
      Math.sin((x + z) * 3.2) * 0.045;
    position.setXYZ(index, x * wave, y * (wave + Math.sin(z * 2.2) * 0.035), z * (wave + Math.cos(x * 2.4) * 0.04));
  }

  geometry.computeVertexNormals();
  return geometry;
}

function createHeartGeometry(scale: number) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.28);
  shape.bezierCurveTo(0.32, 0.62, 0.78, 0.24, 0.42, -0.16);
  shape.bezierCurveTo(0.22, -0.38, 0.05, -0.52, 0, -0.62);
  shape.bezierCurveTo(-0.05, -0.52, -0.22, -0.38, -0.42, -0.16);
  shape.bezierCurveTo(-0.78, 0.24, -0.32, 0.62, 0, 0.28);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSegments: 6,
    bevelSize: 0.018,
    bevelThickness: 0.024,
    steps: 1
  });
  geometry.scale(scale, scale, scale);
  geometry.center();
  geometry.computeVertexNormals();
  return geometry;
}

function createOrbitHalo(accentColor: number, blueColor: number) {
  const group = new THREE.Group();
  const rings: Array<[number, number, number, number]> = [
    [1.64, accentColor, 0.34, 0.72],
    [2.08, blueColor, 0.2, -0.18],
    [2.52, 0xffd39a, 0.16, 1.18]
  ];

  rings.forEach(([radius, color, opacity, zRotation], index) => {
    const geometry = new THREE.TorusGeometry(radius, 0.008 + index * 0.002, 10, 220);
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ring = new THREE.Mesh(geometry, material);
    ring.rotation.set(1.16 + index * 0.16, -0.18 + index * 0.18, zRotation);
    group.add(ring);
  });

  return group;
}

function createMemorySatellites(accentColor: number, blueColor: number) {
  const group = new THREE.Group();
  const palette = [accentColor, 0xffd199, blueColor, 0xff9ab1, 0xdfffa2, 0xb9fff2];

  palette.forEach((color, index) => {
    const pivot = new THREE.Group();
    const angle = (index / palette.length) * Math.PI * 2;
    const distance = 2.12 + (index % 2) * 0.26;
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.32, 0.026),
      new THREE.MeshPhysicalMaterial({
        color: 0xfffbef,
        roughness: 0.22,
        metalness: 0.02,
        clearcoat: 0.62,
        emissive: color,
        emissiveIntensity: 0.04
      })
    );
    const image = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.22, 0.012),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72 })
    );
    const shine = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 16, 12),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending })
    );

    card.position.set(distance, 0, 0);
    card.rotation.set(0.2, -0.34, index % 2 ? 0.18 : -0.18);
    image.position.set(distance, 0.02, 0.024);
    image.rotation.copy(card.rotation);
    shine.position.set(distance - 0.12, 0.09, 0.05);
    pivot.rotation.set(index % 2 ? 0.34 : -0.2, 0.08, angle);
    pivot.add(card, image, shine);
    group.add(pivot);
  });

  return group;
}

function createSignalParticles(count: number, accentColor: number, blueColor: number) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const hot = new THREE.Color(accentColor);
  const cool = new THREE.Color(blueColor);
  const gold = new THREE.Color(0xffdfac);

  for (let index = 0; index < count; index += 1) {
    const angle = index * 0.075;
    const radius = 0.7 + Math.random() * 1.9;
    const band = (Math.random() - 0.5) * 0.68;
    positions[index * 3] = Math.cos(angle) * radius + (Math.random() - 0.5) * 0.14;
    positions[index * 3 + 1] = band + Math.sin(angle * 0.62) * 0.42;
    positions[index * 3 + 2] = Math.sin(angle) * radius * 0.62 + (Math.random() - 0.5) * 0.28;

    const color = index % 6 === 0 ? cool : index % 9 === 0 ? gold : hot;
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.028,
    vertexColors: true,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  return new THREE.Points(geometry, material);
}

function createStarField(count: number, tone: string) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const rose = new THREE.Color(tone === "warm" ? 0xffb482 : 0xff8aa9);
  const blue = new THREE.Color(0x91e5ff);
  const cream = new THREE.Color(0xfff3cf);

  for (let index = 0; index < count; index += 1) {
    const radius = 3.2 + Math.random() * 8.8;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[index * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.7;
    positions[index * 3 + 2] = radius * Math.cos(phi) - 3.4;

    const color = index % 8 === 0 ? rose : index % 5 === 0 ? blue : cream;
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.026,
    transparent: true,
    opacity: 0.66,
    vertexColors: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  return new THREE.Points(geometry, material);
}

function createSignalRibbons(storyCount: number, wishCount: number, accentColor: number, blueColor: number) {
  const energy = Math.min(storyCount + wishCount, 8);

  return [0, 1, 2, 3].map((_, index) => {
    const points = Array.from({ length: 14 }, (_, pointIndex) => {
      const angle = (pointIndex / 14) * Math.PI * 2;
      const wobble = 1 + Math.sin(angle * (2.1 + index * 0.25) + index) * 0.11 + Math.cos(angle * 3.4) * 0.055;
      const x = Math.cos(angle) * (1.58 + index * 0.32) * wobble;
      const y = Math.sin(angle) * (0.68 + index * 0.19) * (1 + Math.cos(angle + index) * 0.1);
      const z = Math.sin(angle * 1.7 + index) * (0.22 + energy * 0.012);
      return new THREE.Vector3(x, y, z);
    });
    const curve = new THREE.CatmullRomCurve3(points, true, "centripetal", 0.7);
    const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(220));
    const material = new THREE.LineBasicMaterial({
      color: index % 2 ? blueColor : accentColor,
      transparent: true,
      opacity: 0.16 + energy * 0.012,
      blending: THREE.AdditiveBlending
    });
    const line = new THREE.Line(geometry, material);
    line.rotation.x = 0.48 + index * 0.18;
    line.rotation.y = -0.16 + index * 0.14;
    line.rotation.z = index * 0.64;
    return line;
  });
}

function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Points || child instanceof THREE.LineSegments || child instanceof THREE.Line) {
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => material.dispose());
    }
  });
}
