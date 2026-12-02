import { z } from "zod";
import { assertSignUpEmailAccepted } from "@/server/auth/disposable-email";
import {
  detectLeadSource,
  extractClientIp,
  LEAD_ACCESS_TOKEN_TTL_SECONDS,
  LEAD_CODE_TTL_MS,
  LEAD_MCP_ROUTE,
  LEAD_OAUTH_SCOPE,
  LEAD_TOKEN_PREFIX,
  normalizeLeadDomain,
  randomBase64Url,
  sha256Base64Url,
  sha256Hex,
} from "@/server/features/lead-magnet/config";
import {
  LeadMagnetRepository,
  type LeadRecord,
} from "@/server/features/lead-magnet/repositories/LeadMagnetRepository";
import { dispatchLeadWebhook } from "@/server/features/lead-magnet/services/LeadWebhookService";
import { getPublicOrigin } from "@/server/mcp/public-origin";

export const LEAD_OAUTH_PROTECTED_RESOURCE_PATH =
  "/.well-known/oauth-protected-resource/mcp-public";
export const LEAD_OAUTH_AUTH_SERVER_PATH =
  "/.well-known/oauth-authorization-server/mcp-public";
export const LEAD_OAUTH_OPENID_CONFIG_PATH =
  "/.well-known/openid-configuration/mcp-public";
const LEAD_OAUTH_AUTH_SERVER_SUFFIX_PATH =
  "/mcp-public/.well-known/oauth-authorization-server";
const LEAD_OAUTH_OPENID_CONFIG_SUFFIX_PATH =
  "/mcp-public/.well-known/openid-configuration";
export const LEAD_OAUTH_REGISTER_PATH = "/api/lead-oauth/register";
export const LEAD_OAUTH_AUTHORIZE_PATH = "/api/lead-oauth/authorize";
export const LEAD_OAUTH_SUBMIT_PATH = "/api/lead-oauth/submit";
export const LEAD_OAUTH_TOKEN_PATH = "/api/lead-oauth/token";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, mcp-session-id, MCP-Protocol-Version",
  "Access-Control-Max-Age": "86400",
} as const;

