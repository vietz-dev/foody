import { headers } from 'next/headers';
import { auth } from '@/lib/server/auth-next';
import { extractRecipeFromImages } from '@/lib/server/recipe-extractor';
import { checkScanImages } from '@/lib/server/scan-limits';

export async function POST(request: Request) {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

	let formData: FormData;
	try {
		formData = await request.formData();
	} catch {
		return Response.json({ error: 'Ungültiger Upload' }, { status: 400 });
	}
	const images = formData.getAll('images').filter((v): v is File => v instanceof File);
	const problem = checkScanImages(images);
	if (problem) return Response.json({ error: problem }, { status: 400 });

	try {
		return Response.json(await extractRecipeFromImages(images));
	} catch (error) {
		console.error('Recipe scan failed', error instanceof Error ? error.message : error);
		return Response.json(
			{ error: 'Das Rezept konnte nicht gelesen werden. Bitte später erneut versuchen.' },
			{ status: 502 }
		);
	}
}
