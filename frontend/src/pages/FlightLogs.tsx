import React, { useState, useEffect } from 'react';
import { 
  FileSpreadsheet, 
  Download, 
  Activity, 
  Battery, 
  Clock, 
  TrendingUp,
  Layers
} from 'lucide-react';

export const FlightLogs: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/logs/telemetry')
      .then((res) => res.json())
      .then((data) => {
        if (data.records) {
          setLogs(data.records);
        }
      })
      .catch(console.error);
  }, []);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <FileSpreadsheet className="w-6 h-6 text-emerald-400" />
            <h1 className="text-2xl font-bold tracking-wider text-white">FLIGHT TELEMETRY LOGS & REPLAY</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
              {logs.length} RECORDS LOADED
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Recorded flight telemetry mission logs from firedrone-telemetry.csv with altitude, risk, and state transitions.
          </p>
        </div>
      </div>

      {/* Visual Chart Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Altitude Profile */}
        <div className="gcs-panel p-5 rounded-lg space-y-3">
          <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
            <span className="text-xs font-bold tracking-wider text-gray-200">ALTITUDE FLIGHT PROFILE</span>
            <span className="text-[10px] font-mono text-sky-400">METERS (AGL)</span>
          </div>

          <div className="h-44 flex items-end space-x-1 pt-6 px-1">
            {logs.slice(0, 35).map((row, i) => {
              const altVal = parseFloat(row.altitude) || 0;
              return (
                <div key={i} className="flex-1 flex flex-col items-center h-full justify-end group">
                  <div
                    className="w-full bg-sky-500 rounded-t transition-all hover:bg-sky-400"
                    style={{ height: `${Math.min(100, Math.max(5, (altVal / 30) * 100))}%` }}
                    title={`Time: ${row.time} | Alt: ${altVal}m`}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex justify-between text-[10px] text-gray-500 font-mono">
            <span>Takeoff</span>
            <span>Cruise (20m - 24m)</span>
            <span>Hover</span>
          </div>
        </div>

        {/* Battery & Risk Curve */}
        <div className="gcs-panel p-5 rounded-lg space-y-3">
          <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
            <span className="text-xs font-bold tracking-wider text-gray-200">BATTERY CAPACITY & FIRE RISK INDEX</span>
            <span className="text-[10px] font-mono text-amber-400">PERCENT %</span>
          </div>

          <div className="h-44 flex items-end space-x-1 pt-6 px-1">
            {logs.slice(0, 35).map((row, i) => {
              const batVal = parseFloat(row.battery) || 100;
              return (
                <div key={i} className="flex-1 flex flex-col items-center h-full justify-end group">
                  <div
                    className="w-full bg-emerald-500 rounded-t transition-all hover:bg-emerald-400"
                    style={{ height: `${Math.min(100, Math.max(5, batVal))}%` }}
                    title={`Battery: ${batVal}% | State: ${row.state}`}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex justify-between text-[10px] text-gray-500 font-mono">
            <span>100% Start</span>
            <span>Discharge Slope</span>
            <span>87% Recovery</span>
          </div>
        </div>
      </div>

      {/* Log Data Table */}
      <div className="gcs-panel rounded-lg overflow-hidden border border-[#233352]">
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs font-mono">
            <thead className="sticky top-0 bg-[#0e1626] text-gray-400 text-[10px] uppercase border-b border-[#1f293d]">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Altitude (m)</th>
                <th className="p-3">Fire Risk Metric</th>
                <th className="p-3">Battery (%)</th>
                <th className="p-3">Flight State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#172235]">
              {logs.map((row, idx) => (
                <tr key={idx} className="hover:bg-[#111927]">
                  <td className="p-3 text-gray-300 font-bold">{row.time}</td>
                  <td className="p-3 text-sky-400 font-bold">{row.altitude} m</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-400 font-bold">
                      {row.risk}
                    </span>
                  </td>
                  <td className="p-3 text-emerald-400 font-bold">{row.battery}%</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#162338] text-gray-300 border border-[#283957]">
                      {row.state}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
