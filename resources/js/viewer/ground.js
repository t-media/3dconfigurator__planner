import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/**
 * Grunt z drobnymi kropkami w węzłach siatki i delikatnym odbiciem lustrzanym.
 *
 * Kropki liczone są w shaderze z pozycji w świecie, więc rozstaw zmienia się bez przebudowy geometrii
 * (uniforms.uSpacing), a przy dużym oddaleniu – gdy zlewałyby się w szum – płynnie znikają.
 *
 * Odbicie: niewidoczny Reflector (nie zapisuje koloru ani głębi) co klatkę renderuje scenę odbitą względem
 * płaszczyzny gruntu do tekstury, a materiał gruntu (MeshStandardMaterial – światło, cienie i mgła działają
 * normalnie) domieszkuje ją do koloru: uMirror przy patrzeniu z góry, trochę więcej pod ostrym kątem (Fresnel).
 */
const MIRROR = 0.12;

export function createGround(size, spacing) {
  const geometry = new THREE.PlaneGeometry(size, size);

  const reflector = new Reflector(geometry, { textureWidth: 512, textureHeight: 512, clipBias: 0.003, multisample: 4 });
  reflector.rotation.x = -Math.PI / 2;
  reflector.material.colorWrite = false;
  reflector.material.depthWrite = false;
  reflector.renderOrder = -10;                          // odbicie liczone przed narysowaniem gruntu
  reflector.visible = false;                            // włączane przez setMirror(true)

  const uniforms = {
    uSpacing: { value: spacing },                       // [m] rozstaw kropek
    uRadius: { value: 0.006 },                          // [m] promień kropki z bliska
    uDotColor: { value: new THREE.Color(0x8a8478) },
    uMirror: { value: 0 },                              // siła odbicia patrząc z góry (0 = wyłączone)
    tReflect: { value: reflector.getRenderTarget().texture },
    uReflectMatrix: { value: new THREE.Matrix4() },     // świat -> współrzędne tekstury odbicia
  };

  const material = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.85 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundWorld;')
      .replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGroundWorld;
        uniform float uSpacing;
        uniform float uRadius;
        uniform vec3 uDotColor;
        uniform float uMirror;
        uniform sampler2D tReflect;
        uniform mat4 uReflectMatrix;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 xz = vGroundWorld.xz;
          vec2 off = (fract(xz / uSpacing + 0.5) - 0.5) * uSpacing;          // do najbliższego węzła [m]
          float d = length(off);
          float px = length(fwidth(xz));                                      // metry na piksel
          float r = max(uRadius, px * 0.75);                                  // nie mniej niż ~1 px
          float dotMask = 1.0 - smoothstep(r - px * 0.5, r + px * 0.5, d);
          float fade = smoothstep(5.0, 12.0, uSpacing / px);                  // za gęsto -> zanikanie
          diffuseColor.rgb = mix(diffuseColor.rgb, uDotColor, dotMask * fade * 0.85);
        }`)
      .replace('#include <opaque_fragment>', `
        {
          vec4 rp = uReflectMatrix * vec4(vGroundWorld, 1.0);
          vec3 refl = texture2DProj(tReflect, rp).rgb;
          vec3 V = normalize(cameraPosition - vGroundWorld);
          float k = uMirror * (1.0 + 1.8 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0));
          outgoingLight = mix(outgoingLight, refl, k);
        }
        #include <opaque_fragment>`);
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;

  // Odbicie liczone raz na klatkę (także gdy scenę renderuje kilka przejść, np. AO).
  // Na czas renderu odbicia grunt jest ukryty – nie może czytać tekstury, do której się rysuje.
  let rendered = false;
  const inverse = new THREE.Matrix4();
  const renderReflection = reflector.onBeforeRender;
  reflector.onBeforeRender = function (renderer, scene, camera) {
    if (rendered) return;
    rendered = true;
    mesh.visible = false;
    renderReflection.call(this, renderer, scene, camera);
    mesh.visible = true;
    inverse.copy(reflector.matrixWorld).invert();
    uniforms.uReflectMatrix.value.copy(reflector.material.uniforms.textureMatrix.value).multiply(inverse);
  };

  const group = new THREE.Group();
  group.add(reflector, mesh);

  return {
    group,
    mesh,
    uniforms,
    /** Odbicie lustrzane włączone / wyłączone (wyłączone nie kosztuje dodatkowego renderu). */
    setMirror(on) {
      reflector.visible = !!on;
      uniforms.uMirror.value = on ? MIRROR : 0;
    },
    /** Wywołać na początku każdej klatki. */
    beginFrame() { rendered = false; },
    /** Rozdzielczość odbicia: połowa rozmiaru canvasu (odbicie jest delikatne, więc wystarcza). */
    setSize(w, h) { reflector.getRenderTarget().setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))); },
    dispose() {
      reflector.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}
