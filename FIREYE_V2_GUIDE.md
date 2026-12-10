# 🚁 FIREYE V2 — DOCUMENTATION TECHNIQUE COMPLÈTE & GUIDE D'UTILISATION

Ce document constitue la référence technique intégrale du projet **FIREYE V2 (Intelligent Drone Ground Control Station)**. Il détaille l'architecture matérielle, les deux pipelines indépendants (Télémétrie/MSP & Vidéo/IA), la structure du code, ainsi que le guide visuel et fonctionnel des **14 pages de l'interface Web**.

---

## 📑 TABLE DES MATIÈRES
1. [Vue d'ensemble du Projet & Philosophie](#1-vue-densemble-du-projet)
2. [Spécifications Matérielles Réelles (SpeedyBee F405 AIO)](#2-spécifications-matérielles-réelles)
3. [Architecture Système à Deux Pipelines](#3-architecture-système-à-deux-pipelines)
4. [Pipeline 1 : Télémétrie, Transports & Moteur MSP](#4-pipeline-1--télémétrie-transports--moteur-msp)
5. [Pipeline 2 : Flux Vidéo & Détection Incendie/Fumée YOLO](#5-pipeline-2--flux-vidéo--détection-incendiefumée-yolo)
6. [Sécurité & Diagnostics Moteurs (Motor Maintenance)](#6-sécurité--diagnostics-moteurs)
7. [Guide Détaillé des 14 Pages de l'Interface Web](#7-guide-détaillé-des-14-pages-de-linterface-web)
8. [Arborescence du Projet](#8-arborescence-du-projet)
9. [Guide de Démarrage & Dépannage (Troubleshooting)](#9-guide-de-démarrage--dépannage)

---

## 1. VUE D'ENSEMBLE DU PROJET

**FIREYE V2** est une station de contrôle au sol (**Ground Control Station - GCS**) de qualité aérospatiale conçue pour superviser un drone quadrirotor équipé du contrôleur de vol **SpeedyBee F405 AIO**, tout en intégrant un système d'intelligence artificielle en temps réel pour la détection de feux et de fumée via le modèle **YOLO FireEye**.

### 🎯 Principes d'ingénierie fondamentaux :
* **Hardware-Aware** : Respect strict des contraintes physiques de la carte (pas d'affirmations trompeuses sur des capteurs inexistants).
* **Isolation stricte des pipelines** : La télémétrie de vol (MSP/BLE/USB) et le flux vidéo IA sont 100% découplés.
* **Sécurité intransigeante** : Interdiction totale de faire tourner les moteurs sans confirmation explicite que les hélices sont retirées (Watchdog à 3s, limite à 15% de gaz, arrêt d'urgence immédiat).
* **Multi-Transport** : Support natif du Bluetooth Low Energy (BLE), de l'USB Série (VCP) et d'un mode Simulation physique autonome.

---

## 2. SPÉCIFICATIONS MATÉRIELLES RÉELLES

Le contrôleur de vol physique confirmé est le **SpeedyBee F405 AIO 40A Bluejay** :

| Composant | Référence / Spécification | Impact Logiciel dans FIREYE V2 |
| :--- | :--- | :--- |
| **MCU** | STM32F405 | Cadencé à 168 MHz, gère le firmware Betaflight. |
| **IMU** | ICM-42688P | Gyroscope + Accéléromètre 6 axes (Lecture MSP_RAW_IMU & MSP_ATTITUDE). |
| **Baromètre** | SPA06-003 | Mesure de pression pour l'estimation d'altitude (MSP_ALTITUDE). |
| **Puce BLE** | Module Telink BLE UART intégré | Communication sans fil via GATT. Attention : se met en veille après 60s sans connexion. |
| **Port USB** | USB Type-C (STM32 VCP) | Port COM série virtuel (115200 bauds). |
| **ESC Intégré** | 4-in-1 40A Bluejay ESC | Contrôle les moteurs M1, M2, M3, M4 en protocole DShot. |
| **Circuit OSD** | AT7456E analogique | Superpose les données de vol sur le signal vidéo envoyé à l'émetteur VTX 5.8GHz. |

### ⚠️ Limitations Matérielles Cruciales Découvertes :
1. **Absence de télémétrie ESC matérielle** : La carte SpeedyBee F405 AIO ne dispose pas de piste de télémétrie ESC dédiée. L'interface affiche donc **`NOT AVAILABLE`** pour les RPM individuels et la température des ESC (jamais de fausse valeur 0).
2. **Caméra Analogique FPV** : La caméra FPV est connectée à la carte pour l'affichage OSD vers les lunettes FPV (5.8GHz). Le contrôleur de vol **ne peut en aucun cas numériser ni transmettre de la vidéo** sur le BLE ou l'USB.

---

## 3. ARCHITECTURE SYSTÈME À DEUX PIPELINES

```mermaid
flowchart TD
    subgraph P1["PIPELINE 1 : TÉLÉMÉTRIE & CONTRÔLE (MSP)"]
        FC["SpeedyBee F405 AIO\n(Firmware Betaflight)"]
        BLE["BLE (Telink GATT)\nUUID: 0000abf1 / 0000abf2"]
        USB["USB VCP (COM Port)\n115200 Baud"]
        SIM["Simulation Kinematics\n(Physique Drone Intégrée)"]
        
        GW["Transport Gateway Manager\n(Python backend/app/transports)"]
        MSP["Moteur de Protocole MSP v1/v2\n(backend/app/msp/protocol.py)"]
        
        FC -->|Sans fil| BLE
        FC -->|Câble| USB
        SIM -.-> GW
        BLE --> GW
        USB --> GW
        GW <--> MSP
    end

    subgraph P2["PIPELINE 2 : VIDÉO & INTELLIGENCE ARTIFICIELLE"]
        CAM["Source Vidéo\n(USB UVC Capture / RTSP / Fichier Test)"]
        INGEST["Service Ingestion OpenCV\n(backend/app/camera/service.py)"]
        YOLO["Inférence YOLO FireEye (best.pt)\nClasses: Smoke (0), Fire (1)"]
        
        CAM --> INGEST
        INGEST --> YOLO
    end

    subgraph BACKEND["SERVEUR FASTAPI (Port 8000)"]
        API_REST["Endpoints REST API\n(/api/connection, /api/motors, /api/config)"]
        WS_TELEM["WebSocket Télémétrie\n(/ws/telemetry à 20Hz)"]
        WS_AI["WebSocket IA & Événements\n(/ws/ai_events)"]
        MJPEG["Stream Vidéo MJPEG Annoté\n(/api/video/feed)"]
        
        MSP --> WS_TELEM
        MSP --> API_REST
        YOLO --> WS_AI
        INGEST --> MJPEG
    end

    subgraph FRONTEND["DASHBOARD REACT 19 + VITE + TAILWIND (Port 3000)"]
        UI_PILOT["Pilot Station & Horizon Artificiel"]
        UI_TELEM["Graphiques Télémétrie Live"]
        UI_MOTORS["Diagnostics Moteurs Sécurisés"]
        UI_AI["Moniteur Vidéo & Détections IA"]
        UI_AUDIT["Auditeur de Configuration Betaflight"]
        
        WS_TELEM --> UI_PILOT
        WS_TELEM --> UI_TELEM
        API_REST <--> UI_MOTORS
        API_REST <--> UI_AUDIT
        WS_AI --> UI_AI
        MJPEG --> UI_AI
    end
```

---

## 4. PIPELINE 1 : TÉLÉMÉTRIE, TRANSPORTS & MOTEUR MSP

### A. Les Trois Adaptateurs de Transport (`backend/app/transports/`)
1. **`SimulationTransport`** : Simule un drone Betaflight complet en vol. Répond à toutes les requêtes MSP, fait tourner des moteurs virtuels, simule la décharge de la batterie et les mouvements angulaires.
2. **`UsbSerialTransport`** : Pilote PySerial se connectant au port COM virtuel du STM32 (Baudrate 115200). Détecte automatiquement les périphériques connectés.
3. **`BleTransport`** : Utilise la bibliothèque `Bleak` pour se connecter au Bluetooth de la SpeedyBee F405 AIO :
   * **Service UUID** : `0000abf0-0000-1000-8000-00805f9b34fb`
   * **Écriture (RX / Write)** : `0000abf1-0000-1000-8000-00805f9b34fb` (avec propriété `write-without-response`).
   * **Notification (TX / Notify)** : `0000abf2-0000-1000-8000-00805f9b34fb`.

### B. Moteur MSP v1 & v2 (`backend/app/msp/protocol.py`)
Le moteur encode et décode les trames Betaflight officielles :
* **Format Trame MSP v1** : En-tête `$M<` (requête) ou `$M>` (réponse), taille du payload, code de commande, données, et somme de contrôle XOR (Checksum).
* **Commandes prises en charge** :
  * `MSP_API_VERSION` (1) : Négociation de la version de l'API.
  * `MSP_FC_VARIANT` (2) : Identification (ex. `BTFL` pour Betaflight).
  * `MSP_FC_VERSION` (3) : Version du firmware (ex. 4.5.0).
  * `MSP_BOARD_INFO` (4) : Identification du board matériel.
  * `MSP_STATUS` (101) : Temps de cycle, charge CPU, statut armé, capteurs actifs.
  * `MSP_RAW_IMU` (102) : Données brutes Accéléromètre, Gyroscope et Magnétomètre.
  * `MSP_ATTITUDE` (108) : Angles de roulis (Roll), tangage (Pitch) et lacet (Yaw).
  * `MSP_ALTITUDE` (109) : Altitude barométrique estimée et variomètre.
  * `MSP_ANALOG` (110) & `MSP_BATTERY_STATE` (130) : Tension batterie, ampérage, mAh consommés.
  * `MSP_MOTOR` (104) : Valeurs individuelles des 4 sorties moteurs (1000-2000).
  * `MSP_SET_MOTOR` (214) : Commande de test moteur pour la maintenance.
  * `MSP_SET_RAW_RC` (200) : Canaux radio virtuels pour le pilotage.

---

## 5. PIPELINE 2 : FLUX VIDÉO & DÉTECTION INCENDIE/FUMÉE YOLO

Le pipeline de vision par ordinateur est hébergé dans `backend/app/ai/` et `backend/app/camera/`.

### A. Adaptateurs Vidéo Supportés
* **Test Video Adapter** : Générateur synthétique avec flux vidéo de test pour le développement sans caméra physique branchée.
* **UVC USB Capture Adapter** : Pour brancher un récepteur FPV USB (ex: Skydroid / Eachine ROTG) ou une webcam USB directement sur le PC de la station.
* **RTSP Stream Adapter** : Pour récupérer le flux d'une caméra IP ou d'un ordinateur de bord (Companion Computer type Raspberry Pi / Jetson).

### B. Modèle IA FireEye (`backend/models/best.pt`)
* **Classes entraînées** :
  * Classe `0` : **Smoke** (Fumée).
  * Classe `1` : **Fire** (Flammes / Feu).
* **Performances & Traitement** :
  * Inférence assurée par `ultralytics.YOLO`.
  * Détection en temps réel avec affichage des boîtes englobantes (Bounding Boxes) colorées (Orange pour le feu, Gris-Bleu pour la fumée).
  * Calcul de la latence d'inférence en millisecondes et suivi du taux de rafraîchissement (FPS).
  * **Capture automatique d'instantanés (Snapshots)** : Dès qu'une détection dépasse le seuil de confiance configuré, l'image est enregistrée avec horodatage dans la galerie d'historique.

---

## 6. SÉCURITÉ & DIAGNOSTICS MOTEURS

La rotation des moteurs de drones brushless représente un risque de coupure sévère. FIREYE V2 intègre une architecture de protection matérielle et logicielle rigoureuse (`backend/app/config_auditor/motors.py`).

```mermaid
flowchart LR
    A["Utilisateur sur Motor Diagnostics"] --> B{"Interlock de Sécurité : Les 2 cases cochées ?\n1. Hélices retirées\n2. Drone fixé sur le banc"}
    B -- Non --> C["BOUTONS DÉSACTIVÉS (LOCKED)\nAucun signal moteur ne peut être envoyé"]
    B -- Oui --> D["Bouton Déverrouillé (UNLOCKED)\nSélection d'un moteur unique (ex: M1)"]
    D --> E["Lancement du Spin Test (Ex: 5% pendant 1.5s)"]
    E --> F["Watchdog Automatique : Coupure stricte à 3.0s max\nPlafond de puissance : 15% max"]
    F --> G["Envoi MSP_SET_MOTOR = 1000 (Moteurs à l'arrêt)"]
    E -.-> H["Bouton Rouge EMERGENCY ALL-STOP\n(Coupure instantanée globale)"]
```

> [!CAUTION]
> **Règle absolue d'atelier :** Ne lancez jamais de test moteur lorsque les hélices sont installées sur le drone.

---

## 7. GUIDE DÉTAILLÉ DES 14 PAGES DE L'INTERFACE WEB

L'interface graphique est inspirée des centres de contrôle aérospatiaux (fond sombre haute lisibilité `#0b0f19`, accents orange `#f97316`, indicateurs verts de statut `#10b981`, alertes rouges `#ef4444`).

```
┌────────────────────────────────────────────────────────────────────────┐
│  FIREYE V2 GCS    [FC ONLINE]  [BLE]  [ARMED]  [16.2V 4S]  [ALL-STOP]  │
├───────────────┬────────────────────────────────────────────────────────┤
│ 1. Overview   │                                                        │
│ 2. Pilot      │                                                        │
│ 3. Telemetry  │                                                        │
│ 4. BF Config  │                    ZONE CENTRALE                       │
│ 5. Assistant  │                                                        │
│ 6. Motors     │                  (Page sélectionnée)                   │
│ 7. Camera     │                                                        │
│ 8. AI Fire    │                                                        │
│ ...           │                                                        │
└───────────────┴────────────────────────────────────────────────────────┘
```

### Description des 14 Pages :

| # | Nom de la Page | Rôle et Fonctionnalités |
| :---: | :--- | :--- |
| **1** | **Overview** | Tableau de bord synthétique (HUD). Regroupe en une seule vue : l'horizon artificiel 3D, les jauges de batterie (tension, courant), l'état des moteurs, le statut de la connexion et une miniature du flux vidéo IA. |
| **2** | **Pilot Station** | Poste de pilotage virtuel avec deux joysticks (Mode 2) : Gauche = Gaz (Throttle) et Lacet (Yaw), Droite = Tangage (Pitch) et Roulis (Roll). Comprend l'interrupteur d'armement et l'horizon artificiel. |
| **3** | **Live Telemetry** | Graphiques temporels haute précision affichant en direct les données du gyroscope (Roll, Pitch, Yaw en °/s), de l'accéléromètre (g), de l'altitude barométrique et de la charge CPU du contrôleur de vol. |
| **4** | **Betaflight Config** | Réplique complète et propre des 11 sections de configuration Betaflight : Setup, Ports (UARTs), Configuration, Power & Battery, PID Tuning, Receiver, Modes, Motors, OSD, Blackbox et Terminal CLI. |
| **5** | **Config Assistant** | Auditeur intelligent qui analyse les réglages actuels de votre contrôleur de vol, explique le rôle de chaque paramètre et formule des recommandations pédagogiques avant toute modification. |
| **6** | **Motor Diagnostics** | Banc de test de maintenance pour vérifier le sens de rotation (CW / CCW) et le fonctionnement des moteurs M1 à M4, protégé par double confirmation et arrêt d'urgence. |
| **7** | **Camera Monitoring** | Gestion du flux vidéo brut. Permet de choisir la source (Test, USB UVC, RTSP), de surveiller le framerate (FPS), la résolution et d'effectuer des enregistrements vidéo. |
| **8** | **AI Fire Detection** | Centre opérationnel de l'intelligence artificielle YOLO. Affiche le flux vidéo annoté en direct avec boîtes englobantes, curseurs de réglage du seuil de confiance et de l'IoU, et statistiques de détection en temps réel. |
| **9** | **Detection History** | Galerie chronologique de tous les événements d'incendie ou de fumée détectés. Chaque carte présente la capture d'écran horodatée, la classe détectée, le niveau de confiance et un bouton d'export. |
| **10** | **Flight Logs** | Historique des sessions de vol, enregistrement des trames de télémétrie, suivi des alarmes et export des journaux pour analyse après-vol. |
| **11** | **Hardware Info** | Fiche technique détaillée du contrôleur SpeedyBee F405 AIO : brochage des pins (PA2, PA3, PB0, PB1 pour les moteurs), capteurs détectés et rappel des limites matérielles réelles. |
| **12** | **Connection Manager** | Passerelle de connexion centrale. Permet d'activer le mode **Simulation**, de scanner et connecter un port **USB Série (VCP)**, ou de scanner et connecter la liaison **BLE sans fil** (Bleak). |
| **13** | **Diagnostics** | Supervision de la santé du système GCS : débit de paquets réseau, latence aller-retour des WebSockets, mémoire utilisée et état des threads d'inférence IA. |
| **14** | **Settings** | Préférences utilisateur : unités de mesure (métrique/impérial), seuils d'alerte de tension de batterie basse, volume des alertes sonores et réglages d'affichage. |

---

## 8. ARBORESCENCE DU PROJET

```
fireeye-v2/
├── backend/
│   ├── app/
│   │   ├── ai/
│   │   │   └── yolo_service.py       # Moteur d'inférence Ultralytics YOLO
│   │   ├── camera/
│   │   │   └── service.py            # Adaptateurs vidéo (Test, USB, RTSP)
│   │   ├── config_auditor/
│   │   │   ├── auditor.py            # Audit et règles de configuration Betaflight
│   │   │   └── motors.py             # Contrôleur sécurisé de test moteurs
│   │   ├── msp/
│   │   │   └── protocol.py           # Décodeur et encodeur MSP v1 / v2
│   │   ├── transports/
│   │   │   ├── base.py               # Interface abstraite commune
│   │   │   ├── simulation.py         # Moteur physique de simulation
│   │   │   ├── usb_serial.py         # Adaptateur PySerial pour port COM USB
│   │   │   ├── ble.py                # Adaptateur Bluetooth Low Energy (Bleak)
│   │   │   └── manager.py            # Gestionnaire de commutation de transport
│   │   └── main.py                   # Serveur FastAPI, routes REST et WebSockets
│   ├── models/
│   │   └── best.pt                   # Poids du modèle entraîné YOLO FireEye
│   └── .venv/                        # Environnement virtuel Python 3.11
├── frontend/
│   ├── src/
│   │   ├── components/               # Composants UI (Header, Sidebar, Gauges, Layout)
│   │   ├── context/
│   │   │   └── GCSContext.tsx        # État global React (Télémétrie, WebSocket, Alertes)
│   │   ├── pages/                    # Les 14 pages complètes de l'application
│   │   │   ├── Overview.tsx
│   │   │   ├── PilotStation.tsx
│   │   │   ├── LiveTelemetry.tsx
│   │   │   ├── BetaflightConfig.tsx
│   │   │   ├── ConfigAssistant.tsx
│   │   │   ├── MotorDiagnostics.tsx
│   │   │   ├── CameraMonitoring.tsx
│   │   │   ├── AIFireDetection.tsx
│   │   │   ├── DetectionHistory.tsx
│   │   │   ├── FlightLogs.tsx
│   │   │   ├── HardwareInfo.tsx
│   │   │   ├── ConnectionManager.tsx
│   │   │   ├── Diagnostics.tsx
│   │   │   └── Settings.tsx
│   │   ├── App.tsx                   # Routage principal
│   │   └── main.tsx                  # Point d'entrée Vite
│   └── package.json
├── tools/
│   ├── ble_inspector.py              # Script d'inspection autonome GATT BLE
│   ├── serial_inspector.py           # Script d'inspection du port série USB
│   └── hardware_profile.json         # Profil matériel généré
├── start_all.bat                     # Lanceur global (Backend + Frontend)
├── start_backend.bat                 # Lanceur du backend FastAPI
└── start_frontend.bat                # Lanceur du frontend Vite
```

---

## 9. GUIDE DE DÉMARRAGE & DÉPANNAGE

### Démarrage Rapide :
1. Double-cliquez sur `start_all.bat` (ou lancez séparément `start_backend.bat` et `start_frontend.bat`).
2. Ouvrez votre navigateur sur : **`http://localhost:3000`**.
3. Par défaut, le système démarre en **Simulation Mode** (vous pouvez tester les joysticks, l'horizon artificiel et la détection IA sans matériel branché).

### Connexion au Drone Réel :
* **Via Bluetooth Low Energy (BLE)** :
  1. Branchez la batterie du drone (ou le câble USB) pour réveiller le contrôleur SpeedyBee.
  2. Rendez-vous sur la page **`12. Connection Manager`**.
  3. Cliquez sur **`Scan (Bleak)`**, sélectionnez `SpeedyBee F405 AIO [D8:BC:38:2D:CA:52]`, puis cliquez sur **`Connect BLE Drone`**.
* **Via Câble USB** :
  1. Fermez impérativement l'application *Betaflight Configurator* sur Windows (afin de libérer le port COM).
  2. Sur la page **`12. Connection Manager`**, cliquez sur **`Scan`** sous *USB SERIAL (VCP)*.
  3. Sélectionnez le port (ex. `COM3` ou `COM4`) et cliquez sur **`Connect USB Serial`**.

---

*Document généré pour le projet FIREYE V2 — Système de Contrôle Station au Sol et Détection Incendie par Drone.*
