import React, { useState, useEffect, useMemo } from 'react';
import { useResizeObserver } from '@mantine/hooks';
import {
    Table,
    Pagination,
    Group,
    Text,
    Stack,
    Loader,
    Center,
    ScrollArea,
} from '@mantine/core';
import './GenericTable.css';

export interface ColumnDef<T> {
    header: string;
    key: keyof T | string;
    render?: (item: T) => React.ReactNode;
    sortValue?: (item: T) => string | number | boolean | null | undefined;
}

interface GenericTableProps<T> {
    data: T[];
    columns: ColumnDef<T>[];
    total: number;
    loading: boolean;
    page: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    ExpansionComponent?: React.FC<{ data: T }>;
    emptyMessage?: string;
    loadingMessage?: string;
}

export function useTablePagination(rowHeight: number, internalOffset: number = 100) {
    const [ref, rect] = useResizeObserver();
    const [page, setPage] = useState(1);
    const [ready, setReady] = useState(false);
    const [take, setTake] = useState(10);

    // Calculate how many rows can fit based on container height ONCE
    useEffect(() => {
        if (rect.height > 0 && !ready) {
            const availableHeight = rect.height - internalOffset;
            const computedTake = Math.max(5, Math.floor(availableHeight / rowHeight));
            setTake(computedTake);
            setReady(true);
        }
    }, [rect.height, ready, internalOffset, rowHeight]);

    return {
        page,
        setPage,
        take,
        skip: (page - 1) * take,
        containerRef: ref,
        ready
    };
}

export function GenericTable<T extends { id: string | number }>({
    data,
    columns,
    total,
    loading,
    page,
    pageSize,
    onPageChange,
    ExpansionComponent,
    emptyMessage = 'No data found',
    loadingMessage = 'Loading data...',
}: GenericTableProps<T>) {
    const [expandedRow, setExpandedRow] = useState<string | number | null>(null);
    const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
    const collator = useMemo(() => new Intl.Collator('en', { numeric: true, sensitivity: 'base' }), []);
    const sortedData = useMemo(() => {
        if (!sort) return data;
        const column = columns.find(item => String(item.key) === sort.key);
        if (!column?.sortValue) return data;
        return data.map((item, index) => ({ item, index })).sort((a, b) => {
            const first = column.sortValue!(a.item);
            const second = column.sortValue!(b.item);
            if (first == null) return second == null ? a.index - b.index : 1;
            if (second == null) return -1;
            const comparison = typeof first === 'number' && typeof second === 'number'
                ? first - second : collator.compare(String(first), String(second));
            return comparison === 0 ? a.index - b.index : comparison * (sort.direction === 'asc' ? 1 : -1);
        }).map(({ item }) => item);
    }, [data, columns, sort, collator]);

    const changeSort = (key: string) => {
        setSort(current => current?.key !== key ? { key, direction: 'asc' }
            : current.direction === 'asc' ? { key, direction: 'desc' } : null);
    };

    const toggleRow = (id: string | number) => {
        if (ExpansionComponent) {
            setExpandedRow(expandedRow === id ? null : id);
        }
    };

    const totalPages = Math.ceil(total / pageSize);

    if (loading && data.length === 0) {
        return (
            <Center py="xl">
                <Stack align="center" gap="xs">
                    <Loader size="md" />
                    <Text size="sm" c="dimmed">{loadingMessage}</Text>
                </Stack>
            </Center>
        );
    }

    if (!loading && data.length === 0) {
        return (
            <Center py="xl">
                <Text c="dimmed">{emptyMessage}</Text>
            </Center>
        );
    }

    return (
        <Stack gap="md" className="GenericTable-container">
            {sort && <Text size="xs" c="dimmed" role="status">Sorted on this page only.</Text>}
            <ScrollArea className="GenericTable-scrollArea" onScrollPositionChange={({ y }) => { }}>
                <Table verticalSpacing="sm" highlightOnHover>
                    <Table.Thead>
                        <Table.Tr>
                            {columns.map((col) => (
                                <Table.Th key={String(col.key)} aria-sort={sort?.key === String(col.key)
                                    ? sort.direction === 'asc' ? 'ascending' : 'descending' : undefined}>
                                    {col.sortValue ? <button type="button" className="GenericTable-sortButton"
                                        aria-label={`Sort current page by ${col.header}`}
                                        onClick={() => changeSort(String(col.key))}>
                                        {col.header}{sort?.key === String(col.key) ? sort.direction === 'asc' ? ' ↑' : ' ↓' : ''}
                                    </button> : col.header}
                                </Table.Th>
                            ))}
                        </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                        {sortedData.map((item) => (
                            <React.Fragment key={item.id}>
                                <Table.Tr
                                    onClick={() => toggleRow(item.id)}
                                    className={ExpansionComponent ? 'GenericTable-row-clickable' : 'GenericTable-row-default'}
                                >
                                    {columns.map((col, index) => (
                                        <Table.Td key={index}>
                                            {(() => {
                                                const content = col.render ? col.render(item) : (item[col.key as keyof T] as any);
                                                if (typeof content === 'object' && content !== null && !React.isValidElement(content)) {
                                                    // console.warn('Attempted to render object in GenericTable:', col.key, content);
                                                    return JSON.stringify(content);
                                                }
                                                return content;
                                            })()}
                                        </Table.Td>
                                    ))}
                                </Table.Tr>
                                {expandedRow === item.id && ExpansionComponent && (
                                    <Table.Tr>
                                        <Table.Td colSpan={columns.length}>
                                            <ExpansionComponent data={item} />
                                        </Table.Td>
                                    </Table.Tr>
                                )}
                            </React.Fragment>
                        ))}
                    </Table.Tbody>
                </Table>
            </ScrollArea>

            {totalPages > 0 && (
                <Group justify="center" mt="md" py="xs">
                    <Pagination
                        total={totalPages}
                        value={page}
                        onChange={onPageChange}
                        size="sm"
                        radius="md"
                        withEdges
                    />
                </Group>
            )}
        </Stack>
    );
}
