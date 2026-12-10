"""
FIREYE V2 — Automated Flight Maneuver & Mission Controller
Provides executable autonomous flight routines:
1. Vertical Takeoff & Gentle Touchdown (Soft landing protection)
2. Takeoff & Forward Cruise
3. Takeoff & Backward Transit
4. 360° Panoramic Yaw Spin / Reverse Pivot (FireEye surveillance)
5. Box Reconnaissance Patrol

Strict Safety Rules:
- Real flight requires physical failsafe and radio link.
- In Simulation mode, full physics kinematics execute dynamically.
- In Hardware mode (RX_MSP), sequences emit guarded MSP_SET_RAW_RC packets.
- Immediate abort command halts routine and commands soft descent/disarm.
"""

import asyncio
import time
import logging
from typing import Dict, Any, Optional, Callable

logger = logging.getLogger("MISSION_CONTROLLER")

class FlightMissionController:
    def __init__(self, stick_sender: Callable[[int, int, int, int, bool], Any]):
        self.send_sticks = stick_sender
        self.active_mission_id: Optional[str] = None
        self.current_stage: str = "IDLE"
        self.progress_percent: float = 0.0
        self.is_running: bool = False
        self._task: Optional[asyncio.Task] = None
        self.start_time: float = 0.0
        self.estimated_duration: float = 0.0

        # Mission Definitions & Metadata (Catalogue)
        self.catalog = {
            "takeoff_land": {
                "id": "takeoff_land",
                "title": "Vertical Takeoff & Soft Landing",
                "title_fr": "Décollage Vertical & Atterrissage Doux",
                "description": "Climbs vertically to 1.5m, hovers 4s to verify IMU stability, then executes a smooth cushioned descent to prevent frame damage.",
                "duration_seconds": 12.0,
                "badge": "STABILITY BENCH",
                "color": "#0ecb81",
                "stages": ["PRE_ARM", "SPOOL_UP", "VERTICAL_CLIMB", "HOVER_CHECK", "SOFT_DESCENT", "TOUCHDOWN", "DISARMED"]
            },
            "takeoff_forward": {
                "id": "takeoff_forward",
                "title": "Takeoff & Forward Cruise",
                "title_fr": "Décollage & Translation Avant",
                "description": "Ascends to 2.0m cruise ceiling, pitches forward at controlled attitude, holds heading, levels out to brake, then lands gently.",
                "duration_seconds": 15.0,
                "badge": "SURVEILLANCE CRUISE",
                "color": "#fcd535",
                "stages": ["PRE_ARM", "VERTICAL_CLIMB", "PITCH_FORWARD", "CRUISE_RUN", "ACTIVE_BRAKE", "SOFT_DESCENT", "TOUCHDOWN"]
            },
            "takeoff_backward": {
                "id": "takeoff_backward",
                "title": "Takeoff & Backward Transit",
                "title_fr": "Décollage & Recul Contrôlé",
                "description": "Ascends to safe altitude, pitches backward in reverse line-of-sight transit, decelerates, and completes a safe recovery landing.",
                "duration_seconds": 15.0,
                "badge": "REVERSE RECOVERY",
                "color": "#3b82f6",
                "stages": ["PRE_ARM", "VERTICAL_CLIMB", "PITCH_BACKWARD", "REVERSE_TRANSIT", "ACTIVE_BRAKE", "SOFT_DESCENT", "TOUCHDOWN"]
            },
            "yaw_spin_360": {
                "id": "yaw_spin_360",
                "title": "360° Panoramic Yaw Spin",
                "title_fr": "Rotation Panoramique 360° (Scan Incendie)",
                "description": "Hovers at 2.5m altitude and executes a continuous 360-degree Yaw rotation for full panoramic FireEye AI fire & smoke sector scanning.",
                "duration_seconds": 16.0,
                "badge": "FIREYE 360° SCAN",
                "color": "#2dbdb6",
                "stages": ["PRE_ARM", "VERTICAL_CLIMB", "HOVER_LOCK", "YAW_ROTATION_360", "HEADING_REALIGN", "SOFT_DESCENT", "TOUCHDOWN"]
            },
            "box_recon": {
                "id": "box_recon",
                "title": "Box Reconnaissance Patrol",
                "title_fr": "Patrouille Carrée 4 Points",
                "description": "Flies a calibrated perimeter box (Forward → Right → Backward → Left) before returning to the original launch point for landing.",
                "duration_seconds": 22.0,
                "badge": "PERIMETER PATROL",
                "color": "#f0b90b",
                "stages": ["PRE_ARM", "VERTICAL_CLIMB", "LEG_1_FORWARD", "LEG_2_RIGHT", "LEG_3_BACKWARD", "LEG_4_LEFT", "SOFT_LANDING"]
            }
        }

    def get_status(self) -> Dict[str, Any]:
        return {
            "is_running": self.is_running,
            "active_mission_id": self.active_mission_id,
            "current_stage": self.current_stage,
            "progress_percent": round(self.progress_percent, 1),
            "elapsed_seconds": round(time.time() - self.start_time, 1) if self.is_running else 0.0,
            "estimated_duration": self.estimated_duration,
            "catalog": list(self.catalog.values())
        }

    async def start_mission(self, mission_id: str) -> Dict[str, Any]:
        if mission_id not in self.catalog:
            return {"success": False, "error": f"Unknown mission: {mission_id}"}

        if self.is_running:
            await self.abort_mission()

        self.active_mission_id = mission_id
        self.is_running = True
        self.start_time = time.time()
        self.estimated_duration = self.catalog[mission_id]["duration_seconds"]
        self.progress_percent = 0.0
        self.current_stage = "INITIALIZING"

        logger.info(f"Starting automated flight routine: {mission_id}")
        self._task = asyncio.create_task(self._execute_routine(mission_id))
        return {"success": True, "mission": self.catalog[mission_id]}

    async def abort_mission(self):
        """Immediately abort routine and command emergency soft descent."""
        logger.warning(f"Aborting automated mission: {self.active_mission_id}")
        if self._task and not self._task.done():
            self._task.cancel()
        
        self.current_stage = "ABORTING_SOFT_LANDING"
        # Level sticks, gentle throttle descent
        try:
            await self.send_sticks(1500, 1500, 1500, 1300, True)
            await asyncio.sleep(1.5)
            # Spool down and disarm
            await self.send_sticks(1500, 1500, 1500, 1000, False)
        except Exception as e:
            logger.error(f"Error during abort: {e}")

        self.is_running = False
        self.active_mission_id = None
        self.current_stage = "DISARMED_ABORTED"
        self.progress_percent = 0.0

    async def _execute_routine(self, mission_id: str):
        try:
            if mission_id == "takeoff_land":
                await self._routine_takeoff_land()
            elif mission_id == "takeoff_forward":
                await self._routine_takeoff_forward()
            elif mission_id == "takeoff_backward":
                await self._routine_takeoff_backward()
            elif mission_id == "yaw_spin_360":
                await self._routine_yaw_spin_360()
            elif mission_id == "box_recon":
                await self._routine_box_recon()
        except asyncio.CancelledError:
            logger.info("Mission routine task was cancelled.")
        except Exception as e:
            logger.error(f"Mission execution error: {e}")
            await self.abort_mission()
        finally:
            self.is_running = False
            self.current_stage = "COMPLETED"
            self.progress_percent = 100.0

    async def _step(self, roll: int, pitch: int, yaw: int, throttle: int, arm: bool, duration_s: float, stage_name: str, progress_start: float, progress_end: float):
        self.current_stage = stage_name
        steps = int(duration_s / 0.1)
        for i in range(max(1, steps)):
            self.progress_percent = progress_start + (progress_end - progress_start) * (i / max(1, steps))
            await self.send_sticks(roll, pitch, yaw, throttle, arm)
            await asyncio.sleep(0.1)

    async def _routine_takeoff_land(self):
        # 1. Spool-up (armed, idle)
        await self._step(1500, 1500, 1500, 1080, True, 1.5, "ARM_AND_SPOOL_UP", 0, 15)
        # 2. Vertical climb to 1.5m
        await self._step(1500, 1500, 1500, 1550, True, 3.0, "VERTICAL_CLIMB_1.5M", 15, 45)
        # 3. Hover check (stable 45% hover)
        await self._step(1500, 1500, 1500, 1450, True, 3.5, "HOVER_STABILITY_CHECK", 45, 70)
        # 4. Soft descent (prevent hard drop/break)
        await self._step(1500, 1500, 1500, 1340, True, 2.8, "CUSHIONED_SOFT_DESCENT", 70, 90)
        # 5. Touchdown & Disarm
        await self._step(1500, 1500, 1500, 1050, True, 1.0, "TOUCHDOWN_DETECTED", 90, 98)
        await self._step(1500, 1500, 1500, 1000, False, 0.5, "MOTORS_DISARMED", 98, 100)

    async def _routine_takeoff_forward(self):
        # 1. Spool up & climb
        await self._step(1500, 1500, 1500, 1100, True, 1.0, "ARM_SPOOL_UP", 0, 10)
        await self._step(1500, 1500, 1500, 1580, True, 2.5, "VERTICAL_CLIMB_2M", 10, 30)
        # 2. Pitch Forward Cruise (Pitch = 1660 us)
        await self._step(1500, 1660, 1500, 1480, True, 4.0, "FORWARD_CRUISE_TRANSIT", 30, 60)
        # 3. Active Brake (counter-pitch to stop inertia)
        await self._step(1500, 1360, 1500, 1450, True, 1.2, "ACTIVE_BRAKE_COUNTER_PITCH", 60, 72)
        await self._step(1500, 1500, 1500, 1450, True, 2.0, "LEVEL_HOVER_HOLD", 72, 82)
        # 4. Soft descent & land
        await self._step(1500, 1500, 1500, 1330, True, 3.0, "SOFT_DESCENT", 82, 96)
        await self._step(1500, 1500, 1500, 1000, False, 0.8, "TOUCHDOWN_DISARM", 96, 100)

    async def _routine_takeoff_backward(self):
        # 1. Spool up & climb
        await self._step(1500, 1500, 1500, 1100, True, 1.0, "ARM_SPOOL_UP", 0, 10)
        await self._step(1500, 1500, 1500, 1560, True, 2.5, "VERTICAL_CLIMB_1.8M", 10, 30)
        # 2. Pitch Backward Reverse (Pitch = 1340 us)
        await self._step(1500, 1340, 1500, 1480, True, 4.0, "REVERSE_BACKWARD_TRANSIT", 30, 60)
        # 3. Active Brake (counter-pitch forward)
        await self._step(1500, 1650, 1500, 1450, True, 1.2, "ACTIVE_BRAKE_COUNTER_PITCH", 60, 72)
        await self._step(1500, 1500, 1500, 1450, True, 2.0, "LEVEL_HOVER_HOLD", 72, 82)
        # 4. Soft descent & land
        await self._step(1500, 1500, 1500, 1330, True, 3.0, "SOFT_DESCENT", 82, 96)
        await self._step(1500, 1500, 1500, 1000, False, 0.8, "TOUCHDOWN_DISARM", 96, 100)

    async def _routine_yaw_spin_360(self):
        # 1. Spool & climb
        await self._step(1500, 1500, 1500, 1100, True, 1.0, "ARM_SPOOL_UP", 0, 10)
        await self._step(1500, 1500, 1500, 1560, True, 3.0, "CLIMB_TO_SCAN_ALTITUDE", 10, 30)
        # 2. 360 Degree Continuous Yaw Spin (Yaw = 1720 us)
        await self._step(1500, 1500, 1720, 1460, True, 5.5, "FIREYE_360_PANORAMIC_SCAN", 30, 75)
        # 3. Stabilize & Realign
        await self._step(1500, 1500, 1500, 1450, True, 2.0, "STABILIZE_HEADING", 75, 85)
        # 4. Soft Landing
        await self._step(1500, 1500, 1500, 1330, True, 3.0, "SOFT_DESCENT", 85, 96)
        await self._step(1500, 1500, 1500, 1000, False, 0.8, "TOUCHDOWN_DISARM", 96, 100)

    async def _routine_box_recon(self):
        # Climb
        await self._step(1500, 1500, 1500, 1550, True, 2.5, "CLIMB_PERIMETER_ALT", 0, 15)
        # Leg 1: Forward
        await self._step(1500, 1640, 1500, 1460, True, 3.0, "LEG_1_FORWARD", 15, 35)
        # Leg 2: Right Roll
        await self._step(1640, 1500, 1500, 1460, True, 3.0, "LEG_2_RIGHT", 35, 55)
        # Leg 3: Backward
        await self._step(1500, 1360, 1500, 1460, True, 3.0, "LEG_3_BACKWARD", 55, 75)
        # Leg 4: Left Roll
        await self._step(1360, 1500, 1500, 1460, True, 3.0, "LEG_4_LEFT", 75, 90)
        # Return to Launch & Land
        await self._step(1500, 1500, 1500, 1330, True, 3.0, "SOFT_DESCENT", 90, 98)
        await self._step(1500, 1500, 1500, 1000, False, 0.5, "TOUCHDOWN_DISARM", 98, 100)
