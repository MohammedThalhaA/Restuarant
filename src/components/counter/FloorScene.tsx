"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { FloorStatus } from "@/lib/api-types";
import { TABLE_ANGLE, footprint, overlaps, snap, type Turn } from "@/lib/layout";
import { THREE, addLights, buildSet, disposeSet, floorMaterial, makeRenderer, outline } from "./floor3d";

export interface SceneTable {
  table: number;
  seats: number;
  x: number;
  z: number;
  turn: Turn;
  status: FloorStatus;
  occupied: boolean;
}

export interface LabelInfo {
  selected: boolean;
  dragging: boolean;
  /** while dragging: does the table fit where it would drop? */
  fits: boolean;
}

/** The camera looks at the floor from the front, a little from above (orthographic, so every table is the same size). */
const VIEW = new THREE.Vector3(0, 18.5, 25);
const LIFT = 0.32;
const FLOOR_Y0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

interface Drag {
  table: number;
  pointerId: number;
  startX: number;
  startY: number;
  offX: number;
  offZ: number;
  x: number;
  z: number;
  sx: number;
  sz: number;
  fits: boolean;
  moved: boolean;
}

interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  cam: THREE.OrthographicCamera;
  aim: (cx: number, cz: number, span: number) => void;
  sets: Map<number, { group: THREE.Group; key: string }>;
  marks: THREE.Group;
  dots: THREE.Points | null;
  ray: THREE.Raycaster;
}

/**
 * The counter's 3D floor plan. Live: tap a table to pick it. Editing: drag tables (they snap
 * to the grid and can't overlap), tap to pick. Draws on demand — no animation loop.
 */
