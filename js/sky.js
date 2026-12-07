import * as THREE from 'three';

// Céu de fim de tarde com sol, halo e nuvens procedurais (cor linear/HDR; converte sozinho quando não há pós-processamento).
export function createSky(radius, sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      sunDir: { value: sunDir }, time: { value: 0 }, disc: { value: 1 },
      zen: { value: new THREE.Vector3(.13, .15, .38) }, mid: { value: new THREE.Vector3(.80, .40, .42) },
      hor: { value: new THREE.Vector3(1.0, .68, .40) }, low: { value: new THREE.Vector3(.36, .20, .28) },
      glow: { value: new THREE.Vector3(1., .50, .22) }, cloudA: { value: new THREE.Vector3(.48, .28, .40) }, cloudB: { value: new THREE.Vector3(1., .60, .38) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w; // sempre no fundo (profundidade 1): desenhado por último, só pinta onde nada cobriu
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 sunDir; uniform float time; uniform float disc; varying vec3 vDir;
      uniform vec3 zen, mid, hor, low, glow, cloudA, cloudB;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }
      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        float sd = max(dot(d, sunDir), 0.);
        vec3 cZen = lin(zen), cMid = lin(mid), cHor = lin(hor), cLow = lin(low);
        vec3 col;
        if (h > 0.) col = mix(mix(cHor, cMid, smoothstep(0., .16, h)), cZen, smoothstep(.10, .70, h));
        else col = mix(cHor, cLow, smoothstep(0., -.22, h));
        col += lin(glow) * pow(sd, 5.) * .75 * disc;
        col += lin(mix(glow, vec3(1.), .5)) * pow(sd, 48.) * 1.4 * disc;
        col += vec3(1.,.88,.7) * smoothstep(.9992, .9996, sd) * 24. * max(disc, .4);
        // estrelas quando o céu é escuro
        float dark = 1. - smoothstep(.02, .12, dot(cZen, vec3(.33)));
        if (h > .05 && dark > 0.) { vec2 g = floor(d.xz / (h + .3) * 260.); float st = step(.9975, hash(g)); col += vec3(st) * dark * 2.5 * smoothstep(.05, .3, h); }
        if (h > 0.) {
          vec2 uv = d.xz / (h + .10) * 1.25 + vec2(time * .006, time * .002);
          float n = fbm(uv);
          float c = smoothstep(.50, .80, n) * smoothstep(0., .06, h) * (1. - smoothstep(.45, .85, h));
          vec3 cc = mix(lin(cloudA), lin(cloudB), clamp(pow(sd, 2.5) * 1.1 + .15, 0., 1.));
          col = mix(col, cc * 1.25, c * .85);
          float hi = smoothstep(.62, .9, n) * pow(sd, 3.) * smoothstep(0., .1, h);
          col += lin(cloudB) * hi * .8 * disc;
        }
        gl_FragColor = vec4(col, 1.);
        // sem pós-processamento (perfis Leve/Baixo) o tone mapping e o sRGB saem daqui;
        // desenhando no render target do composer o three desliga os dois e o OutputPass cuida
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
  // desenhado depois dos objetos opacos: o teste de profundidade descarta os pixels já cobertos por
  // prédios e telhados, então as nuvens procedurais (o shader mais caro da cena) só rodam onde o céu aparece
  mesh.renderOrder = 1000;
  mesh.frustumCulled = false;
  return mesh;
}

// aplica as cores de um clima (THEMES em levels.js) a um céu criado por createSky
export function setSkyTheme(sky, th) {
  const u = sky.material.uniforms;
  for (const k of ['zen', 'mid', 'hor', 'low', 'glow', 'cloudA', 'cloudB']) u[k].value.fromArray(th.sky[k]);
  u.disc.value = th.sky.disc;
}