function jsonWithCors(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  return Response.json(body, {
    status,
    headers: {
      ...CORS_HEADERS,
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function isAllowedRedirectUri(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol === "https:") return true;
  if (
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  ) {
    return true;
  }
  return false;
}

const registerClientSchema = z.object({
  client_name: z.string().max(200).optional(),
  redirect_uris: z.array(z.string().min(1)).min(1).max(10),
  grant_types: z.array(z.string()).optional(),
  response_types: z.array(z.string()).optional(),
  token_endpoint_auth_method: z.string().optional(),
});

const leadSubmitSchema = z.object({
  name: z.string().trim().min(1, "Please enter your name.").max(120),
  email: z.string().trim().email("Please enter a valid work email.").max(254),
  website: z.string().trim().max(255).optional().default(""),
  consent: z.literal(true, {
    error: "Please confirm consent so we can run your check and send results.",
  }),
  clientId: z.string().max(200).optional().default(""),
  redirectUri: z.string().min(1),
  state: z.string().max(512).optional().default(""),
  codeChallenge: z.string().max(256).optional().default(""),
  codeChallengeMethod: z.string().max(16).optional().default(""),
});

async function handleProtectedResourceMetadata(request: Request): Promise<Response> {
  const origin = getPublicOrigin(request);
  return jsonWithCors({
    resource: `${origin}${LEAD_MCP_ROUTE}`,
    authorization_servers: [`${origin}${LEAD_MCP_ROUTE}`],
    scopes_supported: [LEAD_OAUTH_SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "Growbiz10xSEO Free SEO & AI Visibility Check",
  });
}

async function handleAuthorizationServerMetadata(
  request: Request,
): Promise<Response> {
  const origin = getPublicOrigin(request);
  return jsonWithCors({
    issuer: `${origin}${LEAD_MCP_ROUTE}`,
    authorization_endpoint: `${origin}${LEAD_OAUTH_AUTHORIZE_PATH}`,
    token_endpoint: `${origin}${LEAD_OAUTH_TOKEN_PATH}`,
    registration_endpoint: `${origin}${LEAD_OAUTH_REGISTER_PATH}`,
    scopes_supported: [LEAD_OAUTH_SCOPE],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
  });
}

async function handleDynamicClientRegistration(
  request: Request,
): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== "POST") {
    return jsonWithCors({ error: "method_not_allowed" }, 405);
  }
  const raw = await request.json().catch(() => null);
  const parsed = registerClientSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonWithCors(
      { error: "invalid_client_metadata", error_description: "Invalid redirect_uris" },
      400,
    );
  }
  if (!parsed.data.redirect_uris.every(isAllowedRedirectUri)) {
    return jsonWithCors(
      {
        error: "invalid_redirect_uri",
        error_description: "Redirect URIs must use HTTPS or localhost",
      },
      400,
    );
  }

  const clientId = `gmcp_client_${randomBase64Url(12)}`;
  return jsonWithCors(
    {
      client_id: clientId,
      client_name: parsed.data.client_name ?? "MCP Client",
      redirect_uris: parsed.data.redirect_uris,
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    201,
  );
}

function handleAuthorizeRedirect(request: Request): Response {
  const url = new URL(request.url);
  const redirectUri = url.searchParams.get("redirect_uri") ?? "";
  if (!isAllowedRedirectUri(redirectUri)) {
    return jsonWithCors(
      {
        error: "invalid_request",
        error_description: "A valid HTTPS or localhost redirect_uri is required.",
      },
      400,
    );
  }
  const connectUrl = new URL("/lead-connect", getPublicOrigin(request));
  for (const key of [
    "client_id",
    "redirect_uri",
    "state",
    "code_challenge",
    "code_challenge_method",
    "scope",
    "response_type",
  ]) {
    const val = url.searchParams.get(key);
    if (val) connectUrl.searchParams.set(key, val);
  }
  return Response.redirect(connectUrl.toString(), 302);
}

async function handleLeadConnectSubmit(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return jsonWithCors({ error: "Method not allowed" }, 405);
  }

  const raw = await request.json().catch(() => null);
  const parsed = leadSubmitSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid form input.";
    return jsonWithCors({ error: firstIssue }, 400);
  }

  const data = parsed.data;
  if (!isAllowedRedirectUri(data.redirectUri)) {
    return jsonWithCors({ error: "Invalid OAuth redirect URI." }, 400);
  }

  try {
    await assertSignUpEmailAccepted(data.email, undefined);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Please use a valid business or personal email address.";
    return jsonWithCors({ error: message }, 400);
  }

  const website = data.website ? normalizeLeadDomain(data.website) : null;
  if (data.website && !website) {
    return jsonWithCors(
      { error: "Please enter a valid website domain (e.g. example.com)." },
      400,
    );
  }

  const ipHash = await sha256Hex(extractClientIp(request));
  const source = detectLeadSource(data.redirectUri);
  const { lead } = await LeadMagnetRepository.upsertLead({
    name: data.name,
    email: data.email,
    website,
    source,
    ipHash,
  });

  const rawCode = `gcode_${randomBase64Url(32)}`;
  await LeadMagnetRepository.createToken({
    leadId: lead.id,
    tokenHash: await sha256Hex(rawCode),
    tokenType: "auth_code",
    clientId: data.clientId || null,
    redirectUri: data.redirectUri,
    codeChallenge:
      data.codeChallenge &&
      (!data.codeChallengeMethod || data.codeChallengeMethod === "S256")
        ? data.codeChallenge
        : null,
    expiresAt: new Date(Date.now() + LEAD_CODE_TTL_MS).toISOString(),
  });

  await dispatchLeadWebhook("lead.connected", lead);

  const callback = new URL(data.redirectUri);
  callback.searchParams.set("code", rawCode);
  if (data.state) callback.searchParams.set("state", data.state);

  return jsonWithCors({ redirectTo: callback.toString() });
}

async function readTokenParams(request: Request): Promise<Record<string, string>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const json = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(json)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  }
  const text = await request.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

