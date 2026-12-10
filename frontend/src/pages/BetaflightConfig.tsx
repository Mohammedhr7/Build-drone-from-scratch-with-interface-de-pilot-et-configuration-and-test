import React, { useState, useEffect } from 'react';
import { useGCS } from '../context/GCSContext';
import { ParameterDoc, ConfigSection } from '../types';
import { 
  Sliders, 
  HelpCircle, 
  ShieldAlert, 
  Cpu, 
  Check, 
  Edit3, 
  Layers, 
  Terminal, 
  Radio, 
  Eye, 
  FileText,
  AlertCircle
} from 'lucide-react';

export const BetaflightConfig: React.FC = () => {
  const { setActivePage } = useGCS();
  const [sections, setSections] = useState<Record<string, ConfigSection>>({});
  const [activeSectionKey, setActiveSectionKey] = useState<string>('setup');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [proposedVal, setProposedVal] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [stageSuccess, setStageSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/config/audit')
      .then((res) => res.json())
      .then((data) => {
        if (data.sections) {
          setSections(data.sections);
        }
      })
      .catch(console.error);
  }, []);

  const handleStage = async (secKey: string, paramKey: string) => {
    if (!proposedVal.trim()) return;
    try {
      const res = await fetch('/api/config/stage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: secKey,
          key: paramKey,
          proposed_value: proposedVal,
          reason: reason || "User manual adjustment"
        })
      });
      if (res.ok) {
        setStageSuccess(`Staged change for ${paramKey}. View in Assistant.`);
        setEditingKey(null);
        setProposedVal('');
        setReason('');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const activeSection = sections[activeSectionKey];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">BETAFIGHT CONFIGURATION AUDITOR</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-purple-500/20 text-purple-400 border border-purple-500/40">
              11 AUDITED SECTIONS
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Deep hardware-grounded parameter inspection, flight risk education, and change preview for SpeedyBee F405 AIO.
          </p>
        </div>

        <button
          onClick={() => setActivePage('config_assistant')}
          className="px-4 py-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 text-white font-bold text-xs rounded shadow-lg shadow-orange-600/30 flex items-center space-x-2"
        >
          <HelpCircle className="w-4 h-4" />
          <span>VIEW CONFIG ASSISTANT & DIFFS</span>
        </button>
      </div>

      {stageSuccess && (
        <div className="bg-emerald-500/15 border border-emerald-500 text-emerald-300 px-4 py-2 rounded text-xs flex justify-between items-center">
          <span>{stageSuccess}</span>
          <button onClick={() => setStageSuccess(null)} className="text-emerald-400 font-bold">×</button>
        </div>
      )}

      {/* 11 Section Nav Tabs */}
      <div className="flex space-x-1.5 overflow-x-auto pb-2 border-b border-[#1f293d] select-none">
        {Object.entries(sections).map(([key, sec]) => {
          const isActive = activeSectionKey === key;
          return (
            <button
              key={key}
              onClick={() => setActiveSectionKey(key)}
              className={`px-3 py-2 rounded-t text-xs font-mono font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-[#18253b] text-orange-400 border-b-2 border-orange-500 font-bold'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#111927]'
              }`}
            >
              {sec.title}
            </button>
          );
        })}
      </div>

      {/* Section Content */}
      {activeSection && (
        <div className="space-y-6">
          <div className="bg-[#101827] p-4 rounded-lg border border-[#1f293d]">
            <h2 className="text-sm font-bold text-white tracking-wider uppercase">{activeSection.title}</h2>
            <p className="text-xs text-gray-400 mt-0.5">{activeSection.description}</p>
          </div>

          {/* Parameters List */}
          <div className="space-y-4">
            {activeSection.parameters.map((param: ParameterDoc) => (
              <div key={param.key} className="gcs-panel p-5 rounded-lg space-y-4 border border-[#233352]">
                {/* Header & Current Value */}
                <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-[#1f293d] gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white">{param.label}</h3>
                    <span className="text-[10px] font-mono text-gray-500">ID: {param.key}</span>
                  </div>

                  <div className="flex items-center space-x-3">
                    <div className="px-3 py-1 rounded bg-[#0b101c] border border-[#1e2d47] text-xs font-mono font-bold text-sky-400">
                      CURRENT: {param.current_value}
                    </div>

                    <button
                      onClick={() => setEditingKey(editingKey === param.key ? null : param.key)}
                      className="px-2.5 py-1 bg-[#19253c] hover:bg-[#253759] text-gray-300 rounded text-xs flex items-center space-x-1 border border-[#283854]"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-orange-400" />
                      <span>{editingKey === param.key ? 'Cancel' : 'Stage Change'}</span>
                    </button>
                  </div>
                </div>

                {/* Staging Drawer */}
                {editingKey === param.key && (
                  <div className="bg-[#0b101d] p-4 rounded-lg border border-orange-500/40 space-y-3">
                    <div className="text-xs font-bold text-orange-400 flex items-center space-x-1.5">
                      <AlertCircle className="w-4 h-4" />
                      <span>STAGE PROPOSED VALUE (PREVIEW BEFORE APPLY)</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="text-gray-400 text-[10px] uppercase font-mono block mb-1">Proposed Value</label>
                        <input
                          type="text"
                          value={proposedVal}
                          onChange={(e) => setProposedVal(e.target.value)}
                          placeholder="e.g. DShot300, 3.2kHz..."
                          className="w-full bg-[#121c2e] border border-[#233554] rounded px-3 py-1.5 text-white font-mono focus:outline-none focus:border-orange-500"
                        />
                      </div>
                      <div>
                        <label className="text-gray-400 text-[10px] uppercase font-mono block mb-1">Engineering Reason</label>
                        <input
                          type="text"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder="Why is this change necessary?"
                          className="w-full bg-[#121c2e] border border-[#233554] rounded px-3 py-1.5 text-white focus:outline-none focus:border-orange-500"
                        />
                      </div>
                    </div>
                    <button
                      onClick={() => handleStage(activeSectionKey, param.key)}
                      className="px-4 py-1.5 bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs rounded transition-all"
                    >
                      Stage for Preview
                    </button>
                  </div>
                )}

                {/* Educational Breakdown Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Definition & Purpose */}
                  <div className="space-y-3 bg-[#0c1322] p-3 rounded border border-[#1b253b]">
                    <div>
                      <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider block mb-0.5">DEFINITION</span>
                      <p className="text-gray-300 leading-relaxed">{param.definition}</p>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block mb-0.5">PURPOSE & WHY IT MATTERS</span>
                      <p className="text-gray-300 leading-relaxed">{param.why_it_matters}</p>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-purple-400 uppercase tracking-wider block mb-0.5">WHEN TO CONFIGURE</span>
                      <p className="text-gray-400">{param.when_to_configure}</p>
                    </div>
                  </div>

                  {/* Hardware Deps & Risks */}
                  <div className="space-y-3 bg-[#0c1322] p-3 rounded border border-[#1b253b]">
                    <div>
                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block mb-0.5">HARDWARE DEPENDENCIES</span>
                      <p className="text-gray-300 font-mono text-[11px]">{param.hardware_deps}</p>
                    </div>

                    <div className="bg-red-500/10 p-2.5 rounded border border-red-500/20">
                      <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider flex items-center space-x-1 mb-0.5">
                        <ShieldAlert className="w-3.5 h-3.5 mr-1" /> OPERATIONAL RISKS
                      </span>
                      <p className="text-rose-200 leading-relaxed">{param.risks}</p>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider block mb-0.5">SUGGESTED CONFIGURATION PRINCIPLES</span>
                      <p className="text-gray-400">{param.suggested_principles}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
