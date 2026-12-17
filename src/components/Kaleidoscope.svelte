<script lang="ts">
  import { onDestroy } from 'svelte';
  import { sized } from '../lib/innertube/parse';
  import { player } from '../lib/player/player.svelte';
  import { settings } from '../lib/settings.svelte';
  import { look } from '../lib/theme/look.svelte';

  /**
   * The cover's colours as glass in a kaleidoscope. It turns while the music plays, gets a push from
   * every new lyric line (`kick`), follows the mouse, and a click changes the pattern.
   */
  let { src, kick = 0 }: { src: string; kick?: number } = $props();

  const PATTERNS = [6, 8, 12, 5, 16];
  let canvas = $state<HTMLCanvasElement>();
  let pattern = 0;
  let segs = PATTERNS[0];
  const aim = { x: 0, y: 0 };
  const eye = { x: 0, y: 0 };
  const glass = look.art.accent.map((c) => c / 255);
  const glass2 = look.art.second.map((c) => c / 255);
  const lead = look.art.deep.map((c) => (c / 255) * 0.6);
  let time = 0;
  let speed = 0;
  let push = 0;

  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  // The mirrors fold the picture into slices. What they show is broken glass: every shard
  // (a Voronoi cell) is one flat colour, taken from the cover where the shard lies.
  const FRAG = `precision highp float;
uniform sampler2D was,now;uniform vec2 res,eye;uniform float t,segs,fade,ready;uniform vec3 tint,tone2,lead;
vec2 turn(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}
vec2 hash(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
void main(){
  vec2 v=(gl_FragCoord.xy-.5*res)/min(res.x,res.y);
  float r=length(v),slice=6.2831853/segs;
  float a=mod(atan(v.y,v.x)+t*.1,slice);
  a=abs(a-slice*.5);
  vec2 q=r*vec2(cos(a),sin(a));
  q=turn(q,t*.09+eye.x*.9)+vec2(.3*sin(t*.07),.3*cos(t*.053))+eye.yx*.2;
  vec2 g=q*6.5,cell=floor(g),f=fract(g),near,id;
  float best=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 o=vec2(float(x),float(y)),h=hash(cell+o);
    vec2 d=o+.5+.42*sin(t*.5+6.2831*h)-f;
    float m=dot(d,d);
    if(m<best){best=m;near=d;id=cell+o;}
  }
  float edge=9.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
    vec2 o=vec2(float(x),float(y)),h=hash(cell+o);
    vec2 d=o+.5+.42*sin(t*.5+6.2831*h)-f;
    if(dot(d-near,d-near)>.0001)edge=min(edge,dot(.5*(near+d),normalize(d-near)));
  }
  vec2 k=hash(id+7.3);
  vec2 uv=1.-abs(mod(id*.137+k*.35,2.)-1.);
  vec3 c=mix(texture2D(was,uv),texture2D(now,uv),fade).rgb;
  float l=dot(c,vec3(.3,.59,.11));
  c=clamp(mix(vec3(l),c,1.45),0.,1.);
  vec3 pane=k.y>.62?tone2:tint;
  c=mix(c,pane*(.3+.95*k.x),.22+.6*(1.-smoothstep(.04,.34,l)));
  c*=.86+.3*k.y;
  float px=6.5/min(res.x,res.y);
  c=mix(lead,c,smoothstep(.028,.028+px*1.5,edge));
  gl_FragColor=vec4(c*ready,ready);
}`;

  let gl: WebGLRenderingContext | null = null;
  let u: Record<string, WebGLUniformLocation | null> = {};
  let old: WebGLTexture | null = null;
  let cur: WebGLTexture | null = null;
  let fade = 1;
  let ready = 0;

  function setup(c: HTMLCanvasElement) {
    gl = c.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) return; // the cover's flat colour shows instead
    const prog = gl.createProgram()!;
    for (const [kind, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('kaleidoscope', gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(prog, 0, 'p');
    const p = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    u = Object.fromEntries(['was', 'now', 'res', 'eye', 't', 'segs', 'fade', 'ready', 'tint', 'tone2', 'lead'].map((n) => [n, gl!.getUniformLocation(prog, n)]));
    gl.uniform1i(u.was, 0);
    gl.uniform1i(u.now, 1);
  }

  function texture(img: HTMLImageElement) {
    const g = gl!;
    const t = g.createTexture();
    g.activeTexture(g.TEXTURE2);
    g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, img);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    return t;
  }

  $effect(() => {
    if (canvas && !gl) setup(canvas);
  });

  // A new song: melt from its cover to the next one.
  $effect(() => {
    const url = sized(src, 300);
    if (!canvas || !url) return;
    let stale = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    void img.decode().then(() => {
      if (stale || !gl) return;
      if (old) gl.deleteTexture(old);
      old = cur;
      cur = texture(img);
      fade = old ? 0 : 1;
      old ??= null;
    }).catch(() => {});
    return () => (stale = true);
  });

  $effect(() => {
    if (kick) push = Math.min(push + 7, 10);
  });

  let raf = 0;
  let last = performance.now();
  const frame = (n: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (n - last) / 1000);
    last = n;
    if (!gl || !canvas || !cur) return;
    const moving = settings.motion && player.playing;
    speed += ((moving ? 1 : 0) - speed) * dt * 2;
    push *= Math.exp(-dt * 2.6);
    if (settings.motion) time += dt * (speed + push);
    segs += (PATTERNS[pattern] - segs) * (settings.motion ? Math.min(1, dt * 14) : 1);
    if (Math.abs(PATTERNS[pattern] - segs) < 0.02) segs = PATTERNS[pattern];
    eye.x += (aim.x - eye.x) * Math.min(1, dt * 3);
    eye.y += (aim.y - eye.y) * Math.min(1, dt * 3);
    fade = Math.min(1, fade + dt * 1.2);
    ready = Math.min(1, ready + dt * 2.5);
    const scale = Math.min(devicePixelRatio, 1.5);
    const w = Math.round(canvas.clientWidth * scale);
    const h = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, old ?? cur);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cur);
    gl.uniform2f(u.res, w, h);
    gl.uniform2f(u.eye, eye.x, eye.y);
    gl.uniform1f(u.t, time);
    gl.uniform1f(u.segs, segs);
    gl.uniform1f(u.fade, fade);
    gl.uniform1f(u.ready, ready);
    for (let i = 0; i < 3; i++) {
      glass[i] += (look.art.accent[i] / 255 - glass[i]) * Math.min(1, dt * 2);
      glass2[i] += (look.art.second[i] / 255 - glass2[i]) * Math.min(1, dt * 2);
      lead[i] += ((look.art.deep[i] / 255) * 0.6 - lead[i]) * Math.min(1, dt * 2);
    }
    gl.uniform3f(u.tint, glass[0], glass[1], glass[2]);
    gl.uniform3f(u.tone2, glass2[0], glass2[1], glass2[2]);
    gl.uniform3f(u.lead, lead[0], lead[1], lead[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  raf = requestAnimationFrame(frame);
  onDestroy(() => {
    cancelAnimationFrame(raf);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  });
</script>

<svelte:window onpointermove={(e) => { aim.x = (e.clientX / innerWidth) * 2 - 1; aim.y = (e.clientY / innerHeight) * 2 - 1; }} />
<button class="scope" aria-label="Change the pattern" onclick={() => { pattern = (pattern + 1) % PATTERNS.length; push = Math.min(push + 4, 10); }}>
  <canvas bind:this={canvas}></canvas>
</button>

<style>
  .scope { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  canvas { width: 100%; height: 100%; display: block; }
</style>
