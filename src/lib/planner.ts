// Budget-aware parts planner shared by the HTTP API and the Albayraq agent.
// Pure TypeScript with no server dependencies so it can be unit-tested directly.
import {
  PART_CATALOG,
  ROBOT_ROLE_LABELS,
  robotBlueprint,
  type CatalogPart,
} from './robotics.ts';
import type { BudgetTier, OwnedPart, PartTier, RobotType, StoreName, StoreOffer } from '../types.ts';

export const STORE_META: Record<
  StoreName,
  { label: string; factor: number; url: string; availability: string }
> = {
  temu: {
    label: 'Temu',
    factor: 0.62,
    url: 'https://www.temu.com/search_result.html?search_key=',
    availability: 'in_stock',
  },
  aliexpress: {
    label: 'AliExpress',
    factor: 0.68,
    url: 'https://www.aliexpress.com/w/wholesale-',
    availability: 'in_stock',
  },
  mikroelectron: {
    label: 'MikroElectron',
    factor: 0.96,
    url: 'https://mikroelectron.com/search?q=',
    availability: 'in_stock',
  },
  waslleh: {
    label: 'Waslleh',
    factor: 1.03,
    url: 'https://waslleh.com/?s=',
    availability: 'low_stock',
  },
  ghanimjo: {
    label: 'Ghanim Jo',
    factor: 1.12,
    url: 'https://ghanimjo.com/?s=',
    availability: 'in_stock',
  },
  alibaba: {
    label: 'Alibaba',
    factor: 0.58,
    url: 'https://www.alibaba.com/trade/search?SearchText=',
    availability: 'in_stock',
  },
  digikey: {
    label: 'DigiKey',
    factor: 1.6,
    url: 'https://www.digikey.com/en/products/result?keywords=',
    availability: 'in_stock',
  },
  farnell: {
    label: 'Farnell',
    factor: 1.6,
    url: 'https://export.farnell.com/search?st=',
    availability: 'in_stock',
  },
  market: {
    label: 'Market estimate',
    factor: 1,
    url: 'https://www.google.com/search?tbm=shop&q=',
    availability: 'unknown',
  },
  mouser: {
    label: 'Mouser',
    factor: 1.6,
    url: 'https://www.mouser.com/c/?q=',
    availability: 'in_stock',
  },
  amazon: {
    label: 'Amazon',
    factor: 1.24,
    url: 'https://www.amazon.com/s?k=',
    availability: 'in_stock',
  },
};

/** The five stores named in the proposal: searched by link for every part (their sites block automated price reads). */
export const SEARCH_LINK_STORES: StoreName[] = ['mikroelectron', 'waslleh', 'temu', 'alibaba', 'amazon'];

// Real manufacturer part numbers worth searching by model; everything else
// (catalog keys like "2S-2200" or "CHASSIS-2WD") is searched by its name.
export const REAL_MODELS = /^(L298N|TB6612FNG|DRV8833|BTS7960|MDD10A|HC-SR04|VL53L0X|TF-LUNA|RPLIDAR-A1|TCRT5000|QTR-8RC|MPU6050|MPU9250|BNO085|ESP32-CAM|HC-05|NRF24L01|PCA9685|SG90|MG90S|MG996R|DS3218|ST3215|LM2596|MP1584|T200|MQ-\d+|DHT\d+|DS18B20|BME280|SHT31|AHT20|MAX3010\d|INA219|ACS712|HX711|RC522|AS608|SIM800L|NEO-\dM|DS3231|SSD1306|TM1637|MAX7219)/i;

