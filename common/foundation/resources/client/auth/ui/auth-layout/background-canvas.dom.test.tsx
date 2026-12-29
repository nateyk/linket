/** @vitest-environment jsdom */
import {act, cleanup, fireEvent, render} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {Starfield} from './auth-starfield';

const frameCallbacks = new Map<number, FrameRequestCallback>();
let nextFrame = 0;
let clock = 0;
let mediaHandlers: Array<(event: MediaQueryListEvent) => void> = [];
let reduced = false;

function mockGL() {
  const gl = {
    VERTEX_SHADER: 35633,
    FRAGMENT_SHADER: 35632,
    COMPILE_STATUS: 35713,
    LINK_STATUS: 35714,
    COLOR_BUFFER_BIT: 16384,
    TRIANGLES: 4,
    createShader: vi.fn(() => ({id: 'shader'})),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => true),
    getShaderInfoLog: vi.fn(() => ''),
    deleteShader: vi.fn(),
    createProgram: vi.fn(() => ({id: 'program'})),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(() => ''),
    createVertexArray: vi.fn(() => ({id: 'vao'})),
    bindVertexArray: vi.fn(),
    deleteVertexArray: vi.fn(),
    useProgram: vi.fn(),
    getUniformLocation: vi.fn((_program: unknown, name: string) => ({name})),
    uniform1f: vi.fn(),
    uniform1i: vi.fn(),
    uniform2f: vi.fn(),
    uniform3f: vi.fn(),
    uniform3fv: vi.fn(),
    viewport:
      vi.fn<(x: number, y: number, width: number, height: number) => void>(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    drawArrays: vi.fn(),
    deleteProgram: vi.fn(),
  };
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: vi.fn(() => gl),
  });
  return gl;
}

beforeEach(() => {
  frameCallbacks.clear();
  nextFrame = 0;
  clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  reduced = false;
  mediaHandlers = [];
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(callback => {
      const id = ++nextFrame;
      frameCallbacks.set(id, callback as FrameRequestCallback);
      return id;
    }),
  );
  vi.stubGlobal(
    'cancelAnimationFrame',
    vi.fn(id => {
      frameCallbacks.delete(id as number);
    }),
  );
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      get matches() {
        return reduced;
      },
      addEventListener: (
        _event: string,
        fn: (event: MediaQueryListEvent) => void,
      ) => {
        mediaHandlers.push(fn);
      },
      removeEventListener: (
        _event: string,
        fn: (event: MediaQueryListEvent) => void,
      ) => {
        mediaHandlers = mediaHandlers.filter(entry => entry !== fn);
      },
    })),
  );
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      width: 640,
      height: 420,
      right: 640,
      bottom: 420,
      toJSON: () => ({}),
    }),
  );
});

afterEach(() => {
  cleanup();
  document.documentElement.style.removeProperty('--be-background');
  document.documentElement.style.removeProperty('--be-primary');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  frameCallbacks.clear();
});

test('starfield reads the active site background and primary tokens', () => {
  document.documentElement.style.setProperty('--be-background', '#0B162C');
  document.documentElement.style.setProperty('--be-primary', '#60A5FA');
  const gl = mockGL();
  render(<Starfield />);
  drawNextFrame();

  const surface = gl.uniform3fv.mock.calls.find(
    call => call[0]?.name === 'uSurface',
  )?.[1] as number[];
  expect(surface[0]).toBeCloseTo(11 / 255);
  expect(surface[1]).toBeCloseTo(22 / 255);
  expect(surface[2]).toBeCloseTo(44 / 255);
  const palette = gl.uniform3fv.mock.calls.find(
    call => call[0]?.name === 'uStarColors[0]',
  )?.[1] as Float32Array;
  expect(palette[0]).toBeCloseTo(96 / 255);
  expect(palette[1]).toBeCloseTo(165 / 255);
  expect(palette[2]).toBeCloseTo(250 / 255);
});

function drawNextFrame(advance = 34) {
  const entry = frameCallbacks.entries().next().value;
  expect(entry).toBeTruthy();
  const [id, callback] = entry!;
  frameCallbacks.delete(id);
  clock += advance;
  act(() => callback(clock));
}

