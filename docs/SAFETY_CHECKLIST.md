# FIREYE V2 — Safety Protocols & Checklist

## 1. Zero Automatic Modification Rule
- The Ground Control Station will **NEVER** automatically modify or write parameters to the flight controller.
- All configuration changes must be staged in the Configuration Assistant, reviewed with risk assessments, previewed via a before/after diff table, and explicitly approved by the pilot.
- An automatic backup is stored locally before any change is committed.

---

## 2. Motor Maintenance Safety Protocol

Before initiating any motor diagnostics or spin test:
- [ ] **Propellers Physically Removed**: All 4 propellers must be detached from motor shafts.
- [ ] **Frame Mechanically Secured**: The drone chassis must be immobilized on a stable workbench.
- [ ] **Single Motor at a Time**: The system only permits spinning one motor at a time (M1, M2, M3, or M4).
- [ ] **Hard Throttle Limit**: Throttle output is hardware/software capped strictly at **15%** (1150 µs).
- [ ] **Watchdog Timer**: Test duration automatically terminates after a maximum of **3.0 seconds**.
- [ ] **Emergency All-Stop**: The red ALL-STOP button immediately zeroes all motor outputs if any anomaly is detected.

---

## 3. Autonomous Flight Reality Check

Betaflight is an acrobatic and racing flight controller firmware. It is **NOT** a full autonomous navigation stack like ArduPilot or PX4.

Unless certified external hardware and navigation sensors are physically installed and verified:
- **Autonomous Takeoff**: SIMULATED ONLY.
- **Altitude Hold**: SIMULATED ONLY.
- **Autonomous Landing**: SIMULATED ONLY.
- **Return to Home (RTH)**: REQUIRES DEDICATED GPS & COMPASS.
- **Waypoint Missions**: NOT SUPPORTED BY BETALIGHT.

Live flight control must always remain on certified 2.4GHz / 900MHz RC transmitters (ExpressLRS / Crossfire).