export function partQuery(name: string, model: string): string {
  const m = model.match(REAL_MODELS);
  if (m) return m[1].toUpperCase();
  return name.replace(/[()×]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Search links for one part in the five proposal stores. */
export function storeSearchLinks(name: string, model: string): Array<{ store: StoreName; label: string; url: string }> {
  const q = encodeURIComponent(partQuery(name, model));
  return SEARCH_LINK_STORES.map((store) => ({ store, label: STORE_META[store].label, url: `${STORE_META[store].url}${q}` }));
}

export function round(n: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export function makeOffers(
  name: string,
  model: string,
  manufacturer: string,
  priceJod: number,
  shops: StoreName[],
): StoreOffer[] {
  const activeShops = shops.length ? shops : (['temu', 'mikroelectron', 'waslleh', 'amazon'] as StoreName[]);
  const seed = [...model].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const variance = ((seed % 9) - 4) * 0.01;
  const q = encodeURIComponent(`${manufacturer} ${model}`.trim());
  const slug = encodeURIComponent(name.toLowerCase().replace(/\s+/g, '-'));

  return activeShops
    .map((store) => {
      const meta = STORE_META[store] ?? STORE_META.temu;
      const storePriceJod = Math.max(0.35, round(priceJod * (meta.factor + variance), 2));
      return {
        store,
        label: meta.label,
        price_jod: storePriceJod.toFixed(2),
        product_url: store === 'aliexpress' ? `${meta.url}${slug}.html` : `${meta.url}${q}`,
        availability: meta.availability,
        is_estimate: true,
        note: 'Curated JOD estimate; confirm live price and stock before ordering.',
      };
    })
    .sort((a, b) => Number(a.price_jod) - Number(b.price_jod));
}

export function cheapestOffer(offers: StoreOffer[]): StoreOffer | null {
  return offers.length > 0 ? offers[0] : null;
}

export function partTierForBudget(tier: BudgetTier): PartTier {
  switch (tier) {
    case 'starter':
      return 'entry';
    case 'maker':
      return 'balanced';
    case 'advanced':
      return 'performance';
    case 'competition':
      return 'competition';
  }
}

export function candidateScore(candidate: CatalogPart, desired: PartTier): number {
  const targetRank = { entry: 0, balanced: 1, performance: 2, competition: 3 }[desired];
  const candidateRank = { entry: 0, balanced: 1, performance: 2, competition: 3 }[candidate.tier];
  return 100 - Math.abs(targetRank - candidateRank) * 10 + Object.keys(candidate.specs).length;
}

export function selectCatalogPart(
  role: string,
  desired: PartTier,
  maxPriceJod: number,
  pool?: CatalogPart[],
): CatalogPart | null {
  const catalog = pool ?? PART_CATALOG[role] ?? [];
  const candidates = catalog.filter((part) => part.priceJod <= maxPriceJod);
  if (!candidates.length) {
    const fallback = catalog.slice().sort((a, b) => a.priceJod - b.priceJod)[0];
    return fallback ?? null;
  }
  return candidates.slice().sort((a, b) => {
    const scoreDiff = candidateScore(b, desired) - candidateScore(a, desired);
    if (scoreDiff !== 0) return scoreDiff;
    return a.priceJod - b.priceJod;
  })[0];
}

// How much of the parts budget each role deserves. Weapons, drive, armor, and
// controllers carry the mission; passive hardware gets a smaller share.
export const ROLE_BUDGET_WEIGHTS: Record<string, number> = {
  weapon: 2.4,
  weapon_esc: 1.6,
  armor: 2.0,
  drive_motor: 2.2,
  motor_driver: 1.4,
  controller: 1.5,
  flight_controller: 1.6,
  servo: 1.5,
  servo_driver: 1.2,
  esc: 1.5,
  battery: 1.3,
  thruster: 2.0,
  lidar: 2.0,
  camera: 1.3,
  imu: 0.9,
  regulator: 0.8,
  chassis: 1.2,
  frame_kit: 1.4,
  prop: 0.6,
  props: 0.6,
  wiring_kit: 0.4,
  power_supply: 0.6,
  wifi: 0.1,
  buzzer: 0.3,
  button: 0.3,
  relay: 0.6,
  fingerprint: 1.4,
  gsm: 1.3,
  gps: 1.2,
};

export function roleWeight(role: string): number {
  return ROLE_BUDGET_WEIGHTS[role] ?? 1.0;
}

export const ROBOT_UPGRADE_PRIORITY: Partial<Record<RobotType, string[]>> = {
  line_follower: ['battery', 'line_sensor', 'controller', 'drive_motor', 'motor_driver', 'distance_sensor', 'chassis'],
  maze_solver: ['battery', 'wall_sensor', 'line_sensor', 'controller', 'encoders', 'drive_motor', 'motor_driver', 'imu', 'chassis'],
  rc_car: ['battery', 'motor_driver', 'drive_motor', 'telemetry', 'controller', 'chassis'],
  obstacle_avoider: ['battery', 'distance_sensor', 'controller', 'drive_motor', 'motor_driver', 'imu', 'chassis'],
  rover: ['battery', 'distance_sensor', 'controller', 'drive_motor', 'motor_driver', 'imu', 'camera', 'chassis'],
  balancing_bot: ['imu', 'controller', 'battery', 'drive_motor', 'motor_driver', 'encoders', 'chassis'],
  sumo_robot: ['battery', 'drive_motor', 'motor_driver', 'weapon', 'line_sensor', 'controller', 'distance_sensor'],
  robot_fight: ['battery', 'weapon', 'weapon_esc', 'drive_motor', 'armor', 'motor_driver', 'controller', 'chassis', 'radio'],
  drone: ['battery', 'esc', 'drive_motor', 'props', 'imu', 'flight_controller', 'frame_kit'],
  robot_arm: ['servo', 'servo_driver', 'controller', 'gripper', 'battery', 'regulator'],
  hexapod: ['servo', 'servo_driver', 'controller', 'battery', 'imu', 'frame_kit'],
  quadruped: ['servo', 'servo_driver', 'controller', 'battery', 'imu', 'frame_kit'],
  humanoid: ['servo', 'servo_driver', 'controller', 'battery', 'imu', 'frame_kit'],
  underwater_rov: ['thruster', 'esc', 'controller', 'camera', 'battery', 'frame_kit'],
  delivery_robot: ['lidar', 'drive_motor', 'controller', 'motor_driver', 'battery', 'chassis'],
  soccer_bot: ['camera', 'drive_motor', 'kicker', 'dribbler', 'controller', 'battery', 'chassis'],
};

export function upgradeOrderFor(robotType: RobotType): string[] {
  return (
    ROBOT_UPGRADE_PRIORITY[robotType] ?? [
      'drive_motor',
      'controller',
      'distance_sensor',
      'imu',
      'battery',
      'camera',
      'lidar',
      'servo',
      'chassis',
    ]
  );
}

// A few roles need domain-specific catalogs: a quadcopter's drive motor is
// brushless, its frame is a drone frame, and its pack is a flight LiPo.
export function catalogRoleFor(robotType: RobotType, role: string): string {
  if (robotType !== 'drone') return role;
  if (role === 'drive_motor') return 'brushless_motor';
  if (role === 'frame_kit') return 'drone_frame';
  if (role === 'battery') return 'flight_battery';
  if (role === 'esc') return 'flight_esc';
  return role;
}

export const FRAME_PREFERENCE: Partial<Record<RobotType, string>> = {
  hexapod: 'hexapod',
  quadruped: 'quadruped',
  humanoid: 'humanoid',
  underwater_rov: 'rov',
};

export function catalogForRole(robotType: RobotType, role: string): CatalogPart[] {
  const parts = PART_CATALOG[catalogRoleFor(robotType, role)] ?? [];
  if (robotType === 'sumo_robot' && role === 'weapon') {
    // Sumo rules reward pushing, not spinning weapons: keep blades and wedges.
    const passive = parts.filter((part) => /blade|wedge/i.test(part.name));
    if (passive.length) return passive;
  }
  if (role === 'frame_kit') {
    const preferred = FRAME_PREFERENCE[robotType];
    if (preferred) {
      const matches = parts.filter((part) =>
        `${part.name} ${part.model} ${part.specs.legs ?? ''}`.toLowerCase().includes(preferred),
      );
      if (matches.length) return matches;
    }
  }
  return parts;
}

export function matchOwnedPart(role: string, category: string, owned: OwnedPart[]): OwnedPart | null {
  return (
    owned.find(
      (part) =>
        part.quantity > 0 &&
        (part.roles.includes(role) || part.category === category || part.roles.includes(category)),
    ) ?? null
  );
}

export interface PartPlanItem {
  role: string;
  category: string;
  part: CatalogPart;
  quantity: number;
  purchaseQuantity: number;
  ownedQuantity: number;
  ownedPart: OwnedPart | null;
  offers: StoreOffer[];
  cheapest: StoreOffer | null;
  unitJod: number;
  lineJod: number;
  budgetFit: PartTier;
  rationale: string;
  upgradeNote: string;
}

export function planParts(
  robotType: RobotType,
  budgetJod: number,
  budgetTier: BudgetTier,
  ownedParts: OwnedPart[],
  shops: StoreName[],
  reservedJod = 0,
  extraRoles: Array<{ role: string; quantity: number }> = [],
): { items: PartPlanItem[]; purchaseJod: number; ownedValueJod: number; purchasedJod: number } {
  const blueprint = robotBlueprint(robotType);
  const desired = partTierForBudget(budgetTier);
  // Reserve the chassis print and a small contingency so parts + print stay
  // inside the user's ceiling instead of silently overshooting.
  const spare = Math.max(2, budgetJod * 0.03);
  const partsBudget = Math.max(12, budgetJod - reservedJod - spare);
  // Function roles from the request (electronics projects) join the blueprint's own.
  const roles = [...blueprint.roles, ...extraRoles.filter((r) => !blueprint.roles.some((b) => b.role === r.role) && PART_CATALOG[r.role]?.length)];

  // Allocate the parts budget by how much each role matters to this robot type.
  // Drive, weapons, armor, and controllers get a larger share than passive wiring.
  const weightOf = (role: string, quantity: number) => roleWeight(role) * Math.max(1, quantity);
  const totalWeight = Math.max(
    1,
    roles.reduce((sum, role) => sum + weightOf(role.role, role.quantity), 0),
  );
  const roleBudget = (role: string, quantity: number) =>
    (partsBudget * weightOf(role, quantity)) / totalWeight;

  const tierRank: Record<PartTier, number> = { entry: 0, balanced: 1, performance: 2, competition: 3 };
  const desiredRank = tierRank[desired];
  // Allow one tier of stretch when spare budget exists, never a full leap.
  const upgradeCeiling = Math.min(3, desiredRank + 1);
  // Batteries should track the budget tier: a Maker build gets a 2S pack, while
  // Advanced/Competition builds unlock 3S/6S packs as the drive train grows.
  const batteryCeiling = budgetTier === 'starter' ? 1 : desiredRank;

  const planned: PartPlanItem[] = roles.map((roleSpec) => {
    const catalog = catalogForRole(robotType, roleSpec.role);
    const category = catalog[0]?.category ?? 'other';
    const ownedMatch = matchOwnedPart(roleSpec.role, category, ownedParts);
    const ownedQuantity = ownedMatch ? Math.min(roleSpec.quantity, ownedMatch.quantity) : 0;
    const purchaseQuantity = Math.max(0, roleSpec.quantity - ownedQuantity);

    if (ownedMatch && purchaseQuantity === 0) {
      const ownedCandidate: CatalogPart = {
        key: `owned-${roleSpec.role}`,
        role: roleSpec.role,
        category: ownedMatch.category,
        name: ownedMatch.label,
        manufacturer: 'Already owned',
        model: 'OWNED',
        priceJod: 0,
        tier: desired,
        specs: { source: 'user inventory' },
        rationale: 'Using a part you already own, so it is excluded from the cash total.',
        notes: 'Verify condition and rating before the first power-on.',
      };
      return {
        role: roleSpec.role,
        category,
        part: ownedCandidate,
        quantity: roleSpec.quantity,
        purchaseQuantity: 0,
        ownedQuantity,
        ownedPart: ownedMatch,
        offers: [],
        cheapest: null,
        unitJod: 0,
        lineJod: 0,
        budgetFit: desired,
        rationale: ownedCandidate.rationale,
        upgradeNote: 'Owned part — no purchase needed.',
      };
    }

    // Let each role reach up to ~1.6x its weighted share before budget fitting.
    const maxUnit = Math.max(5, roleBudget(roleSpec.role, roleSpec.quantity) * 1.6 / Math.max(1, purchaseQuantity));
    const part = selectCatalogPart(roleSpec.role, desired, maxUnit, catalog) ?? {
      key: `fallback-${roleSpec.role}`,
      role: roleSpec.role,
      category,
      name: ROBOT_ROLE_LABELS[roleSpec.role] ?? roleSpec.role,
      manufacturer: 'Albayraq catalog',
      model: roleSpec.role.toUpperCase(),
      priceJod: Math.max(3, roleBudget(roleSpec.role, roleSpec.quantity) / Math.max(1, purchaseQuantity)),
      tier: desired,
      specs: {},
      rationale: 'Fallback catalog part for this role.',
      notes: 'Confirm fit before ordering.',
    };
    const offers = makeOffers(part.name, part.model, part.manufacturer, part.priceJod, shops);
    const cheapest = cheapestOffer(offers);
    const unitJod = cheapest ? Number(cheapest.price_jod) : part.priceJod;
    return {
      role: roleSpec.role,
      category,
      part,
      quantity: roleSpec.quantity,
      purchaseQuantity,
      ownedQuantity,
      ownedPart: ownedMatch,
      offers,
      cheapest,
      unitJod,
      lineJod: round(unitJod * purchaseQuantity, 2),
      budgetFit: part.tier,
      rationale: part.rationale,
      upgradeNote:
        purchaseQuantity > 0 && ownedMatch
          ? `You own ${ownedQuantity}; the remaining ${purchaseQuantity} are priced new.`
          : '',
    };
  });

  const prioritised = upgradeOrderFor(robotType);
  const criticality = (role: string) => {
    const index = prioritised.indexOf(role);
    return index === -1 ? 100 : index;
  };

  // Fit the first pass to the budget by downgrading the least critical expensive
  // roles first, so the mission-critical hardware keeps its capability.
  let total = round(planned.reduce((sum, item) => sum + item.lineJod, 0), 2);
  let guard = 0;
  while (total > partsBudget && guard < 60) {
    guard += 1;
    const purchasable = planned.filter((item) => item.purchaseQuantity > 0);
    // Least critical (highest criticality index) and most expensive line first.
    purchasable.sort((a, b) => criticality(b.role) - criticality(a.role) || b.lineJod - a.lineJod);
    let changed = false;
    for (const item of purchasable) {
      const currentRank = tierRank[item.part.tier];
      const alternatives = catalogForRole(robotType, item.role)
        .filter((candidate) => tierRank[candidate.tier] < currentRank && candidate.priceJod < item.part.priceJod)
        .sort((a, b) => tierRank[b.tier] - tierRank[a.tier] || b.priceJod - a.priceJod);
      if (!alternatives.length) continue;
      const replacement = alternatives[0];
      const offers = makeOffers(replacement.name, replacement.model, replacement.manufacturer, replacement.priceJod, shops);
      const cheapest = cheapestOffer(offers);
      const oldLine = item.lineJod;
      item.part = replacement;
      item.offers = offers;
      item.cheapest = cheapest;
      item.unitJod = cheapest ? Number(cheapest.price_jod) : replacement.priceJod;
      item.lineJod = round(item.unitJod * item.purchaseQuantity, 2);
      item.budgetFit = replacement.tier;
      item.rationale = replacement.rationale;
      total = round(total - oldLine + item.lineJod, 2);
      changed = true;
      break;
    }
    if (!changed) break;
  }

  // Spend remaining headroom on upgrades that add real capability, following the
  // robot-specific priority (weapon first for combat, servo first for walkers).
  // Upgrades stop one tier above the budget tier so a starter build never turns
  // into a competition build just because a part happened to be cheap.
  guard = 0;
  while (total < partsBudget * 0.97 && guard < 40) {
    guard += 1;
    let changed = false;
    for (const role of prioritised) {
      const item = planned.find((candidate) => candidate.role === role && candidate.purchaseQuantity > 0);
      if (!item) continue;
      const currentRank = tierRank[item.part.tier];
      const roleCeiling = role === 'battery' ? batteryCeiling : upgradeCeiling;
      if (currentRank >= roleCeiling) continue;
      const alternatives = catalogForRole(robotType, role)
        .filter(
          (candidate) =>
            candidate.priceJod > item.part.priceJod &&
            tierRank[candidate.tier] > currentRank &&
            tierRank[candidate.tier] <= roleCeiling,
        )
        .sort((a, b) => a.priceJod - b.priceJod);
      for (const replacement of alternatives) {
        const offers = makeOffers(replacement.name, replacement.model, replacement.manufacturer, replacement.priceJod, shops);
        const cheapest = cheapestOffer(offers);
        const unit = cheapest ? Number(cheapest.price_jod) : replacement.priceJod;
        const nextLine = round(unit * item.purchaseQuantity, 2);
        const nextTotal = round(total - item.lineJod + nextLine, 2);
        if (nextTotal > partsBudget) continue;
        item.part = replacement;
        item.offers = offers;
        item.cheapest = cheapest;
        item.unitJod = unit;
        item.lineJod = nextLine;
        item.budgetFit = replacement.tier;
        item.rationale = replacement.rationale;
        total = nextTotal;
        changed = true;
        break;
      }
      if (changed) break;
    }
    if (!changed) break;
  }

  const purchasedJod = round(planned.reduce((sum, item) => sum + item.lineJod, 0), 2);
  const ownedValueJod = round(
    planned.reduce((sum, item) => sum + (item.ownedPart?.estimated_value_jod ?? 0) * item.ownedQuantity, 0),
    2,
  );
  return { items: planned, purchaseJod: purchasedJod, ownedValueJod, purchasedJod };
}
