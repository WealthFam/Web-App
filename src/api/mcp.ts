import api from './client'

export interface McpStatus {
  feature_key: string
  plan_eligible: boolean
  enabled: boolean
  source: string
  can_toggle: boolean
  mcp_url: string
  auth_url: string
  updated_at?: string | null
}

export interface McpPat {
  id: string
  name: string
  token_prefix: string
  scopes: string[]
  last_used_at?: string | null
  expires_at: string
  revoked_at?: string | null
  rotated_from_id?: string | null
  created_at: string
}

export interface McpPatCreated extends McpPat {
  token: string
}

export interface McpOAuthConnection {
  id: string
  client_id: string
  client_name: string
  scopes: string[]
  last_used_at?: string | null
  expires_at: string
  revoked_at?: string | null
  created_at: string
}

export const mcpApi = {
  getStatus: () => api.get<McpStatus>('/web/mcp/status'),
  toggleEnabled: (enabled: boolean) => api.patch<McpStatus>('/web/mcp/toggle', { enabled }),
  listTokens: () => api.get<McpPat[]>('/web/mcp/tokens'),
  createToken: (payload: { name: string; scopes: string[]; expires_in_days: number }) =>
    api.post<McpPatCreated>('/web/mcp/tokens', payload),
  rotateToken: (tokenId: string, expiresInDays = 30) =>
    api.post<McpPatCreated>(`/web/mcp/tokens/${tokenId}/rotate`, null, {
      params: { expires_in_days: expiresInDays },
    }),
  revokeToken: (tokenId: string) => api.delete(`/web/mcp/tokens/${tokenId}`),
  listConnections: () => api.get<McpOAuthConnection[]>('/web/mcp/connections'),
  revokeConnection: (connectionId: string) => api.delete(`/web/mcp/connections/${connectionId}`),
  approveOAuthConsent: (payload: {
    client_id: string
    redirect_uri: string
    code_challenge: string
    code_challenge_method: string
    resource: string
    scopes: string[]
    state?: string
    approve: boolean
  }) => api.post<{ redirect_url: string }>('/mcp/oauth/authorize/approve', payload),
}
