import * as THREE from 'three';

// Céu de fim de tarde com sol, halo e nuvens procedurais (saída em linear/HDR).
export function createSky(radius, sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sunDir: { value: sunDir }, time: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 sunDir; uniform float time; varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }
      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        float sd = max(dot(d, sunDir), 0.);
        vec3 zen = lin(vec3(.13,.15,.38));
        vec3 mid = lin(vec3(.80,.40,.42));
        vec3 hor = lin(vec3(1.0,.68,.40));
        vec3 low = lin(vec3(.36,.20,.28));
        vec3 col;
        if (h > 0.) col = mix(mix(hor, mid, smoothstep(0., .16, h)), zen, smoothstep(.10, .70, h));
        else col = mix(hor, low, smoothstep(0., -.22, h));
        col += lin(vec3(1.,.50,.22)) * pow(sd, 5.) * .75;
        col += lin(vec3(1.,.82,.55)) * pow(sd, 48.) * 1.4;
        col += vec3(1.,.88,.7) * smoothstep(.9992, .9996, sd) * 24.;
        if (h > 0.) {
          vec2 uv = d.xz / (h + .10) * 1.25 + vec2(time * .006, time * .002);
          float n = fbm(uv);
          float c = smoothstep(.50, .80, n) * smoothstep(0., .06, h) * (1. - smoothstep(.45, .85, h));
          vec3 cc = mix(lin(vec3(.48,.28,.40)), lin(vec3(1.,.60,.38)), clamp(pow(sd, 2.5) * 1.1 + .15, 0., 1.));
          col = mix(col, cc * 1.25, c * .85);
          float hi = smoothstep(.62, .9, n) * pow(sd, 3.) * smoothstep(0., .1, h);
          col += lin(vec3(1.,.75,.5)) * hi * .8;
        }
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}
