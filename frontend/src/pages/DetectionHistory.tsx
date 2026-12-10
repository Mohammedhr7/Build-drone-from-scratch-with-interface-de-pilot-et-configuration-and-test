import React, { useState } from 'react';
import { useGCS } from '../context/GCSContext';
import { AIEvent } from '../types';
import { 
  History, 
  Flame, 
  Radio, 
  Download, 
  Eye, 
  Clock, 
  Filter,
  CheckCircle2
} from 'lucide-react';

export const DetectionHistory: React.FC = () => {
  const { aiEvents } = useGCS();
  const [filterClass, setFilterClass] = useState<string>('all');
  const [selectedSnapshot, setSelectedSnapshot] = useState<string | null>(null);

  const filteredEvents = aiEvents.filter((ev) => {
    if (filterClass === 'fire') return ev.has_fire;
    if (filterClass === 'smoke') return ev.has_smoke;
    return true;
  });

  const handleExportCSV = () => {
    if (!aiEvents.length) return;
    const headers = ["Event ID", "Timestamp", "Has Fire", "Has Smoke", "Max Confidence", "Severity", "Consecutive Frames"];
    const rows = aiEvents.map((ev) => [
      ev.id,
      ev.time_str,
      ev.has_fire ? "YES" : "NO",
      ev.has_smoke ? "YES" : "NO",
      ev.max_confidence.toFixed(3),
      ev.severity,
      ev.consecutive_frames
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `fireeye_detections_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">AI DETECTION EVENT HISTORY</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-purple-500/20 text-purple-400 border border-purple-500/40">
              {filteredEvents.length} RECORDED EVENTS
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Time-stamped fire and smoke detection logs with bounding box metadata and captured JPEG snapshots.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          className="px-4 py-2 bg-[#172235] hover:bg-[#202f48] border border-[#2b3c5c] text-white font-bold text-xs rounded flex items-center space-x-2 transition-all shadow-md"
        >
          <Download className="w-4 h-4 text-emerald-400" />
          <span>EXPORT CSV AUDIT LOG</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between pb-2">
        <div className="flex space-x-2">
          {['all', 'fire', 'smoke'].map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterClass(cat)}
              className={`px-3 py-1.5 rounded text-xs font-mono font-bold uppercase transition-all ${
                filterClass === cat
                  ? 'bg-orange-600 text-white shadow-md shadow-orange-600/30'
                  : 'bg-[#121929] text-gray-400 hover:text-white border border-[#1f293d]'
              }`}
            >
              {cat === 'all' ? 'All Classes' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Events Table */}
      <div className="gcs-panel rounded-lg overflow-hidden border border-[#233352]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="bg-[#0e1626] text-gray-400 text-[10px] uppercase border-b border-[#1f293d]">
                <th className="p-3">Time</th>
                <th className="p-3">Event ID</th>
                <th className="p-3">Detected Class</th>
                <th className="p-3">Max Confidence</th>
                <th className="p-3">Severity Rating</th>
                <th className="p-3">Persistence</th>
                <th className="p-3 text-right">Snapshot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#172235]">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500">
                    No detection events recorded for the selected filter.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#111927] transition-all">
                    <td className="p-3 text-gray-300 font-bold flex items-center space-x-1.5">
                      <Clock className="w-3.5 h-3.5 text-gray-500" />
                      <span>{ev.time_str}</span>
                    </td>
                    <td className="p-3 text-gray-400 text-[11px]">{ev.id}</td>
                    <td className="p-3">
                      <div className="flex items-center space-x-2">
                        {ev.has_fire && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/30">
                            FIRE
                          </span>
                        )}
                        {ev.has_smoke && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            SMOKE
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 font-bold text-white">
                      {Math.round(ev.max_confidence * 100)}%
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        ev.severity === 'CRITICAL'
                          ? 'bg-red-600/30 text-red-400 border border-red-500/40'
                          : ev.severity === 'MODERATE'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                      }`}>
                        {ev.severity}
                      </span>
                    </td>
                    <td className="p-3 text-gray-400 text-[11px]">
                      {ev.consecutive_frames} frame(s)
                    </td>
                    <td className="p-3 text-right">
                      {ev.snapshot_url && (
                        <button
                          onClick={() => setSelectedSnapshot(ev.snapshot_url)}
                          className="px-2.5 py-1 bg-[#172235] hover:bg-[#202f48] text-sky-400 rounded text-[11px] border border-[#2b3c5c] inline-flex items-center space-x-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Snapshot Modal */}
      {selectedSnapshot && (
        <div 
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedSnapshot(null)}
        >
          <div 
            className="bg-[#0f172a] p-4 rounded-xl border border-[#2b3c5c] max-w-2xl w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
              <span className="text-xs font-bold text-gray-200">DETECTION SNAPSHOT</span>
              <button 
                onClick={() => setSelectedSnapshot(null)}
                className="text-gray-400 hover:text-white font-bold text-lg"
              >
                ×
              </button>
            </div>
            <img 
              src={selectedSnapshot} 
              alt="Snapshot" 
              className="w-full rounded border border-[#1f293d]" 
            />
          </div>
        </div>
      )}
    </div>
  );
};
