export type PaintId =
  | 'isle_of_man_green'
  | 'sao_paulo_yellow'
  | 'portimao_blue'
  | 'brooklyn_grey'
  | 'toronto_red'
  | 'black_sapphire';

export type WheelFinishId = 'satin_black' | 'frozen_gold' | 'machined_silver';
export type CaliperColorId = 'm_red' | 'm_blue' | 'ccb_gold';
export type WingTypeId = 'ducktail' | 'gt_carbon';
export type DriveMode = 'touring' | 'sport_plus' | 'mdm_drift';
export type TimeOfDayPreset = 'golden_sunset' | 'alpine_day' | 'midnight_neon';
export type CameraMode = 'chase' | 'hood' | 'tcam' | 'showcase';
export type ControllerType = 'buttons' | 'wheel' | 'slider';

export interface M4PaintOption {
  id: PaintId;
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export interface M4Customization {
  paintId: PaintId;
  wheelFinishId: WheelFinishId;
  caliperColorId: CaliperColorId;
  wingType: WingTypeId;
  engineStage: 1 | 2 | 3;
  driftKitLevel: 1 | 2 | 3;
  tireLevel: 1 | 2 | 3;
}

export interface M4ControlInputs {
  throttle: number; // 0..1
  brake: number; // 0..1
  steerValue: number; // -1 (full left) to +1 (full right)
  handbrake: boolean;
}

export interface CarPhysicsState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number; // radians, 0 = -Z forward
  angularVelocity: number;
  steerAngle: number;
  wheelSpinAngle: number;
  rearWheelSpinRate: number;
  speedMps: number;
  speedKmh: number;
  rpm: number;
  gear: number; // 0 = R, 1..6 forward
  bodyPitch: number;
  bodyRoll: number;
  driftAngleDeg: number;
  isDrifting: boolean;
  isBraking: boolean;
  backfireFlash: number;
  blowoffTrigger: number;
  surface: 'asphalt' | 'kerb' | 'runoff';
  trackProgress: number; // 0..1 along closed F1 spline
}

export interface DriftSessionState {
  activeDriftPoints: number;
  comboMultiplier: number;
  driftGraceTimer: number;
  totalScore: number;
  bestSingleDrift: number;
  credits: number;
}

export interface LapTimingState {
  lapNumber: number;
  currentLapMs: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
}

export interface PlayerGarageSave {
  credits: number;
  bestScore: number;
  bestSingleDrift: number;
  bestLapMs: number | null;
  unlockedStages: number[];
  customization: M4Customization;
}
