import {
  CaliperColorId,
  M4Customization,
  M4PaintOption,
  PlayerGarageSave,
  WheelFinishId,
} from '../types/game';

export const M4_PAINTS: M4PaintOption[] = [
  {
    id: 'isle_of_man_green',
    name: 'Isle of Man Green',
    hex: '#0b4f3a',
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 1.0,
  },
  {
    id: 'sao_paulo_yellow',
    name: 'Sao Paulo Yellow',
    hex: '#d4d92b',
    metalness: 0.35,
    roughness: 0.22,
    clearcoat: 1.0,
  },
  {
    id: 'portimao_blue',
    name: 'Frozen Portimao Blue',
    hex: '#194a8a',
    metalness: 0.78,
    roughness: 0.32,
    clearcoat: 0.55,
  },
  {
    id: 'brooklyn_grey',
    name: 'Brooklyn Grey Metallic',
    hex: '#7a828a',
    metalness: 0.62,
    roughness: 0.22,
    clearcoat: 1.0,
  },
  {
    id: 'toronto_red',
    name: 'Toronto Red Metallic',
    hex: '#a81c1c',
    metalness: 0.74,
    roughness: 0.18,
    clearcoat: 1.0,
  },
  {
    id: 'black_sapphire',
    name: 'Black Sapphire Metallic',
    hex: '#14171c',
    metalness: 0.8,
    roughness: 0.16,
    clearcoat: 1.0,
  },
];

export const WHEEL_FINISHES: Record<
  WheelFinishId,
  { name: string; hex: string; metalness: number; roughness: number }
> = {
  satin_black: {
    name: '826M Satin Black',
    hex: '#1b1d22',
    metalness: 0.68,
    roughness: 0.38,
  },
  frozen_gold: {
    name: '1000M Frozen Gold',
    hex: '#bfa054',
    metalness: 0.9,
    roughness: 0.26,
  },
  machined_silver: {
    name: 'Bi-Color Forged Silver',
    hex: '#c4ccd4',
    metalness: 0.94,
    roughness: 0.18,
  },
};

export const CALIPER_COLORS: Record<
  CaliperColorId,
  { name: string; hex: string }
> = {
  m_red: { name: 'M Compound Red', hex: '#dc2626' },
  m_blue: { name: 'M Sport Blue', hex: '#2563eb' },
  ccb_gold: { name: 'Carbon Ceramic Gold', hex: '#d99b1e' },
};

export const ENGINE_STAGES = [
  {
    stage: 1 as const,
    name: 'S58 Stock Competition',
    hp: 503,
    torqueNm: 650,
    powerScale: 1.0,
    cost: 0,
    description: 'Factory 3.0L Twin-Turbo Inline-6 with razor-sharp throttle response.',
  },
  {
    stage: 2 as const,
    name: 'Stage 2 Downpipes + ECU',
    hp: 590,
    torqueNm: 740,
    powerScale: 1.18,
    cost: 1200,
    description: 'High-flow titanium downpipes and custom map for instant mid-range drift torque.',
  },
  {
    stage: 3 as const,
    name: 'Stage 3 Hybrid Twin-Turbo',
    hp: 710,
    torqueNm: 860,
    powerScale: 1.38,
    cost: 2800,
    description: 'Upgraded billet turbos delivering effortless 4th-gear wheelspin and exhaust pops.',
  },
];

export const DEFAULT_CUSTOMIZATION: M4Customization = {
  paintId: 'isle_of_man_green',
  wheelFinishId: 'frozen_gold',
  caliperColorId: 'ccb_gold',
  wingType: 'gt_carbon',
  engineStage: 1,
  driftKitLevel: 2,
  tireLevel: 2,
};

export const DEFAULT_GARAGE_SAVE: PlayerGarageSave = {
  credits: 1500,
  bestScore: 0,
  bestSingleDrift: 0,
  bestLapMs: null,
  unlockedStages: [1],
  customization: DEFAULT_CUSTOMIZATION,
};
