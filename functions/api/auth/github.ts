export const onRequest: PagesFunction<{ GITHUB_CLIENT_ID: string }> = async ({ request, env }) => {
  const clientId = env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return Response.json({ error: 'GitHub OAuth not configured' }, { status: 500 });
  }

  const url = new URL(request.url);
  const callbackUrl = `${url.origin}/api/auth/callback`;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    scope: 'repo read:user',
    state: crypto.randomUUID(),
  });

  return Response.redirect(`https://github.com/login/oauth/authorize?${params}`, 302);
};
