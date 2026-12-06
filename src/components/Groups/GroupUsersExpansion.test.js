import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import groupService from '../../services/groupService';
import { GroupUsersExpansion } from './GroupUsersExpansion';

jest.mock('../../services/groupService', () => ({ __esModule: true, default: {
    getGroup: jest.fn(), addUserToGroup: jest.fn(), updateGroupUser: jest.fn(), removeUserFromGroup: jest.fn(),
} }));
jest.mock('@mantine/notifications', () => ({ notifications: { show: jest.fn() } }));

const member = { userId: 9, name: 'Dana', phone: '0501234567', isAdmin: false };
const group = { id: 12, name: 'Helpers', users: [member], description: 'Volunteer group', linkUrl: null };
const changed = jest.fn();

beforeAll(() => { Element.prototype.scrollIntoView = jest.fn(); });
beforeEach(() => {
    jest.clearAllMocks();
    groupService.getGroup.mockResolvedValue(group);
    groupService.updateGroupUser.mockResolvedValue({ ...group, users: [{ ...member, isAdmin: true }] });
    groupService.removeUserFromGroup.mockResolvedValue({ ...group, users: [] });
});

function renderExpansion() {
    return render(<MantineProvider><GroupUsersExpansion data={group} onGroupChanged={changed} /></MantineProvider>);
}

test('fetches fresh detail and retries a failed detail request', async () => {
    groupService.getGroup.mockRejectedValueOnce(new Error('Detail failed')).mockResolvedValueOnce(group);
    renderExpansion();
    expect(await screen.findByText('Detail failed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Users' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry group details' }));
    expect(await screen.findByText('Dana')).toBeInTheDocument();
    expect(groupService.getGroup).toHaveBeenCalledWith(12);
    expect(groupService.getGroup).toHaveBeenCalledTimes(2);
});

test('promotes a member only after confirmation and refreshes the parent', async () => {
    renderExpansion();
    fireEvent.click(await screen.findByRole('button', { name: 'Make admin user #9' }));
    expect(groupService.updateGroupUser).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm make group admin' }));
    await waitFor(() => expect(groupService.updateGroupUser).toHaveBeenCalledWith(12, { userId: 9, isAdmin: true }));
    expect(await screen.findByText('Admin')).toBeInTheDocument();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(notifications.show).toHaveBeenCalledWith(expect.objectContaining({ title: 'Group role updated' }));
});

test('failed demotion stays open and can retry; removal refreshes members', async () => {
    const adminGroup = { ...group, users: [{ ...member, isAdmin: true }] };
    groupService.getGroup.mockResolvedValue(adminGroup);
    groupService.updateGroupUser.mockRejectedValueOnce(new Error('Role denied')).mockResolvedValueOnce(group);
    renderExpansion();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove admin role from user #9' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm remove admin role' }));
    expect(await screen.findByText('Role denied')).toBeInTheDocument();
    expect(changed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm remove admin role' }));
    await waitFor(() => expect(groupService.updateGroupUser).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Member')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove user #9 from group' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm remove member' }));
    expect(await screen.findByText('No users in this group.')).toBeInTheDocument();
    expect(groupService.removeUserFromGroup).toHaveBeenCalledWith(12, 9);
});
