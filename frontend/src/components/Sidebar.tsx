import React from 'react';
import { useGCS } from '../context/GCSContext';
import { PageId } from '../types';
import {
  LayoutDashboard,
  Gamepad2,
  Activity,
  Sliders,
  HelpCircle,
  Fan,
  Video,
  Flame,
  History,
  FileSpreadsheet,
  Cpu,
  Unplug,
  Gauge,
  Settings as SettingsIcon,
} from 'lucide-react';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ReactNode;
  badge?: string;
}

export const Sidebar: React.FC = () => {
  const { activePage, setActivePage, latestAIEvent } = useGCS();

  const navGroups: { group: string; items: NavItem[] }[] = [
    {
      group: "FLIGHT OPS",
      items: [
        { id: 'overview', label: '1. Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'pilot', label: '2. Pilot Station & Missions', icon: <Gamepad2 className="w-4 h-4" />, badge: "RC COCKPIT" },
        { id: 'telemetry', label: '3. Live Telemetry', icon: <Activity className="w-4 h-4" /> },
        { id: 'flight_logs', label: '10. Flight Logs', icon: <FileSpreadsheet className="w-4 h-4" /> },
      ]
    },
    {
      group: "BETAFLIGHT & MOTORS",
      items: [
        { id: 'bf_config', label: '4. BF Configuration', icon: <Sliders className="w-4 h-4" /> },
        { id: 'config_assistant', label: '5. Config Assistant', icon: <HelpCircle className="w-4 h-4" />, badge: "AUDIT" },
        { id: 'motors', label: '6. Motor Diagnostics', icon: <Fan className="w-4 h-4" /> },
        { id: 'hardware_info', label: '11. Hardware Info', icon: <Cpu className="w-4 h-4" /> },
      ]
    },
    {
      group: "VISION & AI FIREYE",
      items: [
        { id: 'camera', label: '7. Camera Monitor', icon: <Video className="w-4 h-4" /> },
        { 
          id: 'ai_detection', 
          label: '8. AI Fire Detection', 
          icon: <Flame className="w-4 h-4" />, 
          badge: latestAIEvent?.has_fire ? "ALERT" : "YOLO" 
        },
        { id: 'detection_history', label: '9. Detection History', icon: <History className="w-4 h-4" /> },
      ]
    },
    {
      group: "SYSTEM & GATEWAY",
      items: [
        { id: 'connections', label: '12. Connection Manager', icon: <Unplug className="w-4 h-4" /> },
        { id: 'diagnostics', label: '13. Diagnostics', icon: <Gauge className="w-4 h-4" /> },
        { id: 'settings', label: '14. Settings', icon: <SettingsIcon className="w-4 h-4" /> },
      ]
    }
  ];

  return (
    <aside className="w-64 bg-[#0b0e11] border-r border-[#2b3139] flex flex-col justify-between select-none">
      <div className="overflow-y-auto py-3 px-2 space-y-4">
        {navGroups.map((group) => (
          <div key={group.group}>
            <div className="px-3 pb-1.5 text-[10px] font-bold tracking-wider text-[#707a8a] uppercase">
              {group.group}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActivePage(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded text-xs transition-all ${
                      isActive
                        ? 'bg-[#1e2329] text-[#fcd535] font-semibold border-l-2 border-[#fcd535]'
                        : 'text-[#929aa5] hover:text-[#eaecef] hover:bg-[#1e2329]/60 font-medium'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5">
                      <span className={isActive ? 'text-[#fcd535]' : 'text-[#707a8a]'}>
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </div>

                    {item.badge && (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                        item.badge === "ALERT"
                          ? "bg-[#f6465d]/20 text-[#f6465d] border border-[#f6465d]/40"
                          : isActive
                          ? "bg-[#fcd535] text-[#181a20]"
                          : "bg-[#2b3139] text-[#929aa5]"
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer System Status */}
      <div className="p-3 border-t border-[#2b3139] bg-[#0b0e11]">
        <div className="flex items-center justify-between text-[11px] text-[#707a8a]">
          <span>GCS Engine</span>
          <span className="text-[#fcd535] font-bold">v2.0 • BINANCE THEME</span>
        </div>
        <div className="text-[10px] text-[#707a8a] mt-0.5">
          SpeedyBee F405 AIO MSP Stack
        </div>
      </div>
    </aside>
  );
};
