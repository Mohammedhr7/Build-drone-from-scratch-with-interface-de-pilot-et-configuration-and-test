from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, PageBreak,
    Table, TableStyle, Flowable, KeepTogether,
)


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'pdf' / 'FIREYE_V2_Project_Architecture_and_Technical_Guide.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)

INK = colors.HexColor('#14191F')
SLATE = colors.HexColor('#56616E')
MUTED = colors.HexColor('#7B8794')
LINE = colors.HexColor('#D8DEE5')
PAPER = colors.white
GOLD = colors.HexColor('#F0B90B')
GOLD_DARK = colors.HexColor('#7B5D00')
PALE = colors.HexColor('#FFF8D8')
BLUE = colors.HexColor('#EAF2FA')
GREEN = colors.HexColor('#EAF7F0')
RED = colors.HexColor('#FFF0F0')
DARK = colors.HexColor('#0B0E11')


class ReportDoc(BaseDocTemplate):
    def __init__(self, filename, **kwargs):
        super().__init__(filename, pagesize=A4, leftMargin=18*mm, rightMargin=18*mm,
                         topMargin=19*mm, bottomMargin=18*mm, **kwargs)
        frame = Frame(self.leftMargin, self.bottomMargin, self.width, self.height,
                      id='normal', leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        self.addPageTemplates([PageTemplate(id='main', frames=frame, onPage=self.decorate)])

    def decorate(self, canvas, doc):
        canvas.saveState()
        if doc.page == 1:
            canvas.setFillColor(DARK)
            canvas.rect(0, 0, A4[0], A4[1], stroke=0, fill=1)
            canvas.setFillColor(GOLD)
            canvas.rect(0, A4[1]-8*mm, A4[0], 8*mm, stroke=0, fill=1)
        else:
            canvas.setStrokeColor(LINE)
            canvas.setLineWidth(.5)
            canvas.line(doc.leftMargin, A4[1]-11*mm, A4[0]-doc.rightMargin, A4[1]-11*mm)
            canvas.setFillColor(SLATE)
            canvas.setFont('Helvetica', 7.5)
            canvas.drawString(doc.leftMargin, A4[1]-8.5*mm, 'FIREYE V2  |  PROJECT TECHNICAL GUIDE')
            canvas.drawRightString(A4[0]-doc.rightMargin, A4[1]-8.5*mm, 'PROJECT DOCUMENTATION  /  25 NOV 2026')
            canvas.line(doc.leftMargin, 12*mm, A4[0]-doc.rightMargin, 12*mm)
            canvas.setFont('Helvetica', 7.5)
            canvas.drawString(doc.leftMargin, 8*mm, 'Implementation details are distinguished from hardware claims and test evidence.')
            canvas.drawRightString(A4[0]-doc.rightMargin, 8*mm, f'{doc.page:02d} / 40')
        canvas.restoreState()


styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name='Kicker', fontName='Helvetica-Bold', fontSize=8, leading=10,
                          textColor=GOLD_DARK, spaceAfter=5, uppercase=True))
styles.add(ParagraphStyle(name='PageTitle', fontName='Helvetica-Bold', fontSize=21, leading=25,
                          textColor=INK, spaceAfter=5, keepWithNext=True))
styles.add(ParagraphStyle(name='Deck', fontName='Helvetica', fontSize=9.4, leading=13,
                          textColor=SLATE, spaceAfter=10, keepWithNext=True))
styles.add(ParagraphStyle(name='BodyX', fontName='Helvetica', fontSize=9.1, leading=13.3,
                          textColor=INK, spaceAfter=7))
styles.add(ParagraphStyle(name='SmallX', fontName='Helvetica', fontSize=7.5, leading=10,
                          textColor=SLATE, spaceAfter=4))
styles.add(ParagraphStyle(name='BulletX', fontName='Helvetica', fontSize=8.7, leading=12.3,
                          textColor=INK, leftIndent=0, spaceAfter=2))
styles.add(ParagraphStyle(name='CalloutX', fontName='Helvetica', fontSize=8.5, leading=12,
                          textColor=INK, spaceAfter=0))
styles.add(ParagraphStyle(name='TableHeadX', fontName='Helvetica-Bold', fontSize=7.5, leading=9,
                          textColor=colors.white))
styles.add(ParagraphStyle(name='TableCellX', fontName='Helvetica', fontSize=7.5, leading=10,
                          textColor=INK))
styles.add(ParagraphStyle(name='CoverTitle', fontName='Helvetica-Bold', fontSize=34, leading=39,
                          textColor=colors.white, alignment=TA_LEFT, spaceAfter=11))
styles.add(ParagraphStyle(name='CoverDeck', fontName='Helvetica', fontSize=14, leading=20,
                          textColor=colors.HexColor('#C6CBD1'), spaceAfter=16))
styles.add(ParagraphStyle(name='CoverLabel', fontName='Helvetica-Bold', fontSize=9, leading=12,
                          textColor=GOLD, spaceAfter=5))
styles.add(ParagraphStyle(name='CoverMeta', fontName='Helvetica', fontSize=9, leading=14,
                          textColor=colors.HexColor('#B6BDC5')))
styles.add(ParagraphStyle(name='DiagramText', fontName='Helvetica-Bold', fontSize=7.5,
                          leading=9, alignment=TA_CENTER, textColor=INK))
styles.add(ParagraphStyle(name='DiagramSub', fontName='Helvetica', fontSize=6.7,
                          leading=8, alignment=TA_CENTER, textColor=SLATE))


def para(text, style='BodyX'):
    return Paragraph(text, styles[style])


def bullets(items):
    data = []
    for item in items:
        data.append([CircleBullet(), para(item, 'BulletX')])
    t = Table(data, colWidths=[8, A4[0]-36*mm-8], hAlign='LEFT')
    t.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),0),
                           ('RIGHTPADDING',(0,0),(-1,-1),2),('TOPPADDING',(0,0),(-1,-1),0),
                           ('BOTTOMPADDING',(0,0),(-1,-1),2)]))
    return t


class CircleBullet(Flowable):
    def __init__(self):
        super().__init__()
        self.width = 7
        self.height = 12

    def draw(self):
        self.canv.setFillColor(GOLD_DARK)
        self.canv.circle(2.5, 7, 1.5, stroke=0, fill=1)


