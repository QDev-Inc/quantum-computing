/**
 * @jest-environment jsdom
 *
 * The 3D sphere's ket labels. |0⟩ used to sit wholly above the 180px box, which
 * clips, and |−⟩ broke across two lines; on one page the same label could be
 * three times the size of another. jsdom has no WebGL, so the placement rule is
 * tested as arithmetic, over every angle the reader can turn the sphere to, and
 * the component is rendered with R3F stubbed to show that it uses the rule.
 */
import "@testing-library/jest-dom";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import * as THREE from "three";
import {
  CAMERA_FOV,
  CAMERA_POSITION,
  KET_LABELS,
  LABEL_FONT_PX,
  LABEL_HALF_HEIGHT,
  LABEL_HALF_WIDTH,
  labelScreenPosition,
} from "@/components/quantum/bloch-labels";
import { SPHERE_PX } from "@/components/quantum/bloch-sphere-3d-lazy";
import BlochSphere3D from "@/components/quantum/bloch-sphere-3d";

type HtmlProps = Record<string, unknown> & { children: ReactNode };
const htmlProps: HtmlProps[] = [];
const canvasProps: Record<string, unknown>[] = [];

jest.mock("@react-three/fiber", () => ({
  Canvas: ({ children, ...props }: { children: ReactNode }) => {
    canvasProps.push(props);
    return <>{children}</>;
  },
  useFrame: () => {},
  useThree: () => () => {},
}));
jest.mock("@react-three/drei", () => ({
  Html: (props: HtmlProps) => {
    htmlProps.push(props);
    return <>{props.children}</>;
  },
  Line: () => null,
  OrbitControls: () => null,
}));

const BOX = { width: SPHERE_PX, height: SPHERE_PX };

function cameraAt(position: THREE.Vector3): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1);
  camera.position.copy(position);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

/** The opening view, then the whole orbit in 15 degree steps, poles nearly included. */
function everyView(): THREE.PerspectiveCamera[] {
  const opening = new THREE.Vector3(...CAMERA_POSITION);
  const views = [cameraAt(opening)];
  for (let polar = 1; polar < 180; polar += 14.8) {
    for (let azimuth = 0; azimuth < 360; azimuth += 15) {
      views.push(
        cameraAt(
          new THREE.Vector3().setFromSphericalCoords(
            opening.length(),
            THREE.MathUtils.degToRad(polar),
            THREE.MathUtils.degToRad(azimuth),
          ),
        ),
      );
    }
  }
  return views;
}

describe("the 3D sphere's labels", () => {
  it("names all six poles", () => {
    expect(KET_LABELS.map((l) => l.text)).toEqual(["|0⟩", "|1⟩", "|+⟩", "|−⟩", "|i⟩", "|−i⟩"]);
  });

  it("keeps all six inside the box from every angle, and beside their axis", () => {
    for (const camera of everyView()) {
      for (const { pos, text } of KET_LABELS) {
        const anchor = new THREE.Vector3(...pos);
        const [x, y] = labelScreenPosition(anchor, camera, BOX);
        const where = `${text} from ${camera.position.toArray().map((n) => n.toFixed(2))}`;
        expect({ where, inside: x - LABEL_HALF_WIDTH >= 0 && x + LABEL_HALF_WIDTH <= BOX.width }).toEqual({ where, inside: true });
        expect({ where, inside: y - LABEL_HALF_HEIGHT >= 0 && y + LABEL_HALF_HEIGHT <= BOX.height }).toEqual({ where, inside: true });
        // Holding a label in from the edge moves it by a few pixels at most, so
        // it still reads as the name of its own pole.
        const p = anchor.project(camera);
        const px = ((p.x + 1) / 2) * BOX.width;
        const py = ((1 - p.y) / 2) * BOX.height;
        expect(Math.hypot(px - x, py - y)).toBeLessThan(6);
      }
    }
  });

  it("allows for the widest label at the font size drawn", () => {
    const widest = Math.max(...KET_LABELS.map((l) => [...l.text].length));
    // JetBrains Mono advances 0.6em a character.
    expect(LABEL_HALF_WIDTH * 2).toBeGreaterThanOrEqual(widest * 0.6 * LABEL_FONT_PX);
    expect(LABEL_HALF_HEIGHT * 2).toBeGreaterThanOrEqual(LABEL_FONT_PX);
  });

  it("is what the sphere draws: one line, one size, placed by the rule", () => {
    // The scene's own elements (mesh, group) are unknown to the DOM renderer.
    const quiet = jest.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(<BlochSphere3D state={[[1, 0], [0, 0]]} />);
    quiet.mockRestore();

    expect(canvasProps[0].camera).toEqual({ position: CAMERA_POSITION, fov: CAMERA_FOV });
    expect(htmlProps.map((p) => p.position)).toEqual(KET_LABELS.map((l) => l.pos));
    for (const props of htmlProps) {
      expect(props.distanceFactor).toBeUndefined();
      const el = new THREE.Object3D();
      el.position.set(...(props.position as [number, number, number]));
      el.updateMatrixWorld();
      const place = props.calculatePosition as (e: THREE.Object3D, c: THREE.Camera, s: typeof BOX) => number[];
      const camera = cameraAt(new THREE.Vector3(...CAMERA_POSITION));
      expect(place(el, camera, BOX)).toEqual(labelScreenPosition(el.position, camera, BOX));
    }
    const spans = [...container.querySelectorAll("span")];
    expect(spans.map((s) => s.textContent)).toEqual(KET_LABELS.map((l) => l.text));
    for (const span of spans) {
      expect(span).toHaveClass("whitespace-nowrap");
      expect(span).toHaveStyle({ fontSize: `${LABEL_FONT_PX}px` });
    }
  });
});
