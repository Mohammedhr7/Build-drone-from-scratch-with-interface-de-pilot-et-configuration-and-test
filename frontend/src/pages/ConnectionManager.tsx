import React, { useState, useEffect } from 'react';
import { useGCS } from '../context/GCSContext';
import { 
  Unplug, 
  Wifi, 
  Usb, 
  Play, 
  RefreshCw, 
  Radio, 
  Activity, 
  CheckCircle, 
  XCircle,
  AlertCircle
} from 'lucide-react';

export const ConnectionManager: React.FC = () => {
  const { telemetry, switchTransport } = useGCS();
  const [activeTransport, setActiveTransport] = useState<string>(telemetry?.transport ?? 'sim');
  const [bleDevices, setBleDevices] = useState<any[]>([]);
  const [serialPorts, setSerialPorts] = useState<any[]>([]);
  const [isScanningBle, setIsScanningBle] = useState<boolean>(false);
  const [isScanningSerial, setIsScanningSerial] = useState<boolean>(false);
  const [selectedBle, setSelectedBle] = useState<string>('');
  const [selectedPort, setSelectedPort] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const metrics = telemetry?.metrics;

  const handleScanBle = async () => {
    setIsScanningBle(true);
    setStatusMsg('Scanning BLE devices for SpeedyBee F405 AIO...');
    try {
      const res = await fetch('/api/connection/scan/ble', { method: 'POST' });
      const data = await res.json();
      const allDevices = data.devices || [];
      const speedybeeDevices = allDevices.filter((device: any) => device.is_speedybee);
      const listToShow = speedybeeDevices.length > 0 ? speedybeeDevices : allDevices;
      setBleDevices(listToShow);
      if (speedybeeDevices.length > 0) {
        setSelectedBle(speedybeeDevices[0].address);
        setStatusMsg(`Found ${speedybeeDevices[0].name} [${speedybeeDevices[0].address}]. Click Connect BLE Drone.`);
      } else if (allDevices.length > 0) {
        setSelectedBle(allDevices[0].address);
        setStatusMsg(`SpeedyBee not advertising (replug USB/battery to wake its 60s BLE sleep, or disconnect phone app). Showing ${allDevices.length} nearby BLE devices.`);
      } else {
        setSelectedBle('');
        setStatusMsg('No BLE devices detected. Check Windows Bluetooth is ON and power the SpeedyBee FC.');
      }
    } catch (e) {
      console.error(e);
      setStatusMsg('BLE scan failed. Check that the backend server is running.');
    } finally {
      setIsScanningBle(false);
    }
  };

  const handleScanSerial = async () => {
    setIsScanningSerial(true);
    try {
      const res = await fetch('/api/connection/scan/serial', { method: 'POST' });
      const data = await res.json();
      setSerialPorts(data.ports || []);
      if (data.ports?.length > 0) {
        setSelectedPort(data.ports[0].port);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsScanningSerial(false);
    }
  };

  const handleActivateTransport = async (type: string, target?: string) => {
    setStatusMsg(`Connecting via ${type.toUpperCase()}...`);
    const success = await switchTransport(type, target);
    if (success) {
      setActiveTransport(type);
      setStatusMsg(`Connected successfully via ${type.toUpperCase()}`);
    } else {
      setStatusMsg(`Connection failed for ${type.toUpperCase()}`);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">COMMUNICATION & TRANSPORT MANAGER</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-sky-500/20 text-sky-400 border border-sky-500/40">
              MULTI-ADAPTER GATEWAY
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Pluggable transport abstraction supporting Simulation, USB-C Serial, and Bluetooth Low Energy (BLE).
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs font-mono">
          <span className="text-gray-400">ACTIVE:</span>
          <span className="px-3 py-1 rounded bg-orange-500/20 text-orange-400 border border-orange-500/30 font-bold uppercase">
            {telemetry?.transport ?? 'sim'}
          </span>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-sky-500/15 border border-sky-500 text-sky-300 px-4 py-2 rounded text-xs flex justify-between items-center">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="text-sky-400 font-bold">×</button>
        </div>
      )}

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="gcs-panel p-3 rounded-lg text-center font-mono">
          <div className="text-[10px] text-gray-500 uppercase">Packets Sent</div>
          <div className="text-lg font-bold text-white mt-0.5">{metrics?.packets_sent ?? 0}</div>
        </div>
        <div className="gcs-panel p-3 rounded-lg text-center font-mono">
          <div className="text-[10px] text-gray-500 uppercase">Packets Received</div>
          <div className="text-lg font-bold text-white mt-0.5">{metrics?.packets_received ?? 0}</div>
        </div>
        <div className="gcs-panel p-3 rounded-lg text-center font-mono">
          <div className="text-[10px] text-gray-500 uppercase">CRC / Framing Errors</div>
          <div className="text-lg font-bold text-emerald-400 mt-0.5">{metrics?.crc_errors ?? 0}</div>
        </div>
        <div className="gcs-panel p-3 rounded-lg text-center font-mono">
          <div className="text-[10px] text-gray-500 uppercase">Round-Trip Latency</div>
          <div className="text-lg font-bold text-sky-400 mt-0.5">{metrics?.last_latency_ms?.toFixed(1) ?? '0.0'} ms</div>
        </div>
        <div className="gcs-panel p-3 rounded-lg text-center font-mono">
          <div className="text-[10px] text-gray-500 uppercase">Gateway Uptime</div>
          <div className="text-lg font-bold text-purple-400 mt-0.5">{metrics?.uptime_seconds?.toFixed(0) ?? '0'} s</div>
        </div>
      </div>

      {/* 3 Transports Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* 1. Simulation Transport */}
        <div className={`gcs-panel p-5 rounded-lg space-y-4 flex flex-col justify-between border ${
          telemetry?.transport === 'sim' ? 'border-orange-500/60 shadow-lg shadow-orange-500/10' : 'border-[#1f293d]'
        }`}>
          <div>
            <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
              <div className="flex items-center space-x-2">
                <Play className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold tracking-wider text-white">SIMULATION TRANSPORT</span>
              </div>
              {telemetry?.transport === 'sim' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold">
                  ACTIVE
                </span>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-3 leading-relaxed">
              Software-simulated Betaflight FC answering MSP v1 packets, updating kinematics, battery discharge, and attitude dynamics without requiring physical hardware.
            </p>
          </div>

          <button
            onClick={() => handleActivateTransport('sim')}
            className="w-full py-2 bg-[#172235] hover:bg-[#202f48] text-white font-bold text-xs rounded border border-[#2b3c5c] transition-all"
          >
            Activate Simulation Mode
          </button>
        </div>

        {/* 2. USB Serial Transport */}
        <div className={`gcs-panel p-5 rounded-lg space-y-4 flex flex-col justify-between border ${
          telemetry?.transport === 'serial' ? 'border-orange-500/60 shadow-lg shadow-orange-500/10' : 'border-[#1f293d]'
        }`}>
          <div>
            <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
              <div className="flex items-center space-x-2">
                <Usb className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-bold tracking-wider text-white">USB SERIAL (VCP)</span>
              </div>
              {telemetry?.transport === 'serial' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold">
                  ACTIVE
                </span>
              )}
            </div>

            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-gray-400 text-[10px] font-mono">AVAILABLE COM PORTS</span>
                <button
                  onClick={handleScanSerial}
                  disabled={isScanningSerial}
                  className="text-sky-400 hover:text-sky-300 text-[10px] flex items-center space-x-1"
                >
                  <RefreshCw className={`w-3 h-3 ${isScanningSerial ? 'animate-spin' : ''}`} />
                  <span>Scan</span>
                </button>
              </div>

              <select
                value={selectedPort}
                onChange={(e) => setSelectedPort(e.target.value)}
                className="w-full bg-[#121c2e] border border-[#233554] rounded px-3 py-1.5 text-white font-mono"
              >
                {serialPorts.length === 0 ? (
                  <option value="">No COM Ports Detected</option>
                ) : (
                  serialPorts.map((p) => (
                    <option key={p.port} value={p.port}>
                      {p.port} - {p.description} {p.is_stm32 ? '(STM32)' : ''}
                    </option>
                  ))
                )}
              </select>
              <div className="text-[9px] text-gray-500">Baudrate: 115200 (Betaflight MSP Standard)</div>
            </div>
          </div>

          <button
            onClick={() => handleActivateTransport('serial', selectedPort)}
            disabled={!selectedPort}
            className="w-full py-2 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 text-white font-bold text-xs rounded transition-all disabled:opacity-50"
          >
            Connect USB Serial
          </button>
        </div>

        {/* 3. Bluetooth Low Energy (BLE) */}
        <div className={`gcs-panel p-5 rounded-lg space-y-4 flex flex-col justify-between border ${
          telemetry?.transport === 'ble' ? 'border-orange-500/60 shadow-lg shadow-orange-500/10' : 'border-[#1f293d]'
        }`}>
          <div>
            <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
              <div className="flex items-center space-x-2">
                <Wifi className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold tracking-wider text-white">BLE WIRELESS GATEWAY</span>
              </div>
              {telemetry?.transport === 'ble' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold">
                  ACTIVE
                </span>
              )}
            </div>

            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-gray-400 text-[10px] font-mono">SCANNED BLE DEVICES</span>
                <button
                  onClick={handleScanBle}
                  disabled={isScanningBle}
                  className="text-emerald-400 hover:text-emerald-300 text-[10px] flex items-center space-x-1"
                >
                  <RefreshCw className={`w-3 h-3 ${isScanningBle ? 'animate-spin' : ''}`} />
                  <span>Scan (Bleak)</span>
                </button>
              </div>

              <select
                value={selectedBle}
                onChange={(e) => setSelectedBle(e.target.value)}
                className="w-full bg-[#121c2e] border border-[#233554] rounded px-3 py-1.5 text-white font-mono text-[11px]"
              >
                {bleDevices.length === 0 ? (
                  <option value="">No BLE Devices Found</option>
                ) : (
                  bleDevices.map((d) => (
                    <option key={d.address} value={d.address}>
                      {d.name} [{d.address}] {d.rssi}dBm
                    </option>
                  ))
                )}
              </select>
              <div className="text-[9px] text-gray-500">SpeedyBee Telink BLE UART Bridge (GATT)</div>
            </div>
          </div>

          <button
            onClick={() => handleActivateTransport('ble', selectedBle)}
            disabled={!selectedBle}
            className="w-full py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 text-white font-bold text-xs rounded transition-all disabled:opacity-50"
          >
            Connect BLE Drone
          </button>
        </div>
      </div>
      <div className="gcs-panel rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-xs leading-relaxed text-gray-300">
        <strong className="text-amber-300">Camera link is separate:</strong> BLE connects FIREYE to the SpeedyBee flight controller for FC communication. ESP32-CAM video uses Wi-Fi; configure its stream URL in Camera Monitoring after the camera joins a network reachable by this computer.
      </div>
    </div>
  );
};
