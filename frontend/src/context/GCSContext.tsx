import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { TelemetryData, AIEvent, VideoStatus, AIStatus, PageId } from '../types';

interface GCSContextType {
  telemetry: TelemetryData | null;
  latestAIEvent: AIEvent | null;
  aiEvents: AIEvent[];
  videoStatus: VideoStatus | null;
  aiStatus: AIStatus | null;
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  sendStickInputs: (roll: number, pitch: number, yaw: number, throttle: number, arm: boolean, flightMode?: string) => Promise<any>;
  switchTransport: (transport: string, target?: string) => Promise<boolean>;
  emergencyStopMotors: () => Promise<void>;
  refreshVideoStatus: () => Promise<void>;
  refreshAIStatus: () => Promise<void>;
}

const GCSContext = createContext<GCSContextType | null>(null);

export const GCSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [latestAIEvent, setLatestAIEvent] = useState<AIEvent | null>(null);
  const [aiEvents, setAiEvents] = useState<AIEvent[]>([]);
  const [videoStatus, setVideoStatus] = useState<VideoStatus | null>(null);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [activePage, setActivePage] = useState<PageId>('overview');

  const telemetryWsRef = useRef<WebSocket | null>(null);
  const aiWsRef = useRef<WebSocket | null>(null);

  // Poll initial REST states
  const refreshVideoStatus = async () => {
    try {
      const res = await fetch('/api/video/status');
      if (res.ok) setVideoStatus(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  const refreshAIStatus = async () => {
    try {
      const res = await fetch('/api/ai/status');
      if (res.ok) setAiStatus(await res.json());
      const evRes = await fetch('/api/ai/events');
      if (evRes.ok) {
        const data = await evRes.json();
        setAiEvents(data.events || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Connect WebSockets
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;

    // Telemetry WebSocket
    const connectTelemetry = () => {
      const ws = new WebSocket(`${protocol}//${host}/ws/telemetry`);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setTelemetry(data);
        } catch (err) {
          console.error("Telemetry parse error", err);
        }
      };
      ws.onclose = () => {
        setTimeout(connectTelemetry, 2000);
      };
      telemetryWsRef.current = ws;
    };

    // AI Events WebSocket
    const connectAI = () => {
      const ws = new WebSocket(`${protocol}//${host}/ws/ai_events`);
      ws.onmessage = (event) => {
        try {
          const ev: AIEvent = JSON.parse(event.data);
          setLatestAIEvent(ev);
          setAiEvents((prev) => [ev, ...prev.slice(0, 199)]);
        } catch (err) {
          console.error("AI Event parse error", err);
        }
      };
      ws.onclose = () => {
        setTimeout(connectAI, 2000);
      };
      aiWsRef.current = ws;
    };

    connectTelemetry();
    connectAI();
    refreshVideoStatus();
    refreshAIStatus();

    const interval = setInterval(() => {
      refreshVideoStatus();
      refreshAIStatus();
    }, 4000);

    return () => {
      clearInterval(interval);
      telemetryWsRef.current?.close();
      aiWsRef.current?.close();
    };
  }, []);

  const sendStickInputs = async (roll: number, pitch: number, yaw: number, throttle: number, arm: boolean, flightMode: string = 'ANGLE') => {
    try {
      const res = await fetch('/api/pilot/sticks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roll, pitch, yaw, throttle, arm, flight_mode: flightMode })
      });
      return await res.json();
    } catch (e) {
      console.error(e);
      return { status: 'error' };
    }
  };

  const switchTransport = async (transport: string, target?: string) => {
    try {
      const res = await fetch('/api/connection/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transport, target })
      });
      const data = await res.json();
      return data.success;
    } catch (e) {
      console.error(e);
      return false;
    }
  };

  const emergencyStopMotors = async () => {
    try {
      await fetch('/api/motors/emergency_stop', { method: 'POST' });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <GCSContext.Provider
      value={{
        telemetry,
        latestAIEvent,
        aiEvents,
        videoStatus,
        aiStatus,
        activePage,
        setActivePage,
        sendStickInputs,
        switchTransport,
        emergencyStopMotors,
        refreshVideoStatus,
        refreshAIStatus,
      }}
    >
      {children}
    </GCSContext.Provider>
  );
};

export const useGCS = () => {
  const ctx = useContext(GCSContext);
  if (!ctx) throw new Error("useGCS must be used within GCSProvider");
  return ctx;
};
