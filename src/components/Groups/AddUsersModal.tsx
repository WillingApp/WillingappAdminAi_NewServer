import React, { useState } from 'react';
import { Modal, Tabs, TextInput, Switch, Button, Stack, Group, FileButton, Text, Box, Table, Alert } from '@mantine/core';
import { IconUserPlus, IconFileSpreadsheet, IconUpload, IconTrash } from '@tabler/icons-react';
import groupService from '../../services/groupService';
import { AddUserPayload } from '../../services/apiTypes';

interface AddUsersModalProps {
    opened: boolean;
    onClose: () => void;
    groupId: number;
    onSuccess: () => void;
}

type CsvRow = {
    line: number;
    userId: number | null;
    phone: string;
    isAdmin: boolean;
    valid: boolean;
    status: 'ready' | 'success' | 'error';
    error?: string;
};

const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Could not add the user.';

function parseCsv(text: string): CsvRow[] {
    const seen = new Set<number>();
    let firstRecord = true;
    return text.replace(/^\uFEFF/, '').split(/\r?\n/).flatMap((raw, index) => {
        const line = raw.trim();
        if (!line) return [];
        if (firstRecord) {
            firstRecord = false;
            if (/^user\s*id\s*,/i.test(line)) return [];
        }
        const [idValue = '', phone = '', adminValue = ''] = line.split(',').map(value => value.trim());
        const userId = /^\d+$/.test(idValue) ? Number(idValue) : null;
        let error: string | undefined;
        if (!userId || !Number.isSafeInteger(userId)) error = 'Enter a positive numeric user ID.';
        else if (seen.has(userId)) error = 'Duplicate user ID in this file.';
        if (adminValue && !['true', 'false', '1', '0'].includes(adminValue.toLowerCase())) {
            error = 'isAdmin must be true, false, 1, or 0.';
        }
        if (!error && userId) seen.add(userId);
        return [{ line: index + 1, userId, phone, isAdmin: ['true', '1'].includes(adminValue.toLowerCase()),
            valid: !error,
            status: error ? 'error' as const : 'ready' as const, error }];
    });
}