test('WebGL2 shader renders a live canvas with uniforms and disposes on unmount', () => {
  const gl = mockGL();
  const {container, unmount} = render(
    <Starfield
      density={1.5}
      depth={0.9}
      glow={0.9}
      hazeColors={['#0049CC', '#006BE4', '#0097CC', '#00B585']}
      starColors={['#0049CC', '#0092F6', '#00CBE9', '#00A7AA']}
      warp={0.3}
      interactive
    />,
  );
  const root = container.querySelector(
    '[data-slot="starfield"]',
  ) as HTMLElement;
  expect(root).toBeTruthy();
  expect(root.dataset.state).toBe('loading');
  expect(gl.shaderSource).toHaveBeenCalledTimes(2);
  expect(String(gl.shaderSource.mock.calls[1][1])).toContain('uPointer');
  expect(String(gl.shaderSource.mock.calls[1][1])).toContain(
    'for (int l = 0; l < 2; l++)',
  );
  drawNextFrame();
  expect(root.dataset.state).toBe('live');
  expect(gl.drawArrays).toHaveBeenCalledWith(gl.TRIANGLES, 0, 3);
  expect(gl.viewport).toHaveBeenCalled();
  expect(gl.uniform2f).toHaveBeenCalled();
  expect(gl.uniform3fv).toHaveBeenCalled();
  const starPalette = gl.uniform3fv.mock.calls.find(
    call => call[0]?.name === 'uStarColors[0]',
  )?.[1] as Float32Array | undefined;
  expect(starPalette).toBeInstanceOf(Float32Array);
  expect(starPalette?.length).toBe(12);
  expect(starPalette?.[0]).toBeCloseTo(0);
  expect(starPalette?.[1]).toBeCloseTo(73 / 255);
  expect(starPalette?.[2]).toBeCloseTo(204 / 255);
  expect(starPalette?.[10]).toBeCloseTo(167 / 255);
  expect(gl.uniform1i.mock.calls).toContainEqual([
    {name: 'uStarColorsCount'},
    4,
  ]);
  expect(
    gl.uniform1f.mock.calls.some(
      call => call[0]?.name === 'uWarp' && call[1] === 0.3,
    ),
  ).toBe(true);
  unmount();
  expect(gl.deleteProgram).toHaveBeenCalled();
  expect(gl.deleteVertexArray).toHaveBeenCalled();
  expect(frameCallbacks.size).toBe(0);
});

test('pointer movement reaches the GPU without making the decoration intercept UI', () => {
  const gl = mockGL();
  const {container} = render(<Starfield interactive />);
  const root = container.querySelector(
    '[data-slot="starfield"]',
  ) as HTMLElement;
  expect(root.className).toContain('group/background');
  drawNextFrame();
  fireEvent.pointerMove(root.parentElement!, {clientX: 210, clientY: 180});
  drawNextFrame();
  const values = gl.uniform3f.mock.calls.filter(
    call => call[0]?.name === 'uPointer',
  );
  const last = values.at(-1);
  expect(last).toBeTruthy();
  expect(last![1]).toBeGreaterThan(0);
  expect(last![2]).toBeGreaterThan(0);
  expect(last![3]).toBeGreaterThan(0);
});

test('reduced motion freezes on one frame with pointer interaction disabled', () => {
  reduced = true;
  const gl = mockGL();
  const {container} = render(<Starfield interactive />);
  drawNextFrame();
  expect(
    (container.querySelector('[data-slot="starfield"]') as HTMLElement).dataset
      .state,
  ).toBe('still');
  expect(frameCallbacks.size).toBe(0);
  const currentPointerCalls = gl.uniform3f.mock.calls.length;
  fireEvent.pointerMove(
    container.querySelector('[data-slot="starfield"]')!.parentElement!,
    {clientX: 200, clientY: 150},
  );
  expect(gl.uniform3f.mock.calls.length).toBe(currentPointerCalls);
  expect(mediaHandlers.length).toBeGreaterThan(0);
});

test('WebGL shader compilation failure is nonfatal and retains static fallback', () => {
  const gl = mockGL();
  gl.getShaderParameter.mockReturnValue(false);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const {container} = render(<Starfield />);
  const root = container.querySelector(
    '[data-slot="starfield"]',
  ) as HTMLElement;
  expect(root.dataset.state).toBe('unsupported');
  expect(
    root.querySelector('[data-slot="background-canvas-fallback"]'),
  ).toBeTruthy();
  expect(gl.deleteShader).toHaveBeenCalled();
  expect(gl.drawArrays).not.toHaveBeenCalled();
});

