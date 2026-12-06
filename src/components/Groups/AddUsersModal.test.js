import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import groupService from '../../services/groupService';
import { AddUsersModal } from './AddUsersModal';

jest.mock('../../services/groupService', () => ({ __esModule: true, default: { addUserToGroup: jest.fn() } }));

const onClose = jest.fn();
const onSuccess = jest.fn();
const renderModal = () => render(<MantineProvider>
    <AddUsersModal opened onClose={onClose} groupId={12} onSuccess={onSuccess} />
</MantineProvider>);

beforeAll(() => { Element.prototype.scrollIntoView = jest.fn(); });
beforeEach(() => { jest.clearAllMocks(); groupService.addUserToGroup.mockResolvedValue({ id: 12, users: [] }); });

test('single add sends only the documented admin fields and shows an API failure', async () => {
    groupService.addUserToGroup.mockRejectedValueOnce(new Error('User not eligible'));
    renderModal();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'User ID' }), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Is Admin' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add User' }));
    expect(await screen.findByText('User not eligible')).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add User' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(groupService.addUserToGroup).toHaveBeenCalledWith(12, { userId: 9, isAdmin: true });
    expect(onClose).toHaveBeenCalledTimes(1);
});

test('CSV adds sequentially, reports each failure, and retries only failed valid rows', async () => {
    groupService.addUserToGroup.mockResolvedValueOnce({ id: 12, users: [] })
        .mockRejectedValueOnce(new Error('User 10 denied'))
        .mockResolvedValueOnce({ id: 12, users: [] });
    renderModal();
    fireEvent.click(screen.getByRole('tab', { name: 'CSV Upload' }));
    const input = document.querySelector('input[type="file"]');
    const file = new File(['userId,phone,isAdmin\n9,050111,true\n10,050222,false\n9,duplicate,false\nbad,050333,false'],
        'members.csv', { type: 'text/csv' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText('Duplicate user ID in this file.')).toBeInTheDocument();
    expect(screen.getByText('Enter a positive numeric user ID.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add / retry 2 users' }));
    await waitFor(() => expect(groupService.addUserToGroup).toHaveBeenCalledTimes(2));
    expect(groupService.addUserToGroup.mock.calls).toEqual([
        [12, { userId: 9, isAdmin: true }], [12, { userId: 10, isAdmin: false }],
    ]);
    expect(await screen.findByText('User 10 denied')).toBeInTheDocument();
    expect(screen.getByText('1 added, 3 failed, 1 ready to send.')).toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Add / retry 1 users' }));
    await waitFor(() => expect(groupService.addUserToGroup).toHaveBeenCalledTimes(3));
    expect(groupService.addUserToGroup.mock.calls[2]).toEqual([12, { userId: 10, isAdmin: false }]);
    expect(await screen.findByText('2 added, 2 failed, 0 ready to send.')).toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledTimes(2);
});
