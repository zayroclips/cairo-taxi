/* b413 (المرحلة ١): مشهد الحلبة — شريط أصفر على الأرض + حواجز على الجانبين + بوابات. */
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Mesh } from '@babylonjs/core/Meshes/mesh';

function ribbon(name, pts, scene, halfWidth, y, mat) {
  const n = pts.length;
  const positions = new Float32Array(n * 2 * 3);
  const indices = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    positions[i * 6 + 0] = a.x + nx * halfWidth;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = a.z + nz * halfWidth;
    positions[i * 6 + 3] = a.x - nx * halfWidth;
    positions[i * 6 + 4] = y;
    positions[i * 6 + 5] = a.z - nz * halfWidth;
  }
  for (let i = 0; i < n - 1; i++) {
    const v = i * 2;
    indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = [];
  VertexData.ComputeNormals(positions, indices, vd.normals);
  vd.applyToMesh(m, true);
  m.material = mat;
  m.isPickable = false;
  return m;
}

export function buildTrackMeshes(scene, track, opts = {}) {
  const width = opts.width || 9;
  const root = [];
  const lineMat = new StandardMaterial('raceTrackLine', scene);
  lineMat.diffuseColor = new Color3(1, 0.78, 0.15);
  lineMat.emissiveColor = new Color3(0.55, 0.42, 0.06);
  lineMat.specularColor = new Color3(0, 0, 0);
  lineMat.zOffset = -2;
  root.push(ribbon('raceTrackLine', track.pts, scene, 0.35, 0.06, lineMat));

  const wallMat = new StandardMaterial('raceBarrier', scene);
  wallMat.diffuseColor = new Color3(0.92, 0.92, 0.88);
  wallMat.emissiveColor = new Color3(0.12, 0.12, 0.12);
  wallMat.specularColor = new Color3(0, 0, 0);
  for (const side of [1, -1]) {
    const off = track.pts.map((p, i) => {
      const a = track.pts[i], b = track.pts[(i + 1) % track.pts.length];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
      return { x: a.x + (-dz / len) * (width / 2) * side, z: a.z + (dx / len) * (width / 2) * side };
    });
    root.push(ribbon('raceBarrier' + (side > 0 ? 'L' : 'R'), off, scene, 0.18, 0.35, wallMat));
  }

  const gateMat = new StandardMaterial('raceGateMat', scene);
  gateMat.diffuseColor = new Color3(0.2, 0.95, 0.55);
  gateMat.emissiveColor = new Color3(0.1, 0.5, 0.25);
  gateMat.specularColor = new Color3(0, 0, 0);
  const postMat = new StandardMaterial('raceGatePost', scene);
  postMat.diffuseColor = new Color3(0.9, 0.9, 0.9);
  for (const g of track.gates) {
    const yaw = Math.atan2(g.dx, g.dz);
    const bar = MeshBuilder.CreateBox('raceGate' + g.i, { width: width * 0.92, height: 0.28, depth: 0.28 }, scene);
    bar.position.set(g.x, 3.4, g.z);
    bar.rotation.y = yaw;
    bar.material = gateMat;
    bar.isPickable = false;
    root.push(bar);
    for (const s of [-1, 1]) {
      const post = MeshBuilder.CreateBox('raceGatePost' + g.i + s, { width: 0.22, height: 3.4, depth: 0.22 }, scene);
      post.position.set(g.x + Math.cos(yaw) * (width / 2) * s, 1.7, g.z - Math.sin(yaw) * (width / 2) * s);
      post.material = postMat;
      post.isPickable = false;
      root.push(post);
    }
  }
  return { meshes: root, dispose: () => { for (const m of root) { try { m.dispose(); } catch (e) {} } } };
}
