import type {
  BudgetTier,
  BuildStrategy,
  DriveType,
  PartTier,
  RobotType,
} from '../types';

export interface BudgetTierMeta {
  value: BudgetTier;
  label: string;
  minJod: number;
  maxJod: number;
  blurb: string;
  unlocks: string[];
}

export const BUDGET_TIERS: BudgetTierMeta[] = [
  {
    value: 'starter',
    label: 'Starter',
    minJod: 25,
    maxJod: 75,
    blurb: 'One clear mission, proven modules, and a compact printed chassis.',
    unlocks: ['Reliable entry-level controller', 'Proven sensors', 'Printed chassis'],
  },
  {
    value: 'maker',
    label: 'Maker',
    minJod: 75,
    maxJod: 160,
    blurb: 'Better motors, faster control loops, and a second sensor for robustness.',
    unlocks: ['ESP32 / STM32 control', 'Encoder feedback', 'Wi-Fi or radio telemetry'],
  },
  {
    value: 'advanced',
    label: 'Advanced',
    minJod: 160,
    maxJod: 350,
    blurb: 'Vision, LiDAR, stronger drive trains, and competition-grade structure.',
    unlocks: ['Camera or LiDAR', 'Metal chassis / armor', 'High-torque servos'],
  },
  {
    value: 'competition',
    label: 'Competition',
    minJod: 350,
    maxJod: 2000,
    blurb: 'Competition hardware, edge AI, and redundant power for serious events.',
    unlocks: ['Edge AI compute', 'Brushless weapon / drive', 'Redundant power + telemetry'],
  },
];

export const STRATEGY_META: Record<
  BuildStrategy,
  { label: string; blurb: string }
> = {
  budget_first: {
    label: 'Budget first',
    blurb: 'Keeps the mission intact while protecting every dinar. Entry parts are used where they are safe.',
  },
  balanced: {
    label: 'Balanced',
    blurb: 'Spends on the parts that change reliability: controller, drive, and sensing.',
  },
  performance: {
    label: 'Performance',
    blurb: 'Chooses faster, stronger parts and uses the budget headroom for better sensors.',
  },
  competition: {
    label: 'Competition',
    blurb: 'Prioritizes durability, repeatability, and peak performance over unit cost.',
  },
};

export function budgetTierForJod(budgetJod: number): BudgetTier {
  if (budgetJod < 75) return 'starter';
  if (budgetJod < 160) return 'maker';
  if (budgetJod < 350) return 'advanced';
  return 'competition';
}

export function budgetTierMeta(tier: BudgetTier): BudgetTierMeta {
  return BUDGET_TIERS.find((tierMeta) => tierMeta.value === tier) ?? BUDGET_TIERS[0];
}

export function strategyForTier(tier: BudgetTier): BuildStrategy {
  if (tier === 'starter') return 'budget_first';
  if (tier === 'maker') return 'balanced';
  if (tier === 'advanced') return 'performance';
  return 'competition';
}

export function nextBudgetTier(tier: BudgetTier): BudgetTierMeta | null {
  const index = BUDGET_TIERS.findIndex((entry) => entry.value === tier);
  return index >= 0 && index < BUDGET_TIERS.length - 1 ? BUDGET_TIERS[index + 1] : null;
}

const TIER_RANK: Record<BudgetTier, number> = {
  starter: 0,
  maker: 1,
  advanced: 2,
  competition: 3,
};

export function partTierLabel(tier: PartTier): string {
  switch (tier) {
    case 'entry':
      return 'Entry';
    case 'balanced':
      return 'Balanced';
    case 'performance':
      return 'Performance';
    case 'competition':
      return 'Competition';
  }
}

export interface CatalogPart {
  key: string;
  role: string;
  category: string;
  name: string;
  manufacturer: string;
  model: string;
  priceJod: number;
  tier: PartTier;
  specs: Record<string, string | number>;
  rationale: string;
  notes: string;
  powerDrawMa?: number;
  voltageV?: number;
  ownedAliases?: string[];
}

export interface RobotBlueprint {
  value: RobotType;
  label: string;
  shortLabel: string;
  blurb: string;
  purpose: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  driveType: DriveType;
  minBudgetJod: number;
  tags: string[];
  dimensions: { length_mm: number; width_mm: number; height_mm: number };
  roles: Array<{ role: string; quantity: number; required?: boolean }>;
  features: string[];
}

