// Animated mesh-gradient background (WebGL). Four colour blobs drift on
// domain-warped paths; colours cross-fade when the palette changes.
import type { RGB } from './palette';

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `precision mediump float;
uniform vec2 uRes; uniform float uTime;
uniform vec3 uC0, uC1, uC2, uC3;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = uv; p.x *= uRes.x / uRes.y;
  float t = uTime * 0.05;
  vec2 warp = vec2(sin(p.y * 2.1 + t * 1.7 + sin(p.x * 1.3 - t)), cos(p.x * 1.7 - t * 1.3 + cos(p.y * 2.3 + t * 0.7)));
  vec2 w = p + 0.28 * warp;
  float ar = uRes.x / uRes.y;
  vec2 b0 = vec2(ar * (0.25 + 0.18 * sin(t * 1.1)), 0.30 + 0.20 * cos(t * 0.9));
  vec2 b1 = vec2(ar * (0.75 + 0.15 * cos(t * 0.8)), 0.28 + 0.22 * sin(t * 1.3));
  vec2 b2 = vec2(ar * (0.55 + 0.25 * sin(t * 0.6 + 2.0)), 0.75 + 0.15 * cos(t * 1.2));
  vec2 b3 = vec2(ar * (0.15 + 0.12 * cos(t * 1.4 + 1.0)), 0.80 + 0.12 * sin(t * 0.7));
  float d0 = exp(-2.6 * dot(w - b0, w - b0));
  float d1 = exp(-2.6 * dot(w - b1, w - b1));
  float d2 = exp(-2.2 * dot(w - b2, w - b2));
  float d3 = exp(-1.6 * dot(w - b3, w - b3));
  vec3 col = (uC0 * d0 + uC1 * d1 + uC2 * d2 + uC3 * d3) / (d0 + d1 + d2 + d3 + 0.18);
  col *= 0.82 + 0.18 * (1.0 - length(uv - 0.5));
  col += (hash(gl_FragCoord.xy + uTime) - 0.5) * 0.025;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Fluid {
  private gl: WebGLRenderingContext;
  private prog: WebGLProgram;
  private uRes: WebGLUniformLocation | null;
  private uTime: WebGLUniformLocation | null;
  private uCols: (WebGLUniformLocation | null)[];
  private from: RGB[] = [];
  private to: RGB[] = [];
  private mixStart = 0;
  private raf = 0;
  private speed: number;
  private moving = true;
  private time = 0;
  private lastFrame = performance.now();

  constructor(private canvas: HTMLCanvasElement, colors: RGB[], private scale = 0.5) {
    const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.uRes = gl.getUniformLocation(prog, 'uRes');
    this.uTime = gl.getUniformLocation(prog, 'uTime');
    this.uCols = ['uC0', 'uC1', 'uC2', 'uC3'].map((n) => gl.getUniformLocation(prog, n));
    this.from = colors;
    this.to = colors;
    this.speed = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.15 : 1;
  }

  /** Off: the colours still follow the music, but nothing drifts. */
  setMotion(on: boolean) {
    this.moving = on;
  }

  setColors(colors: RGB[]) {
    this.from = this.current();
    this.to = colors;
    this.mixStart = performance.now();
  }

  private current(): RGB[] {
    const k = Math.min(1, (performance.now() - this.mixStart) / 1500);
    const e = k * k * (3 - 2 * k);
    return this.to.map((c, i) => c.map((v, j) => this.from[i][j] + (v - this.from[i][j]) * e) as RGB);
  }

  start() {
    const frame = () => {
      this.raf = requestAnimationFrame(frame);
      this.draw();
    };
    if (!this.raf) frame();
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private draw() {
    const { gl, canvas } = this;
    const w = Math.max(1, Math.floor(canvas.clientWidth * this.scale));
    const h = Math.max(1, Math.floor(canvas.clientHeight * this.scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(this.uRes, w, h);
    const now = performance.now();
    if (this.moving) this.time += ((now - this.lastFrame) / 1000) * this.speed;
    this.lastFrame = now;
    gl.uniform1f(this.uTime, this.time);
    this.current().forEach((c, i) => gl.uniform3f(this.uCols[i], c[0] / 255, c[1] / 255, c[2] / 255));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  destroy() {
    this.stop();
    this.gl.deleteProgram(this.prog);
  }
}
