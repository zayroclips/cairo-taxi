// تاكسي القاهرة: هيكل بصري + فيزياء Rapier raycast (4 عجلات مستقلة + تعليق)
import RAPIER from '@dimforge/rapier3d-compat';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { taxiSignTex, plateTex } from './tex.js';

const WHEEL_R = 0.31, WHEEL_W = 0.22;
const WHEEL_X = 0.84, WHEEL_Z = 1.34;

export class Taxi {
  constructor(scene, world, quality, start = { x: -8, z: 70, yaw: Math.PI }) {
    this.scene = scene; this.world = world;
    this.speed = 0; this.steerAngle = 0; this.engineRPM = 0;
    this.wheelRot = [0, 0, 0, 0];

    // ---------- الجسم البصري ----------
    const root = new TransformNode('taxiRoot', scene);
    this.root = root;
    const paint = new PBRMaterial('taxiPaint', scene);
    paint.albedoColor = Color3.FromHexString('#f2f2ee');
    paint.metallic = 0.55; paint.roughness = 0.28;
    paint.environmentIntensity = 1.1;
    paint.clearCoat.isEnabled = true; paint.clearCoat.intensity = 0.7; paint.clearCoat.roughness = 0.12;
    const dark = new PBRMaterial('taxiDark', scene);
    dark.albedoColor = Color3.FromHexString('#15181c');
    dark.metallic = 0.3; dark.roughness = 0.55;
    const glass = new PBRMaterial('taxiGlass', scene);
    glass.albedoColor = new Color3(0.08, 0.12, 0.16);
    glass.metallic = 0.1; glass.roughness = 0.05; glass.alpha = 0.55;
    glass.environmentIntensity = 1.6;
    const chrome = new PBRMaterial('taxiChrome', scene);
    chrome.albedoColor = new Color3(0.85, 0.87, 0.9); chrome.metallic = 1; chrome.roughness = 0.18;
    const rubber = new PBRMaterial('taxiRubber', scene);
    rubber.albedoColor = Color3.FromHexString('#1a1a1c'); rubber.metallic = 0; rubber.roughness = 0.95;

    const parts = [];
    const box = (name, w, h, d, x, y, z, m, ry = 0) => {
      const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      b.position.set(x, y, z); b.rotation.y = ry; b.material = m; b.parent = root;
      parts.push(b); return b;
    };
    // الشاسيه السفلي (فبراير + جسم)
    box('body', 1.70, 0.50, 4.26, 0, 0.66, 0, paint);
    box('skirt', 1.72, 0.18, 4.05, 0, 0.42, 0, dark);
    // كابينة
    box('cabin', 1.58, 0.54, 2.10, 0, 1.16, -0.18, paint);
    // كبوت وشنطة
    box('hood', 1.66, 0.16, 1.10, 0, 0.94, 1.60, paint);
    box('trunk', 1.66, 0.18, 0.95, 0, 0.95, -1.62, paint);
    // زجاج
    const ws = MeshBuilder.CreatePlane('ws', { width: 1.46, height: 0.62 }, scene);
    ws.position.set(0, 1.18, 0.94); ws.rotation.x = -0.45; ws.material = glass; ws.parent = root; parts.push(ws);
    const rs = MeshBuilder.CreatePlane('rs', { width: 1.44, height: 0.56 }, scene);
    rs.position.set(0, 1.16, -1.26); rs.rotation.x = Math.PI + 0.38; rs.material = glass; rs.parent = root; parts.push(rs);
    for (const s of [-1, 1]) {
      const sw = MeshBuilder.CreatePlane('sw', { width: 1.9, height: 0.5 }, scene);
      sw.position.set(s * 0.795, 1.18, -0.18); sw.rotation.y = s * Math.PI / 2; sw.material = glass; sw.parent = root; parts.push(sw);
    }
    // سقف
    box('roof', 1.54, 0.10, 2.06, 0, 1.44, -0.18, paint);
    // مصدات
    box('bumpF', 1.72, 0.20, 0.24, 0, 0.56, 2.15, dark);
    box('bumpR', 1.72, 0.20, 0.24, 0, 0.56, -2.15, dark);
    // شبكة
    box('grill', 1.05, 0.18, 0.08, 0, 0.78, 2.17, chrome);
    // كشافات
    const headMat = new StandardMaterial('headMat', scene);
    headMat.diffuseColor = new Color3(1, 0.97, 0.88); headMat.emissiveColor = new Color3(1, 0.95, 0.8);
    const tailMat = new StandardMaterial('tailMat', scene);
    tailMat.diffuseColor = new Color3(0.7, 0.05, 0.05); tailMat.emissiveColor = new Color3(0.8, 0.05, 0.05);
    for (const s of [-1, 1]) {
      box('hl', 0.34, 0.15, 0.1, s * 0.60, 0.84, 2.16, headMat);
      box('tl', 0.32, 0.13, 0.1, s * 0.62, 0.88, -2.16, tailMat);
      box('mirror', 0.2, 0.11, 0.08, s * 0.86, 1.22, 0.66, dark);
    }
    this.headMat = headMat; this.tailMat = tailMat;
    // لافتة تاكسي على السقف
    const signMat = new StandardMaterial('taxiSignMat', scene);
    const st = taxiSignTex(scene); signMat.diffuseTexture = st; signMat.emissiveTexture = st;
    signMat.emissiveColor = new Color3(1, 1, 1); signMat.backFaceCulling = false;
    const sign = MeshBuilder.CreateBox('taxiSign', { width: 0.7, height: 0.26, depth: 0.3 }, scene);
    sign.position.set(0, 1.62, 0.25); sign.material = signMat; sign.parent = root; parts.push(sign);
    // لوحات النمر
    const pm = new StandardMaterial('plateMat', scene);
    const pt = plateTex(scene); pm.diffuseTexture = pt; pm.emissiveTexture = pt; pm.emissiveColor = new Color3(0.35, 0.35, 0.35);
    for (const s of [1, -1]) {
      const p = MeshBuilder.CreatePlane('plate', { width: 0.62, height: 0.16 }, scene);
      p.position.set(0, 0.52, s * 2.28); p.rotation.y = s > 0 ? 0 : Math.PI; p.material = pm; p.parent = root; parts.push(p);
    }

    // ---------- العجلات ----------
    this.wheels = [];
    for (let i = 0; i < 4; i++) {
      const node = new TransformNode('wheel' + i, scene);
      const tire = MeshBuilder.CreateCylinder('tire' + i, { height: WHEEL_W, diameter: WHEEL_R * 2, tessellation: 22 }, scene);
      tire.rotation.z = Math.PI / 2; tire.material = rubber; tire.parent = node;
      const rim = MeshBuilder.CreateCylinder('rim' + i, { height: WHEEL_W + 0.02, diameter: WHEEL_R * 1.25, tessellation: 16 }, scene);
      rim.rotation.z = Math.PI / 2; rim.material = chrome; rim.parent = node;
      node.parent = root;
      this.wheels.push({ node, tire, rim });
      parts.push(tire, rim);
    }
    this.meshes = parts;

    // ---------- الفيزياء ----------
    const yawQ = Quaternion.RotationAxis(new Vector3(0, 1, 0), start.yaw || 0);
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(start.x, 1.1, start.z)
      .setRotation({ x: yawQ.x, y: yawQ.y, z: yawQ.z, w: yawQ.w })
      .setLinearDamping(0.12).setAngularDamping(0.55)
      .setCcdEnabled(true).setCanSleep(false);
    this.body = world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(0.86, 0.42, 2.08)
      .setMass(1250).setFriction(0.55).setRestitution(0.05)
      .setTranslation(0, 0.16, 0);
    this.collider = world.createCollider(colDesc, this.body);

    this.vc = world.createVehicleController(this.body);
    const pts = [[-WHEEL_X, WHEEL_Z], [WHEEL_X, WHEEL_Z], [-WHEEL_X, -WHEEL_Z], [WHEEL_X, -WHEEL_Z]];
    for (const [x, z] of pts) {
      this.vc.addWheel(new RAPIER.Vector3(x, -0.16, z), new RAPIER.Vector3(0, -1, 0), new RAPIER.Vector3(-1, 0, 0), 0.34, WHEEL_R);
    }
    for (let i = 0; i < 4; i++) {
      this.vc.setWheelSuspensionStiffness(i, 30);
      this.vc.setWheelSuspensionCompression(i, 2.1);
      this.vc.setWheelSuspensionRelaxation(i, 2.9);
      this.vc.setWheelMaxSuspensionTravel(i, 0.22);
      this.vc.setWheelMaxSuspensionForce(i, 26000);
      this.vc.setWheelFrictionSlip(i, 2.4);
      this.vc.setWheelSideFrictionStiffness(i, 1.5);
    }
    this.maxSpeed = 33; // م/ث ~ 120 كم/س
    this.tmpV = new Vector3();
  }

