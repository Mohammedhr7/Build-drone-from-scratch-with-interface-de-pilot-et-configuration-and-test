export interface TelemetryData {
  connected: boolean;
  transport: string;
  timestamp: number;
  fc_variant: string;
  fc_version: string;
  board_info: string;
  api_version: string;
  status: {
    cycle_time_us: number;
    cpu_load_percent: number;
    i2c_errors: number;
    is_armed: boolean;
    flight_mode: string;
    sensors: {
      acc: boolean;
      baro: boolean;
      mag: boolean;
      gps: boolean;
    };
  };
  attitude: {
    roll: number;
    pitch: number;
    yaw: number;
  };
  altitude: {
    altitude_m: number;
    vario_ms: number;
  };
  battery: {
    voltage_v: number;
    cell_count: number;
    amperage_a: number;
    mah_drawn: number;
    battery_state: string;
    rssi_percent: number;
  };
  imu: {
    acc_x: number;
    acc_y: number;
    acc_z: number;
    gyro_roll: number;
    gyro_pitch: number;
    gyro_yaw: number;
  };
  motors: {
    m1: number;
    m2: number;
    m3: number;
    m4: number;
    esc_telemetry: string;
  };
  rc: {
    roll: number;
    pitch: number;
    yaw: number;
    throttle: number;
    aux1: number;
    aux2: number;
    aux3: number;
    aux4: number;
  };
  metrics: {
    transport: string;
    connected: boolean;
    uptime_seconds: number;
    bytes_sent: number;
    bytes_received: number;
    packets_sent: number;
    packets_received: number;
    crc_errors: number;
    last_latency_ms: number;
  };
}

export interface AIDetection {
  class: string;
  confidence: number;
  bbox: [number, number, number, number];
  area_ratio_percent: number;
}

export interface AIEvent {
  id: string;
  timestamp: number;
  time_str: string;
  detections: AIDetection[];
  has_fire: boolean;
  has_smoke: boolean;
  severity: "LOW" | "MODERATE" | "CRITICAL";
  max_confidence: number;
  snapshot_url: string;
  consecutive_frames: number;
}

export interface VideoStatus {
  adapter: string;
  parameter?: string | null;
  is_opened: boolean;
  last_error?: string | null;
  fps: number;
  resolution: string;
  latency_ms: number;
  frame_count: number;
  is_recording: boolean;
}

export interface AIStatus {
  model_loaded: boolean;
  model_path: string;
  classes: string[];
  conf_threshold: number;
  iou_threshold: number;
  imgsz: number;
  device: string;
  target_fps: number;
  inference_fps: number;
  latency_ms: number;
  total_detections: number;
}

export interface ParameterDoc {
  key: string;
  label: string;
  current_value: string;
  definition: string;
  purpose: string;
  why_it_matters: string;
  when_to_configure: string;
  hardware_deps: string;
  firmware_compat: string;
  risks: string;
  suggested_principles: string;
  proposed_change?: string | null;
}

export interface ConfigSection {
  title: string;
  description: string;
  parameters: ParameterDoc[];
}

export type PageId =
  | 'overview'
  | 'pilot'
  | 'telemetry'
  | 'bf_config'
  | 'config_assistant'
  | 'motors'
  | 'camera'
  | 'ai_detection'
  | 'detection_history'
  | 'flight_logs'
  | 'hardware_info'
  | 'connections'
  | 'diagnostics'
  | 'settings';
