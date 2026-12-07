"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Line } from "@react-three/drei";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * The welcome page's two 3D figures, drawn in three.js where photographs used
 * to sit: a dilution refrigerator (the "chandelier" of a superconducting
 * quantum computer) and a wireframe Bloch sphere over interference ripples.
 *
 * Both follow the Quantum Design System: one ink on the canvas, solids in the
 * satin body the QDEV mark wears, everything else a hairline. Each turns
 * slowly about its vertical axis at the mark's own speed and does nothing
 * else. The turn stops when the figure is off screen, when the reader pauses
 * it, and under reduced motion (see scene-frame.tsx, which owns all three).
 *
 * This module is reached only through scene-frame's dynamic import, so
 * three.js stays out of the main bundle and never runs on the server.
 */

export type SceneKind = "fridge" | "bloch";

type Pt = [number, number, number];

/** The QDEV mark's turn, in radians per second. */
const TURN = 0.07;

function Turntable({ active, children }: { active: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    // dt is clamped so a tab that was asleep does not snap the figure round.
    if (active && ref.current) ref.current.rotation.y += Math.min(dt, 0.1) * TURN;
  });
  return <group ref={ref}>{children}</group>;
}

/**
 * A soft studio for the solids to reflect, built in the browser from three's
 * own procedural room, so no image is fetched for it. Without something to
 * reflect, a near-black body is a flat silhouette; with it, each plate's edge
 * and face take a different grey and the figure reads as an object.
 */
function Studio({ intensity }: { intensity: number }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const env = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return texture;
  }, [gl]);
  useEffect(() => () => env.dispose(), [env]);
  // A still figure draws only on demand, so ask for a frame once the studio
  // is in place and whenever the theme changes its strength.
  useEffect(() => {
    invalidate();
  }, [env, intensity, invalidate]);
  return <Environment map={env} environmentIntensity={intensity} />;
}

function circle(r: number, y: number, segments = 96): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    pts.push([r * Math.cos(t), y, r * Math.sin(t)]);
  }
  return pts;
}

/** Points evenly spaced on a ring, starting at `phase`. */
function ring(n: number, r: number, y: number, phase = 0): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = phase + (i / n) * Math.PI * 2;
    return [r * Math.cos(t), y, r * Math.sin(t)] as Pt;
  });
}

/** A vertical helix: a coiled line standing between two plates. */
function helix(cx: number, cz: number, y0: number, y1: number, r: number, turns: number): Pt[] {
  const pts: Pt[] = [];
  const steps = turns * 14;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = u * turns * Math.PI * 2;
    pts.push([cx + r * Math.cos(t), y0 + (y1 - y0) * u, cz + r * Math.sin(t)]);
  }
  return pts;
}

/** A coil wound round a hanging curve: the looped cable under the last plate. */
function hangingCoil(halfSpan: number, yTop: number, sag: number, r: number, turns: number): Pt[] {
  const pts: Pt[] = [];
  const steps = turns * 10;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = -halfSpan + 2 * halfSpan * u;
    // A parabola is close enough to a catenary at this sag.
    const y = yTop - sag * (1 - (2 * u - 1) ** 2);
    const t = u * turns * Math.PI * 2;
    pts.push([x, y + r * Math.cos(t), r * Math.sin(t)]);
  }
  return pts;
}

function arc(from: Pt, via: Pt, to: Pt, segments = 40): Pt[] {
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(...from),
    new THREE.Vector3(...via),
    new THREE.Vector3(...to)
  );
  return curve.getPoints(segments).map((p) => [p.x, p.y, p.z] as Pt);
}

function Solid({ ink }: { ink: string }) {
  // The satin body the QDEV mark wears: fairly rough, with enough sheen that
  // each face picks up a different part of the studio.
  return <meshStandardMaterial color={ink} roughness={0.38} metalness={0.6} />;
}

// The plates of the refrigerator, top to bottom: each stage is colder and,
// broadly, smaller than the one above it.
const PLATES = [
  { y: 1.05, r: 1.3, h: 0.055 },
  { y: 0.56, r: 1.02, h: 0.04 },
  { y: 0.2, r: 1.1, h: 0.04 },
  { y: -0.04, r: 0.98, h: 0.035 },
  { y: -0.44, r: 0.98, h: 0.05 },
];
const TOP = 2.45;

