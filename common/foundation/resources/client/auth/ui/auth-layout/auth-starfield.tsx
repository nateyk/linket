import {cn} from '@ui/utils/cn';
import {useMemo} from 'react';
import {
  BackgroundCanvas,
  type BackgroundCanvasProps,
} from './background-canvas';
import './auth-starfield.css';

export interface StarfieldProps extends Omit<
  BackgroundCanvasProps,
  'scene' | 'colors' | 'palettes' | 'uniforms'
> {
  density?: number;
  depth?: number;
  direction?: number;
  glow?: number;
  haze?: number;
  hazeColors?: readonly string[];
  /** A brand-led spectrum for stars; independent of the softer haze. */
  starColors?: readonly string[];
  intensity?: number;
  size?: number;
  twinkle?: number;
  warmth?: number;
  warp?: number;
}

const STAR_COLORS = [
  'var(--be-primary)',
  'var(--auth-starfield-cyan)',
  'var(--auth-starfield-violet)',
] as const;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

// Two well-separated depth planes around a quiet central reading area.
// Stars stay inside each grid cell, so each plane evaluates one candidate
// instead of sampling four adjacent cells per pixel.
export const STARFIELD_SCENE = String.raw`
uniform vec3 uHazeColors[8];
uniform int uHazeColorsCount;
uniform vec3 uStarColors[8];
uniform int uStarColorsCount;
uniform float uDensity;
uniform float uDepth;
uniform float uDirection;
uniform float uGlow;
uniform float uHaze;
uniform float uIntensity;
uniform float uSize;
uniform float uTwinkle;
uniform float uWarmth;
uniform float uWarp;

vec4 starPlane(vec2 q, float cellSize, float seed, float crowd, float plane) {
  vec2 cell = floor(q);
  vec3 h = hash32(cell + seed);
  // A bounded aperture leaves generous spacing and prevents clipped stars.
  vec2 offset = (fract(q) - (0.25 + 0.50 * h.xy)) * cellSize * uPixelRatio;
  float distanceToStar = length(offset);
  float magnitude = h.z * h.z;
  float radius = max(0.92, uSize * uPixelRatio * (0.88 + magnitude * 1.15));
  if (distanceToStar > min(radius * 3.6, cellSize * uPixelRatio * 0.23)) return vec4(0.0);
  vec3 detail = hash32(cell + seed + 71.7);
  if (detail.z > crowd) return vec4(0.0);
  float beat = 0.5 + 0.5 * sin(uTime * (0.5 + detail.x) + detail.y * TAU);
  float core = 1.0 - smoothstep(radius * 0.28, radius * 1.25, distanceToStar);
  float halo = 1.0 - smoothstep(radius, radius * 3.0, distanceToStar);
  // Only the rare brighter points get a sharp, compact glint.
  float glint = (1.0 - smoothstep(radius * 0.12, radius * 0.52, min(abs(offset.x), abs(offset.y))))
    * (1.0 - smoothstep(radius * 0.7, radius * 2.8, distanceToStar))
    * smoothstep(0.72, 0.98, magnitude) * uGlow;
  float alpha = (core + halo * uGlow * magnitude * 0.32 + glint)
    * (0.38 + 0.54 * magnitude) * (1.0 - uTwinkle * beat)
    * mix(0.75, 1.0, plane) * mix(1.0, 1.16, uDark);
  vec3 tint = ramp(uStarColors, uStarColorsCount, detail.x * uWarmth);
  // Dark mode needs more luminance, not different hard-coded colors.
  tint = mix(tint, vec3(0.91), uDark * 0.38);
  return glow(tint, alpha);
}

vec4 scene(vec2 frag) {
  vec2 frame = frag / uResolution;
  vec2 p = centered(frag);
  vec2 lean = (uPointer.xy / uResolution - 0.5) * uPointer.z;
  vec2 way = vec2(cos(uDirection), sin(uDirection));

  // An offset elliptical arc makes the field feel composed, not like random
  // confetti. The typography zone remains almost untouched by motion.
  vec2 copyDistance = (frame - vec2(0.45, 0.53)) / vec2(0.44, 0.26);
  float edge = smoothstep(0.55, 1.50, length(copyDistance));
  vec2 orbitPoint = (frame - vec2(0.92, 0.51)) * vec2(1.0, 1.15);
  float orbit = 1.0 - smoothstep(0.035, 0.21, abs(length(orbitPoint) - 0.57));
  float arc = 0.22 + 0.68 * orbit;
  float pack = inversesqrt(max(uDensity, 0.05));
  vec4 field = vec4(0.0);
  for (int l = 0; l < 2; l++) {
    float layer = float(l);
    float cellSize = mix(42.0, 82.0, layer) * pack;
    float depth = mix(0.40, 1.0, layer) * uDepth;
    vec2 elastic = lean * (18.0 + 20.0 * depth);
    vec2 drift = way * uTime * (0.42 + uWarp) * (layer + 1.0);
    vec2 q = (p - elastic - drift) / cellSize + vec2(layer * 13.7, layer * 7.9);
    vec4 stars = starPlane(q, cellSize, 37.0 * (layer + 1.0), arc, layer);
    field = over(stars, field);
  }
  float topGlow = 1.0 - smoothstep(0.08, 0.88, length((frame - vec2(0.87, 0.90)) * vec2(1.15, 1.0)));
  float bottomGlow = 1.0 - smoothstep(0.05, 0.72, length((frame - vec2(0.14, 0.06)) * vec2(1.0, 1.2)));
  vec3 topColor = ramp(uHazeColors, uHazeColorsCount, 0.0);
  vec3 bottomColor = ramp(uHazeColors, uHazeColorsCount, 0.83);
  vec4 haze = over(glow(topColor, topGlow * uHaze * 0.19),
    glow(bottomColor, bottomGlow * uHaze * 0.14));
  return over(field * uIntensity * uIntro * mix(0.08, 1.0, edge), haze);
}
`;

export function Starfield({
  className,
  density = 1,
  depth = 0.7,
  direction = 160,
  glow = 0.5,
  haze = 0.5,
  hazeColors = STAR_COLORS,
  starColors = STAR_COLORS,
  intensity = 1,
  size = 1,
  twinkle = 0.5,
  warmth = 0.6,
  warp = 0,
  ...rest
}: StarfieldProps) {
  const palette = useMemo(
    () => ({uHazeColors: hazeColors, uStarColors: starColors}),
    [hazeColors, starColors],
  );
  const uniforms = useMemo(
    () => ({
      uDensity: density,
      uDepth: depth,
      uDirection: radians(direction),
      uGlow: glow,
      uHaze: haze,
      uIntensity: intensity,
      uSize: size,
      uTwinkle: twinkle,
      uWarmth: warmth,
      uWarp: warp,
    }),
    [
      density,
      depth,
      direction,
      glow,
      haze,
      intensity,
      size,
      twinkle,
      warmth,
      warp,
    ],
  );

  return (
    <BackgroundCanvas
      {...rest}
      className={cn('auth-starfield', className)}
      data-slot="starfield"
      scene={STARFIELD_SCENE}
      palettes={palette}
      uniforms={uniforms}
      still={8}
      fallback="var(--auth-starfield-fallback)"
    />
  );
}