def callout(text, tone='gold'):
    bg, edge = {'gold': (PALE, GOLD), 'blue': (BLUE, colors.HexColor('#6A9AC5')),
                'green': (GREEN, colors.HexColor('#5BA47A')), 'red': (RED, colors.HexColor('#D87878'))}[tone]
    t = Table([[para(text, 'CalloutX')]], colWidths=[A4[0]-36*mm])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), bg), ('BOX', (0,0), (-1,-1), .6, edge),
        ('LINEBEFORE', (0,0), (0,-1), 3, edge), ('LEFTPADDING',(0,0),(-1,-1),10),
        ('RIGHTPADDING',(0,0),(-1,-1),10), ('TOPPADDING',(0,0),(-1,-1),8),
        ('BOTTOMPADDING',(0,0),(-1,-1),8),
    ]))
    return t


class FlowDiagram(Flowable):
    def __init__(self, rows, width=500, height=112):
        super().__init__()
        self.rows = rows
        self.width = width
        self.height = height

    def draw(self):
        c = self.canv
        n = max(len(row) for row in self.rows)
        gap = 11
        boxw = (self.width - gap*(n-1)) / n
        boxh = 35
        for ri, row in enumerate(self.rows):
            y = self.height - 30 - ri*47
            start = (self.width - (len(row)*boxw + (len(row)-1)*gap))/2
            for i, label in enumerate(row):
                x = start + i*(boxw+gap)
                c.setFillColor(colors.HexColor('#F4F6F8') if ri else colors.HexColor('#FFF7D2'))
                c.setStrokeColor(colors.HexColor('#C9D1D9'))
                c.roundRect(x, y, boxw, boxh, 5, stroke=1, fill=1)
                words = label.split('|')
                c.setFillColor(INK)
                c.setFont('Helvetica-Bold', 7.2)
                c.drawCentredString(x+boxw/2, y+21, words[0])
                if len(words)>1:
                    c.setFillColor(SLATE); c.setFont('Helvetica', 6.2)
                    c.drawCentredString(x+boxw/2, y+9, words[1])
                if i < len(row)-1:
                    c.setStrokeColor(GOLD_DARK); c.setLineWidth(1.2)
                    ax=x+boxw+1; ay=y+boxh/2
                    c.line(ax, ay, ax+gap-3, ay)
                    c.line(ax+gap-3, ay, ax+gap-6, ay+2.5)
                    c.line(ax+gap-3, ay, ax+gap-6, ay-2.5)


