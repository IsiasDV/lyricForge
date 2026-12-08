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
  let currentMapScale = 1;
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

  // ---- input: orbit / pan / zoom / select / transform ----
  function pickGizmoAxis(sx, sy) {
    if (!gizmo || selectedIndex < 0) return null;
    const ndc = ndcFromEvent(sx, sy);
    mouse.x = ndc.x;
    mouse.y = ndc.y;
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(gizmo.group.children, true);
    if (intersects.length === 0) return null;
    let obj = intersects[0].object;
    while (obj && obj !== gizmo.group) {
      if (obj.userData?.axis) return obj.userData.axis;
      obj = obj.parent;
    }
    return null;
  }

  function startTransform(axis, e) {
    isTransforming = true;
    transformAxis = axis;
    const group = placed[selectedIndex];
    transformStart = {
      pos: group.position.clone(),
      rot: group.rotation.clone(),
      scale: group.scale.clone(),
      mouse: new THREE.Vector2(e.clientX, e.clientY),
    };
    canvasEl.style.cursor = 'grabbing';
  }

  canvasEl.addEventListener('mousedown', (e) => {
    lastX = e.clientX; lastY = e.clientY;
    if (e.button === 0) {
      // Try gizmo handle pick first
      const axis = pickGizmoAxis(e.clientX, e.clientY);
      if (axis) {
        startTransform(axis, e);
        e.preventDefault();
        return;
      }
      // Otherwise try object selection
      const idx = pickObject(e.clientX, e.clientY);
      if (idx >= 0) {
        select(idx);
      } else {
        deselect();
      }
      // Begin orbit on drag (but not if we just started transforming)
      isOrbiting = true;
      canvasEl.style.cursor = 'grabbing';
      e.preventDefault();
      return;
    }
    if (e.button === 2) { isPanning = true; canvasEl.style.cursor = 'grabbing'; }
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (isTransforming && transformAxis && selectedIndex >= 0) {
      const dx = e.clientX - transformStart.mouse.x;
      const dy = e.clientY - transformStart.mouse.y;
      const sensitivity = 0.0005 * spherical.radius;
      let delta = 0;
      if (transformAxis === 'x') delta = dx * sensitivity;
      else if (transformAxis === 'y') delta = -dy * sensitivity;
      else if (transformAxis === 'z') delta = -dx * sensitivity;
      const group = placed[selectedIndex];
      group.position.copy(transformStart.pos);
      group.rotation.copy(transformStart.rot);
      group.scale.copy(transformStart.scale);
      const worldAxis = new THREE.Vector3();
      if (transformAxis === 'x') worldAxis.set(1, 0, 0);
      else if (transformAxis === 'y') worldAxis.set(0, 1, 0);
      else if (transformAxis === 'z') worldAxis.set(0, 0, 1);
      if (transformMode === 'translate') {
        group.position.addScaledVector(worldAxis, delta);
      } else if (transformMode === 'rotate') {
        group.rotateOnWorldAxis(worldAxis, delta);
      } else if (transformMode === 'scale') {
        group.scale.multiplyScalar(Math.max(1 + delta, 0.01));
      }
      updateTransformGizmo();
      return;
    }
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
    if (e.button === 0) {
      isOrbiting = false;
      if (isTransforming) {
        isTransforming = false;
        transformAxis = null;
        transformStart = { pos: null, rot: null, scale: null, mouse: null };
        canvasEl.style.cursor = '';
      }
    }
    if (e.button === 2) isPanning = false;
    if (!isTransforming) canvasEl.style.cursor = '';
  });

  canvasEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(e.deltaY > 0 ? 1.1 : 0.9);
  }, { passive: false });

  canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());

  // Keyboard shortcuts — only active when the viewport canvas has been clicked.
  // Clicking anywhere outside the canvas deactivates them so you can type in
  // inputs, modals, and other UI without triggering camera/transform actions.
  const keys = Object.create(null);
  let cameraSpeed = 60; // world units per second (adjustable via setSpeed)
  let viewportActive = false;

  function setViewportActive(active) {
    viewportActive = active;
    if (!active) {
      // Clear all held keys when deactivating so movement stops.
      for (const k of Object.keys(keys)) keys[k] = false;
    }
  }

  // Activate when the canvas itself is clicked.
  canvasEl.addEventListener('click', (e) => {
    e.stopPropagation();
    setViewportActive(true);
    canvasEl.focus();
  });

  // Deactivate when clicking anywhere outside the canvas.
  window.addEventListener('click', (e) => {
    if (e.target !== canvasEl && !canvasEl.contains(e.target)) {
      setViewportActive(false);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (!viewportActive) return;
    if (canvasEl.style.display === 'none') return;
    // Never intercept keys when the user is typing in an input/select/textarea
    // (or any focusable editable element) so they can type freely.
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'SELECT' ||
        active.tagName === 'TEXTAREA' || active.isContentEditable)) return;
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
      // Transform modes: 1 = translate, 2 = rotate, 3 = scale
      case '1': e.preventDefault(); setTransformMode('translate'); break;
      case '2': e.preventDefault(); setTransformMode('rotate'); break;
      case '3': e.preventDefault(); setTransformMode('scale'); break;
      default: break;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (!viewportActive) return;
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
  const placedData = [];

  // Selection + transform state
  let selectedIndex = -1;
  let transformMode = 'translate';
  let selectionHelper = null;
  let gizmo = null;
  let isTransforming = false;
  let transformAxis = null;
  let transformStart = { pos: null, rot: null, scale: null, mouse: null };

  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  let animId = null;
  let lastTime = performance.now();
  const animate = () => {
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    updateMovement(dt);
    if (selectionHelper) selectionHelper.update();
    renderer.render(scene, camera);
    animId = requestAnimationFrame(animate);
  };
  function start() { if (animId == null) animId = requestAnimationFrame(animate); }
  function stop() { if (animId != null) { cancelAnimationFrame(animId); animId = null; } }

  const loader = deps?.loader ?? new GLTFLoader();
  const receiver = deps?.receiver ?? null;
  const onProgressCb = typeof deps?.onProgress === 'function' ? deps.onProgress : null;
  const onErrorCb = typeof deps?.onError === 'function' ? deps.onError : null;
  const onSelectionChangeCb = typeof deps?.onSelectionChange === 'function' ? deps.onSelectionChange : null;
  const onTransformModeCb = typeof deps?.onTransformModeChange === 'function' ? deps.onTransformModeChange : null;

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

  function loadObjectModel(obj, modelUrl, group, mapScale) {
    // Group is already at the object's world position (set by addObject).
    // GLB models (map models and object models) are scaled by mapScale so
    // they match the object positions which are also in mapScale space.
    loadGltf(modelUrl).then((gltf) => {
      const model = gltf.scene;
      model.scale.setScalar(mapScale);
      // Model sits at local origin; group is already at world position.
      // Map models stay at their authored origin (no obj.at). Other objects
      // sit with their bottom at the group's world position.
      if (Array.isArray(obj.at)) {
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        model.position.set(0, -box.min.y, 0);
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
      // Placeholder at local origin; group is at world position.
      group.add(placeholder);
      frameAll();
    });
  }

  function addObject(obj, mapScale = 1) {
    currentMapScale = mapScale;
    const modelUrl = getObjectModel(obj);
    const kind = objectMeshKind(obj);
    if (!modelUrl && !kind) return null; // no-collide / unknown: nothing to draw
    const group = new THREE.Group();
    const s = mapScale;

    // Compute the object's world-space center position so the transform gizmo
    // sits on the object instead of the world origin. Different kinds store
    // their position in different fields:
    //   box    -> center of min/max bounding box
    //   others -> obj.at array
    // Object positions are multiplied by mapScale so they align with the
    // scaled map model and each other in world space.
    let worldX = 0, worldY = 0, worldZ = 0;
    if (kind === 'box') {
      worldX = (((obj.min?.[0] ?? 0) + (obj.max?.[0] ?? 0)) / 2) * s;
      worldY = (((obj.min?.[1] ?? 0) + (obj.max?.[1] ?? 0)) / 2) * s;
      worldZ = (((obj.min?.[2] ?? 0) + (obj.max?.[2] ?? 0)) / 2) * s;
    } else if (Array.isArray(obj.at)) {
      worldX = obj.at[0] * s;
      worldY = obj.at[1] * s;
      worldZ = obj.at[2] * s;
    }
    group.position.set(worldX, worldY, worldZ);

    if (modelUrl) {
      loadObjectModel(obj, modelUrl, group, s);
    } else if (kind === 'box') {
      let boxColor = 0x888888; // neutral for map-models / unknown
      if (obj.kind === 'barrier') boxColor = 0x3a86ff;   // blue barriers
      if (obj.kind === 'enemy-area' || obj.kind === 'enemy-area-open') boxColor = 0xff6a3a; // orange enemy areas
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.8, metalness: 0.4, transparent: true, opacity: 0.4 }));
      mesh.scale.set(((obj.max?.[0] ?? 1) - (obj.min?.[0] ?? 0)) * s, ((obj.max?.[1] ?? 1) - (obj.min?.[1] ?? 0)) * s, ((obj.max?.[2] ?? 1) - (obj.min?.[2] ?? 0)) * s);
      // Mesh at local origin; group carries the world position.
      group.add(mesh);
    } else if (kind === 'sphere') {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 16), new THREE.MeshStandardMaterial({ color: 0x4c9ef7, roughness: 0.6, metalness: 0.4, transparent: true, opacity: 0.4 }));
      mesh.scale.setScalar(s);
      // Mesh at local origin; group already positions the sphere in world.
      group.add(mesh);
    } else if (kind === 'plane') {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4 * s, 4 * s), new THREE.MeshStandardMaterial({ color: 0x7a2c2c, roughness: 0.9, metalness: 0.1, transparent: true, opacity: 0.4 }));
      mesh.rotation.x = -Math.PI / 2;
      // Mesh at local origin; group already positions the plane in world.
      group.add(mesh);
    } else if (kind === 'cylinder') {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5 * s, 0.6 * s, 3 * s, 12), new THREE.MeshStandardMaterial({ color: 0x3aa0ff, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.4 }));
      // Mesh at local origin; group already positions the cylinder in world.
      group.add(mesh);
    } else if (kind === 'machine') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4 * s, 1.6 * s, 1.0 * s), new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.4 }));
      body.position.y = 0.8 * s;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.25 * s), new THREE.MeshStandardMaterial({ color: 0xc84cff, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.4 }));
      orb.position.y = 1.5 * s;
      group.add(body, orb);
    } else if (kind === 'gun-spawn') {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3 * s, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.5 }));
      // Mesh at local origin; group already positions the gun-spawn in world.
      group.add(mesh);
    } else if (kind === 'ammo-spawn') {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4 * s, 0.4 * s, 0.4 * s), new THREE.MeshStandardMaterial({ color: 0xd4d43a, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.5 }));
      // Mesh at local origin; group already positions the ammo-spawn in world.
      group.add(mesh);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4 * s, 1.6 * s, 1.0 * s), new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.4 }));
      body.position.y = 0.8 * s;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.25 * s), new THREE.MeshStandardMaterial({ color: 0xc84cff, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.4 }));
      orb.position.y = 1.5 * s;
      group.add(body, orb);
    }
    scene.add(group);
    frameAll();
    placed.push(group);
    placedData.push(obj);
    return group;
  }

  function clearObjects() {
    for (const g of placed) {
      scene.remove(g);
      g.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; if (m) { m.map?.dispose?.(); m.dispose(); } });
    }
    placed.length = 0;
    placedData.length = 0;
    deselect();
    removeTransformGizmo();
  }

  // ---- Selection + Transform API ----

  function ndcFromEvent(sx, sy) {
    const rect = canvasEl.getBoundingClientRect();
    const x = ((sx - rect.left) / rect.width) * 2 - 1;
    const y = -((sy - rect.top) / rect.height) * 2 + 1;
    return { x, y };
  }

  function pickObject(sx, sy) {
    const ndc = ndcFromEvent(sx, sy);
    mouse.x = ndc.x;
    mouse.y = ndc.y;
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(placed, true);
    if (intersects.length === 0) return -1;
    const hitObj = intersects[0].object;
    let group = hitObj;
    while (group && group.parent && group.parent !== scene) group = group.parent;
    const idx = placed.indexOf(group);
    return idx >= 0 ? idx : -1;
  }

  function createBoxHelper(group) {
    if (selectionHelper) scene.remove(selectionHelper);
    selectionHelper = new THREE.BoxHelper(group, 0x4c4eef);
    selectionHelper.material.linewidth = 2;
    selectionHelper.renderOrder = 999;
    scene.add(selectionHelper);
  }

  function removeSelectionHelper() {
    if (selectionHelper) { scene.remove(selectionHelper); selectionHelper = null; }
  }

  // Blender-style gizmo: much bigger handles, mode-dependent shape
  const GIZMO_LENGTH = 5;

  function createArrow(dir, color, length, headLength, headWidth) {
    const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(0, 0, 0), length, color, headLength, headWidth);
    return arrow;
  }

  // Ring in the plane perpendicular to the given axis (for rotation gizmo)
  function createRing(axis, color, radius) {
    const geometry = new THREE.RingGeometry(radius * 0.90, radius, 64);
    const material = new THREE.MeshBasicMaterial({
      color: color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    });
    const ring = new THREE.Mesh(geometry, material);
    ring.userData.axis = axis;
    if (axis === 'x') {
      ring.rotation.y = Math.PI / 2;   // ring in YZ plane
    } else if (axis === 'y') {
      ring.rotation.x = Math.PI / 2;   // ring in XZ plane
    }
    // 'z' axis: ring lies in XY plane by default
    return ring;
  }

  // Box at the end of an axis (for scale gizmo)
  function createScaleBox(axis, color, length, size) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(size, size, size),
      new THREE.MeshBasicMaterial({ color: color })
    );
    if (axis === 'x') box.position.set(length, 0, 0);
    else if (axis === 'y') box.position.set(0, length, 0);
    else if (axis === 'z') box.position.set(0, 0, length);
    box.userData.axis = axis;
    return box;
  }

  function createTransformGizmo() {
    if (gizmo) removeTransformGizmo();
    const length = GIZMO_LENGTH;
    const gizmoGroup = new THREE.Group();
    const axisColors = { x: 0xff0000, y: 0x00ff00, z: 0x0000ff };

    if (transformMode === 'translate') {
      // Arrows along each axis
      const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 });
      const headLength = length * 0.25;
      const headWidth = length * 0.14;
      const axes = [
        { dir: new THREE.Vector3(1, 0, 0), color: axisColors.x, axis: 'x' },
        { dir: new THREE.Vector3(0, 1, 0), color: axisColors.y, axis: 'y' },
        { dir: new THREE.Vector3(0, 0, 1), color: axisColors.z, axis: 'z' },
      ];
      for (const { dir, color, axis } of axes) {
        const end = new THREE.Vector3(dir.x * length, dir.y * length, dir.z * length);
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), end]),
          lineMat
        );
        const arrow = createArrow(dir, color, length, headLength, headWidth);
        line.userData.axis = axis;
        arrow.userData.axis = axis;
        gizmoGroup.add(line, arrow);
      }
    } else if (transformMode === 'rotate') {
      // Rings around each axis
      const axes = [
        { axis: 'x', color: axisColors.x },
        { axis: 'y', color: axisColors.y },
        { axis: 'z', color: axisColors.z },
      ];
      for (const { axis, color } of axes) {
        gizmoGroup.add(createRing(axis, color, length));
      }
    } else if (transformMode === 'scale') {
      // Boxes at each axis end
      const boxSize = length * 0.16;
      const axes = [
        { axis: 'x', color: axisColors.x },
        { axis: 'y', color: axisColors.y },
        { axis: 'z', color: axisColors.z },
      ];
      for (const { axis, color } of axes) {
        gizmoGroup.add(createScaleBox(axis, color, length, boxSize));
      }
    }

    scene.add(gizmoGroup);
    gizmo = { group: gizmoGroup, length };
  }

  function updateTransformGizmo() {
    if (!gizmo || selectedIndex < 0) return;
    const group = placed[selectedIndex];
    gizmo.group.position.copy(group.position);
    gizmo.group.quaternion.copy(group.quaternion);
    // Scale gizmo relative to camera distance so it stays visible at any map scale
    const dist = camera.position.distanceTo(group.position);
    gizmo.group.scale.setScalar(Math.max(dist * 0.05, 0.5));
    gizmo.group.updateMatrixWorld();
    if (selectionHelper) selectionHelper.update();
  }

  function removeTransformGizmo() {
    if (gizmo) {
      gizmo.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      scene.remove(gizmo.group);
      gizmo = null;
    }
  }

  function select(index) {
    if (index === selectedIndex) return;
    deselect();
    if (index < 0 || index >= placed.length) { selectedIndex = -1; return; }
    selectedIndex = index;
    createBoxHelper(placed[index]);
    createTransformGizmo();
    updateTransformGizmo();
    onSelectionChangeCb?.(selectedIndex);
  }

  function deselect() {
    selectedIndex = -1;
    removeSelectionHelper();
    removeTransformGizmo();
    onSelectionChangeCb?.(-1);
  }

  function getSelectedObject() { return selectedIndex >= 0 ? placed[selectedIndex] : null; }
  function getSelectedData() { return selectedIndex >= 0 ? placedData[selectedIndex] : null; }
  function getSelectedIndex() { return selectedIndex; }
  function setTransformMode(mode) {
    transformMode = mode;
    if (gizmo && selectedIndex >= 0) {
      createTransformGizmo();
      updateTransformGizmo();
    }
    onTransformModeCb?.(mode);
  }

  function translateSelected(axis, delta) {
    if (selectedIndex < 0) return;
    const group = placed[selectedIndex];
    const worldAxis = new THREE.Vector3();
    if (axis === 'x') worldAxis.set(1, 0, 0);
    else if (axis === 'y') worldAxis.set(0, 1, 0);
    else if (axis === 'z') worldAxis.set(0, 0, 1);
    group.position.addScaledVector(worldAxis, delta);
    updateTransformGizmo();
  }

  function rotateSelected(axis, angle) {
    if (selectedIndex < 0) return;
    const group = placed[selectedIndex];
    const worldAxis = new THREE.Vector3();
    if (axis === 'x') worldAxis.set(1, 0, 0);
    else if (axis === 'y') worldAxis.set(0, 1, 0);
    else if (axis === 'z') worldAxis.set(0, 0, 1);
    group.rotateOnWorldAxis(worldAxis, angle);
    updateTransformGizmo();
  }

  function scaleSelected(factor) {
    if (selectedIndex < 0) return;
    const group = placed[selectedIndex];
    group.scale.multiplyScalar(factor);
    updateTransformGizmo();
  }

  function updateSelectedPosition(x, y, z) {
    if (selectedIndex < 0) return;
    const group = placed[selectedIndex];
    group.position.set(x, y, z);
    // Write back to placedData so the object's raw at[] stays in sync.
    const data = placedData[selectedIndex];
    if (data) {
      if (Array.isArray(data.at)) {
        data.at[0] = x / currentMapScale;
        data.at[1] = y / currentMapScale;
        data.at[2] = z / currentMapScale;
      }
    }
    updateTransformGizmo();
  }

  function removeSelected() {
    if (selectedIndex < 0) return;
    const group = placed[selectedIndex];
    scene.remove(group);
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    placed.splice(selectedIndex, 1);
    placedData.splice(selectedIndex, 1);
    selectedIndex = -1;
    removeSelectionHelper();
    removeTransformGizmo();
    onSelectionChangeCb?.(-1);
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
  return { scene, camera, renderer, resize, render, dispose, addObject, clearObjects, resetView, frameAll, zoomBy, setSpeed, getSpeed, setNearClip, getNearClip, setFarClip, getFarClip, moveCamera, placed, placedData, start, stop, grid, axes, receiver, loader, setGridVisible, getGridVisible, setFloorVisible, getFloorVisible, select, deselect, getSelectedObject, getSelectedData, getSelectedIndex, setTransformMode, translateSelected, rotateSelected, scaleSelected, pickObject, updateSelectedPosition, removeSelected, getMapScale: () => currentMapScale };
}