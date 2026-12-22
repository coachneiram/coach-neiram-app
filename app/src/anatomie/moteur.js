/**
 * Moteur de rendu WebGL 2, sans dependance.
 *
 * Le corps est dessine en un seul appel. Peau par quaternions duaux (les
 * articulations flechies gardent leur volume). Les muscles cibles sont un
 * seuil net et anticrenele sur un champ lisse, calcule au pixel.
 */
import { m4Mul, m4Ortho, m4Perspective, m4Regard, add, mul, norm, D } from "./vecteurs.js";

const FOND = [0.0033, 0.0033, 0.0037]; // #0B0B0C en lineaire

const COMMUN = `#version 300 es
precision highp float; precision highp int;`;
const PEAU = `
uniform vec4 uOs[64];
void peau(vec3 p, vec3 n, vec4 os, vec4 w, out vec3 q, out vec3 m){
  ivec4 i = ivec4(os + 0.5) * 2;
  vec4 r0 = uOs[i.x], r = r0 * w.x, d = uOs[i.x+1] * w.x;
  float s;
  s = dot(uOs[i.y], r0) < 0.0 ? -w.y : w.y; r += uOs[i.y]*s; d += uOs[i.y+1]*s;
  s = dot(uOs[i.z], r0) < 0.0 ? -w.z : w.z; r += uOs[i.z]*s; d += uOs[i.z+1]*s;
  s = dot(uOs[i.w], r0) < 0.0 ? -w.w : w.w; r += uOs[i.w]*s; d += uOs[i.w+1]*s;
  float l = 1.0/length(r); r *= l; d *= l;
  q = p + 2.0*cross(r.xyz, cross(r.xyz, p) + r.w*p) + 2.0*(r.w*d.xyz - d.w*r.xyz + cross(r.xyz, d.xyz));
  m = n + 2.0*cross(r.xyz, cross(r.xyz, n) + r.w*n);
  // Epaule : les quaternions duaux gonflent l'aisselle bras leves ; un melange lineaire y retient la peau.
  float bras = 0.0, tronc = 0.0;
  for (int k = 0; k < 4; k++) { int o = i[k] / 2; if (o == 6 || o == 15 || o == 19 || o == 28) bras += w[k]; else if (o == 2 || o == 5 || o == 18) tronc += w[k]; }
  float mel = min(3.4 * bras * tronc, 0.75);
  if (mel > 0.01) {
    vec3 ql = vec3(0.0);
    for (int k = 0; k < 4; k++) { vec4 a = uOs[i[k]], b = uOs[i[k]+1]; ql += w[k] * (p + 2.0*cross(a.xyz, cross(a.xyz, p) + a.w*p) + 2.0*(a.w*b.xyz - b.w*a.xyz + cross(a.xyz, b.xyz))); }
    q = mix(q, ql, mel);
  }
}`;
const VS_CORPS = COMMUN + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aO; layout(location=3) in vec4 aW; layout(location=4) in vec4 aM; layout(location=5) in float aV;
uniform mat4 uVP, uLum; uniform vec4 uAct;
out vec3 vP, vN; out vec4 vM, vL; out float vV, vA;` + PEAU + `
void main(){ vec3 p, n;
  // Intensite du moment, cote gauche ou droit ; le muscle qui travaille gonfle de quelques millimetres.
  float g = smoothstep(-0.014, 0.014, aP.x), prin = mix(uAct.y, uAct.x, g), sec = mix(uAct.w, uAct.z, g);
  vA = aM.y >= aM.z ? prin : sec;
  peau(aP + aN * 0.0065 * vA * smoothstep(0.5, 1.0, aM.y + 0.6 * aM.z), aN, aO, aW, p, n); vP = p; vN = n; vM = aM; vV = aV; vL = uLum * vec4(p + n*0.012, 1.0); gl_Position = uVP * vec4(p, 1.0); }`;
const VS_OMBRE_CORPS = COMMUN + `
layout(location=0) in vec3 aP; layout(location=2) in vec4 aO; layout(location=3) in vec4 aW;
uniform mat4 uLum;` + PEAU + `
void main(){ vec3 p, n; peau(aP, vec3(0.0,1.0,0.0), aO, aW, p, n); gl_Position = uLum * vec4(p, 1.0); }`;
const VS_OBJET = COMMUN + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
uniform mat4 uVP, uLum, uM;
out vec3 vP, vN; out vec4 vL;
void main(){ vec4 p = uM * vec4(aP, 1.0); vP = p.xyz; mat3 m = mat3(uM);
  vN = m * (aN / vec3(dot(m[0],m[0]), dot(m[1],m[1]), dot(m[2],m[2])));
  vL = uLum * vec4(p.xyz + normalize(vN)*0.006, 1.0); gl_Position = uVP * p; }`;
