const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;
const levelsPath = path.join(__dirname, "..", "levels.js");
const sandbox = {};
const source = fs.readFileSync(levelsPath, "utf8");

vm.runInNewContext(`${source}\nthis.LEVELS = LEVELS;`, sandbox, { filename: levelsPath });

const errors = [];
const levels = sandbox.LEVELS;
const isFiniteNumber = value => typeof value === "number" && Number.isFinite(value);

function validateBounds(item, label, levelId) {
  if (![item.x, item.y, item.w, item.h].every(isFiniteNumber) || item.w <= 0 || item.h <= 0) {
    errors.push(`Level ${levelId}: ${label} must have finite coordinates and positive dimensions.`);
    return false;
  }

  if (item.x < 0 || item.y < 0 || item.x + item.w > CANVAS_WIDTH || item.y + item.h > CANVAS_HEIGHT) {
    errors.push(`Level ${levelId}: ${label} is outside the ${CANVAS_WIDTH}x${CANVAS_HEIGHT} canvas.`);
    return false;
  }

  return true;
}

if (!Array.isArray(levels) || levels.length === 0) {
  errors.push("LEVELS must be a non-empty array.");
} else {
  const ids = new Set();

  levels.forEach(level => {
    if (!level || !Number.isInteger(level.id) || ids.has(level.id)) {
      errors.push(`Level entry has a missing or duplicate integer id: ${level && level.id}.`);
    } else {
      ids.add(level.id);
    }

    const levelId = level && level.id;
    if (!isFiniteNumber(level.moveBudget) || level.moveBudget < 0 ||
        !isFiniteNumber(level.refundAmount) || level.refundAmount < 0) {
      errors.push(`Level ${levelId}: moveBudget and refundAmount must be non-negative numbers.`);
    }

    if (!level.playerStart || !isFiniteNumber(level.playerStart.x) || !isFiniteNumber(level.playerStart.y) ||
        level.playerStart.x < 0 || level.playerStart.y < 0 ||
        level.playerStart.x >= CANVAS_WIDTH || level.playerStart.y >= CANVAS_HEIGHT) {
      errors.push(`Level ${levelId}: playerStart must be inside the canvas.`);
    }

    for (const key of ["platforms", "silos", "hazards", "tachometers", "flywheels"]) {
      if (!Array.isArray(level[key]) || level[key].length === 0) {
        errors.push(`Level ${levelId}: ${key} must be a non-empty array.`);
      }
    }

    if (Array.isArray(level.platforms)) {
      if (!level.platforms.some(platform => platform.type === "floor")) {
        errors.push(`Level ${levelId}: at least one floor platform is required.`);
      }
      level.platforms.forEach((platform, index) => {
        validateBounds(platform, `platforms[${index}]`, levelId);
        if (!["floor", "steel"].includes(platform.type)) {
          errors.push(`Level ${levelId}: platforms[${index}] has unsupported type "${platform.type}".`);
        }
      });
    }

    for (const key of ["silos", "hazards", "tachometers"]) {
      if (Array.isArray(level[key])) {
        level[key].forEach((item, index) => {
          validateBounds(item, `${key}[${index}]`, levelId);
        });
      }
    }

    if (Array.isArray(level.hazards)) {
      level.hazards.forEach((hazard, index) => {
        if (!isFiniteNumber(hazard.vx) || !isFiniteNumber(hazard.minX) || !isFiniteNumber(hazard.maxX) ||
            hazard.minX < 0 || hazard.maxX > CANVAS_WIDTH || hazard.minX > hazard.maxX) {
          errors.push(`Level ${levelId}: hazards[${index}] has invalid movement bounds or velocity.`);
        } else if (hazard.vx !== 0 &&
                   (hazard.x < hazard.minX || hazard.x + hazard.w > hazard.maxX)) {
          errors.push(`Level ${levelId}: hazards[${index}] starts outside its movement bounds.`);
        }
      });
    }

    if (Array.isArray(level.tachometers)) {
      level.tachometers.forEach((tachometer, index) => {
        if (![tachometer.rpm, tachometer.targetRpm, tachometer.minRpm, tachometer.maxRpm].every(isFiniteNumber) ||
            tachometer.minRpm > tachometer.targetRpm || tachometer.targetRpm > tachometer.maxRpm ||
            tachometer.rpm < tachometer.minRpm || tachometer.rpm > tachometer.maxRpm) {
          errors.push(`Level ${levelId}: tachometers[${index}] has invalid RPM bounds or target.`);
        }
      });
    }

    if (Array.isArray(level.flywheels)) {
      const tachometers = Array.isArray(level.tachometers) ? level.tachometers : [];
      const tachometerIds = new Set(tachometers.map(tachometer => tachometer.id));
      level.flywheels.forEach((flywheel, index) => {
        if (![flywheel.x, flywheel.y, flywheel.radius, flywheel.redline].every(isFiniteNumber) ||
            flywheel.radius <= 0 || flywheel.redline <= 0 ||
            !Array.isArray(flywheel.inputs) || flywheel.inputs.length === 0) {
          errors.push(`Level ${levelId}: flywheels[${index}] has invalid geometry, redline, or inputs.`);
          return;
        }

        flywheel.inputs.forEach((input, inputIndex) => {
          if (!tachometerIds.has(input.tachometerId) || !isFiniteNumber(input.weight) || input.weight <= 0) {
            errors.push(`Level ${levelId}: flywheels[${index}].inputs[${inputIndex}] has an invalid tachometer id or weight.`);
          }
        });

        const rpm = flywheel.inputs.reduce((total, input) => {
          const tachometer = tachometers.find(tach => tach.id === input.tachometerId);
          return total + (tachometer ? tachometer.rpm * input.weight : 0);
        }, 0);
        if (!isFiniteNumber(rpm)) {
          errors.push(`Level ${levelId}: flywheels[${index}] calculation did not return a finite RPM.`);
        }
      });
    }
  });
}

if (errors.length > 0) {
  console.error(`Level validation failed with ${errors.length} error(s):`);
  errors.forEach(error => console.error(`- ${error}`));
  process.exitCode = 1;
} else {
  console.log(`Validated ${levels.length} levels (${levels.map(level => level.id).join(", ")}); no configuration errors found.`);
}