export function FloorScene({ tables, selected, editing, zoom, fitKey, onSelect, onMove, renderLabel }: {
  tables: SceneTable[];
  selected: number | null;
  editing: boolean;
  /** 1 = the whole room fits; smaller shows more empty floor around it */
  zoom: number;
  /** when this changes the camera re-frames the room (switching rooms, adding tables …) */
  fitKey: string;
  onSelect: (table: number) => void;
  onMove?: (table: number, x: number, z: number) => void;
  renderLabel: (t: SceneTable, info: LabelInfo) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const drag = useRef<Drag | null>(null);
  const lastFit = useRef("");
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [labels, setLabels] = useState<{ table: number; x: number; y: number }[]>([]);
  /** mirrors the drag for rendering (the ref holds the live numbers) */
  const [dragView, setDragView] = useState<{ table: number; fits: boolean; step: number } | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  /* ---- create the renderer once ---- */
  useEffect(() => {
    const el = box.current!;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full";
    el.prepend(canvas);
    const renderer = makeRenderer(canvas);
    const scene = new THREE.Scene();
    const aim = addLights(scene);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), floorMaterial(66));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const marks = new THREE.Group();
    scene.add(marks);
    const cam = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 300);
    stage.current = { renderer, scene, cam, aim, sets: new Map(), marks, dots: null, ray: new THREE.Raycaster() };

    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width), h = Math.round(e.contentRect.height);
      if (w > 0 && h > 0) setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      const s = stage.current!;
      for (const { group } of s.sets.values()) disposeSet(group);
      s.marks.traverse((x) => x instanceof THREE.Mesh && x.geometry.dispose());
      s.dots?.geometry.dispose();
      floor.geometry.dispose();
      floor.material.map?.dispose();
      floor.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      stage.current = null;
    };
  }, []);

  /* ---- keep the scene in step with the tables, frame the camera, draw ---- */
  useLayoutEffect(() => {
    const s = stage.current;
    if (!s || !size) return;
    const d = drag.current;

    // tables: rebuild only the ones whose look changed
    const seen = new Set<number>();
    for (const t of tables) {
      seen.add(t.table);
      const key = `${t.seats}|${t.status}|${t.occupied}|${editing}`;
      let entry = s.sets.get(t.table);
      if (!entry || entry.key !== key) {
        if (entry) {
          s.scene.remove(entry.group);
          disposeSet(entry.group);
        }
        const group = buildSet({ seats: t.seats, status: t.status, occupied: t.occupied, glow: !editing });
        group.userData.table = t.table;
        s.scene.add(group);
        entry = { group, key };
        s.sets.set(t.table, entry);
      }
      const lifted = d?.moved && d.table === t.table;
      entry.group.position.set(lifted ? d.x : t.x, lifted ? LIFT : 0, lifted ? d.z : t.z);
      entry.group.rotation.y = TABLE_ANGLE + (t.turn === 90 ? Math.PI / 2 : 0) + (lifted ? 0.03 : 0);
    }
    for (const [n, { group }] of s.sets) {
      if (seen.has(n)) continue;
      s.scene.remove(group);
      disposeSet(group);
      s.sets.delete(n);
    }

    // outlines: picked table, and while dragging the old spot + where it would land
    for (const m of [...s.marks.children]) {
      s.marks.remove(m);
      m.traverse((x) => x instanceof THREE.Mesh && x.geometry.dispose());
    }
    const mark = (seats: number, turn: Turn, style: Parameters<typeof outline>[2], x: number, z: number) => {
      const o = outline(seats, turn, style);
      const holder = new THREE.Group();
      holder.add(o);
      holder.position.set(x, 0, z);
      holder.rotation.y = TABLE_ANGLE;
      s.marks.add(holder);
    };
    if (editing) {
      const sel = tables.find((t) => t.table === selected);
      if (sel && !(d?.moved && d.table === sel.table)) mark(sel.seats, sel.turn, "selected", sel.x, sel.z);
      const dt = d?.moved ? tables.find((t) => t.table === d.table) : undefined;
      if (d && dt) {
        mark(dt.seats, dt.turn, "was", dt.x, dt.z);
        mark(dt.seats, dt.turn, d.fits ? "drop" : "blocked", d.sx, d.sz);
      }
    }

    // camera: frame the whole room when asked to
    const fitNow = `${fitKey}|${size.w}x${size.h}|${zoom}|${editing}`;
    if (fitNow !== lastFit.current) {
      lastFit.current = fitNow;
      frame(s, tables, size, zoom, editing);
    }

    s.renderer.setSize(size.w, size.h, false);
    s.renderer.render(s.scene, s.cam);

    // label anchors → screen pixels
    const v = new THREE.Vector3();
    setLabels(
      tables.map((t) => {
        const lifted = d?.moved && d.table === t.table;
        v.set(lifted ? d.x : t.x, 1.9 + (lifted ? LIFT : 0), (lifted ? d.z : t.z) - 0.35).project(s.cam);
        return { table: t.table, x: ((v.x + 1) / 2) * size.w, y: ((1 - v.y) / 2) * size.h };
      }),
    );
  }, [tables, selected, editing, zoom, fitKey, size, dragView]);

  /* ---- pointer: pick, drag ---- */
  const floorAt = (clientX: number, clientY: number) => {
    const s = stage.current!, r = box.current!.getBoundingClientRect();
    s.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), s.cam);
    return s.ray.ray.intersectPlane(FLOOR_Y0, new THREE.Vector3());
  };
  const tableAt = (clientX: number, clientY: number) => {
    const s = stage.current;
    if (!s) return null;
    floorAt(clientX, clientY);
    const hit = s.ray.intersectObjects([...s.sets.values()].map((x) => x.group), true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && o.userData.table === undefined) o = o.parent;
    return (o?.userData.table as number | undefined) ?? null;
  };

  const begin = (table: number, e: ReactPointerEvent) => {
    const t = tables.find((x) => x.table === table);
    if (!t) return;
    if (!editing) {
      onSelect(table);
      return;
    }
    const p = floorAt(e.clientX, e.clientY);
    if (!p) return;
    box.current!.setPointerCapture(e.pointerId);
    drag.current = { table, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, offX: t.x - p.x, offZ: t.z - p.z, x: t.x, z: t.z, sx: t.x, sz: t.z, fits: true, moved: false };
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const table = tableAt(e.clientX, e.clientY);
    if (table !== null) begin(table, e);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) {
      const t = tableAt(e.clientX, e.clientY);
      if (t !== hover) setHover(t);
      return;
    }
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 5) return;
    const p = floorAt(e.clientX, e.clientY);
    if (!p) return;
    const t = tables.find((x) => x.table === d.table)!;
    d.moved = true;
    d.x = p.x + d.offX;
    d.z = p.z + d.offZ;
    d.sx = snap(d.x);
    d.sz = snap(d.z);
    d.fits = !tables.some((o) => o.table !== d.table && overlaps({ seats: t.seats, turn: t.turn, x: d.sx, z: d.sz }, o));
    const view = { table: d.table, fits: d.fits };
    setDragView((v) => ({ ...view, step: (v?.step ?? 0) + 1 }));
  };

  const finish = (e: ReactPointerEvent, cancelled = false) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    if (box.current?.hasPointerCapture(e.pointerId)) box.current.releasePointerCapture(e.pointerId);
    if (!d.moved) onSelect(d.table);
    else if (!cancelled && d.fits) {
      onSelect(d.table);
      onMove?.(d.table, d.sx, d.sz);
    }
    setDragView(null);
  };

  return (
    <div
      ref={box}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => finish(e)}
      onPointerCancel={(e) => finish(e, true)}
      onPointerLeave={() => setHover(null)}
      className={`absolute inset-0 touch-none select-none ${dragView ? "cursor-grabbing" : hover !== null ? (editing ? "cursor-grab" : "cursor-pointer") : ""}`}
    >
      {labels.map((l) => {
        const t = tables.find((x) => x.table === l.table);
        if (!t) return null;
        const dragging = dragView?.table === t.table;
        return (
          <div
            key={l.table}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              begin(t.table, e);
            }}
            className={`absolute -translate-x-1/2 -translate-y-full ${dragging || selected === t.table ? "z-20" : "z-10"} ${editing ? "cursor-grab" : "cursor-pointer"}`}
            style={{ left: l.x, top: l.y }}
          >
            {renderLabel(t, { selected: selected === t.table, dragging, fits: dragging ? dragView.fits : true })}
          </div>
        );
      })}
    </div>
  );
}

