import { request, post, del } from './apiClient';
import { PaginationParams, ApiEnvelope, ApiList, Group, CreateGroupPayload, AddUserPayload } from './apiTypes';
import { ApiError } from './apiTransport';
import topGroupsData from '../data/TopGroupsMock.json';

export interface TopGroup {
    id: number;
    image: string;
    name: string;
    admin: string;
    usersCount: number;
    postsCount: number;
    weeklyTrendPercent: number;
}

export interface TopGroupsResponse {
    topGroups: TopGroup[];
}

export interface GroupsResponse extends ApiEnvelope<ApiList<Group>> { }
type GroupWire = Omit<Group, 'users'> & { users: Group['users'] | null };
type GroupsWireResponse = ApiEnvelope<(Omit<ApiList<Group>, 'items'> & { items: GroupWire[] | null }) | null>;
export type GroupListParams = PaginationParams & { activeOnly?: boolean };

const normalizeGroup = (group: GroupWire, expectedId?: number): Group => {
    if (!group || !Number.isInteger(group.id) || group.id <= 0 ||
        (expectedId !== undefined && group.id !== expectedId) ||
        (group.users !== null && !Array.isArray(group.users))) {
        throw new ApiError('The server did not return valid group details.');
    }
    return { ...group, users: group.users ?? [] };
};

const confirmedGroup = (response: ApiEnvelope<GroupWire | null>, groupId: number): Group => {
    if (response?.isSuccessful !== true || !response.data) {
        throw new ApiError('The server did not confirm the group action.');
    }
    return normalizeGroup(response.data, groupId);
};

const confirmedMembership = (response: ApiEnvelope<GroupWire | null>, groupId: number,
    userId: number, isAdmin: boolean | null): Group => {
    const group = confirmedGroup(response, groupId);
    const member = group.users.find(user => user.userId === userId);
    if (isAdmin === null ? member !== undefined : member?.isAdmin !== isAdmin) {
        throw new ApiError('The server did not confirm the group member change.');
    }
    return group;
};

/**
 * Group service to handle group-related API calls
 */
const groupService = {
    /**
     * Fetches the top groups data (mocked for now)
     */
    fetchTopGroups: async (): Promise<TopGroup[]> => {
        // Simulate API network delay
        await new Promise((resolve) => setTimeout(resolve, 600));
        console.log('[GroupService] Fetching top groups data...');
        return topGroupsData.topGroups as TopGroup[];
    },

    /**
     * Fetches groups from the API with pagination and filtering
     */
    getGroups: async (params: GroupListParams): Promise<GroupsResponse> => {
        const queryParams = new URLSearchParams({
            Take: params.take.toString(),
            Skip: params.skip.toString(),
            IncludeTotal: 'true',
            'Filter.ActiveOnly': String(params.activeOnly ?? false),
        });

        const searchTerm = params.Filter?.Search?.SearchTerm?.trim();
        if (searchTerm) {
            searchTerm.split(/\s+/).forEach(keyword => queryParams.append('Filter.Keywords', keyword));
        }

        const response = await request<GroupsWireResponse>(`/Admin/Group?${queryParams.toString()}`);
        const list = response?.data;
        if (response?.isSuccessful !== true || !list || typeof list.total !== 'number' ||
            (!Array.isArray(list.items) && !(list.items === null && list.total === 0))) {
            throw new ApiError('The server did not return a valid group list.');
        }
        return { ...response, data: { ...list, items: (list.items ?? []).map(group => normalizeGroup(group)) } };
    },

    getGroup: async (groupId: number): Promise<Group> => {
        const response = await request<ApiEnvelope<GroupWire | null>>(`/Admin/Group/${groupId}`);
        return confirmedGroup(response, groupId);
    },

    /**
     * Creates a new group
     */
    createGroup: async (data: CreateGroupPayload): Promise<Group> => {
        return post<Group>('/Group', data);
    },

    /**
     * Deletes a group
     */
    deleteGroup: async (groupId: number): Promise<void> => {
        return del<void>(`/Group/${groupId}`);
    },

    /**
     * Adds users to a group
     */
    addUserToGroup: async (groupId: number, user: AddUserPayload): Promise<Group> => {
        const response = await post<ApiEnvelope<GroupWire | null>>(`/Admin/Group/${groupId}/User`, {
            groupId, userId: user.userId, isAdmin: user.isAdmin,
        });
        return confirmedMembership(response, groupId, user.userId, user.isAdmin);
    },

    updateGroupUser: async (groupId: number, user: AddUserPayload): Promise<Group> => {
        const response = await request<ApiEnvelope<GroupWire | null>>(`/Admin/Group/${groupId}/User/${user.userId}`, {
            method: 'PUT', body: JSON.stringify({ groupId, userId: user.userId, isAdmin: user.isAdmin }),
        });
        return confirmedMembership(response, groupId, user.userId, user.isAdmin);
    },

    /**
     * Removes a user from a group
     */
    removeUserFromGroup: async (groupId: number, userId: number): Promise<Group> => {
        const response = await del<ApiEnvelope<GroupWire | null>>(`/Admin/Group/${groupId}/User/${userId}`);
        return confirmedMembership(response, groupId, userId, null);
    }
};

export default groupService;
