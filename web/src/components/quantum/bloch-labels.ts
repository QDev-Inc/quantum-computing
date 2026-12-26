import * as THREE from "three";

/**
 * Where the 3D Bloch sphere's six ket labels go, in the canvas's own pixels.
 *
 * The labels are HTML over a square canvas that clips at its edge, and the
 * sphere turns under the reader's hand, so any label can end up at any edge.
 * Two things keep all six whole at every angle: the camera stands far enough
 * back that a label's anchor always projects inside the box, and the anchor is
 * then held in from the edge by half the label's own size.
 */

/** Labels sit just past the ends of the axes, which reach 1.15. */
const LABEL_RADIUS = 1.22;

/** Bloch +Z is three's +Y (up) and Bloch +Y is three's +Z; see bloch-sphere-3d. */
export const KET_LABELS: { pos: [number, number, number]; text: string }[] = [
  { pos: [0, LABEL_RADIUS, 0], text: "|0⟩" },
  { pos: [0, -LABEL_RADIUS, 0], text: "|1⟩" },
  { pos: [LABEL_RADIUS, 0, 0], text: "|+⟩" },
  { pos: [-LABEL_RADIUS, 0, 0], text: "|−⟩" },
  { pos: [0, 0, LABEL_RADIUS], text: "|i⟩" },
  { pos: [0, 0, -LABEL_RADIUS], text: "|−i⟩" },
];

export const CAMERA_FOV = 45;

/** The opening view: from the front right, a little above the equator. */
export const CAMERA_POSITION: [number, number, number] = [1.88, 1.41, 2.59];

/** Font size of every label. Fixed: scaled by depth, the same six labels varied threefold. */
export const LABEL_FONT_PX = 11;

/** Half of the widest label ("|−i⟩", four monospace characters), and half a line. */
export const LABEL_HALF_WIDTH = 14;
export const LABEL_HALF_HEIGHT = 8;

const projected = new THREE.Vector3();

/** The centre of a label anchored at `anchor`, held inside a width x height box. */
export function labelScreenPosition(
  anchor: THREE.Vector3,
  camera: THREE.Camera,
  size: { width: number; height: number },
): [number, number] {
  projected.copy(anchor).project(camera);
  const x = ((projected.x + 1) / 2) * size.width;
  const y = ((1 - projected.y) / 2) * size.height;
  return [
    THREE.MathUtils.clamp(x, LABEL_HALF_WIDTH, size.width - LABEL_HALF_WIDTH),
    THREE.MathUtils.clamp(y, LABEL_HALF_HEIGHT, size.height - LABEL_HALF_HEIGHT),
  ];
}
