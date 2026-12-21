import '@fontsource-variable/mulish'
import '@fontsource-variable/noto-sans'
import 'maplibre-gl/dist/maplibre-gl.css'
import { ChakraProvider } from '@chakra-ui/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'
import { system } from './theme'

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<ChakraProvider value={system}>
			<App />
		</ChakraProvider>
	</StrictMode>
)
