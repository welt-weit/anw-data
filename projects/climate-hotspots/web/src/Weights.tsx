import { Button, CloseButton, Drawer, Flex, Portal, Slider, Stack, Text } from '@chakra-ui/react'
import { SlidersHorizontal } from 'lucide-react'
import { DEFAULT_WEIGHTS, FACTORS } from './score'

export function Weights({ weights, onChange }: { weights: number[]; onChange: (weights: number[]) => void }) {
	return (
		// Not modal and without a backdrop, so the map updates in view while the weights change.
		<Drawer.Root placement="start" modal={false} closeOnInteractOutside={false}>
			<Drawer.Trigger asChild>
				<Button variant="outline" size="sm">
					<SlidersHorizontal /> What counts as exposed
				</Button>
			</Drawer.Trigger>
			<Portal>
				<Drawer.Positioner pointerEvents="none">
					<Drawer.Content pointerEvents="auto">
						<Drawer.Header>
							<Drawer.Title>What counts as exposed?</Drawer.Title>
						</Drawer.Header>
						<Drawer.Body>
							<Stack gap="4">
								{FACTORS.map((f, i) => (
									<Slider.Root key={f.label} size="sm" min={0} max={5} step={1} value={[weights[i]!]} onValueChange={(e) => onChange(weights.map((w, j) => (j === i ? e.value[0]! : w)))}>
										<Flex justify="space-between" gap="2">
											<Slider.Label fontWeight="normal">{f.label}</Slider.Label>
											<Text fontWeight="bold">{weights[i]}</Text>
										</Flex>
										<Slider.Control>
											<Slider.Track>
												<Slider.Range />
											</Slider.Track>
											<Slider.Thumbs />
										</Slider.Control>
									</Slider.Root>
								))}
							</Stack>
						</Drawer.Body>
						<Drawer.Footer>
							<Button variant="ghost" size="sm" onClick={() => onChange(DEFAULT_WEIGHTS)}>Reset weights</Button>
						</Drawer.Footer>
						<Drawer.CloseTrigger asChild>
							<CloseButton size="sm" />
						</Drawer.CloseTrigger>
					</Drawer.Content>
				</Drawer.Positioner>
			</Portal>
		</Drawer.Root>
	)
}
