<template>
  <div class="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-4">
    <div class="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl space-y-5">
      <div>
        <span class="inline-block rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300">
          WealthFam MCP · Read-Only Authorization
        </span>
        <h1 class="mt-3 text-xl font-semibold">Authorize {{ clientName }}</h1>
        <p class="mt-1 text-sm text-slate-400">
          This external AI client is requesting read-only access to your WealthFam household data via
          <code class="text-indigo-300">{{ resource }}</code>.
        </p>
      </div>

      <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
        <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">Requested Read-Only Scopes</div>
        <ul class="space-y-1.5 text-sm">
          <li v-for="scope in scopes" :key="scope" class="flex items-center gap-2 text-slate-200">
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
            <code>{{ scope }}</code>
          </li>
        </ul>
      </div>

      <div v-if="errorMsg" class="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-300">
        {{ errorMsg }}
      </div>

      <div class="flex items-center gap-3 pt-2">
        <button
          type="button"
          :disabled="submitting"
          class="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          @click="handleDecision(false)"
        >
          Deny
        </button>
        <button
          type="button"
          :disabled="submitting"
          class="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          @click="handleDecision(true)"
        >
          {{ submitting ? 'Authorizing…' : 'Allow Read-Only Access' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { mcpApi } from '@/api/mcp'

const route = useRoute()
const submitting = ref(false)
const errorMsg = ref('')

const clientId = computed(() => String(route.query.client_id || ''))
const clientName = computed(() => String(route.query.client_name || 'AI Client'))
const redirectUri = computed(() => String(route.query.redirect_uri || ''))
const codeChallenge = computed(() => String(route.query.code_challenge || ''))
const codeChallengeMethod = computed(() => String(route.query.code_challenge_method || 'S256'))
const resource = computed(() => String(route.query.resource || 'https://mcp.wealthfam.in/mcp'))
const stateParam = computed(() => (route.query.state ? String(route.query.state) : undefined))
const scopes = computed(() =>
  String(route.query.scope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
)

async function handleDecision(approve: boolean) {
  submitting.value = true
  errorMsg.value = ''
  try {
    const { data } = await mcpApi.approveOAuthConsent({
      client_id: clientId.value,
      redirect_uri: redirectUri.value,
      code_challenge: codeChallenge.value,
      code_challenge_method: codeChallengeMethod.value,
      resource: resource.value,
      scopes: scopes.value,
      state: stateParam.value,
      approve,
    })
    window.location.href = data.redirect_url
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail || 'Failed to complete authorization.'
  } finally {
    submitting.value = false
  }
}
</script>
