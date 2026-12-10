import { TelemetryData } from '../types';

export function getUsableBattery(telemetry: TelemetryData | null | undefined) {
  const battery = telemetry?.battery;
  if (!battery) return null;
  if (telemetry?.transport === 'sim') return battery;
  const state = battery.battery_state?.toUpperCase();
  if (!['OK', 'WARNING', 'CRITICAL'].includes(state ?? '')) return null;
  if (!Number.isFinite(battery.voltage_v) || battery.voltage_v < 2 || battery.voltage_v > 26) return null;
  if (!Number.isInteger(battery.cell_count) || battery.cell_count < 1 || battery.cell_count > 6) return null;
  return battery;
}
