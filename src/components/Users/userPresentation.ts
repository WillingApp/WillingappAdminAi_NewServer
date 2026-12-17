export const USER_STATUS_LABELS: Record<number, string> = {
    1: 'Active',
    2: 'Blocked',
    3: 'Pending',
};

export const userStatusLabel = (statusId: number) => USER_STATUS_LABELS[statusId] || `Status ${statusId}`;