export const ROBOT_BLUEPRINTS: RobotBlueprint[] = [
  {
    value: 'line_follower',
    label: 'Line Follower',
    shortLabel: 'Line follower',
    blurb: 'Tracks tape or high-contrast paths using IR arrays and a PID steering loop.',
    purpose: 'Fast, repeatable track following for classrooms and competitions.',
    difficulty: 'beginner',
    driveType: 'differential',
    minBudgetJod: 25,
    tags: ['IR array', 'PID', 'speed run'],
    dimensions: { length_mm: 140, width_mm: 95, height_mm: 4 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'line_sensor', quantity: 1 },
      { role: 'distance_sensor', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['8-channel reflectance tracking', 'Closed-loop speed steering', 'Track-loss safety stop'],
  },
  {
    value: 'obstacle_avoider',
    label: 'Obstacle Avoider',
    shortLabel: 'Avoider',
    blurb: 'Scans distance ahead and steers around furniture, walls, and hazards.',
    purpose: 'Indoor autonomy demonstration with safe collision avoidance.',
    difficulty: 'beginner',
    driveType: 'differential',
    minBudgetJod: 35,
    tags: ['ultrasonic', 'servo scan', 'safety'],
    dimensions: { length_mm: 170, width_mm: 118, height_mm: 5 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'distance_sensor', quantity: 1 },
      { role: 'servo', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['360° scan sweep', 'Bump-free path planning', 'Telemetry-ready controller'],
  },
  {
    value: 'rc_car',
    label: 'Phone-Controlled Car',
    shortLabel: 'Phone car',
    blurb: 'Two-wheel car driven from a phone over Bluetooth, with a starter control app protocol.',
    purpose: 'Low-cost remote-control car for school projects and first builds.',
    difficulty: 'beginner',
    driveType: 'differential',
    minBudgetJod: 30,
    tags: ['Bluetooth', 'phone control', 'beginner'],
    dimensions: { length_mm: 150, width_mm: 100, height_mm: 4 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'telemetry', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Bluetooth phone control', 'Forward / reverse / turn commands', 'Signal-loss safety stop'],
  },
  {
    value: 'rover',
    label: 'Patio / Field Rover',
    shortLabel: 'Rover',
    blurb: 'Four-wheel chassis with wireless telemetry for patio and field inspection.',
    purpose: 'Rugged outdoor platform for sensors, cameras, and mapping.',
    difficulty: 'intermediate',
    driveType: 'four_wheel',
    minBudgetJod: 90,
    tags: ['4WD', 'Wi-Fi', 'telemetry'],
    dimensions: { length_mm: 190, width_mm: 140, height_mm: 6 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 4 },
      { role: 'distance_sensor', quantity: 1 },
      { role: 'imu', quantity: 1 },
      { role: 'telemetry', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['4WD traction', 'Heading + tilt sensing', 'Live telemetry link'],
  },
  {
    value: 'robot_arm',
    label: 'Robotic Arm',
    shortLabel: 'Arm',
    blurb: 'Multi-axis servo manipulator with a gripper and repeatable pick-and-place poses.',
    purpose: 'Tabletop automation, education, and light pick-and-place tasks.',
    difficulty: 'intermediate',
    driveType: 'arm',
    minBudgetJod: 70,
    tags: ['4-DOF', 'servo', 'gripper'],
    dimensions: { length_mm: 150, width_mm: 150, height_mm: 8 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'servo_driver', quantity: 1 },
      { role: 'servo', quantity: 4 },
      { role: 'gripper', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['4-axis coordinated motion', 'Gripper end effector', 'Saved pick/place poses'],
  },
  {
    value: 'balancing_bot',
    label: 'Balancing Bot',
    shortLabel: 'Balancer',
    blurb: 'Two-wheel inverted pendulum with an IMU and a fast PID balance loop.',
    purpose: 'Control-theory showcase and self-balancing platform.',
    difficulty: 'intermediate',
    driveType: 'differential',
    minBudgetJod: 70,
    tags: ['IMU', 'PID', 'two-wheel'],
    dimensions: { length_mm: 110, width_mm: 110, height_mm: 5 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'imu', quantity: 1 },
      { role: 'encoders', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Inverted-pendulum PID', 'Encoder velocity feedback', 'Disturbance recovery'],
  },
  {
    value: 'drone',
    label: 'Quadcopter',
    shortLabel: 'Drone',
    blurb: 'Brushless aerial frame with flight stabilization and telemetry supervision.',
    purpose: 'Aerial photography, inspection, and flight-control learning.',
    difficulty: 'advanced',
    driveType: 'aerial',
    minBudgetJod: 180,
    tags: ['brushless', 'FPV', 'flight controller'],
    dimensions: { length_mm: 220, width_mm: 220, height_mm: 22 },
    roles: [
      { role: 'flight_controller', quantity: 1 },
      { role: 'esc', quantity: 1 },
      { role: 'drive_motor', quantity: 4 },
      { role: 'props', quantity: 2 },
      { role: 'imu', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'radio', quantity: 1 },
      { role: 'frame_kit', quantity: 1 },
    ],
    features: ['Stabilized flight modes', 'Low-voltage controlled descent', 'Radio failsafe'],
  },
  {
    value: 'sumo_robot',
    label: 'Sumo Robot',
    shortLabel: 'Sumo',
    blurb: 'Low, geared, push-focused robot with a front blade and ring-edge detection.',
    purpose: 'Autonomous sumo competitions on a marked ring.',
    difficulty: 'intermediate',
    driveType: 'differential',
    minBudgetJod: 85,
    tags: ['push', 'blade', 'ring sensors'],
    dimensions: { length_mm: 150, width_mm: 130, height_mm: 4 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'distance_sensor', quantity: 2 },
      { role: 'line_sensor', quantity: 1 },
      { role: 'weapon', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Opponent detection', 'Ring-edge escape', 'Low-CG pushing blade'],
  },
  {
    value: 'robot_fight',
    label: 'Combat Robot',
    shortLabel: 'Robot fight',
    blurb: 'Armored fighting robot with a powered weapon, ESCs, and a reinforced frame.',
    purpose: 'Robot-fight events and safe, enclosed combat arenas.',
    difficulty: 'advanced',
    driveType: 'differential',
    minBudgetJod: 220,
    tags: ['weapon', 'armor', 'brushless'],
    dimensions: { length_mm: 220, width_mm: 180, height_mm: 9 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'weapon', quantity: 1 },
      { role: 'weapon_esc', quantity: 1 },
      { role: 'armor', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
      { role: 'radio', quantity: 1 },
    ],
    features: ['Powered weapon channel', 'Reinforced armor plate', 'Failsafe weapon cut-off'],
  },
  {
    value: 'maze_solver',
    label: 'Maze Solver',
    shortLabel: 'Maze',
    blurb: 'Micromouse-style robot that maps walls, flood-fills, and remembers the fastest route.',
    purpose: 'Micromouse and maze-navigation competitions.',
    difficulty: 'advanced',
    driveType: 'differential',
    minBudgetJod: 100,
    tags: ['micromouse', 'flood fill', 'encoders'],
    dimensions: { length_mm: 110, width_mm: 100, height_mm: 5 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'wall_sensor', quantity: 1 },
      { role: 'encoders', quantity: 1 },
      { role: 'imu', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Wall mapping', 'Flood-fill path memory', 'Encoder-assisted straight lines'],
  },
  {
    value: 'soccer_bot',
    label: 'Soccer Robot',
    shortLabel: 'Soccer',
    blurb: 'Omni-directional match robot with vision, dribbler, and a solenoid kicker.',
    purpose: 'RoboCup-style small-field soccer.',
    difficulty: 'advanced',
    driveType: 'omni',
    minBudgetJod: 180,
    tags: ['vision', 'omni', 'kicker'],
    dimensions: { length_mm: 150, width_mm: 150, height_mm: 6 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 4 },
      { role: 'camera', quantity: 1 },
      { role: 'imu', quantity: 1 },
      { role: 'kicker', quantity: 1 },
      { role: 'dribbler', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Ball tracking', 'Omni drive', 'Kick + dribble control'],
  },
  {
    value: 'hexapod',
    label: 'Hexapod',
    shortLabel: 'Hexapod',
    blurb: 'Six-legged walker with coordinated servo gait and terrain adaptation.',
    purpose: 'Advanced legged locomotion and gait research.',
    difficulty: 'advanced',
    driveType: 'omni',
    minBudgetJod: 150,
    tags: ['six legs', 'gait', 'servos'],
    dimensions: { length_mm: 220, width_mm: 220, height_mm: 14 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'servo_driver', quantity: 1 },
      { role: 'servo', quantity: 18 },
      { role: 'imu', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'frame_kit', quantity: 1 },
    ],
    features: ['Tripod gait engine', '18-servo coordination', 'Terrain tilt compensation'],
  },
  {
    value: 'quadruped',
    label: 'Quadruped',
    shortLabel: 'Quadruped',
    blurb: 'Four-legged walking robot with balance control and a trot gait.',
    purpose: 'Legged robotics, dynamic balance, and research demos.',
    difficulty: 'advanced',
    driveType: 'omni',
    minBudgetJod: 170,
    tags: ['four legs', 'trot', 'IMU'],
    dimensions: { length_mm: 240, width_mm: 160, height_mm: 14 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'servo_driver', quantity: 1 },
      { role: 'servo', quantity: 12 },
      { role: 'imu', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'frame_kit', quantity: 1 },
    ],
    features: ['Trot gait engine', 'Dynamic balance assist', '12-servo coordination'],
  },
  {
    value: 'underwater_rov',
    label: 'Underwater ROV',
    shortLabel: 'ROV',
    blurb: 'Tether-controlled underwater vehicle with thrusters, camera, and sealed power.',
    purpose: 'Pool inspection, underwater photography, and marine learning.',
    difficulty: 'advanced',
    driveType: 'omni',
    minBudgetJod: 200,
    tags: ['thrusters', 'tether', 'waterproof'],
    dimensions: { length_mm: 260, width_mm: 200, height_mm: 18 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'thruster', quantity: 4 },
      { role: 'esc', quantity: 4 },
      { role: 'camera', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'frame_kit', quantity: 1 },
    ],
    features: ['4-thruster vectoring', 'Live camera feed', 'Tether telemetry'],
  },
  {
    value: 'camera_tracker',
    label: 'Vision Tracker',
    shortLabel: 'Vision',
    blurb: 'Camera-guided robot that follows objects, faces, or color targets.',
    purpose: 'Computer-vision demos and autonomous follow-me platforms.',
    difficulty: 'advanced',
    driveType: 'differential',
    minBudgetJod: 120,
    tags: ['camera', 'vision', 'servo'],
    dimensions: { length_mm: 160, width_mm: 120, height_mm: 5 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'camera', quantity: 1 },
      { role: 'servo', quantity: 2 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Color / object tracking', 'Pan-tilt camera', 'Visual servo steering'],
  },
  {
    value: 'delivery_robot',
    label: 'Delivery Robot',
    shortLabel: 'Delivery',
    blurb: 'Indoor cargo carrier with mapping sensors, a locked bay, and return-to-dock logic.',
    purpose: 'Classroom, office, and warehouse delivery demonstrations.',
    difficulty: 'advanced',
    driveType: 'differential',
    minBudgetJod: 160,
    tags: ['cargo', 'LiDAR', 'mapping'],
    dimensions: { length_mm: 240, width_mm: 170, height_mm: 10 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'lidar', quantity: 1 },
      { role: 'camera', quantity: 1 },
      { role: 'cargo', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Obstacle mapping', 'Locked cargo bay', 'Return-to-dock routine'],
  },
  {
    value: 'fire_fighter',
    label: 'Fire Fighter',
    shortLabel: 'Fire bot',
    blurb: 'Flame-seeking robot with a pump or fan to extinguish a small controlled fire.',
    purpose: 'Fire-safety competitions and sensor-response demos.',
    difficulty: 'intermediate',
    driveType: 'differential',
    minBudgetJod: 70,
    tags: ['flame sensor', 'pump', 'safety'],
    dimensions: { length_mm: 170, width_mm: 120, height_mm: 5 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'flame_sensor', quantity: 1 },
      { role: 'pump', quantity: 1 },
      { role: 'distance_sensor', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Flame localization', 'Pump activation', 'Safe approach distance'],
  },
  {
    value: 'solar_bot',
    label: 'Solar Bot',
    shortLabel: 'Solar',
    blurb: 'Solar-charged robot with a panel, charge controller, and low-power drive.',
    purpose: 'Renewable-energy and long-duration field demos.',
    difficulty: 'beginner',
    driveType: 'differential',
    minBudgetJod: 55,
    tags: ['solar', 'low power', 'outdoor'],
    dimensions: { length_mm: 180, width_mm: 130, height_mm: 5 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'solar_panel', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Solar charge path', 'Low-power sleep mode', 'Long-duration operation'],
  },
  {
    value: 'humanoid',
    label: 'Humanoid',
    shortLabel: 'Humanoid',
    blurb: 'Bipedal servo robot with balance control, arms, and scripted gestures.',
    purpose: 'Humanoid robotics demonstrations and education.',
    difficulty: 'advanced',
    driveType: 'omni',
    minBudgetJod: 220,
    tags: ['biped', 'servos', 'IMU'],
    dimensions: { length_mm: 180, width_mm: 120, height_mm: 5 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'servo_driver', quantity: 1 },
      { role: 'servo', quantity: 12 },
      { role: 'imu', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'frame_kit', quantity: 1 },
    ],
    features: ['Biped balance loop', 'Gesture library', '16-channel servo control'],
  },
  {
    value: 'smart_device',
    label: 'Electronics Project',
    shortLabel: 'Electronics project',
    blurb: 'A sensing, alarm, IoT, access or home-automation project built from the functions you describe.',
    purpose: 'Any electronics project that does not drive around: alarms, meters, smart home, health, farming.',
    difficulty: 'beginner',
    driveType: 'none',
    minBudgetJod: 10,
    tags: ['sensors', 'IoT', 'home automation'],
    dimensions: { length_mm: 120, width_mm: 80, height_mm: 45 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'power_supply', quantity: 1 },
      { role: 'wiring_kit', quantity: 1 },
    ],
    features: ['Built from the functions in the request', 'Wiring and code from one pin map', 'Printable enclosure'],
  },
  {
    value: 'custom',
    label: 'Custom Prototype',
    shortLabel: 'Custom',
    blurb: 'Bespoke electromechanical assembly defined by your own mission description.',
    purpose: 'An open-ended build that still receives a complete engineering package.',
    difficulty: 'intermediate',
    driveType: 'differential',
    minBudgetJod: 50,
    tags: ['open', 'prototype', 'flexible'],
    dimensions: { length_mm: 170, width_mm: 118, height_mm: 5 },
    roles: [
      { role: 'controller', quantity: 1 },
      { role: 'motor_driver', quantity: 1 },
      { role: 'drive_motor', quantity: 2 },
      { role: 'distance_sensor', quantity: 1 },
      { role: 'battery', quantity: 1 },
      { role: 'regulator', quantity: 1 },
      { role: 'chassis', quantity: 1 },
    ],
    features: ['Mission-specific architecture', 'Expandable sensor bus', 'Documented build path'],
  },
];

export function robotBlueprint(type: RobotType): RobotBlueprint {
  return ROBOT_BLUEPRINTS.find((blueprint) => blueprint.value === type) ?? ROBOT_BLUEPRINTS[ROBOT_BLUEPRINTS.length - 1];
}

export const ROBOT_ROLE_LABELS: Record<string, string> = {
  controller: 'Flight / main controller',
  flight_controller: 'Flight controller',
  motor_driver: 'Motor driver',
  drive_motor: 'Drive motor',
  servo: 'Servo actuator',
  servo_driver: 'Servo driver',
  line_sensor: 'Line / edge sensor',
  distance_sensor: 'Distance sensor',
  wall_sensor: 'Wall sensor array',
  imu: 'IMU / orientation',
  camera: 'Camera module',
  lidar: 'LiDAR scanner',
  battery: 'Battery pack',
  regulator: 'Power regulator',
  chassis: 'Chassis / frame',
  frame_kit: 'Structural frame kit',
  weapon: 'Weapon / pushing blade',
  weapon_esc: 'Weapon ESC',
  armor: 'Armor plate',
  pump: 'Pump / extinguisher',
  flame_sensor: 'Flame sensor',
  solar_panel: 'Solar panel',
  thruster: 'Thruster',
  esc: 'Electronic speed controller',
  props: 'Propellers',
  radio: 'Radio link',
  kicker: 'Kicker',
  dribbler: 'Dribbler',
  encoders: 'Wheel encoders',
  gripper: 'Gripper',
  cargo: 'Cargo bay',
  telemetry: 'Telemetry link',
  gas_sensor: 'Gas sensor', dust_sensor: 'Dust sensor', temp_sensor: 'Temperature sensor', uv_sensor: 'UV sensor', light_sensor: 'Light sensor',
  motion_sensor: 'Motion sensor', touch_sensor: 'Touch sensor', vibration_sensor: 'Vibration sensor', sound_sensor: 'Sound sensor', color_sensor: 'Colour sensor',
  soil_sensor: 'Soil moisture sensor', water_sensor: 'Water sensor', flow_sensor: 'Flow sensor', ph_sensor: 'pH sensor', tds_sensor: 'Water quality (TDS) sensor',
  heart_sensor: 'Heart-rate sensor', load_cell: 'Load cell', current_sensor: 'Current sensor', fingerprint: 'Fingerprint sensor', rfid: 'RFID reader',
  keypad: 'Keypad', button: 'Buttons', joystick: 'Joystick', ir_remote: 'IR remote', rotary_encoder: 'Rotary knob', display: 'Display', buzzer: 'Buzzer',
  audio: 'Audio player', led: 'Lights', relay: 'Relay', lock: 'Electric lock', stepper: 'Stepper motor', fan: 'Fan', vibration: 'Vibration motor',
  gps: 'GPS', gsm: 'GSM / SMS module', rtc: 'Real-time clock', sd_card: 'SD card', wifi: 'Wi-Fi', power_supply: 'Power supply', wiring_kit: 'Breadboard & wires',
};

const PART_ROWS: CatalogPart[] = [
  // Controllers
  p('controller', 'controller', 'Arduino Nano R3', 'Arduino', 'NANO-R3', 8.5, 'entry', { logic: '5 V', io: '22 pins', clock: '16 MHz' }, 'Small, forgiving controller for simple missions.', 'Use a regulated 5 V feed; avoid powering servos from the Nano 5 V pin.'),
  p('controller', 'controller', 'ESP32 DevKit V1', 'Espressif', 'ESP32-DEVKIT', 11.9, 'entry', { logic: '3.3 V', io: '25 GPIO', radio: 'Wi-Fi + BLE' }, 'Built-in wireless, plenty of PWM, and a strong community.', '3.3 V logic; level-shift 5 V sensor outputs.'),
  p('controller', 'controller', 'Raspberry Pi Pico W', 'Raspberry Pi', 'PICO-W', 14.5, 'balanced', { logic: '3.3 V', io: '26 GPIO', radio: 'Wi-Fi + BLE' }, 'Dual-core RP2040 with Wi-Fi and precise PIO timing.', 'PIO is ideal for encoder capture and LED strips.'),
  p('controller', 'controller', 'STM32F411 Black Pill', 'STMicroelectronics', 'F411-BLACK-PILL', 21.0, 'performance', { logic: '3.3 V', io: '48 GPIO', clock: '100 MHz' }, 'Fast, deterministic control for PID and multi-sensor loops.', 'Use STM32CubeProgrammer; check 5 V tolerance per pin.'),
  p('controller', 'controller', 'Raspberry Pi 5 (4 GB)', 'Raspberry Pi', 'PI-5-4GB', 92.0, 'performance', { logic: '3.3 V', cpu: '4-core', ram: '4 GB' }, 'Runs vision, ROS 2, and mapping on the robot.', 'Needs a stable 5 V / 5 A supply; add cooling.'),
  p('controller', 'controller', 'Jetson Orin Nano Super', 'NVIDIA', 'ORIN-NANO-SUPER', 285.0, 'competition', { logic: '3.3 V', ai: '67 TOPS', ram: '8 GB' }, 'Edge AI for real-time detection, SLAM, and autonomy.', 'Budget for active cooling and a high-current 5 V rail.'),

  // Motor drivers
  p('motor_driver', 'motor_driver', 'L298N Dual H-Bridge', 'Generic', 'L298N', 4.2, 'entry', { current: '2 A/channel', voltage: '5–35 V' }, 'Cheap and common for small brushed motors.', 'Has a ~1.4 V drop; add flyback diodes and heatsink.'),
  p('motor_driver', 'motor_driver', 'TB6612FNG Dual H-Bridge', 'Toshiba', 'TB6612FNG', 6.9, 'entry', { current: '1.2 A/channel', voltage: '2.5–13.5 V' }, 'Efficient MOSFET driver with low voltage drop.', 'Tie STBY high and keep motor wires short.'),
  p('motor_driver', 'motor_driver', 'DRV8833 Dual H-Bridge', 'Texas Instruments', 'DRV8833', 6.2, 'balanced', { current: '1.5 A/channel', voltage: '2.7–10.8 V' }, 'Compact and efficient for N20-class motors.', 'Add a 100 nF capacitor across each motor.'),
  p('motor_driver', 'motor_driver', 'BTS7960 43 A Driver', 'Infineon', 'BTS7960', 18.5, 'performance', { current: '43 A peak', voltage: '5.5–27 V' }, 'Handles high-current drive motors without overheating.', 'Use thick leads and a shared star ground.'),
  p('motor_driver', 'motor_driver', 'Cytron MDD10A', 'Cytron', 'MDD10A', 38.0, 'competition', { current: '10 A continuous', voltage: '5–25 V' }, 'Competition-grade dual driver with robust protection.', 'Mount to a metal plate for heat spreading.'),

  // Drive motors
  p('drive_motor', 'drive_motor', 'TT Yellow Gearmotor 1:48', 'Generic', 'TT-1:48', 3.4, 'entry', { speed: '200 RPM', torque: '0.8 kg·cm' }, 'Low-cost geared motor for light indoor chassis.', 'Not enough torque for ramps or pushing matches.'),
  p('drive_motor', 'drive_motor', 'N20 Metal Gearmotor 6 V', 'Pololu', 'N20-6V-200', 10.2, 'entry', { speed: '200 RPM', torque: '1.6 kg·cm' }, 'Metal gearbox with predictable speed for small robots.', 'Solder suppression capacitors across the terminals.'),
  p('drive_motor', 'drive_motor', '12 V 37D Gearmotor 30:1', 'Pololu', '37D-30', 21.5, 'balanced', { speed: '350 RPM', torque: '9 kg·cm' }, 'Strong, reliable drive for rovers and sumo bots.', 'Requires a 12 V rail and a driver rated above stall current.'),
  p('drive_motor', 'drive_motor', '5203 12 V Encoder Motor', 'Generic', '5203-ENCODER', 34.0, 'performance', { speed: '300 RPM', torque: '18 kg·cm', encoder: '11 CPR' }, 'Encoder feedback for velocity and odometry control.', 'Use quadrature decoding; keep encoder wires shielded.'),
  p('drive_motor', 'drive_motor', '5065 Brushless Drive Motor', 'Generic', '5065-270KV', 62.0, 'competition', { speed: '270 KV', torque: 'high' }, 'Brushless torque for competition drive trains.', 'Requires an ESC and current-limited bench testing.'),

  // Servos & drivers
  p('servo', 'servo', 'SG90 Micro Servo', 'TowerPro', 'SG90', 3.2, 'entry', { torque: '1.8 kg·cm', voltage: '4.8–6 V' }, 'Light and cheap for grippers, pan-tilt, and small joints.', 'Do not stall; add a separate 5 V servo rail.'),
  p('servo', 'servo', 'MG90S Metal Servo', 'TowerPro', 'MG90S', 5.4, 'entry', { torque: '2.2 kg·cm', voltage: '4.8–6 V' }, 'Metal gears survive small impacts better than SG90.', 'Still limited to light loads.'),
  p('servo', 'servo', 'MG996R High-Torque Servo', 'TowerPro', 'MG996R', 9.8, 'balanced', { torque: '10 kg·cm', voltage: '4.8–7.2 V' }, 'Strong standard servo for arms and walkers.', 'Feed from a dedicated 5 V / 5 A buck, never the MCU.'),
  p('servo', 'servo', 'DS3218 20 kg Servo', 'DSSERVO', 'DS3218', 18.0, 'performance', { torque: '20 kg·cm', voltage: '5–6.8 V' }, 'High torque with metal gears for heavy joints.', 'Check current spikes at startup; add bulk capacitance.'),
  p('servo', 'servo', 'ST3215 Serial Bus Servo', 'Waveshare', 'ST3215', 32.0, 'competition', { torque: '30 kg·cm', bus: 'TTL half-duplex' }, 'Daisy-chained bus servo with position feedback.', 'Requires a bus adapter and unique IDs per servo.'),
  p('servo_driver', 'servo_driver', 'PCA9685 16-Channel PWM', 'NXP', 'PCA9685', 7.5, 'entry', { channels: '16', bus: 'I²C' }, 'Offloads servo PWM timing from the controller.', 'Use a separate 5 V servo power input.'),
  p('servo_driver', 'servo_driver', 'ST3215 Bus Controller', 'Waveshare', 'ST3215-BUS', 24.0, 'performance', { channels: 'up to 253', bus: 'TTL' }, 'Serial bus controller for feedback servos.', 'Set unique IDs and baud rate before assembly.'),

  // Sensors
  p('line_sensor', 'sensor', '5-Channel TCRT5000 Array', 'Generic', 'TCRT5000-5CH', 3.8, 'entry', { channels: '5', range: '2–15 mm' }, 'Affordable line and edge detection.', 'Calibrate against the actual floor and lighting.'),
  p('line_sensor', 'sensor', 'QTR-8RC Reflectance Array', 'Pololu', 'QTR-8RC', 12.0, 'balanced', { channels: '8', range: '4–8 mm' }, 'Higher resolution for smooth PID line following.', 'Mount 4–6 mm above the track.'),
  p('line_sensor', 'sensor', '16-Channel High-Speed Array', 'Generic', 'LINE-16CH', 21.0, 'performance', { channels: '16', range: '3–12 mm' }, 'Wide, fast array for competition line following.', 'Use a rigid mount to avoid vibration noise.'),
  p('distance_sensor', 'sensor', 'HC-SR04 Ultrasonic', 'Generic', 'HC-SR04', 3.1, 'entry', { range: '2–400 cm', voltage: '5 V' }, 'Reliable, low-cost distance measurement.', 'Use a 1k/2k divider on ECHO for 3.3 V boards.'),
  p('distance_sensor', 'sensor', 'VL53L0X ToF Sensor', 'STMicroelectronics', 'VL53L0X', 8.4, 'balanced', { range: '2 m', bus: 'I²C' }, 'Narrow, fast time-of-flight ranging.', 'Ambient sunlight reduces range; add a hood.'),
  p('distance_sensor', 'sensor', 'TF-Luna LiDAR', 'Benewake', 'TF-LUNA', 26.0, 'performance', { range: '8 m', bus: 'UART / I²C' }, 'Accurate outdoor-capable ranging for mapping.', 'Avoid direct sunlight into the receiver.'),
  p('distance_sensor', 'sensor', 'RPLIDAR A1', 'Slamtec', 'RPLIDAR-A1', 112.0, 'competition', { range: '12 m', scan: '360°' }, 'Full 360° scan for SLAM and obstacle mapping.', 'Needs a stable 5 V supply and a serial/UART link.'),
  p('lidar', 'sensor', 'TF-Luna LiDAR', 'Benewake', 'TF-LUNA', 26.0, 'performance', { range: '8 m', bus: 'UART' }, 'Single-point LiDAR for precise delivery docking.', 'Pair with a map-aware controller.'),
  p('lidar', 'sensor', 'RPLIDAR A1', 'Slamtec', 'RPLIDAR-A1', 112.0, 'competition', { range: '12 m', scan: '360°' }, 'Full scan for indoor mapping and navigation.', 'Plan for the scan motor current and mounting height.'),
  p('wall_sensor', 'sensor', '4× IR Wall Sensor Array', 'Generic', 'WALL-IR-4', 5.2, 'entry', { channels: '4', range: '1–10 cm' }, 'Simple wall-following for maze robots.', 'Calibrate each sensor against the maze material.'),
  p('wall_sensor', 'sensor', '8× ToF Wall Array', 'Generic', 'WALL-TOF-8', 26.0, 'performance', { channels: '8', range: '2 m' }, 'Fast, accurate wall mapping for micromouse.', 'Use a rigid PCB and consistent sensor spacing.'),
  p('imu', 'sensor', 'MPU6050 6-Axis IMU', 'InvenSense', 'MPU6050', 4.9, 'entry', { axes: '6', bus: 'I²C' }, 'Accelerometer + gyro for balance and heading.', 'Run a calibration routine at startup.'),
  p('imu', 'sensor', 'MPU9250 9-Axis IMU', 'InvenSense', 'MPU9250', 11.8, 'balanced', { axes: '9', bus: 'I²C / SPI' }, 'Adds a magnetometer for absolute heading.', 'Keep away from motors and power wires.'),
  p('imu', 'sensor', 'BNO085 9-DOF Fusion IMU', 'Bosch', 'BNO085', 37.0, 'performance', { axes: '9', fusion: 'on-chip' }, 'On-chip sensor fusion with stable orientation.', 'Use the vendor calibration procedure.'),
  p('camera', 'sensor', 'ESP32-CAM Module', 'Espressif', 'ESP32-CAM', 10.5, 'entry', { resolution: '2 MP', radio: 'Wi-Fi' }, 'Low-cost vision and streaming for simple tracking.', 'Needs a dedicated 5 V supply and good lighting.'),
  p('camera', 'sensor', 'Raspberry Pi Camera v3', 'Raspberry Pi', 'CAM-V3', 31.0, 'balanced', { resolution: '12 MP', interface: 'CSI' }, 'High-quality vision for Pi-based robots.', 'Requires a CSI ribbon and a Pi-class controller.'),
  p('camera', 'sensor', 'OAK-D Lite Depth Camera', 'Luxonis', 'OAK-D-LITE', 145.0, 'performance', { depth: 'stereo', ai: 'on-device' }, 'Stereo depth and on-device neural inference.', 'Requires USB 3 and a capable host.'),
  p('flame_sensor', 'sensor', 'IR Flame Sensor', 'Generic', 'FLAME-IR', 2.8, 'entry', { range: '0.8 m', output: 'analog + digital' }, 'Detects flame direction for a fire-fighting bot.', 'Test under controlled, safe conditions only.'),
  p('flame_sensor', 'sensor', 'UV Flame Sensor Array', 'Generic', 'FLAME-UV', 19.0, 'performance', { range: '3 m', output: 'analog array' }, 'More reliable flame localization from farther away.', 'Never test near flammable materials.'),
  p('encoders', 'sensor', 'Magnetic Encoder Pair', 'Generic', 'ENC-MAG', 7.8, 'entry', { cpr: '11', interface: 'quadrature' }, 'Adds speed and distance feedback to gearmotors.', 'Align the magnet gap to the datasheet.'),
  p('encoders', 'sensor', 'Optical Encoder 1000 CPR', 'Broadcom', 'ENC-OPT-1000', 28.0, 'performance', { cpr: '1000', interface: 'quadrature' }, 'High-resolution odometry for precise navigation.', 'Use shielded cable and Schmitt-trigger inputs.'),

  // Power
  p('battery', 'power', '4× AA Battery Holder', 'Generic', 'AA-4x', 3.0, 'entry', { voltage: '6 V', capacity: '~2000 mAh' }, 'Simple, safe power for beginner robots.', 'Use NiMH cells for higher current; avoid alkalines in high-draw builds.'),
  p('battery', 'power', '2× 18650 Li-ion Pack (7.4 V)', 'Generic', 'BAT-18650-2S', 7.0, 'entry', { voltage: '7.4 V', capacity: '~2000 mAh', connector: 'JST / screw' }, 'Cheap 7.4 V pack that keeps a 5 V buck in regulation.', 'Use protected cells and a 2S charger; never charge unattended.'),
  p('battery', 'power', '2S 7.4 V 2200 mAh LiPo', 'Turnigy', '2S-2200', 18.0, 'balanced', { voltage: '7.4 V', capacity: '2200 mAh', connector: 'XT60' }, 'High current and a good runtime/weight balance.', 'Always use a LiPo balance charger and a fused main lead.'),
  p('battery', 'power', '3S 11.1 V 5200 mAh LiPo', 'Turnigy', '3S-5200', 42.0, 'performance', { voltage: '11.1 V', capacity: '5200 mAh', connector: 'XT90' }, 'Longer runtime for rovers and combat robots.', 'Fuse the main lead and use an XT90 connector.'),
  p('battery', 'power', '6S 22.2 V 16000 mAh LiPo', 'Turnigy', '6S-16000', 165.0, 'competition', { voltage: '22.2 V', capacity: '16000 mAh' }, 'Competition energy reserve for high-power weapons.', 'Requires a proper LiPo-safe charging bag and BMS discipline.'),
  p('solar_panel', 'power', '6 V 1 W Solar Panel', 'Generic', 'SOLAR-1W', 6.0, 'entry', { voltage: '6 V', power: '1 W' }, 'Trickle charging for a small solar demo bot.', 'Direct sunlight required; add a blocking diode.'),
  p('solar_panel', 'power', '12 V 20 W Solar Panel', 'Generic', 'SOLAR-20W', 24.0, 'balanced', { voltage: '12 V', power: '20 W' }, 'Useful charging power for a field rover.', 'Pair with an MPPT charge controller.'),
  p('regulator', 'power', 'LM2596S 5 V 3 A Buck', 'Texas Instruments', 'LM2596-5V', 4.0, 'entry', { output: '5 V', current: '3 A' }, 'Affordable regulated rail for logic and sensors.', 'Set the output to 5.00 V before connecting the controller.'),
  p('regulator', 'power', 'MP1584 5 V 3 A Buck', 'MPS', 'MP1584', 3.4, 'entry', { output: '5 V', current: '3 A' }, 'Compact buck module for small builds.', 'Not ideal for high servo current spikes.'),
  p('regulator', 'power', '20 A switching BEC (set to 5 V)', 'Castle Creations', 'BEC-20A', 26, 'performance', { output: '4.8–9 V adjustable', current: '20 A peak' }, 'Servo rail for walkers and big arms with many high-torque servos.', 'Set the output to 5 V with the programming jumper before connecting servos.'),
  p('regulator', 'power', '5 V 5 A UBEC', 'Hobbywing', 'UBEC-5V-5A', 12.5, 'balanced', { output: '5 V', current: '5 A' }, 'Stable servo and logic rail with good headroom.', 'Keep input and output grounds common.'),
  p('regulator', 'power', '12 V 10 A DC-DC Converter', 'Generic', 'DC-DC-12V-10A', 21.0, 'performance', { output: '12 V', current: '10 A' }, 'Powers high-current drive and weapon systems.', 'Use fusing and a pre-charge resistor on large capacitor banks.'),
  p('thruster', 'power', '12 V Bilge Pump Thruster', 'Generic', 'THRUSTER-BILGE', 18.0, 'entry', { thrust: '~0.5 kg', voltage: '12 V' }, 'Budget thruster for shallow-water ROVs.', 'Seal the motor and wiring entries; test in a bucket first.'),
  p('thruster', 'power', 'BlueRobotics T200 Thruster', 'BlueRobotics', 'T200', 135.0, 'performance', { thrust: '2.3 kg', voltage: '12 V' }, 'Sealed, proven ROV thruster with real thrust.', 'Use a proper ESC and waterproof connectors.'),

  // Chassis and structure
  p('chassis', 'structure', '2WD Acrylic Chassis Kit', 'Generic', 'CHASSIS-2WD', 5.5, 'entry', { size: '140 × 95 mm', material: 'acrylic' }, 'Quick-start chassis for line followers and small bots.', 'Acrylic cracks under impact; add standoffs.'),
  p('chassis', 'structure', '4WD Aluminum Chassis', 'Generic', 'CHASSIS-4WD', 19.0, 'balanced', { size: '190 × 140 mm', material: 'aluminum' }, 'Rigid four-wheel platform for rovers.', 'Check motor mounting pattern before ordering.'),
  p('chassis', 'structure', 'Sumo Steel Ring Kit', 'Generic', 'CHASSIS-SUMO', 29.0, 'performance', { size: '150 × 130 mm', material: 'steel' }, 'Low center of gravity and a durable pushing edge.', 'Keep total mass within your event class.'),
  p('chassis', 'structure', 'Carbon Competition Frame', 'Generic', 'CHASSIS-CARBON', 68.0, 'competition', { size: '220 × 180 mm', material: 'carbon fiber' }, 'Light, stiff competition platform for combat robots.', 'Insulate electronics from conductive carbon.'),
  p('frame_kit', 'structure', 'Hexapod Frame Kit', 'Generic', 'FRAME-HEXAPOD', 34.0, 'performance', { legs: '6', material: 'aluminum' }, 'Pre-drilled six-leg frame with servo mounts.', 'Check servo spline compatibility.'),
  p('frame_kit', 'structure', 'Quadruped Frame Kit', 'Generic', 'FRAME-QUADRUPED', 41.0, 'performance', { legs: '4', material: 'aluminum' }, 'Rigid quadruped frame with 12 servo pockets.', 'Balance the battery low and center.'),
  p('frame_kit', 'structure', 'Humanoid Frame Kit', 'Generic', 'FRAME-HUMANOID', 58.0, 'competition', { joints: '12+', material: 'aluminum' }, 'Biped frame with articulated arms and legs.', 'Use high-torque servos and a current-limited supply.'),
  p('frame_kit', 'structure', 'Underwater ROV Frame', 'Generic', 'FRAME-ROV', 46.0, 'performance', { thrusters: '4', material: 'HDPE' }, 'Neutral-buoyancy frame for pool ROVs.', 'Pressure-test the electronics housing before diving.'),
  p('weapon', 'structure', 'Sumo Front Blade', 'Generic', 'WEAPON-BLADE', 11.0, 'entry', { material: 'steel', angle: '30°' }, 'Low pushing blade for sumo matches.', 'Round exposed edges for safe handling.'),
  p('weapon', 'structure', 'Steel Wedge & Bumper', 'Generic', 'WEAPON-WEDGE', 18.0, 'balanced', { material: 'steel', angle: '20°' }, 'Deflects opponents and protects the front electronics.', 'Check event rules for wedge geometry.'),
  p('weapon', 'structure', 'Flywheel Weapon Assembly', 'Generic', 'WEAPON-FLYWHEEL', 46.0, 'performance', { energy: '~120 J', motor: 'brushless' }, 'Stored-energy weapon for robot-fight classes.', 'Use an enclosed test box and a weapon lockout.'),
  p('weapon', 'structure', '250 W Brushless Spinner', 'Generic', 'WEAPON-SPINNER', 88.0, 'competition', { power: '250 W', tipSpeed: 'high' }, 'Competition spinner with serious energy.', 'Only operate in a certified arena with remote arming.'),
  p('weapon_esc', 'power', '30 A Brushless ESC', 'Generic', 'ESC-30A', 14.0, 'entry', { current: '30 A', voltage: '2–4S' }, 'Basic ESC for a small weapon motor.', 'Add a spark arrestor and never arm near people.'),
  p('weapon_esc', 'power', '60 A Brushless ESC', 'Generic', 'ESC-60A', 24.0, 'balanced', { current: '60 A', voltage: '2–6S' }, 'Handles a flywheel or medium weapon motor.', 'Use a separate receiver channel for arming.'),
  p('weapon_esc', 'power', '120 A Weapon ESC', 'Generic', 'ESC-120A', 48.0, 'performance', { current: '120 A', voltage: '3–8S' }, 'High-current weapon control with braking.', 'Mount on a heat sink and log current on test runs.'),
  p('armor', 'structure', '3 mm Aluminum Armor Plate', 'Generic', 'ARMOR-AL-3', 16.0, 'entry', { thickness: '3 mm', material: 'aluminum' }, 'Basic impact protection for a combat robot.', 'Use nylock fasteners and rubber isolators.'),
  p('armor', 'structure', '5 mm Hardox Armor Plate', 'SSAB', 'ARMOR-HARDOX-5', 38.0, 'balanced', { thickness: '5 mm', material: 'Hardox' }, 'Wear-resistant plate for serious fights.', 'Heavy; recheck total mass and center of gravity.'),
  p('armor', 'structure', 'Titanium Armor Plate', 'Generic', 'ARMOR-TI', 74.0, 'competition', { thickness: '4 mm', material: 'titanium' }, 'High strength-to-weight protection.', 'Hard to machine; plan waterjet cutting.'),
  p('gripper', 'structure', 'SG90 Servo Gripper', 'Generic', 'GRIP-SG90', 8.0, 'entry', { span: '55 mm', payload: '~200 g' }, 'Light gripper for small object handling.', 'Do not grip objects wider than the servo can close.'),
  p('gripper', 'structure', 'MG996R Parallel Gripper', 'Generic', 'GRIP-MG996R', 17.0, 'balanced', { span: '80 mm', payload: '~800 g' }, 'Strong parallel jaws for pick-and-place.', 'Add current limiting to avoid servo stall.'),
  p('gripper', 'structure', 'Vacuum Gripper + Pump', 'Generic', 'GRIP-VAC', 34.0, 'performance', { payload: '~1.5 kg' }, 'Fast vacuum pick-up for flat objects.', 'Requires a sealed cup and clean surfaces.'),
  p('cargo', 'structure', '3D-Printed Cargo Bin', 'Generic', 'CARGO-BIN', 4.5, 'entry', { volume: '2 L', material: 'PETG' }, 'Light cargo box for delivery demos.', 'Print in PETG for outdoor humidity resistance.'),
  p('cargo', 'structure', 'Locking Aluminum Cargo Bay', 'Generic', 'CARGO-ALU', 24.0, 'balanced', { volume: '6 L', material: 'aluminum' }, 'Lockable bay with a hinged lid.', 'Add a servo latch and a lid sensor.'),

  // Communication, flight, pumps
  p('radio', 'communication', 'nRF24L01+ Link', 'Nordic', 'NRF24L01', 4.6, 'entry', { range: '~100 m', band: '2.4 GHz' }, 'Low-latency radio control for small robots.', 'Add a 10 µF capacitor across the module supply.'),
  p('radio', 'communication', 'ExpressLRS Link', 'ExpressLRS', 'ELRS-2.4', 21.0, 'performance', { range: 'km-class', band: '2.4 GHz' }, 'Long-range, low-latency control link.', 'Bind and set failsafe before first drive.'),
  p('telemetry', 'communication', 'HC-05 Bluetooth Link', 'Generic', 'HC-05', 6.5, 'entry', { range: '~10 m', band: '2.4 GHz' }, 'Simple phone/PC telemetry for indoor robots.', 'Pairing is fiddly; keep a wired debug port.'),
  p('telemetry', 'communication', 'ESP-NOW Telemetry', 'Espressif', 'ESP-NOW', 8.0, 'entry', { range: '~200 m', band: '2.4 GHz' }, 'Peer-to-peer Wi-Fi telemetry without a router.', 'Requires an ESP32-class controller.'),
  p('telemetry', 'communication', 'LoRa Telemetry Link', 'Semtech', 'LORA-915', 24.0, 'balanced', { range: 'km-class', band: '915 MHz' }, 'Long-range, low-bandwidth telemetry.', 'Check local radio regulations.'),
  p('flight_controller', 'controller', 'F4 Flight Controller', 'Generic', 'F4-FC', 32.0, 'balanced', { gyro: '6-axis', firmware: 'Betaflight' }, 'Compact flight controller for a first quadcopter.', 'Configure failsafe and motor direction before props on.'),
  p('flight_controller', 'controller', 'Pixhawk 6C', 'Holybro', 'PIXHAWK-6C', 145.0, 'competition', { firmware: 'PX4 / ArduPilot', io: 'rich' }, 'Professional autopilot for mapping and autonomy.', 'Requires GPS and a careful sensor calibration.'),
  p('esc', 'power', '20 A ESC', 'Generic', 'ESC-20A', 7.5, 'entry', { current: '20 A', voltage: '2–3S' }, 'Lightweight speed controller for micro quadcopters.', 'Confirm the motor current at full throttle before flight.'),
  p('esc', 'power', '30 A ESC', 'Generic', 'ESC-30A', 11.0, 'entry', { current: '30 A', voltage: '2–4S' }, 'Basic speed controller for a small quadcopter.', 'Calibrate throttle range for all ESCs.'),
  p('flight_esc', 'power', '4-in-1 20 A ESC', 'Generic', 'ESC-4IN1-20A', 26.0, 'entry', { current: '20 A/channel', voltage: '2–3S' }, 'Compact four-channel ESC board for a micro quadcopter.', 'Check motor direction in the configurator before props on.'),
  p('flight_esc', 'power', '4-in-1 45 A ESC', 'Generic', 'ESC-4IN1-45A', 38.0, 'performance', { current: '45 A/channel', voltage: '3–6S' }, 'Compact 4-in-1 ESC for a clean quadcopter build.', 'Use a current-limited smoke stopper for first power-up.'),
  p('flight_esc', 'power', '4-in-1 60 A ESC', 'Generic', 'ESC-4IN1-60A', 55.0, 'competition', { current: '60 A/channel', voltage: '3–6S' }, 'High-current board for powerful freestyle and long-range builds.', 'Log current and temperature on the first flights.'),
  p('esc', 'power', '4-in-1 45 A ESC', 'Generic', 'ESC-4IN1-45A', 38.0, 'performance', { current: '45 A/channel', voltage: '3–6S' }, 'Compact 4-in-1 ESC for a clean quadcopter build.', 'Use a current-limited smoke stopper for first power-up.'),
  p('props', 'structure', '3-inch Prop Set (2 pairs)', 'Generic', 'PROP-3IN', 2.5, 'entry', { diameter: '3 in', blades: '3' }, 'Matches micro frames and 1104-class motors.', 'Check rotation direction for each motor.'),
  p('props', 'structure', '5-inch Tri-Blade Prop Set (2 pairs)', 'Generic', 'PROP-5IN', 3.5, 'entry', { diameter: '5 in', blades: '3' }, 'Standard props for 5-inch frames and 2205/2306 motors.', 'Balance props and never stand in the prop plane.'),
  p('props', 'structure', '1045 Propeller Pair', 'Generic', 'PROP-1045', 4.0, 'entry', { diameter: '10 in', pitch: '4.5 in' }, 'Standard props for a 450-class quadcopter.', 'Balance props and never stand in the prop plane.'),
  p('props', 'structure', 'Carbon 3-Blade Prop Set', 'Generic', 'PROP-CARBON-3B', 14.0, 'performance', { diameter: '9 in', material: 'carbon' }, 'Stiffer props for smoother, quieter flight.', 'Inspect for cracks after every crash.'),
  p('brushless_motor', 'drive_motor', '1104 7500 KV Micro Motor', 'Generic', '1104-7500KV', 9.5, 'entry', { stator: '1104', kv: '7500', voltage: '2S' }, 'Tiny brushless motor for lightweight micro quadcopters.', 'Best used with a small prop and a 2S pack; check ESC timing.'),
  p('brushless_motor', 'drive_motor', '2205 2300 KV Brushless Motor', 'Generic', '2205-2300KV', 22.0, 'balanced', { stator: '2205', kv: '2300', voltage: '3–4S' }, 'Efficient quadcopter motor with good thrust for a first build.', 'Match prop size to motor KV and check ESC current rating.'),
  p('brushless_motor', 'drive_motor', '2306 2400 KV Brushless Motor', 'Generic', '2306-2400KV', 33.0, 'performance', { stator: '2306', kv: '2400', voltage: '4S' }, 'Higher thrust for freestyle and payload flight.', 'Balance props and inspect bearings after hard landings.'),
  p('brushless_motor', 'drive_motor', '2806.5 Long-Range Motor', 'Generic', '2806-1300KV', 46.0, 'competition', { stator: '2806.5', kv: '1300', voltage: '6S' }, 'Efficient long-endurance motor for cinematic and mapping craft.', 'Use a 6S-rated ESC and log motor temperature.'),
  p('drone_frame', 'structure', '180 Micro Plastic Frame', 'Generic', 'FRAME-180', 9.0, 'entry', { wheelbase: '180 mm', material: 'plastic' }, 'Light micro frame for indoor brushless builds.', 'Keep props small and add a battery strap.'),
  p('drone_frame', 'structure', '450 Glass-Fiber Quad Frame', 'Generic', 'FRAME-450', 24.0, 'balanced', { wheelbase: '450 mm', material: 'glass fiber' }, 'Spacious, repairable frame for a first quadcopter.', 'Add threadlocker to every frame screw.'),
  p('drone_frame', 'structure', '5-inch Carbon Race Frame', 'Generic', 'FRAME-5IN', 42.0, 'performance', { wheelbase: '220 mm', material: 'carbon fiber' }, 'Stiff, crash-tolerant frame for FPV and acro flight.', 'Route antenna away from carbon edges.'),
  p('drone_frame', 'structure', '7-inch Long-Range Frame', 'Generic', 'FRAME-7IN', 58.0, 'competition', { wheelbase: '295 mm', material: 'carbon fiber' }, 'Vibration-damped frame for long-endurance missions.', 'Soft-mount the flight controller and check prop clearance.'),
  p('flight_battery', 'power', '2S 800 mAh LiPo', 'Turnigy', '2S-800', 11.0, 'entry', { voltage: '7.4 V', capacity: '800 mAh', connector: 'XT30' }, 'Small flight pack for micro quadcopters.', 'Check the connector and cell count before charging.'),
  p('flight_battery', 'power', '3S 1500 mAh LiPo', 'Turnigy', '3S-1500', 24.0, 'balanced', { voltage: '11.1 V', capacity: '1500 mAh', connector: 'XT30' }, 'Light flight pack for a 5-inch quadcopter.', 'Store at 3.8 V/cell and charge in a LiPo bag.'),
  p('flight_battery', 'power', '4S 1500 mAh LiPo', 'Turnigy', '4S-1500', 34.0, 'performance', { voltage: '14.8 V', capacity: '1500 mAh', connector: 'XT60' }, 'More punch and headroom for freestyle flight.', 'Check ESC and motor voltage ratings before use.'),
  p('flight_battery', 'power', '6S 1300 mAh LiPo', 'Turnigy', '6S-1300', 48.0, 'competition', { voltage: '22.2 V', capacity: '1300 mAh', connector: 'XT60' }, 'High-voltage pack for efficient long-range craft.', 'Use a 6S-rated power train and a voltage alarm.'),
  p('pump', 'actuator', '5 V Diaphragm Pump', 'Generic', 'PUMP-5V', 9.5, 'entry', { flow: '1.5 L/min', voltage: '5 V' }, 'Small water pump for a fire-fighting demo.', 'Use a relay/MOSFET and a flyback diode.'),
  p('pump', 'actuator', '12 V High-Pressure Pump', 'Generic', 'PUMP-12V', 24.0, 'performance', { flow: '4 L/min', voltage: '12 V' }, 'Stronger spray for a larger demonstration.', 'Keep water away from electronics and use a fuse.'),
  p('kicker', 'actuator', 'Solenoid Kicker', 'Generic', 'KICK-SOLENOID', 12.0, 'entry', { stroke: '10 mm', voltage: '12 V' }, 'Simple match kicker for a soccer robot.', 'Use a MOSFET with a flyback diode and a charge capacitor.'),
  p('kicker', 'actuator', 'Flywheel Kicker', 'Generic', 'KICK-FLYWHEEL', 26.0, 'performance', { motor: 'brushless', energy: 'adjustable' }, 'Stronger, adjustable kick for competition soccer.', 'Guard the flywheel and add a spin-down timeout.'),
  p('dribbler', 'actuator', '5 V Roller Dribbler', 'Generic', 'DRIB-5V', 11.0, 'entry', { motor: 'brushed', roller: 'silicone' }, 'Keeps the ball close while driving.', 'Clean the roller to maintain grip.'),
  p('dribbler', 'actuator', 'Brushless Dribbler', 'Generic', 'DRIB-BL', 25.0, 'performance', { motor: 'brushless', roller: 'silicone' }, 'High-speed ball control for competition soccer.', 'Tune roller speed with the kicker timing.'),

  // ---------------------------------------------------------------------------
  // Electronics projects beyond robots: sensing, display, alarms, access,
  // IoT, home automation, health and measurement. Prices are typical local
  // (Jordan) shop prices for the common module versions.
  // ---------------------------------------------------------------------------
  p('controller', 'controller', 'Arduino Uno R3 (compatible)', 'Arduino', 'UNO-R3', 7.5, 'entry', { logic: '5 V', io: '20 pins', clock: '16 MHz' }, 'The classic beginner board: easy to wire with jumper leads and shields.', 'Powered over USB or a 7–12 V barrel jack.'),

  // Gas and air
  p('gas_sensor', 'sensor', 'MQ-2 Gas & Smoke Sensor', 'Winsen', 'MQ-2', 1.8, 'entry', { detects: 'LPG, propane, smoke, H₂', output: 'analog + digital', heater: '5 V / 150 mA' }, 'Standard sensor for kitchen gas leaks and smoke alarms.', 'Let it warm up 2–3 minutes (24 h burn-in for best accuracy); output is 0–5 V.'),
  p('gas_sensor', 'sensor', 'MQ-135 Air Quality Sensor', 'Winsen', 'MQ-135', 2.6, 'entry', { detects: 'CO₂ trend, NH₃, benzene, smoke', output: 'analog + digital' }, 'Air-quality and ventilation projects.', 'Gives a relative reading, not a calibrated CO₂ ppm.'),
  p('gas_sensor', 'sensor', 'MQ-7 Carbon Monoxide Sensor', 'Winsen', 'MQ-7', 2.6, 'entry', { detects: 'CO', output: 'analog + digital' }, 'Carbon-monoxide alarm for heaters and garages.', 'Datasheet heater cycle is 5 V / 1.4 V; a steady 5 V works for a demo.'),
  p('gas_sensor', 'sensor', 'MQ-3 Alcohol Sensor', 'Winsen', 'MQ-3', 2.2, 'entry', { detects: 'alcohol vapour', output: 'analog + digital' }, 'Breath-alcohol demo projects.', 'Not a certified breathalyser.'),
  p('gas_sensor', 'sensor', 'MQ-4 Methane Sensor', 'Winsen', 'MQ-4', 2.4, 'entry', { detects: 'methane, natural gas', output: 'analog + digital' }, 'Natural-gas leak detection.', 'Mount high: methane rises.'),
  p('dust_sensor', 'sensor', 'Sharp GP2Y1010 Dust Sensor', 'Sharp', 'GP2Y1010', 6.5, 'balanced', { detects: 'PM2.5 / dust', output: 'analog' }, 'Dust and smoke particles for air monitors.', 'Needs a 150 Ω resistor and 220 µF capacitor on the LED supply.'),

  // Climate
  p('temp_sensor', 'sensor', 'DHT11 Temperature & Humidity', 'Aosong', 'DHT11', 1.8, 'entry', { range: '0–50 °C, 20–90 %RH', accuracy: '±2 °C' }, 'Cheapest room temperature and humidity reading.', 'Read at most once per second.'),
  p('temp_sensor', 'sensor', 'DHT22 Temperature & Humidity', 'Aosong', 'DHT22', 5.5, 'balanced', { range: '−40–80 °C, 0–100 %RH', accuracy: '±0.5 °C' }, 'More accurate climate sensor for weather stations and incubators.', 'Read at most every 2 seconds.'),
  p('temp_sensor', 'sensor', 'DS18B20 Waterproof Probe', 'Maxim', 'DS18B20', 2.6, 'entry', { range: '−55–125 °C', accuracy: '±0.5 °C', bus: '1-Wire' }, 'Waterproof probe for liquids, aquariums and soil.', 'Needs a 4.7 kΩ pull-up from DATA to VCC.'),
  p('temp_sensor', 'sensor', 'SHT31 Temperature & Humidity (I²C)', 'Sensirion', 'SHT31', 6.5, 'performance', { range: '−40–125 °C, 0–100 %RH', accuracy: '±0.3 °C, ±2 %RH', bus: 'I²C' }, 'Accurate climate sensor for greenhouses and incubators; reads fast, no 2-second wait.', 'Keep it out of direct sun and water spray.'),
  p('temp_sensor', 'sensor', 'AHT20 Temperature & Humidity (I²C)', 'Aosong', 'AHT20', 3.2, 'balanced', { range: '−40–85 °C, 0–100 %RH', accuracy: '±0.3 °C, ±2 %RH', bus: 'I²C' }, 'Small, cheap and more accurate than a DHT11.', 'Usually sold on one board with a BMP280; both share SDA/SCL.'),
  p('temp_sensor', 'sensor', 'BME280 Temp / Humidity / Pressure', 'Bosch', 'BME280', 6.8, 'performance', { range: '−40–85 °C', pressure: '300–1100 hPa', bus: 'I²C' }, 'Weather-station grade sensor with barometric pressure.', 'Check the module is BME280 (not BMP280, which has no humidity).'),
  p('uv_sensor', 'sensor', 'GUVA-S12SD UV Sensor', 'Genicom', 'GUVA-S12SD', 3.0, 'entry', { range: '240–370 nm', output: 'analog' }, 'UV index for weather stations.', 'Place in direct sunlight behind clear (UV-transparent) cover.'),
  p('light_sensor', 'sensor', 'LDR Light Sensor Module', 'Generic', 'LDR-MOD', 0.8, 'entry', { output: 'analog + digital' }, 'Day/night detection for automatic lights.', 'Reading is relative; set the threshold on site.'),
  p('light_sensor', 'sensor', 'BH1750 Light Sensor (lux)', 'ROHM', 'BH1750', 2.5, 'balanced', { range: '1–65535 lx', bus: 'I²C' }, 'Calibrated light level in lux.', 'Address 0x23 (ADDR low).'),

  // Presence, motion, touch
  p('motion_sensor', 'sensor', 'HC-SR501 PIR Motion Sensor', 'Generic', 'HC-SR501', 2.0, 'entry', { range: '3–7 m', angle: '110°', output: '3.3 V digital' }, 'Detects people moving for alarms and automatic lights.', 'Wait 60 s after power-up; adjust delay and sensitivity pots.'),
  p('motion_sensor', 'sensor', 'RCWL-0516 Microwave Radar', 'Generic', 'RCWL-0516', 1.6, 'entry', { range: '5–7 m', output: '3.3 V digital' }, 'Sees motion through plastic enclosures.', 'Also sees through thin walls; keep it away from fans.'),
  p('touch_sensor', 'sensor', 'TTP223 Touch Button', 'Generic', 'TTP223', 0.6, 'entry', { output: 'digital' }, 'Touch button that works through thin plastic.', 'Works on 2–5.5 V.'),
  p('vibration_sensor', 'sensor', 'SW-420 Vibration Sensor', 'Generic', 'SW-420', 0.9, 'entry', { output: 'digital' }, 'Knock and tamper detection.', 'Adjust the sensitivity pot.'),
  p('sound_sensor', 'sensor', 'KY-038 Sound Sensor', 'Generic', 'KY-038', 1.2, 'entry', { output: 'analog + digital' }, 'Clap switches and noise alarms.', 'Detects loudness, not speech.'),
  p('sound_sensor', 'sensor', 'MAX4466 Microphone Amplifier', 'Maxim', 'MAX4466', 4.0, 'balanced', { output: 'analog', gain: 'adjustable' }, 'Cleaner audio level for sound meters.', 'Power from 3.3 V for the quietest output.'),
  p('color_sensor', 'sensor', 'TCS3200 Colour Sensor', 'ams', 'TCS3200', 5.0, 'balanced', { output: 'frequency' }, 'Colour sorting machines.', 'Shield it from ambient light.'),

  // Water, soil, flow
  p('soil_sensor', 'sensor', 'Capacitive Soil Moisture v1.2', 'Generic', 'SOIL-CAP', 2.0, 'entry', { output: 'analog', type: 'capacitive' }, 'Corrosion-free soil moisture for smart irrigation.', 'Calibrate dry (air) and wet (water) readings.'),
  p('soil_sensor', 'sensor', 'Resistive Soil Moisture (YL-69)', 'Generic', 'SOIL-RES', 1.0, 'entry', { output: 'analog + digital', type: 'resistive' }, 'Cheapest soil moisture reading.', 'Corrodes in weeks; power it only while reading.'),
  p('water_sensor', 'sensor', 'Rain Sensor Board (FC-37)', 'Generic', 'RAIN-FC37', 1.2, 'entry', { output: 'analog + digital' }, 'Detects rain for automatic covers and windows.', 'Dry the board between readings.'),
  p('water_sensor', 'sensor', 'Water Level Sensor', 'Generic', 'WATER-LEVEL', 1.0, 'entry', { output: 'analog', depth: '0–40 mm' }, 'Detects water level in a small tank or leak.', 'Corrodes when powered continuously.'),
  p('water_sensor', 'sensor', 'Float Level Switch', 'Generic', 'FLOAT-SWITCH', 2.0, 'entry', { output: 'contact' }, 'Reliable full/empty switch for tanks.', 'Use INPUT_PULLUP; one wire to GND.'),
  p('flow_sensor', 'sensor', 'YF-S201 Water Flow Sensor', 'Generic', 'YF-S201', 5.5, 'balanced', { range: '1–30 L/min', output: 'pulses' }, 'Measures water use and pump flow.', 'About 450 pulses per litre; calibrate with a jug.'),
  p('ph_sensor', 'sensor', 'Analog pH Sensor Kit', 'DFRobot', 'PH-SENSOR', 18.0, 'performance', { range: 'pH 0–14', output: 'analog' }, 'pH for hydroponics and aquariums.', 'Calibrate with pH 4 and 7 buffers; keep the probe wet.'),
  p('tds_sensor', 'sensor', 'TDS Water Quality Sensor', 'DFRobot', 'TDS-SENSOR', 8.0, 'balanced', { range: '0–1000 ppm', output: 'analog' }, 'Drinking-water and hydroponics quality.', 'Compensate for temperature (add a DS18B20).'),

  // Health and measurement
  p('heart_sensor', 'sensor', 'MAX30102 Heart Rate & SpO₂', 'Maxim', 'MAX30102', 4.5, 'balanced', { measures: 'pulse, SpO₂', bus: 'I²C' }, 'Pulse and oxygen readings for health projects.', 'Educational only, not a medical device.'),
  p('heart_sensor', 'sensor', 'Pulse Sensor (analog)', 'World Famous Electronics', 'PULSE-SENSOR', 3.0, 'entry', { measures: 'pulse', output: 'analog' }, 'Simple heartbeat signal for beginners.', 'Hold the finger still.'),
  p('load_cell', 'sensor', 'HX711 + 5 kg Load Cell', 'Avia', 'HX711-5KG', 4.5, 'entry', { range: '0–5 kg', output: '24-bit ADC' }, 'Kitchen scales and weight-based dispensers.', 'Calibrate with a known weight.'),
  p('load_cell', 'sensor', 'HX711 + 4× 50 kg Body Scale Cells', 'Avia', 'HX711-200KG', 9.0, 'balanced', { range: '0–200 kg', output: '24-bit ADC' }, 'Body or luggage scales.', 'Wire the four half-bridges as a full Wheatstone bridge.'),
  p('current_sensor', 'sensor', 'ACS712 20 A Current Sensor', 'Allegro', 'ACS712-20A', 2.6, 'entry', { range: '±20 A', output: 'analog' }, 'Measures current drawn by a load.', 'Only for low-voltage DC; do not use on mains without an isolated module.'),
  p('current_sensor', 'sensor', 'INA219 Current & Voltage Monitor', 'Texas Instruments', 'INA219', 3.8, 'balanced', { range: '±3.2 A, 26 V', bus: 'I²C' }, 'Battery and solar power monitoring.', 'Shunt in the high side of the load.'),
  p('distance_sensor', 'sensor', 'JSN-SR04T Waterproof Ultrasonic', 'Generic', 'JSN-SR04T', 7.0, 'balanced', { range: '25–450 cm', voltage: '5 V' }, 'Waterproof distance for tank levels and parking sensors.', 'Minimum range is 25 cm.'),

  // Identity and input
  p('fingerprint', 'sensor', 'AS608 Fingerprint Sensor', 'Synochip', 'AS608', 18.0, 'balanced', { templates: '162', interface: 'UART' }, 'Fingerprint door locks and attendance systems.', 'Enrol fingers with the Adafruit example first.'),
  p('rfid', 'sensor', 'RC522 RFID Reader + Cards', 'NXP', 'RC522', 3.5, 'entry', { frequency: '13.56 MHz', interface: 'SPI' }, 'Card-based door locks and attendance.', 'Power from 3.3 V only.'),
  p('keypad', 'input', '4×4 Membrane Keypad', 'Generic', 'KEYPAD-4X4', 1.5, 'entry', { keys: '16' }, 'PIN codes for locks and safes.', 'Uses 8 pins.'),
  p('button', 'input', 'Push Buttons (pack of 4)', 'Generic', 'BUTTONS-4', 0.6, 'entry', { count: '4' }, 'Simple user input.', 'Wire to GND and use INPUT_PULLUP.'),
  p('joystick', 'input', 'KY-023 Joystick Module', 'Generic', 'JOYSTICK', 1.5, 'entry', { axes: '2 + button' }, 'Two-axis control for games and pan-tilt.', 'Centre reads about half scale.'),
  p('ir_remote', 'input', 'IR Receiver + Remote Kit', 'Generic', 'IR-KIT', 1.5, 'entry', { frequency: '38 kHz' }, 'Control a project from a TV-style remote.', 'Read codes once with the IRremote example.'),
  p('rotary_encoder', 'input', 'KY-040 Rotary Encoder', 'Generic', 'KY-040', 1.2, 'entry', { detents: '20' }, 'Menu knob for settings.', 'Debounce in software.'),

  // Displays and light
  p('display', 'output', '0.96" OLED Display (I²C)', 'Generic', 'OLED-096', 4.5, 'entry', { resolution: '128×64', bus: 'I²C' }, 'Sharp small screen for readings and menus.', 'Address 0x3C on most modules.'),
  p('display', 'output', '16×2 LCD with I²C Backpack', 'Generic', 'LCD1602-I2C', 4.0, 'entry', { size: '16×2', bus: 'I²C' }, 'Large readable text for meters and menus.', 'Adjust the contrast pot if the screen looks blank.'),
  p('display', 'output', '20×4 LCD with I²C Backpack', 'Generic', 'LCD2004-I2C', 7.5, 'balanced', { size: '20×4', bus: 'I²C' }, 'More lines for dashboards.', 'Address 0x27 or 0x3F.'),
  p('display', 'output', 'TM1637 4-Digit Display', 'Generic', 'TM1637', 2.0, 'entry', { digits: '4' }, 'Clocks, counters and timers.', 'Two wires: CLK and DIO.'),
  p('display', 'output', '2.8" TFT Touch Display (ILI9341)', 'Generic', 'TFT-28', 14.0, 'performance', { resolution: '320×240', bus: 'SPI' }, 'Colour screen for graphs and touch menus.', '3.3 V logic.'),
  p('buzzer', 'output', 'Active Buzzer Module', 'Generic', 'BUZZER-ACTIVE', 0.7, 'entry', { sound: 'fixed tone' }, 'Loud alarm beep with one pin.', 'Just switch the pin HIGH.'),
  p('buzzer', 'output', 'Passive Buzzer Module', 'Generic', 'BUZZER-PASSIVE', 0.7, 'entry', { sound: 'any tone' }, 'Melodies and different alarm tones.', 'Drive with tone().'),
  p('audio', 'output', 'DFPlayer Mini + 3 W Speaker', 'DFRobot', 'DFPLAYER', 4.8, 'balanced', { storage: 'micro SD', power: '3 W' }, 'Voice messages and recorded alarms.', 'Add a 1 kΩ resistor in the RX line.'),
  p('led', 'output', 'RGB LED Module', 'Generic', 'RGB-LED', 0.8, 'entry', { colours: 'RGB' }, 'Status light in any colour.', 'Three PWM pins.'),
  p('led', 'output', 'WS2812B LED Strip (1 m, 60 LEDs)', 'Worldsemi', 'WS2812B-1M', 8.0, 'balanced', { leds: '60', voltage: '5 V' }, 'Addressable lighting effects.', 'Up to 3.6 A at full white: power it from the 5 V supply, not the board.'),
  p('led', 'output', 'MAX7219 8×8 LED Matrix', 'Maxim', 'MAX7219', 3.5, 'entry', { leds: '64' }, 'Scrolling text and icons.', 'Chain several for longer text.'),

  // Switching and motion
  p('relay', 'output', '1-Channel 5 V Relay Module', 'Songle', 'RELAY-1CH', 1.5, 'entry', { contacts: '10 A 250 VAC / 30 VDC' }, 'Switches lamps, pumps, fans and locks.', 'Mains wiring must be enclosed and done by a qualified person.'),
  p('relay', 'output', '2-Channel 5 V Relay Module', 'Songle', 'RELAY-2CH', 2.5, 'entry', { contacts: '10 A 250 VAC / 30 VDC' }, 'Two loads from one module.', 'Mains wiring must be enclosed and done by a qualified person.'),
  p('relay', 'output', '4-Channel 5 V Relay Module', 'Songle', 'RELAY-4CH', 4.5, 'balanced', { contacts: '10 A 250 VAC / 30 VDC' }, 'Home-automation boards with four loads.', 'Needs about 300 mA with all relays on.'),
  p('lock', 'actuator', '12 V Solenoid Door Lock', 'Generic', 'LOCK-12V', 7.0, 'entry', { voltage: '12 V', current: '0.6 A' }, 'Electric lock for doors, drawers and boxes.', 'Never leave it energised for long; add a flyback diode.'),
  p('stepper', 'actuator', '28BYJ-48 Stepper + ULN2003', 'Generic', 'STEPPER-28BYJ', 3.5, 'entry', { steps: '2048 / rev', voltage: '5 V' }, 'Slow precise motion: feeders, blinds, dials.', 'Slow (about 15 rpm).'),
  p('stepper', 'actuator', 'NEMA17 Stepper + A4988 Driver', 'Generic', 'NEMA17-A4988', 16.0, 'balanced', { torque: '4 kg·cm', voltage: '12 V' }, 'Strong precise motion for plotters and sliders.', 'Set the A4988 current limit before use.'),
  p('fan', 'actuator', '5 V 40 mm Fan', 'Generic', 'FAN-5V', 1.5, 'entry', { voltage: '5 V', current: '0.15 A' }, 'Ventilation for enclosures and smart cooling.', 'Switch through a MOSFET or relay.'),
  p('vibration', 'actuator', 'Coin Vibration Motor', 'Generic', 'VIBRO-COIN', 1.0, 'entry', { voltage: '3 V' }, 'Silent alerts in wearables.', 'Drive through a transistor.'),

  // Connectivity, time, storage, location
  p('gps', 'communication', 'NEO-6M GPS Module', 'u-blox', 'NEO-6M', 9.0, 'entry', { accuracy: '~2.5 m', interface: 'UART' }, 'Location tracking.', 'First fix outdoors can take a few minutes.'),
  p('gps', 'communication', 'NEO-M8N GPS Module', 'u-blox', 'NEO-M8N', 18.0, 'balanced', { accuracy: '~2 m', gnss: 'GPS + GLONASS + Galileo' }, 'Faster, more reliable fixes.', 'Keep the antenna facing the sky.'),
  p('gsm', 'communication', 'SIM800L GSM/GPRS Module', 'SIMCom', 'SIM800L', 8.5, 'entry', { network: '2G', interface: 'UART' }, 'SMS and calls from a project.', '2G only: check your operator still has 2G. Needs 3.7–4.2 V with 2 A peaks.'),
  p('gsm', 'communication', 'A7670 4G LTE Module', 'SIMCom', 'A7670', 24.0, 'balanced', { network: '4G LTE', interface: 'UART' }, 'SMS, calls and data on 4G networks.', 'Use the 5 V breakout version with its own regulator.'),
  p('rtc', 'sensor', 'DS3231 Real-Time Clock', 'Maxim', 'DS3231', 2.5, 'entry', { accuracy: '±2 ppm', bus: 'I²C' }, 'Keeps accurate time for schedules and logs.', 'Uses a CR2032 backup cell.'),
  p('sd_card', 'storage', 'Micro SD Card Module', 'Generic', 'SD-MODULE', 1.2, 'entry', { interface: 'SPI' }, 'Data logging to a memory card.', 'Format the card as FAT32.'),

  // Power for projects that stay plugged in
  p('power_supply', 'power', '5 V 2 A USB Adapter + Cable', 'Generic', 'ADAPTER-5V-2A', 3.0, 'entry', { output: '5 V', current: '2 A' }, 'Clean power for projects that stay plugged in.', 'Use a good cable; thin cables drop voltage.'),
  p('power_supply', 'power', '12 V 2 A Adapter + DC Jack', 'Generic', 'ADAPTER-12V-2A', 4.5, 'entry', { output: '12 V', current: '2 A' }, 'Powers 12 V locks, pumps and LED strips.', 'Add a 5 V buck for the controller.'),
  p('power_supply', 'power', '18650 Cell + TP4056 Charger + 5 V Boost', 'Generic', 'LIION-1S-KIT', 5.5, 'entry', { output: '5 V', capacity: '~2500 mAh' }, 'Portable, rechargeable power for handheld projects.', 'Use a protected cell.'),
  p('wiring_kit', 'accessory', 'Breadboard + Jumper Wire Kit', 'Generic', 'BREADBOARD-KIT', 3.0, 'entry', { breadboard: '830 points', jumpers: '65' }, 'Build and test without soldering.', 'Move to a perfboard once it works.'),
];

function p(
  key: string,
  category: string,
  name: string,
  manufacturer: string,
  model: string,
  priceJod: number,
  tier: PartTier,
  specs: Record<string, string | number>,
  rationale: string,
  notes: string,
): CatalogPart {
  return {
    key,
    role: key,
    category,
    name,
    manufacturer,
    model,
    priceJod,
    tier,
    specs,
    rationale,
    notes,
  };
}

export const PART_CATALOG: Record<string, CatalogPart[]> = PART_ROWS.reduce<Record<string, CatalogPart[]>>(
  (catalog, part) => {
    catalog[part.role] = [...(catalog[part.role] ?? []), part];
    return catalog;
  },
  {},
);

// Add a few role aliases without duplicating the rows.
PART_CATALOG.drive_motors = PART_CATALOG.drive_motor;
PART_CATALOG.line_sensors = PART_CATALOG.line_sensor;
PART_CATALOG.distance_sensors = PART_CATALOG.distance_sensor;
PART_CATALOG.power = PART_CATALOG.regulator;

export interface OwnedPartOption {
  id: string;
  label: string;
  category: string;
  roles: string[];
  estimatedValueJod: number;
  hint: string;
}

export const OWNED_PART_OPTIONS: OwnedPartOption[] = [
  {
    id: 'owned-arduino-uno',
    label: 'Arduino Uno / Nano',
    category: 'controller',
    roles: ['controller'],
    estimatedValueJod: 11,
    hint: 'Any classic 5 V Arduino board on your bench.',
  },
  {
    id: 'owned-esp32',
    label: 'ESP32 DevKit',
    category: 'controller',
    roles: ['controller'],
    estimatedValueJod: 12,
    hint: 'ESP32 / ESP32-S3 development board.',
  },
  {
    id: 'owned-pico',
    label: 'Raspberry Pi Pico / Pico W',
    category: 'controller',
    roles: ['controller'],
    estimatedValueJod: 12,
    hint: 'RP2040-based board, with or without Wi-Fi.',
  },
  {
    id: 'owned-pi',
    label: 'Raspberry Pi 4 / 5',
    category: 'controller',
    roles: ['controller'],
    estimatedValueJod: 70,
    hint: 'Pi-class single-board computer for vision or ROS.',
  },
  {
    id: 'owned-tb6612',
    label: 'TB6612FNG / DRV8833 driver',
    category: 'motor_driver',
    roles: ['motor_driver'],
    estimatedValueJod: 6,
    hint: 'Small dual H-bridge for brushed motors.',
  },
  {
    id: 'owned-l298n',
    label: 'L298N motor driver',
    category: 'motor_driver',
    roles: ['motor_driver'],
    estimatedValueJod: 4,
    hint: 'Classic dual H-bridge module.',
  },
  {
    id: 'owned-tt-motor',
    label: 'TT / N20 gearmotor pair',
    category: 'drive_motor',
    roles: ['drive_motor'],
    estimatedValueJod: 7,
    hint: 'Two small geared motors with wheels.',
  },
  {
    id: 'owned-37d',
    label: '37D / 5203 gearmotor pair',
    category: 'drive_motor',
    roles: ['drive_motor'],
    estimatedValueJod: 24,
    hint: 'Stronger gearmotors for rovers and sumo.',
  },
  {
    id: 'owned-sg90',
    label: 'SG90 / MG90S servos',
    category: 'servo',
    roles: ['servo'],
    estimatedValueJod: 5,
    hint: 'Micro servos for grippers and pan-tilt.',
  },
  {
    id: 'owned-mg996r',
    label: 'MG996R / DS3218 servos',
    category: 'servo',
    roles: ['servo'],
    estimatedValueJod: 10,
    hint: 'High-torque standard servos.',
  },
  {
    id: 'owned-ultrasonic',
    label: 'HC-SR04 ultrasonic',
    category: 'distance_sensor',
    roles: ['distance_sensor'],
    estimatedValueJod: 3,
    hint: 'Classic 5 V ultrasonic rangefinder.',
  },
  {
    id: 'owned-tof',
    label: 'VL53L0X ToF',
    category: 'distance_sensor',
    roles: ['distance_sensor'],
    estimatedValueJod: 8,
    hint: 'I²C time-of-flight distance sensor.',
  },
  {
    id: 'owned-ir-array',
    label: 'TCRT / QTR line array',
    category: 'line_sensor',
    roles: ['line_sensor'],
    estimatedValueJod: 8,
    hint: 'Reflectance array for line or ring edge detection.',
  },
  {
    id: 'owned-mpu6050',
    label: 'MPU6050 / MPU9250 IMU',
    category: 'imu',
    roles: ['imu'],
    estimatedValueJod: 5,
    hint: 'Accelerometer + gyro module.',
  },
  {
    id: 'owned-esp32-cam',
    label: 'ESP32-CAM',
    category: 'camera',
    roles: ['camera'],
    estimatedValueJod: 10,
    hint: 'Low-cost Wi-Fi camera module.',
  },
  {
    id: 'owned-pi-camera',
    label: 'Raspberry Pi Camera',
    category: 'camera',
    roles: ['camera'],
    estimatedValueJod: 28,
    hint: 'CSI camera for a Pi-based vision robot.',
  },
  {
    id: 'owned-lipo-2s',
    label: '2S 7.4 V LiPo + charger',
    category: 'battery',
    roles: ['battery'],
    estimatedValueJod: 18,
    hint: 'Fused 2S pack with a balance charger.',
  },
  {
    id: 'owned-lipo-3s',
    label: '3S 11.1 V LiPo + charger',
    category: 'battery',
    roles: ['battery'],
    estimatedValueJod: 36,
    hint: 'Higher-voltage pack for stronger drive.',
  },
  {
    id: 'owned-18650',
    label: '18650 battery pack',
    category: 'battery',
    roles: ['battery'],
    estimatedValueJod: 14,
    hint: 'Reclaimed or new 18650 cells with a BMS.',
  },
  {
    id: 'owned-buck',
    label: 'LM2596 / MP1584 buck',
    category: 'regulator',
    roles: ['regulator'],
    estimatedValueJod: 4,
    hint: 'Adjustable step-down converter.',
  },
  {
    id: 'owned-chassis-2wd',
    label: '2WD acrylic chassis',
    category: 'chassis',
    roles: ['chassis', 'frame_kit'],
    estimatedValueJod: 5,
    hint: 'A spare two-wheel chassis kit.',
  },
  {
    id: 'owned-chassis-4wd',
    label: '4WD aluminum chassis',
    category: 'chassis',
    roles: ['chassis', 'frame_kit'],
    estimatedValueJod: 18,
    hint: 'Rigid four-wheel rover frame.',
  },
  {
    id: 'owned-rc-radio',
    label: 'RC transmitter + receiver',
    category: 'radio',
    roles: ['radio', 'telemetry'],
    estimatedValueJod: 25,
    hint: 'A working hobby RC link.',
  },
  {
    id: 'owned-brushless',
    label: 'Brushless motor + ESC',
    category: 'drive_motor',
    roles: ['drive_motor', 'weapon'],
    estimatedValueJod: 30,
    hint: 'Spare brushless power system.',
  },
];

export function ownedPartById(id: string): OwnedPartOption | undefined {
  return OWNED_PART_OPTIONS.find((option) => option.id === id);
}

export function robotBudgetAdvice(budgetJod: number, type: RobotType): {
  recommended: boolean;
  deltaJod: number;
  message: string;
} {
  const blueprint = robotBlueprint(type);
  if (budgetJod >= blueprint.minBudgetJod) {
    return {
      recommended: true,
      deltaJod: budgetJod - blueprint.minBudgetJod,
      message:
        budgetJod >= blueprint.minBudgetJod + 60
          ? 'Budget leaves room for an upgraded sensor or stronger drive.'
          : 'Budget fits the recommended foundation for this robot.',
    };
  }
  return {
    recommended: false,
    deltaJod: blueprint.minBudgetJod - budgetJod,
    message: `Add about ${blueprint.minBudgetJod - budgetJod} JD to unlock the recommended foundation. We can still build a reduced version.`,
  };
}

export function budgetTierLabel(tier: BudgetTier): string {
  return budgetTierMeta(tier).label;
}

export function tierRank(tier: BudgetTier): number {
  return TIER_RANK[tier];
}
