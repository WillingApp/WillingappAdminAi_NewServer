import React from 'react';
import { Text, Box, Paper, Stack, Card, Group, Avatar, SimpleGrid, Divider, Title } from '@mantine/core';
import { User } from '../../services/userService';
import { IconUser, IconSettings, IconCalendar, IconDeviceFloppy } from '@tabler/icons-react';
import { userStatusLabel } from './userPresentation';
import { Country } from '../../services/generalService';

interface UserDetailExpansionProps {
    data: User;
    countries: Country[] | null;
    countryError: string | null;
}

const LANGUAGE_MAP: Record<number, string> = {
    1: 'Hebrew',
    2: 'English',
    3: 'Arabic',
    4: 'Russian',
};
const getLanguageName = (id: number) => LANGUAGE_MAP[id] || `Language ${id}`;
const formatDate = (value: string) => Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString('en-GB') : '—';

export const UserDetailExpansion: React.FC<UserDetailExpansionProps> = ({ data, countries, countryError }) => {
    const country = countries?.find(item => item.id === data.countryId);
    const countryName = countryError ? 'Country unavailable' : countries === null ? 'Loading country...'
        : country?.names.find(name => name.languageId === 2)?.name || country?.iso2 || `Country ${data.countryId}`;
    return (
        <Paper p="lg" withBorder bg="var(--mantine-color-gray-0)" radius="md" dir="ltr">
            <Stack gap="xl">
                {/* Header Section */}
                <Group justify="space-between" align="flex-start">
                    <Group gap="md">
                        <Avatar
                            src={data.imageUrl}
                            size={80}
                            radius="md"
                            variant="light"
                            color="blue"
                        >
                            <IconUser size={40} />
                        </Avatar>
                        <Stack gap={0}>
                            <Title order={4} dir="auto">{data.name || 'Unnamed user'}</Title>
                            <Text size="sm" c="dimmed">User ID: {data.id}</Text>
                        </Stack>
                    </Group>
                </Group>

                <Divider />

                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
                    <Card withBorder padding="md" radius="md" shadow="sm">
                        <Card.Section withBorder inheritPadding py="xs" bg="var(--mantine-color-blue-light)">
                            <Group gap="xs">
                                <IconUser size={18} />
                                <Text fw={600} size="sm">Personal details</Text>
                            </Group>
                        </Card.Section>
                        <Stack gap="sm" mt="md">
                            <DetailItem label="Full name" value={data.name || '—'} />
                            <DetailItem label="Phone number" value={data.phone || '—'} />
                            <DetailItem label="Language" value={getLanguageName(data.languageId)} />
                            <DetailItem label="Country" value={countryName} />
                        </Stack>
                    </Card>

                    <Card withBorder padding="md" radius="md" shadow="sm">
                        <Card.Section withBorder inheritPadding py="xs" bg="var(--mantine-color-teal-light)">
                            <Group gap="xs">
                                <IconSettings size={18} />
                                <Text fw={600} size="sm">Account details</Text>
                            </Group>
                        </Card.Section>
                        <Stack gap="sm" mt="md">
                            <DetailItem label="Account status" value={userStatusLabel(data.statusId)} />
                            <DetailItem
                                label="Created"
                                icon={<IconCalendar size={14} />}
                                value={formatDate(data.creationTime)}
                            />
                            <DetailItem
                                label="Last updated"
                                icon={<IconDeviceFloppy size={14} />}
                                value={formatDate(data.updateTime)}
                            />
                        </Stack>
                    </Card>
                </SimpleGrid>
            </Stack>
        </Paper>
    );
};

const DetailItem = ({ label, value, icon }: { label: string; value: string | number; icon?: React.ReactNode }) => (
    <Box>
        <Group gap={4} mb={2}>
            {icon && <Text c="dimmed" span>{icon}</Text>}
            <Text size="xs" c="dimmed" fw={600} tt="uppercase" lts={0.5}>
                {label}
            </Text>
        </Group>
        <Text size="sm" fw={500} dir="auto">{value}</Text>
    </Box>
);