async function handleTokenExchange(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== "POST") {
    return jsonWithCors({ error: "invalid_request" }, 405);
  }

  const params = await readTokenParams(request);
  if (params.grant_type !== "authorization_code") {
    return jsonWithCors(
      { error: "unsupported_grant_type", error_description: "Use authorization_code" },
      400,
    );
  }
  const code = params.code?.trim();
  if (!code) {
    return jsonWithCors({ error: "invalid_grant", error_description: "Missing code" }, 400);
  }

  const stored = await LeadMagnetRepository.consumeAuthCode(await sha256Hex(code));
  if (!stored) {
    return jsonWithCors(
      { error: "invalid_grant", error_description: "Invalid or expired code" },
      400,
    );
  }

  if (stored.redirectUri && params.redirect_uri && stored.redirectUri !== params.redirect_uri) {
    return jsonWithCors(
      { error: "invalid_grant", error_description: "redirect_uri mismatch" },
      400,
    );
  }

  if (stored.codeChallenge) {
    const verifier = params.code_verifier?.trim();
    if (!verifier) {
      return jsonWithCors(
        { error: "invalid_grant", error_description: "Missing code_verifier" },
        400,
      );
    }
    const computed = await sha256Base64Url(verifier);
    if (computed !== stored.codeChallenge) {
      return jsonWithCors(
        { error: "invalid_grant", error_description: "PKCE verification failed" },
        400,
      );
    }
  }

  const accessToken = `${LEAD_TOKEN_PREFIX}${randomBase64Url(32)}`;
  await LeadMagnetRepository.createToken({
    leadId: stored.leadId,
    tokenHash: await sha256Hex(accessToken),
    tokenType: "access_token",
    clientId: stored.clientId,
    expiresAt: new Date(
      Date.now() + LEAD_ACCESS_TOKEN_TTL_SECONDS * 1000,
    ).toISOString(),
  });

  return jsonWithCors({
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: LEAD_ACCESS_TOKEN_TTL_SECONDS,
    scope: LEAD_OAUTH_SCOPE,
  });
}

export function unauthorizedLeadMcpResponse(request: Request): Response {
  const origin = getPublicOrigin(request);
  const metadataUrl = `${origin}${LEAD_OAUTH_PROTECTED_RESOURCE_PATH}`;
  return jsonWithCors(
    {
      error: "unauthorized",
      error_description:
        "Connect your Growbiz10xSEO account to run free SEO and AI visibility checks.",
    },
    401,
    {
      "WWW-Authenticate": `Bearer resource_metadata="${metadataUrl}", scope="${LEAD_OAUTH_SCOPE}"`,
    },
  );
}

export async function authenticateLeadBearerToken(
  request: Request,
): Promise<LeadRecord | null> {
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  const rawToken = auth.slice(7).trim();
  if (!rawToken.startsWith(LEAD_TOKEN_PREFIX)) return null;
  return LeadMagnetRepository.findLeadByAccessToken(await sha256Hex(rawToken));
}

export async function maybeHandleLeadOAuthRequest(
  request: Request,
  pathname: string,
): Promise<Response | null> {
  if (pathname === LEAD_OAUTH_PROTECTED_RESOURCE_PATH) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    return handleProtectedResourceMetadata(request);
  }
  if (
    pathname === LEAD_OAUTH_AUTH_SERVER_PATH ||
    pathname === LEAD_OAUTH_OPENID_CONFIG_PATH ||
    pathname === LEAD_OAUTH_AUTH_SERVER_SUFFIX_PATH ||
    pathname === LEAD_OAUTH_OPENID_CONFIG_SUFFIX_PATH
  ) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    return handleAuthorizationServerMetadata(request);
  }
  if (pathname === LEAD_OAUTH_REGISTER_PATH) {
    return handleDynamicClientRegistration(request);
  }
  if (pathname === LEAD_OAUTH_AUTHORIZE_PATH) {
    return handleAuthorizeRedirect(request);
  }
  if (pathname === LEAD_OAUTH_SUBMIT_PATH) {
    return handleLeadConnectSubmit(request);
  }
  if (pathname === LEAD_OAUTH_TOKEN_PATH) {
    return handleTokenExchange(request);
  }
  return null;
}
