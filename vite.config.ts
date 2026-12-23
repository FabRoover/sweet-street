import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: {
    target: 'es2022', chunkSizeWarningLimit: 2800,
    rollupOptions: { output: { manualChunks(id) {
      if(id.includes('/node_modules/phaser/')) return 'phaser'
      if(id.includes('/node_modules/three/')) return 'three'
    }}}
  },
  server: {proxy:{ '/api':'http://127.0.0.1:2589', '/matchmake':'http://127.0.0.1:2589' }}
})