const VS_OMBRE_OBJET = COMMUN + `
layout(location=0) in vec3 aP; uniform mat4 uLum, uM; void main(){ gl_Position = uLum * uM * vec4(aP, 1.0); }`;
const FS_OMBRE = COMMUN + ` out vec4 o; void main(){ o = vec4(1.0); }`;

const LUMIERE = `
uniform vec3 uOeil, uCle, uAppoint, uContre;
uniform highp sampler2DShadow uOmbre;
uniform float uPixel;
float ombre(vec4 l, float r){
  vec3 c = l.xyz * 0.5 + 0.5; if (c.z > 1.0) return 1.0;
  float s = 0.0, k = r * uPixel; c.z -= 0.0012;
  s += texture(uOmbre, c + vec3(-0.94*k,-0.40*k,0.0)); s += texture(uOmbre, c + vec3(0.94*k,0.40*k,0.0));
  s += texture(uOmbre, c + vec3(-0.40*k,0.94*k,0.0)); s += texture(uOmbre, c + vec3(0.40*k,-0.94*k,0.0));
  s += texture(uOmbre, c + vec3(0.0));
  return s * 0.2;
}
// Sur le corps : un bras qui passe devant le buste ne doit pas y laisser une tache dure.
float ombreDouce(vec4 l){
  vec3 c = l.xyz * 0.5 + 0.5; if (c.z > 1.0) return 1.0;
  float s = 0.0; c.z -= 0.0022;
  for (int i=0;i<12;i++){ float a = float(i)*2.39996, r = sqrt((float(i)+0.5)/12.0)*7.5*uPixel; s += texture(uOmbre, c + vec3(cos(a)*r, sin(a)*r, 0.0)); }
  return mix(0.42, 1.0, s/12.0);
}
vec3 ton(vec3 c){ c = (c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14); return pow(clamp(c,0.0,1.0), vec3(1.0/2.2)); }
vec3 eclairer(vec3 n, vec3 v, vec3 alb, float creux, float o, float brillance, float force, float lisere){
  float c = max(dot(n,uCle),0.0), a = max(dot(n,uAppoint)*0.6+0.4,0.0), ciel = n.y*0.5+0.5;
  vec3 l = vec3(1.0,0.97,0.93)*c*o*2.05 + vec3(0.72,0.80,1.0)*a*a*0.42 + mix(vec3(0.075,0.072,0.07), vec3(0.23,0.24,0.27), ciel);
  vec3 h = normalize(uCle+v); float s = pow(max(dot(n,h),0.0), brillance)*o;
  float fr = pow(1.0-max(dot(n,v),0.0), 3.2), rim = fr*max(dot(n,uContre)+0.35,0.0);
  return alb*l*creux + force*s*vec3(1.0,0.98,0.95)*creux + vec3(0.80,0.88,1.0)*rim*0.55*creux*lisere;
}`;
const FS_CORPS = COMMUN + `
in vec3 vP, vN; in vec4 vM, vL; in float vV, vA; out vec4 o;` + LUMIERE + `
uniform vec3 uRouge, uRose; uniform float uDebug;
void main(){
  vec3 n = normalize(vN), v = normalize(uOeil - vP);
  float r = vM.x, creux = mix(0.42, 1.20, smoothstep(0.12, 0.85, r));
  vec3 alb = vec3(0.200, 0.206, 0.224);
  float bril = 26.0, force = 0.10;
  // Vetement : tissu sombre et mat, meme bord net que les muscles.
  float wv = max(fwidth(vV), 1e-4), tissu = smoothstep(0.5-wv*0.7, 0.5+wv*0.7, vV);
  alb = mix(alb, vec3(0.030,0.031,0.036), tissu); force = mix(force, 0.028, tissu); bril = mix(bril, 9.0, tissu);
  float ourlet = tissu * (1.0 - smoothstep(0.5, 0.5+0.17, vV));
  alb = mix(alb, vec3(0.062,0.063,0.070), ourlet*0.8);
  // Muscles : p + s franchit 0,5 au bord de la zone, p = s separe les deux teintes.
  float t = vM.y + vM.z, wt = max(fwidth(t), 1e-4), dansZone = smoothstep(0.5-wt*0.7, 0.5+wt*0.7, t);
  float e = vM.y - vM.z, we = max(fwidth(e), 1e-4), prin = smoothstep(-we*0.7, we*0.7, e);
  vec3 cible = mix(uRose, uRouge, prin);
  // Au repos : rouge eteint, la zone reste reperable. A l'effort : rouge vif, eclaire de l'interieur.
  float feu = smoothstep(0.1, 1.0, vA);
  cible = mix(mix(vec3(0.085, 0.040, 0.046), cible, 0.20), cible * 1.22, feu);
  // Cote qui ne travaille pas : la peau reprend presque sa couleur.
  dansZone *= mix(0.12, 1.0, smoothstep(0.02, 0.14, vA));
  // Liseré de profondeur : le muscle s'assombrit legerement juste avant son bord.
  float bord = smoothstep(0.5, 0.80, t);
  cible *= mix(0.74, 1.0, bord);
  // Sous un vetement, le muscle teinte le tissu sans l'effacer : rouge sombre et mat, ourlet et bretelles lisibles.
  vec3 teint = cible * mix(0.30, 0.62, feu) + vec3(0.012); teint = mix(teint, vec3(0.045,0.040,0.046), ourlet * 0.85);
  cible = mix(cible, teint, tissu);
  alb = mix(alb, cible, dansZone); force = mix(force, mix(0.10, 0.028, tissu), dansZone); bril = mix(bril, mix(30.0, 9.0, tissu), dansZone);
  float om = ombreDouce(vL);
  vec3 c = eclairer(n, v, alb, creux, om, bril, force, 1.0);
  c += dansZone * mix(0.35, 1.0, prin) * (1.0 - 0.62*tissu) * mix(uRose*0.6, uRouge, prin) * mix(0.02, 0.62, feu*feu) * mix(0.55, 1.0, bord) * creux;
  if (uDebug > 1.5) { o = dansZone > 0.5 ? (prin > 0.5 && vA > 0.5 ? vec4(1.0,0.0,0.0,1.0) : vec4(0.0,1.0,0.0,1.0)) : vec4(1.0,0.0,1.0,1.0); return; } // mesure de visibilite
  if (uDebug > 0.5) c = mix(vec3(0.5), alb, 1.0) * (0.35 + 0.65*max(dot(n,v),0.0));
  o = vec4(ton(c), 1.0);
}`;
const FS_OBJET = COMMUN + `
in vec3 vP, vN; in vec4 vL; out vec4 o;` + LUMIERE + `
uniform vec4 uCouleur; uniform float uAlpha;
void main(){
  vec3 n = normalize(vN), v = normalize(uOeil - vP); if (!gl_FrontFacing) n = -n;
  float metal = uCouleur.a;
  vec3 c = eclairer(n, v, uCouleur.rgb, 1.0, ombre(vL, 1.4), mix(12.0, 60.0, metal), mix(0.02, 0.55, metal), mix(0.10, 0.6, metal));
  if (metal > 0.4) { vec3 r = reflect(-v, n); c += uCouleur.rgb * (0.35 + 0.9*smoothstep(-0.1, 0.9, r.y)) * metal * 0.5; }
  o = vec4(ton(c), uAlpha);
}`;
const VS_SOL = COMMUN + `
layout(location=0) in vec2 aP; uniform mat4 uVP, uLum; uniform vec3 uCentre; out vec3 vP; out vec4 vL;
void main(){ vec3 p = vec3(aP.x*3.2+uCentre.x, 0.0, aP.y*3.2+uCentre.z); vP = p; vL = uLum*vec4(p,1.0); gl_Position = uVP*vec4(p,1.0); }`;
const FS_SOL = COMMUN + `
in vec3 vP; in vec4 vL; out vec4 o;` + LUMIERE + `
uniform vec3 uCentre;
void main(){
  float d = length((vP - uCentre).xz), halo = exp(-d*d*0.62);
  vec3 l = vL.xyz*0.5+0.5; float s = 0.0, s2 = 0.0;
  // Bruit d'angle par pixel : l'ombre est douce sans bandes.
  float a0 = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453)*6.2832;
  for (int i=0;i<14;i++){ float a = a0 + float(i)*2.39996, r = sqrt((float(i)+0.5)/14.0); vec2 q = vec2(cos(a),sin(a))*r; s += texture(uOmbre, vec3(l.xy+q*uPixel*7.0, l.z-0.001)); s2 += texture(uOmbre, vec3(l.xy+q*uPixel*26.0, l.z-0.002)); }
  float om = mix(s, s2, 0.5)/14.0;
  vec3 c = mix(vec3(${FOND.join(",")}), vec3(0.050,0.051,0.056)*mix(0.10,1.0,om) + 0.0025, halo);
  o = vec4(pow(c, vec3(1.0/2.2)), 1.0);
}`;

