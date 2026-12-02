const fs = require('fs');
const path = require('path');
const mix = require('laravel-mix');

// Ten sam plik i ta sama konwencja co w Laravelu:
// źródła w resources/, wynik w public/ (= Document root w MAMP).
mix.setPublicPath('public')
   .js('resources/js/app.js', 'js')
   .version();          // public/mix-manifest.json -> w Laravelu helper mix() doda ?id=hash

// Pliki 3D komponentów (resources/js/viewer/components/**/model.glb itp.):
// `import model from './model.glb'` daje adres pliku skopiowanego do public/models/.
mix.webpackConfig({
  module: {
    rules: [{
      test: /\.(glb|gltf|obj|fbx)$/i,
      type: 'asset/resource',
      generator: { filename: 'models/[name].[contenthash:8][ext]' },
    }],
  },
});

// Strony demo: public/demo/<slug>/index.html dla każdej opcji z data-slug w public/index.html
// (np. demo/dom-parterowy, demo/silownia-srednia) oraz public/demo/index.html.
// <base href> wskazuje katalog aplikacji, więc działają te same względne adresy (js/, data/, api/);
// data-demo="<slug>" mówi app.js, który przykład wczytać i że sekcji "Przykład" nie pokazujemy.
// Działa na każdym serwerze plików (MAMP, php -S, python -m http.server) – bez przepisywania adresów.
mix.after(() => {
  const pub = path.join(__dirname, 'public');
  const html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  const slugs = [...html.matchAll(/data-slug="([a-z0-9-]+)"/g)].map((m) => m[1]);
  const page = (slug, base) => html
    .replace('<head>', `<head>\n  <!-- WYGENEROWANE przez webpack.mix.js z public/index.html – nie edytować -->\n  <base href="${base}">`)
    .replace('<div class="planner" data-planner ', `<div class="planner" data-planner data-demo="${slug}" `);
  const demoDir = path.join(pub, 'demo');
  fs.rmSync(demoDir, { recursive: true, force: true });
  fs.mkdirSync(demoDir, { recursive: true });
  fs.writeFileSync(path.join(demoDir, 'index.html'), page('', '../'));
  for (const slug of slugs) {
    fs.mkdirSync(path.join(demoDir, slug), { recursive: true });
    fs.writeFileSync(path.join(demoDir, slug, 'index.html'), page(slug, '../../'));
  }
});

mix.disableSuccessNotifications();
