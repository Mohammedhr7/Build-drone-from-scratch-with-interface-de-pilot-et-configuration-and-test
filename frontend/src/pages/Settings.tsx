import React, { useState } from 'react';
import { 
  Settings as SettingsIcon, 
  Volume2, 
  VolumeX, 
  Sliders, 
  Eye, 
  ShieldCheck, 
  Save,
  CheckCircle2
} from 'lucide-react';

export const Settings: React.FC = () => {
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [pollingRate, setPollingRate] = useState<number>(20);
  const [hudUnits, setHudUnits] = useState<string>('metric');
  const [autoRecordFire, setAutoRecordFire] = useState<boolean>(true);
  const [saveBanner, setSaveBanner] = useState<boolean>(false);

  const handleSave = () => {
    setSaveBanner(true);
    setTimeout(() => setSaveBanner(false), 3000);
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">GCS SETTINGS & PREFERENCES</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-sky-500/20 text-sky-400 border border-sky-500/40">
              STATION CONFIG
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Ground Control Station telemetry frequency, safety alert alarms, and visual display preferences.
          </p>
        </div>

        <button
          onClick={handleSave}
          className="px-5 py-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 text-white font-bold text-xs rounded flex items-center space-x-2 transition-all shadow-md shadow-orange-600/30"
        >
          <Save className="w-4 h-4" />
          <span>SAVE PREFERENCES</span>
        </button>
      </div>

      {saveBanner && (
        <div className="bg-emerald-500/15 border border-emerald-500 text-emerald-300 px-4 py-2 rounded text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>Preferences saved successfully to local GCS profile.</span>
        </div>
      )}

      {/* Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Safety & Alarms */}
        <div className="gcs-panel p-5 rounded-lg space-y-4">
          <div className="flex items-center space-x-2 pb-2 border-b border-[#1f293d]">
            <Volume2 className="w-4 h-4 text-orange-400" />
            <span className="text-xs font-bold tracking-wider text-gray-200">SAFETY ALARMS & SOUND</span>
          </div>

          <div className="space-y-4 text-xs">
            <label className="flex items-center justify-between p-3 bg-[#111927] rounded border border-[#1f293d] cursor-pointer">
              <div>
                <span className="font-bold text-white block">Audible Fire & Smoke Siren</span>
                <span className="text-gray-400 text-[10px]">Play synthetic acoustic warning tone on CRITICAL detections</span>
              </div>
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="w-4 h-4 rounded bg-[#0b101c] border-[#2b3c5c] text-orange-500 focus:ring-0"
              />
            </label>

            <label className="flex items-center justify-between p-3 bg-[#111927] rounded border border-[#1f293d] cursor-pointer">
              <div>
                <span className="font-bold text-white block">Auto-Record on Fire Detection</span>
                <span className="text-gray-400 text-[10px]">Automatically start MP4 flight recording when fire is detected</span>
              </div>
              <input
                type="checkbox"
                checked={autoRecordFire}
                onChange={(e) => setAutoRecordFire(e.target.checked)}
                className="w-4 h-4 rounded bg-[#0b101c] border-[#2b3c5c] text-orange-500 focus:ring-0"
              />
            </label>
          </div>
        </div>

        {/* Telemetry & Display Units */}
        <div className="gcs-panel p-5 rounded-lg space-y-4">
          <div className="flex items-center space-x-2 pb-2 border-b border-[#1f293d]">
            <Sliders className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-bold tracking-wider text-gray-200">TELEMETRY & UNITS</span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-gray-400 text-[10px] uppercase font-mono block mb-1">MSP Telemetry Polling Rate</label>
              <select
                value={pollingRate}
                onChange={(e) => setPollingRate(parseInt(e.target.value))}
                className="w-full bg-[#121c2e] border border-[#233554] rounded px-3 py-2 text-white font-mono"
              >
                <option value={10}>10 Hz (Low Bandwidth BLE)</option>
                <option value={20}>20 Hz (Standard USB/BLE)</option>
                <option value={40}>40 Hz (High Speed USB Serial)</option>
              </select>
            </div>

            <div>
              <label className="text-gray-400 text-[10px] uppercase font-mono block mb-1">Measurement Units</label>
              <select
                value={hudUnits}
                onChange={(e) => setHudUnits(e.target.value)}
                className="w-full bg-[#121c2e] border border-[#233554] rounded px-3 py-2 text-white font-mono"
              >
                <option value="metric">Metric (Meters, m/s, km/h)</option>
                <option value="imperial">Imperial (Feet, ft/s, mph)</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
