// تاكسي القاهرة: هيكل بصري + فيزياء Rapier raycast (4 عجلات مستقلة + تعليق)
import RAPIER from '@dimforge/rapier3d-compat';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { mountTaxi } from './vehicle/taxi-mount.js';

const BABYLON = { MeshBuilder, Mesh, TransformNode, VertexData, StandardMaterial, Color3, DynamicTexture, Texture, Quaternion };

const WHEEL_R = 0.31, WHEEL_W = 0.22;
const WHEEL_X = 0.76, WHEEL_Z = 1.34;

export class Taxi {
  constructor(scene, world, quality, start = { x: -8, z: 70, yaw: Math.PI }) {
    this.scene = scene; this.world = world;
    this.spawn = { x: start.x, z: start.z, yaw: start.yaw };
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

    // ---------- موديل التاكسي المصري الجاهز ----------
    const headMat = new StandardMaterial('headMat', scene);
    headMat.diffuseColor = new Color3(1, 0.97, 0.9); headMat.emissiveColor = new Color3(1, 0.95, 0.82);
    const tailMat = new StandardMaterial('tailMat', scene);
    tailMat.diffuseColor = new Color3(0.7, 0.05, 0.05); tailMat.emissiveColor = new Color3(0.85, 0.06, 0.06);
    this.taxi = mountTaxi(BABYLON, scene, root, {
      plate: '٧٣٤٥',
      materials: { body: paint, glass, trim: dark, chrome, tyre: rubber, lamp: headMat, tail: tailMat }
    });
    this.meshes = this.taxi.meshes;
    this.headMat = headMat; this.tailMat = tailMat; this.paintMat = paint;
    this.wheels = this.taxi.wheels.map((node) => ({ node }));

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
      // أمامي أصلب من الخلف: بيمنع غطسة المقدمة اللي كانت بتقلب العربية وقت الرجوع من سرعة
      this.vc.setWheelSuspensionStiffness(i, i < 2 ? 74 : 34);
      this.vc.setWheelSuspensionCompression(i, 2.1);
      this.vc.setWheelSuspensionRelaxation(i, 2.9);
      this.vc.setWheelMaxSuspensionTravel(i, 0.22);
      this.vc.setWheelMaxSuspensionForce(i, 26000);
      this.vc.setWheelFrictionSlip(i, 2.4);
      this.vc.setWheelSideFrictionStiffness(i, 1.5);
    }
    this.baseMaxSpeed = 39; // م/ث ~ 140 كم/س
    this.maxSpeed = 33;
    this.tuning = { power: 1, grip: 1, speed: 1 };
    this.tmpV = new Vector3();
  }

  update(dt, inp) {
    const vc = this.vc;
    // السرعة من سرعة الجسم نفسها مسقطة على وش العربية (موجب = لقدام)
    const lv = this.body.linvel();
    const rq = this.body.rotation();
    const fx0 = 2 * (rq.x * rq.z + rq.w * rq.y);
    const fz0 = 1 - 2 * (rq.x * rq.x + rq.y * rq.y);
    const speed = lv.x * fx0 + lv.z * fz0;
    this.speed = speed;
    const forward = Math.max(0, Math.min(1, speed / this.maxSpeed));
    // محرك: قوة بتقل مع السرعة
    const baseF = 8200 * (1 - forward * 0.60) * this.tuning.power;
    // التربو بيزود القوة على طول المنحنى — مش بس عند السرعات العالية
    const engine = baseF * (this.boost || 1);
    let throttle = inp.throttle, brake = inp.brake;
    if (!(brake > 0)) this.revHold = 0;   // عدّاد الرجوع بيبدأ من أول ما تدوس فرامل
    if (throttle > 0) {
      vc.setWheelEngineForce(2, engine); vc.setWheelEngineForce(3, engine);
      vc.setWheelEngineForce(0, 0); vc.setWheelEngineForce(1, 0);
      vc.setWheelBrake(0, 0); vc.setWheelBrake(1, 0); vc.setWheelBrake(2, 0); vc.setWheelBrake(3, 0);
    } else if (brake > 0) {
      // لسه بيتحرك لقدام → فرملة. واقف أو بطيء → رجوع حقيقي (عزم سالب والعجل مفتوح)
      if (speed > 2.4) {
        // فرملة متدرجة: الفرملة الكاملة على العجل الأمامي كانت بتخلّي المقدمة تغطس
        // والعربية تتقلب وانت بتدوس رجوع من سرعة. بنوزّعها على العجل الخلفي أكتر.
        vc.setWheelBrake(0, 240); vc.setWheelBrake(1, 240);
        vc.setWheelBrake(2, 760); vc.setWheelBrake(3, 760);
        vc.setWheelEngineForce(2, 0); vc.setWheelEngineForce(3, 0);
      } else {
        // الرجوع: تأخير 0.35 ث من الثبات + تدرّج في القوة
        // (كان بياخد -15.4 كم/س في 2.5 ث وانت واقف على الفرامل — مفاجئ وممكن يقلب)
        for (let i = 0; i < 4; i++) { vc.setWheelBrake(i, 0); vc.setWheelEngineForce(i, 0); }
        this.revHold = (this.revHold || 0) + dt;
        const t = (this.revHold || 0) - 0.35;
        if (t > 0) {
          // رجوع بسرعة مستهدفة مش بقوة ثابتة: القوة الثابتة كانت بتتأكل من فرك العجل
          // عند قيم صغيرة (العربية مبتتحركش خالص) وبتوصل -12.7 كم/س عند قيم كبيرة.
          // كده بنقفل على ~8 كم/س مهما كان الفرك.
          const back = -speed;                       // موجب لما بترجع
          const targetRev = 2.25;                    // م/ث ≈ 8.1 كم/س
          const ramp = Math.min(1, t / 0.8);
          const accel = Math.min(4.6 * ramp, Math.max(0, targetRev - back) * 6) * this.tuning.power;
          const imp = accel * 1250 * dt;
          if (imp > 0) this.body.applyImpulse({ x: -fx0 * imp, y: 0, z: -fz0 * imp }, true);
        } else {
          // لسه في فترة التأخير: فرامل خلفي بس (الفرملة على المقدمة كانت بتغطسها وتقلبها)
          // خلفي بس: فرملة المقدمة في الفترة دي كانت بتغطس المقدمة وترفع الميل لـ25°
          vc.setWheelBrake(2, 520); vc.setWheelBrake(3, 520);
        }
      }
    } else {
      // فرامل انتظار: بتمسك العربية واقفة مكانها بدل ما تزحف لوحدها
      // فرامل انتظار أقوى: 130 كانت بتسيب العربية تزحف ورا لوحدها على ميل بسيط
      const hold = Math.abs(speed) < 2.5 ? 700 : 8;
      for (let i = 0; i < 4; i++) { vc.setWheelEngineForce(i, 0); vc.setWheelBrake(i, hold); }
    }
    if (inp.handbrake) {
      // الهاند بريك بيمنع الانطلاق من الثبات (بنقطع عزم الموتور) وبيسيب الدريفت وهو ماشي
      const slow = Math.abs(speed) < 3;
      vc.setWheelBrake(2, slow ? 1500 : 300); vc.setWheelBrake(3, slow ? 1500 : 300);
      vc.setWheelFrictionSlip(2, 0.8); vc.setWheelFrictionSlip(3, 0.8);
      if (slow) {
        vc.setWheelEngineForce(0, 0); vc.setWheelEngineForce(1, 0);
        vc.setWheelEngineForce(2, 0); vc.setWheelEngineForce(3, 0);
        vc.setWheelBrake(0, 600); vc.setWheelBrake(1, 600);
      }
    } else {
      const slip = 2.8 * this.tuning.grip;   // مفيش مضاعفة مع التربو: كانت بتقلل التماسك وتبطّأ التسارع
      vc.setWheelFrictionSlip(2, slip); vc.setWheelFrictionSlip(3, slip);
      // جريب أمامي أعلى: كان الافتراضي هو اللي بيحدد نصف قطر اللفة (understeer)
      const slipF = 3.4 * this.tuning.grip;
      vc.setWheelFrictionSlip(0, slipF); vc.setWheelFrictionSlip(1, slipF);
    }
    // توجيه حساس للسرعة
    // توجيه حساس للسرعة: يفضل قوي على السرعات العالية (ضعف تدريجي بسيط مش انهيار)
    const spd = Math.abs(this.speed || 0);   // م/ث
    const maxSteer = Math.min(0.62, Math.max(0.15, 0.62 / (1 + spd * 0.038)));
    const target = inp.steer * maxSteer;
    this.steerAngle += (target - this.steerAngle) * Math.min(1, dt * 9);
    vc.setWheelSteering(0, this.steerAngle); vc.setWheelSteering(1, this.steerAngle);

    vc.updateVehicle(dt);
    // التربو من الثبات: قوة الموتور لوحدها بتضيع في wheelspin عند السرعات الصغيرة،
    // فبنضيف دفعة مباشرة على الجسم بقوة التربو — بتشتغل من أول متر.
    if ((this.boost || 1) > 1.001 && Math.abs(speed) > 0.05) {
      const mm = this.body.mass ? this.body.mass() : 1400;
      const extra = (this.boost - 1) * mm * 6.0 * dt;
      this.body.applyImpulse({ x: fx0 * extra, y: 0, z: fz0 * extra }, true);
    }
    // مساعد لفّة: اللفة على الفيزيا الخام بتطلع واسعة (0.6 g) لأن الجريب هو اللي بيحددها.
    // بنضبط معدل الدوران على هندسة التوجيه (R = L / tan δ) بس بسقف تسارع جانبي
    // عشان مفيش تقليب ولا انزلاق غريب.
    if (Math.abs(spd) > 1 && !this.airborne) {
      const L = 2.30;
      const omegaWant = (spd * Math.tan(this.steerAngle)) / L * Math.sign(speed || 1);
      const aLatMax = 24.5;                        // ~2.5 g سقف جانبي (كان 21 وده اللي كان بيحدد نصف القطر عند 80)
      const omegaCap = Math.min(Math.abs(omegaWant), aLatMax / Math.abs(spd)) * Math.sign(omegaWant || 1);
      const cur = this.body.angvel();
      const k = Math.min(1, dt * 40);
      const ny = cur.y + (omegaCap - cur.y) * k;
      this.body.setAngvel({ x: cur.x, y: ny, z: cur.z }, true);
    }
    // زاوية دوران العجلة البصرية
    for (let i = 0; i < 4; i++) this.wheelRot[i] = vc.wheelRotation(i) || 0;
  }

  setTuning(t) {
    const n = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    this.tuning.power = n(t && t.power, 1);
    this.tuning.grip = n(t && t.grip, 1);
    this.tuning.speed = n(t && t.speed, 1);
    this.maxSpeed = this.baseMaxSpeed * this.tuning.speed;
  }

  setPaint(hex) {
    if (this.paintMat && hex) this.paintMat.albedoColor = Color3.FromHexString(hex);
  }

  syncVisual() {
    const p = this.body.translation(), q = this.body.rotation();
    const rootY = p.y - 0.58;
    this.root.position.set(p.x, rootY, p.z);
    const quat = new Quaternion(q.x, q.y, q.z, q.w);
    this.root.rotationQuaternion = quat;
    const inv = Quaternion.Inverse(quat);
    const downW = new Vector3(0, -1, 0).rotateByQuaternionToRef(quat, new Vector3());
    const locals = [], steer = [], spin = [];
    for (let i = 0; i < 4; i++) {
      const hp = this.vc.wheelHardPoint(i);
      const len = this.vc.wheelSuspensionLength(i) ?? 0.3;
      let wx = hp.x + downW.x * len, wy = hp.y + downW.y * len, wz = hp.z + downW.z * len;
      if (this.vc.wheelIsInContact(i)) {
        const cp = this.vc.wheelContactPoint(i);
        if (cp) { wx = cp.x; wy = cp.y + WHEEL_R; wz = cp.z; }
      }
      const local = new Vector3(wx - p.x, wy - rootY, wz - p.z).rotateByQuaternionToRef(inv, new Vector3());
      locals.push(local); steer.push(this.vc.wheelSteering(i) || 0); spin.push(this.wheelRot[i] || 0);
    }
    if (this.taxi && this.taxi.setWheelLocals) this.taxi.setWheelLocals(locals, steer, spin);
    this.tailMat.emissiveColor = new Color3(0.9, 0.05, 0.05).scale(this.speed > 0.5 ? 1 : 0.45);
  }

  reset() {
    const sp = this.spawn || { x: -8, z: 70, yaw: Math.PI };
    const q = Quaternion.RotationAxis(new Vector3(0, 1, 0), sp.yaw);
    this.body.setTranslation({ x: sp.x, y: 1.2, z: sp.z }, true);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
}
