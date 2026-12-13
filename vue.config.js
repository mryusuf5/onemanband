const { defineConfig } = require('@vue/cli-service')

module.exports = defineConfig({
  transpileDependencies: true,
  devServer: {
    // De beat-generator API (one-man-band) zet geen CORS-headers; dit
    // voorkomt dat helemaal door /api in dev server-side door te sturen naar
    // de .NET-app (standaard poort uit launchSettings.json, profiel
    // "beat-demo"). Draai die kant met: powershell -File scripts/beat-demo.ps1
    proxy: {
      '/api': {
        target: process.env.OMB_API_URL || 'http://localhost:5234',
        changeOrigin: true,
      },
    },
  },
})