export const AddUsersModal: React.FC<AddUsersModalProps> = ({ opened, onClose, groupId, onSuccess }) => {
    const [loading, setLoading] = useState(false);
    const [csvRows, setCsvRows] = useState<CsvRow[]>([]);
    const [csvError, setCsvError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<string | null>('single');
    const [singleUser, setSingleUser] = useState<AddUserPayload>({ userId: 0, isAdmin: false });
    const [error, setError] = useState<string | null>(null);

    const close = () => { if (!loading) onClose(); };

    const handleSingleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (loading) return;
        if (!Number.isSafeInteger(singleUser.userId) || singleUser.userId <= 0) {
            setError('Enter a positive numeric user ID.');
            return;
        }
        setLoading(true);
        setError(null);
        try {
            await groupService.addUserToGroup(groupId, singleUser);
            setSingleUser({ userId: 0, isAdmin: false });
            onSuccess();
            onClose();
        } catch (failure) {
            setError(messageOf(failure));
        } finally {
            setLoading(false);
        }
    };

    const handleCsvUpload = (file: File | null) => {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const rows = parseCsv(String(reader.result ?? ''));
            setCsvRows(rows);
            setCsvError(rows.length ? null : 'The file contains no users.');
        };
        reader.onerror = () => setCsvError('Could not read the CSV file.');
        reader.readAsText(file);
    };

    const handleBatchSubmit = async () => {
        if (loading) return;
        const pending = csvRows.filter(row => row.valid && row.status !== 'success');
        if (!pending.length) return;
        setLoading(true);
        setCsvError(null);
        let succeeded = 0;
        for (const row of pending) {
            try {
                await groupService.addUserToGroup(groupId, { userId: row.userId!, isAdmin: row.isAdmin });
                succeeded++;
                setCsvRows(current => current.map(item => item.line === row.line
                    ? { ...item, status: 'success', error: undefined } : item));
            } catch (failure) {
                setCsvRows(current => current.map(item => item.line === row.line
                    ? { ...item, status: 'error', error: messageOf(failure) } : item));
            }
        }
        if (succeeded) onSuccess();
        setLoading(false);
    };

    const retryableCount = csvRows.filter(row => row.valid && row.status !== 'success').length;
    const succeededCount = csvRows.filter(row => row.status === 'success').length;
    const failedCount = csvRows.filter(row => row.status === 'error').length;

    return (
        <Modal opened={opened} onClose={close} closeOnClickOutside={!loading} closeOnEscape={!loading}
            withCloseButton={!loading} title="Add Users to Group" centered size="lg">
            <Tabs value={activeTab} onChange={setActiveTab}>
                <Tabs.List mb="md">
                    <Tabs.Tab value="single" leftSection={<IconUserPlus size={16} />}>Single User</Tabs.Tab>
                    <Tabs.Tab value="batch" leftSection={<IconFileSpreadsheet size={16} />}>CSV Upload</Tabs.Tab>
                </Tabs.List>
                <Tabs.Panel value="single">
                    <form onSubmit={handleSingleSubmit}>
                        <Stack>
                            <TextInput label="User ID" placeholder="Enter User ID" required type="number" min={1}
                                value={singleUser.userId || ''}
                                onChange={event => { const userId = Number(event.currentTarget.value);
                                    setSingleUser(current => ({ ...current, userId })); setError(null); }}
                                error={error} />
                            <Switch label="Is Admin" checked={singleUser.isAdmin}
                                onChange={event => { const isAdmin = event.currentTarget.checked;
                                    setSingleUser(current => ({ ...current, isAdmin })); }} />
                            <Group justify="flex-end" mt="md">
                                <Button variant="outline" onClick={close} disabled={loading}>Cancel</Button>
                                <Button type="submit" loading={loading}>Add User</Button>
                            </Group>
                        </Stack>
                    </form>
                </Tabs.Panel>
                <Tabs.Panel value="batch">
                    <Stack>
                        <Box p="md" style={{ border: '1px dashed #ced4da', borderRadius: '8px' }}>
                            <Group justify="center" gap="xs">
                                <FileButton onChange={handleCsvUpload} accept=".csv" disabled={loading}>
                                    {props => <Button {...props} variant="light" leftSection={<IconUpload size={16} />}>
                                        Upload CSV File
                                    </Button>}
                                </FileButton>
                                <Text size="sm" c="dimmed">Format: userId, phone, isAdmin. Phone is ignored by the admin API.</Text>
                            </Group>
                        </Box>
                        {csvError && <Alert color="red">{csvError}</Alert>}
                        {csvRows.length > 0 && <>
                            <Text size="sm">{succeededCount} added, {failedCount} failed, {retryableCount} ready to send.</Text>
                            <Box style={{ maxHeight: '260px', overflowY: 'auto' }}>
                                <Table verticalSpacing="xs">
                                    <Table.Thead><Table.Tr>
                                        <Table.Th>Line</Table.Th><Table.Th>User ID</Table.Th><Table.Th>Phone</Table.Th>
                                        <Table.Th>Admin</Table.Th><Table.Th>Result</Table.Th>
                                    </Table.Tr></Table.Thead>
                                    <Table.Tbody>{csvRows.map(row => <Table.Tr key={row.line}>
                                        <Table.Td>{row.line}</Table.Td><Table.Td>{row.userId ?? '-'}</Table.Td>
                                        <Table.Td>{row.phone || '-'}</Table.Td><Table.Td>{row.isAdmin ? 'Yes' : 'No'}</Table.Td>
                                        <Table.Td>{row.status === 'success' ? 'Added' : row.error || 'Ready'}</Table.Td>
                                    </Table.Tr>)}</Table.Tbody>
                                </Table>
                            </Box>
                            <Group justify="space-between">
                                <Button variant="subtle" color="red" leftSection={<IconTrash size={16} />}
                                    disabled={loading} onClick={() => setCsvRows([])}>Clear List ({csvRows.length})</Button>
                                <Button onClick={() => { void handleBatchSubmit(); }} loading={loading}
                                    disabled={retryableCount === 0}>Add / retry {retryableCount} users</Button>
                            </Group>
                        </>}
                        <Group justify="flex-end"><Button variant="outline" onClick={close} disabled={loading}>Close</Button></Group>
                    </Stack>
                </Tabs.Panel>
            </Tabs>
        </Modal>
    );
};
