// Auth decoration is allowed a brief intro or pointer response, not an
// indefinite animation loop. All coordinates are independent of framebuffer size.
const MOTION_MS = 1400;
const FRAME_INTERVAL_MS = 1000 / 30;
const PIXEL_BUDGET = 480_000;

export function canvasResolution(
  width: number,
  height: number,
  devicePixelRatio: number,
  quality: number,
) {
  const requested =
    Math.min(devicePixelRatio || 1, 2) * Math.min(1, Math.max(0.25, quality));
  const ratio = Math.min(
    requested,
    Math.sqrt(PIXEL_BUDGET / Math.max(1, width * height)),
  );
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
    ratio,
  };
}

interface SpringAxis {
  position: number;
  target: number;
  velocity: number;
}

function axis(): SpringAxis {
  return {position: 0.5, target: 0.5, velocity: 0};
}

function advanceSpring(axis: SpringAxis, delta: number) {
  axis.velocity =
    (axis.velocity + (axis.target - axis.position) * 110 * delta) *
    Math.exp(-15 * delta);
  axis.position += axis.velocity * delta;
}

export function createBackgroundMotion(
  start: number,
  speed: number,
  still: number,
) {
  const x = axis();
  const y = axis();
  let active = 0;
  let targetActive = 0;
  let sceneTime = 0;
  let intro = 0;
  let lastFrame = -Infinity;
  let until = start + MOTION_MS;

  const wake = (now: number) => {
    until = now + MOTION_MS;
  };
  const isAnimating = (now: number, frozen: boolean) => !frozen && now < until;
  function resetPointer() {
    const hadPointer = !!targetActive;
    targetActive = 0;
    x.target = y.target = 0.5;
    return hadPointer;
  }

  return {
    wake,
    isAnimating,
    canDraw: (now: number) => now - lastFrame >= FRAME_INTERVAL_MS - 1,
    movePointer(nextX: number, nextY: number) {
      targetActive = 1;
      x.target = nextX;
      y.target = nextY;
    },
    resetPointer,
    resetVelocity() {
      x.velocity = y.velocity = 0;
    },
    sample(now: number, frozen: boolean) {
      // Cap elapsed time after a hidden tab, so resuming cannot jump.
      const delta = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
      lastFrame = now;
      if (frozen) {
        active = 0;
        return {x: x.position, y: y.position, active, time: still, intro: 1};
      }
      sceneTime += delta * speed;
      if (isAnimating(now, frozen)) {
        intro = Math.min(1, intro + delta * 1.4);
        advanceSpring(x, delta);
        advanceSpring(y, delta);
        active += (targetActive - active) * (1 - Math.exp(-10 * delta));
      } else {
        // The final frame lands exactly at rest, even on a slow GPU.
        intro = 1;
        active = targetActive;
        x.position = x.target;
        y.position = y.target;
        x.velocity = y.velocity = 0;
      }
      return {x: x.position, y: y.position, active, time: sceneTime, intro};
    },
  };
}
