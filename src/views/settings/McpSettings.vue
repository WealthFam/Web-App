<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Bot, Check, Copy, KeyRound, Link2, RefreshCw, ShieldCheck, Trash2 } from 'lucide-vue-next'
import { mcpApi, type McpOAuthConnection, type McpPat, type McpStatus } from '@/api/mcp'

const ALL_SCOPES = [
  { key: 'household:read', label: 'Household Profile' },
  { key: 'net_worth:read', label: 'Net Worth Summary' },
  { key: 'accounts:read', label: 'Accounts & Cards' },
  { key: 'transactions:read', label: 'Transactions & Spending' },
  { key: 'budgets:read', label: 'Budgets' },
  { key: 'investments:read', label: 'Mutual Funds' },
  { key: 'loans:read', label: 'Loans & Prepayment Sim' },
  { key: 'goals:read', label: 'Financial Goals' },
]

const loading = ref(true)
const errorMsg = ref('')
const status = ref<McpStatus | null>(null)
const tokens = ref<McpPat[]>([])
const connections = ref<McpOAuthConnection[]>([])

const toggling = ref(false)
const creating = ref(false)
const newPatName = ref('')
const newPatDays = ref(30)
const selectedScopes = ref<string[]>(ALL_SCOPES.map((s) => s.key))
const createdTokenPlaintext = ref('')
const copiedKey = ref('')

const activeTokens = computed(() => tokens.value.filter((t) => !t.revoked_at))
const activeConnections = computed(() => connections.value.filter((c) => !c.revoked_at))

const cursorSnippet = computed(() =>
  JSON.stringify(
    {
      mcpServers: {
        wealthfam: {
          url: status.value?.mcp_url || 'https://mcp.wealthfam.in/mcp',
          headers: {
            Authorization: `Bearer ${createdTokenPlaintext.value || 'wfam_mcp_YOUR_TOKEN'}`,
          },
        },
      },
    },
    null,
    2
  )
)

async function loadAll() {
  loading.value = true
  errorMsg.value = ''
  try {
    const [st, tk, cn] = await Promise.all([
      mcpApi.getStatus(),
      mcpApi.listTokens(),
      mcpApi.listConnections(),
    ])
    status.value = st.data
    tokens.value = tk.data
    connections.value = cn.data
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail || 'Failed to load MCP settings.'
  } finally {
    loading.value = false
  }
}

async function handleToggle() {
  if (!status.value || !status.value.can_toggle) return
  toggling.value = true
  errorMsg.value = ''
  try {
    const { data } = await mcpApi.toggleEnabled(!status.value.enabled)
    status.value = data
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail || 'Could not update MCP setting.'
  } finally {
    toggling.value = false
  }
}

async function handleCreateToken() {
  if (!newPatName.value.trim() || selectedScopes.value.length === 0) return
  creating.value = true
  errorMsg.value = ''
  try {
    const { data } = await mcpApi.createToken({
      name: newPatName.value.trim(),
      scopes: selectedScopes.value,
      expires_in_days: newPatDays.value,
    })
    createdTokenPlaintext.value = data.token
    newPatName.value = ''
    await loadAll()
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail || 'Failed to create token.'
  } finally {
    creating.value = false
  }
}

async function handleRotateToken(id: string) {
  errorMsg.value = ''
  try {
    const { data } = await mcpApi.rotateToken(id, 30)
    createdTokenPlaintext.value = data.token
    await loadAll()
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail || 'Failed to rotate token.'
  }
}

async function handleRevokeToken(id: string) {
  errorMsg.value = ''
  try {
    await mcpApi.revokeToken(id)
    await loadAll()
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail || 'Failed to revoke token.'
  }
}

async function handleRevokeConnection(id: string) {
  errorMsg.value = ''
  try {
    await mcpApi.revokeConnection(id)
    await loadAll()
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail || 'Failed to revoke OAuth connection.'
  }
}

function toggleScope(scopeKey: string) {
  if (selectedScopes.value.includes(scopeKey)) {
    selectedScopes.value = selectedScopes.value.filter((s) => s !== scopeKey)
  } else {
    selectedScopes.value = [...selectedScopes.value, scopeKey]
  }
}

async function copyText(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copiedKey.value = key
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = ''
    }, 2000)
  } catch {
    // ignore
  }
}

function fmtDate(val?: string | null) {
  if (!val) return 'Never'
  return new Date(val).toLocaleString()
}

onMounted(() => {
  loadAll()
})
</script>

