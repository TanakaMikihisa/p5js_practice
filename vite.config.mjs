const api = process.env.ART_VIEWER_API;

export default {
  appType: 'mpa',
  cacheDir: process.env.ART_VIEWER_VITE_CACHE,
  server: {
    host: '127.0.0.1',
    strictPort: true,
    proxy: api ? {'/api/projects/': {target: api}} : undefined,
    watch: {ignored: /\/projects\/[^/]+\/works(?:\/|$)/}
  },
  plugins: [{
    name: 'reload-sketch-assets',
    handleHotUpdate({file, server}) {
      // Classic scripts and fetched sample JSON are outside Vite's module graph.
      if (/(?:\/sketch\.js|\/viewer-project\.js|\/samples\/.*\.json)$/.test(file)) {
        server.ws.send({type: 'full-reload'});
        return [];
      }
    }
  }]
};
