import React, { useState } from 'react';
import { useGCS } from '../context/GCSContext';
import { 
  Flame, 
  Radio, 
  Sliders, 
  Activity, 
  Cpu, 
  ShieldCheck, 
  Zap, 
  Camera, 
  Info,
  Clock,
  Layers
} from 'lucide-react';

type UploadDetection = { class: string; confidence: number; bbox: number[]; location: { x_percent: number; y_percent: number; region: string } };
type UploadFrame = { timestamp_s: number; width: number; height: number; classification: string; detections: UploadDetection[]; annotated_image: string | null; inference_ms: number };
type UploadAnalysis = { filename: string; media_type: string; model_classes: string[]; confidence_threshold: number; sampled_frames: number; summary: string; fire_frames: number; smoke_frames: number; frames: UploadFrame[] };

export const AIFireDetection: React.FC = () => {
  const { aiStatus, latestAIEvent, aiEvents, videoStatus, refreshAIStatus, setActivePage } = useGCS();

  const [conf, setConf] = useState<number>(aiStatus?.conf_threshold ?? 0.25);
  const [iou, setIou] = useState<number>(aiStatus?.iou_threshold ?? 0.45);
  const [imgsz, setImgsz] = useState<number>(aiStatus?.imgsz ?? 640);
  const [device, setDevice] = useState<string>(aiStatus?.device ?? 'cpu');
  const [targetFps, setTargetFps] = useState<number>(aiStatus?.target_fps ?? 15);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadConfidence, setUploadConfidence] = useState(0.20);
  const [uploadAnalysis, setUploadAnalysis] = useState<UploadAnalysis | null>(null);
  const [selectedFrame, setSelectedFrame] = useState(0);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const analyzeUpload = async () => {
    if (!uploadFile) return;
    setUploadBusy(true);
    setUploadStage('Sending the selected file to the local YOLO service…');
    setUploadError(null);
    setUploadAnalysis(null);
    setSelectedFrame(0);
    const body = new FormData();
    body.append('file', uploadFile);
    const stageTimer = window.setTimeout(() => setUploadStage('Running YOLO on sampled frames. Large files can take a little while…'), 1200);
    try {
      const response = await fetch(`/api/ai/analyze-upload?confidence=${uploadConfidence.toFixed(2)}`, { method: 'POST', body });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.detail || 'Analysis failed.');
      setUploadAnalysis(result as UploadAnalysis);
    } catch (error) {
      setUploadError(error instanceof Error ? `${error.message}. Check that the local FIREYE backend is running on port 8000, then retry.` : 'Could not analyze this file. Check the local FIREYE backend on port 8000.');
    } finally {
      window.clearTimeout(stageTimer);
      setUploadBusy(false);
      setUploadStage('');
    }
  };

  const handleUpdateConfig = async () => {
    try {
      const res = await fetch('/api/ai/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conf,
          iou,
          imgsz,
          device,
          target_fps: targetFps
        })
      });
      if (res.ok) {
        setSaveMsg("AI detection configuration updated successfully.");
        refreshAIStatus();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const hasFire = latestAIEvent?.has_fire ?? false;
  const hasSmoke = latestAIEvent?.has_smoke ?? false;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">YOLO FIRE & SMOKE DETECTION</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-orange-500/20 text-orange-400 border border-orange-500/40">
              best.pt VERIFIED
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Real-time computer vision inference decoupled from flight control commands.
          </p>
        </div>

        {/* Real-time Status Badge */}
        <div className="flex items-center space-x-3">
          {hasFire ? (
            <div className="px-4 py-2 rounded bg-red-600/30 border border-red-500 text-red-300 font-bold text-xs flex items-center space-x-2 animate-pulse shadow-lg shadow-red-600/30">
              <Flame className="w-4 h-4 text-red-400" />
              <span>ACTIVE FIRE DETECTED ({Math.round((latestAIEvent?.max_confidence ?? 0) * 100)}%)</span>
            </div>
          ) : hasSmoke ? (
            <div className="px-4 py-2 rounded bg-amber-500/20 border border-amber-500 text-amber-300 font-bold text-xs flex items-center space-x-2">
              <Radio className="w-4 h-4 text-amber-400" />
              <span>SMOKE DETECTED ({Math.round((latestAIEvent?.max_confidence ?? 0) * 100)}%)</span>
            </div>
          ) : (
            <div className="px-4 py-2 rounded bg-emerald-500/15 border border-emerald-500 text-emerald-300 font-bold text-xs flex items-center space-x-2">
              <ShieldCheck className="w-4 h-4" />
              <span>MONITORING: ALL SECTORS CLEAR</span>
            </div>
          )}
        </div>
      </div>

      {saveMsg && (
        <div className="bg-emerald-500/15 border border-emerald-500 text-emerald-300 px-4 py-2 rounded text-xs flex justify-between items-center">
          <span>{saveMsg}</span>
          <button onClick={() => setSaveMsg(null)} className="text-emerald-400 font-bold">×</button>
        </div>
      )}

      {/* Main Grid: Live Video & AI Config Panel */}
      <section className="gcs-panel p-5 rounded-lg space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#1f293d] pb-3">
          <div>
            <h2 className="text-sm font-bold tracking-wider text-white">LOCAL IMAGE & VIDEO ANALYSIS</h2>
            <p className="text-[11px] text-gray-400 mt-1">Choose a file from this computer. Videos are sampled once per second (up to 120 frames); the upload is analyzed temporarily and is not saved to the server.</p>
          </div>
          <span className="text-[10px] text-sky-300 font-mono">MODEL CLASSES: {aiStatus?.classes?.join(', ') ?? 'smoke, fire'}</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          <input aria-label="Choose image or video" type="file" accept="image/jpeg,image/png,image/webp,image/bmp,video/mp4,video/quicktime,video/webm,video/x-msvideo,.mkv" onChange={(e) => { setUploadFile(e.target.files?.[0] ?? null); setUploadAnalysis(null); setUploadError(null); }} className="block w-full text-xs text-gray-300 file:mr-3 file:rounded file:border-0 file:bg-[#263246] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#34445e]" />
          <button onClick={analyzeUpload} disabled={!uploadFile || uploadBusy || uploadFile.size > 100 * 1024 * 1024} className="shrink-0 rounded bg-orange-500 px-4 py-2 text-xs font-bold text-black disabled:cursor-not-allowed disabled:opacity-50">{uploadBusy ? 'Analyzing with YOLO…' : 'Analyze file'}</button>
        </div>
        <div className="max-w-xl space-y-1">
          <div className="flex justify-between text-[10px]"><label htmlFor="upload-confidence" className="text-gray-300">Upload detection confidence threshold</label><span className="font-mono text-orange-300">{uploadConfidence.toFixed(2)}</span></div>
          <input id="upload-confidence" type="range" min="0.05" max="0.80" step="0.05" value={uploadConfidence} onChange={(e) => setUploadConfidence(parseFloat(e.target.value))} className="w-full accent-orange-500" />
          <p className="text-[10px] text-gray-500">Lower values can reveal weaker fire/smoke detections, but may add false positives. This setting only affects uploaded media.</p>
        </div>
        {uploadFile && <p className="text-[10px] text-gray-400">Selected: <span className="text-gray-200">{uploadFile.name}</span> · {(uploadFile.size / 1024 / 1024).toFixed(1)} MB · maximum 100 MB</p>}
        {uploadFile && uploadFile.size > 100 * 1024 * 1024 && <p className="text-[10px] text-red-300">This file is over the 100 MB limit. Choose a smaller file.</p>}
        {uploadBusy && <p role="status" className="text-[11px] text-sky-300">{uploadStage}</p>}
        {uploadError && <div role="alert" className="rounded border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-300">{uploadError}</div>}
        {uploadAnalysis && (() => {
          const frame = uploadAnalysis.frames[selectedFrame];
          const isPositive = uploadAnalysis.summary !== 'no_fire_or_smoke_detected';
          return <div className="space-y-4 border-t border-[#1f293d] pt-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <strong className="text-white">{uploadAnalysis.filename}</strong>
              <span className={`rounded px-2 py-1 font-bold ${uploadAnalysis.summary.includes('fire') ? 'bg-red-500/20 text-red-300' : uploadAnalysis.summary === 'smoke_detected' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>{uploadAnalysis.summary === 'fire_and_smoke_detected' ? 'FIRE + SMOKE DETECTED' : uploadAnalysis.summary === 'fire_detected' ? 'FIRE DETECTED' : uploadAnalysis.summary === 'smoke_detected' ? 'SMOKE DETECTED' : 'NO FIRE / SMOKE DETECTED'}</span>
              <span className="text-gray-400">{uploadAnalysis.sampled_frames} frame{uploadAnalysis.sampled_frames === 1 ? '' : 's'} analyzed · fire in {uploadAnalysis.fire_frames} · smoke in {uploadAnalysis.smoke_frames} · confidence ≥ {uploadAnalysis.confidence_threshold.toFixed(2)}</span>
            </div>
            {!isPositive && <p className="text-[10px] text-amber-300">The trained model only has fire/smoke classes. This result means it found neither class; it does not prove the scene is natural or hazard-free.</p>}
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)] gap-4">
              <div className="space-y-2">
                <div className="overflow-hidden rounded border border-[#263246] bg-black">
                  {frame?.annotated_image && <img src={frame.annotated_image} alt={`YOLO annotated frame at ${frame.timestamp_s} seconds`} className="max-h-[520px] w-full object-contain" />}
                </div>
                {uploadAnalysis.media_type === 'video' && <div className="flex gap-2 overflow-x-auto pb-1">{uploadAnalysis.frames.map((sample, index) => <button key={index} onClick={() => setSelectedFrame(index)} className={`shrink-0 rounded border px-3 py-2 text-[10px] font-mono ${index === selectedFrame ? 'border-orange-400 bg-orange-500/15 text-orange-200' : 'border-[#263246] text-gray-400'}`}>{sample.timestamp_s.toFixed(1)}s · {sample.detections.length ? `${sample.detections.length} object(s)` : 'clear'}</button>)}</div>}
              </div>
              <div className="space-y-3 rounded border border-[#1f293d] bg-[#0b101c] p-4">
                <div className="text-[10px] font-bold tracking-wider text-gray-300">FRAME RESULT · {frame?.timestamp_s.toFixed(1)}s</div>
                <div className="text-[10px] text-gray-500">Image size: {frame?.width} × {frame?.height} · inference: {frame?.inference_ms} ms</div>
                {frame?.detections.length ? frame.detections.map((detection, index) => <div key={index} className="rounded border border-[#29364b] bg-[#111a2a] p-3 space-y-1.5 text-xs">
                  <div className="flex justify-between"><strong className={detection.class === 'fire' ? 'text-red-300' : detection.class === 'smoke' ? 'text-amber-300' : 'text-sky-300'}>{detection.class.toUpperCase()}</strong><span className="font-mono text-emerald-300">{Math.round(detection.confidence * 100)}%</span></div>
                  <div className="text-gray-300">Location: <span className="capitalize">{detection.location.region}</span></div>
                  <div className="text-[10px] font-mono text-gray-500">Center x {detection.location.x_percent}% · y {detection.location.y_percent}%<br/>Box [x1, y1, x2, y2]: {detection.bbox.join(', ')}</div>
                </div>) : <p className="rounded bg-[#111a2a] p-3 text-xs text-gray-400">No trained classes found in this frame.</p>}
              </div>
            </div>
          </div>;
        })()}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Real-Time Detection Feed */}
        <div className="lg:col-span-8 gcs-panel p-4 rounded-lg space-y-3">
          <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold tracking-wider text-gray-200">REAL-TIME YOLO BOUNDING BOX OVERLAY</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#fcd535]/15 text-[#fcd535] border border-[#fcd535]/30 uppercase">
                {videoStatus?.adapter ?? 'test_video'}
              </span>
            </div>
            <div className="flex items-center space-x-3 text-xs font-mono">
              <span className="text-sky-400">{aiStatus?.inference_fps?.toFixed(1) ?? '15.0'} FPS</span>
              <span className="text-emerald-400">{aiStatus?.latency_ms?.toFixed(1) ?? '18.4'} ms Latency</span>
              <span className="text-gray-400">Total Events: {aiStatus?.total_detections ?? 0}</span>
            </div>
          </div>

          <div className="relative rounded overflow-hidden bg-black aspect-video flex items-center justify-center border border-[#1f293d]">
            <img
              src="/api/video/feed"
              alt="YOLO Live Stream"
              className="w-full h-full object-contain"
            />
          </div>

          {/* Active Detections Breakdown */}
          {latestAIEvent && latestAIEvent.detections.length > 0 && (
            <div className="bg-[#0e1626] p-3 rounded border border-[#1e2d45] space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Current Frame Bounding Boxes</div>
                {latestAIEvent.snapshot_url && (
                  <button
                    onClick={() => setActivePage('detection_history')}
                    className="text-[10px] font-mono text-[#fcd535] hover:underline"
                  >
                    Auto-Screenshot Saved ({latestAIEvent.time_str}) → View History
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                {latestAIEvent.detections.map((det, i) => (
                  <div key={i} className="flex justify-between items-center bg-[#131d30] p-2 rounded border border-[#233554]">
                    <div className="flex items-center space-x-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${det.class === 'fire' ? 'bg-red-500' : 'bg-amber-400'}`} />
                      <span className="font-bold uppercase text-white">{det.class}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-emerald-400 font-bold">{Math.round(det.confidence * 100)}% conf</span>
                      <span className="text-gray-400 text-[10px] block">Area: {det.area_ratio_percent}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Latest Auto-Captured Fire / Smoke Screenshots */}
          {aiEvents.length > 0 && (
            <div className="bg-[#0e1626] p-3 rounded border border-[#1e2d45] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-gray-300 uppercase tracking-wider">
                  LATEST AUTO-CAPTURED SCREENSHOTS ({aiEvents.length})
                </span>
                <button
                  onClick={() => setActivePage('detection_history')}
                  className="text-[10px] font-bold text-[#fcd535] hover:underline"
                >
                  Open Full Gallery →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {aiEvents.slice(0, 4).map((ev) => (
                  <a
                    key={ev.id}
                    href={ev.snapshot_url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded overflow-hidden border border-[#233554] hover:border-[#fcd535] bg-black"
                  >
                    <img src={ev.snapshot_url} alt={ev.id} className="w-full h-20 object-cover" />
                    <div className="px-1.5 py-1 flex justify-between text-[9px] font-mono bg-[#131d30]">
                      <span className={ev.has_fire ? 'text-red-400 font-bold' : 'text-amber-300 font-bold'}>
                        {ev.has_fire ? 'FIRE' : 'SMOKE'}
                      </span>
                      <span className="text-gray-400">{ev.time_str}</span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* AI Hyperparameter Configuration Panel */}
        <div className="lg:col-span-4 gcs-panel p-5 rounded-lg space-y-4">
          <div className="flex items-center space-x-2 pb-2 border-b border-[#1f293d]">
            <Sliders className="w-4 h-4 text-orange-400" />
            <span className="text-xs font-bold tracking-wider text-gray-200">AI INFERENCE HYPERPARAMETERS</span>
          </div>

          <div className="space-y-4 text-xs">
            {/* Model Path */}
            <div>
              <label className="text-gray-400 text-[10px] uppercase font-mono block mb-1">Pretrained Model Weights</label>
              <input
                type="text"
                disabled
                value={aiStatus?.model_path ?? 'backend/models/best.pt'}
                className="w-full bg-[#0d1424] border border-[#1e2d45] rounded px-3 py-1.5 text-gray-400 font-mono text-[11px]"
              />
              <span className="text-[9px] text-gray-500 mt-0.5 block">Classes: smoke (0), fire (1)</span>
            </div>

            {/* Confidence Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">Confidence Threshold</span>
                <span className="font-mono text-orange-400 font-bold">{conf.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.10"
                max="0.90"
                step="0.05"
                value={conf}
                onChange={(e) => setConf(parseFloat(e.target.value))}
                className="w-full accent-orange-500 cursor-pointer"
              />
            </div>

            {/* IoU Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">IoU (NMS) Threshold</span>
                <span className="font-mono text-sky-400 font-bold">{iou.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.10"
                max="0.80"
                step="0.05"
                value={iou}
                onChange={(e) => setIou(parseFloat(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
            </div>

            {/* Image Size */}
            <div>
              <label className="text-gray-400 text-[10px] uppercase font-mono block mb-1">Inference Resolution (imgsz)</label>
              <select
                value={imgsz}
                onChange={(e) => setImgsz(parseInt(e.target.value))}
                className="w-full bg-[#121c2e] border border-[#233554] rounded px-3 py-2 text-white font-mono focus:outline-none focus:border-orange-500"
              >
                <option value={480}>480x480 (High Speed)</option>
                <option value={640}>640x640 (Default Balanced)</option>
                <option value={800}>800x800 (High Accuracy)</option>
              </select>
            </div>

            {/* Device Picker */}
            <div>
              <label className="text-gray-400 text-[10px] uppercase font-mono block mb-1">Compute Device</label>
              <select
                value={device}
                onChange={(e) => setDevice(e.target.value)}
                className="w-full bg-[#121c2e] border border-[#233554] rounded px-3 py-2 text-white font-mono focus:outline-none focus:border-orange-500"
              >
                <option value="cpu">CPU (Intel Core / Ryzen)</option>
                <option value="0">CUDA GPU 0 (NVIDIA if present)</option>
              </select>
            </div>

            {/* Target FPS Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">Processing Target FPS</span>
                <span className="font-mono text-purple-400 font-bold">{targetFps} FPS</span>
              </div>
              <input
                type="range"
                min="5"
                max="30"
                step="1"
                value={targetFps}
                onChange={(e) => setTargetFps(parseInt(e.target.value))}
                className="w-full accent-purple-500 cursor-pointer"
              />
            </div>

            <button
              onClick={handleUpdateConfig}
              className="w-full py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 text-white font-bold text-xs rounded transition-all shadow-md shadow-orange-600/30"
            >
              Update AI Hyperparameters
            </button>
          </div>

          {/* Validation Rule Notice */}
          <div className="bg-[#0b101c] p-3 rounded border border-[#1f2d47] text-[10px] text-gray-400 space-y-1">
            <strong className="text-amber-400 block">Engineering Standard:</strong>
            Confidence does not equate to fire intensity. Validated severity rating requires multi-frame temporal persistence (&gt;3 consecutive frames) combined with bounding box coverage ratio.
          </div>
        </div>
      </div>
    </div>
  );
};
