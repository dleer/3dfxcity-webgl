// 3Dfx City - WebGL2 viewer for the original Newfire Torch VRML world.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const arr = (v) => (v === undefined || v === null ? [] : (Array.isArray(v) ? v : [v]));
  const isNodeArr = (v) => Array.isArray(v);

  // ------------------------------------------------------------------ math (column-major)
  const M4 = {
    ident(o) { o.fill(0); o[0] = o[5] = o[10] = o[15] = 1; return o; },
    copy(o, a) { o.set(a); return o; },
    mul(o, a, b) {
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7],
        a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
      for (let c = 0; c < 4; c++) {
        const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
        o[c * 4] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
        o[c * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
        o[c * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
        o[c * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
      }
      return o;
    },
    translate(o, x, y, z) { // o = o * T
      o[12] += o[0] * x + o[4] * y + o[8] * z; o[13] += o[1] * x + o[5] * y + o[9] * z;
      o[14] += o[2] * x + o[6] * y + o[10] * z; o[15] += o[3] * x + o[7] * y + o[11] * z;
    },
    scale(o, x, y, z) {
      for (let i = 0; i < 4; i++) { o[i] *= x; o[4 + i] *= y; o[8 + i] *= z; }
    },
    rotate(o, x, y, z, ang) { // o = o * R(axis, ang)
      const l = Math.hypot(x, y, z); if (l < 1e-9 || ang === 0) return;
      x /= l; y /= l; z /= l;
      const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
      const r00 = t * x * x + c, r01 = t * x * y - s * z, r02 = t * x * z + s * y;
      const r10 = t * x * y + s * z, r11 = t * y * y + c, r12 = t * y * z - s * x;
      const r20 = t * x * z - s * y, r21 = t * y * z + s * x, r22 = t * z * z + c;
      for (let i = 0; i < 4; i++) {
        const c0 = o[i], c1 = o[4 + i], c2 = o[8 + i];
        o[i] = c0 * r00 + c1 * r10 + c2 * r20;
        o[4 + i] = c0 * r01 + c1 * r11 + c2 * r21;
        o[8 + i] = c0 * r02 + c1 * r12 + c2 * r22;
      }
    },
    perspective(o, fovy, aspect, n, f) {
      const t = 1 / Math.tan(fovy / 2);
      o.fill(0); o[0] = t / aspect; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    },
    invert(o, a) {
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7],
        a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
      const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10,
        b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12,
        b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30,
        b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
      let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      if (!det) return false; det = 1 / det;
      o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
      o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
      o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
      o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
      o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
      o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
      o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
      o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
      return true;
    }
  };

  function localMatrix(n, o) {
    const f = n.fields;
    M4.ident(o);
    const t = f.translation, c = f.center, r = f.rotation, s = f.scale, so = f.scaleOrientation;
    if (t) M4.translate(o, t[0], t[1], t[2]);
    if (c) M4.translate(o, c[0], c[1], c[2]);
    if (r) M4.rotate(o, r[0], r[1], r[2], r[3]);
    if (s) {
      if (so) M4.rotate(o, so[0], so[1], so[2], so[3]);
      M4.scale(o, s[0], s[1], s[2]);
      if (so) M4.rotate(o, so[0], so[1], so[2], -so[3]);
    }
    if (c) M4.translate(o, -c[0], -c[1], -c[2]);
    return o;
  }

  // ------------------------------------------------------------------ world data
  const world = {
    docs: {}, protos: {}, routes: [], routeNodes: new Set(), main: null,
    sensors: [], timeSensors: new Set(), viewpoints: [], fog: null, nav: null,
    time: 0, frame: 0
  };
  window.__world = world;

  function setStatus(t) { $('loadmsg').textContent = t; }
  const tick = () => new Promise(r => setTimeout(r, 0));

  async function loadWorld() {
    const names = Object.keys(window.PACK_WRL);
    for (let i = 0; i < names.length; i++) {
      setStatus('Parsing ' + names[i] + ' (' + (i + 1) + '/' + names.length + ')');
      await tick();
      world.docs[names[i]] = VRML.parseDoc(window.PACK_WRL[names[i]], names[i]);
    }
    for (const d of Object.values(world.docs)) {
      for (const p of Object.values(d.protos)) if (p.body) world.protos[p.name] = p;
    }
    world.main = world.docs['downtown.wrl'];
    for (const r of world.main.routes) registerRoute(r);
    for (const n of world.main.nodes) {
      if (n.type === 'Viewpoint') world.viewpoints.push(n);
      else if (n.type === 'Fog') world.fog = n;
      else if (n.type === 'NavigationInfo') world.nav = n;
    }
  }

  function registerRoute(r) {
    world.routes.push(r);
    if (r.toField.startsWith('set_')) r.toField = r.toField.slice(4);
    world.routeNodes.add(r.to);
    r.to._anim = true; // target transform changes at runtime
    if (r.from.type === 'TimeSensor') world.timeSensors.add(r.from);
    if (r.to.type === 'TimeSensor' && r.toField === 'startTime' &&
        (r.fromField === 'enterTime' || r.fromField === 'touchTime')) {
      (r.from._fire || (r.from._fire = [])).push(r.to);
      world.timeSensors.add(r.to);
    }
  }

  function getInst(n) {
    if (n._inst) return n._inst;
    const proto = world.protos[n.type];
    if (!proto) { n._inst = null; return null; }
    const inst = VRML.instantiate(proto, n.fields);
    inst.node = n;
    n._inst = inst;
    for (const r of inst.routes) registerRoute(r);
    return inst;
  }

  // ------------------------------------------------------------------ GL setup
  const canvas = $('c');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { setStatus('WebGL2 is not available in this browser.'); throw new Error('no webgl2'); }

  // VRML97 lighting: ambient (light.ambientIntensity * material.ambientIntensity) + diffuse, per scoped light.
  // Evaluated per vertex (Gouraud) like the original Voodoo2 path; the fragment shader uses it per pixel when uVertexLit < 0.5.
  const LIGHT_GLSL = `
uniform float uAttScale; uniform vec3 uCam; uniform vec3 uSpecColor; uniform float uShine; uniform vec3 uAmbient; uniform float uDirGain; uniform float uMatAmb; uniform float uVertexLit;
uniform int uNL; uniform vec4 uLT[20]; uniform vec3 uLC[20]; uniform vec4 uLS[20]; uniform vec4 uLA[20]; uniform vec3 uLAm[20]; uniform float uLB[20];
vec3 gSpec = vec3(0.0); // specular sum of the last lighting() call: modern per-pixel mode only, not multiplied by the texture
vec3 lighting(vec3 W, vec3 N) {
  gSpec = vec3(0.0);
  bool shiny = uVertexLit <= 0.5 && dot(uSpecColor, uSpecColor) > 0.0;
  vec3 lt = uAmbient;
  for (int i = 0; i < 20; i++) {
    if (i >= uNL) break;
    float ty = uLT[i].w; vec3 L; float k = 1.0;
    if (ty < 1.5) { L = normalize(-uLT[i].xyz); }
    else {
      vec3 d = uLT[i].xyz - W; float dist = length(d); L = d / max(dist, 1e-4);
      if (uLA[i].w > 0.0 && dist > uLA[i].w) continue;
      float dd = dist * uAttScale; // distance scale of the VRML attenuation polynomial (1 = per spec; the capture needs ~0.35, see README)
      k = 1.0 / max(uLA[i].x + uLA[i].y * dd + uLA[i].z * dd * dd, 1.0);
      // per pixel a light would end in a visible circle at its radius, so the modern look fades the last quarter out
      if (uVertexLit <= 0.5 && uLA[i].w > 0.0) k *= 1.0 - smoothstep(0.75 * uLA[i].w, uLA[i].w, dist);
      if (ty > 2.5) {
        // VRML97: full strength inside beamWidth (uLB), then linear in the ANGLE out to cutOffAngle (uLS.w)
        float ang = acos(clamp(dot(-L, normalize(uLS[i].xyz)), -1.0, 1.0));
        if (ang > uLS[i].w) continue;
        k *= clamp((uLS[i].w - ang) / max(uLS[i].w - uLB[i], 1e-4), 0.0, 1.0);
      }
    }
    float nl = max(dot(N, L), 0.0);
    lt += uLAm[i] * uMatAmb * k + uLC[i] * nl * k * uDirGain;
    if (shiny && nl > 0.0) gSpec += uLC[i] * uSpecColor * pow(max(dot(N, normalize(L + normalize(uCam - W))), 0.0), max(uShine * 128.0, 1.0)) * k * uDirGain;
  }
  return lt;
}`;
  const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUV; layout(location=3) in vec3 aColor;
uniform mat4 uVP; uniform mat4 uM; uniform mat3 uNM; uniform mat3 uTT;
${LIGHT_GLSL}
out vec3 vW; out vec3 vN; out vec2 vUV; out vec3 vLt; out float vLtW; out vec3 vColor;
void main(){ vec4 w=uM*vec4(aPos,1.0); vW=w.xyz; vN=uNM*aNrm; vColor=aColor; vUV=(uTT*vec3(aUV,1.0)).xy;
  gl_Position=uVP*w;
  // The card interpolated vertex colours linearly in screen space (only texture coordinates were perspective-correct);
  // multiplying by w here and dividing per fragment reproduces that. Vertex colours were clamped to 1 like any 8-bit colour.
  vLtW = gl_Position.w;
  vLt = uVertexLit > 0.5 ? min(lighting(vW, normalize(vN)), vec3(1.0)) * vLtW : vec3(0.0); }`;
  const FS = `#version 300 es
precision highp float; precision highp int;
in vec3 vW; in vec3 vN; in vec2 vUV;
uniform sampler2D uTex; uniform bool uHasTex;
uniform vec3 uDiffuse; uniform vec3 uEmissive; uniform float uTransp; uniform float uCutoff;
uniform vec3 uFogColor; uniform float uFogRange; uniform bool uHasColor;
uniform float uLitMix; uniform float uExposure; uniform float uUnlit; uniform float uDither;
uniform vec3 uFwd; uniform float uDepthFog; uniform sampler2D uDst; uniform float uBlendDst;
in vec3 vLt; in float vLtW; in vec3 vColor;
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
${LIGHT_GLSL}
out vec4 oc;
void main(){
  vec4 t = uHasTex ? texture(uTex, vUV) : vec4(1.0);
  float a = t.a * (1.0 - uTransp);
  if (a < uCutoff) discard;
  vec3 base = uHasTex ? t.rgb : (uHasColor ? vColor : uDiffuse);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 lt = uVertexLit > 0.5 ? vLt / vLtW : min(lighting(vW, N), vec3(1.0));
  float lm = uLitMix * (1.0 - uUnlit);
  vec3 col = clamp(base * mix(vec3(1.0), lt * uExposure, lm) + gSpec * lm + uEmissive, 0.0, 1.0); // clamp before fog, as the hardware did; gSpec stays 0 in vertex-lit mode
  // Voodoo fog is a function of depth (W) along the view axis, not of radial distance
  float dist = uDepthFog > 0.5 ? max(dot(vW - uCam, uFwd), 0.0) : length(vW - uCam);
  float f = clamp((uFogRange - dist) / uFogRange, 0.0, 1.0);
  col = mix(uFogColor, col, f);
  if (uDither > 0.5) { // Voodoo2 16-bit framebuffer: RGB565 with a 4x4 ordered dither
    if (uBlendDst > 0.5) {
      // Alpha blend as the card does it: read the 565 pixel back (already expanded to 8 bit), blend in 8-bit, THEN dither and write 565.
      vec3 d = texelFetch(uDst, ivec2(gl_FragCoord.xy), 0).rgb;
      col = floor(mix(d, col, a) * 255.0 + 0.5) / 255.0;
    }
    int bx = int(mod(gl_FragCoord.x, 4.0)), by = int(mod(gl_FragCoord.y, 4.0));
    float th = (BAYER[by * 4 + bx] + 0.5) / 16.0;
    vec3 lv = vec3(31.0, 63.0, 31.0);
    col = floor(col * lv + th) / lv;
    if (uBlendDst > 0.5) a = 1.0; // GL blending is off for this pass; the blend above already happened
  }
  oc = vec4(col, a);
}`;
  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = {};
  ['uVP', 'uM', 'uNM', 'uTT', 'uTex', 'uHasTex', 'uDiffuse', 'uEmissive', 'uTransp', 'uCutoff', 'uCam', 'uFogColor', 'uFogRange',
    'uAmbient', 'uLitMix', 'uDirGain', 'uMatAmb', 'uExposure', 'uUnlit', 'uDither', 'uFwd', 'uDepthFog', 'uDst', 'uBlendDst', 'uAttScale', 'uSpecColor', 'uShine', 'uHasColor', 'uVertexLit', 'uNL', 'uLT', 'uLC', 'uLS', 'uLA', 'uLAm', 'uLB'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  // ------------------------------------------------------------------ textures
  const texCache = new Map();
  const whiteTex = (() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); return t; })();

  // 256-colour palettes (NfTexturePalette): the original Torch/Voodoo2 path stored textures as 8-bit paletted.
  const palCache = new Map();
  function getPalette(node) { // -> {rgb:Uint8Array(768), lut:Uint8Array(32768)} or null
    if (!node || !node.fields || !Array.isArray(node.fields.colors)) return null;
    if (node._pal) return node._pal;
    const cols = node.fields.colors.slice(3);
    const n = Math.min(256, cols.length);
    const rgb = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) { rgb[i * 3] = (cols[i] >> 16) & 255; rgb[i * 3 + 1] = (cols[i] >> 8) & 255; rgb[i * 3 + 2] = cols[i] & 255; }
    const lut = new Uint8Array(32768);
    for (let c = 0; c < 32768; c++) {
      const r = ((c >> 10) & 31) * 255 / 31, g = ((c >> 5) & 31) * 255 / 31, b = (c & 31) * 255 / 31;
      let best = 0, bd = 1e12;
      for (let i = 0; i < n; i++) {
        const dr = r - rgb[i * 3], dg = g - rgb[i * 3 + 1], db = b - rgb[i * 3 + 2];
        const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11; // perceptual weights
        if (d < bd) { bd = d; best = i; }
      }
      lut[c] = best;
    }
    return (node._pal = { rgb, lut });
  }
  // Textures are handled as raw RGBA arrays, never through a 2D canvas: a canvas stores premultiplied pixels, which turns the colour
  // under transparent texels black and gave glows and beams a dark fringe.
  function readPixels(img) {
    const t = gl.createTexture(), fb = gl.createFramebuffer(), d = new Uint8Array(img.width * img.height * 4);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.readPixels(0, 0, img.width, img.height, gl.RGBA, gl.UNSIGNED_BYTE, d);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb); gl.deleteTexture(t);
    return { width: img.width, height: img.height, data: d };
  }
  function uploadTex(levels, repeatS, repeatT, anisotropic) { // one level: the GPU builds the mipmaps; several: used as given
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    levels.forEach((l, i) => gl.texImage2D(gl.TEXTURE_2D, i, gl.RGBA, l.width, l.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, l.data));
    if (levels.length === 1) gl.generateMipmap(gl.TEXTURE_2D);
    if (anisotropic && aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeatS === false ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeatT === false ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    return t;
  }

  // Voodoo2 texture memory formats: opaque -> RGB565; cut-out -> ARGB1555 (binary alpha) or ARGB4444 (smooth alpha). 8-bit palettes stay as palettes.
  function quant16(src, hasAlpha, partialAlpha) {
    const d = src.data.slice();
    // 4x4 ordered dither while converting 24-bit -> 16-bit (texus-style conversion); plain rounding bands badly on smooth gradients.
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const W = src.width;
    const q = (v, n, t) => Math.min(n, Math.max(0, Math.floor(v * n / 255 + t))) * 255 / n;
    for (let i = 0, px = 0; i < d.length; i += 4, px++) {
      const t = (B[(((px / W) | 0) & 3) * 4 + ((px % W) & 3)] + 0.5) / 16;
      if (!hasAlpha) { d[i] = q(d[i], 31, t); d[i + 1] = q(d[i + 1], 63, t); d[i + 2] = q(d[i + 2], 31, t); }
      else if (partialAlpha) { d[i] = q(d[i], 15, t); d[i + 1] = q(d[i + 1], 15, t); d[i + 2] = q(d[i + 2], 15, t); d[i + 3] = q(d[i + 3], 15, t); }
      else { d[i] = q(d[i], 31, t); d[i + 1] = q(d[i + 1], 31, t); d[i + 2] = q(d[i + 2], 31, t); d[i + 3] = d[i + 3] > 127 ? 255 : 0; }
    }
    return { width: src.width, height: src.height, data: d };
  }
  // The card needed power-of-two textures no larger than 256 (nine here are not power-of-two).
  const cardSize = (n) => { let p = 1; while (p < n && p < 256) p *= 2; return p; };
  function resample(src, w, h) { // bilinear
    if (src.width === w && src.height === h) return src;
    const d = new Uint8Array(w * h * 4), s = src.data, sw = src.width, sh = src.height;
    for (let y = 0; y < h; y++) {
      const fy = Math.max(0, (y + 0.5) * sh / h - 0.5), y0 = fy | 0, y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < w; x++) {
        const fx = Math.max(0, (x + 0.5) * sw / w - 0.5), x0 = fx | 0, x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
        for (let c = 0; c < 4; c++) {
          const a = s[(y0 * sw + x0) * 4 + c], b = s[(y0 * sw + x1) * 4 + c], e = s[(y1 * sw + x0) * 4 + c], f = s[(y1 * sw + x1) * 4 + c];
          d[(y * w + x) * 4 + c] = Math.round((a + (b - a) * tx) * (1 - ty) + (e + (f - e) * tx) * ty);
        }
      }
    }
    return { width: w, height: h, data: d };
  }
  function mipChain(src) { // full-precision levels down to 1x1 (as TexUS built them, before reducing each to the card's format)
    let l = resample(src, cardSize(src.width), cardSize(src.height));
    const out = [l];
    while (l.width > 1 || l.height > 1) { l = resample(l, Math.max(1, l.width >> 1), Math.max(1, l.height >> 1)); out.push(l); }
    return out;
  }
  function palettize(src, pal) { // snap every pixel to the nearest colour of the texture's 256-colour palette
    const d = src.data.slice();
    for (let i = 0; i < d.length; i += 4) {
      const k = pal.lut[((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)] * 3;
      d[i] = pal.rgb[k]; d[i + 1] = pal.rgb[k + 1]; d[i + 2] = pal.rgb[k + 2];
    }
    return { width: src.width, height: src.height, data: d };
  }
  // Colour under fully transparent texels is usually black. Bilinear filtering and mipmaps average it into the visible edge as a dark rim,
  // so (true-colour path only) it is replaced by the colour of the nearest visible texels. Alpha is untouched.
  function bleedAlpha(src) {
    const w = src.width, h = src.height, d = new Uint8Array(src.data), known = new Uint8Array(w * h);
    let todo = 0;
    for (let i = 0; i < w * h; i++) { if (d[i * 4 + 3] > 0) known[i] = 1; else todo++; }
    if (!todo || todo === w * h) return src;
    for (let pass = 0; pass < 64 && todo > 0; pass++) {
      const add = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (known[i]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
          if (j >= 0 && known[j]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; n++; }
        }
        if (n) add.push(i, (r / n) | 0, (g / n) | 0, (b / n) | 0);
      }
      for (let q = 0; q < add.length; q += 4) { const i = add[q]; d[i * 4] = add[q + 1]; d[i * 4 + 1] = add[q + 2]; d[i * 4 + 2] = add[q + 3]; known[i] = 1; todo--; }
    }
    return { width: w, height: h, data: d };
  }
  function texVariant(tex) { // GL texture for the current palette / 16-bit options (built lazily)
    // Palettized textures were P8 / AP88 on the card: 8-bit indices into a 24-bit palette, not 16-bit texels, so they skip RGB565/ARGB4444.
    const k = opts.palette && tex.pal ? 1 : (opts.tex16 ? 2 : 0); // 0 = the original true-colour texture (the only one filtered anisotropically)
    let v = tex.vars[k];
    if (!v) {
      if (k === 0) v = uploadTex([tex.hasAlpha ? bleedAlpha(tex.c) : tex.c], tex.rs, tex.rt, true);
      else v = uploadTex(mipChain(tex.c).map(l => k === 1 ? palettize(l, tex.pal) : quant16(l, tex.hasAlpha, tex.partialAlpha)), tex.rs, tex.rt);
      tex.vars[k] = v;
    }
    return v;
  }
  function getTexture(urls, repeatS, repeatT, palNode) {
    let key = null;
    for (const u of arr(urls)) {
      const base = String(u).replace(/\\/g, '/').split('/').pop().toLowerCase();
      if (window.PACK_TEX[base]) { key = base; break; }
    }
    if (!key) return null;
    const ck = key + (repeatS === false ? 'S' : '') + (repeatT === false ? 'T' : '') + '|' + (palNode && palNode.def || '');
    if (texCache.has(ck)) return texCache.get(ck);
    // vars: GL texture variants (0 true colour, 1 palettized, 2 16-bit); c: the pixel array they are built from
    const tex = { vars: [null, null, null], c: null, pal: null, rs: repeatS, rt: repeatT, ready: false, hasAlpha: false, partialAlpha: false, name: key };
    texCache.set(ck, tex);
    const img = new Image();
    img.onload = () => {
      const c = readPixels(img);
      if (/\.(png|gif)$/.test(key)) {
        for (let i = 3; i < c.data.length; i += 4) {
          if (c.data[i] < 250) { tex.hasAlpha = true; if (c.data[i] > 5) { tex.partialAlpha = true; break; } }
        }
      }
      tex.c = c;
      tex.pal = getPalette(palNode);
      lastTex = undefined; // uploading moved the texture binding
      tex.ready = true;
    };
    img.src = window.PACK_TEX[key];
    return tex;
  }

  // ------------------------------------------------------------------ meshes
  function getGeom(shape) {
    if (shape._geom !== undefined) return shape._geom;
    let g = null;
    const geo = shape.fields.geometry;
    if (geo && geo.type === 'IndexedFaceSet') g = Geom.buildIFS(geo);
    shape._geom = g;
    return g;
  }
  function getMesh(shape) {
    if (shape._mesh !== undefined) return shape._mesh;
    const g = getGeom(shape);
    if (!g || !g.count) { shape._mesh = null; return null; }
    const buf = new Float32Array(g.count * 8);
    for (let i = 0; i < g.count; i++) {
      buf.set(g.pos.subarray(i * 3, i * 3 + 3), i * 8);
      buf.set(g.nrm.subarray(i * 3, i * 3 + 3), i * 8 + 3);
      buf[i * 8 + 6] = g.uv[i * 2] || 0; buf[i * 8 + 7] = g.uv[i * 2 + 1] || 0;
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
    if (g.col) {
      const cb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, g.col, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    // appearance
    const ap = shape.fields.appearance; const af = ap && ap.fields ? ap.fields : {};
    const mat = af.material && af.material.fields ? af.material.fields : {};
    const tn = af.texture && af.texture.fields ? af.texture : null;
    let palNode = null;
    if (tn && tn.fields.palette) { // `palette IS name` (inside a PROTO: same palettes are passed to every instance) or a direct node
      const pf = tn.fields.palette;
      palNode = pf.IS !== undefined ? world.main.defs.get(pf.IS) : pf;
    }
    const tex = tn ? getTexture(tn.fields.url, tn.fields.repeatS, tn.fields.repeatT, palNode) : null;
    const d = mat.diffuseColor || [0.8, 0.8, 0.8];
    const e = mat.emissiveColor || [0, 0, 0];
    const mesh = {
      vao, count: g.count, tex, solid: g.solid, geom: g, hasColor: !!g.col,
      spec: mat.specularColor || [0, 0, 0], shine: typeof mat.shininess === 'number' ? mat.shininess : 0.2,
      unlit: !!(tex && /^(search|lampglow|lampspot)\./.test(tex.name)), // light shafts / glow sprites are full-bright in the original
      // glow sprites / light shafts keep the texture's own colour: adding the material's emissive (1,1,1) turned the pale-yellow halo white
      diffuse: d, emissive: (tex && /^(search|lampglow|lampspot)\./.test(tex.name)) ? [0, 0, 0] : e, ambI: typeof mat.ambientIntensity === 'number' ? mat.ambientIntensity : 0.2, transp: typeof mat.transparency === 'number' ? mat.transparency : 0,
      cx: (g.bmin[0] + g.bmax[0]) / 2, cy: (g.bmin[1] + g.bmax[1]) / 2, cz: (g.bmin[2] + g.bmax[2]) / 2,
      r: Math.hypot(g.bmax[0] - g.bmin[0], g.bmax[1] - g.bmin[1], g.bmax[2] - g.bmin[2]) / 2,
      tt: af.textureTransform || null
    };
    // Voodoo2 capture: the halo is fainter than the sprite's own alpha (measured about 0.7x: ~0.34 next to the globe).
    if (tex && tex.name === 'lampglow.png') mesh.glow = true;
    shape._mesh = mesh;
    return mesh;
  }

  // ------------------------------------------------------------------ camera / state
  const cam = { x: -10, y: 1.83, z: -32, yaw: Math.PI, pitch: 0 };
  const avatar = { radius: 0.25, eye: 1.65, step: 0.8 };
  const DEFAULTS = { collide: true, lit: 1, fog: true, help: true, dprCap: 2, scaleSet: false, palette: false, vertexLit: false, retro: false, dither: false, tex16: false, filter22: false, depthFog: false };
  const opts = Object.assign({}, DEFAULTS);
  // Options that together make up the "Voodoo2 mode" master switch
  const AUTH = ['vertexLit', 'palette', 'tex16', 'retro', 'dither', 'filter22', 'depthFog'];
  const tune = { ambient: 0.0, dirGain: 1.0, exposure: 1.0, lightAmb: 0, farGain: 0.1, attScale: 0.35, glowGain: 0.85 }; // lighting calibration (adjustable at runtime via __dbg.tune)
  const view = { tan: Math.tan(0.785398 / 2), aspect: 1 }; // updated each frame, used for tap picking
  const VP = new Float32Array(16), PM = new Float32Array(16), VM = new Float32Array(16);
  let FAR = 63;
  const planes = new Float32Array(24);
  const camFwd = [0, 0, -1];

  function extractPlanes(m) {
    const r = (i) => [m[i], m[4 + i], m[8 + i], m[12 + i]];
    const r0 = r(0), r1 = r(1), r2 = r(2), r3 = r(3);
    const sets = [[1, r0], [-1, r0], [1, r1], [-1, r1], [1, r2], [-1, r2]];
    for (let i = 0; i < 6; i++) {
      const s = sets[i][0], q = sets[i][1];
      const a = r3[0] + s * q[0], b = r3[1] + s * q[1], c = r3[2] + s * q[2], d = r3[3] + s * q[3];
      const l = Math.hypot(a, b, c) || 1;
      planes[i * 4] = a / l; planes[i * 4 + 1] = b / l; planes[i * 4 + 2] = c / l; planes[i * 4 + 3] = d / l;
    }
  }

  // ------------------------------------------------------------------ scene traversal
  const MAXD = 64;
  const mpool = []; for (let i = 0; i < MAXD; i++) mpool.push(new Float32Array(16));
  const tmpInv = new Float32Array(16);
  const drawOpaque = [], drawBlend = [];
  let nOp = 0, nBl = 0;
  const itemPool = [];
  function newItem() { return { m: new Float32Array(16), mesh: null, lights: null, dist: 0, det: 1 }; }
  let curFrame = 0;

  const frameGlobal = [], frameDirs = []; // point + spot lights found this frame (world space)
  function lightsOf(children, M, parentLights) {
    let list = null;
    for (const c of children) {
      if (!c) continue;
      const t = c.type;
      if (t !== 'DirectionalLight' && t !== 'PointLight' && t !== 'SpotLight') continue;
      const f = c.fields;
      if (f.on === false) continue;
      // a few station spotlights have direction 0 0 0: undefined in the shader (they contributed nothing), so leave them out
      if (t === 'SpotLight' && f.direction && !f.direction[0] && !f.direction[1] && !f.direction[2]) continue;
      const col = f.color || [1, 1, 1], inten = typeof f.intensity === 'number' ? f.intensity : 1;
      const ambI = typeof f.ambientIntensity === 'number' ? f.ambientIntensity : 0;
      const cut = typeof f.cutOffAngle === 'number' ? f.cutOffAngle : 0.785398;
      const L = { type: t === 'DirectionalLight' ? 1 : (t === 'PointLight' ? 2 : 3), c: [col[0] * inten, col[1] * inten, col[2] * inten],
        am: [col[0] * ambI, col[1] * ambI, col[2] * ambI], beam: Math.min(typeof f.beamWidth === 'number' ? f.beamWidth : 1.570796, cut),
        p: [0, 0, 0], d: [0, 0, -1], att: f.attenuation || [1, 0, 0], radius: typeof f.radius === 'number' ? f.radius : 100, cut };
      if (L.type === 1) {
        const d = f.direction || [0, 0, -1];
        const x = M[0] * d[0] + M[4] * d[1] + M[8] * d[2], y = M[1] * d[0] + M[5] * d[1] + M[9] * d[2], z = M[2] * d[0] + M[6] * d[1] + M[10] * d[2];
        const l = Math.hypot(x, y, z) || 1; L.d = [x / l, y / l, z / l];
      } else {
        const p = f.location || [0, 0, 0];
        L.p = [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
        if (L.type === 3) {
          const d = f.direction || [0, 0, -1];
          const x = M[0] * d[0] + M[4] * d[1] + M[8] * d[2], y = M[1] * d[0] + M[5] * d[1] + M[9] * d[2], z = M[2] * d[0] + M[6] * d[1] + M[10] * d[2];
          const l = Math.hypot(x, y, z) || 1; L.d = [x / l, y / l, z / l];
        }
      }
      // VRML97: only DirectionalLight is scoped to its parent group; Point/SpotLight light everything within range
      if (L.type === 1) {
        (list || (list = [])).push(L);
        // Calibrated against the Voodoo2 capture: buildings outside a directional light's group are still dimly lit by it
        // (Torch evidently did not scope directional lights strictly), so every directional light also acts everywhere at `farGain`.
        if (tune.farGain > 0) frameDirs.push(Object.assign({}, L, { c: L.c.map(v => v * tune.farGain), am: [0, 0, 0], src: L }));
      } else frameGlobal.push(L);
    }
    if (!list) return parentLights;
    const out = parentLights.concat(list);
    return out;
  }

  let curTouch = null;
  function visitChildren(children, M, lights, d) {
    lights = lightsOf(children, M, lights);
    const prevTouch = curTouch;
    for (let i = 0; i < children.length; i++) {
      const c = children[i];
      if (c && c.type === 'TouchSensor' && c.fields.enabled !== false) { curTouch = c; break; }
    }
    for (let i = 0; i < children.length; i++) visit(children[i], M, lights, d);
    curTouch = prevTouch;
  }

  function visit(n, M, lights, d) {
    if (!n || d >= MAXD - 1) return;
    const f = n.fields;
    switch (n.type) {
      case 'Transform': case 'ColliderTransform': {
        const M2 = mpool[d];
        let L = n._lm;
        if (!L || n._anim) { L = n._lm || (n._lm = new Float32Array(16)); localMatrix(n, L); }
        M4.mul(M2, M, L);
        visitChildren(arr(f.children), M2, lights, d + 1);
        return;
      }
      case 'Group': case 'Anchor': case 'Collision':
        visitChildren(arr(f.children), M, lights, d + 1); return;
      case 'Billboard': {
        const M2 = mpool[d];
        M4.copy(M2, M);
        if (M4.invert(tmpInv, M)) {
          const lx = tmpInv[0] * cam.x + tmpInv[4] * cam.y + tmpInv[8] * cam.z + tmpInv[12];
          const lz = tmpInv[2] * cam.x + tmpInv[6] * cam.y + tmpInv[10] * cam.z + tmpInv[14];
          M4.rotate(M2, 0, 1, 0, Math.atan2(lx, lz));
        }
        visitChildren(arr(f.children), M2, lights, d + 1); return;
      }
      case 'Switch': {
        const w = typeof f.whichChoice === 'number' ? f.whichChoice : -1;
        const ch = arr(f.choice);
        if (w >= 0 && w < ch.length) visit(ch[w], M, lights, d + 1);
        else if (n._bld) keepLights(n, M, d);
        return;
      }
      case 'Shape': emitShape(n, M, lights); return;
      case 'ProximitySensor': evalProximity(n, M); return;
      default: {
        if (world.protos[n.type]) {
          const inst = getInst(n);
          if (inst) { const ns = inst.nodes; const L2 = lightsOf(ns, M, lights); for (let i = 0; i < ns.length; i++) visit(ns[i], M, L2, d + 1); }
        }
      }
    }
  }

  // A streamed-out building interior/exterior is not drawn, but its lights keep shining: they spill onto walls and pavement
  // outside (the station's front is lit by a spotlight filed under its interior), so dropping them made the street change
  // brightness as you approached. Buildings don't move, so the lights are collected once and reused.
  function keepLights(sw, M, d) {
    if (!sw._kept) {
      const g0 = frameGlobal.length, d0 = frameDirs.length;
      for (const c of arr(sw.fields.choice)) scanLights(c, M, d + 1);
      sw._kept = { g: frameGlobal.slice(g0), d: frameDirs.slice(d0) };
      return;
    }
    for (const l of sw._kept.g) frameGlobal.push(l);
    for (const l of sw._kept.d) frameDirs.push(l);
  }
  function scanLights(n, M, d) { // the lights-only half of visit()
    if (!n || d >= MAXD - 1) return;
    const f = n.fields;
    let kids = null, m = M;
    if (n.type === 'Transform' || n.type === 'ColliderTransform') {
      m = mpool[d];
      M4.mul(m, M, localMatrix(n, n._lm || (n._lm = new Float32Array(16))));
      kids = arr(f.children);
    } else if (n.type === 'Group' || n.type === 'Anchor' || n.type === 'Collision' || n.type === 'Billboard') kids = arr(f.children);
    else if (n.type === 'Switch') { const c = arr(f.choice)[f.whichChoice]; if (c) scanLights(c, M, d + 1); return; }
    else if (world.protos[n.type]) { const inst = getInst(n); if (inst) kids = inst.nodes; }
    if (!kids) return;
    lightsOf(kids, m, []);
    for (const c of kids) scanLights(c, m, d + 1);
  }

  function evalProximity(n, M) {
    if (!n._seen) { n._seen = true; world.sensors.push(n); }
    n._seenFrame = curFrame;
    const f = n.fields;
    const size = f.size || [0, 0, 0], c = f.center || [0, 0, 0];
    if (f.enabled === false || size[0] <= 0 || size[1] <= 0 || size[2] <= 0 || !M4.invert(tmpInv, M)) { n._active = false; return; }
    const lx = tmpInv[0] * cam.x + tmpInv[4] * cam.y + tmpInv[8] * cam.z + tmpInv[12] - c[0];
    const ly = tmpInv[1] * cam.x + tmpInv[5] * cam.y + tmpInv[9] * cam.z + tmpInv[13] - c[1];
    const lz = tmpInv[2] * cam.x + tmpInv[6] * cam.y + tmpInv[10] * cam.z + tmpInv[14] - c[2];
    n._active = Math.abs(lx) <= size[0] / 2 && Math.abs(ly) <= size[1] / 2 && Math.abs(lz) <= size[2] / 2;
    if (n._active && !n._was && n._fire) for (const ts of n._fire) ts._trig = world.time; // enterTime -> startTime
  }

  function emitShape(n, M, lights) {
    const mesh = getMesh(n);
    if (!mesh) return;
    const cx = M[0] * mesh.cx + M[4] * mesh.cy + M[8] * mesh.cz + M[12];
    const cy = M[1] * mesh.cx + M[5] * mesh.cy + M[9] * mesh.cz + M[13];
    const cz = M[2] * mesh.cx + M[6] * mesh.cy + M[10] * mesh.cz + M[14];
    const sc = Math.max(Math.hypot(M[0], M[1], M[2]), Math.hypot(M[4], M[5], M[6]), Math.hypot(M[8], M[9], M[10]));
    const r = mesh.r * sc;
    const dx = cx - cam.x, dy = cy - cam.y, dz = cz - cam.z;
    const dist = Math.hypot(dx, dy, dz);
    if ((opts.depthFog ? dx * camFwd[0] + dy * camFwd[1] + dz * camFwd[2] : dist) - r > FAR) return;
    for (let i = 0; i < 6; i++) {
      if (planes[i * 4] * cx + planes[i * 4 + 1] * cy + planes[i * 4 + 2] * cz + planes[i * 4 + 3] < -r) return;
    }
    const blend = mesh.transp > 0 || (mesh.tex && mesh.tex.hasAlpha);
    let it;
    if (blend) { it = drawBlend[nBl] || (drawBlend[nBl] = newItem()); nBl++; }
    else { it = drawOpaque[nOp] || (drawOpaque[nOp] = newItem()); nOp++; }
    it.m.set(M); it.mesh = mesh; it.lights = lights; it.dist = dist; it.touch = curTouch;
    it.cx = cx; it.cy = cy; it.cz = cz; it.r = r;
    it.det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[1] * (M[4] * M[10] - M[6] * M[8]) + M[2] * (M[4] * M[9] - M[5] * M[8]);
  }

  // ------------------------------------------------------------------ routes / animation
  function evalInterp(n, frac) {
    const f = n.fields, key = arr(f.key), kv = arr(f.keyValue);
    if (!key.length) return null;
    const isOri = n.type === 'OrientationInterpolator', isScalar = n.type === 'ScalarInterpolator';
    const w = isOri ? 4 : (isScalar ? 1 : 3);
    let i = 0;
    if (frac <= key[0]) i = -1; else if (frac >= key[key.length - 1]) i = key.length - 1;
    else { while (i < key.length - 1 && !(frac >= key[i] && frac < key[i + 1])) i++; }
    const get = (k) => kv.slice(k * w, k * w + w);
    if (i < 0) return get(0);
    if (i >= key.length - 1) return get(key.length - 1);
    const t = (frac - key[i]) / (key[i + 1] - key[i]);
    const a = get(i), b = get(i + 1);
    if (isScalar) return [a[0] + (b[0] - a[0]) * t];
    if (!isOri) return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    return slerpAA(a, b, t);
  }
  function aaToQ(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1, s = Math.sin(a[3] / 2) / l; return [a[0] * s, a[1] * s, a[2] * s, Math.cos(a[3] / 2)]; }
  function slerpAA(a, b, t) {
    const q1 = aaToQ(a); let q2 = aaToQ(b);
    let dot = q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3];
    if (dot < 0) { q2 = q2.map(v => -v); dot = -dot; }
    let k1, k2;
    if (dot > 0.9995) { k1 = 1 - t; k2 = t; }
    else { const th = Math.acos(dot), s = Math.sin(th); k1 = Math.sin((1 - t) * th) / s; k2 = Math.sin(t * th) / s; }
    const q = [k1 * q1[0] + k2 * q2[0], k1 * q1[1] + k2 * q2[1], k1 * q1[2] + k2 * q2[2], k1 * q1[3] + k2 * q2[3]];
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    const w = Math.max(-1, Math.min(1, q[3] / l)), ang = 2 * Math.acos(w), sn = Math.sqrt(1 - w * w);
    if (sn < 1e-6) return [0, 1, 0, 0];
    return [q[0] / l / sn, q[1] / l / sn, q[2] / l / sn, ang];
  }

  function updateTimeSensors(t) {
    for (const s of world.timeSensors) {
      const f = s.fields;
      if (f.enabled === false) { s._run = false; continue; }
      const cyc = typeof f.cycleInterval === 'number' && f.cycleInterval > 0 ? f.cycleInterval : 1;
      const loop = f.loop === true;
      let start = s._trig !== undefined ? s._trig : (loop ? (typeof f.startTime === 'number' ? f.startTime : 0) : undefined);
      if (start === undefined || t < start) { s._run = false; continue; }
      const el = t - start;
      if (loop) { s._frac = (el / cyc) % 1; s._run = true; }
      else if (el < cyc) { s._frac = el / cyc; s._run = true; }
      else { if (s._run || s._frac !== 1) { s._frac = 1; s._run = true; } else s._run = false; }
    }
  }
  function runRoutes() {
    for (const r of world.routes) {
      if (r.from.type === 'TimeSensor' && r.fromField === 'fraction_changed') {
        if (r.from._run && r.to.type.endsWith('Interpolator')) { r.to._frac = r.from._frac; r.to._upd = true; }
      }
    }
    for (const r of world.routes) {
      const ft = r.from.type;
      if (ft.endsWith('Interpolator') && r.fromField === 'value_changed' && r.from._upd) {
        const v = evalInterp(r.from, r.from._frac);
        if (v) { r.to.fields[r.toField] = v.length === 1 ? v[0] : v; }
      }
    }
    for (const r of world.routes) if (r.from._upd) r.from._upd = false;
  }

  // ------------------------------------------------------------------ rendering
  // Per draw: the shape's scoped directional lights (innermost first, max 4) + the nearest in-range point/spot lights (up to 16).
  const selArr = [], lastSel = [], candL = [], candD = [];
  const uLT = new Float32Array(80), uLC = new Float32Array(60), uLS = new Float32Array(80), uLA = new Float32Array(80), uLAm = new Float32Array(60), uLB = new Float32Array(20);
  let lastLightGen = -1;
  function selectLights(it) {
    selArr.length = 0;
    const ds = it.lights;
    for (let i = ds.length - 1; i >= 0 && selArr.length < 4; i--) selArr.push(ds[i]);
    for (let i = 0; i < frameDirs.length && selArr.length < 4; i++) if (ds.indexOf(frameDirs[i].src) < 0) selArr.push(frameDirs[i]);
    candL.length = 0; candD.length = 0;
    for (let i = 0; i < frameGlobal.length; i++) {
      const l = frameGlobal[i];
      const d = Math.hypot(l.p[0] - it.cx, l.p[1] - it.cy, l.p[2] - it.cz);
      if (d - it.r > l.radius) continue;
      if (l.type === 3 && d > it.r && (l.d[0] || l.d[1] || l.d[2])) { // spot cone misses the whole bounding sphere: don't waste a slot
        const cs = ((it.cx - l.p[0]) * l.d[0] + (it.cy - l.p[1]) * l.d[1] + (it.cz - l.p[2]) * l.d[2]) / d;
        if (Math.acos(Math.max(-1, Math.min(1, cs))) - Math.asin(it.r / d) > l.cut) continue;
      }
      let k = candD.length; candL.push(l); candD.push(d);
      while (k > 0 && candD[k - 1] > d) { candD[k] = candD[k - 1]; candL[k] = candL[k - 1]; k--; }
      candD[k] = d; candL[k] = l;
    }
    for (let i = 0; i < candL.length && selArr.length < 20; i++) selArr.push(candL[i]); // up to 4 directional + 16 point/spot
    let same = lastLightGen === curFrame && selArr.length === lastSel.length;
    if (same) for (let i = 0; i < selArr.length; i++) if (selArr[i] !== lastSel[i]) { same = false; break; }
    if (same) return;
    lastSel.length = 0;
    for (let i = 0; i < selArr.length; i++) {
      const l = selArr[i]; lastSel.push(l);
      uLAm[i * 3] = l.am[0] * tune.lightAmb; uLAm[i * 3 + 1] = l.am[1] * tune.lightAmb; uLAm[i * 3 + 2] = l.am[2] * tune.lightAmb; uLB[i] = l.beam;
      const v = l.type === 1 ? l.d : l.p;
      uLT[i * 4] = v[0]; uLT[i * 4 + 1] = v[1]; uLT[i * 4 + 2] = v[2]; uLT[i * 4 + 3] = l.type;
      uLC[i * 3] = l.c[0]; uLC[i * 3 + 1] = l.c[1]; uLC[i * 3 + 2] = l.c[2];
      uLS[i * 4] = l.d[0]; uLS[i * 4 + 1] = l.d[1]; uLS[i * 4 + 2] = l.d[2]; uLS[i * 4 + 3] = l.cut;
      uLA[i * 4] = l.att[0]; uLA[i * 4 + 1] = l.att[1]; uLA[i * 4 + 2] = l.att[2]; uLA[i * 4 + 3] = l.radius;
    }
    lastLightGen = curFrame;
    gl.uniform1i(U.uNL, opts.lit ? selArr.length : 0);
    if (selArr.length) { gl.uniform4fv(U.uLT, uLT); gl.uniform3fv(U.uLC, uLC); gl.uniform4fv(U.uLS, uLS); gl.uniform4fv(U.uLA, uLA); gl.uniform3fv(U.uLAm, uLAm); gl.uniform1fv(U.uLB, uLB); }
  }

  const nm = new Float32Array(9), ident3 = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  let lastLights = null, lastTex = undefined, lastVao = null, lastCull = -1, lastFront = 0, ttState = -1;
  const emptyLights = [];

  function drawItem(it) {
    const mesh = it.mesh, m = it.m;
    selectLights(it);
    gl.uniformMatrix4fv(U.uM, false, m);
    // cofactor matrix for normals
    nm[0] = m[5] * m[10] - m[6] * m[9]; nm[1] = m[6] * m[8] - m[4] * m[10]; nm[2] = m[4] * m[9] - m[5] * m[8];
    nm[3] = m[9] * m[2] - m[10] * m[1]; nm[4] = m[10] * m[0] - m[8] * m[2]; nm[5] = m[8] * m[1] - m[9] * m[0];
    nm[6] = m[1] * m[6] - m[2] * m[5]; nm[7] = m[2] * m[4] - m[0] * m[6]; nm[8] = m[0] * m[5] - m[1] * m[4];
    // cofactor = det * inverse-transpose: mirrored (negative-scale) shapes need the sign back or their normals point inward
    if (it.det < 0) for (let i = 0; i < 9; i++) nm[i] = -nm[i];
    gl.uniformMatrix3fv(U.uNM, false, nm);
    const tex = mesh.tex;
    if (tex !== lastTex) {
      lastTex = tex;
      gl.bindTexture(gl.TEXTURE_2D, tex && tex.ready ? texVariant(tex) : whiteTex);
      gl.uniform1i(U.uHasTex, tex && tex.ready ? 1 : 0);
    }
    gl.uniform3fv(U.uDiffuse, mesh.diffuse); gl.uniform3fv(U.uEmissive, mesh.emissive);
    gl.uniform1f(U.uTransp, mesh.glow ? 1 - tune.glowGain : mesh.transp); gl.uniform1f(U.uMatAmb, mesh.ambI); gl.uniform1f(U.uUnlit, mesh.unlit ? 1 : 0);
    gl.uniform3fv(U.uSpecColor, mesh.spec); gl.uniform1f(U.uShine, mesh.shine); gl.uniform1i(U.uHasColor, mesh.hasColor ? 1 : 0);
    const cull = mesh.solid ? 1 : 0;
    if (cull !== lastCull) { lastCull = cull; if (cull) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE); }
    const fr = it.det < 0 ? gl.CW : gl.CCW;
    if (fr !== lastFront) { lastFront = fr; gl.frontFace(fr); }
    if (mesh.vao !== lastVao) { lastVao = mesh.vao; gl.bindVertexArray(mesh.vao); }
    if (mesh.tt && mesh.tt.fields) {
      // VRML97: uv' = -C + S * R * (C + T + uv); column-major 3x3
      const tf = mesh.tt.fields, s = tf.scale || [1, 1], t = tf.translation || [0, 0], c = tf.center || [0, 0], r = tf.rotation || 0;
      const a = s[0] * Math.cos(r), b = s[1] * Math.sin(r), cc = -s[0] * Math.sin(r), d = s[1] * Math.cos(r), px = c[0] + t[0], py = c[1] + t[1];
      gl.uniformMatrix3fv(U.uTT, false, [a, b, 0, cc, d, 0, a * px + cc * py - c[0], b * px + d * py - c[1], 1]);
      ttState = 1;
    } else if (ttState !== 0) { gl.uniformMatrix3fv(U.uTT, false, ident3); ttState = 0; }
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  // Offscreen render target (no MSAA, like the card) + the Voodoo2 "22-bit" output filter: the dithered 16-bit image is
  // averaged over four neighbouring pixels in a row on the way to the screen, which smooths the dither pattern into extra apparent colour depth.
  const post = (() => {
    const vs = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
    const fs = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform float uFilter; out vec4 oc;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(uSrc, 0), hi = s - 1;
  vec3 a = texelFetch(uSrc, p, 0).rgb;
  if (uFilter > 0.5) {
    // Voodoo2's RAMDAC post filter is 4x1 (horizontal only); the 2x2 "22-bit" box filter arrived with Voodoo3.
    a = texelFetch(uSrc, clamp(p + ivec2(-1, 0), ivec2(0), hi), 0).rgb + a
      + texelFetch(uSrc, clamp(p + ivec2(1, 0), ivec2(0), hi), 0).rgb
      + texelFetch(uSrc, clamp(p + ivec2(2, 0), ivec2(0), hi), 0).rgb;
    a *= 0.25;
  }
  oc = vec4(a, 1.0);
}`;
    const pr = gl.createProgram();
    gl.attachShader(pr, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    return { pr, uSrc: gl.getUniformLocation(pr, 'uSrc'), uFilter: gl.getUniformLocation(pr, 'uFilter'), fbo: null, tex: null, depth: null, w: 0, h: 0 };
  })();
  // Dithered 565 clear: the card's buffer clear writes a 16-bit (dithered) value, so the sky matches fogged distant geometry.
  const fill = (() => {
    const vs = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
    const fs = `#version 300 es
precision highp float; uniform vec3 uCol; out vec4 oc;
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
void main(){
  int bx = int(mod(gl_FragCoord.x, 4.0)), by = int(mod(gl_FragCoord.y, 4.0));
  float th = (BAYER[by * 4 + bx] + 0.5) / 16.0;
  vec3 lv = vec3(31.0, 63.0, 31.0);
  oc = vec4(floor(uCol * lv + th) / lv, 1.0);
}`;
    const pr = gl.createProgram();
    gl.attachShader(pr, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    return { pr, uCol: gl.getUniformLocation(pr, 'uCol') };
  })();
  function ensureTarget(w, h) {
    if (post.fbo && post.w === w && post.h === h) return;
    if (!post.fbo) { post.fbo = gl.createFramebuffer(); post.tex = gl.createTexture(); post.depth = gl.createRenderbuffer(); post.snap = gl.createTexture(); }
    // snapshot of the framebuffer, read back by alpha-blended draws (WebGL cannot read the bound target)
    gl.bindTexture(gl.TEXTURE_2D, post.snap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, post.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, post.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, post.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, post.tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, post.depth);
    post.w = w; post.h = h;
  }

  const fogCol = [0.1, 0.1, 0.1];
  // Screen rectangle [x, y, w, h] covering an item's bounding sphere; the whole screen if it reaches behind the eye, null if off screen.
  function screenRect(it, w, h) {
    let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
    for (let i = 0; i < 8; i++) {
      const x = it.cx + (i & 1 ? it.r : -it.r), y = it.cy + (i & 2 ? it.r : -it.r), z = it.cz + (i & 4 ? it.r : -it.r);
      const q = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
      if (q <= 0.08) return [0, 0, w, h];
      const nx = (VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / q, ny = (VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / q;
      x0 = Math.min(x0, nx); x1 = Math.max(x1, nx); y0 = Math.min(y0, ny); y1 = Math.max(y1, ny);
    }
    const px0 = Math.max(0, Math.floor((x0 + 1) / 2 * w) - 1), px1 = Math.min(w, Math.ceil((x1 + 1) / 2 * w) + 1);
    const py0 = Math.max(0, Math.floor((y0 + 1) / 2 * h) - 1), py1 = Math.min(h, Math.ceil((y1 + 1) / 2 * h) + 1);
    return px1 > px0 && py1 > py0 ? [px0, py0, px1 - px0, py1 - py0] : null;
  }

  function render() {
    const w = canvas.width, h = canvas.height;
    const offscreen = opts.retro || opts.filter22 || opts.dither; // 800x600 mode also renders without MSAA, like the original card
    if (offscreen) { ensureTarget(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, post.fbo); } else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    if (world.fog && world.fog.fields.color) { const c = world.fog.fields.color; fogCol[0] = c[0]; fogCol[1] = c[1]; fogCol[2] = c[2]; }
    gl.clearColor(fogCol[0], fogCol[1], fogCol[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (opts.dither) {
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.useProgram(fill.pr); gl.uniform3fv(fill.uCol, fogCol); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST); lastCull = -1;
    }

    const fov = (world.viewpoints[0] && world.viewpoints[0].fields.fieldOfView) || 0.785398;
    const aspect = w / h;
    // The capture matches fieldOfView being the HORIZONTAL angle on a 4:3 view (0.785 rad -> 0.603 rad vertical), not the vertical one:
    // lamp-globe positions/sizes fit ~0.6-0.7 rad vertical, and 0.785 vertical made everything look too far away. Wider windows keep that
    // vertical angle (they simply see more to the sides); taller ones keep the 4:3 horizontal angle.
    const fovy4 = 2 * Math.atan(Math.tan(fov / 2) * 0.75);
    const fovy = (aspect >= 4 / 3 ? fovy4 : 2 * Math.atan(Math.tan(fovy4 / 2) * (4 / 3) / aspect));
    view.tan = Math.tan(fovy / 2); view.aspect = aspect;
    M4.perspective(PM, fovy, aspect, 0.08, FAR + 20);
    M4.ident(VM);
    M4.rotate(VM, 1, 0, 0, -cam.pitch); M4.rotate(VM, 0, 1, 0, -cam.yaw); M4.translate(VM, -cam.x, -cam.y, -cam.z);
    camFwd[0] = -VM[2]; camFwd[1] = -VM[6]; camFwd[2] = -VM[10]; // view-matrix row 2, column-major
    M4.mul(VP, PM, VM);
    extractPlanes(VP);

    // traverse
    nOp = 0; nBl = 0; frameGlobal.length = 0; frameDirs.length = 0;
    for (const s of world.sensors) { s._was = s._active; s._active = false; }
    const rm = new Float32Array(16); M4.ident(rm);
    visitChildren(world.main.nodes, rm, emptyLights, 1);

    gl.useProgram(prog);
    gl.uniformMatrix4fv(U.uVP, false, VP);
    gl.uniform3f(U.uCam, cam.x, cam.y, cam.z);
    gl.uniform3fv(U.uFogColor, fogCol);
    gl.uniform1f(U.uFogRange, opts.fog ? (world.fog && world.fog.fields.visibilityRange) || 60 : 1e6);
    gl.uniform3f(U.uAmbient, tune.ambient, tune.ambient, tune.ambient);
    gl.uniform1f(U.uLitMix, opts.lit ? 1 : 0);
    gl.uniform1f(U.uDirGain, tune.dirGain); gl.uniform1f(U.uAttScale, tune.attScale);
    gl.uniform1f(U.uExposure, tune.exposure);
    gl.uniform1f(U.uVertexLit, opts.vertexLit ? 1 : 0);
    gl.uniform1f(U.uDither, opts.dither ? 1 : 0);
    gl.uniform1f(U.uDepthFog, opts.depthFog ? 1 : 0);
    gl.uniform3f(U.uFwd, camFwd[0], camFwd[1], camFwd[2]);
    gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uDst, 1); gl.uniform1f(U.uBlendDst, 0);
    gl.activeTexture(gl.TEXTURE0);
    lastLights = null; lastTex = undefined; lastVao = null; lastCull = -1; lastFront = 0; ttState = -1;
    gl.frontFace(gl.CCW);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.uniform1f(U.uCutoff, 0.5);
    for (let i = 0; i < nOp; i++) drawItem(drawOpaque[i]);
    // blended pass, far to near
    const bl = drawBlend.slice(0, nBl).sort((a, b) => b.dist - a.dist);
    gl.depthMask(false);
    gl.uniform1f(U.uCutoff, 0.02);
    if (opts.dither) {
      // 16-bit framebuffer: every blended write reads the 565 pixel, blends, dithers and writes back, so quantisation compounds per layer.
      // The shader does the blend itself (GL blending off); the framebuffer is snapshotted before each blended draw.
      gl.uniform1f(U.uBlendDst, 1);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, post.snap); gl.uniform1i(U.uDst, 1);
      for (const it of bl) {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, post.snap);
        const rc = screenRect(it, w, h); if (!rc) continue;
        gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, rc[0], rc[1], rc[0], rc[1], rc[2], rc[3]);
        gl.activeTexture(gl.TEXTURE0);
        drawItem(it);
      }
      gl.uniform1f(U.uBlendDst, 0);
    } else {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      for (const it of bl) drawItem(it);
      gl.disable(gl.BLEND);
    }
    gl.depthMask(true);
    gl.bindVertexArray(null);
    if (offscreen) { // present: copy (optionally 2x2-filtered) to the canvas
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.useProgram(post.pr);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, post.tex);
      gl.uniform1i(post.uSrc, 0); gl.uniform1f(post.uFilter, opts.filter22 ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      lastCull = -1;
    }
  }

  // ------------------------------------------------------------------ scene_manager (port of scene_manager.java)
  const K = { out: 0, mt: 1, sw: 2, hw: 3, po: 4, cb: 5, di: 6, ts: 7 };
  const LOCS = [
    [-1, 0, -1, 0, -1, 0, -1, 0, -1, 0, -1, 0, -1, 0],
    [0, 0, -1, 0, -1, 0, -1, 0, -1, 0, -1, 0, -1, 0],
    [0, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, 0, 0, 0, -1, 0, -1, 0, -1, 0, -1, 0, -1, 0],
    [-1, -1, 0, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, 0, -1, 0, 0, 0, -1, 0, -1, 0, -1, 0, -1, 0],
    [-1, -1, -1, -1, 0, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, 0, -1, 0, -1, 0, 0, 0, -1, 0, -1, 0, -1, 0],
    [-1, -1, -1, -1, -1, -1, 0, -1, -1, -1, -1, -1, -1, -1],
    [-1, 0, -1, 0, -1, 0, -1, 0, 0, 0, -1, 0, -1, 0],
    [-1, -1, -1, -1, -1, -1, -1, -1, 0, -1, -1, -1, -1, -1],
    [-1, 0, -1, 0, -1, 0, -1, 0, -1, 0, 0, 0, -1, 0],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 0, 0, -1, -1],
    [-1, 0, -1, 0, -1, 0, -1, 0, -1, 0, -1, 0, 0, 0],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 0, 0]
  ];
  const mgr = { oldLoc: -1, loc: 0, inst: [], sens: {}, ready: false, state: 0 };

  function mgrInit() {
    const defs = world.main.defs;
    const names = [null, 'i_movie_theater', 'i_software_store', 'i_hardware_store', 'i_post_office', 'i_company_building', 'p_developer_info_1', 'i_train_station'];
    names.forEach((nm, i) => { if (nm) mgr.inst[i] = defs.get(nm) || null; });
    const sn = { mt: 'ProximitySensor05-SENSOR', sw: 'ProximitySensor02_02-SENSOR', hw: 'ProximitySensor01_0-SENSOR', hw2: 'hw_prox',
      po: 'ProximitySensor01_01-SENSOR', cb: 'ProximitySensor01-SENSOR', ts: 'Train_Station_Door_Right_Sensor_01-SENSOR' };
    for (const k in sn) { mgr.sens[k] = defs.get(sn[k]) || null; if (!mgr.sens[k]) console.warn('scene_manager: missing sensor', sn[k]); }
    mgr.ready = true;
  }
  function evt(i, name) { // eventOut of a proto instance
    const nd = mgr.inst[i]; const inst = nd && nd._inst; if (!inst) return false;
    for (const b of inst.bindings) if (b.pf === name && b.node._active) return true;
    return false;
  }
  function setInst(i, name, val) {
    const nd = mgr.inst[i]; const inst = nd && nd._inst; if (!inst) return;
    for (const b of inst.bindings) if (b.pf === name) { b.node.fields[b.field] = val; if (b.node.type === 'Switch') b.node._bld = true; }
  }
  const sa = (k) => !!(mgr.sens[k] && mgr.sens[k]._active);
  // [sensor, state, location with both interior and exterior loaded]
  const DOOR_HOLD = [['mt', K.mt, 1], ['sw', K.sw, 3], ['hw', K.hw, 5], ['hw2', K.hw, 5], ['po', K.po, 7], ['cb', K.cb, 9], ['ts', K.ts, 13]];
  function doorsBusy(k) { // is any door timer fired by this building's entrance sensor still in its open/close cycle?
    const s = mgr.sens[k]; if (!s || !s._fire) return false;
    for (const ts of s._fire) {
      if (ts._trig === undefined) continue;
      const cyc = typeof ts.fields.cycleInterval === 'number' ? ts.fields.cycleInterval : 1;
      if (world.time < ts._trig + cyc + 0.25) return true;
    }
    return false;
  }

  function runManager() {
    if (!mgr.ready) mgrInit();
    const v = evt(K.mt, 'isActive'), v1 = sa('mt');
    const v2 = evt(K.sw, 'isActive'), v3 = sa('sw');
    const v4 = evt(K.hw, 'isActive'), v5 = sa('hw'), v55 = sa('hw2');
    const v6 = evt(K.po, 'isActive'), v7 = sa('po');
    const v8 = evt(K.cb, 'main_isActive'), v9 = evt(K.cb, 'basement_1_isActive'), v10 = evt(K.cb, 'basement_2_isActive'), v11 = sa('cb');
    const v12 = evt(K.di, 'isActive'), v13 = evt(K.di, 'isActive(up)'), v14 = evt(K.di, 'di_entry');
    const v15 = evt(K.ts, 'isActive'), v16 = sa('ts');
    let nl = mgr.loc, state = K.out;
    if (v || v1) {
      state = K.mt;
      nl = (v && !v1) ? 2 : (v && v1) ? 1 : (!v && !v1) ? 0 : 1;
    } else if (v2 || v3) {
      state = K.sw;
      nl = (v2 && !v3) ? 4 : (v2 && v3) ? 3 : (!v2 && !v3) ? 0 : 3;
    } else if (v4 || v5 || v55) {
      state = K.hw;
      if (v4 && !v5 && !v55) nl = 6;
      else if (v4 && (v5 || v55)) nl = 5;
      else nl = (v5 || v55) ? 5 : 0;
    } else if (v6 || v7) {
      state = K.po;
      nl = (v6 && !v7) ? 8 : (v6 && v7) ? 7 : (!v6 && !v7) ? 0 : 7;
    } else if (v8 || v9 || v10 || v11) {
      state = K.cb;
      nl = ((v8 || v9 || v10) && !v11) ? 10 : ((v8 || v9 || v10) && v11) ? 9 : (!v11 ? 0 : 9);
    } else if (v12 || v13 || v14) {
      state = K.di; nl = 11;
    } else if (v15 || v16) {
      state = K.ts;
      nl = (v15 && !v16) ? 14 : (v15 && v16) ? 13 : (!v15 && !v16) ? 0 : 13;
    } else { state = K.out; nl = 0; }
    // The original streamed an interior out as soon as you left its proximity zone, even though the door you triggered was still
    // standing open and showing the inside. Keep the interior (and exterior) loaded until that door cycle has finished.
    if (state === K.out) {
      for (const [k, st, loc] of DOOR_HOLD) if (doorsBusy(k)) { state = st; nl = loc; break; }
    }
    mgr.state = state;
    if (nl !== mgr.oldLoc) {
      const k = LOCS[nl];
      for (let i = 1, idx = 0; i < 8; i++, idx += 2) {
        // The original hid a building's exterior once you were "inside" its streaming zone. That zone reaches past the outer walls
        // (e.g. the angled walls beside the theater doors), so walls vanished as you walked up to them. Keep the exterior of the
        // building you are in/at visible; the other buildings still stream out as before.
        const ext = (k[idx] === 0 && k[idx + 1] === -1 && opts.keepExterior !== false) ? 0 : k[idx + 1];
        setInst(i, 'interior', k[idx]); setInst(i, 'exterior', ext);
      }
      mgr.oldLoc = nl; mgr.loc = nl;
      colDirty = true;
    }
  }

  // ------------------------------------------------------------------ collision
  const col = { ready: false, T: null, N: null, owner: null, colliders: [], cells: new Map(), cs: 3, stamp: null, q: 0 };
  let colDirty = false;
  const SKIP_TEX = /lampglow|lampspot|^leaf|foliage|droplets|marker|lamp/;

  function buildCollision() {
    col.colliders = []; col.cells = new Map(); // a failed attempt must not leave half a build behind for the retry
    const chunks = []; let total = 0;
    const mat = new Float32Array(16); M4.ident(mat);
    const stackM = []; for (let i = 0; i < MAXD; i++) stackM.push(new Float32Array(16));
    function walk(n, M, path, d, noCol) {
      if (!n || d >= MAXD - 1) return;
      const f = n.fields;
      switch (n.type) {
        case 'Transform': case 'ColliderTransform': {
          if (n._anim) return; // animated parts (doors, searchlights, characters) do not block
          const M2 = stackM[d]; const L = new Float32Array(16); localMatrix(n, L); M4.mul(M2, M, L);
          for (const c of arr(f.children)) walk(c, M2, path, d + 1, noCol); return;
        }
        case 'Group': case 'Anchor': case 'Collision':
          for (const c of arr(f.children)) walk(c, M, path, d + 1, noCol); return;
        case 'Billboard': return;
        case 'Switch': {
          const ch = arr(f.choice);
          for (let i = 0; i < ch.length; i++) walk(ch[i], M, path.concat([n, i]), d + 1, noCol);
          return;
        }
        case 'Shape': {
          if (noCol) return;
          const g = getGeom(n); if (!g) return;
          const ap = n.fields.appearance; const tn = ap && ap.fields && ap.fields.texture;
          if (tn && tn.fields) { const u = arr(tn.fields.url)[0]; if (u && SKIP_TEX.test(String(u).toLowerCase().split('/').pop())) return; }
          const nt = g.count / 3;
          const T = new Float32Array(g.count * 3);
          for (let i = 0; i < g.count; i++) {
            const x = g.pos[i * 3], y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2];
            T[i * 3] = M[0] * x + M[4] * y + M[8] * z + M[12];
            T[i * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13];
            T[i * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
          }
          const ci = col.colliders.length;
          col.colliders.push({ path });
          chunks.push({ T, ci, nt }); total += nt; return;
        }
        default:
          if (world.protos[n.type]) {
            const inst = getInst(n);
            if (inst) {
              for (const b of inst.bindings) if (b.pf === 'exterior' && b.node.type === 'Switch') b.node._ext = true;
              for (const c of inst.nodes) walk(c, M, path, d + 1, noCol);
            }
          }
      }
    }
    for (const n of world.main.nodes) walk(n, mat, [], 1, false);
    const T = new Float32Array(total * 9), N = new Float32Array(total * 3), owner = new Int32Array(total);
    let k = 0;
    for (const ch of chunks) {
      T.set(ch.T, k * 9);
      for (let i = 0; i < ch.nt; i++) {
        const o = (k + i) * 9;
        const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2];
        const vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz);
        if (l > 1e-12) { nx /= l; ny /= l; nz /= l; } else { nx = ny = nz = 0; }
        N[(k + i) * 3] = nx; N[(k + i) * 3 + 1] = ny; N[(k + i) * 3 + 2] = nz;
        owner[k + i] = ch.ci;
      }
      k += ch.nt;
    }
    col.T = T; col.N = N; col.owner = owner; col.stamp = new Int32Array(total); col.n = total;
    const cs = col.cs;
    for (let i = 0; i < total; i++) {
      if (!N[i * 3] && !N[i * 3 + 1] && !N[i * 3 + 2]) continue;
      const o = i * 9;
      const x0 = Math.min(T[o], T[o + 3], T[o + 6]), x1 = Math.max(T[o], T[o + 3], T[o + 6]);
      const z0 = Math.min(T[o + 2], T[o + 5], T[o + 8]), z1 = Math.max(T[o + 2], T[o + 5], T[o + 8]);
      for (let cx = Math.floor(x0 / cs); cx <= Math.floor(x1 / cs); cx++)
        for (let cz = Math.floor(z0 / cs); cz <= Math.floor(z1 / cs); cz++) {
          const key = (cx + 2048) * 8192 + (cz + 2048);
          let a = col.cells.get(key); if (!a) { a = []; col.cells.set(key, a); } a.push(i);
        }
    }
    col.ready = true;
    console.log('collision: ' + total + ' triangles, ' + col.cells.size + ' cells');
  }

  // A building's *exterior* is always solid: the interior/exterior streaming zones (ProximitySensors) extend past the outer walls, so honouring the
  // exterior Switch let you walk through e.g. the angled walls beside the theater doors the moment the interior zone flipped on.
  // Interiors still only collide while loaded.
  col.extAlways = true;
  function colVisible(ci) {
    const p = col.colliders[ci].path;
    for (let i = 0; i < p.length; i += 2) if (p[i].fields.whichChoice !== p[i + 1] && !(col.extAlways && p[i]._ext)) return false;
    return true;
  }
  function gatherTris(x0, z0, x1, z1, out) {
    out.length = 0; col.q++;
    const cs = col.cs;
    for (let cx = Math.floor(x0 / cs); cx <= Math.floor(x1 / cs); cx++)
      for (let cz = Math.floor(z0 / cs); cz <= Math.floor(z1 / cs); cz++) {
        const a = col.cells.get((cx + 2048) * 8192 + (cz + 2048)); if (!a) continue;
        for (let j = 0; j < a.length; j++) {
          const id = a[j]; if (col.stamp[id] === col.q) continue; col.stamp[id] = col.q;
          if (colVisible(col.owner[id])) out.push(id);
        }
      }
  }
  const triBuf = [];
  function groundAt(x, z, top) { // highest upward-facing surface at or below `top`
    gatherTris(x, z, x, z, triBuf);
    let best = -1e9; const T = col.T, N = col.N;
    for (const id of triBuf) {
      if (Math.abs(N[id * 3 + 1]) < 0.5) continue;
      const o = id * 9;
      const ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
      const y = l1 * T[o + 1] + l2 * T[o + 4] + l3 * T[o + 7];
      if (y <= top && y > best) best = y;
    }
    return best > -1e8 ? best : null;
  }
  const cp = [0, 0, 0];
  function closestPtTri(px, py, pz, T, o, out) {
    const ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3], by = T[o + 4], bz = T[o + 5], cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
    const apx = px - ax, apy = py - ay, apz = pz - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) { out[0] = ax; out[1] = ay; out[2] = az; return; }
    const bpx = px - bx, bpy = py - by, bpz = pz - bz;
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) { out[0] = bx; out[1] = by; out[2] = bz; return; }
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); out[0] = ax + v * abx; out[1] = ay + v * aby; out[2] = az + v * abz; return; }
    const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) { out[0] = cx; out[1] = cy; out[2] = cz; return; }
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); out[0] = ax + w * acx; out[1] = ay + w * acy; out[2] = az + w * acz; return; }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); out[0] = bx + w * (cx - bx); out[1] = by + w * (cy - by); out[2] = bz + w * (cz - bz); return; }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
    out[0] = ax + abx * v + acx * w; out[1] = ay + aby * v + acy * w; out[2] = az + abz * v + acz * w;
  }
  function pushOutWalls(p) { // p = {x, y(feet), z}
    const R = avatar.radius, hs = [0.55, 1.2];
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      gatherTris(p.x - R - 0.1, p.z - R - 0.1, p.x + R + 0.1, p.z + R + 0.1, triBuf);
      for (const id of triBuf) {
        if (Math.abs(col.N[id * 3 + 1]) > 0.75) continue;
        for (const h of hs) {
          const sy = p.y + h;
          closestPtTri(p.x, sy, p.z, col.T, id * 9, cp);
          const dx = p.x - cp[0], dy = sy - cp[1], dz = p.z - cp[2];
          const d = Math.hypot(dx, dy, dz);
          if (d < R) {
            let hx = dx, hz = dz; const hl = Math.hypot(hx, hz);
            if (hl < 1e-6) { hx = col.N[id * 3]; hz = col.N[id * 3 + 2]; const l2 = Math.hypot(hx, hz) || 1; hx /= l2; hz /= l2; }
            else { hx /= hl; hz /= hl; }
            const pen = R - Math.max(hl, 0) ; // horizontal separation needed
            const push = hl < R ? (R - hl) : 0;
            if (push > 0) { p.x += hx * push; p.z += hz * push; moved = true; }
          }
        }
      }
      if (!moved) break;
    }
  }

  // ------------------------------------------------------------------ input / movement
  const keys = {};
  let locked = false, dragging = false, touchMode = false, resizeForce = false;
  // ---- options: one table drives the on-screen Options menu (touch + mouse) and the keyboard shortcuts
  const STORE_KEY = '3dfxcity.options.v2';
  const PERSIST = ['collide', 'lit', 'fog', 'dprCap', 'scaleSet', 'palette', 'vertexLit', 'retro', 'dither', 'tex16', 'filter22', 'depthFog'];
  function saveOpts() { try { const o = {}; PERSIST.forEach(k => o[k] = opts[k]); localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (_) { } }
  (function loadOpts() {
    try {
      const o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (o) PERSIST.forEach(k => { if (k in o && typeof o[k] === typeof DEFAULTS[k]) opts[k] = o[k]; });
    } catch (_) { }
  })();
  const v2on = () => AUTH.every(k => opts[k]);
  const scaleCap = () => (touchMode && !opts.scaleSet) ? Math.min(opts.dprCap, 1.5) : opts.dprCap; // touch devices start lower
  const hasFull = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) && document.fullscreenEnabled !== false;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  // type 'sw' = on/off switch, 'val' = cycles through values, 'btn' = one-shot action
  const OPT_TABLE = [
    { sec: 'Voodoo2 authenticity' },
    { id: 'voodoo', type: 'sw', master: true, label: 'Voodoo2 mode', desc: 'Everything below at once', key: 'K', get: v2on,
      set() { if (v2on()) AUTH.forEach(k => opts[k] = DEFAULTS[k]); else AUTH.forEach(k => opts[k] = true); resizeForce = true; },
      msg: () => v2on() ? 'Voodoo2 mode: all authenticity options ON' : 'Voodoo2 mode off' },
    { id: 'vertexLit', type: 'sw', label: 'Per-vertex lighting', desc: 'Gouraud shading, as the card did it', key: 'V', msg: () => 'Per-vertex lighting ' + (opts.vertexLit ? 'ON' : 'OFF (per-pixel)') },
    { id: 'palette', type: 'sw', label: '256-colour palettes', desc: 'The 8-bit palettes the textures shipped with', key: 'P', msg: () => '256-colour palettes ' + (opts.palette ? 'ON' : 'OFF (true colour)') },
    { id: 'tex16', type: 'sw', label: '16-bit textures', desc: 'RGB565 / ARGB4444 texture memory', key: 'T', msg: () => '16-bit textures ' + (opts.tex16 ? 'ON' : 'OFF') },
    { id: 'retro', type: 'sw', label: '800×600, 4:3, no AA', desc: 'Typical Voodoo2 resolution, VGA aspect (the next two also drop AA)', key: 'R', post() { resizeForce = true; }, msg: () => opts.retro ? 'Voodoo2 800×600 (4:3)' : 'Native resolution' },
    { id: 'dither', type: 'sw', label: '16-bit dithered output', desc: 'RGB565 framebuffer, 4×4 ordered dither', key: 'B', msg: () => opts.dither ? '16-bit dithered output' : '24-bit output' },
    { id: 'filter22', type: 'sw', label: 'Video-out filter (4×1)', desc: "Voodoo2's horizontal RAMDAC filter; blurs the dither", key: 'X', msg: () => 'Video-out filter ' + (opts.filter22 ? 'ON' : 'OFF') },
    { id: 'depthFog', type: 'sw', label: 'Depth-based fog', desc: 'Fog by depth (W), not radial distance', key: 'Z', msg: () => 'Depth-based fog ' + (opts.depthFog ? 'ON' : 'OFF') },
    { sec: 'World' },
    { id: 'collide', type: 'sw', label: 'Collision', desc: 'Off = fly (touch: look + walk; keys: Q/E)', key: 'C', msg: () => 'Collision ' + (opts.collide ? 'ON' : 'OFF (fly)') },
    { id: 'lit', type: 'sw', label: 'Lighting', desc: 'Off = full-bright', key: 'L', get: () => !!opts.lit, set() { opts.lit = opts.lit ? 0 : 1; }, msg: () => 'Lighting ' + (opts.lit ? 'ON' : 'OFF (full-bright)') },
    { id: 'fog', type: 'sw', label: 'Fog', key: 'G', msg: () => 'Fog ' + (opts.fog ? 'ON' : 'OFF') },
    { sec: 'Display' },
    { id: 'quality', type: 'val', label: 'Render scale', desc: 'Lower it if the frame rate is poor', get: () => opts.retro ? '800×600' : (+Math.min(window.devicePixelRatio || 1, scaleCap()).toFixed(2)) + '× (max ' + scaleCap() + '×)',
      set() { const c = scaleCap(); opts.dprCap = c >= 2 ? 1 : (c >= 1.5 ? 2 : 1.5); opts.scaleSet = true; resizeForce = true; }, msg: () => 'Render scale ' + opts.dprCap + '×' },
    { id: 'full', type: 'sw', label: 'Fullscreen', key: 'F', hidden: !hasFull, get: isFull,
      set() { const el = document.documentElement; if (!hasFull) return; if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen(); }, noToast: true },
    { id: 'help', type: 'sw', label: 'Keyboard help', key: 'H', desktopOnly: true, set() { opts.help = !opts.help; applyHelp(); }, noToast: true },
    { id: 'reset', type: 'btn', label: 'Reset all options', set() { PERSIST.forEach(k => { if (k !== 'dprCap' && k !== 'scaleSet') opts[k] = DEFAULTS[k]; }); resizeForce = true; }, msg: () => 'Options reset' }
  ];
  const act = {};
  for (const o of OPT_TABLE) {
    if (!o.id) continue;
    if (!o.get) o.get = () => !!opts[o.id];
    if (!o.set) o.set = () => { opts[o.id] = !opts[o.id]; };
    act[o.id] = () => {
      o.set(); if (o.post) o.post();
      if (o.msg && !o.noToast) hud(o.msg());
      saveOpts(); refreshMenu();
    };
  }
  const KEYMAP = {}; for (const o of OPT_TABLE) if (o.key) KEYMAP['Key' + o.key] = o.id;
  function applyHelp() { $('help').style.display = opts.help && !touchMode ? 'block' : 'none'; }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(n => document.addEventListener(n, () => refreshMenu()));
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.repeat) { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); return; }
    if (KEYMAP[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) act[KEYMAP[e.code]]();
    else if (e.code === 'KeyM') toggleMenu();
    else if (e.code === 'Escape') closeMenu();
    else if (e.code === 'Enter' && !menuOpen && e.target.tagName !== 'BUTTON') pickTouch();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  // click / Enter: activate the TouchSensor under the crosshair (doors, counters...)
  const inv = new Float32Array(16);
  // nx, ny: optional point in normalised device coords (x right, y up); default = screen centre
  function pickTouch(nx, ny) {
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    let dx = -sy * cp, dy = sp, dz = -cy * cp;
    if (nx !== undefined) {
      const a = nx * view.tan * view.aspect, b = ny * view.tan;
      dx += cy * a + sy * sp * b; dy += cp * b; dz += -sy * a + cy * sp * b;
      const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    }
    let bestT = 8, best = null;
    const test = (it) => {
      if (!M4.invert(inv, it.m)) return;
      const ox = inv[0] * cam.x + inv[4] * cam.y + inv[8] * cam.z + inv[12], oy = inv[1] * cam.x + inv[5] * cam.y + inv[9] * cam.z + inv[13], oz = inv[2] * cam.x + inv[6] * cam.y + inv[10] * cam.z + inv[14];
      const ex = inv[0] * dx + inv[4] * dy + inv[8] * dz, ey = inv[1] * dx + inv[5] * dy + inv[9] * dz, ez = inv[2] * dx + inv[6] * dy + inv[10] * dz;
      const P = it.mesh.geom.pos, n = it.mesh.geom.count;
      for (let i = 0; i < n; i += 3) {
        const o = i * 3;
        const e1x = P[o + 3] - P[o], e1y = P[o + 4] - P[o + 1], e1z = P[o + 5] - P[o + 2];
        const e2x = P[o + 6] - P[o], e2y = P[o + 7] - P[o + 1], e2z = P[o + 8] - P[o + 2];
        const px = ey * e2z - ez * e2y, py = ez * e2x - ex * e2z, pz = ex * e2y - ey * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-12) continue;
        const id = 1 / det, tx = ox - P[o], ty = oy - P[o + 1], tz = oz - P[o + 2];
        const u = (tx * px + ty * py + tz * pz) * id; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const v = (ex * qx + ey * qy + ez * qz) * id; if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * id;
        if (t > 0.05 && t < bestT) { bestT = t; best = it; }
      }
    };
    for (let i = 0; i < nOp; i++) test(drawOpaque[i]);
    for (let i = 0; i < nBl; i++) if (drawBlend[i].mesh.transp < 0.99) test(drawBlend[i]);
    if (best && best.touch && best.touch._fire) {
      for (const ts of best.touch._fire) ts._trig = world.time;
      hud('click');
    }
  }
  canvas.addEventListener('click', (e) => {
    if (e.pointerType === 'touch') return; // touch input is handled by the pointer handlers below
    if (menuOpen) { closeMenu(); return; }
    if (!locked && canvas.requestPointerLock) canvas.requestPointerLock(); else pickTouch();
  });
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; setLockHint(); });
  canvas.addEventListener('mousedown', () => { dragging = true; });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!locked && !dragging) return;
    cam.yaw -= e.movementX * 0.0025; cam.pitch -= e.movementY * 0.0025;
    cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch));
  });
  // ---- touch controls: floating joystick (left 45% of screen), drag-to-look (rest), tap = use / activate
  const joy = { x: 0, y: 0, run: false };
  const JOY_R = 60;           // joystick radius in CSS px
  const tp = { joy: null, look: null };
  function enableTouchUI() {
    if (touchMode) return;
    touchMode = true;
    document.body.classList.add('touch');
    applyHelp(); setLockHint();
    resizeForce = true;
    hud('Left thumb: move · Drag right side: look · Tap: use doors', 4000);
  }
  // touch-only devices get the touch UI immediately; hybrids get it on first touch
  const autoTouch = () => { if (window.matchMedia && !matchMedia('(any-pointer: fine)').matches && navigator.maxTouchPoints > 0) enableTouchUI(); }; // called at the end, once the menu/HUD exist

  function setJoyVisual(rec, dx, dy) {
    const b = $('joyBase'), k = $('joyKnob');
    b.style.left = rec.sx + 'px'; b.style.top = rec.sy + 'px'; b.style.display = 'block';
    k.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  }
  function updateJoy(rec) {
    let dx = rec.x - rec.sx, dy = rec.y - rec.sy;
    const l = Math.hypot(dx, dy);
    if (l > JOY_R) { dx *= JOY_R / l; dy *= JOY_R / l; }
    setJoyVisual(rec, dx, dy);
    let mag = Math.min(1, l / JOY_R);
    if (mag < 0.12) { joy.x = joy.y = 0; joy.run = false; return; }
    joy.x = dx / JOY_R; joy.y = -dy / JOY_R;
    joy.run = mag > 0.93;
  }
  document.addEventListener('pointerdown', (e) => { // on the document so the black bars around the 4:3 view respond too
    if (e.pointerType !== 'touch') return;
    if (e.target !== canvas && e.target !== document.body && e.target !== document.documentElement) return; // buttons and the menu handle their own
    e.preventDefault(); enableTouchUI();
    if (menuOpen) { closeMenu(); return; } // first tap outside the menu just closes it
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
    const rec = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0 };
    if (e.clientX < window.innerWidth * 0.45 && !tp.joy) { tp.joy = rec; updateJoy(rec); }
    else if (!tp.look) tp.look = rec;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') return;
    e.preventDefault();
    const rec = tp.joy && tp.joy.id === e.pointerId ? tp.joy : (tp.look && tp.look.id === e.pointerId ? tp.look : null);
    if (!rec) return;
    rec.moved = Math.max(rec.moved, Math.hypot(e.clientX - rec.sx, e.clientY - rec.sy));
    if (rec === tp.look) {
      cam.yaw -= (e.clientX - rec.x) * 0.006;
      cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch - (e.clientY - rec.y) * 0.006));
    }
    rec.x = e.clientX; rec.y = e.clientY;
    if (rec === tp.joy) updateJoy(rec);
  });
  function endPointer(e) {
    if (e.pointerType !== 'touch') return;
    const rec = tp.joy && tp.joy.id === e.pointerId ? tp.joy : (tp.look && tp.look.id === e.pointerId ? tp.look : null);
    if (!rec) return;
    if (e.type === 'pointerup' && rec.moved < 14 && performance.now() - rec.t0 < 350) {
      const r = canvas.getBoundingClientRect(); // canvas may be letterboxed (4:3 mode)
      pickTouch(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); // tap = use
    }
    if (rec === tp.joy) { tp.joy = null; joy.x = joy.y = 0; joy.run = false; $('joyBase').style.display = 'none'; }
    else tp.look = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  window.addEventListener('contextmenu', (e) => { if (touchMode) e.preventDefault(); });

  // on-screen menu
  const menu = $('menu');
  const rows = [];
  (function buildMenu() {
    const add = (tag, cls, txt, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; (parent || menu).appendChild(e); return e; };
    add('div', 'ttl', 'Options');
    for (const o of OPT_TABLE) {
      if (o.sec) { add('div', 'lbl', o.sec); continue; }
      if (o.hidden) continue;
      const b = add('button', 'row' + (o.master ? ' master' : '') + (o.desktopOnly ? ' deskonly' : '') + (o.type === 'btn' ? ' act' : ''), null);
      b.type = 'button'; b.dataset.id = o.id;
      const t = add('span', 'txt', null, b);
      add('span', 'nm', o.label, t);
      if (o.desc) add('span', 'ds', o.desc, t);
      const side = add('span', 'side', null, b);
      if (o.key) add('kbd', null, o.key, side);
      let st = null;
      if (o.type !== 'btn') st = add('span', o.type === 'val' ? 'val' : 'sw', null, side);
      rows.push({ o, b, st });
    }
  })();
  function refreshMenu() {
    for (const r of rows) {
      const v = r.o.get();
      if (r.o.type === 'val') r.st.textContent = v;
      else if (r.o.type === 'sw') { r.b.classList.toggle('on', !!v); r.b.setAttribute('aria-pressed', v ? 'true' : 'false'); }
    }
  }
  let menuOpen = false;
  function setLockHint() { $('lockhint').style.display = (locked || touchMode || menuOpen) ? 'none' : 'block'; }
  function openMenu() { menuOpen = true; menu.classList.add('open'); refreshMenu(); if (document.exitPointerLock) document.exitPointerLock(); setLockHint(); }
  function closeMenu() { menuOpen = false; menu.classList.remove('open'); setLockHint(); }
  function toggleMenu() { menuOpen ? closeMenu() : openMenu(); }
  $('menuBtn').addEventListener('click', (e) => { if (e.detail) $('menuBtn').blur(); toggleMenu(); });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (e.detail) b.blur(); // pointer clicks don't keep focus, so a later Enter means "use", not "press this again"
    if (b.dataset.id && act[b.dataset.id]) act[b.dataset.id]();
  });
  // the menu scrolls on its own; keep its touches away from the game's look/joystick handlers
  menu.addEventListener('pointerdown', (e) => e.stopPropagation());
  $('menuBtn').addEventListener('pointerdown', (e) => e.stopPropagation());
  // Fullscreen: the whole page goes fullscreen so the overlays stay usable. Hidden where the browser can't (e.g. iPhone Safari).
  (function fullscreenButton() {
    const btn = $('fsBtn'), root = document.documentElement;
    const enter = root.requestFullscreen || root.webkitRequestFullscreen, exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (!enter || !exit || document.fullscreenEnabled === false) return;
    const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
    const sync = () => { btn.classList.toggle('on', isFull()); btn.title = isFull() ? 'Exit fullscreen' : 'Fullscreen'; btn.setAttribute('aria-label', btn.title); resizeForce = true; };
    btn.style.display = 'block';
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', () => {
      const r = isFull() ? exit.call(document) : enter.call(root);
      if (r && r.catch) r.catch(() => hud('Fullscreen was blocked by the browser'));
      btn.blur(); // so Enter/Space keep meaning "use" in the game
    });
    document.addEventListener('fullscreenchange', sync); document.addEventListener('webkitfullscreenchange', sync);
    sync();
  })();
  refreshMenu();

  let hudTimer = 0;
  function hud(t, ms) { const el = $('toast'); el.textContent = t; el.style.opacity = 1; clearTimeout(hudTimer); hudTimer = setTimeout(() => el.style.opacity = 0, ms || 2200); }

  const player = { x: -10, y: 0.18, z: -32, vy: 0 };
  window.__dbg = { player, cam, opts, mgr, col, keys, tune, texCache, getPalette, pushOutWalls, groundAt, avatar, colVisible, drawOpaque, drawBlend, getN: () => [nOp, nBl] };
  function gotoViewpoint(i) {
    const v = world.viewpoints[i]; if (!v) return;
    const p = v.fields.position || [0, 1.8, 0], o = v.fields.orientation || [0, 1, 0, 0];
    cam.yaw = o[1] >= 0 ? o[3] : -o[3]; cam.pitch = 0;
    player.x = p[0]; player.z = p[2]; player.y = p[1] - avatar.eye; player.vy = 0;
    hud(v.fields.description || ('Viewpoint ' + (i + 1)));
  }

  function move(dt) {
    const run = keys.ShiftLeft || keys.ShiftRight || joy.run;
    const nav = world.nav && world.nav.fields;
    const speed = ((nav && nav.speed) || 2) * (run ? 3.2 : 1.7);
    let fwd = joy.y, side = joy.x; // analog joystick; keys add full-strength input
    if (keys.KeyW || keys.ArrowUp) fwd += 1;
    if (keys.KeyS || keys.ArrowDown) fwd -= 1;
    if (keys.KeyD) side += 1;
    if (keys.KeyA) side -= 1;
    if (keys.ArrowLeft) cam.yaw += 1.8 * dt;
    if (keys.ArrowRight) cam.yaw -= 1.8 * dt;
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    let dx = (-sy * fwd + cy * side), dz = (-cy * fwd - sy * side);
    const dl = Math.hypot(dx, dz); if (dl > 1) { dx /= dl; dz /= dl; }
    dx *= speed * dt; dz *= speed * dt;
    if (!opts.collide || !col.ready) {
      player.x += dx; player.z += dz;
      player.y += Math.sin(cam.pitch) * Math.max(-1, Math.min(1, fwd)) * speed * dt; // fly toward where you look
      if (keys.KeyE || keys.Space) player.y += speed * dt; if (keys.KeyQ) player.y -= speed * dt;
      player.vy = 0;
    } else {
      // sub-step to avoid tunnelling
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
      for (let s = 0; s < steps; s++) {
        player.x += dx / steps; player.z += dz / steps;
        const g0 = groundAt(player.x, player.z, player.y + avatar.step);
        if (g0 !== null && g0 > player.y && g0 - player.y <= avatar.step) player.y = g0;
        pushOutWalls(player);
      }
      let g = groundAt(player.x, player.z, player.y + avatar.step);
      if (g === null && player.vy === 0) { // a hairline gap between two floor pieces: use ground just beside the feet, if it is at the same height
        for (const [ox, oz] of [[0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) {
          const g2 = groundAt(player.x + ox, player.z + oz, player.y + avatar.step);
          if (g2 !== null && Math.abs(g2 - player.y) < 0.3) { g = g2; break; }
        }
      }
      if (g !== null && player.y - g < 0.3 && player.vy <= 0) { player.y = g; player.vy = 0; }
      else { player.vy -= 14 * dt; player.y += player.vy * dt; if (g !== null && player.y <= g) { player.y = g; player.vy = 0; } }
      if (player.y < -40) gotoViewpoint(0);
    }
    cam.x = player.x; cam.z = player.z; cam.y = player.y + avatar.eye;
  }

  // ------------------------------------------------------------------ main loop
  let last = 0, fpsAcc = 0, fpsN = 0, fpsT = 0, frames = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, scaleCap());
    let w = Math.floor(window.innerWidth * dpr), h = Math.floor(window.innerHeight * dpr);
    if (opts.retro) { w = 800; h = 600; } // typical Voodoo2 mode, 800x600 (4:3), upscaled by the browser and letterboxed via CSS
    canvas.classList.toggle('retro', !!opts.retro);
    if (window.__forceSize) { w = window.__forceSize[0]; h = window.__forceSize[1]; } // test hook: fixed render size
    if (resizeForce || canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; resizeForce = false; }
  }
  const LOCNAME = ['Outside', 'Movie Theater', 'Software Store', 'Hardware Store', 'Post Office', 'Company Building', 'Developer Info', 'Train Station'];

  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    world.time = ts / 1000; curFrame++; world.frame = curFrame;
    resize();
    updateTimeSensors(world.time);
    runRoutes();
    if (!col.ready && !col.failed && curFrame > 3) { try { buildCollision(); } catch (e) { console.error(e); col.ready = false; col.failed = true; opts.collide = false; } } // one attempt only
    if (colDirty) colDirty = false;
    move(dt);
    render();
    runManager();
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) { $('fps').textContent = Math.round(fpsN / fpsAcc) + ' fps · ' + (nOp + nBl) + ' draws · ' + LOCNAME[mgr.state]; fpsAcc = 0; fpsN = 0; }
  }

  async function boot() {
    try {
      await loadWorld();
      setStatus('Building scene…'); await tick();
      const nav = world.nav && world.nav.fields;
      if (nav && nav.avatarSize) { avatar.radius = Math.max(0.22, nav.avatarSize[0]); avatar.eye = nav.avatarSize[1]; avatar.step = nav.avatarSize[2]; }
      if (nav && nav.visibilityLimit) FAR = nav.visibilityLimit;
      gotoViewpoint(0);
      $('loading').style.display = 'none';
      requestAnimationFrame(frame);
    } catch (e) {
      console.error(e); setStatus('Error: ' + e.message);
    }
  }
  autoTouch();
  boot();
})();
