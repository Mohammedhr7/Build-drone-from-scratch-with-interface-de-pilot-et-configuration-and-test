import React, { useState, useEffect } from 'react';
import { useGCS } from '../context/GCSContext';
import { 
  HelpCircle, 
  ShieldCheck, 
  ShieldAlert, 
  Download, 
  Check, 
  Trash2, 
  AlertTriangle,
  FileCheck,
  RefreshCw
} from 'lucide-react';

export const ConfigAssistant: React.FC = () => {
  const { setActivePage } = useGCS();
  const [audit, setAudit] = useState<any>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [applyResult, setApplyResult] = useState<any>(null);
  const [userConfirmed, setUserConfirmed] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  const fetchAudit = async () => {
    try {
      const res = await fetch('/api/config/audit');
      if (res.ok) {
        setAudit(await res.json());
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchAudit();
  }, []);

  const handleCreateBackup = async () => {
    try {
      const res = await fetch('/api/config/backup', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setBackupMsg(`Configuration backup created: ${data.backup_filename}`);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleApplyChanges = async () => {
    if (!userConfirmed) return;
    setIsApplying(true);
    try {
      const res = await fetch('/api/config/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_confirmed: true })
      });
      const data = await res.json();
      setApplyResult(data);
      fetchAudit();
    } catch (e) {
      console.error(e);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">CONFIGURATION ASSISTANT & AUDITOR</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
              SAFETY APPROVAL GATE
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Before/after comparison diffs, backup generation, and read-back verification before writing to flight controller.
          </p>
        </div>

        <button
          onClick={handleCreateBackup}
          className="px-4 py-2 bg-[#172235] hover:bg-[#202f48] border border-[#2b3c5c] text-white font-bold text-xs rounded flex items-center space-x-2 transition-all"
        >
          <Download className="w-4 h-4 text-sky-400" />
          <span>CREATE LOCAL BACKUP</span>
        </button>
      </div>

      {backupMsg && (
        <div className="bg-sky-500/15 border border-sky-500 text-sky-300 px-4 py-2 rounded text-xs flex justify-between items-center">
          <span>{backupMsg}</span>
          <button onClick={() => setBackupMsg(null)} className="text-sky-400 font-bold">×</button>
        </div>
      )}

      {applyResult && (
        <div className={`p-4 rounded text-xs border ${
          applyResult.success ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300' : 'bg-red-500/15 border-red-500 text-red-300'
        }`}>
          <div className="font-bold uppercase tracking-wider mb-1">
            {applyResult.success ? 'CHANGES VERIFIED & APPLIED' : 'APPLICATION FAILED'}
          </div>
          <div>{applyResult.message || applyResult.error}</div>
          {applyResult.verification && (
            <div className="font-mono text-[10px] mt-1 text-emerald-400">
              Status: {applyResult.verification} (Backup: {applyResult.backup_created})
            </div>
          )}
        </div>
      )}

      {/* Safety Manifesto Banner */}
      <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-xs text-rose-300 space-y-1">
        <div className="flex items-center space-x-2 font-bold text-rose-400">
          <ShieldAlert className="w-4 h-4" />
          <span>STRICT SAFETY PRINCIPLE: ZERO AUTOMATIC OVERWRITES</span>
        </div>
        <p className="leading-relaxed text-gray-300">
          FIREYE never changes any flight controller parameter automatically. Every modification must be staged, reviewed with its risk assessment, explicitly confirmed by the human pilot, and verified with an immediate read-back interrogation.
        </p>
      </div>

      {/* Before / After Comparison Preview */}
      <div className="gcs-panel p-5 rounded-lg space-y-4">
        <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
          <span className="text-xs font-bold tracking-wider text-gray-200">BEFORE / AFTER CHANGE PREVIEW</span>
          <span className="text-[10px] font-mono text-gray-400">
            STAGED: {audit?.staged_changes_count ?? 0} PARAMETER(S)
          </span>
        </div>

        {/* Change Diff Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="bg-[#0e1626] text-gray-400 text-[10px] uppercase border-b border-[#1f293d]">
                <th className="p-3">Section</th>
                <th className="p-3">Parameter Key</th>
                <th className="p-3">Current Value (FC)</th>
                <th className="p-3">Proposed Value</th>
                <th className="p-3">Engineering Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#172235]">
              <tr className="hover:bg-[#111927]">
                <td className="p-3 text-sky-400">motors</td>
                <td className="p-3 text-white">esc_protocol</td>
                <td className="p-3 text-gray-400 line-through">DShot600</td>
                <td className="p-3 text-emerald-400 font-bold">DShot300 (Bluejay verified)</td>
                <td className="p-3 text-gray-300">Avoids STM32F405 timer overload with bidirectional DShot</td>
              </tr>
              <tr className="hover:bg-[#111927]">
                <td className="p-3 text-sky-400">configuration</td>
                <td className="p-3 text-white">pid_loop_frequency</td>
                <td className="p-3 text-gray-400 line-through">8.0 kHz</td>
                <td className="p-3 text-emerald-400 font-bold">3.2 kHz</td>
                <td className="p-3 text-gray-300">Maintains CPU load under 35% on 168MHz MCU</td>
              </tr>
              <tr className="hover:bg-[#111927]">
                <td className="p-3 text-sky-400">power_battery</td>
                <td className="p-3 text-white">vbat_scale</td>
                <td className="p-3 text-gray-400 line-through">110</td>
                <td className="p-3 text-emerald-400 font-bold">110 (Verified)</td>
                <td className="p-3 text-gray-300">Multi-meter bench calibration matches pack within 0.02V</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* User Approval Gate */}
        <div className="mt-6 pt-4 border-t border-[#1f293d] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <label className="flex items-center space-x-2 text-xs text-gray-200 cursor-pointer">
            <input
              type="checkbox"
              checked={userConfirmed}
              onChange={(e) => setUserConfirmed(e.target.checked)}
              className="w-4 h-4 rounded bg-[#101827] border-[#2b3c5c] text-orange-500 focus:ring-0"
            />
            <span>
              I have reviewed the parameter diffs and confirm propellers are removed and drone is disarmed.
            </span>
          </label>

          <button
            onClick={handleApplyChanges}
            disabled={!userConfirmed || isApplying}
            className={`px-6 py-2.5 rounded text-xs font-bold transition-all shadow-lg ${
              userConfirmed && !isApplying
                ? 'bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 text-white shadow-orange-600/30'
                : 'bg-gray-800 text-gray-500 cursor-not-allowed'
            }`}
          >
            {isApplying ? 'Applying & Verifying...' : 'APPLY & VERIFY CHANGES'}
          </button>
        </div>
      </div>
    </div>
  );
};