<template>
  <div class="space-y-4">
    <div v-if="errorMsg" class="p-3 rounded-wf-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500">
      {{ errorMsg }}
    </div>

    <!-- Header & Opt-In Card -->
    <div class="bg-wf-surface border border-wf-border-subtle rounded-wf-lg p-4 space-y-3">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-start gap-3">
          <div class="w-9 h-9 rounded-wf-md bg-wf-primary/10 text-wf-primary flex items-center justify-center shrink-0">
            <Bot class="w-4 h-4" />
          </div>
          <div>
            <h2 class="text-sm font-bold text-wf-text-primary flex items-center gap-2">
              <span>MCP Server (AI Assistant Access)</span>
              <span
                class="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                :class="status?.enabled ? 'bg-emerald-500/15 text-emerald-600' : 'bg-slate-500/15 text-slate-500'"
              >
                {{ status?.enabled ? 'Enabled' : 'Disabled' }}
              </span>
            </h2>
            <p class="text-xs text-wf-text-secondary mt-0.5">
              Connect Claude, ChatGPT, or Cursor to query your household finances strictly read-only.
            </p>
          </div>
        </div>

        <button
          v-if="status?.can_toggle"
          type="button"
          :disabled="toggling || !status?.plan_eligible"
          @click="handleToggle"
          class="px-3.5 py-1.5 rounded-wf-md text-xs font-semibold transition-colors shrink-0"
          :class="
            status?.enabled
              ? 'bg-rose-500/10 text-rose-600 border border-rose-500/30 hover:bg-rose-500/20'
              : 'bg-wf-primary text-white hover:opacity-90'
          "
        >
          {{ toggling ? 'Saving…' : status?.enabled ? 'Disable MCP Access' : 'Enable MCP Access' }}
        </button>
      </div>

      <!-- Endpoint URL -->
      <div v-if="status" class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-wf-md bg-wf-surface-variant/60 border border-wf-border-subtle text-xs">
        <div class="flex items-center gap-2 min-w-0">
          <ShieldCheck class="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span class="text-wf-text-secondary">Endpoint:</span>
          <code class="font-mono text-wf-primary truncate">{{ status.mcp_url }}</code>
        </div>
        <button
          type="button"
          @click="copyText('url', status.mcp_url)"
          class="px-2 py-1 rounded text-[11px] font-medium bg-wf-surface border border-wf-border-subtle hover:bg-wf-surface-variant flex items-center gap-1"
        >
          <Check v-if="copiedKey === 'url'" class="w-3 h-3 text-emerald-500" />
          <Copy v-else class="w-3 h-3" />
          <span>{{ copiedKey === 'url' ? 'Copied' : 'Copy URL' }}</span>
        </button>
      </div>
    </div>

    <!-- One-Time Plaintext Token Alert -->
    <div
      v-if="createdTokenPlaintext"
      class="bg-emerald-500/10 border border-emerald-500/30 rounded-wf-lg p-4 space-y-2.5"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="text-xs font-bold text-emerald-700 dark:text-emerald-300">
          Copy your new MCP Personal Access Token now — it will not be shown again!
        </div>
        <button
          type="button"
          @click="copyText('pat', createdTokenPlaintext)"
          class="px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1"
        >
          <Check v-if="copiedKey === 'pat'" class="w-3 h-3" />
          <Copy v-else class="w-3 h-3" />
          <span>{{ copiedKey === 'pat' ? 'Copied' : 'Copy Token' }}</span>
        </button>
      </div>
      <code class="block p-2 rounded bg-black/10 font-mono text-xs break-all select-all">
        {{ createdTokenPlaintext }}
      </code>
      <details class="text-xs">
        <summary class="cursor-pointer font-medium text-emerald-700 dark:text-emerald-300">
          Show Cursor / Claude Desktop JSON config snippet
        </summary>
        <pre class="mt-2 p-2.5 rounded bg-slate-950 text-slate-100 text-[11px] overflow-x-auto">{{ cursorSnippet }}</pre>
      </details>
    </div>

    <!-- Personal Access Tokens Section -->
    <div v-if="status?.enabled" class="bg-wf-surface border border-wf-border-subtle rounded-wf-lg p-4 space-y-4">
      <div class="flex items-center gap-2">
        <KeyRound class="w-4 h-4 text-wf-primary" />
        <h3 class="text-sm font-bold text-wf-text-primary">Personal Access Tokens (Max 90 Days)</h3>
      </div>

      <!-- Create PAT Form -->
      <div class="grid gap-3 sm:grid-cols-3 items-end p-3 rounded-wf-md bg-wf-surface-variant/40 border border-wf-border-subtle">
        <div class="sm:col-span-1">
          <label class="block text-[11px] font-semibold text-wf-text-secondary mb-1">Token Name</label>
          <input
            v-model="newPatName"
            type="text"
            placeholder="e.g., Cursor Laptop"
            class="w-full h-8 px-2.5 rounded-wf-sm bg-wf-surface border border-wf-border text-xs text-wf-text-primary"
          />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-wf-text-secondary mb-1">Expiry</label>
          <select
            v-model.number="newPatDays"
            class="w-full h-8 px-2.5 rounded-wf-sm bg-wf-surface border border-wf-border text-xs text-wf-text-primary"
          >
            <option :value="30">30 Days</option>
            <option :value="60">60 Days</option>
            <option :value="90">90 Days (Max)</option>
          </select>
        </div>
        <div>
          <button
            type="button"
            :disabled="creating || !newPatName.trim() || selectedScopes.length === 0"
            @click="handleCreateToken"
            class="w-full h-8 px-3 rounded-wf-sm bg-wf-primary text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {{ creating ? 'Generating…' : 'Generate Token' }}
          </button>
        </div>

        <div class="sm:col-span-3 pt-1">
          <div class="text-[11px] font-semibold text-wf-text-secondary mb-1.5">Read-Only Scopes</div>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="s in ALL_SCOPES"
              :key="s.key"
              type="button"
              @click="toggleScope(s.key)"
              class="px-2 py-1 rounded text-[11px] font-medium border transition-colors"
              :class="
                selectedScopes.includes(s.key)
                  ? 'bg-wf-primary/15 border-wf-primary/40 text-wf-primary'
                  : 'bg-wf-surface border-wf-border-subtle text-wf-text-secondary'
              "
            >
              {{ s.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Active PATs List -->
      <div v-if="activeTokens.length === 0" class="text-xs text-wf-text-secondary py-2">
        No active Personal Access Tokens yet.
      </div>
      <div v-else class="divide-y divide-wf-border-subtle">
        <div
          v-for="t in activeTokens"
          :key="t.id"
          class="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
        >
          <div class="space-y-0.5">
            <div class="font-semibold text-wf-text-primary flex items-center gap-2">
              <span>{{ t.name }}</span>
              <code class="text-[11px] text-wf-text-secondary font-mono">{{ t.token_prefix }}…</code>
            </div>
            <div class="text-[11px] text-wf-text-secondary">
              Expires: {{ fmtDate(t.expires_at) }} · Last used: {{ fmtDate(t.last_used_at) }}
            </div>
            <div class="flex flex-wrap gap-1 pt-0.5">
              <span
                v-for="sc in t.scopes"
                :key="sc"
                class="px-1.5 py-0.5 rounded bg-wf-surface-variant text-[10px] font-mono text-wf-text-secondary"
              >
                {{ sc }}
              </span>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              @click="handleRotateToken(t.id)"
              class="px-2 py-1 rounded border border-wf-border-subtle text-[11px] font-medium hover:bg-wf-surface-variant flex items-center gap-1"
            >
              <RefreshCw class="w-3 h-3" />
              <span>Rotate</span>
            </button>
            <button
              type="button"
              @click="handleRevokeToken(t.id)"
              class="px-2 py-1 rounded border border-rose-500/30 text-rose-600 text-[11px] font-medium hover:bg-rose-500/10 flex items-center gap-1"
            >
              <Trash2 class="w-3 h-3" />
              <span>Revoke</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Connected OAuth 2.1 AI Apps -->
    <div v-if="status?.enabled" class="bg-wf-surface border border-wf-border-subtle rounded-wf-lg p-4 space-y-3">
      <div class="flex items-center gap-2">
        <Link2 class="w-4 h-4 text-wf-primary" />
        <h3 class="text-sm font-bold text-wf-text-primary">Connected OAuth 2.1 AI Clients</h3>
      </div>

      <div v-if="activeConnections.length === 0" class="text-xs text-wf-text-secondary">
        No connected OAuth AI apps yet. Add <code class="text-wf-primary">{{ status.mcp_url }}</code> in Claude or ChatGPT to connect.
      </div>
      <div v-else class="divide-y divide-wf-border-subtle">
        <div
          v-for="c in activeConnections"
          :key="c.id"
          class="py-2.5 flex items-center justify-between gap-2 text-xs"
        >
          <div class="space-y-0.5">
            <div class="font-semibold text-wf-text-primary">{{ c.client_name }}</div>
            <div class="text-[11px] text-wf-text-secondary">
              Connected: {{ fmtDate(c.created_at) }} · Last used: {{ fmtDate(c.last_used_at) }}
            </div>
            <div class="flex flex-wrap gap-1 pt-0.5">
              <span
                v-for="sc in c.scopes"
                :key="sc"
                class="px-1.5 py-0.5 rounded bg-wf-surface-variant text-[10px] font-mono text-wf-text-secondary"
              >
                {{ sc }}
              </span>
            </div>
          </div>
          <button
            type="button"
            @click="handleRevokeConnection(c.id)"
            class="px-2.5 py-1 rounded border border-rose-500/30 text-rose-600 text-[11px] font-medium hover:bg-rose-500/10 shrink-0"
          >
            Revoke
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
