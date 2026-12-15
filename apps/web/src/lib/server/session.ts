import { redirect } from 'next/navigation';
import { ORPCError } from '@orpc/client';
import { api } from './api';

/**
 * The signed-in user, or null when the API answers 401. Any other failure
 * (network, 5xx) is rethrown so an outage is not mistaken for a signed-out user.
 */
export async function currentUser() {
	try {
		return await api.account.me({});
	} catch (error) {
		if (error instanceof ORPCError && error.status === 401) return null;
		throw error;
	}
}

export async function requireUser() {
	const user = await currentUser();
	if (!user) redirect('/login');
	return user;
}
