const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

function respond(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return respond({ error: 'Method not allowed.' }, 405);

  let body;
  try {
    body = await request.json();
  } catch {
    return respond({ error: 'Invalid request.' }, 400);
  }
  if (!body || typeof body !== 'object') return respond({ error: 'Invalid request.' }, 400);
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!/^[a-z0-9_]{3,30}$/.test(username) || password.length < 6 || password.length > 256) {
    return respond({ error: 'Invalid username or password.' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('Username login is missing required Supabase environment variables.');
    return respond({ error: 'Username sign-in is not configured.' }, 500);
  }

  const params = new URLSearchParams({ select: 'email', username: `eq.${username}`, limit: '1' });
  const lookup = await fetch(`${supabaseUrl}/rest/v1/username_directory?${params}`, {
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`
    }
  });
  if (!lookup.ok) {
    console.error('Username directory lookup failed:', lookup.status);
    return respond({ error: 'Username sign-in is temporarily unavailable.' }, 500);
  }
  const matches = await lookup.json();
  const email = Array.isArray(matches) && matches.length && typeof matches[0].email === 'string'
    ? matches[0].email
    : `missing-${crypto.randomUUID()}@invalid.example`;

  const signIn = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  if (!signIn.ok) return respond({ error: 'Invalid username or password.' }, 401);

  return new Response(await signIn.text(), {
    status: signIn.status,
    headers: corsHeaders
  });
});
