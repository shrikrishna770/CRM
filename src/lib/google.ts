/**
 * Verifies a Google ID token via Google's tokeninfo endpoint and makes sure it was issued
 * FOR THIS APP (aud) and for a verified email. Without the aud check a token issued to any
 * other Google app would be accepted here.
 */
export class GoogleAuthError extends Error {
  constructor(message: string, public status = 401) {
    super(message);
  }
}

export async function verifyGoogleCredential(
  credential: string
): Promise<{ email: string; name?: string; picture?: string }> {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new GoogleAuthError('Server is missing NEXT_PUBLIC_GOOGLE_CLIENT_ID.', 500);
  }

  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
  );
  if (!res.ok) throw new GoogleAuthError('Invalid or expired Google Authentication token.');

  const payload = await res.json();
  if (payload.aud !== clientId) {
    throw new GoogleAuthError('This Google token was not issued for this application.');
  }
  if (String(payload.email_verified) !== 'true') {
    throw new GoogleAuthError('Your Google email address is not verified.');
  }
  if (!payload.email) throw new GoogleAuthError('Failed to retrieve email from Google Account.', 400);

  return { email: payload.email, name: payload.name, picture: payload.picture };
}
