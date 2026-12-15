import { redirect } from 'next/navigation';
import { api } from './api';

/** The signed-in user, or a redirect to the login page when the API rejects the session. */
export async function requireUser() {
	try {
		return await api.account.me({});
	} catch {
		redirect('/login');
	}
}
