import React from 'react';
import { GCSProvider, useGCS } from './context/GCSContext';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';

import { Overview } from './pages/Overview';
import { PilotStation } from './pages/PilotStation';
import { LiveTelemetry } from './pages/LiveTelemetry';
import { BetaflightConfig } from './pages/BetaflightConfig';
import { ConfigAssistant } from './pages/ConfigAssistant';
import { MotorDiagnostics } from './pages/MotorDiagnostics';
import { CameraMonitoring } from './pages/CameraMonitoring';
import { AIFireDetection } from './pages/AIFireDetection';
import { DetectionHistory } from './pages/DetectionHistory';
import { FlightLogs } from './pages/FlightLogs';
import { HardwareInfo } from './pages/HardwareInfo';
import { ConnectionManager } from './pages/ConnectionManager';
import { SystemDiagnostics } from './pages/SystemDiagnostics';
import { Settings } from './pages/Settings';

const MainContent: React.FC = () => {
  const { activePage } = useGCS();

  const renderPage = () => {
    switch (activePage) {
      case 'overview':
        return <Overview />;
      case 'pilot':
        return <PilotStation />;
      case 'telemetry':
        return <LiveTelemetry />;
      case 'bf_config':
        return <BetaflightConfig />;
      case 'config_assistant':
        return <ConfigAssistant />;
      case 'motors':
        return <MotorDiagnostics />;
      case 'camera':
        return <CameraMonitoring />;
      case 'ai_detection':
        return <AIFireDetection />;
      case 'detection_history':
        return <DetectionHistory />;
      case 'flight_logs':
        return <FlightLogs />;
      case 'hardware_info':
        return <HardwareInfo />;
      case 'connections':
        return <ConnectionManager />;
      case 'diagnostics':
        return <SystemDiagnostics />;
      case 'settings':
        return <Settings />;
      default:
        return <Overview />;
    }
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#080c14] gcs-grid-bg">
      {renderPage()}
    </main>
  );
};

export const App: React.FC = () => {
  return (
    <GCSProvider>
      <div className="flex flex-col h-screen w-screen bg-[#080c14] text-slate-100 overflow-hidden font-sans">
        <Header />
        <div className="flex flex-1 overflow-hidden">
          <Sidebar />
          <MainContent />
        </div>
      </div>
    </GCSProvider>
  );
};

export default App;