function programme(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); gl.deleteShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) { const m = gl.getShaderInfoLog(o); throw new Error("nuanceur : " + m); }
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("programme : " + gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), nom = a.name.replace("[0]", ""); u[nom] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

/**
 * Cree le moteur sur un canvas. Leve une erreur si WebGL 2 est absent.
 * Aucune donnee du corps n'est gardee ici : `poserCorps` les envoie au GPU.
 */
export function creerMoteur(canvas, { conserver = false } = {}) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "default", preserveDrawingBuffer: conserver });
  if (!gl) throw new Error("WebGL 2 indisponible");
  const PC = programme(gl, VS_CORPS, FS_CORPS), PO = programme(gl, VS_OBJET, FS_OBJET), PS = programme(gl, VS_SOL, FS_SOL);
  const OC = programme(gl, VS_OMBRE_CORPS, FS_OMBRE), OO = programme(gl, VS_OMBRE_OBJET, FS_OMBRE);
  const TO = 1024;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, TO, TO);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const tampon = (loc, data, taille, type, norme = false, cible = gl.ARRAY_BUFFER) => {
    const b = gl.createBuffer(); gl.bindBuffer(cible, b); gl.bufferData(cible, data, gl.STATIC_DRAW);
    if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, taille, type, norme, 0, 0); }
    return b;
  };
  const sol = gl.createVertexArray(); gl.bindVertexArray(sol); tampon(0, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2, gl.FLOAT); gl.bindVertexArray(null);

  let corps = null, detruit = false;
  const geos = new Map();
  let taille = [1, 1];

  const api = {
    gl,
    redimensionner(w, h, dpr = 1) {
      const r = Math.min(2, dpr), W = Math.max(1, Math.round(w * r)), H = Math.max(1, Math.round(h * r));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      taille = [W, H];
    },
    poserCorps(c) {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const n16 = new Int16Array(4 * c.n); for (let i = 0; i < c.n; i++) for (let d = 0; d < 3; d++) n16[4 * i + d] = Math.round(c.normales[3 * i + d] * 32767);
      const tampons = [tampon(0, c.positions, 3, gl.FLOAT), tampon(1, n16, 4, gl.SHORT, true), tampon(2, c.osSommets, 4, gl.UNSIGNED_BYTE), tampon(3, c.poids, 4, gl.UNSIGNED_BYTE, true)];
      const masques = tampon(4, new Uint8Array(4 * c.n), 4, gl.UNSIGNED_BYTE, true);
      const vet = tampon(5, new Uint8Array(c.n), 1, gl.UNSIGNED_BYTE, true);
      tampons.push(masques, vet, tampon(-1, c.index, 0, 0, false, gl.ELEMENT_ARRAY_BUFFER));
      gl.bindVertexArray(null);
      if (corps) { corps.tampons.forEach((b) => gl.deleteBuffer(b)); gl.deleteVertexArray(corps.vao); }
      corps = { vao, tampons, masques, vet, n: c.n, nb: c.index.length, source: c };
    },
    /** Choisit les muscles : somme des champs, une seule fois par exercice. */
    cibler(principaux, secondaires, brassiere = false) {
      const { source: c, n } = corps, ng = c.groupes.length, M = new Uint8Array(4 * n), V = new Uint8Array(n);
      const a = principaux.map((g) => c.groupes.indexOf(g)).filter((x) => x >= 0), b = secondaires.map((g) => c.groupes.indexOf(g)).filter((x) => x >= 0 && !a.includes(x));
      for (let i = 0; i < n; i++) {
        let p = 0, s = 0;
        for (const g of a) p += c.champs[i * ng + g];
        for (const g of b) s += c.champs[i * ng + g];
        M[4 * i] = c.relief[i]; M[4 * i + 1] = Math.min(255, p); M[4 * i + 2] = Math.min(255, s);
        V[i] = Math.max(c.vetements[2 * i], brassiere ? c.vetements[2 * i + 1] : 0);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, corps.masques); gl.bufferData(gl.ARRAY_BUFFER, M, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, corps.vet); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW);
    },
    /**
     * os : Float32Array de quaternions duaux (8 par os).
     * objets : [{ cle, geo: () => {p, n, i}, m, c: [r,v,b,metal] }]
     * camera : { lacet, tangage, distance, cible, decalage }
     * activite : intensite 0 a 1 [principal G, principal D, secondaire G, secondaire D]
     */
    dessiner({ os, objets = [], camera, activite = [1, 1, 1, 1], debug = 0 }) {
      if (detruit || gl.isContextLost() || !corps) return;
      const ly = camera.lacet * D, lt = camera.tangage * D, C = camera.cible;
      const dirC = (y, t) => [Math.sin(y) * Math.cos(t), Math.sin(t), Math.cos(y) * Math.cos(t)];
      const oeil = add(C, mul(dirC(ly, lt), camera.distance));
      const fov = (camera.champ || 26) * D;
      const VP = m4Mul(m4Perspective(fov, taille[0] / taille[1], 0.2, 20), m4Regard(oeil, C));
      const cle = norm(dirC(ly - 42 * D, 50 * D)), appoint = norm(dirC(ly + 58 * D, 12 * D)), contre = norm(dirC(ly + 155 * D, 28 * D));
      const R = camera.rayon || 1.5;
      const LUM = m4Mul(m4Ortho(R, R, 0.1, 8), m4Regard(add(C, mul(cle, 4)), C));
      for (const o of objets) if (!geos.has(o.cle)) {
        const g = o.geo(), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        const b = [tampon(0, new Float32Array(g.p), 3, gl.FLOAT), tampon(1, new Float32Array(g.n), 3, gl.FLOAT), tampon(-1, new Uint16Array(g.i), 0, 0, false, gl.ELEMENT_ARRAY_BUFFER)];
        gl.bindVertexArray(null); geos.set(o.cle, { vao, b, nb: g.i.length });
      }
      // 1. Carte d'ombre
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, TO, TO); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      gl.useProgram(OC.p); gl.uniform4fv(OC.u.uOs, os); gl.uniformMatrix4fv(OC.u.uLum, false, LUM);
      gl.bindVertexArray(corps.vao); if (debug < 2) gl.drawElements(gl.TRIANGLES, corps.nb, gl.UNSIGNED_INT, 0);
      gl.useProgram(OO.p); gl.uniformMatrix4fv(OO.u.uLum, false, LUM);
      if (debug < 2) for (const o of objets) { if (o.sansOmbre) continue; const g = geos.get(o.cle); gl.bindVertexArray(g.vao); gl.uniformMatrix4fv(OO.u.uM, false, o.m); gl.drawElements(gl.TRIANGLES, g.nb, gl.UNSIGNED_SHORT, 0); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      // 2. Image
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, taille[0], taille[1]);
      gl.clearColor(11 / 255, 11 / 255, 12 / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      const commun = (P) => {
        gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, VP); gl.uniformMatrix4fv(P.u.uLum, false, LUM);
        gl.uniform3fv(P.u.uOeil, oeil); gl.uniform3fv(P.u.uCle, cle); gl.uniform3fv(P.u.uAppoint, appoint); gl.uniform3fv(P.u.uContre, contre);
        gl.uniform1i(P.u.uOmbre, 0); gl.uniform1f(P.u.uPixel, 1 / TO);
      };
      commun(PC); gl.uniform4fv(PC.u.uOs, os); gl.uniform3fv(PC.u.uRouge, [0.66, 0.012, 0.014]); gl.uniform3fv(PC.u.uRose, [0.46, 0.150, 0.135]); gl.uniform1f(PC.u.uDebug, debug); gl.uniform4fv(PC.u.uAct, activite);
      gl.enable(gl.CULL_FACE); gl.bindVertexArray(corps.vao); gl.drawElements(gl.TRIANGLES, corps.nb, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE);
      commun(PO); gl.uniform1f(PO.u.uAlpha, 1);
      for (const o of objets) { if (o.face && (oeil[2] - o.m[14]) * o.face < 0) continue; const g = geos.get(o.cle); gl.bindVertexArray(g.vao); gl.uniformMatrix4fv(PO.u.uM, false, o.m); gl.uniform4fv(PO.u.uCouleur, o.c); gl.drawElements(gl.TRIANGLES, g.nb, gl.UNSIGNED_SHORT, 0); }
      if (oeil[1] > 0) { commun(PS); gl.uniform3fv(PS.u.uCentre, [C[0], 0, C[2]]); gl.bindVertexArray(sol); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.bindVertexArray(null);
    },
    /** Libere tout, y compris le contexte (les navigateurs en limitent le nombre). */
    detruire() {
      if (detruit) return;
      detruit = true;
      if (corps) { corps.tampons.forEach((b) => gl.deleteBuffer(b)); gl.deleteVertexArray(corps.vao); }
      for (const g of geos.values()) { g.b.forEach((b) => gl.deleteBuffer(b)); gl.deleteVertexArray(g.vao); }
      gl.deleteTexture(tex); gl.deleteFramebuffer(fbo);
      for (const P of [PC, PO, PS, OC, OO]) gl.deleteProgram(P.p);
      const perte = gl.getExtension("WEBGL_lose_context"); if (perte) perte.loseContext();
    }
  };
  return api;
}
