import * as THREE from 'three';
import { box, mat } from '../helpers';

export default {
  name: 'Prysznic',
  group: 'Mieszkalne',
  order: 60,
  defaults: { width: 0.9, height: 2.0, depth: 0.9 },
  build(g, { width: w, depth: d, height: h }) {
    const tray = mat(0xf7f7f7, { roughness: 0.3 }), drain = mat(0x888888, { metalness: 0.8 });
    const glass = mat(0xa8d8ea, { transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false });
    const chrome = mat(0xcfd4d8, { metalness: 0.9, roughness: 0.2 });
    const trayH = 0.06;
    box(g, w, trayH, d, 0, 0, 0, tray);
    const dr = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.005, 20), drain);
    dr.position.set(0, trayH + 0.003, 0);
    g.add(dr);
    // szyby od frontu i z prawej; tył i lewa strona – przy ścianach
    box(g, w, h - trayH, 0.01, 0, trayH, d / 2 - 0.005, glass).castShadow = false;
    box(g, 0.01, h - trayH, d, w / 2 - 0.005, trayH, 0, glass).castShadow = false;
    // kolumna z deszczownicą w tylnym lewym narożniku
    const cx = -w / 2 + 0.08, cz = -d / 2 + 0.05;
    box(g, 0.025, h - 0.25, 0.025, cx, trayH, cz, chrome);
    box(g, 0.025, 0.025, 0.25, cx, h - 0.2, cz + 0.125, chrome);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.015, 24), chrome);
    head.position.set(cx, h - 0.2, cz + 0.25);
    g.add(head);
  },
};
