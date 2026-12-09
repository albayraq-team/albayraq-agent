export type RobotType =
  | 'line_follower'
  | 'obstacle_avoider'
  | 'rc_car'
  | 'rover'
  | 'robot_arm'
  | 'balancing_bot'
  | 'drone'
  | 'sumo_robot'
  | 'robot_fight'
  | 'maze_solver'
  | 'soccer_bot'
  | 'hexapod'
  | 'quadruped'
  | 'underwater_rov'
  | 'camera_tracker'
  | 'delivery_robot'
  | 'fire_fighter'
  | 'solar_bot'
  | 'humanoid'
  | 'smart_device'
  | 'custom';

export type ProjectStatus = 'draft' | 'planning' | 'in_progress' | 'ready' | 'archived';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export type TargetPlatform = 'arduino' | 'esp32' | 'raspberry_pi' | 'stm32' | 'custom' | 'undecided';
export type DriveType = 'differential' | 'four_wheel' | 'omni' | 'arm' | 'aerial' | 'none';
export type BudgetTier = 'starter' | 'maker' | 'advanced' | 'competition';
export type BuildStrategy = 'budget_first' | 'balanced' | 'performance' | 'competition';
export type PartTier = 'entry' | 'balanced' | 'performance' | 'competition';
export type ConnectionKind = 'power' | 'ground' | 'signal' | 'motor' | 'bus';
export type IssueSeverity = 'error' | 'warning' | 'info';
export type StoreName = 'temu' | 'mikroelectron' | 'waslleh' | 'amazon' | 'aliexpress' | 'alibaba' | 'ghanimjo' | 'mouser' | 'digikey' | 'farnell' | 'market';
export type CodeLanguage = 'python' | 'cpp' | 'c' | 'stm32_assembly' | 'verilog' | 'vhdl' | 'other';
export type PrintMaterial = 'PLA' | 'PETG' | 'ABS' | 'Resin' | 'TPU';
export type ExportFormat =
  | 'json'
  | 'wiring-csv'
  | 'pinout-csv'
  | 'bom-csv'
  | 'kicad-netlist'
  | 'kicad-schematic'
  | 'svg'
  | 'markdown';

export interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  robot_type: RobotType;
  status: ProjectStatus;
  difficulty: Difficulty;
  budget_min_jod?: number | null;
  budget_max_jod?: number | null;
  budget_min_usd?: number | null;
  budget_max_usd?: number | null;
  owner_id: string | null;
  specification: {
    id: string;
    project_id: string;
    summary: string;
    use_case: string;
    environment: string;
    target_platform: TargetPlatform;
    drive_type: DriveType;
    power_source: string;
    payload_capacity_kg: number | null;
    dimensions: { length_mm: number | null; width_mm: number | null; height_mm: number | null };
    requirements: string[];
    constraints: string[];
    status: string;
    version: number;
    created_at: string;
    updated_at: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface ElectricalPin {
  name: string;
  kind: string;
  voltage_v: number | null;
  connected: boolean;
}

export interface ElectricalNode {
  ref: string;
  label: string;
  kind: 'power' | 'regulator' | 'controller' | 'driver' | 'motor' | 'actuator' | 'sensor' | 'other';
  role: string;
  library_key: string;
  voltage_v: number | null;
  current_ma: number | null;
  peak_current_ma: number | null;
  pins: ElectricalPin[];
}

export interface ElectricalConnection {
  net: string;
  from_ref: string;
  from_pin: string;
  to_ref: string;
  to_pin: string;
  signal: string;
  kind: ConnectionKind;
  voltage_v: number | null;
  wire_color: string;
  wire_gauge_awg: number | null;
  connector: string;
  notes: string;
}

export interface PinDestination {
  ref: string;
  pin: string;
  net: string;
  signal: string;
  kind: ConnectionKind;
  connector: string;
}

export interface ElectricalPinoutEntry {
  ref: string;
  part: string;
  role: string;
  pin: string;
  pin_kind: string;
  voltage_v: number | null;
  net: string;
  signal: string;
  connected: boolean;
  destinations: PinDestination[];
  wire_color: string;
  wire_gauge_awg: number | null;
}

export interface ElectricalIssue {
  code: string;
  severity: IssueSeverity;
  message: string;
  refs: string[];
  remediation: string;
}

export interface PowerRail {
  name: string;
  voltage_v: number | null;
  peak_current_ma: number | null;
  source_ref: string;
  notes: string;
}

export interface PowerBudget {
  supply_voltage_v: number | null;
  peak_current_ma: number | null;
  typical_current_ma: number | null;
  recommended_supply_ma: number | null;
  margin_percent: number | null;
  usable_capacity_mah: number | null;
  estimated_runtime_min: number | null;
}

export interface ElectricalPlan {
  nodes: ElectricalNode[];
  connections: ElectricalConnection[];
  pinout: ElectricalPinoutEntry[];
  power_budget: PowerBudget;
  power_rails: PowerRail[];
  pin_map: Record<string, string>;
  issues: ElectricalIssue[];
  safety_checks: string[];
  warnings: string[];
  wiring_steps: string[];
  design_notes: string[];
  library_version: string;
}

export interface StoreOffer {
  store: StoreName;
  label: string;
  price_jod: number | string;
  product_url: string;
  availability: string;
  is_estimate: boolean;
  note: string;
}

export interface OwnedPart {
  id: string;
  label: string;
  category: string;
  roles: string[];
  quantity: number;
  estimated_value_jod: number;
  notes?: string[];
}

export interface ComponentCandidate {
  name: string;
  manufacturer: string;
  model_number: string;
  category: string;
  specs: Record<string, unknown>;
  price_jod: number | string | null;
  /** Legacy field kept for older demo fixtures. New builds are priced in JOD. */
  price_usd?: number | string | null;
  supplier: string;
  supplier_url: string | null;
  availability: string;
  compatibility_notes: string[];
  score: number;
  offers?: StoreOffer[];
  cheapest_store?: StoreName | null;
  cheapest_price_jod?: number | string | null;
  selection_tier?: PartTier;
  performance_note?: string;
  owned?: boolean;
}

export interface BomItem {
  role: string;
  category: string;
  quantity: number;
  required: boolean;
  selection: ComponentCandidate | null;
  rationale: string;
  owned?: boolean;
  owned_quantity?: number;
  purchase_quantity?: number;
  budget_fit?: PartTier;
  upgrade_note?: string;
}

export interface ComponentResearchOutput {
  bill_of_materials: BomItem[];
  unresolved_requirements: string[];
  compatibility_notes: string[];
  total_estimated_jod: number | string | null;
  total_purchase_jod?: number | string | null;
  total_owned_value_jod?: number | string | null;
  total_estimated_usd?: number | string | null;
  selected_shops?: StoreName[];
  currency?: string;
  budget_tier?: BudgetTier;
  build_strategy?: BuildStrategy;
  budget_max_jod?: number | string | null;
  unlocked_features?: string[];
  upgrade_paths?: string[];
  sources: string[];
}

export interface RobotIdentification {
  proposed_name: string;
  robot_type: RobotType;
  confidence: number;
  rationale: string;
  suggested_platform: TargetPlatform;
  suggested_difficulty: Difficulty;
  key_requirements: string[];
  needs_confirmation: boolean;
}

export interface PrintSettings {
  material: PrintMaterial;
  infill_percent: number;
  price_per_gram_jod: number | string | null;
}

export interface BuildPreferences {
  description: string;
  robot_name: string;
  robot_type: RobotType;
  difficulty: Difficulty;
  shops: StoreName[];
  languages: CodeLanguage[];
  controllers: string[];
  controller_notes: string;
  custom_pcb: boolean;
  confirmed: boolean;
  budget_max_jod: number | string | null;
  /** Legacy USD ceiling retained so old saved projects still load. */
  budget_max_usd?: number | string | null;
  budget_tier?: BudgetTier;
  build_strategy?: BuildStrategy;
  owned_parts: OwnedPart[];
  identification_rationale: string;
  identification_confidence: number;
  print_settings: PrintSettings;
}

export interface CodeFile {
  path: string;
  language: string;
  content: string;
  explanation: string;
}

export interface LanguageBundle {
  language: CodeLanguage;
  display_name: string;
  framework: string;
  status: 'complete' | 'scaffold';
  files: CodeFile[];
  libraries: string[];
  notes: string[];
}

export interface ProgrammingOutput {
  platform: TargetPlatform;
  language: string;
  framework: string;
  files: CodeFile[];
  bundles: LanguageBundle[];
  libraries: string[];
  pin_assignments: Record<string, string>;
  setup_steps: string[];
  upload_steps: string[];
  validation_notes: string[];
}

export interface PrintMaterialQuote {
  material: PrintMaterial;
  price_per_gram_jod: number | string;
  base_jod: number | string;
  minimum_jod: number | string;
  weight_g: number | string;
  total_jod: number | string;
  is_cheapest: boolean;
  is_selected: boolean;
}

export interface MechanicalPart {
  name: string;
  category: string;
  quantity: number;
  material: string;
  dimensions_mm?: Record<string, number | null>;
  notes: string;
}

export interface AssemblyStep {
  order: number;
  title: string;
  instructions: string;
  tools: string[];
  parts: string[];
  safety_notes: string[];
}

export interface MechanicalOutput {
  chassis: MechanicalPart | null;
  parts: MechanicalPart[];
  assembly_steps: AssemblyStep[];
  drawings: string[];
  manufacturing_notes: string[];
  warnings: string[];
  dimensions_mm: { length_mm: number | null; width_mm: number | null; height_mm: number | null };
  volume_cm3: number | string;
  infill_percent: number;
  material_fraction: number | string;
  selected_material: PrintMaterial;
  custom_price_per_gram_jod: number | string | null;
  print_price_jod: number | string | null;
  stl_ascii: string;
  stl_filename: string;
  material_quotes: PrintMaterialQuote[];
  pricing_notes: string[];
}

export interface CostLineItem {
  label: string;
  category: string;
  quantity: number;
  unit_price_jod: number | string | null;
  line_total_jod: number | string | null;
  /** Legacy fields retained for older demo fixtures. */
  unit_price_usd?: number | string | null;
  line_total_usd?: number | string | null;
  supplier: string;
  is_estimate: boolean;
  owned?: boolean;
}

export interface BudgetAlternative {
  description: string;
  savings_jod: number | string | null;
  savings_usd?: number | string | null;
  tradeoffs: string[];
}

export interface BudgetPlan {
  tier: BudgetTier;
  strategy: BuildStrategy;
  max_jod: number;
  parts_budget_jod: number;
  projected_total_jod: number;
  headroom_jod: number;
  owned_value_jod: number;
  unlocked_features: string[];
  next_tier: { tier: BudgetTier; label: string; min_jod: number; unlocks: string[] } | null;
}

export interface CostEstimate {
  line_items: CostLineItem[];
  subtotal_jod: number | string | null;
  shipping_jod?: number | string | null;
  contingency_jod?: number | string | null;
  print_cost_jod: number | string | null;
  total_jod: number | string | null;
  owned_value_jod?: number | string | null;
  purchase_total_jod?: number | string | null;
  currency: string;
  budget: {
    min_jod?: number | string | null;
    max_jod?: number | string | null;
    min_usd?: number | string | null;
    max_usd?: number | string | null;
    currency: string;
  };
  budget_status: 'under' | 'within' | 'over' | 'unknown';
  alternatives: BudgetAlternative[];
  assumptions: string[];
  /** Legacy fields retained for older demo fixtures. */
  subtotal_usd?: number | string | null;
  shipping_usd?: number | string | null;
  contingency_usd?: number | string | null;
  total_usd?: number | string | null;
}

export interface DocumentationFile {
  path: string;
  title: string;
  content: string;
}

export interface ProjectDocumentation {
  files: DocumentationFile[];
  summary: string;
  notes: string[];
}

export interface RobotSpecificationDraft {
  summary: string;
  use_case: string;
  robot_type: RobotType;
  difficulty: Difficulty;
  target_platform: TargetPlatform;
  drive_type: DriveType;
  environment: string;
  power_source: string;
  dimensions: { length_mm: number | null; width_mm: number | null; height_mm: number | null };
  payload_capacity_kg: number | string | null;
  requirements: string[];
  constraints: string[];
  success_criteria: string[];
  open_questions: string[];
  confidence: number;
}

export interface BuildArtifact {
  project_id: string;
  project_name: string;
  status: 'ready' | 'partial' | 'empty';
  generated_at: string;
  preferences: BuildPreferences;
  identification: RobotIdentification | null;
  specification: RobotSpecificationDraft | null;
  research: ComponentResearchOutput | null;
  electrical: ElectricalPlan | null;
  programming: ProgrammingOutput | null;
  mechanical: MechanicalOutput | null;
  cost: CostEstimate | null;
  budget_plan?: BudgetPlan | null;
  documentation: ProjectDocumentation;
  missing: string[];
  warnings: string[];
}

export interface ExportFormatDescriptor {
  format: ExportFormat;
  label: string;
  filename: string;
  media_type: string;
  description: string;
}

export interface ElectricalArtifact {
  project_id: string;
  project_name: string;
  agent_run_id: string;
  generated_at: string;
  plan: ElectricalPlan;
  bom: ComponentResearchOutput | null;
  total_estimated_jod?: number | null;
  /** Legacy field retained for older saved artifacts. */
  total_estimated_usd?: number | null;
  export_formats: ExportFormatDescriptor[];
}
