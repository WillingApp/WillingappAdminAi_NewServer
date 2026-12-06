import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Table, Title, Badge, Group, Text, Box, ActionIcon, Button, Tooltip, Alert, Loader, Modal, Stack } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconTrash, IconUserPlus, IconUserShield } from '@tabler/icons-react';
import { Group as GroupType, GroupUser } from '../../services/apiTypes';
import groupService from '../../services/groupService';
import { AddUsersModal } from './AddUsersModal';

interface GroupUsersExpansionProps {
    data: GroupType;
    onGroupChanged: () => void;
}

type MemberAction = { kind: 'role' | 'remove'; user: GroupUser };
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'The group action failed.';

export const GroupUsersExpansion: React.FC<GroupUsersExpansionProps> = ({ data, onGroupChanged }) => {
    const [group, setGroup] = useState<GroupType | null>(null);
    const [detailLoading, setDetailLoading] = useState(true);
    const [detailError, setDetailError] = useState<string | null>(null);
    const [addUsersOpened, setAddUsersOpened] = useState(false);
    const [action, setAction] = useState<MemberAction | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState(false);
    const actionInFlight = useRef(false);
    const detailRequest = useRef(0);

    const loadGroup = useCallback(async () => {
        const requestId = ++detailRequest.current;
        setDetailLoading(true);
        setDetailError(null);
        try {
            const current = await groupService.getGroup(data.id);
            if (requestId === detailRequest.current) setGroup(current);
        } catch (error) {
            if (requestId === detailRequest.current) {
                setGroup(null);
                setDetailError(messageOf(error));
            }
        } finally {
            if (requestId === detailRequest.current) setDetailLoading(false);
        }
    }, [data.id]);

    useEffect(() => {
        void loadGroup();
    }, [loadGroup]);

    const confirmAction = async () => {
        if (!action || actionInFlight.current) return;
        actionInFlight.current = true;
        setActionLoading(true);
        setActionError(null);
        try {
            const updated = action.kind === 'remove'
                ? await groupService.removeUserFromGroup(data.id, action.user.userId)
                : await groupService.updateGroupUser(data.id, {
                    userId: action.user.userId, isAdmin: !action.user.isAdmin,
                });
            setGroup(updated);
            setAction(null);
            onGroupChanged();
            notifications.show({ title: action.kind === 'remove' ? 'Member removed' : 'Group role updated',
                message: `User #${action.user.userId} was updated.`, color: 'green' });
        } catch (error) {
            setActionError(messageOf(error));
        } finally {
            actionInFlight.current = false;
            setActionLoading(false);
        }
    };

    const memberName = action?.user.name || `#${action?.user.userId}`;
    const actionLabel = action?.kind === 'remove' ? 'Remove member' :
        action?.user.isAdmin ? 'Remove admin role' : 'Make group admin';

    return (
        <Box p="md" bg="gray.0" style={{ borderRadius: '4px' }}>
            <Group justify="space-between" mb="xs">
                <Title order={5}>Group Users {group ? `(${group.users.length})` : ''}</Title>
                <Button size="compact-sm" variant="light" leftSection={<IconUserPlus size={14} />}
                    onClick={() => setAddUsersOpened(true)} disabled={!group || detailLoading}>
                    Add Users
                </Button>
            </Group>
            {detailLoading && <Group><Loader size="sm" /><Text size="sm">Loading group details...</Text></Group>}
            {detailError && <Alert color="red" title="Group details unavailable">
                <Text mb="xs">{detailError}</Text>
                <Button size="xs" variant="light" onClick={() => { void loadGroup(); }}>Retry group details</Button>
            </Alert>}
            {group && !detailLoading && !detailError && <>
                {group.description && <Text size="sm" mb="xs">{group.description}</Text>}
                <Text size="sm" mb="xs">Group link: {group.linkUrl || 'None'}</Text>
                {group.users.length > 0 ? (
                    <Table withTableBorder verticalSpacing="xs">
                        <Table.Thead><Table.Tr>
                            <Table.Th>User ID</Table.Th><Table.Th>Name</Table.Th><Table.Th>Phone</Table.Th>
                            <Table.Th>Role</Table.Th><Table.Th>Actions</Table.Th>
                        </Table.Tr></Table.Thead>
                        <Table.Tbody>{group.users.map(user => <Table.Tr key={user.userId}>
                            <Table.Td>{user.userId}</Table.Td>
                            <Table.Td>{user.name || '-'}</Table.Td>
                            <Table.Td>{user.phone || '-'}</Table.Td>
                            <Table.Td>{user.isAdmin ? <Badge color="blue">Admin</Badge> : 'Member'}</Table.Td>
                            <Table.Td><Group gap="xs">
                                <Tooltip label={user.isAdmin ? 'Remove admin role' : 'Make group admin'}>
                                    <ActionIcon aria-label={`${user.isAdmin ? 'Remove admin role from' : 'Make admin'} user #${user.userId}`}
                                        variant="light" disabled={actionLoading}
                                        onClick={() => { setAction({ kind: 'role', user }); setActionError(null); }}>
                                        <IconUserShield size={16} />
                                    </ActionIcon>
                                </Tooltip>
                                <Tooltip label="Remove user from group">
                                    <ActionIcon aria-label={`Remove user #${user.userId} from group`}
                                        color="red" variant="subtle" disabled={actionLoading}
                                        onClick={() => { setAction({ kind: 'remove', user }); setActionError(null); }}>
                                        <IconTrash size={16} />
                                    </ActionIcon>
                                </Tooltip>
                            </Group></Table.Td>
                        </Table.Tr>)}</Table.Tbody>
                    </Table>
                ) : <Text size="sm" c="dimmed" py="xs">No users in this group.</Text>}
            </>}

            <AddUsersModal opened={addUsersOpened} onClose={() => setAddUsersOpened(false)} groupId={data.id}
                onSuccess={() => { void loadGroup(); onGroupChanged(); }} />
            <Modal opened={action !== null} onClose={() => { if (!actionInFlight.current) setAction(null); }}
                closeOnClickOutside={!actionLoading} closeOnEscape={!actionLoading} withCloseButton={!actionLoading}
                title={actionLabel} centered>
                <Stack>
                    <Text>{actionLabel} for {memberName}?</Text>
                    {actionError && <Alert color="red">{actionError}</Alert>}
                    <Group justify="flex-end">
                        <Button variant="default" disabled={actionLoading} onClick={() => setAction(null)}>Cancel</Button>
                        <Button color={action?.kind === 'remove' ? 'red' : 'blue'} loading={actionLoading}
                            onClick={() => { void confirmAction(); }}>Confirm {actionLabel.toLowerCase()}</Button>
                    </Group>
                </Stack>
            </Modal>
        </Box>
    );
};
