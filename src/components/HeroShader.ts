// Lazy-loaded. Drifting ember particles that read as light; capped DPR, paused off-screen/hidden.
import { Renderer, Camera, Geometry, Program, Mesh } from "ogl";

export function mountHero(host: HTMLElement): () => void {
  const weak = (navigator.hardwareConcurrency || 4) <= 6;
  const renderer = new Renderer({ alpha: true, dpr: Math.min(devicePixelRatio || 1, weak ? 1 : 1.5) });
  const gl = renderer.gl;
  gl.clearColor(0, 0, 0, 0);
  const canvas = gl.canvas as HTMLCanvasElement;
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
  host.appendChild(canvas);

  const camera = new Camera(gl, { fov: 45 });
  camera.position.z = 6;
  const n = weak ? 350 : 600;
  const pos = new Float32Array(n * 3), rnd = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos.set([(Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4], i * 3);
    rnd.set([Math.random(), Math.random(), Math.random()], i * 3);
  }
  const geometry = new Geometry(gl, { position: { size: 3, data: pos }, random: { size: 3, data: rnd } });
  const program = new Program(gl, {
    vertex: `attribute vec3 position; attribute vec3 random; uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix; uniform float uTime; varying float vA;
      void main(){ vec3 p = position; p.y += sin(uTime*.3+random.x*6.28)*.35 + mod(uTime*.05*(.4+random.y)+random.z*6.,6.)-3.; p.x += cos(uTime*.2+random.y*6.28)*.3;
      vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = (2.+random.z*5.)*(6./-mv.z); vA = .25+.75*random.x; }`,
    fragment: `precision mediump float; varying float vA; void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor = vec4(1.,.7,.33,(1.-d*2.)*vA); }`,
    uniforms: { uTime: { value: 0 } }, transparent: true, depthTest: false,
  });
  const mesh = new Mesh(gl, { mode: gl.POINTS, geometry, program });
  const resize = () => { renderer.setSize(host.clientWidth, host.clientHeight); camera.perspective({ aspect: host.clientWidth / Math.max(host.clientHeight, 1) }); };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(host);

  let raf = 0, visible = true; const t0 = performance.now();
  const frame = () => { program.uniforms.uTime.value = (performance.now() - t0) / 1000; renderer.render({ scene: mesh, camera }); raf = requestAnimationFrame(frame); };
  const run = () => { cancelAnimationFrame(raf); if (visible && !document.hidden) raf = requestAnimationFrame(frame); };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }); io.observe(host);
  document.addEventListener("visibilitychange", run);
  run();
  return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", run); canvas.remove(); };
}
