/**
 * Cairo Taxi 4.0 — mount the taxi model inside the game's own Taxi class.
 *
 * `src/taxi.js` keeps a single `root` TransformNode at road level (it writes
 * `root.position.y = bodyY - 0.58`) and hangs every visual under it, with the
 * wheels as local-space nodes. The lab page instead drives the model straight
 * from `car.syncVisual()` / `car.wheelTransforms()`, which are world-space.
 *
 * This adapter bridges the two without touching either side:
 *
 *   import { mountTaxi } from './vehicle/taxi-mount.js';
 *   this.taxi = mountTaxi(BABYLON, scene, this.root, { materials: {...} });
 *   this.meshes = this.taxi.meshes;
 *
 *   // inside syncVisual(), where the wheels are placed today:
 *   this.taxi.setWheelLocals(localPositions, steerAngles, spinAngles);
 *
 * The model is built with a zero ride offset because the root is already on
 * the road, so nothing has to know about the centre of mass.
 */
import { buildTaxi } from './taxi-model.js';

/**
 * @param {object} BABYLON  the namespace object (MeshBuilder, Mesh, TransformNode,
 *                          VertexData, StandardMaterial, Color3, DynamicTexture,
 *                          Texture, Quaternion)
 * @param {object} scene
 * @param {object} root     the node the game already positions and rotates
 * @param {object} [opts]   { materials, color, plate, signText, merge, wheelOffset }
 *                          materials: swap in the game's PBR materials, keyed
 *                          body / glass / trim / chrome / lamp / tail /
 *                          indicator / plate / tyre / rim / checker / sign
 */
export function mountTaxi(BABYLON, scene, root, opts = {}) {
  const taxi = buildTaxi(BABYLON, scene, { ...opts, rideHeight: 0 });

  taxi.body.parent = root;
  taxi.body.position.set(0, 0, 0);
  taxi.body.rotationQuaternion = new BABYLON.Quaternion(0, 0, 0, 1);

  // the wheels are local to the root, exactly like the game's own nodes
  for (const w of taxi.wheels) w.parent = root;

  const q = new BABYLON.Quaternion();
  return {
    ...taxi,
    /**
     * @param {Array<{x,y,z}>} locals  wheel centres in root space
     * @param {number[]} steer         radians, per wheel
     * @param {number[]} spin          radians, per wheel
     */
    setWheelLocals(locals, steer, spin) {
      for (let i = 0; i < 4; i++) {
        const node = taxi.wheels[i];
        const p = locals[i];
        node.position.set(p.x, p.y, p.z);
        BABYLON.Quaternion.RotationYawPitchRollToRef(steer[i] || 0, spin[i] || 0, 0, q);
        node.rotationQuaternion = q.clone();
      }
    },
    setWheelVisibility(on) {
      for (const w of taxi.wheels) w.setEnabled(on);
    },
  };
}

/**
 * Everything a modular `@babylonjs/core` bundle has to hand the model.
 * Use it when there is no global BABYLON object:
 *
 *   import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
 *   import { Mesh } from '@babylonjs/core/Meshes/mesh';
 *   ...
 *   const BABYLON = { MeshBuilder, Mesh, TransformNode, VertexData,
 *                     StandardMaterial, Color3, DynamicTexture, Texture, Quaternion };
 *
 * (exported only as a checklist — pass your own imports, this file never
 * imports Babylon itself)
 */
export const REQUIRED_BABYLON_MEMBERS = [
  'MeshBuilder.CreateBox',
  'MeshBuilder.CreateCylinder',
  'MeshBuilder.CreateTorus',
  'MeshBuilder.CreateDisc',
  'Mesh',
  'Mesh.MergeMeshes',
  'TransformNode',
  'VertexData',
  'VertexData.ComputeNormals',
  'StandardMaterial',
  'Color3',
  'Color3.FromHexString',
  'DynamicTexture',
  'Texture.WRAP_ADDRESSMODE',
  'Quaternion',
  'Quaternion.RotationYawPitchRoll',
  'Quaternion.RotationYawPitchRollToRef',
];