  update(dt, inp) {
    const vc = this.vc, speed = vc.currentVehicleSpeed();
    this.speed = speed;
    const forward = Math.max(0, Math.min(1, speed / this.maxSpeed));
    // محرك: قوة بتقل مع السرعة
    const engine = 2100 * (1 - forward * 0.78);
    let throttle = inp.throttle, brake = inp.brake;
    if (throttle > 0) {
      vc.setWheelEngineForce(2, -engine); vc.setWheelEngineForce(3, -engine);
      vc.setWheelEngineForce(0, 0); vc.setWheelEngineForce(1, 0);
      vc.setWheelBrake(0, 0); vc.setWheelBrake(1, 0); vc.setWheelBrake(2, 0); vc.setWheelBrake(3, 0);
    } else if (brake > 0) {
      const b = speed > 1 ? 160 : 90; // فرملة أو رجوع
      for (let i = 0; i < 4; i++) vc.setWheelBrake(i, b);
      if (speed < 1.2) { vc.setWheelEngineForce(2, 700); vc.setWheelEngineForce(3, 700); }
      else { vc.setWheelEngineForce(2, 0); vc.setWheelEngineForce(3, 0); }
    } else {
      for (let i = 0; i < 4; i++) { vc.setWheelEngineForce(i, 0); vc.setWheelBrake(i, 6); }
    }
    if (inp.handbrake) {
      vc.setWheelBrake(2, 260); vc.setWheelBrake(3, 260);
      vc.setWheelFrictionSlip(2, 0.8); vc.setWheelFrictionSlip(3, 0.8);
    } else {
      vc.setWheelFrictionSlip(2, 2.4); vc.setWheelFrictionSlip(3, 2.4);
    }
    // توجيه حساس للسرعة
    const maxSteer = 0.52 - Math.min(0.3, forward * 0.42);
    const target = inp.steer * maxSteer;
    this.steerAngle += (target - this.steerAngle) * Math.min(1, dt * 9);
    vc.setWheelSteering(0, this.steerAngle); vc.setWheelSteering(1, this.steerAngle);

    vc.updateVehicle(dt);
    // زاوية دوران العجلة البصرية
    for (let i = 0; i < 4; i++) this.wheelRot[i] = vc.wheelRotation(i) || 0;
  }

