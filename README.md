# Silo-Chute Tachometer

A complete 2D HTML5 Canvas industrial puzzle platformer built with Vanilla HTML, CSS, and JavaScript.

## Folder Structure
- `index.html` – Game layout, HUD, and state screens (Main Menu, Pause, Win, Game Over)
- `style.css` – Industrial steel & hazard styling and responsive canvas scaling
- `audio.js` – Procedural Web Audio API sound effects synthesizer (no external audio assets needed)
- `levels.js` – Level 1 (Tutorial) and Level 2 (Overloaded Silo) platform, tachometer, hazard, and coupled flywheel configurations
- `game.js` – Physics engine, collision detection, movement budget logic, and 2D Canvas rendering

## How to Run in VS Code
1. Extract this `.zip` folder and open the `silo-chute-tachometer` folder in **VS Code**.
2. Option A (Recommended): Install the **Live Server** extension in VS Code, right-click `index.html`, and select **Open with Live Server**.
3. Option B: Double-click `index.html` directly to open it in any modern web browser (Chrome, Edge, Firefox).

## Controls
- **A / D** or **Left / Right Arrow**: Move player (costs 1 move per grid step) / Tune tachometer when active
- **Spacebar** or **W / Up Arrow**: Jump (costs 1 move)
- **E** or **Mouse Click**: Open/adjust Silo-Chute Tachometer
- **R**: Instant restart level
- **ESC**: Pause / Resume game
