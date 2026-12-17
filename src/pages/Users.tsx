import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionIcon, Alert, Badge, Button, Card, Group, Modal, Select, Stack, Text, Title, Tooltip } from '@mantine/core';
import { IconUserOff, IconUserPlus, IconUserCheck } from '@tabler/icons-react';
import { useDebouncedValue } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import userService, { User } from '../services/userService';
import { useApi } from '../hooks/useApi';
import { GenericTable, ColumnDef, useTablePagination } from '../components/GenericTable';
import { UserDetailExpansion } from '../components/Users/UserDetailExpansion';
import { CreateUserModal } from '../components/Users/CreateUserModal';
import { userStatusLabel } from '../components/Users/userPresentation';
import { useTableSearch } from '../context/TableSearchContext';
import generalService, { Country } from '../services/generalService';
import './css/Users.css';

const ROW_HEIGHT = 52;
const INTERNAL_OFFSET = 120;
const ACTIVE_STATUS_ID = 1;
const BLOCKED_STATUS_ID = 2;
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'The request failed.';
const formatDate = (value: string) => Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleDateString('en-GB') : '—';
const dateValue = (value: string) => Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;

const Users: React.FC = () => {
    const { page, setPage, take, skip, containerRef, ready } = useTablePagination(ROW_HEIGHT, INTERNAL_OFFSET);
    const searchContext = useTableSearch();
    const searchTerm = searchContext?.searchTerm || '';
    const [debouncedSearch] = useDebouncedValue(searchTerm.trim(), 500);
    const [status, setStatus] = useState<string | null>('all');
    const [countries, setCountries] = useState<Country[] | null>(null);
    const [countryError, setCountryError] = useState<string | null>(null);
    const countryRequest = useRef<Promise<Country[]> | null>(null);
    const countryLoadId = useRef(0);
    const [revision, setRevision] = useState(0);
    const [createOpened, setCreateOpened] = useState(false);
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [updating, setUpdating] = useState(false);
    const { data, loading, error, execute } = useApi(userService.getUsers);

    const loadCountries = useCallback(() => {
        const loadId = ++countryLoadId.current;
        setCountryError(null);
        setCountries(null);
        if (!countryRequest.current) {
            countryRequest.current = generalService.getCountries().catch(cause => {
                countryRequest.current = null;
                throw cause;
            });
        }
        void countryRequest.current.then(result => {
            if (loadId === countryLoadId.current) setCountries(result);
        }).catch(cause => {
            if (loadId === countryLoadId.current) setCountryError(messageOf(cause));
        });
    }, []);

    useEffect(() => {
        loadCountries();
        return () => { countryLoadId.current += 1; };
    }, [loadCountries]);

    const UserExpansion = useCallback(({ data: user }: { data: User }) => (
        <UserDetailExpansion data={user} countries={countries} countryError={countryError} />
    ), [countries, countryError]);

    useEffect(() => {
        if (!searchContext) return;
        searchContext.setIsVisible(true);
        searchContext.setPlaceholder('Search users by name or phone...');
        return () => {
            searchContext.setIsVisible(false);
            searchContext.clearSearch();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchContext?.setIsVisible, searchContext?.setPlaceholder, searchContext?.clearSearch]);

    useEffect(() => { setPage(1); }, [debouncedSearch, status, setPage]);

    useEffect(() => {
        if (!ready) return;
        void execute({
            take, skip,
            statusId: status === 'all' ? undefined : Number(status),
            Filter: debouncedSearch ? { Search: { SearchTerm: debouncedSearch } } : undefined,
        }).catch(() => {
            // useApi exposes the failure in the screen.
        });
    }, [execute, take, skip, debouncedSearch, status, ready, revision]);

    useEffect(() => {
        if (!data?.data) return;
        const lastPage = Math.max(1, Math.ceil(data.data.total / take));
        if (page > lastPage) setPage(lastPage);
    }, [data, page, setPage, take]);

    const handleCreateSuccess = (phone: string) => {
        notifications.show({ title: 'User created', message: 'Searching for the new user by phone.', color: 'green' });
        searchContext?.setSearchTerm(phone);
        setStatus('all');
        setPage(1);
        setRevision(value => value + 1);
    };

    const handleSetBlocked = async () => {
        if (!selectedUser || updating || ![ACTIVE_STATUS_ID, BLOCKED_STATUS_ID].includes(selectedUser.statusId)) return;
        const isBlocked = selectedUser.statusId !== BLOCKED_STATUS_ID;
        setUpdating(true);
        try {
            await userService.setBlocked(selectedUser.id, isBlocked);
            notifications.show({
                title: isBlocked ? 'User blocked' : 'User unblocked',
                message: isBlocked ? 'The block was saved.' : 'The user can sign in again.',
                color: 'green',
            });
            setSelectedUser(null);
            setRevision(value => value + 1);
        } catch (err) {
            notifications.show({ title: 'Could not update user', message: messageOf(err), color: 'red' });
        } finally {
            setUpdating(false);
        }
    };

    const columns = useMemo<ColumnDef<User>[]>(() => [
        { header: 'ID', key: 'id', sortValue: user => user.id },
        { header: 'Name', key: 'name', render: user => <span dir="auto">{user.name || '—'}</span>, sortValue: user => user.name },
        { header: 'Phone', key: 'phone', render: user => user.phone || '—', sortValue: user => user.phone },
        { header: 'Created', key: 'creationTime', render: user => formatDate(user.creationTime), sortValue: user => dateValue(user.creationTime) },
        { header: 'Updated', key: 'updateTime', render: user => formatDate(user.updateTime), sortValue: user => dateValue(user.updateTime) },
        { header: 'Status', key: 'statusId', sortValue: user => user.statusId, render: user => (
            <Badge color={user.statusId === 1 ? 'green' : user.statusId === BLOCKED_STATUS_ID ? 'red' : 'yellow'} variant="outline">
                {userStatusLabel(user.statusId)}
            </Badge>
        ) },
        { header: 'Actions', key: 'actions', render: user => {
            if (user.statusId !== ACTIVE_STATUS_ID && user.statusId !== BLOCKED_STATUS_ID) {
                return <Text size="sm" c="dimmed">{user.statusId === 3 ? 'Pending activation' : 'Action unavailable'}</Text>;
            }
            const isBlocked = user.statusId === BLOCKED_STATUS_ID;
            const label = isBlocked ? 'Unblock' : 'Block';
            return (
                <Tooltip label={label}>
                    <ActionIcon aria-label={`${label} ${user.name || user.phone || user.id}`}
                        color={isBlocked ? 'green' : 'red'} variant="light" disabled={updating}
                        onClick={event => { event.stopPropagation(); setSelectedUser(user); }}>
                        {isBlocked ? <IconUserCheck size={18} /> : <IconUserOff size={18} />}
                    </ActionIcon>
                </Tooltip>
            );
        } },
    ], [updating]);

    const totalItems = data?.data?.total ?? 0;
    const isBlocking = selectedUser?.statusId !== BLOCKED_STATUS_ID;
    const clearFilters = () => {
        searchContext?.clearSearch();
        setStatus('all');
        setPage(1);
    };

    return (
        <Card shadow="sm" padding="lg" radius="md" withBorder className="Users-card" flex={1} dir="ltr">
            <Group justify="space-between" mb="md">
                <Group>
                    <Title order={2}>Users Management</Title>
                    <Badge size="lg" variant="filled">{totalItems} {totalItems === 1 ? 'User' : 'Users'}</Badge>
                </Group>
                <Group align="end">
                    <Select label="Status" value={status} onChange={setStatus} allowDeselect={false}
                        data={[{ value: 'all', label: 'All' }, { value: '1', label: 'Active' },
                            { value: '2', label: 'Blocked' }, { value: '3', label: 'Pending' }]} />
                    <Button variant="subtle" onClick={clearFilters}>Clear filters</Button>
                    <Button leftSection={<IconUserPlus size={16} />} onClick={() => setCreateOpened(true)}>Create User</Button>
                </Group>
            </Group>

            {error && <Alert color="red" title="Could not load users" mb="md">
                <Stack gap="xs" align="flex-start">
                    <Text>{error}</Text>
                    <Button size="xs" variant="light" onClick={() => setRevision(value => value + 1)}>Retry</Button>
                </Stack>
            </Alert>}
            <div className="Users-tableContainer" ref={containerRef}>
                {!error && <GenericTable<User> data={data?.data?.items || []} total={totalItems} columns={columns}
                    loading={loading} page={page} pageSize={take} onPageChange={setPage}
                    ExpansionComponent={UserExpansion} emptyMessage="No users found."
                    loadingMessage="Loading users..." />}
            </div>

            <CreateUserModal opened={createOpened} onClose={() => setCreateOpened(false)} onSuccess={handleCreateSuccess}
                countries={countries} countryError={countryError} onRetryCountries={loadCountries} />
            <Modal opened={selectedUser !== null} onClose={() => { if (!updating) setSelectedUser(null); }}
                closeOnClickOutside={!updating} closeOnEscape={!updating} withCloseButton={!updating}
                title={isBlocking ? 'Block user' : 'Unblock user'} centered dir="ltr">
                <Stack>
                    <Text>{isBlocking ? 'Block' : 'Unblock'} <span dir="auto">{selectedUser?.name || selectedUser?.phone || selectedUser?.id}</span>?</Text>
                    <Group justify="flex-end">
                        <Button variant="default" disabled={updating} onClick={() => setSelectedUser(null)}>Cancel</Button>
                        <Button color={isBlocking ? 'red' : 'green'} loading={updating} onClick={handleSetBlocked}>
                            {isBlocking ? 'Block' : 'Unblock'}
                        </Button>
                    </Group>
                </Stack>
            </Modal>
        </Card>
    );
};

export default Users;
