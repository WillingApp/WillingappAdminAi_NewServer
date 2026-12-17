import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { GenericTable } from './GenericTable';

beforeAll(() => { Element.prototype.scrollIntoView = jest.fn(); });

const columns = [
    { header: 'ID', key: 'id', sortValue: item => item.id },
    { header: 'Name', key: 'name', sortValue: item => item.name },
    { header: 'Actions', key: 'actions', render: () => '—' },
];
const rows = () => screen.getAllByRole('row').slice(1).map(row => row.cells[1].textContent);

test('sorts only the loaded page, labels its scope, and keeps server pagination', () => {
    const firstPage = [{ id: 2, name: 'B' }, { id: 1, name: 'A' }];
    const secondPage = [{ id: 4, name: 'D' }, { id: 3, name: 'C' }];
    const props = { columns, total: 4, loading: false, pageSize: 2, onPageChange: jest.fn() };
    const { rerender } = render(<MantineProvider>
        <GenericTable {...props} data={firstPage} page={1} />
    </MantineProvider>);
    expect(rows()).toEqual(['B', 'A']);
    fireEvent.click(screen.getByRole('button', { name: 'Sort current page by Name' }));
    expect(rows()).toEqual(['A', 'B']);
    expect(screen.getByRole('status')).toHaveTextContent('Sorted on this page only.');
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(firstPage.map(item => item.name)).toEqual(['B', 'A']);

    rerender(<MantineProvider><GenericTable {...props} data={secondPage} page={2} /></MantineProvider>);
    expect(rows()).toEqual(['C', 'D']);
    fireEvent.click(screen.getByRole('button', { name: 'Sort current page by Name' }));
    expect(rows()).toEqual(['D', 'C']);
    fireEvent.click(screen.getByRole('button', { name: 'Sort current page by Name' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(rows()).toEqual(['D', 'C']);
    expect(screen.queryByRole('button', { name: 'Sort current page by Actions' })).not.toBeInTheDocument();
});