function Fridge({ ink }: { ink: string }) {
  const g = useMemo(() => {
    const posts: { from: Pt; to: Pt }[] = [];
    for (let i = 0; i < PLATES.length - 1; i++) {
      const a = PLATES[i];
      const b = PLATES[i + 1];
      const r = Math.min(a.r, b.r) * 0.84;
      for (const [x, , z] of ring(6, r, 0, Math.PI / 6)) {
        posts.push({ from: [x, a.y, z], to: [x, b.y, z] });
      }
    }

    // The support frame above the top plate: struts rising from its rim to a
    // small ring, each braced by a diagonal to its neighbour.
    const rim = ring(12, PLATES[0].r * 0.93, PLATES[0].y);
    const crown = ring(12, 0.34, TOP);
    const struts: Pt[][] = [];
    rim.forEach((p, i) => {
      struts.push([p, crown[i]]);
      struts.push([p, crown[(i + 2) % 12]]);
    });

    // Long cables that leave the top, swing wide and come back in lower down.
    const cables = ring(8, 1, 0, 0.2).map(([x, , z]) =>
      arc([x * 0.45, TOP, z * 0.45], [x * 1.85, 1.5, z * 1.85], [x * PLATES[2].r, PLATES[2].y, z * PLATES[2].r])
    );

    // Two rails down the centre with rungs between them, like a ladder.
    const rails: Pt[][] = [-0.11, 0.11].map((x) => [
      [x, PLATES[1].y, 0],
      [x, TOP, 0],
    ]);
    const rungs: number[] = [];
    for (let y = PLATES[0].y + 0.14; y < TOP - 0.05; y += 0.115) rungs.push(y);

    const coils = ring(8, 0.72, 0, 0.1).map(([x, , z]) =>
      helix(x, z, PLATES[4].y + 0.03, PLATES[3].y - 0.02, 0.045, 9)
    );

    return {
      posts,
      struts,
      cables,
      rails,
      rungs,
      coils,
      loop: hangingCoil(0.56, PLATES[4].y - 0.03, 0.4, 0.028, 46),
      crown: circle(0.34, TOP),
      cans: ring(10, 0.46, PLATES[2].y + 0.1),
      lugs: ring(6, PLATES[2].r * 0.9, PLATES[2].y - 0.07, 0.26),
      stubs: ring(4, 0.42, (PLATES[3].y + PLATES[4].y) / 2, 0.5),
    };
  }, []);

  return (
    <group position={[0, -0.6, 0]}>
      {PLATES.map((p) => (
        <mesh key={p.y} position={[0, p.y, 0]}>
          <cylinderGeometry args={[p.r, p.r, p.h, 96]} />
          <Solid ink={ink} />
        </mesh>
      ))}

      {g.posts.map(({ from, to }, i) => (
        <mesh key={i} position={[from[0], (from[1] + to[1]) / 2, from[2]]}>
          <cylinderGeometry args={[0.017, 0.017, Math.abs(from[1] - to[1]), 10]} />
          <Solid ink={ink} />
        </mesh>
      ))}

      {/* Components on the middle stage: a ring of cans round a centre block,
          and lugs hanging under the stage's rim. */}
      {g.cans.map((p, i) => (
        <mesh key={i} position={p}>
          <cylinderGeometry args={[0.055, 0.055, 0.17, 20]} />
          <Solid ink={ink} />
        </mesh>
      ))}
      <mesh position={[0, PLATES[2].y + 0.09, 0]}>
        <boxGeometry args={[0.3, 0.14, 0.3]} />
        <Solid ink={ink} />
      </mesh>
      {g.lugs.map((p, i) => (
        <mesh key={i} position={p} rotation={[0, -Math.atan2(p[2], p[0]), 0]}>
          <boxGeometry args={[0.1, 0.07, 0.16]} />
          <Solid ink={ink} />
        </mesh>
      ))}

      {/* The coldest stage: coils standing between the last two plates, short
          stubs among them, and the sample block hanging at the centre. */}
      {g.stubs.map((p, i) => (
        <mesh key={i} position={p}>
          <cylinderGeometry args={[0.04, 0.04, 0.3, 16]} />
          <Solid ink={ink} />
        </mesh>
      ))}
      <mesh position={[0, PLATES[3].y - 0.16, 0]}>
        <boxGeometry args={[0.24, 0.26, 0.24]} />
        <Solid ink={ink} />
      </mesh>

      {g.rungs.map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.014, 0.014, 0.26, 8]} />
          <Solid ink={ink} />
        </mesh>
      ))}

      {g.rails.map((pts, i) => (
        <Line key={i} points={pts} color={ink} lineWidth={1.25} />
      ))}
      <Line points={g.crown} color={ink} lineWidth={1} />
      {g.struts.map((pts, i) => (
        <Line key={i} points={pts} color={ink} lineWidth={1} transparent opacity={i % 2 ? 0.5 : 0.85} />
      ))}
      {g.cables.map((pts, i) => (
        <Line key={i} points={pts} color={ink} lineWidth={1} transparent opacity={0.5} />
      ))}
      {g.coils.map((pts, i) => (
        <Line key={i} points={pts} color={ink} lineWidth={1} transparent opacity={0.85} />
      ))}
      <Line points={g.loop} color={ink} lineWidth={1} transparent opacity={0.7} />
    </group>
  );
}

