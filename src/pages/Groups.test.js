import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import Groups from './Groups';
import groupService from '../services/groupService';
import { TableSearchProvider, useTableSearch } from '../context/TableSearchContext';

jest.mock('../services/groupService', () => ({ __esModule: true, default: {
    getGroups: jest.fn(), getGroup: jest.fn(), createGroup: jest.fn(), deleteGroup: jest.fn(),
    addUserToGroup: jest.fn(), updateGroupUser: jest.fn(), removeUserFromGroup: jest.fn(),
} }));
jest.mock('@mantine/notifications', () => ({ notifications: { show: jest.fn() } }));
jest.mock('../components/GenericTable', () => {
    const actual = jest.requireActual('../components/GenericTable');
    const React = require('react');
    return { ...actual, useTablePagination: () => {
        const [page, setPage] = React.useState(1);
        const [layout, setLayout] = React.useState({ ready: false, take: 11 });
        React.useEffect(() => { setLayout({ ready: true, take: 10 }); }, []);
        return { page, setPage, take: layout.take, skip: (page - 1) * layout.take,
            containerRef: () => {}, ready: layout.ready };
    } };
});

const group = { id: 12, name: 'Helpers', code: 'HELP', imageUrl: null, users: [],
    isOpenForAll: true, canAddPosts: true, description: null, linkUrl: null };
const list = (items = [group], total = items.length) => ({ isSuccessful: true, data: { items, total } });

beforeAll(() => { Element.prototype.scrollIntoView = jest.fn(); });
beforeEach(() => {
    jest.clearAllMocks();
    groupService.getGroups.mockResolvedValue(list());
    groupService.getGroup.mockResolvedValue(group);
});

function SearchControl() {
    const search = useTableSearch();
    return <input aria-label="Search groups" value={search.searchTerm}
        onChange={event => search.setSearchTerm(event.target.value)} />;
}
function renderGroups() {
    return render(<MantineProvider><TableSearchProvider><SearchControl /><Groups /></TableSearchProvider></MantineProvider>);
}

test('searches and filters groups while resetting pagination', async () => {
    groupService.getGroups.mockResolvedValue(list([group], 25));
    renderGroups();
    expect(await screen.findByText('Helpers')).toBeInTheDocument();
    expect(groupService.getGroups).toHaveBeenCalledWith(expect.objectContaining({ activeOnly: false, skip: 0 }));
    expect(groupService.getGroups).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    await waitFor(() => expect(groupService.getGroups).toHaveBeenCalledWith(expect.objectContaining({ skip: 10 })));
    fireEvent.click(screen.getByRole('textbox', { name: 'Filter groups' }));
    fireEvent.click(screen.getByRole('option', { name: 'Active groups', hidden: true }));
    await waitFor(() => expect(groupService.getGroups).toHaveBeenCalledWith(expect.objectContaining({
        activeOnly: true, skip: 0,
    })));
    fireEvent.change(screen.getByLabelText('Search groups'), { target: { value: 'help code' } });
    await waitFor(() => expect(groupService.getGroups).toHaveBeenCalledWith(expect.objectContaining({
        activeOnly: true, skip: 0, Filter: { Search: { SearchTerm: 'help code' } },
    })), { timeout: 2000 });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByLabelText('Search groups')).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Filter groups' })).toHaveValue('All groups');
    await waitFor(() => {
        const last = groupService.getGroups.mock.calls[groupService.getGroups.mock.calls.length - 1][0];
        expect(last).toEqual(expect.objectContaining({ activeOnly: false, Filter: undefined, skip: 0 }));
    }, { timeout: 2000 });
});

test('list failure displays a retry instead of an empty result', async () => {
    groupService.getGroups.mockRejectedValueOnce(new Error('Groups unavailable')).mockResolvedValueOnce(list([], 0));
    renderGroups();
    expect(await screen.findByText('Groups unavailable')).toBeInTheDocument();
    expect(screen.queryByText('No groups found.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No groups found.')).toBeInTheDocument();
});
