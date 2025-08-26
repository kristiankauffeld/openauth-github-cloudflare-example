import { issuer } from '@openauthjs/openauth';
import { GithubProvider } from '@openauthjs/openauth/provider/github';
import { object, string } from 'valibot';
import { createSubjects } from '@openauthjs/openauth/subject';
import { CloudflareStorage } from '@openauthjs/openauth/storage/cloudflare';

interface Env {
	GITHUB_CLIENT_ID: string;
	GITHUB_CLIENT_SECRET: string;
	OCTAPUS_AUTH_CACHE_preview: KVNamespace;
	DB: D1Database;
}

interface User {
	id: number;
	sso_provider: string;
	sso_subject_id: string;
	email: string;
	display_name: string | null;
	avatar_url: string | null;
}

const subjects = createSubjects({
	user: object({
		userID: string(),
	}),
});

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext) {
		const url = new URL(request.url);

		const response = await issuer({
			storage: CloudflareStorage({
				namespace: env.OCTAPUS_AUTH_CACHE_preview,
			}),
			ttl: {
				access: 60 * 60 * 24 * 30, // 30 days
				refresh: 60 * 60 * 24 * 365, // 1 year
				reuse: 120, // 2 minutes (longer than default)
				retention: 60, // 1 minute retention
			},
			subjects,
			providers: {
				github: GithubProvider({
					clientID: env.GITHUB_CLIENT_ID,
					clientSecret: env.GITHUB_CLIENT_SECRET,
					scopes: ['user:email'],
				}),
			},
			success: async (ctx, value) => {
				if (value.provider === 'github') {
					let userData = await fetchUserData(value.tokenset.access);
					let user = await findUser(env.DB, 'github', userData.id.toString());

					if (!user) {
						const email = userData.email || (await fetchUserEmail(value.tokenset.access));
						const displayName = userData.login || userData.name;
						user = await createUser(env.DB, 'github', userData.id.toString(), email, displayName, userData.avatar_url);
					}

					try {
						const response = await ctx.subject('user', { userID: user.id.toString() });
						return response;
					} catch (error) {
						console.error('Error in ctx.subject(): ', error.message);
						throw new Error('Failed to create subject token');
					}
				}
				throw new Error('Invalid provider');
			},
		}).fetch(request, env, ctx);
		return response;
	},
};

// ============================================================================
// Helper Functions
// ============================================================================

async function findUser(db: D1Database, ssoProvider: string, ssoSubjectId: string) {
	const result = await db
		.prepare(`SELECT id FROM user WHERE sso_provider = ? AND sso_subject_id = ?`)
		.bind(ssoProvider, ssoSubjectId)
		.first<{ id: number }>();

	return result || null;
}

async function createUser(
	db: D1Database,
	ssoProvider: string,
	ssoSubjectId: string,
	email: string,
	displayName: string | null = null,
	avatarUrl: string | null = null,
): Promise<User> {
	const result = await db
		.prepare(
			`
		INSERT INTO user (sso_provider, sso_subject_id, email, display_name, avatar_url)
		VALUES (?, ?, ?, ?, ?)
		RETURNING id, sso_provider, sso_subject_id, email, display_name, avatar_url
	`,
		)
		.bind(ssoProvider, ssoSubjectId, email, displayName, avatarUrl)
		.first<User>();

	if (!result) {
		throw new Error('Failed to create user');
	}

	return result;
}

async function fetchUserData(accessToken: string) {
	const url = 'https://api.github.com/user';
	const headers = {
		Authorization: `Bearer ${accessToken}`,
		'User-Agent': 'OpenAuth-App',
	};
	const userResponse = await fetch(url, { headers });
	if (!userResponse.ok) {
		throw new Error('Failed to fetch user from GitHub API');
	}
	const userData = await userResponse.json();
	return userData;
}

async function fetchUserEmail(accessToken: string) {
	const url = 'https://api.github.com/user/emails';
	const headers = {
		Authorization: `Bearer ${accessToken}`,
		'User-Agent': 'OpenAuth-App',
	};
	const emailResponse = await fetch(url, { headers });
	if (!emailResponse.ok) {
		throw new Error('Failed to fetch email from GitHub API');
	}
	const emailsArray = await emailResponse.json();
	console.log(emailsArray);
	const primaryEmail = emailsArray.find((e: any) => e.primary);
	return primaryEmail ? primaryEmail.email : null;
}
