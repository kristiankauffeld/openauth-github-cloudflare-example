import { issuer } from '@openauthjs/openauth';
import { subjects } from './subjects';
import { CloudflareStorage } from '@openauthjs/openauth/storage/cloudflare';
import { GithubProvider } from '@openauthjs/openauth/provider/github';

interface Env {
	GITHUB_CLIENT_ID: string;
	GITHUB_CLIENT_SECRET: string;
	OCTAPUS_AUTH_CACHE_preview: KVNamespace;
}

async function getUser() {
	return '123';
}

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext) {
		console.log('Request URL:', request.url);
		console.log('KV namespace available:', !!env.OCTAPUS_AUTH_CACHE_preview);
		return issuer({
			storage: CloudflareStorage({
				namespace: env.OCTAPUS_AUTH_CACHE_preview,
			}),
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
					return ctx.subject('user', {
						id: await getUser(),
					});
				}
				throw new Error('Invalid provider');
			},
		}).fetch(request, env, ctx);
	},
};
