import { defineConfig } from 'vite'

// Relative asset paths, so the build works from any folder or path prefix.
export default defineConfig({ base: './', server: { port: 5190 }, preview: { port: 5191 } })
