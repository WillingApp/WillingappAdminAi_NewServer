import React, { useRef, useState } from 'react';
import { Alert, Button, Group, Modal, Select, Stack, TextInput } from '@mantine/core';
import { Country } from '../../services/generalService';
import userService from '../../services/userService';

interface CreateUserModalProps {
    opened: boolean;
    onClose: () => void;
    onSuccess: (phone: string) => void;
    countries: Country[] | null;
    countryError: string | null;
    onRetryCountries: () => void;
}

const errorText = (error: unknown) => error instanceof Error ? error.message : 'The request failed.';

export const CreateUserModal: React.FC<CreateUserModalProps> = ({ opened, onClose, onSuccess, countries, countryError, onRetryCountries }) => {
    const [countryId, setCountryId] = useState<string | null>(null);
    const [phone, setPhone] = useState('');
    const [checkedPhone, setCheckedPhone] = useState<string | null>(null);
    const [available, setAvailable] = useState(false);
    const [checking, setChecking] = useState(false);
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const checkId = useRef(0);

    const closeModal = () => {
        if (creating) return;
        checkId.current += 1;
        setPhone('');
        setCountryId(null);
        setCheckedPhone(null);
        setAvailable(false);
        setChecking(false);
        setError(null);
        onClose();
    };

    const changePhone = (value: string) => {
        checkId.current += 1;
        setPhone(value);
        setCheckedPhone(null);
        setAvailable(false);
        setChecking(false);
        setError(null);
    };

    const checkPhone = async () => {
        const value = phone.trim();
        if (!value || checking || creating) return;
        const currentCheck = ++checkId.current;
        setChecking(true);
        setCheckedPhone(null);
        setAvailable(false);
        setError(null);
        try {
            const result = await userService.isPhoneAvailable(value);
            if (currentCheck !== checkId.current) return;
            setCheckedPhone(value);
            setAvailable(result);
            if (!result) setError('This phone number is already registered.');
        } catch (err) {
            if (currentCheck === checkId.current) setError(`Could not check the phone number: ${errorText(err)}`);
        } finally {
            if (currentCheck === checkId.current) setChecking(false);
        }
    };

    const createUser = async (event: React.FormEvent) => {
        event.preventDefault();
        const value = phone.trim();
        if (creating || !countryId || !available || checkedPhone !== value) return;
        setCreating(true);
        setError(null);
        try {
            await userService.createUser({ countryId: Number(countryId), phone: value });
            checkId.current += 1;
            setPhone('');
            setCountryId(null);
            setCheckedPhone(null);
            setAvailable(false);
            onSuccess(value);
            onClose();
        } catch (err) {
            setError(`Could not create user: ${errorText(err)}`);
        } finally {
            setCreating(false);
        }
    };

    const activeCountries = countries?.filter(country => country.isActive) ?? [];
    const countryOptions = activeCountries.map(country => ({
        value: String(country.id),
        label: `${country.names.find(name => name.languageId === 2)?.name || country.iso2} (${country.phoneCode})`,
    })).sort((a, b) => a.label.localeCompare(b.label, 'en'));

    return (
        <Modal opened={opened} onClose={closeModal} title="Create user" centered dir="ltr"
            closeOnClickOutside={!creating} closeOnEscape={!creating} withCloseButton={!creating}>
            <form onSubmit={createUser} dir="ltr">
                <Stack>
                    {error && <Alert color="red" title="Could not complete the action">{error}</Alert>}
                    {countryError && <Alert color="red" title="Could not load countries">
                        {countryError} <Button size="xs" variant="light" onClick={onRetryCountries}>Retry countries</Button>
                    </Alert>}
                    {countries && activeCountries.length === 0 && <Alert color="red">No active countries are available.</Alert>}
                    <Select label="Country" placeholder="Select a country" data={countryOptions} value={countryId}
                        onChange={setCountryId} searchable required disabled={!countries || creating || activeCountries.length === 0}
                        nothingFoundMessage="No countries found" />
                    <TextInput label="Phone" type="tel" required value={phone} disabled={creating}
                        onChange={event => changePhone(event.currentTarget.value)} />
                    <Group justify="space-between">
                        <Button type="button" variant="light" onClick={checkPhone} loading={checking}
                            disabled={!phone.trim() || creating}>Check availability</Button>
                        {available && checkedPhone === phone.trim() && <span role="status">Phone number is available</span>}
                    </Group>
                    <Group justify="flex-end">
                        <Button type="button" variant="default" disabled={creating} onClick={closeModal}>Cancel</Button>
                        <Button type="submit" loading={creating}
                            disabled={!countryId || !available || checkedPhone !== phone.trim()}>Create user</Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    );
};
