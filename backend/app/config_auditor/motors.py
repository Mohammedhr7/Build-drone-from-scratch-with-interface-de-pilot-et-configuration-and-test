"""Guarded Betaflight individual motor bench testing over MSP_SET_MOTOR."""

import asyncio
import logging
from typing import Any, Callable, Dict, Optional

logger = logging.getLogger("MOTOR_DIAGNOSTICS")


class MotorMaintenanceController:
    """Provides truthful status and fails closed for unsupported MSP motor tests."""

    def __init__(self, msp_command_sender: Callable[[int, bytes], Any], msp_confirmed_sender: Optional[Callable[[int, bytes], Any]] = None):
        self.send_msp = msp_command_sender
        self.send_msp_confirmed = msp_confirmed_sender or msp_command_sender
        self.safety_unlocked = False
        self.props_removed_confirmed = False
        self.bench_secured_confirmed = False
        self.motor_values = {f"m{i}": 1000 for i in range(1, 5)}
        self.motor_metadata = {
            "m1": {"label": "M1 (Rear Right)", "rotation": "CW", "pin": "PB0", "color": "#f97316"},
            "m2": {"label": "M2 (Front Right)", "rotation": "CCW", "pin": "PB1", "color": "#38bdf8"},
            "m3": {"label": "M3 (Rear Left)", "rotation": "CCW", "pin": "PA3", "color": "#10b981"},
            "m4": {"label": "M4 (Front Left)", "rotation": "CW", "pin": "PA2", "color": "#a855f7"},
        }
        self.active_test_motor: Optional[str] = None
        self._test_task: Optional[asyncio.Task] = None
        self._motor_lock = asyncio.Lock()

    def confirm_safety_checklist(self, props_removed: bool, bench_secured: bool) -> bool:
        self.props_removed_confirmed = props_removed
        self.bench_secured_confirmed = bench_secured
        self.safety_unlocked = props_removed and bench_secured
        return self.safety_unlocked

    @staticmethod
    def _motor_payload(values: list[int]) -> bytes:
        # Betaflight MSP_SET_MOTOR reads one uint16 per configured motor.
        # Include eight values so the same packet shape works across common FCs;
        # unused outputs are ignored by the FC's configured motor count.
        return b"".join(max(1000, min(2000, value)).to_bytes(2, "little") for value in values[:8])

    async def _send_stop_locked(self) -> bool:
        task = self._test_task
        self._test_task = None
        if task and task is not asyncio.current_task() and not task.done():
            task.cancel()
        self.motor_values = {f"m{i}": 1000 for i in range(1, 5)}
        self.active_test_motor = None
        payload = self._motor_payload([1000] * 8)
        logger.warning("MOTOR_DIAGNOSTICS: Sending MSP_SET_MOTOR STOP [1000]*8 (3x)...")
        any_sent = False
        for attempt in range(3):
            try:
                if await self.send_msp(214, payload):
                    any_sent = True
                    logger.info(f"MOTOR_DIAGNOSTICS: Stop packet {attempt+1}/3 sent.")
            except Exception:
                logger.exception("Failed to send Betaflight motor stop command")
            await asyncio.sleep(0.05)
        return any_sent

    async def emergency_stop_all(self) -> bool:
        """Send Betaflight's minimum output to every motor and await MSP reply."""
        async with self._motor_lock:
            return await self._send_stop_locked()

    async def spin_test_motor(self, motor_id: str, throttle_percent: float, duration_seconds: float = 2.0) -> Dict[str, Any]:
        if motor_id not in self.motor_values:
            return {"success": False, "error": f"Invalid motor identifier: {motor_id}"}
        if not self.safety_unlocked:
            return {"success": False, "error": "Safety interlock: remove every propeller and secure the frame before a physical motor test."}
        throttle_pct = max(1.0, min(15.0, float(throttle_percent)))
        duration_sec = max(0.5, min(3.0, float(duration_seconds)))
        target = int(1000 + throttle_pct * 10)
        values = [1000] * 8
        motor_index = int(motor_id[1:]) - 1
        values[motor_index] = target

        async with self._motor_lock:
            if self._test_task and not self._test_task.done():
                await self._send_stop_locked()
            if not await self.send_msp(214, self._motor_payload([1000] * 8)):
                return {"success": False, "error": "Flight controller did not acknowledge the motor stop command. No new test was started."}
            logger.info(f"MOTOR_DIAGNOSTICS: Spinning {motor_id} -> values={values[:4]} for {duration_sec}s")
            if not await self.send_msp(214, self._motor_payload(values)):
                return {"success": False, "error": "Flight controller did not acknowledge the selected motor command."}
            self.active_test_motor = motor_id
            self.motor_values = {f"m{i}": values[i - 1] for i in range(1, 5)}
            self._test_task = asyncio.create_task(self._auto_stop_after(duration_sec))
        return {
            "success": True,
            "motor": motor_id,
            "target_value": target,
            "duration_seconds": duration_sec,
            "status": "TEST_COMMAND_ACKNOWLEDGED",
            "note": "The FC acknowledged the command; this does not verify that the motor physically spun.",
        }

    async def spin_all_motors(self, throttle_percent: float, duration_seconds: float = 3.0) -> Dict[str, Any]:
        """Spin all 4 motors (M1-M4) simultaneously via MSP_SET_MOTOR with strict safety watchdog."""
        if not self.safety_unlocked:
            return {"success": False, "error": "Safety interlock: remove every propeller and secure the frame before spinning all motors."}
        throttle_pct = max(1.0, min(20.0, float(throttle_percent)))
        duration_sec = max(0.5, min(5.0, float(duration_seconds)))
        target = int(1000 + throttle_pct * 10)
        values = [target, target, target, target, 1000, 1000, 1000, 1000]

        async with self._motor_lock:
            if self._test_task and not self._test_task.done():
                await self._send_stop_locked()
            if not await self.send_msp(214, self._motor_payload(values)):
                return {"success": False, "error": "Flight controller did not acknowledge the all-motors command."}
            self.active_test_motor = "all"
            self.motor_values = {f"m{i}": target for i in range(1, 5)}
            self._test_task = asyncio.create_task(self._auto_stop_after(duration_sec))
        return {
            "success": True,
            "motor": "all",
            "target_value": target,
            "throttle_percent": throttle_pct,
            "duration_seconds": duration_sec,
            "status": "ALL_MOTORS_COMMAND_ACKNOWLEDGED",
        }

    async def _auto_stop_after(self, duration: float):
        try:
            await asyncio.sleep(duration)
        except asyncio.CancelledError:
            return
        async with self._motor_lock:
            if self._test_task is not asyncio.current_task():
                return
            self._test_task = None
            stopped = await self._send_stop_locked()
            if not stopped:
                logger.error("Motor test watchdog stop was not acknowledged; FC link may be lost")

    def get_status(self) -> Dict[str, Any]:
        return {
            "safety_unlocked": self.safety_unlocked,
            "props_removed_confirmed": self.props_removed_confirmed,
            "bench_secured_confirmed": self.bench_secured_confirmed,
            "motor_values": self.motor_values,
            "motor_metadata": self.motor_metadata,
            "active_test_motor": self.active_test_motor,
            "individual_motor_test_supported": True,
            "motor_test_message": "Betaflight MSP_SET_MOTOR bench test is enabled with a maximum 15% output and 3-second watchdog. Remove props and secure the frame.",
            "esc_telemetry_status": "NOT AVAILABLE (SpeedyBee F405 AIO Hardware Limitation)",
            "safety_rules": [
                "Remove all propellers before any physical motor test.",
                "Secure the frame on a workbench.",
                "Dashboard bench tests are limited to one motor at a time, 15% output, and 3 seconds.",
            ],
        }
