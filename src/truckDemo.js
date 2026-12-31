import { DRIVE, STEERING } from './config.js';
import { evaluateParking } from './physics.js?v=16';
import { TRACTOR } from './truckConfig.js';

// Reverse distance (m), road-wheel steer (rad), and driver cue for each leg.
const STRAIGHT = '回正軚盤，沿貨台線慢慢倒入';
const DOCK_RADIUS = 7.8;
const PLANS = {
  7: [[15.3, 0, STRAIGHT]],
  8: [[2, 0, '直倒至轉向點'], [4, 0.20, '用側鏡望住拖卡，開始向貨台轉入'],
    [8, -0.25, '反軚，令車頭跟返拖卡方向'], [4, 0, STRAIGHT]],
  9: [[2, 0, '直倒至斜角貨台入口'], [4, 0.43, '轉軚，將拖卡尾引向斜線'],
    [9, -0.28, '反軚，保持拖卡跟住斜線'], [4.5, 0, STRAIGHT]],
  10: [[6, 0, '沿通道直倒，留意拖卡尾向貨台轉入'],
    [DOCK_RADIUS * Math.PI / 2, Math.atan(TRACTOR.WHEELBASE / DOCK_RADIUS), '反軚跟住拖卡，將車頭轉至同貨台對正'],
    [10, 0, STRAIGHT]],
};

export class TruckParkingDemo {
  constructor() { this.stop(); }

  start(level) {
    this.level = level;
    this.plan = PLANS[level.id];
    this.index = 0;
    this.startPoint = null;
    this.active = true;
    this.failed = false;
    this.caption = '掛 R，準備慢慢倒車';
  }

  stop() {
    this.active = false;
    this.failed = false;
    this.caption = '';
  }

  step(dt, vehicle, shiftGear) {
    const command = { steer: 0, directSteer: 0, throttle: 0, brake: 1 };
    if (!this.active) return command;
    if (vehicle.gear !== 'R') shiftGear('R');

    const leg = this.plan[this.index];
    if (!leg) {
      this.caption = '停定，掛 P 完成';
      if (Math.abs(vehicle.speed) > 0.001 || Math.abs(vehicle.steerAngle) > 0.005) return command;
      this.failed = !evaluateParking(vehicle, this.level.target).allReadyToPark;
      if (!this.failed) shiftGear('P');
      this.active = false;
      return command;
    }

    const [length, steer, cue] = leg;
    this.caption = `${this.index + 1}/${this.plan.length} ${cue}`;
    command.directSteer = steer / STEERING.MAX_ANGLE;
    if (!this.startPoint) {
      if (Math.abs(vehicle.speed) > 0.001 || Math.abs(vehicle.steerAngle - steer) > 0.0001) return command;
      this.startPoint = { x: vehicle.x, z: vehicle.z };
    }

    // Each leg is a constant-radius arc (or straight). Convert chord to arc length.
    const chord = Math.hypot(vehicle.x - this.startPoint.x, vehicle.z - this.startPoint.z);
    const curvature = Math.abs(Math.tan(steer) / vehicle.spec.WHEELBASE);
    const traveled = curvature ? 2 * Math.asin(Math.min(1, chord * curvature / 2)) / curvature : chord;
    const remaining = length - traveled;
    if (remaining <= 0.003) {
      if (Math.abs(vehicle.speed) <= 0.001) {
        this.index++;
        this.startPoint = null;
      }
      return command;
    }

    const targetSpeed = Math.min(0.94, Math.sqrt(5 * remaining), remaining / dt);
    const speed = Math.abs(vehicle.speed);
    if (speed > targetSpeed) {
      command.brake = Math.min(1, Math.max(0.055, ((speed - targetSpeed) / dt - DRIVE.ROLLING_DRAG) / DRIVE.BRAKE_DECEL));
    } else {
      command.brake = 0;
      command.throttle = Math.min(1, Math.max(0.055, (targetSpeed - speed) / (DRIVE.ACCEL_R * dt)));
    }
    return command;
  }
}