/** Points the camera so every table (and its label) fits the card. */
function frame(s: Stage, tables: SceneTable[], size: { w: number; h: number }, zoom: number, editing: boolean) {
  const aspect = size.w / size.h;
  const pts: THREE.Vector3[] = [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const c = Math.cos(TABLE_ANGLE), sn = Math.sin(TABLE_ANGLE);
  for (const t of tables) {
    const f = footprint(t.seats, t.turn);
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      // footprint corner on the table's own axes → floor
      const lu = (u * f.w) / 2, lv = (w * f.d) / 2;
      const x = t.x + lu * c + lv * sn, z = t.z - lu * sn + lv * c;
      pts.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 2.5, z));
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
  }
  if (!tables.length) {
    [minX, maxX, minZ, maxZ] = [-6, 6, -5, 5];
    for (const [x, z] of [[-6, -5], [6, -5], [6, 5], [-6, 5]]) pts.push(new THREE.Vector3(x, 0, z));
  }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  s.cam.position.set(cx, 0, cz).add(VIEW);
  s.cam.lookAt(cx, 0, cz);
  s.cam.updateMatrixWorld();

  let vx0 = Infinity, vx1 = -Infinity, vy0 = Infinity, vy1 = -Infinity;
  for (const p of pts) {
    p.applyMatrix4(s.cam.matrixWorldInverse);
    vx0 = Math.min(vx0, p.x);
    vx1 = Math.max(vx1, p.x);
    vy0 = Math.min(vy0, p.y);
    vy1 = Math.max(vy1, p.y);
  }
  const pad = editing ? 2.4 : 0.8;
  let halfW = (vx1 - vx0) / 2 + pad, halfH = (vy1 - vy0) / 2 + pad;
  if (halfW / halfH < aspect) halfW = halfH * aspect;
  else halfH = halfW / aspect;
  if (halfW < 7) [halfW, halfH] = [7, 7 / aspect];
  halfW /= zoom;
  halfH /= zoom;
  const mx = (vx0 + vx1) / 2, my = (vy0 + vy1) / 2;
  Object.assign(s.cam, { left: mx - halfW, right: mx + halfW, top: my + halfH, bottom: my - halfH });
  s.cam.updateProjectionMatrix();

  const span = Math.max(maxX - minX, maxZ - minZ) / 2 + 4 + (editing ? 6 / zoom : 0);
  s.aim(cx, cz, span);

  // snap-dot grid while editing
  if (s.dots) {
    s.scene.remove(s.dots);
    s.dots.geometry.dispose();
    s.dots = null;
  }
  if (editing) {
    const r = span + 8, step = 1.15, list: number[] = [];
    const sx = Math.round((cx - r) / step) * step, sz = Math.round((cz - r) / step) * step;
    for (let x = sx; x <= cx + r; x += step) for (let z = sz; z <= cz + r; z += step) list.push(x, 0.01, z);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
    s.dots = new THREE.Points(g, dotMaterial());
    s.scene.add(s.dots);
  }
}

let dotMat: THREE.PointsMaterial | undefined;
function dotMaterial() {
  if (!dotMat) {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(16, 16, 14, 0, Math.PI * 2);
    g.fill();
    dotMat = new THREE.PointsMaterial({ color: "#a9b98f", size: 4.5, sizeAttenuation: false, map: new THREE.CanvasTexture(c), transparent: true, alphaTest: 0.4, depthWrite: false });
  }
  return dotMat;
}