// The state the sphere shows: tipped off the pole and turned toward the
// viewer, so the arrow never lies along a drawn line.
const STATE_THETA = (52 * Math.PI) / 180;
const STATE_PHI = (-128 * Math.PI) / 180;

function Bloch({ ink }: { ink: string }) {
  const g = useMemo(() => {
    const meridians: Pt[][] = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI;
      const pts: Pt[] = [];
      for (let i = 0; i <= 96; i++) {
        const t = (i / 96) * Math.PI * 2;
        pts.push([Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)]);
      }
      meridians.push(pts);
    }
    const parallels = [-60, -40, -20, 0, 20, 40, 60].map((deg) => {
      const lat = (deg * Math.PI) / 180;
      return { deg, pts: circle(Math.cos(lat), Math.sin(lat)) };
    });

    const tip = new THREE.Vector3(
      Math.sin(STATE_THETA) * Math.cos(STATE_PHI),
      Math.cos(STATE_THETA),
      Math.sin(STATE_THETA) * Math.sin(STATE_PHI)
    );
    const head = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip);

    // Ripples on the floor under the sphere, fading as they spread.
    const ripples = Array.from({ length: 13 }, (_, i) => {
      const r = 0.28 + i * 0.21;
      return { pts: circle(r, -1.42, 128), opacity: 0.5 * (1 - i / 13) ** 1.4 + 0.04 };
    });

    return { meridians, parallels, tip, head, ripples };
  }, []);

  const shaft = g.tip.clone().multiplyScalar(0.9);
  const cone = g.tip.clone().multiplyScalar(0.93);

  return (
    <group position={[0, 0.16, 0]}>
      {g.meridians.map((pts, i) => (
        <Line key={i} points={pts} color={ink} lineWidth={1} transparent opacity={0.5} />
      ))}
      {g.parallels.map(({ deg, pts }) => (
        <Line key={deg} points={pts} color={ink} lineWidth={1} transparent opacity={deg === 0 ? 0.9 : 0.5} />
      ))}
      <Line points={[[0, -1.12, 0], [0, 1.12, 0]]} color={ink} lineWidth={1} transparent opacity={0.35} />

      {/* The state vector: a line from the centre to a point on the sphere,
          with a solid head. */}
      <Line points={[[0, 0, 0], [shaft.x, shaft.y, shaft.z]]} color={ink} lineWidth={2} />
      <mesh position={cone} quaternion={g.head}>
        <coneGeometry args={[0.05, 0.16, 20]} />
        <meshBasicMaterial color={ink} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.035, 16, 16]} />
        <meshBasicMaterial color={ink} />
      </mesh>

      {g.ripples.map(({ pts, opacity }, i) => (
        <Line key={i} points={pts} color={ink} lineWidth={1} transparent opacity={opacity} />
      ))}
    </group>
  );
}

const CAMERA: Record<SceneKind, { position: Pt; target: Pt; fov: number }> = {
  // From a little below, looking up into the plates, as the photograph did.
  fridge: { position: [0, -0.5, 7.3], target: [0, 0.32, 0], fov: 30 },
  // From a little above, so the ripples open into ellipses under the sphere.
  bloch: { position: [0, 1.05, 7], target: [0, -0.22, 0], fov: 30 },
};

export default function WelcomeScene({
  kind,
  ink,
  dark,
  active,
  onDrawn,
}: {
  kind: SceneKind;
  /** The theme's ink, as a colour three.js can parse. */
  ink: string;
  dark: boolean;
  /** Turn the figure. False renders one still frame and then stops drawing. */
  active: boolean;
  /** Called once the first frame is on screen, so the poster can step aside. */
  onDrawn?: () => void;
}) {
  const cam = CAMERA[kind];
  return (
    <Canvas
      // "demand" draws once and then only when something invalidates it, so a
      // still figure costs nothing.
      frameloop={active ? "always" : "demand"}
      dpr={[1, 2]}
      camera={{ position: cam.position, fov: cam.fov }}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ camera, gl, scene }) => {
        camera.lookAt(...cam.target);
        // Draw once before telling the frame, so the poster is never swapped
        // for an empty canvas.
        gl.render(scene, camera);
        onDrawn?.();
      }}
    >
      {/* One key from the upper left over the studio's soft fill. The dark
          theme's body is near white, so it needs far less of both. Only the
          refrigerator has solids to light. */}
      {kind === "fridge" && (
        <>
          <Studio intensity={dark ? 0.55 : 1.15} />
          <directionalLight position={[-3.5, 4.5, 5]} intensity={dark ? 0.9 : 3} />
        </>
      )}
      <Turntable active={active}>{kind === "fridge" ? <Fridge ink={ink} /> : <Bloch ink={ink} />}</Turntable>
    </Canvas>
  );
}
