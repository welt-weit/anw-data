import { defineConfig } from 'vite'

export default defineConfig({
	root: 'web',
	base: './',
	publicDir: '../data',
	esbuild: { jsx: 'automatic' },
	worker: { format: 'es' },
	server: { host: '127.0.0.1', port: 4175 },
	build: {
		outDir: '../dist',
		emptyOutDir: true,
		rollupOptions: { onwarn: (warning, warn) => warning.code !== 'MODULE_LEVEL_DIRECTIVE' && warn(warning) }
	}
})
