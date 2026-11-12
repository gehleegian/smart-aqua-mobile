export type UserRole = 'Admin' | 'User';

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  accountStatus: 'active' | 'inactive';
  createdAt?: string;
};

export type SystemMode = 'manual' | 'automation';

export type AutomationSettings = {
  enabled: boolean;
  feedingTimes: string[];
  lightOnTime: string;
  lightOffTime: string;
  filtrationStartTime: string;
  filtrationRuntimeHours: number;
};

export type ManualSystemStatus = {
  feeder: 'Active' | 'Inactive';
  light: 'On' | 'Off';
  filter: 'Active' | 'Inactive';
};

export type SystemField = keyof ManualSystemStatus;

export type Aquarium = {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  /** Organization (Sprint 3 access model). Missing only on pre-org legacy tanks. */
  orgId?: string;
  caretakerIds?: string[];
  /** 'setup' right after claimDevice until the owner finishes the setup wizard. */
  status?: 'setup' | 'active';
  deviceId?: string;
  speciesId?: string;
  filterCapacity?: string;
  species: string[];
  bioload?: 'low' | 'medium' | 'high';
  tankType?: string;
  tankSizeLiters?: number;
  tankLengthCm?: number;
  tankWidthCm?: number;
  tankHeightCm?: number;
  workingWaterVolumeLiters?: number;
  hasFiltrationSystem?: boolean;
  filtrationSetup?: string;
  fishCount?: number;
  fishWeightsG?: number[];
  totalFishBiomassG?: number;
  estimatedBioloadGL?: number;
  temp?: number;
  level?: number;
  quality?: number;
  minTemp?: number;
  maxTemp?: number;
  minPh?: number;
  maxPh?: number;
  minLevel?: number;
  minQuality?: number;
  minTdsPpm?: number;
  maxTdsPpm?: number;
  thresholdOverrides?: Record<string, { min?: number; max?: number }>;
  feeder: 'Active' | 'Inactive';
  light: 'On' | 'Off';
  filter: 'Active' | 'Inactive';
  automationSettings?: AutomationSettings;
  manualStatus?: ManualSystemStatus;
  createdAt?: string;
  directorySchemaVersion?: number;
};

export type AquariumProfileFormData = {
  name: string;
  tankType: string;
  species: string;
  tankLengthCm: string;
  tankWidthCm: string;
  tankHeightCm: string;
  workingWaterVolumeLiters: string;
  hasFiltrationSystem: '' | 'yes' | 'no';
  fishCount: string;
  fishWeightsG: string[];
  minTemp: string;
  maxTemp: string;
  minPh: string;
  maxPh: string;
  minLevel: string;
  minQuality: string;
  minTdsPpm: string;
  maxTdsPpm: string;
};

export type AquariumProfileWriteData = {
  name: string;
  species: ['Goldfish'];
  tankType: 'Freshwater';
  tankLengthCm: number;
  tankWidthCm: number;
  tankHeightCm: number;
  workingWaterVolumeLiters: number;
  hasFiltrationSystem: boolean;
  fishCount: number;
  fishWeightsG: number[];
  minTemp: number;
  maxTemp: number;
  minPh: number;
  maxPh: number;
  minLevel: number;
  minQuality?: number;
  minTdsPpm: number;
  maxTdsPpm: number;
};

export type DeviceControlProfile = {
  waterLevelProfile?: import('../utils/waterLevelProfile').WaterLevelProfile;
  mode: SystemMode;
  automationEnabled: boolean;
  feedingTimes: string[];
  lightOnTime?: string;
  lightOffTime?: string;
  filtrationStartTime: string;
  filtrationRuntimeHours: number;
  manualLightState: 'On' | 'Off';
  manualFilterState: 'Active' | 'Inactive';
  updatedAt: number;
};

export type DeviceCommandType =
  | 'feed_now'
  | 'set_filter_state'
  | 'set_light_state';

/** RTDB devices/{aquariumId}/commands/latest. */
export type DeviceCommand = {
  aquariumId: string;
  commandId: string;
  type: DeviceCommandType | 'sync_control';
  requestedAt: number;
  requestedBy?: string;
  state?: string;
  durationMs?: number;
};

/** RTDB devices/{aquariumId}/commandAck/latest, written only by the bound device. */
export type DeviceCommandAck = {
  commandId: string;
  status: 'done' | 'failed';
  executedAt: number;
  error?: string;
};

export type AquariumDirectoryEntry = Pick<
  Aquarium,
  | 'id'
  | 'name'
  | 'ownerId'
  | 'ownerName'
  | 'species'
  | 'tankType'
  | 'tankSizeLiters'
  | 'tankLengthCm'
  | 'tankWidthCm'
  | 'tankHeightCm'
  | 'workingWaterVolumeLiters'
  | 'hasFiltrationSystem'
  | 'filtrationSetup'
  | 'bioload'
  | 'fishCount'
  | 'createdAt'
>;

// RTDB devices/{aquariumId}/telemetry (docs/device-contract.md in the web repo).
export type DeviceTelemetry = {
  lightState?: 'On' | 'Off';
  temperatureC?: number;
  temperatureReadingValid?: boolean;
  waterLevelPercent?: number;
  waterLevelReadingValid?: boolean;
  waterLevelTargetHeightCm?: number;
  waterPresent?: boolean;
  tdsPpm?: number;
  tdsPercent?: number;
  tdsReadingValid?: boolean;
  ph?: number;
  phReadingValid?: boolean;
  turbidity?: number;
  turbidityReadingValid?: boolean;
  /** Categorical turbidity from a digital module; never converted to NTU. */
  turbidityState?: 'Clear' | 'Cloudy' | 'Unknown';
  /** Measured ESP32 ADC input voltage; diagnostic only, never NTU. */
  turbidityVoltage?: number;
  /** Allowed by the RTDB rules but out of scope (no ammonia sensor). */
  ammoniaPpm?: number;
  filterState?: 'Active' | 'Inactive';
  equipmentStatus?: 'Normal' | 'Warning' | 'Fault' | 'Unknown';
  powerStatus?: 'Online' | 'Offline' | 'Power Interruption' | 'Unknown';
  mainsPresent?: boolean;
  online: boolean;
  /** Epoch ms. */
  updatedAt: number;
};

export type {
  AssessmentSeverity, SimulationScenario, ParameterAssessment, AquariumConditionAssessment,
} from '../utils/monitoringAssessmentCore';