def make_table(headers, rows, widths=None):
    data = [[para(h, 'TableHeadX') for h in headers]]
    data += [[para(str(v), 'TableCellX') for v in row] for row in rows]
    t = Table(data, colWidths=widths, repeatRows=1, hAlign='LEFT')
    t.setStyle(TableStyle([
        ('BACKGROUND',(0,0),(-1,0),INK), ('TEXTCOLOR',(0,0),(-1,0),colors.white),
        ('GRID',(0,0),(-1,-1),.35,LINE), ('VALIGN',(0,0),(-1,-1),'TOP'),
        ('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white, colors.HexColor('#F6F8FA')]),
        ('LEFTPADDING',(0,0),(-1,-1),6), ('RIGHTPADDING',(0,0),(-1,-1),6),
        ('TOPPADDING',(0,0),(-1,-1),5), ('BOTTOMPADDING',(0,0),(-1,-1),5),
    ]))
    return t


PAGES = [
('PROJECT GUIDE', 'FIREYE V2', 'Drone ground control, telemetry, Betaflight education, and computer vision', [
 'A detailed project guide from hardware fundamentals through the software architecture and control concepts.',
 'This report explains the implementation in the current repository and separates what the code does from what still needs live hardware evidence.'
], ['Architecture and data flow','Flight controller hardware and sensor roles','Betaflight, MSP, PID, and configuration','Vision pipeline, safety boundaries, and unresolved work'], 'A practical engineering companion | Prepared 25 November 2026', None),
('SCOPE & EVIDENCE', 'What is implemented versus verified', 'Reading status labels without over-interpreting them', [
 'FIREYE V2 is a browser-based Ground Control Station for observing a Betaflight quadrotor and analyzing a separate video feed for fire and smoke. A Python service handles transports, MSP frames, telemetry, camera capture, and inference; a React dashboard presents the controls and observations. The design keeps video inference away from the onboard stabilization loop.',
 'The repository contains FastAPI routes, serial and BLE transport classes, an MSP encoder/parser, a simulator, OpenCV capture adapters, a YOLO inference worker, and a multi-page React interface. The local documentation records prior bench checks and example performance numbers.',
 'Those facts do not prove that a specific aircraft is currently connected, that the configured board revision matches the code assumptions, or that a camera/flight mission is ready for field use. The report uses three evidence categories: present in source, reported by project records, and requiring physical verification.'
], ['Implemented: source files, API routes, adapters, simulator, interface pages.','Reported: results written in docs/TEST_RESULTS.md; not rerun as part of this report.','Verify live: board revision, firmware target/version, sensor health, UART/BLE mapping, video path, battery calibration, and any motor output.'], 'The report is based on the repository snapshot and official references reviewed on 25 November 2026.', 'blue'),
('MISSION', 'The problem this project addresses', 'One desktop view for flight-system awareness and visual fire cues', [
 'An operator may need to inspect controller health, interpret motion and battery telemetry, check a camera feed, and review a suspected fire/smoke detection. These are different data types and have different timing and failure modes.',
 'FIREYE puts them in one web dashboard while attempting to isolate the camera and AI workload from the Betaflight communication path. It also aims to make configuration risks easier to understand by pairing parameter descriptions with a staged review workflow.'
], ['Observe: attitude, altitude estimate, battery, RC channels, motor commands, link statistics.','Analyze: live or recorded video with object boxes and event snapshots.','Assist: inspect configuration concepts and stage a proposed change for human review.','Do not infer autonomous navigation, GPS return, or obstacle avoidance from a dashboard button.'], None, None),
('SYSTEM MAP', 'Two pipelines, one interface', 'Flight telemetry and computer vision are separate services', [
 'The controller board supplies flight data through USB serial or BLE. The backend polls the Betaflight MSP interface and pushes decoded telemetry to the browser. Separately, a UVC camera, RTSP source, or test video supplies frames to OpenCV and the YOLO model.',
 'Both pipelines appear in the same dashboard, but an AI event does not control the aircraft in the current design. This separation reduces coupling; it does not by itself guarantee deterministic timing, fault containment, or a safety-certified system.'
], [], 'Flight-data path: SpeedyBee / Betaflight -> USB or BLE -> transport manager -> MSP -> FastAPI -> WebSocket -> React.\nVision path: camera or file -> OpenCV -> YOLO -> annotated MJPEG and AI-event WebSocket.', [['Flight controller|Betaflight + sensors','USB VCP / BLE|MSP byte link','Python backend|decode + REST/WS','React GCS|status + controls'],['Camera source|UVC / RTSP / file','OpenCV capture|frames + buffer','YOLO model|boxes + events','React GCS|video + history']]),
('PIPELINE BOUNDARIES', 'Why the separation matters', 'Different workloads have different timing and failure characteristics', [
 'Betaflight closes the stabilization loop onboard at a high rate. FIREYE requests telemetry at slower rates and should remain an observer for stabilization. Video decoding and neural-network inference can take tens of milliseconds per frame and may load the PC CPU or GPU.',
 'The camera stream is not carried through the flight controller BLE link. The analog FPV camera path usually goes through the onboard OSD and video transmitter; the GCS needs an independent capture input or network stream to see the frames. [1]'
], ['A stalled detector should not stall gyro sampling or motor mixing on the FC.','A lost telemetry link means the browser loses fresh measurements; it does not mean the drone has executed a safe landing.','An AI “fire” box is a perception result, not a validated fire alarm, geolocation, or flight command.'], 'Software isolation is an architectural choice. Physical wiring and operating procedures still determine safety.', 'gold'),
('AIRCRAFT HARDWARE', 'Target aircraft stack', 'The project is written around a SpeedyBee F405 AIO family board', [
 'The hardware profile identifies a SpeedyBee F405 AIO 40A Bluejay board with an STM32F405 controller, ICM-42688P IMU, SPA06-003 barometer, integrated four-in-one ESC, BLE, USB-C, and analog OSD. The manufacturer page lists 3S-6S input, four motor outputs, Bluejay ESC firmware, and no ESC telemetry pad. [1]',
 'AIO means the flight controller and ESC circuitry share one board. It shortens wiring and saves space, while making board revision, power layout, thermal limits, and repairability especially important.'
], ['Frame and propellers: provide mechanical structure and thrust.','LiPo pack: supplies high-current propulsion power.','FC: estimates attitude, runs Betaflight, and commands motor outputs.','ESCs: switch battery power to brushless motor phases.','Camera, VTX, and capture receiver: form a separate video chain.'], 'Confirm the exact board revision and firmware target from the physical board and live Betaflight identity before applying any profile.', 'blue'),
('FLIGHT CONTROLLER', 'STM32F405 and Betaflight', 'The onboard real-time computer', [
 'The STM32F405 is the microcontroller running Betaflight. It samples sensors, estimates orientation, compares measurements with pilot setpoints, executes the control law, mixes axis commands into four motor commands, and sends motor signals to the ESC.',
 'The FIREYE backend does not replace this loop. Its MSP polling loop asks for selected telemetry values at roughly 20 Hz for attitude/IMU/altitude, 10 Hz for motor/RC, and 4 Hz for status/battery in the current implementation. Betaflight itself operates much faster; those rates are not PID rates.'
], ['Firmware target in the project profile: SPEEDYBEEF405AIO.','MCU execution time and timer/DMA allocation constrain feasible features and loop settings.','Live board identifiers and firmware/API versions should supersede hard-coded simulator defaults.'], 'A profile is a starting description of a target, not proof that the connected hardware matches.', 'gold'),
('SENSORS', 'IMU and barometer roles', 'How motion and height estimates enter the system', [
 'The ICM-42688P is a six-axis inertial sensor: three gyro axes measure angular rate and three accelerometer axes measure specific force. Betaflight filters these measurements and estimates attitude. The project maps MSP raw IMU values and attitude into telemetry fields.',
 'The SPA06-003 barometer measures ambient pressure. Software can turn pressure changes into a relative altitude estimate and vertical speed estimate, but pressure readings drift with weather, prop wash, temperature, and airflow. A barometer is not a GPS receiver and cannot identify a return-to-home location.'
], ['Gyro: fast rotational rate used by the inner rate-control loop.','Accelerometer: gravity-referenced orientation aid, especially for angle modes.','Barometer: pressure-based height trend / estimate.','Magnetometer and GPS: not listed as onboard sensors in the project’s default simulated state; verify any external device separately.'], 'Sensor presence, calibration, orientation, and signal quality must be checked on the actual board.', 'blue'),
('POWER & ACTUATION', 'ESCs and four motors', 'From a computed command to rotor thrust', [
 'The flight controller mixes roll, pitch, yaw, and throttle demands into four motor outputs for a quad-X layout. The integrated ESC uses high-speed switching to drive the three phases of each brushless motor. The board documentation lists Bluejay and DShot protocols for the target product. [1]',
 'FIREYE can display motor command values, and its maintenance controller exposes a single-motor test path with a 15 percent cap and three-second watchdog in code. A motor command is not an RPM measurement. The target board product page says ESC telemetry is absent; bidirectional DShot is a separate mechanism that may provide RPM when firmware, signal routing, configuration, and hardware support are confirmed.'
], ['Motor command: requested output sent by the FC.','RPM: measured/decoded rotational speed, requiring a supported feedback path.','Temperature/current: require appropriate ESC or sensor telemetry; don’t fabricate missing values.'], 'Remove all propellers before any motor test. Keep a physical all-stop and a safe bench setup.', 'red'),
('ENERGY', 'Battery and power monitoring', 'What voltage and current values can tell you', [
 'The product specification lists a 3S-6S LiPo input range and a current sensor feature. FIREYE telemetry includes voltage, cell count, current, consumed mAh, battery state, and RSSI fields. These fields are populated from MSP responses in hardware mode and synthetic values in simulation.',
 'A 4S pack has a nominal voltage near 14.8 V and a fully charged voltage near 16.8 V; the exact usable limits depend on the cell and operating load. Voltage sag under acceleration is normal. The configured voltage scale and current calibration must be compared with a reliable meter or known reference for the actual assembly.'
], ['Voltage is a useful state indicator but not a precise state-of-charge gauge under load.','Current sensor scale/offset errors distort mAh and endurance estimates.','Use battery alarms and landing margins appropriate to the pack, vehicle, and mission.'], 'The simulator’s default 16.2 V value is example state, not a live pack reading.', 'gold'),
('VIDEO HARDWARE', 'Analog FPV is not a digital data link', 'How the project obtains images for AI', [
 'On the analog configuration, the camera video signal enters the OSD circuit and is sent onward to a video transmitter. The FC overlays telemetry characters; it does not encode those pixels into MSP telemetry. BLE and USB serial carry control/status bytes, not the analog video image. [1]',
 'For AI, the ground station needs another acquisition point: an analog 5.8 GHz receiver with UVC capture, a USB camera for bench tests, or a companion computer that serves RTSP. The project also supports a prerecorded test clip so the complete computer-vision path can be exercised without an aircraft.'
], ['Drone camera -> OSD -> VTX -> ground video receiver -> USB capture -> PC is one possible chain.','Raspberry Pi / Jetson -> RTSP -> PC is another.','Test video validates software flow, not RF range, camera exposure, or airborne performance.'], 'Video and telemetry may arrive with different timestamps and delays; the UI does not currently guarantee synchronized sensor/video frames.', 'blue'),
('GROUND STATION', 'PC, interfaces, and practical setup', 'The computer is part of the system', [
 'The PC runs Python, the FastAPI server, OpenCV, the model runtime, and the browser. BLE uses Bleak and Windows BLE support; USB serial uses pyserial. A separate camera dongle may appear as a DirectShow/UVC device, while RTSP is read over the network.',
 'The repository includes Windows batch launchers and a Vite frontend. The documented setup uses a Python virtual environment and Node/npm. The backend serves REST endpoints and WebSockets on port 8000; the Vite development server usually runs on port 3000.'
], ['Use USB for stable setup and firmware/config work where appropriate; BLE adds convenience but can be sensitive to pairing, range, and connection state.','Keep the video capture device and FC serial device distinguishable in OS device lists.','Use a stable power source for bench tests and keep propellers removed.'], 'Network bind settings matter: the example launcher binds services to all interfaces. Use a trusted local network and review exposure before sharing a machine.', 'gold'),
('SOFTWARE STACK', 'Languages, frameworks, and libraries', 'How the code is divided', [
 'The backend is Python with FastAPI and Uvicorn. Pydantic validates request bodies. Async tasks poll MSP and serve clients; worker threads handle camera capture and model inference. OpenCV handles frames, and Ultralytics/PyTorch loads the YOLO weights.',
 'The frontend is React 19 with TypeScript and Vite. Tailwind CSS v4 supplies utility styling, Lucide provides icons, and Recharts is available for telemetry plots. The browser obtains JSON over REST and live updates over native WebSockets.'
], ['Python packages include FastAPI, Bleak, pyserial, OpenCV, Ultralytics, Torch, NumPy, Pillow, and websockets.','Frontend build uses TypeScript project compilation followed by Vite bundling.','The model file and test media are repository assets; large binary assets affect packaging and deployment.'], 'Backend and frontend are separate processes connected over HTTP/WebSocket; Vite proxy configuration maps API paths during development.', 'blue'),
('REPOSITORY MAP', 'Where to find each subsystem', 'A guided tour of the project tree', [
 'The main backend entry is backend/app/main.py. Its support code is grouped by responsibility rather than page: transports, MSP, camera, AI, and configuration/motor helpers. The frontend page components live under frontend/src/pages and are routed by activePage in App.tsx.',
 'Tools include BLE and serial discovery scripts. Docs contain compatibility, safety, and integration-test records. The model and sample media are under backend/models and backend/test_videos. The recent Pilot Station redesign is a UI-level simulation routine catalog and does not expose the Python mission controller.'
], ['backend/app/transports: serial, BLE, simulation, connection manager.','backend/app/msp: packet codec and payload parsers.','backend/app/camera and backend/app/ai: frame capture and inference.','backend/app/config_auditor: educational parameter data and guarded motor diagnostics.','frontend/src/context/GCSContext.tsx: shared telemetry and API operations.'], None, None),
('BACKEND LIFECYCLE', 'FastAPI startup and runtime responsibilities', 'The service coordinates the project subsystems', [
 'FastAPI creates shared service objects for the transport manager, camera service, YOLO service, auditor, and motor-maintenance controller. At startup it initializes background work and registers callbacks that broadcast telemetry and AI events to connected clients. At shutdown it should stop those workers and disconnect resources.',
 'REST endpoints cover health, connection status and switching, camera adapters, AI settings/events, configuration audit/staging/backup, motor safety/test/stop, and CSV logs. WebSockets provide telemetry and AI event streams. This is a local application architecture; authentication and multi-user authorization are not a focus in the current code.'
], ['Keep request handlers short; long-running polling and inference belong in background tasks.','Check connection state and return errors that distinguish “not connected” from “command rejected.”','Operational write routes need strict interlocks, audit logs, and a clear read-back source.'], 'An HTTP 200 response only proves the endpoint returned a response; it does not prove a hardware change occurred.', 'blue'),
('TRANSPORTS', 'Simulation, USB serial, and BLE', 'A common interface hides link-specific details', [
 'BaseTransport defines the operations expected by the connection manager. UsbSerialTransport opens the flight controller’s virtual COM port. BleTransport uses BLE GATT read/write characteristics as a serial byte bridge. SimulationTransport generates MSP replies and advances a simplified physics model.',
 'The manager selects one active transport, receives byte callbacks, buffers chunks, parses complete packets, and updates shared telemetry. A serial stream may split one MSP packet across multiple reads, so buffering and robust resynchronization matter. BLE MTU and write semantics can impose further packet-size constraints.'
], ['Discovery finds candidates; it does not prove firmware identity or telemetry correctness.','Switching a transport should disconnect the prior link and clear stale receive state.','Reconnect behavior, timeouts, and partial-frame recovery need tests for each adapter.'], 'Never use the simulator’s plausible-looking values as hardware telemetry.', 'gold'),
('MSP FRAMING', 'Betaflight MultiWii Serial Protocol', 'How bytes become meaningful requests and replies', [
 'MSP is a request/response protocol used by configurators and flight controllers. The project encodes MSP v1 requests with a header, payload length, command ID, payload, and XOR checksum. It also implements an MSP v2 frame with a wider function ID and CRC8-DVB-S2 checksum.',
 'The parser scans a byte buffer, waits for a complete frame, checks length and integrity, then returns the command and payload. A checksum only detects many transmission errors; it does not authenticate the sender, guarantee a supported command, or guarantee the command’s semantic safety. [6]'
], ['Header distinguishes request, reply, and error direction.','Payload bytes are command-specific and must be unpacked with correct units and endianness.','Version negotiation matters because firmware releases can change API behavior.'], 'The current polling loop sends MSP v1 requests. MSP v2 codec support does not mean every v2 extension is integrated.', 'blue'),
('MSP COMMANDS', 'What FIREYE asks the controller for', 'Selected command IDs and their purpose', [
 'The manager requests API version, board/firmware identity, status, raw IMU, attitude, altitude, analog/battery state, motor outputs, and RC channels. These responses populate the shared TelemetryData structure used by the UI.',
 'For example, attitude values are converted from tenths of degrees for roll/pitch; altitude is converted from centimeters to meters; analog voltage uses a scale factor. Parser assumptions need to match the active Betaflight API and sensor scaling.'
], ['Read examples: MSP_API_VERSION (1), MSP_FC_VARIANT (2), MSP_FC_VERSION (3), MSP_BOARD_INFO (4).','Status/measurements: MSP_STATUS (101), MSP_RAW_IMU (102), MSP_MOTOR (104), MSP_RC (105), MSP_ATTITUDE (108), MSP_ALTITUDE (109), MSP_ANALOG (110), MSP_BATTERY_STATE (130).','Write examples: MSP_SET_RAW_RC (200) and MSP_SET_MOTOR (214); these are consequential commands and require stronger guards.'], 'Protocol support in code does not mean each board returns every field or that the value has been calibrated.', 'gold'),
('TELEMETRY CADENCE', 'Polling, updates, and data age', 'A 20 Hz dashboard path is not a 20 Hz control loop', [
 'The manager sleeps on a 50 ms tick. It requests attitude, raw IMU, and altitude each tick; motor and RC values every other tick; status and battery every fifth tick; and board/version identity about every 10 seconds. The backend notifies listeners after each polling cycle.',
 'This is useful for situational awareness, graphs, and display. A browser may render at a different cadence, and Wi-Fi/USB/BLE buffering adds delay. Every measurement should carry a timestamp and visible stale-data indicator so an operator can distinguish a live value from a frozen one.'
], ['20 Hz = 50 ms between requested update cycles.','4 Hz = 250 ms between lower-priority status/battery requests.','Latency should be measured end-to-end: sensor acquisition, protocol, server queue, network, browser processing, display.'], 'Reported sub-2 ms values in the project test document are prior records and are not an end-to-end guarantee.', 'blue'),
('API SURFACE', 'REST endpoints and state-changing calls', 'The bridge between browser actions and Python services', [
 'The API routes expose connection switching and scanning, video source selection and recording, AI threshold configuration, snapshot retrieval, configuration staging and “apply,” safety confirmation, single-motor tests, emergency stop, and log retrieval. These form the app’s operational surface.',
 'Read endpoints can usually be retried safely. Write endpoints need idempotency, transport checks, range validation, cancellation behavior, and truthful result semantics. In the current configuration assistant, apply_staged_changes creates a local backup and clears staged changes but does not emit an MSP write or perform a controller read-back, despite the response text claiming verification.'
], ['Separate “prepared,” “sent,” “acknowledged,” and “read back” states.','Require a connected and identified target before writes.','Do not report success as hardware verification unless the code actually verifies hardware state.'], 'The report treats this mismatch as a known implementation gap, not a completed config-write feature.', 'red'),
('FRONTEND DATA', 'React context and dashboard pages', 'How updates reach the browser components', [
 'GCSContext opens WebSockets for /ws/telemetry and /ws/ai_events, fetches initial video and AI status, and polls these status endpoints every four seconds. Page components consume telemetry and common operations through useGCS(). Sidebar selection changes activePage and App renders the corresponding page.',
 'This central context reduces duplicate connection code but can become a broad dependency. A production-quality dashboard should handle reconnect backoff, last-message age, API errors, and units consistently. Forms should not be overwritten by frequent refreshes, and commands should show pending/success/failure state.'
], ['Overview: high-level flight and AI status.','Pilot Station: virtual sticks, horizon, and simulation-only routine playback.','Telemetry and logs: time-series values and sample CSV replay.','Connection manager: simulation/USB/BLE selection and discovery.'], None, None),
('VIDEO CAPTURE', 'OpenCV adapters and frame ownership', 'From a device handle to a current frame', [
 'VideoIngestionService supports TestVideoAdapter, UvcCaptureAdapter, and RtspStreamAdapter. A dedicated capture thread reads frames, tracks frame rate/resolution/count, and stores the latest raw frame under a lock. The test adapter rewinds at end-of-file to create a loop.',
 'The YOLO service receives frames through a provider callback and writes annotated frames through a consumer callback. Recording uses OpenCV VideoWriter. Correct device index, pixel dimensions, codec availability, and lifecycle cleanup are common integration problems.'
], ['Test adapter: repeatable software path without live camera hardware.','UVC adapter: local webcam or USB analog receiver; Windows DirectShow is attempted first.','RTSP adapter: network stream URL, latency and reconnect behavior dependent on the source.'], 'Bench test video is valuable for deterministic debugging but cannot validate RF video reception or real-world optics.', 'blue'),
('VISION MODEL', 'YOLO inference for fire and smoke', 'Detection boxes, thresholds, and computational cost', [
 'YOLOFireEyeService loads backend/models/best.pt with Ultralytics. The code expects class names smoke and fire. It calls model.predict with a confidence threshold, IoU threshold, image size, and device selection, then extracts class, confidence, bounding box, and area ratio.',
 'Confidence is a model score, not a calibrated probability of a real fire. IoU controls non-maximum suppression: overlapping candidate boxes can be suppressed based on overlap. Higher image sizes can improve small-object detail but cost time and memory. A threshold tradeoff changes missed detections and false alarms; the right setting depends on validation data.'
], ['Defaults in source: confidence 0.25, IoU 0.45, image size 640, CPU, target 15 FPS.','Inference runs in a background thread and records latency/FPS.','Model performance depends on training data, domain shift, lighting, smoke appearance, camera motion, and test methodology. [7]'], 'A detection is an alerting aid. It is not a substitute for a human observer or certified fire-detection equipment.', 'gold'),
('AI EVENT LIFECYCLE', 'Snapshots, persistence, severity, history', 'How an individual model result becomes an event', [
 'For each processed frame, the service updates fire/smoke persistence counters, computes the largest detection area ratio, renders annotated output, writes a JPEG snapshot when detections exist, and adds an event to an in-memory history buffer capped at 200 items. It broadcasts new events to WebSocket clients.',
 'Severity is a project heuristic based on consecutive detection frames and box area. The thresholds do not represent an industry-certified risk scale. Event history is in memory; a process restart loses the list, though snapshot files may remain on disk.'
], ['Low/moderate/critical are application labels driven by persistence and coverage thresholds.','A missed frame decays a persistence counter gradually rather than resetting it immediately.','Keep original video and environmental context if a result will support an operational decision.'], 'The test-results document reports CPU inference around 9.9-12.5 FPS and 57.5 ms latency on one past setup. These are environment-specific historical figures.', 'blue'),
('DASHBOARD TOUR', 'Flight operations pages', 'The first group of pages supports observation and piloting concepts', [
 'Overview condenses controller status, battery, attitude, motor outputs, video preview, and fire alerts. Pilot Station visualizes a Mode 2 controller and artificial horizon. Live Telemetry provides sensor and signal plots. Flight Logs replays the project CSV data.',
 'The updated Pilot Station provides a monochrome remote-like layout and a catalogue for vertical takeoff/soft landing, forward, backward, and yaw rotation. It sends staged stick inputs only when a connected simulation transport is reported. Those sequences are educational simulator routines, not position-controlled missions.'
], ['A stick input is a channel value; it does not prescribe an absolute position in space.','Pitch-forward / pitch-back does not guarantee a distance or return to the takeoff point.','A yaw command changes heading; it does not provide GPS-based position hold.'], 'Real flight control remains dependent on proper radio, failsafe setup, legal operating area, and trained pilot judgment.', 'gold'),
('DASHBOARD TOUR', 'Configuration, hardware, and system pages', 'The other pages explain and supervise support functions', [
 'Betaflight Config displays 11 educational sections. Config Assistant stages value proposals and presents a diff-style review. Motor Diagnostics offers a props-off checklist, capped one-motor test, timer, and emergency stop. Hardware Info describes the board profile.',
 'Camera Monitoring selects test/UVC/RTSP inputs and recording. AI Fire Detection shows annotated video and thresholds. Detection History presents event snapshots. Connection Manager selects simulation, USB, or BLE. Diagnostics surfaces rates, latency, and errors; Settings holds display preferences.'
], ['Page names are an information architecture, not proof that every screen has passed end-to-end validation.','The local docs claim all 14 pages; browser click-through and hardware integration should be recorded separately.','Keep unavailable values explicitly unavailable instead of rendering a misleading zero.'], None, None),
('BETAFLIGHT', 'What Betaflight does', 'An onboard flight controller firmware, not the GCS', [
 'Betaflight is the firmware on the FC. It samples sensors, estimates orientation and angular rates, processes receiver commands, runs PID control, mixes motor outputs, and manages arming and flight modes. The GCS uses MSP to observe and configure selected parts of that system.',
 'Betaflight is widely used for manual acrobatic and FPV flight. A GPS rescue feature, where configured and supported, is not interchangeable with full mission planning, precision return, terrain awareness, or obstacle avoidance. FIREYE’s own mission catalogue should therefore be described as simulation unless a verified navigation stack and safety case exist.'
], ['Configurator UI sections correspond to underlying firmware settings and resources.','Ports define peripheral protocols on UARTs.','Modes connect receiver AUX ranges to actions such as ARM or ANGLE.','Motor protocol settings must match FC timers, ESC firmware, and wiring. [3, 5]'], 'Do not paste a profile or CLI diff solely because another quad has the same frame size.', 'blue'),
('BETAFIGHT CONFIG', 'The 11 configuration areas', 'A mental model for reading the configuration page', [
 'Setup covers board orientation, sensor calibration, and craft geometry. Ports assigns serial functions. Configuration covers firmware features, gyro/PID rates, and default behavior. Power & Battery covers voltage/current measurement and alarms. PID Tuning contains gains, filters, rates, and related response shaping.',
 'Receiver covers protocol, channel map, endpoints, and input quality. Modes bind AUX ranges to flight modes and arming. Motors configures motor order, protocol, direction behavior, and idle. OSD places text on video. Blackbox records data for analysis. CLI exposes low-level variables and resource mappings.'
], ['Change one class of setting at a time and capture a backup/diff.','Verify board alignment and motor order with props removed.','Receiver endpoints and switch ranges must be measured, not assumed.','Blackbox provides the evidence needed to diagnose control behavior after a test.'], 'Current firmware version and UI labels matter. Betaflight documentation evolves; consult the matching release docs. [3]', 'gold'),
('CONTROL THEORY', 'The PID loop in plain language', 'How requested motion becomes corrective motor output', [
 'The pilot input is shaped into a desired angular rate or attitude called the setpoint. The gyro measures actual angular rate. Error is setpoint minus measured response. A controller converts error into an output correction, and the mixer distributes that correction to the motors.',
 'In a simplified PID equation, u(t) = Kp e(t) + Ki integral(e) + Kd derivative(e). Betaflight uses practical digital implementations, filters, feedforward, limits, anti-windup behavior, and other logic, so the formula is a teaching model rather than a complete description of current firmware.'
], ['P reacts to current error.','I accumulates persistent error over time.','D reacts to how quickly error changes and adds damping.','Feedforward anticipates changes in the command/setpoint rather than waiting for measured error.'], 'Tuning is a coupled system problem: frame resonance, props, motors, filters, rates, battery, and loop timing all matter.', 'blue'),
('PID: PROPORTIONAL', 'P gain: response to present error', 'More correction can improve tracking until it becomes unstable', [
 'If the requested rate is 200 degrees per second and the measured rate is 170, the rate error is 30. The proportional term multiplies that current error by P gain to create corrective effort. Raising P often makes the quad feel more direct and track commands more tightly.',
 'Too little P can feel soft, loose, or unable to follow a setpoint. Too much can cause overshoot, oscillation, or harsh response. The exact point depends on mechanical condition, filtering, motor authority, and loop settings.'
], ['Change in small steps and observe one axis at a time where possible.','A high-frequency oscillation may have several causes; do not blindly raise or lower one term.','Use Blackbox traces and physical inspection to distinguish control behavior from loose hardware or damaged props.'], 'Do not tune from a generic internet number without matching the craft, firmware, and test conditions.', 'gold'),
('PID: INTEGRAL', 'I gain: correction for persistent bias', 'The memory of accumulated error', [
 'If wind, motor mismatch, or a sustained disturbance keeps the measured rate from matching the setpoint, the integral term accumulates error and adds correction. It helps the aircraft hold a commanded rate or attitude despite persistent forces.',
 'Too little I can allow slow drift or poor disturbance rejection. Too much I can cause sluggish recovery, overshoot after a long maneuver, or stored correction that persists after the disturbance changes. Firmware features such as I-term relaxation alter when integration is allowed.'
], ['Compare behavior during steady inputs and after throttle changes.','Check motor/prop condition and frame alignment before treating drift as a tuning problem.','Integral limits and anti-windup prevent unlimited accumulation in saturated conditions.'], 'I behavior is stateful; short traces can hide how the term accumulated.', 'blue'),
('PID: DERIVATIVE', 'D gain: damping and rapid error change', 'Useful damping also amplifies measurement noise', [
 'The derivative term responds to change in error. In a simplified system, it resists rapid deviation and can reduce bounce-back or propwash oscillation. In actual firmware, D is derived from filtered gyro/setpoint signals to reduce noise sensitivity.',
 'Excess D can amplify gyro noise, increase motor heat, and raise current. Too little D can leave bounce-back or weak damping. A motor that is unexpectedly hot after a brief flight is a stop-and-investigate signal, not an invitation to continue increasing gains.'
], ['Inspect vibration sources: props, bearings, screws, frame, soft mounting, and wiring.','Use short controlled tests and temperature checks.','Review Blackbox gyro, setpoint, PID, and motor traces when available.'], 'D tuning has real thermal consequences. A bench hover in simulation cannot validate motor temperature.', 'red'),
('FEEDFORWARD & FILTERS', 'Setpoint tracking, noise, and delay', 'The response is more than P, I, and D', [
 'Feedforward responds to changes in the pilot command. It can make the quad react promptly before a large gyro error develops. Betaflight also offers setpoint shaping/smoothing so fast receiver changes do not create harsh commands.',
 'Gyro and D-term filters remove noise but add phase delay. Too little filtering can pass motor/prop vibration into the controller; too much filtering can delay useful response. Dynamic notch and RPM-related filters require valid inputs and enough processing headroom.'
], ['Noise spectrum depends on the actual frame, motor, propeller, and mounting.','More filtering is not automatically safer; too much delay can reduce control margin.','Record Blackbox data and change only a small number of variables per test. [4]'], None, None),
('LOOP, RATES, RECEIVER', 'Timing and pilot input shaping', 'Three settings that are easy to confuse', [
 'Gyro update frequency is the sampling rate of the sensor/control pipeline. PID loop frequency is how often the control calculation is run. Motor protocol update limits and MCU capability constrain compatible combinations; an F405 board must retain timing and CPU headroom.',
 'Rates transform stick deflection into requested angular rate and strongly affect how sensitive the craft feels. Receiver configuration decides channel order, endpoints, deadband, protocol, and signal-loss behavior. None of these values should be inferred from a visual joystick alone.'
], ['Stick channel order is commonly represented as AETR or similar; verify the live receiver tab.','Check endpoints near 1000/1500/2000 microseconds where applicable.','Map ARM and flight mode switches to deliberate AUX ranges and test with props removed.','Use release-matched Betaflight guidance for gyro/PID loop and motor protocol combinations. [3, 5]'], 'The UI RC controls are not a certified RC transmitter, receiver link, or failsafe system.', 'gold'),
('CONFIGURATION ASSISTANT', 'Audit, stage, backup, apply', 'The safe intention and the current implementation', [
 'The auditor has a knowledge base of 11 sections and explanatory metadata: definition, purpose, firmware compatibility, risk, and suggested principles. Staging adds a proposed value and reason to an in-memory list. Backup writes a timestamped JSON representation to the backend backups folder.',
 'The actual apply method currently checks a confirmation flag, creates that local JSON backup, returns the staged records as “applied,” and clears them. It does not send a Betaflight CLI/MSP configuration command or query the FC afterward. The “read-back verified” response is therefore not trustworthy as hardware evidence.'
], ['Treat displayed current values as profile examples unless fetched from the connected FC.','Before production use, implement typed parameter mapping, version-aware command support, write acknowledgement, read-back comparison, rollback plan, and audit log.','Until then, use this as an educational staging/review UI only.'], 'This is one of the project’s most important software gaps.', 'red'),
('MOTOR MAINTENANCE', 'Interlocks and emergency stop', 'What a bench motor test should require', [
 'The maintenance controller tracks propeller-removed and bench-secured confirmations, permits one motor at a time, clamps throttle to 15 percent, caps duration at three seconds, and sends a stop command in a watchdog cleanup path. The All-Stop route zeros four values and cancels the active task.',
 'These controls help reduce risk but software cannot physically verify that propellers are removed, stop a disconnected controller, or guarantee the ESC honors the packet. A UI checkbox is not a substitute for removing props and securing the aircraft.'
], ['Remove every propeller, not just the motor being tested.','Secure the frame, keep hands clear, use current-limited bench power when appropriate.','Verify the motor identity and rotation without props before installing propellers.','Confirm the emergency stop path and transport state before any controlled test.'], 'The current motor diagnostic feature should be used only by a competent operator on a properly prepared bench.', 'red'),
('TESTING WORKFLOW', 'From source review to hardware validation', 'A staged validation plan', [
 'Start with static checks: build the frontend, import the backend, inspect route schemas, and review configuration claims. Next exercise the simulator and confirm that telemetry, graph updates, control response, and reconnect behavior work. Then use prerecorded video to validate capture, detections, snapshots, and event history.',
 'Only after that should a bench integration begin. Identify the board, firmware/API, transport, and camera separately. Keep props off. Validate read-only telemetry first, compare voltage against a meter, and verify every motor output command without propellers. Flight testing is a separate risk-managed activity.'
], ['Software build: repeatable compile and packaging.','Simulator: deterministic behavior and interaction checks.','Bench hardware: identity, sensors, transport, calibration, motors.','Field flight: legal, supervised, controlled, and backed by an independent RC failsafe.','No telemetry: check backend state, COM/BLE discovery, power, API health, logs, and MSP replies.','No video/detections: check adapter, device index, RTSP reachability, model load, class names, and thresholds.','Wrong attitude: verify board orientation, calibration, units, and parser scaling.'], 'The project’s TEST_RESULTS.md contains historical claims; this PDF has not independently rerun those hardware tests.', 'blue'),
('KNOWN STRUGGLES', 'Risks, discrepancies, and unfinished integration', 'A candid engineering status snapshot', [
 'The repository’s documentation sometimes describes intended behavior more strongly than source code proves. The board report and auditor disagree on onboard Blackbox capacity (8 MB versus 16 MB); official product material currently lists 8 MB. The exact board revision still needs live confirmation. [1]',
 'The configuration apply response claims read-back verification while the code does not write to Betaflight. A Python flight mission controller exists but is not wired to API routes. The web routine catalogue sends open-loop stick sequences in simulation; it has no position estimate or closed-loop trajectory tracking. The project’s “not available” ESC telemetry notice is safer than invented RPM but RPM via Bidirectional DShot should be described separately and verified.'
], ['Backend and UI currently lack explicit authentication/authorization suitable for exposure to an untrusted network.','Some docs claim real flight control or comprehensive tests; a successful transport class or UI build does not prove field readiness.','AI thresholds and severity are heuristics, with no disclosed held-out validation dataset in the repository docs.','Fresh telemetry must be marked stale when disconnected rather than leaving plausible values.'], 'Open implementation gaps should be resolved before describing the system as autonomous or flight-ready.', 'red'),
('NEXT STEPS', 'A practical roadmap', 'Order work by risk and evidence value', [
 'The most valuable next work is to make state truthfulness and safety boundaries enforceable in the backend, then close the integration gaps and assemble evidence. UI polish is useful, but it cannot compensate for a false “applied” message or an unverified controller identity.'
], ['1. Fix config semantics: rename apply to “finalize proposal” or implement version-aware writes and real read-back.','2. Add backend interlocks: hardware routine denial, arm policy, command bounds, transport timeouts, authorization, and audit trail.','3. Wire or remove the unused mission controller; keep autonomous behavior simulation-only until navigation/failsafe are validated.','4. Add automated protocol/parser and endpoint tests, then simulator browser checks.','5. Run a documented props-off hardware bench session with evidence and reconcile exact board specs.','6. Validate AI on representative held-out video; measure false-positive and missed-event rates.'], 'A safe next milestone is a verified read-only hardware integration, not an autonomous flight demo.', 'green'),
('GLOSSARY & SOURCES', 'Terms, references, and interpretation notes', 'Primary technical references reviewed for this guide', [
 'GCS: Ground Control Station. FC: flight controller. ESC: electronic speed controller. IMU: inertial measurement unit. MSP: Betaflight serial protocol. PID: proportional-integral-derivative controller. UVC: USB Video Class. RTSP: Real Time Streaming Protocol. VTX: video transmitter. RTH: return to home.',
 '<b>Project sources:</b> README.md; FIREYE_V2_GUIDE.md; docs/HARDWARE_COMPATIBILITY_REPORT.md; docs/SAFETY_CHECKLIST.md; docs/TEST_RESULTS.md; backend/app/main.py; backend/app/transports; backend/app/msp/protocol.py; backend/app/camera/service.py; backend/app/ai/yolo_service.py; backend/app/config_auditor; frontend/src.',
 '<b>Primary references:</b><br/>[1] <link href="https://www.speedybee.com/speedybee-f405-aio-40a-bluejay-25-5x25-5-3-6s-flight-controller/" color="#7B5D00">SpeedyBee F405 AIO product specifications</link><br/>[2] <link href="https://spcdn.speedybee.cn/cdn/58507926851031040.pdf" color="#7B5D00">SpeedyBee F405 AIO manual</link><br/>[3] <link href="https://betaflight.com/docs/wiki/app/configuration-tab" color="#7B5D00">Betaflight Configuration tab</link><br/>[4] <link href="https://betaflight.com/docs/wiki/app/pid-tuning-tab" color="#7B5D00">Betaflight PID Tuning tab</link><br/>[5] <link href="https://betaflight.com/docs/wiki/app/receiver-tab" color="#7B5D00">Betaflight Receiver tab</link><br/>[6] <link href="https://betaflight.com/docs/development/MSP-Protocol-Reference-Dev" color="#7B5D00">Betaflight MSP protocol reference</link><br/>[7] <link href="https://docs.ultralytics.com/modes/predict/" color="#7B5D00">Ultralytics prediction settings</link>'
], ['Hardware claims are based on manufacturer material, but exact revision still requires inspection.','Betaflight behavior is version-sensitive; consult documentation for the installed firmware.','No claim in this guide is a substitute for safe flight procedures or manufacturer instructions.'], 'This guide describes the repository as reviewed on 25 November 2026.', 'blue'),
]


def page_story(index, item):
    kicker, title, deck, paragraphs, points, call, *rest = item
    diagram = rest[0] if rest and isinstance(rest[0], list) else None
    tone = rest[0] if rest and isinstance(rest[0], str) and rest[0] in {'gold', 'blue', 'green', 'red'} else 'gold'
    parts = [para(f'{index:02d}  /  {kicker}', 'Kicker'), para(escape(title), 'PageTitle'), para(deck, 'Deck')]
    if diagram:
        rows = [[x for x in row] for row in diagram]
        parts.append(FlowDiagram(rows, width=A4[0]-36*mm, height=116))
        parts.append(Spacer(1, 5))
    for p in paragraphs:
        parts.append(para(p))
    if points:
        parts.append(bullets(points))
    if call:
        parts.append(Spacer(1, 2))
        parts.append(callout(call, tone))
    if index == 2:
        parts += [Spacer(1, 8), para('GUIDE MAP', 'Kicker'),
                  make_table(['SECTION', 'PAGES'], [
                      ['Architecture and system boundaries', '3-5'],
                      ['Hardware and electrical roles', '6-12'],
                      ['Software, protocols, and data flow', '13-24'],
                      ['Dashboard pages', '25-26'],
                      ['Betaflight, PID, and receiver setup', '27-34'],
                      ['Configuration, safety, and test workflow', '35-37'],
                      ['Challenges, roadmap, glossary, sources', '38-40'],
                  ], widths=[112*mm, 48*mm])]
    return parts


def build():
    if len(PAGES) != 40:
        raise ValueError(f'Expected 40 pages of content, found {len(PAGES)}')
    doc = ReportDoc(str(OUT), title='FIREYE V2 Project Architecture and Technical Guide',
                    author='FIREYE V2 Project Documentation')
    story = []
    # Cover page.
    story += [Spacer(1, 38*mm), para('ENGINEERING PROJECT GUIDE', 'CoverLabel'),
              para('FIREYE V2', 'CoverTitle'),
              para('Drone Ground Control, Telemetry,\nBetaflight Concepts, and Fire Detection', 'CoverDeck'),
              Spacer(1, 8*mm)]
    cover_rows = [
        [para('<b>HARDWARE</b><br/>SpeedyBee F405 AIO target<br/>STM32F405 / ICM-42688P / SPA06-003', 'CoverMeta'),
         para('<b>SOFTWARE</b><br/>Python FastAPI / MSP<br/>React + TypeScript / YOLO', 'CoverMeta')],
        [para('<b>CORE CONCEPTS</b><br/>System architecture / data flow<br/>Betaflight / PID / configuration', 'CoverMeta'),
         para('<b>STATUS</b><br/>Implementation and limits<br/>Testing / challenges / roadmap', 'CoverMeta')],
    ]
    t = Table(cover_rows, colWidths=[82*mm,82*mm], rowHeights=[30*mm,30*mm])
    t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),colors.HexColor('#171C22')),
                           ('BOX',(0,0),(-1,-1),.5,colors.HexColor('#434A53')),
                           ('INNERGRID',(0,0),(-1,-1),.5,colors.HexColor('#434A53')),
                           ('VALIGN',(0,0),(-1,-1),'MIDDLE'),('LEFTPADDING',(0,0),(-1,-1),12),
                           ('RIGHTPADDING',(0,0),(-1,-1),12)]))
    story += [t, Spacer(1, 15*mm), para('A detailed guide from the repository outward: aircraft components, software roles, protocol flow, control theory, configuration, safety, and the work still required.', 'CoverMeta'), Spacer(1, 8*mm), para('Prepared 25 November 2026  |  Repository-based technical guide  |  40 pages', 'CoverMeta'), PageBreak()]
    for i, item in enumerate(PAGES[1:], start=2):
        story.extend(page_story(i, item))
        if i < len(PAGES):
            story.append(PageBreak())
    doc.build(story)
    print(OUT)


if __name__ == '__main__':
    build()
