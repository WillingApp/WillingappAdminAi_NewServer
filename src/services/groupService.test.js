import 'whatwg-fetch';
import authService, { SESSION_KEY } from './authService';
import groupService from './groupService';

const successful = data => ({ isSuccessful: true, statusCode: 0, data });
const reply = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

beforeEach(() => {
    authService.clearSession();
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        userId: 7, username: 'admin', name: 'Admin', accessToken: 'admin-token',
        accessTokenExpiration: new Date(Date.now() + 60000).toISOString(),
    }));
    process.env.REACT_APP_API_BASE_URL = 'https://test-api.invalid';
    global.fetch = jest.fn();
});

afterEach(() => authService.clearSession());

test('group list uses the administrator route and documented filters', async () => {
    const group = { id: 12, name: 'Test group', code: 'TEST', users: [] };
    fetch.mockResolvedValueOnce(reply(successful({ items: [group], skip: 10, limit: 10, total: 11 })));
    const result = await groupService.getGroups({ take: 10, skip: 10,
        Filter: { Search: { SearchTerm: 'test group' } } });

    expect(result.data.items).toEqual([group]);
    const [url, options] = fetch.mock.calls[0];
    const parsed = new URL(url);
    expect(parsed.pathname).toBe('/Admin/Group');
    expect(parsed.searchParams.get('Take')).toBe('10');
    expect(parsed.searchParams.get('Skip')).toBe('10');
    expect(parsed.searchParams.get('IncludeTotal')).toBe('true');
    expect(parsed.searchParams.get('Filter.ActiveOnly')).toBe('false');
    expect(parsed.searchParams.getAll('Filter.Keywords')).toEqual(['test', 'group']);
    expect(options.headers.get('Authorization')).toBe('Bearer admin-token');
});

test('empty group list is distinct from a forbidden request', async () => {
    fetch.mockResolvedValueOnce(reply(successful({ items: null, skip: 0, limit: 10, total: 0 })));
    await expect(groupService.getGroups({ take: 10, skip: 0 })).resolves.toMatchObject({ data: { items: [], total: 0 } });

    fetch.mockResolvedValueOnce(reply(null, 403));
    await expect(groupService.getGroups({ take: 10, skip: 0 })).rejects.toThrow('HTTP 403');
});

test('active filter, empty users, and malformed list response', async () => {
    fetch.mockResolvedValueOnce(reply(successful({ items: [{ id: 4, name: 'Active', users: null }],
        skip: 0, limit: 5, total: 1 })));
    const result = await groupService.getGroups({ take: 5, skip: 0, activeOnly: true });
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get('Filter.ActiveOnly')).toBe('true');
    expect(result.data.items[0].users).toEqual([]);

    fetch.mockResolvedValueOnce(reply(successful({ items: null, total: 2 })));
    await expect(groupService.getGroups({ take: 5, skip: 0 })).rejects.toThrow('valid group list');
    fetch.mockResolvedValueOnce(reply(successful({ items: [null], total: 1 })));
    await expect(groupService.getGroups({ take: 5, skip: 0 })).rejects.toThrow('valid group details');
});

test('group detail uses admin route and rejects missing data', async () => {
    fetch.mockResolvedValueOnce(reply(successful({ id: 4, name: 'Helpers', users: null })));
    await expect(groupService.getGroup(4)).resolves.toMatchObject({ id: 4, users: [] });
    expect(new URL(fetch.mock.calls[0][0]).pathname).toBe('/Admin/Group/4');

    fetch.mockResolvedValueOnce(reply(successful(null)));
    await expect(groupService.getGroup(4)).rejects.toThrow('did not confirm');
    fetch.mockResolvedValueOnce(reply(successful({ id: 5, users: [] })));
    await expect(groupService.getGroup(4)).rejects.toThrow('valid group details');
});

test('member add, role update, and remove use admin routes and verify the response', async () => {
    const member = { userId: 9, isAdmin: false };
    fetch.mockResolvedValueOnce(reply(successful({ id: 4, users: [member] })));
    await groupService.addUserToGroup(4, member);
    let [url, options] = fetch.mock.calls[0];
    expect(new URL(url).pathname).toBe('/Admin/Group/4/User');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ groupId: 4, userId: 9, isAdmin: false });

    fetch.mockResolvedValueOnce(reply(successful({ id: 4, users: [{ ...member, isAdmin: true }] })));
    await groupService.updateGroupUser(4, { userId: 9, isAdmin: true });
    [url, options] = fetch.mock.calls[1];
    expect(new URL(url).pathname).toBe('/Admin/Group/4/User/9');
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body)).toEqual({ groupId: 4, userId: 9, isAdmin: true });

    fetch.mockResolvedValueOnce(reply(successful({ id: 4, users: [] })));
    await groupService.removeUserFromGroup(4, 9);
    [url, options] = fetch.mock.calls[2];
    expect(new URL(url).pathname).toBe('/Admin/Group/4/User/9');
    expect(options.method).toBe('DELETE');

    fetch.mockResolvedValueOnce(reply(successful({ id: 4, users: [member] })));
    await expect(groupService.updateGroupUser(4, { userId: 9, isAdmin: true }))
        .rejects.toThrow('did not confirm the group member change');
    fetch.mockResolvedValueOnce(reply(successful({ id: 4, users: [member] })));
    await expect(groupService.removeUserFromGroup(4, 9))
        .rejects.toThrow('did not confirm the group member change');
});
