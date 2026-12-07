// Editor 3D viewport: Three.js scene for viewing game maps as 3D (objects,
// models, spawner areas, barriers). Base scene follows src/render/scene.js.

import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { objectMeshKind, getObjectModel } from './objects.js';
import { resolveAssetUrl } from '../core/assets.js';

export function createEditorViewport3D(canvasEl, deps = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x11141a);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 20000);
  camera.position.set(30, 25, 30);
  camera.lookAt(new THREE.Vector3(0, 0, 0));

  const renderer = new THREE.WebGLRenderer({ antialias: true, canvas: canvasEl });
  renderer.setSize(canvasEl.clientWidth || 400, canvasEl.clientHeight || 300, false);

  const ambient = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambient);
  const directional = new THREE.DirectionalLight(0xffffff, 0.8);
  directional.position.set(5, 10, 7);
  scene.add(directional);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0x2a2f3a })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const grid = new THREE.GridHelper(200, 100, 0x2a3060, 0x1a1f40);
  grid.position.y = 0.01;
  grid.visible = true;
  scene.add(grid);
  const axes = new THREE.AxesHelper(10);
  axes.visible = true;
  scene.add(axes);

  // ---- camera / orbit state ----
  let isOrbiting = false, isPanning = false;
  let lastX = 0, lastY = 0;
  const target = new THREE.Vector3(0, 0, 0);
  const spherical = new THREE.Spherical();
  spherical.setFromVector3(camera.position.clone().sub(target));
  const minDistance = 1, maxDistance = 20000;

  function updateCamera() {
    camera.position.setFromSpherical(spherical).add(target);
    camera.lookAt(target);
  }

  function zoomBy(factor) {
    spherical.radius = THREE.MathUtils.clamp(spherical.radius * factor, minDistance, maxDistance);
    updateCamera();
  }

  function resetView(clear = true) {
    if (clear) clearObjects();
    target.set(0, 0, 0);
    spherical.setFromVector3(new THREE.Vector3(30, 25, 30));
    updateCamera();
  }

  function setSpeed(s) {
    cameraSpeed = THREE.MathUtils.clamp(Number(s) || 0, 1, 500);
  }
  function getSpeed() { return cameraSpeed; }

  function setNearClip(v) {
    camera.near = Math.max(Number(v) || 0.1, 0.001);
    camera.updateProjectionMatrix();
  }
  function getNearClip() { return camera.near; }
  function setFarClip(v) {
    camera.far = Math.max(Number(v) || 20000, camera.near + 1);
    camera.updateProjectionMatrix();
  }
  function getFarClip() { return camera.far; }

  // Direct camera target movement used by on-screen GUI buttons.
  const _camFwd = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _camUp = new THREE.Vector3(0, 1, 0);
  function moveCamera(dx, dy, dz) {
    camera.getWorldDirection(_camFwd);
    _camFwd.y = 0;
    if (_camFwd.lengthSq() < 1e-6) _camFwd.set(0, 0, -1);
    _camFwd.normalize();
    _camRight.crossVectors(_camFwd, _camUp).normalize();
    const step = cameraSpeed * 0.5; // fixed world-units per GUI click
    if (dz !== 0) target.addScaledVector(_camFwd, dz * step);
    if (dx !== 0) target.addScaledVector(_camRight, dx * step);
    if (dy !== 0) target.addScaledVector(_camUp, dy * step);
    updateCamera();
  }

  // Frame all placed objects: fit the camera to the content bounding box.
  function frameAll() {
    if (placed.length === 0) { resetView(false); return; }
    const box = new THREE.Box3();
    for (const g of placed) box.expandByObject(g);
    if (box.isEmpty()) { resetView(false); return; }
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    target.copy(center);
    const radius = Math.max(size.x, size.y, size.z) * 0.75 + 5;
    spherical.radius = THREE.MathUtils.clamp(radius, minDistance, maxDistance);
    updateCamera();
  }

  // ---- input: orbit / pan / zoom ----
  canvasEl.addEventListener('mousedown', (e) => {
    lastX = e.clientX; lastY = e.clientY;
    if (e.button === 0) { isOrbiting = true; canvasEl.style.cursor = 'grabbing'; }
    if (e.button === 2) { isPanning = true; canvasEl.style.cursor = 'grabbing'; }
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!isOrbiting && !isPanning) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (isOrbiting) {
      spherical.theta -= dx * 0.005;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi + dy * 0.005, 0.01, Math.PI - 0.01);
      updateCamera();
    }
    if (isPanning) {
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0).normalize();
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1).normalize();
      target.addScaledVector(right, -dx * spherical.radius * 0.001);
      target.addScaledVector(up, dy * spherical.radius * 0.001);
      updateCamera();
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) isOrbiting = false;
    if (e.button === 2) isPanning = false;
    canvasEl.style.cursor = '';
  });

  canvasEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(e.deltaY > 0 ? 1.1 : 0.9);
  }, { passive: false });

  canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());

  // Keyboard shortcuts (active while the 3D viewport is on screen).
  // WASD = horizontal movement (A/D strafe, W/S forward/back), Q/E = vertical.
  const keys = Object.create(null);
  let cameraSpeed = 60; // world units per second (adjustable via setSpeed)

  window.addEventListener('keydown', (e) => {
    if (canvasEl.style.display === 'none') return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k === 'q' || k === 'e') {
      keys[k] = true;
      e.preventDefault();
      return;
    }
    switch (e.key) {
      case '+': case '=': case 'ArrowUp': e.preventDefault(); zoomBy(0.9); break;
      case '-': case '_': case 'ArrowDown': e.preventDefault(); zoomBy(1.1); break;
      case 'r': case 'R': case 'Escape': e.preventDefault(); resetView(true); break;
      case 'f': case 'F': e.preventDefault(); frameAll(); break;
      default: break;
    }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k in keys) keys[k] = false;
  });

  // Move the camera target with WASD/QE. Speed scales with zoom distance so
  // navigation feels consistent whether you're up close or framing a huge map.
  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  function updateMovement(dt) {
    if (!keys.w && !keys.a && !keys.s && !keys.d && !keys.q && !keys.e) return;
    camera.getWorldDirection(_fwd);
    _fwd.y = 0;
    if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, -1); else _fwd.normalize();
    _right.crossVectors(_fwd, _up).normalize();
    const step = cameraSpeed * (spherical.radius / 50) * dt;
    if (keys.w) target.addScaledVector(_fwd, step);
    if (keys.s) target.addScaledVector(_fwd, -step);
    if (keys.a) target.addScaledVector(_right, -step);
    if (keys.d) target.addScaledVector(_right, step);
    if (keys.q) target.addScaledVector(_up, -step);
    if (keys.e) target.addScaledVector(_up, step);
    updateCamera();
  }

  const placed = [];

  let animId = null;
  let lastTime = performance.now();
  const animate = () => {
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    updateMovement(dt);
    renderer.render(scene, camera);
    animId = requestAnimationFrame(animate);
  };
  function start() { if (animId == null) animId = requestAnimationFrame(animate); }
  function stop() { if (animId != null) { cancelAnimationFrame(animId); animId = null; } }

  const loader = deps?.loader ?? new GLTFLoader();
  const receiver = deps?.receiver ?? null;
  const onProgressCb = typeof deps?.onProgress === 'function' ? deps.onProgress : null;
  const onErrorCb = typeof deps?.onError === 'function' ? deps.onError : null;

  async function loadGltf(url) {
    if (receiver) {
      // Assets receiver: download (or serve from cache) the model, then parse
      // the cached GLB bytes locally instead of hot-loading from a remote url.
      const assets = await receiver.load({ models: [url] }, { onProgress: onProgressCb });
      const resolved = resolveAssetUrl(url, receiver.baseUrl);
      const path = resolved.slice(0, Math.max(resolved.lastIndexOf('/') + 1, 0));
      const buffer = assets?.models?.[resolved];
      if (!buffer || buffer.byteLength === 0) throw new Error(`Asset receiver has no model payload for ${url}`);
      const gltf = await loader.parseAsync(buffer, path);
      return gltf;
    }
    return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  }

  function loadObjectModel(obj, modelUrl, group) {
    const scale = obj.scale ?? 1;
    loadGltf(modelUrl).then((gltf) => {
      const model = gltf.scene;
      model.scale.setScalar(scale);
      // No recentering: map-models must stay at their authored world-space origin
      // so they align with object positions in game-maps.js.
      if (Array.isArray(obj.at)) {
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        model.position.set(obj.at[0] ?? 0, (obj.at[1] ?? 0) - box.min.y, obj.at[2] ?? 0);
      }
      group.add(model);
      frameAll();
    }).catch((e) => {
      console.warn('Failed to load object model: ' + modelUrl + ' — showing placeholder', e);
      onErrorCb?.(e);
      const placeholder = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        new THREE.MeshStandardMaterial({ color: 0x9c4cff, roughness: 0.8, metalness: 0.4, wireframe: true })
      );
      if (Array.isArray(obj.at)) placeholder.position.set(obj.at[0] ?? 0, obj.at[1] ?? 0, obj.at[2] ?? 0);
      group.add(placeholder);
      frameAll();
    });
  }

  function addObject(obj, mapScale = 1) {
    const modelUrl = getObjectModel(obj);
    const kind = objectMeshKind(obj);
    if (!modelUrl && !kind) return null; // no-collide / unknown: nothing to draw
    const group = new THREE.Group();
    const s = mapScale;
    if (modelUrl) {
      loadObjectModel(obj, modelUrl, group);
    } else if (kind === 'box') {
      let boxColor = 0x888888; // neutral for map-models / unknown
      if (obj.kind === 'barrier') boxColor = 0x3a86ff;   // blue barriers
      if (obj.kind === 'enemy-area' || obj.kind === 'enemy-area-open') boxColor = 0xff6a3a; // orange enemy areas
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.8, metalness: 0.4, transparent: true, opacity: 0.4 }));
      mesh.scale.set(((obj.max?.[0] ?? 1) - (obj.min?.[0] ?? 0)) * s, ((obj.max?.[1] ?? 1) - (obj.min?.[1] ?? 0)) * s, ((obj.max?.[2] ?? 1) - (obj.min?.[2] ?? 0)) * s);
      mesh.position.set((((obj.min?.[0] ?? 0) + (obj.max?.[0] ?? 0)) / 2) * s, (((obj.min?.[1] ?? 0) + (obj.max?.[1] ?? 0)) / 2) * s, (((obj.min?.[2] ?? 0) + (obj.max?.[2] ?? 0)) / 2) * s);
      group.add(mesh);
    } else if (kind === 'sphere') {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 16), new THREE.MeshStandardMaterial({ color: 0x4c9ef7, roughness: 0.6, metalness: 0.4, transparent: true, opacity: 0.4 }));
      mesh.scale.setScalar(s);
      mesh.position.set((obj.at?.[0] ?? 0) * s, (obj.at?.[1] ?? 0.5) * s, (obj.at?.[2] ?? 0) * s);
      group.add(mesh);
    } else if (kind === 'plane') {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4 * s, 4 * s), new THREE.MeshStandardMaterial({ color: 0x7a2c2c, roughness: 0.9, metalness: 0.1, transparent: true, opacity: 0.4 }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set((obj.at?.[0] ?? 0) * s, (obj.at?.[1] ?? 0) * s, (obj.at?.[2] ?? 0) * s);
      group.add(mesh);
    } else if (kind === 'cylinder') {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5 * s, 0.6 * s, 3 * s, 12), new THREE.MeshStandardMaterial({ color: 0x3aa0ff, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.4 }));
      const pos = Array.isArray(obj.at) ? obj.at : (obj.region?.min ?? [0, 1, 0]);
      mesh.position.set(pos[0] * s ?? 0, pos[1] * s ?? 0, pos[2] * s ?? 0);
      group.add(mesh);
    } else if (kind === 'machine') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4 * s, 1.6 * s, 1.0 * s), new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.4 }));
      body.position.y = 0.8 * s;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.25 * s), new THREE.MeshStandardMaterial({ color: 0xc84cff, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.4 }));
      orb.position.y = 1.5 * s;
      group.add(body, orb);
      if (Array.isArray(obj.at)) group.position.set(obj.at[0] * s ?? 0, obj.at[1] * s ?? 0, obj.at[2] * s ?? 0);
    } else if (kind === 'gun-spawn') {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3 * s, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.5 }));
      if (Array.isArray(obj.at)) mesh.position.set(obj.at[0] * s ?? 0, obj.at[1] * s ?? 0.5, obj.at[2] * s ?? 0);
      group.add(mesh);
    } else if (kind === 'ammo-spawn') {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4 * s, 0.4 * s, 0.4 * s), new THREE.MeshStandardMaterial({ color: 0xd4d43a, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.5 }));
      if (Array.isArray(obj.at)) mesh.position.set(obj.at[0] * s ?? 0, obj.at[1] * s ?? 0.5, obj.at[2] * s ?? 0);
      group.add(mesh);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4 * s, 1.6 * s, 1.0 * s), new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.4 }));
      body.position.y = 0.8 * s;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.25 * s), new THREE.MeshStandardMaterial({ color: 0xc84cff, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.4 }));
      orb.position.y = 1.5 * s;
      group.add(body, orb);
      if (Array.isArray(obj.at)) group.position.set(obj.at[0] * s ?? 0, obj.at[1] * s ?? 0, obj.at[2] * s ?? 0);
    }
    scene.add(group);
    frameAll();
    placed.push(group);
    return group;
  }

  function clearObjects() {
    for (const g of placed) {
      scene.remove(g);
      g.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; if (m) { m.map?.dispose?.(); m.dispose(); } });
    }
    placed.length = 0;
  }

  function resize(width, height) {
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function render() {
    renderer.render(scene, camera);
  }

  function dispose() {
    renderer.dispose();
    scene.clear();
  }


  function setGridVisible(v) { if (!grid) return grid.visible; grid.visible = !!v; return grid.visible; }
  function getGridVisible() { return grid && grid.visible; }
  function setFloorVisible(v) { if (!ground) return ground.visible; ground.visible = !!v; return ground.visible; }
  function getFloorVisible() { return ground && ground.visible; }
  return { scene, camera, renderer, resize, render, dispose, addObject, clearObjects, resetView, frameAll, zoomBy, setSpeed, getSpeed, setNearClip, getNearClip, setFarClip, getFarClip, moveCamera, placed, start, stop, grid, axes, receiver, loader, setGridVisible, getGridVisible, setFloorVisible, getFloorVisible };
}