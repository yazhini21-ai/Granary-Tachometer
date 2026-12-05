// Level definitions for Silo-Chute Tachometer
const LEVELS = [
  {
    id: 1,
    name: "Level 1 – Tutorial: The Grain Elevator",
    moveBudget: 16,
    refundAmount: 3,
    playerStart: { x: 90, y: 540 },
    tutorialHints: [
      { x: 110, y: 475, text: "1. Walk [A/D] & Jump [SPACE] up the terraced grain decks" },
      { x: 470, y: 365, text: "2. Press [E] or Click Tachometer #1 to match Target RPM (450)" },
      { x: 860, y: 245, text: "3. Calibrate Tachometer #2 (350 RPM) to bring all flywheels below Redline!" }
    ],
    platforms: [
      // Ground floor
      { x: 0, y: 620, w: 1280, h: 100, type: "floor" },
      // Terraced grain elevator tiers
      { x: 260, y: 510, w: 230, h: 24, type: "steel" },
      { x: 530, y: 420, w: 250, h: 24, type: "steel" },
      { x: 820, y: 320, w: 280, h: 24, type: "steel" },
      { x: 140, y: 340, w: 210, h: 24, type: "steel" }
    ],
    silos: [
      { x: 60, y: 120, w: 150, h: 500, label: "SILO A-1" },
      { x: 420, y: 90, w: 170, h: 530, label: "SILO A-2" },
      { x: 1060, y: 80, w: 180, h: 540, label: "SILO A-3" }
    ],
    // Clogged auger hoppers (stationary in Level 1)
    hazards: [
      { x: 580, y: 582, w: 68, h: 38, vx: 0, minX: 580, maxX: 580, label: "CLOGGED AUGER" }
    ],
    tachometers: [
      {
        id: "T-01",
        label: "CHUTE TACHOMETER #1",
        x: 615,
        y: 356,
        w: 48,
        h: 64,
        rpm: 650,
        targetRpm: 450,
        minRpm: 200,
        maxRpm: 900,
        matched: false
      },
      {
        id: "T-02",
        label: "CHUTE TACHOMETER #2",
        x: 930,
        y: 256,
        w: 48,
        h: 64,
        rpm: 600,
        targetRpm: 350,
        minRpm: 200,
        maxRpm: 900,
        matched: false
      }
    ],
    // Coupled Flywheels calculate live RPM from tachometer outputs
    flywheels: [
      {
        id: "FW-1",
        label: "PRIMARY DRIVE FLYWHEEL",
        x: 330,
        y: 190,
        radius: 56,
        redline: 550,
        inputs: [
          { tachometerId: "T-01", weight: 0.75 },
          { tachometerId: "T-02", weight: 0.25 }
        ]
      },
      {
        id: "FW-2",
        label: "SEPARATOR FLYWHEEL",
        x: 780,
        y: 150,
        radius: 64,
        redline: 500,
        inputs: [
          { tachometerId: "T-01", weight: 0.35 },
          { tachometerId: "T-02", weight: 0.70 }
        ]
      }
    ]
  },
  {
    id: 2,
    name: "Level 2 – Final Challenge: The Overloaded Silo",
    moveBudget: 15,
    refundAmount: 3,
    playerStart: { x: 70, y: 540 },
    tutorialHints: [
      { x: 95, y: 475, text: "WARNING: Tight move budget! Exact tachometer matches refund +3 moves." }
    ],
    platforms: [
      { x: 0, y: 620, w: 1280, h: 100, type: "floor" },
      { x: 190, y: 515, w: 210, h: 22, type: "steel" },
      { x: 460, y: 430, w: 220, h: 22, type: "steel" },
      { x: 740, y: 500, w: 220, h: 22, type: "steel" },
      { x: 960, y: 390, w: 230, h: 22, type: "steel" },
      { x: 640, y: 290, w: 240, h: 22, type: "steel" },
      { x: 250, y: 270, w: 250, h: 22, type: "steel" }
    ],
    silos: [
      { x: 40, y: 90, w: 140, h: 530, label: "SILO B-1" },
      { x: 490, y: 70, w: 160, h: 550, label: "SILO B-2" },
      { x: 1080, y: 70, w: 160, h: 550, label: "SILO B-3" }
    ],
    // Moving and stationary clogged auger hoppers
    hazards: [
      { x: 440, y: 582, w: 72, h: 38, vx: 135, minX: 390, maxX: 820, label: "AUGER JAM" },
      { x: 750, y: 462, w: 66, h: 38, vx: 95, minX: 745, maxX: 890, label: "AUGER JAM" },
      { x: 300, y: 232, w: 64, h: 38, vx: 0, minX: 300, maxX: 300, label: "CLOGGED HOPPER" }
    ],
    tachometers: [
      {
        id: "T-01",
        label: "LOWER CHUTE TACH #1",
        x: 530,
        y: 366,
        w: 48,
        h: 64,
        rpm: 750,
        targetRpm: 425,
        minRpm: 200,
        maxRpm: 950,
        matched: false
      },
      {
        id: "T-02",
        label: "EAST ELEVATOR TACH #2",
        x: 1050,
        y: 326,
        w: 48,
        h: 64,
        rpm: 700,
        targetRpm: 375,
        minRpm: 200,
        maxRpm: 950,
        matched: false
      },
      {
        id: "T-03",
        label: "UPPER MAINFOLD TACH #3",
        x: 735,
        y: 226,
        w: 48,
        h: 64,
        rpm: 675,
        targetRpm: 400,
        minRpm: 200,
        maxRpm: 950,
        matched: false
      }
    ],
    flywheels: [
      {
        id: "FW-1",
        label: "INTAKE FLYWHEEL",
        x: 240,
        y: 155,
        radius: 52,
        redline: 520,
        inputs: [
          { tachometerId: "T-01", weight: 0.65 },
          { tachometerId: "T-03", weight: 0.35 }
        ]
      },
      {
        id: "FW-2",
        label: "TRANSFER FLYWHEEL",
        x: 585,
        y: 145,
        radius: 60,
        redline: 500,
        inputs: [
          { tachometerId: "T-01", weight: 0.35 },
          { tachometerId: "T-02", weight: 0.35 },
          { tachometerId: "T-03", weight: 0.35 }
        ]
      },
      {
        id: "FW-3",
        label: "DISCHARGE FLYWHEEL",
        x: 965,
        y: 155,
        radius: 54,
        redline: 510,
        inputs: [
          { tachometerId: "T-02", weight: 0.65 },
          { tachometerId: "T-03", weight: 0.40 }
        ]
      }
    ]
  }
];
