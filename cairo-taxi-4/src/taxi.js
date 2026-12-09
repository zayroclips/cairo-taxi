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
const WHEEL_X = 0.76, WHEEL_Z = 1.34;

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
    glass.metallic = 0.35; glass.roughness = 0.08; glass.alpha = 1;
    glass.environmentIntensity = 1.7; glass.clearCoat.isEnabled = true; glass.clearCoat.intensity = 1; glass.clearCoat.roughness = 0.03;
    const chrome = new PBRMaterial('taxiChrome', scene);
    chrome.albedoColor = new Color3(0.85, 0.87, 0.9); chrome.metallic = 1; chrome.roughness = 0.18;
    const rubber = new PBRMaterial('taxiRubber', scene);
    rubber.albedoColor = Color3.FromHexString('#1a1a1c'); rubber.metallic = 0; rubber.roughness = 0.95;

    const parts = [];
    // ---------- جسم منحوت بالـloft (مش مكعبات) ----------
    const ring = (hw, yb, yt, n = 10) => {
      // حلقة مقطع مستدير
      const pts = [];
      const ymid = (yb + yt) / 2, ry = (yt - yb) / 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const cx = Math.cos(a), cy = Math.sin(a);
        const k = 0.82; // استدارة
        pts.push(new Vector3(cx * hw * (Math.abs(cx) > 0.9 ? 1 : 0.92), ymid + cy * ry * (cy > 0 ? 1 : k), 0));
      }
      return pts;
    };
    const loft = (name, sections, mat, caps = true) => {
      const paths = [];
      if (caps) paths.push(sections[0].map((p) => new Vector3(0, (sections[0][0].y + sections[0][1].y) / 2, sections[0][0].z)));
      for (const sec of sections) {
        const z = sec[0].z;
        paths.push(sec.map((p) => new Vector3(p.x, p.y, z)));
      }
      if (caps) {
        const last = sections[sections.length - 1];
        paths.push(last.map(() => new Vector3(0, (last[0].y + last[1].y) / 2, last[0].z)));
      }
      const rb = MeshBuilder.CreateRibbon(name, { pathArray: paths, closePath: true, sideOrientation: Mesh.DOUBLESIDE }, scene);
      rb.material = mat; rb.parent = root;
      rb.isPickable = false;
      parts.push(rb);
      return rb;
    };
    const sec = (z, hw, yb, yt) => { const r = ring(hw, yb, yt); r.forEach((p) => (p.z = z)); return r; };
    // جسم رئيسي: كبوت → كابينة → شنطة
    loft('body', [
      sec(-2.16, 0.70, 0.46, 0.88),
      sec(-2.02, 0.80, 0.38, 0.94),
      sec(-1.55, 0.87, 0.34, 1.00),
      sec(-0.70, 0.88, 0.33, 1.04),
      sec(0.30, 0.88, 0.33, 1.05),
      sec(1.20, 0.86, 0.34, 1.02),
      sec(1.80, 0.82, 0.37, 0.97),
      sec(2.06, 0.74, 0.42, 0.90),
      sec(2.17, 0.70, 0.48, 0.88)
    ], paint);
    // كابينة: loft زجاج داكن بميول أمامي وخلفي
    loft('cabin', [
      sec(-1.34, 0.56, 1.00, 1.22),
      sec(-1.06, 0.66, 0.99, 1.44),
      sec(-0.55, 0.70, 0.99, 1.50),
      sec(0.32, 0.70, 0.99, 1.50),
      sec(0.78, 0.65, 0.99, 1.38),
      sec(1.02, 0.55, 1.00, 1.16)
    ], glass);
    // سقف مطلي
    const roofPlate = MeshBuilder.CreateBox('roofPlate', { width: 1.30, height: 0.06, depth: 1.30 }, scene);
    roofPlate.position.set(0, 1.50, -0.12); roofPlate.material = paint; roofPlate.parent = root;
    parts.push(roofPlate);
    // قوائم B رقيقة (تقسيم الزجاج)
    for (const s2 of [-1, 1]) {
      const bp = MeshBuilder.CreateBox('pillarB' + s2, { width: 0.04, height: 0.44, depth: 0.06 }, scene);
      bp.position.set(s2 * 0.66, 1.24, -0.10); bp.material = paint; bp.parent = root; parts.push(bp);
    }
    // مصدات + شبكة
    const bF = MeshBuilder.CreateBox('bumpF', { width: 1.62, height: 0.20, depth: 0.22 }, scene);
    bF.position.set(0, 0.52, 2.13); bF.material = dark; bF.parent = root; parts.push(bF);
    const bR = MeshBuilder.CreateBox('bumpR', { width: 1.62, height: 0.20, depth: 0.22 }, scene);
    bR.position.set(0, 0.52, -2.12); bR.material = dark; bR.parent = root; parts.push(bR);
    const grill = MeshBuilder.CreateBox('grill', { width: 0.95, height: 0.16, depth: 0.06 }, scene);
    grill.position.set(0, 0.76, 2.16); grill.material = chrome; grill.parent = root; parts.push(grill);
    // كشافات وشفاطات
    const headMat = new StandardMaterial('headMat', scene);
    headMat.diffuseColor = new Color3(1, 0.97, 0.9); headMat.emissiveColor = new Color3(1, 0.95, 0.82);
    const tailMat = new StandardMaterial('tailMat', scene);
    tailMat.diffuseColor = new Color3(0.7, 0.05, 0.05); tailMat.emissiveColor = new Color3(0.85, 0.06, 0.06);
    for (const s2 of [-1, 1]) {
      const hl = MeshBuilder.CreateBox('hl' + s2, { width: 0.36, height: 0.14, depth: 0.1 }, scene);
      hl.position.set(s2 * 0.52, 0.80, 2.14); hl.material = headMat; hl.parent = root; parts.push(hl);
      const tl = MeshBuilder.CreateBox('tl' + s2, { width: 0.34, height: 0.13, depth: 0.08 }, scene);
      tl.position.set(s2 * 0.54, 0.86, -2.14); tl.material = tailMat; tl.parent = root; parts.push(tl);
      const mr = MeshBuilder.CreateBox('mirror' + s2, { width: 0.16, height: 0.09, depth: 0.07 }, scene);
      mr.position.set(s2 * 0.86, 1.16, 0.72); mr.material = dark; mr.parent = root; parts.push(mr);
      const dh = MeshBuilder.CreateBox('handle' + s2, { width: 0.04, height: 0.04, depth: 0.18 }, scene);
      dh.position.set(s2 * 0.885, 0.95, 0.05); dh.material = chrome; dh.parent = root; parts.push(dh);
      const dh2 = MeshBuilder.CreateBox('handle2' + s2, { width: 0.04, height: 0.04, depth: 0.18 }, scene);
      dh2.position.set(s2 * 0.885, 0.95, -0.95); dh2.material = chrome; dh2.parent = root; parts.push(dh2);
    }
    this.headMat = headMat; this.tailMat = tailMat;
    // لافتة تاكسي
    const signMat = new StandardMaterial('taxiSignMat', scene);
    const st = taxiSignTex(scene); signMat.diffuseTexture = st; signMat.emissiveTexture = st;
    signMat.emissiveColor = new Color3(1, 1, 1); signMat.backFaceCulling = false;
    const sign = MeshBuilder.CreateBox('taxiSign', { width: 0.66, height: 0.24, depth: 0.26 }, scene);
    sign.position.set(0, 1.62, 0.05); sign.material = signMat; sign.parent = root; parts.push(sign);
    // لوحات النمر
    const pm = new StandardMaterial('plateMat', scene);
    const pt = plateTex(scene); pm.diffuseTexture = pt; pm.emissiveTexture = pt; pm.emissiveColor = new Color3(0.35, 0.35, 0.35);
    for (const s2 of [1, -1]) {
      const p2 = MeshBuilder.CreatePlane('plate', { width: 0.58, height: 0.15 }, scene);
      p2.position.set(0, 0.56, s2 * 2.25); p2.rotation.y = s2 > 0 ? 0 : Math.PI; p2.material = pm; p2.parent = root; parts.push(p2);
    }

    // فتحات العجلات (قرص داكن يوحي بالفتحة) + خطوط الأبواب + شريط جانبي
    const archMat = new StandardMaterial('archMat', scene);
    archMat.diffuseColor = new Color3(0.06, 0.065, 0.07); archMat.specularColor = new Color3(0, 0, 0);
    for (const sx of [-1, 1]) for (const sz of [1, -1]) {
      const arch = MeshBuilder.CreateCylinder('arch' + sx + sz, { height: 0.02, diameter: WHEEL_R * 2.15, tessellation: 24 }, scene);
      arch.rotation.z = Math.PI / 2;
      arch.position.set(sx * (WHEEL_X + 0.105), WHEEL_R + 0.02, sz * WHEEL_Z);
      arch.material = archMat; arch.parent = root; parts.push(arch);
    }
    const lineMat = new StandardMaterial('lineMat', scene);
    lineMat.diffuseColor = new Color3(0.25, 0.26, 0.27); lineMat.specularColor = new Color3(0, 0, 0);
    for (const sx of [-1, 1]) {
      const dl = MeshBuilder.CreateBox('doorLine' + sx, { width: 0.012, height: 0.52, depth: 0.014 }, scene);
      dl.position.set(sx * 0.878, 0.72, 0.12); dl.material = lineMat; dl.parent = root; parts.push(dl);
      const dl2 = MeshBuilder.CreateBox('doorLine2' + sx, { width: 0.012, height: 0.52, depth: 0.014 }, scene);
      dl2.position.set(sx * 0.876, 0.72, -0.92); dl2.material = lineMat; dl2.parent = root; parts.push(dl2);
      const stripe = MeshBuilder.CreateBox('stripe' + sx, { width: 0.02, height: 0.12, depth: 3.4 }, scene);
      stripe.position.set(sx * 0.878, 0.60, -0.05); stripe.material = lineMat; stripe.parent = root; parts.push(stripe);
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