  syncVisual() {
    const p = this.body.translation(), q = this.body.rotation();
    const rootY = p.y - 0.58;
    this.root.position.set(p.x, rootY, p.z);
    const quat = new Quaternion(q.x, q.y, q.z, q.w);
    this.root.rotationQuaternion = quat;
    const inv = Quaternion.Inverse(quat);
    const downW = new Vector3(0, -1, 0).rotateByQuaternionToRef(quat, new Vector3());
    for (let i = 0; i < 4; i++) {
      const hp = this.vc.wheelHardPoint(i);
      const len = this.vc.wheelSuspensionLength(i) ?? 0.3;
      let wx = hp.x + downW.x * len, wy = hp.y + downW.y * len, wz = hp.z + downW.z * len;
      if (this.vc.wheelIsInContact(i)) {
        const cp = this.vc.wheelContactPoint(i);
        if (cp) { wx = cp.x; wy = cp.y + WHEEL_R; wz = cp.z; }
      }
      const local = new Vector3(wx - p.x, wy - rootY, wz - p.z).rotateByQuaternionToRef(inv, new Vector3());
      const w = this.wheels[i];
      w.node.position.copyFrom(local);
      w.node.rotationQuaternion = null;
      w.node.rotation.set(this.wheelRot[i], this.vc.wheelSteering(i) || 0, 0, 'YXZ');
    }
    this.tailMat.emissiveColor = new Color3(0.9, 0.05, 0.05).scale(this.speed > 0.5 ? 1 : 0.45);
  }

  reset() {
    const q = Quaternion.RotationAxis(new Vector3(0, 1, 0), Math.PI);
    this.body.setTranslation({ x: -8, y: 1.2, z: 70 }, true);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
}
