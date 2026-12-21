import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'

/** The platform's brand blue and fonts, as in anw-ui's theme. */
const config = defineConfig({
	theme: {
		tokens: {
			fonts: {
				heading: { value: '"Mulish Variable", Mulish, sans-serif' },
				body: { value: '"Noto Sans Variable", "Noto Sans", sans-serif' }
			}
		},
		semanticTokens: {
			colors: {
				brand: {
					solid: { value: '#2563eb' },
					contrast: { value: '#ffffff' },
					fg: { value: { base: '{colors.blue.700}', _dark: '{colors.blue.300}' } },
					subtle: { value: { base: '{colors.blue.100}', _dark: '{colors.blue.900}' } },
					muted: { value: { base: '{colors.blue.200}', _dark: '{colors.blue.800}' } },
					emphasized: { value: { base: '{colors.blue.300}', _dark: '{colors.blue.700}' } },
					focusRing: { value: '{colors.blue.500}' }
				}
			}
		}
	},
	globalCss: { html: { colorPalette: 'brand' }, body: { bg: 'bg.subtle' } }
})

export const system = createSystem(defaultConfig, config)
