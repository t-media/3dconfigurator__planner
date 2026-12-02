import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Post-processing efektu "ao" (ambient occlusion):
 *   RenderPass  – scena do bufora HDR z MSAA (gładkie krawędzie),
 *   GTAOPass    – ambient occlusion: przyciemnienie narożników, styków ścian z podłogą, pod meblami,
 *   OutputPass  – tone mapping (gdy włączony) i konwersja do sRGB.
 * overlays – obiekty pomocnicze (uchwyty, ramki, podgląd), które nie mogą rzucać AO.
 */
export function createEffects(renderer, scene, camera, overlays = []) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);

  composer.addPass(new RenderPass(scene, camera));

  const gtao = new GTAOPass(scene, camera, size.x, size.y);
  gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1.2, samples: 16 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  gtao.blendIntensity = 1;
  // pomocnicze elementy (zawsze na wierzchu) chowamy na czas liczenia normalnych i głębi dla AO
  const hide = gtao._overrideVisibility.bind(gtao);
  gtao._overrideVisibility = () => {
    hide();
    for (const o of overlays) {
      if (o.visible) { o.visible = false; gtao._visibilityCache.push(o); }
    }
  };
  composer.addPass(gtao);
  composer.addPass(new OutputPass());

  return {
    composer,
    render() { composer.render(); },
    setSize(w, h) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    },
    dispose() {
      gtao.dispose();
      composer.dispose();
    },
  };
}