test('decorative WebGL does not draw on every refresh and stops after settling', () => {
  const gl = mockGL();
  const {container} = render(<Starfield interactive />);
  const root = container.querySelector(
    '[data-slot="starfield"]',
  ) as HTMLElement;
  drawNextFrame();
  expect(gl.drawArrays).toHaveBeenCalledTimes(1);
  drawNextFrame(10);
  expect(gl.drawArrays).toHaveBeenCalledTimes(1);
  drawNextFrame(24);
  expect(gl.drawArrays).toHaveBeenCalledTimes(2);
  // Framebuffer dimensions and uniform locations are unchanged between draws.
  expect(gl.viewport).toHaveBeenCalledTimes(1);
  expect(gl.uniform2f).toHaveBeenCalledTimes(1);
  drawNextFrame(1500);
  expect(root.dataset.motion).toBe('idle');
  expect(gl.uniform1f.mock.calls).toContainEqual([{name: 'uIntro'}, 1]);
  expect(frameCallbacks.size).toBe(0);
  fireEvent.pointerMove(root.parentElement!, {clientX: 800, clientY: 800});
  expect(frameCallbacks.size).toBe(0);
  fireEvent.pointerMove(root.parentElement!, {clientX: 220, clientY: 150});
  expect(frameCallbacks.size).toBe(1);
  drawNextFrame();
  expect(root.dataset.motion).toBe('active');
  expect(gl.uniform3f.mock.calls.at(-1)![3]).toBeGreaterThan(0);
  fireEvent.pointerMove(root.parentElement!, {clientX: 800, clientY: 800});
  drawNextFrame(1500);
  expect(root.dataset.motion).toBe('idle');
  expect(frameCallbacks.size).toBe(0);
});

test('large high-density displays stay within the framebuffer pixel budget', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    width: 2400,
    height: 1800,
    right: 2400,
    bottom: 1800,
    toJSON: () => ({}),
  });
  vi.stubGlobal('devicePixelRatio', 2);
  const gl = mockGL();
  render(<Starfield quality={1} />);
  drawNextFrame();
  const [, , width, height] = gl.viewport.mock.calls[0];
  expect(Number(width) * Number(height)).toBeLessThanOrEqual(480_000);
});

test('desktop resize mounts a dormant decoration and switching back releases it', () => {
  const rect = (width: number, height: number) => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    width,
    height,
    right: width,
    bottom: height,
    toJSON: () => ({}),
  });
  const bounds = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockReturnValue(rect(0, 0));
  const gl = mockGL();
  const {container} = render(<Starfield />);
  const root = container.querySelector(
    '[data-slot="starfield"]',
  ) as HTMLElement;
  expect(root.dataset.state).toBe('dormant');
  expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled();
  bounds.mockReturnValue(rect(640, 420));
  fireEvent(window, new Event('resize'));
  drawNextFrame();
  expect(root.dataset.state).toBe('live');
  bounds.mockReturnValue(rect(0, 0));
  fireEvent(window, new Event('resize'));
  expect(root.dataset.state).toBe('dormant');
  expect(gl.deleteProgram).toHaveBeenCalled();
  expect(frameCallbacks.size).toBe(0);
});

test('losing the GPU context stops rendering and restores the nonblocking fallback', () => {
  const gl = mockGL();
  const {container} = render(<Starfield />);
  const root = container.querySelector(
    '[data-slot="starfield"]',
  ) as HTMLElement;
  drawNextFrame();
  fireEvent(root.querySelector('canvas')!, new Event('webglcontextlost'));
  expect(root.dataset.state).toBe('unsupported');
  expect(frameCallbacks.size).toBe(0);
  fireEvent.pointerMove(root.parentElement!, {clientX: 200, clientY: 150});
  expect(frameCallbacks.size).toBe(0);
  expect(gl.drawArrays).toHaveBeenCalledTimes(1);
});

test('a throwing context request degrades safely to the static background', () => {
  mockGL();
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => {
    throw new Error('GPU unavailable');
  });
  const {container} = render(<Starfield />);
  expect(
    container
      .querySelector('[data-slot="starfield"]')
      ?.getAttribute('data-state'),
  ).toBe('unsupported');
  expect(frameCallbacks.size).toBe(0);
});
