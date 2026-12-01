import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import {
  extractClientIp,
  sha256Hex,
} from "@/server/features/lead-magnet/config";
import { createLeadMagnetMcpServer } from "@/server/features/lead-magnet/mcp/leadMcpServer";
import {
  authenticateLeadBearerToken,
  unauthorizedLeadMcpResponse,
} from "@/server/features/lead-magnet/oauth/leadOAuthHandler";

const LEAD_MCP_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, mcp-session-id, MCP-Protocol-Version, Mcp-Method, Mcp-Name",
  "Access-Control-Expose-Headers": "mcp-session-id",
  "Access-Control-Max-Age": "86400",
} as const;

function withLeadMcpCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(LEAD_MCP_CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function handleLeadMagnetMcpRequest(
  request: Request,
): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: LEAD_MCP_CORS_HEADERS });
  }

  const lead = await authenticateLeadBearerToken(request);
  if (!lead) {
    return unauthorizedLeadMcpResponse(request);
  }

  if (request.method !== "POST") {
    return withLeadMcpCors(
      Response.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message: "Stateless MCP endpoint accepts POST requests only.",
          },
          id: null,
        },
        { status: 405, headers: { Allow: "POST, OPTIONS" } },
      ),
    );
  }

  const ipHash = await sha256Hex(extractClientIp(request));
  const server = createLeadMagnetMcpServer({ lead, ipHash });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    return withLeadMcpCors(await transport.handleRequest(request));
  } finally {
    await Promise.all([
      transport.close().catch(() => {}),
      server.close().catch(() => {}),
    ]);
  }
}
