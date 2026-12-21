import { Card, Flex, Heading, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'

export function Panel({ title, note, actions, children }: { title: string; note?: string; actions?: ReactNode; children: ReactNode }) {
	return (
		<Card.Root borderRadius="xl" shadow="xs" minW={0}>
			<Card.Body gap="4" p={{ base: '4', md: '5' }}>
				<Flex justify="space-between" align="flex-start" gap="4" wrap="wrap">
					<Flex direction="column" gap="1">
						<Heading size="md">{title}</Heading>
						{note && <Text textStyle="sm" color="fg.muted">{note}</Text>}
					</Flex>
					{actions}
				</Flex>
				{children}
			</Card.Body>
		</Card.Root>
	)
}
