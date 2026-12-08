"use client";

import { useEffect, useRef } from "react";
import type { FloorStatus } from "@/lib/api-types";
import { tableLength, type Turn } from "@/lib/layout";
import { THREE, addLights, buildSet, disposeSet, floorMaterial, makeRenderer } from "./floor3d";

/** A close-up of one table set, drawn once each time its look changes. */
export function TableStage({ seats, status, occupied, turn = 0, glow = true }: {
  seats: number;
  status: FloorStatus;
  occupied: boolean;
  turn?: Turn;
  glow?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const draw = useRef<((o: { seats: number; status: FloorStatus; occupied: boolean; turn: Turn; glow: boolean }) => void) | null>(null);

  useEffect(() => {
    const el = box.current!;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full";
    el.prepend(canvas);
    const renderer = makeRenderer(canvas);
    const scene = new THREE.Scene();
    addLights(scene, 1024)(0, 0, 5);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(7, 64), floorMaterial(2.4));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    let set: THREE.Group | null = null;
    let last: Parameters<NonNullable<typeof draw.current>>[0] | null = null;

    const paint = () => {
      if (!last) return;
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      // longer tables: step back so the whole set stays in view
      const k = Math.max(1, tableLength(last.seats) / 1.46) ** 0.62;
      cam.position.set(4.2 * k, 4.6 * k, 5.6 * k);
      cam.lookAt(0, 0.3, 0.2);
      cam.updateProjectionMatrix();
      renderer.render(scene, cam);
    };
    draw.current = (o) => {
      if (set) {
        scene.remove(set);
        disposeSet(set);
      }
      set = buildSet({ seats: o.seats, status: o.status, occupied: o.occupied, glow: o.glow });
      set.rotation.y = o.turn === 90 ? Math.PI / 2 : 0;
      scene.add(set);
      last = o;
      paint();
    };
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (set) disposeSet(set);
      floor.geometry.dispose();
      floor.material.map?.dispose();
      floor.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      draw.current = null;
    };
  }, []);

  useEffect(() => {
    draw.current?.({ seats, status, occupied, turn, glow });
  }, [seats, status, occupied, turn, glow]);

  return <div ref={box} aria-hidden="true" className="absolute inset-0" />;
}
