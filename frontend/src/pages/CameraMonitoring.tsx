import React, { useState, useEffect } from 'react';
import { useGCS } from '../context/GCSContext';
import { 
  Camera, 
  Disc, 
  Settings2, 
  Info,
  Wifi,
  Flame,
  Eye,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';

export const CameraMonitoring: React.FC = () => {
  const { videoStatus, refreshVideoStatus, aiEvents, latestAIEvent, setActivePage } = useGCS();
  const [selectedAdapter, setSelectedAdapter] = useState<string>(videoStatus?.adapter || 'esp32cam');
  const [adapterParam, setAdapterParam] = useState<string>(videoStatus?.parameter || '');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isSwitching, setIsSwitching] = useState<boolean>(false);
  const [switchMsg, setSwitchMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [feedVersion, setFeedVersion] = useState<number>(() => Date.now());
  const [selectedSnapshot, setSelectedSnapshot] = useState<string | null>(null);

  useEffect(() => {
    if (videoStatus?.adapter) {
      setIsRecording(videoStatus.is_recording);
    }
  }, [videoStatus]);

  const handleSwitchAdapter = async () => {
    const cameraParam = adapterParam.trim();
    if (selectedAdapter === 'esp32cam' && !cameraParam) {
      setSwitchMsg({
        text: 'Enter your ESP32-CAM IP or stream URL (example: 192.168.1.50 or http://192.168.1.50:81/stream).',
        ok: false
      });
      return;
    }

    setIsSwitching(true);
    setSwitchMsg(null);
    try {
      const res = await fetch('/api/video/adapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adapter: selectedAdapter,
          parameter: cameraParam || undefined
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || data.error || `Camera adapter request failed (HTTP ${res.status}).`);
      }
      if (data.success) {
        setSwitchMsg({
          text: `Live stream connected on ${selectedAdapter.toUpperCase()}${data.status?.parameter ? ` (${data.status.parameter})` : ''}.`,
          ok: true
        });
        setFeedVersion(Date.now());
      } else {
        setSwitchMsg({
          text: data.error || data.status?.last_error || `Could not connect to ${selectedAdapter}. Check the camera IP, Wi-Fi network, and /stream URL.`,
          ok: false
        });
      }
      await refreshVideoStatus();
    } catch (e) {
      console.error(e);
      setSwitchMsg({ text: e instanceof Error ? e.message : 'Could not contact the local FIREYE backend on port 8000.', ok: false });
    } finally {
      setIsSwitching(false);
    }
  };

  const handleManualSnapshot = async () => {
    try {
      const res = await fetch('/api/video/snapshot', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        setSwitchMsg({ text: `Manual screenshot saved: ${data.filename}`, ok: true });
      } else {
        setSwitchMsg({ text: data.detail || 'No active video frame to snapshot.', ok: false });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleRecord = async () => {
    try {
      const endpoint = isRecording ? '/api/video/record/stop' : '/api/video/record/start';
      const res = await fetch(endpoint, { method: 'POST' });
      const data = await res.json();
      setIsRecording(data.recording);
      refreshVideoStatus();
    } catch (e) {
      console.error(e);
    }
  };

  const recentSnapshots = aiEvents.filter((ev) => ev.snapshot_url).slice(0, 6);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#2b3139] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">CAMERA INGESTION & LIVE STREAM</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-[#fcd535]/15 text-[#fcd535] border border-[#fcd535]/40">
              ESP32-CAM + YOLO AI
            </span>
          </div>
          <p className="text-xs text-[#929aa5] mt-1">
            Live Wi-Fi MJPEG streaming from ESP32-CAM (Pipeline 2), automatic YOLO Fire &amp; Smoke screenshot capture, and video recording.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handleManualSnapshot}
            className="btn-binance-secondary text-xs"
          >
            <Camera className="w-4 h-4 text-[#fcd535]" />
            <span>TAKE SCREENSHOT</span>
          </button>

          <button
            onClick={handleToggleRecord}
            className={`px-4 py-2 rounded text-xs font-bold flex items-center space-x-2 transition-all ${
              isRecording
                ? 'bg-[#f6465d] hover:opacity-90 text-white animate-pulse'
                : 'btn-binance-secondary'
            }`}
          >
            <Disc className={`w-4 h-4 ${isRecording ? 'text-white' : 'text-[#f6465d]'}`} />
            <span>{isRecording ? 'STOP RECORDING' : 'RECORD VIDEO'}</span>
          </button>
        </div>
      </div>

      {switchMsg && (
        <div className={`px-4 py-2.5 rounded text-xs flex justify-between items-center border ${
          switchMsg.ok
            ? 'bg-[#0ecb81]/15 border-[#0ecb81]/50 text-[#0ecb81]'
            : 'bg-[#f6465d]/15 border-[#f6465d]/50 text-[#f6465d]'
        }`}>
          <span>{switchMsg.text}</span>
          <button onClick={() => setSwitchMsg(null)} className="font-bold text-sm px-2">×</button>
        </div>
      )}

      {/* Main Video Stream & Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Video Feed */}
        <div className="lg:col-span-8 binance-card p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center pb-2 border-b border-[#2b3139] gap-2">
            <div className="flex items-center space-x-2">
              <span className={`w-2.5 h-2.5 rounded-full ${videoStatus?.is_opened ? 'bg-[#0ecb81] animate-pulse' : 'bg-[#f6465d]'}`} />
              <span className="text-xs font-bold tracking-wider text-white">ACTIVE CAMERA STREAM</span>
              {latestAIEvent?.has_fire && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#f6465d]/20 text-[#f6465d] border border-[#f6465d]">
                  FIRE DETECTED — AUTO SCREENSHOT SAVED
                </span>
              )}
              {!latestAIEvent?.has_fire && latestAIEvent?.has_smoke && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#fcd535]/20 text-[#fcd535] border border-[#fcd535]">
                  SMOKE DETECTED — AUTO SCREENSHOT SAVED
                </span>
              )}
            </div>
            <div className="flex items-center space-x-3 text-xs font-plex">
              <span className="text-[#0ecb81] font-semibold">{videoStatus?.fps?.toFixed(1) ?? '0.0'} FPS</span>
              <span className="text-[#929aa5]">{videoStatus?.resolution ?? '640x480'}</span>
              <span className="text-[#3b82f6]">{videoStatus?.latency_ms?.toFixed(1) ?? '0.0'} ms</span>
              <button
                onClick={() => setFeedVersion(Date.now())}
                className="text-[#929aa5] hover:text-[#fcd535]"
                title="Reload MJPEG stream"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="relative rounded overflow-hidden bg-black aspect-video flex items-center justify-center border border-[#2b3139]">
            <img
              key={feedVersion}
              src={`/api/video/feed?v=${feedVersion}`}
              alt="Live Camera Feed"
              className="w-full h-full object-contain"
            />
          </div>

          <div className="text-[11px] text-[#929aa5] flex flex-wrap justify-between gap-2">
            <span>
              Adapter: <strong className="text-white uppercase">{videoStatus?.adapter ?? 'test_video'}</strong>
              {videoStatus?.parameter ? ` (${videoStatus.parameter})` : ''}
            </span>
            <span>Frames Ingested: <strong className="text-white font-plex">{videoStatus?.frame_count ?? 0}</strong></span>
          </div>

          {videoStatus?.last_error && !videoStatus.is_opened && (
            <div className="bg-[#f6465d]/10 border border-[#f6465d]/40 rounded p-2.5 text-[11px] text-[#f6465d] flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{videoStatus.last_error}</span>
            </div>
          )}
        </div>

        {/* Adapter Configuration & Hardware Explanation */}
        <div className="lg:col-span-4 space-y-6">
          {/* Adapter Switcher */}
          <div className="binance-card p-5 space-y-4">
            <div className="flex items-center space-x-2 pb-2 border-b border-[#2b3139]">
              <Settings2 className="w-4 h-4 text-[#fcd535]" />
              <span className="text-xs font-bold tracking-wider text-white">VIDEO SOURCE ADAPTER</span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[#929aa5] text-[10px] uppercase font-mono block mb-1">Select Camera Source</label>
                <select
                  value={selectedAdapter}
                  onChange={(e) => setSelectedAdapter(e.target.value)}
                  className="w-full bg-[#0b0e11] border border-[#2b3139] rounded px-3 py-2 text-white font-mono focus:outline-none focus:border-[#fcd535]"
                >
                  <option value="esp32cam">1. ESP32-CAM Live Wi-Fi Stream</option>
                  <option value="test_video">2. Recorded Test Video (fireeye_video_test.mp4)</option>
                  <option value="uvc">3. USB UVC Camera / 5.8GHz FPV Dongle</option>
                  <option value="rtsp">4. RTSP Network Stream</option>
                </select>
              </div>

              {selectedAdapter === 'uvc' && (
                <div>
                  <label className="text-[#929aa5] text-[10px] uppercase font-mono block mb-1">Device Index (0, 1, 2...)</label>
                  <input
                    type="text"
                    value={adapterParam}
                    onChange={(e) => setAdapterParam(e.target.value)}
                    placeholder="0"
                    className="w-full bg-[#0b0e11] border border-[#2b3139] rounded px-3 py-2 text-white font-mono focus:outline-none focus:border-[#fcd535]"
                  />
                </div>
              )}

              {(selectedAdapter === 'rtsp' || selectedAdapter === 'esp32cam') && (
                <div>
                  <label className="text-[#929aa5] text-[10px] uppercase font-mono block mb-1">
                    {selectedAdapter === 'esp32cam' ? 'ESP32-CAM IP or Stream URL' : 'RTSP Stream URL'}
                  </label>
                  <input
                    type="text"
                    value={adapterParam}
                    onChange={(e) => setAdapterParam(e.target.value)}
                    placeholder={selectedAdapter === 'esp32cam' ? '192.168.1.50 or http://192.168.1.50:81/stream' : 'rtsp://192.168.1.50:8554/live'}
                    className="w-full bg-[#0b0e11] border border-[#2b3139] rounded px-3 py-2 text-white font-mono focus:outline-none focus:border-[#fcd535]"
                  />
                </div>
              )}

              <button
                onClick={handleSwitchAdapter}
                disabled={isSwitching}
                className="btn-binance-primary w-full py-2.5 text-xs font-bold"
              >
                <Wifi className="w-4 h-4" />
                <span>{isSwitching ? 'CONNECTING TO CAMERA...' : 'CONNECT & START LIVE STREAM'}</span>
              </button>

              {selectedAdapter === 'esp32cam' && (
                <p className="text-[11px] leading-relaxed text-[#929aa5]">
                  Enter just the ESP32-CAM IP (e.g. <code className="text-[#fcd535]">192.168.1.50</code>) or full URL (<code className="text-[#fcd535]">http://192.168.1.50:81/stream</code>). Both ESP32-CAM and this PC must be on the same Wi-Fi network.
                </p>
              )}
            </div>
          </div>

          {/* Hardware Boundary Explanation */}
          <div className="binance-card p-4 text-xs text-[#eaecef] space-y-2">
            <div className="flex items-center space-x-1.5 font-bold text-[#fcd535]">
              <Info className="w-4 h-4 shrink-0" />
              <span>Automatic Fire &amp; Smoke Screenshots</span>
            </div>
            <p className="leading-relaxed text-[#929aa5] text-[11px]">
              Every frame received from your ESP32-CAM is analyzed in real time by YOLO (<code className="text-white">best.pt</code>). Whenever <strong className="text-[#f6465d]">FIRE</strong> or <strong className="text-[#fcd535]">SMOKE</strong> is detected, a timestamped JPEG screenshot with bounding boxes is automatically saved to <code className="text-white">backend/snapshots/</code>.
            </p>
          </div>
        </div>
      </div>

      {/* Auto-Captured Fire & Smoke Screenshots Strip */}
      <div className="binance-card p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#2b3139] pb-2">
          <div className="flex items-center space-x-2">
            <Flame className="w-4 h-4 text-[#f6465d]" />
            <span className="text-xs font-bold tracking-wider text-white">
              AUTO-CAPTURED FIRE &amp; SMOKE SCREENSHOTS ({aiEvents.length})
            </span>
          </div>
          <button
            onClick={() => setActivePage('detection_history')}
            className="text-xs font-semibold text-[#fcd535] hover:underline"
          >
            View All History →
          </button>
        </div>

        {recentSnapshots.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#707a8a]">
            No fire or smoke detected yet. Screenshots will appear here automatically as soon as YOLO detects fire or smoke in the live stream.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {recentSnapshots.map((ev) => (
              <div
                key={ev.id}
                onClick={() => setSelectedSnapshot(ev.snapshot_url)}
                className="binance-card-elevated overflow-hidden cursor-pointer hover:border-[#fcd535] border border-[#2b3139] transition-all"
              >
                <div className="relative aspect-video bg-black">
                  <img
                    src={ev.snapshot_url}
                    alt={ev.id}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 left-2 flex space-x-1">
                    {ev.has_fire && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#f6465d] text-white">
                        FIRE
                      </span>
                    )}
                    {ev.has_smoke && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#fcd535] text-[#181a20]">
                        SMOKE
                      </span>
                    )}
                  </div>
                  <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-plex font-bold bg-black/75 text-[#0ecb81]">
                    {Math.round(ev.max_confidence * 100)}%
                  </div>
                </div>
                <div className="p-2.5 flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[#929aa5]">{ev.time_str}</span>
                  <span className="text-[#fcd535] flex items-center space-x-1">
                    <Eye className="w-3 h-3" />
                    <span>Inspect</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Snapshot Zoom Modal */}
      {selectedSnapshot && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedSnapshot(null)}
        >
          <div
            className="binance-card p-4 max-w-3xl w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-2 border-b border-[#2b3139]">
              <span className="text-xs font-bold text-white">FIREYE AUTO-CAPTURED SCREENSHOT</span>
              <button
                onClick={() => setSelectedSnapshot(null)}
                className="text-[#929aa5] hover:text-white font-bold text-lg"
              >
                ×
              </button>
            </div>
            <img
              src={selectedSnapshot}
              alt="Fire Detection Snapshot"
              className="w-full rounded border border-[#2b3139]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
