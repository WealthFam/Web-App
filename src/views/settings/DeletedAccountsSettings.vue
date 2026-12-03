<template>
  <div class="space-y-4">
    <!-- Info Banner -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-wf-md bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/20">
      <div class="flex items-start gap-3">
        <div class="w-9 h-9 rounded-wf-md bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
          <Trash2 :size="18" />
        </div>
        <div>
          <h3 class="text-sm font-bold text-wf-text-primary">Deleted Accounts &amp; Instruments</h3>
          <p class="text-xs text-wf-text-muted mt-0.5">
            Recover soft-deleted bank accounts, wallets, credit cards, deposits, provident funds, or loans along with their cascaded transactions.
          </p>
        </div>
      </div>

      <WfButton
        variant="outline"
        size="sm"
        class="shrink-0 self-start sm:self-center"
        :loading="loading"
        @click="fetchDeletedAccounts"
      >
        <RefreshCw :size="13" class="mr-1.5" />
        <span>Refresh</span>
      </WfButton>
    </div>

    <!-- Search & Type Filter Toolbar -->
    <WfCard variant="flat" padding="sm" radius="lg" class="border border-wf-border">
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div class="relative flex-1 min-w-[200px]">
          <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <Search :size="14" class="text-wf-text-muted shrink-0" />
          </div>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Search deleted accounts by name, mask, or type..."
            class="w-full h-8 pl-9 pr-8 text-xs bg-wf-surface border border-wf-border rounded-wf-md text-wf-text-primary placeholder:text-wf-text-muted focus:outline-none focus:ring-2 focus:ring-wf-primary/20 focus:border-wf-primary transition-colors"
          />
          <div v-if="searchQuery" class="absolute inset-y-0 right-0 flex items-center pr-2.5">
            <button
              type="button"
              class="text-wf-text-muted hover:text-wf-text-primary p-0.5 rounded cursor-pointer flex items-center justify-center"
              aria-label="Clear search"
              @click="searchQuery = ''"
            >
              <X :size="13" />
            </button>
          </div>
        </div>

        <div class="flex items-center gap-1.5 flex-wrap">
          <button
            v-for="opt in typeFilters"
            :key="opt.value"
            type="button"
            class="px-2.5 py-1 rounded-wf-sm text-[11px] font-semibold transition-colors cursor-pointer border"
            :class="selectedType === opt.value
              ? 'bg-wf-primary text-white border-wf-primary'
              : 'bg-wf-surface text-wf-text-secondary border-wf-border hover:text-wf-text-primary'"
            @click="selectedType = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>
    </WfCard>

    <!-- Deleted Accounts Grid -->
    <div v-if="filteredAccounts.length > 0" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
      <WfCard
        v-for="acc in filteredAccounts"
        :key="acc.id"
        variant="flat"
        padding="sm"
        radius="lg"
        class="border border-wf-border hover:shadow-wf-card-hover transition-all flex flex-col justify-between"
      >
        <div>
          <div class="flex items-start justify-between gap-2 mb-2">
            <div class="w-8 h-8 rounded-wf-md bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <component :is="getTypeIcon(acc.type)" :size="15" />
            </div>
            <WfButton
              variant="primary"
              size="sm"
              class="h-6 px-2.5 text-[11px]"
              :loading="restoringAccountId === acc.id"
              @click="restoreAccount(acc)"
            >
              <RotateCcw :size="12" class="mr-1" />
              <span>Restore</span>
            </WfButton>
          </div>

          <div class="mb-2">
            <div class="text-xs sm:text-sm font-bold text-wf-text-primary truncate" :title="acc.name">
              {{ acc.name }}
            </div>
            <div class="flex items-center gap-1.5 text-xs text-wf-text-muted mt-0.5 flex-wrap">
              <span class="text-[10px] font-semibold uppercase tracking-wider">
                {{ getAccountTypeLabel(acc.type) }}
              </span>
              <span v-if="acc.account_mask" class="font-mono text-[9px] bg-wf-surface-variant text-wf-text-secondary px-1 py-0.2 rounded-wf-xs">
                ••{{ acc.account_mask }}
              </span>
              <span
                v-if="acc.is_verified === false"
                class="text-[9px] font-bold uppercase px-1 py-0.2 rounded-wf-xs bg-amber-500/15 text-amber-600 dark:text-amber-400"
              >
                Triage
              </span>
            </div>
          </div>
        </div>

        <div class="pt-2 border-t border-wf-border-subtle flex items-baseline justify-between mt-auto gap-2">
          <div>
            <div class="text-[10px] font-semibold text-wf-text-muted uppercase tracking-wider">Last Balance</div>
            <div class="text-sm font-bold font-mono tracking-tight text-wf-text-primary mt-0.5">
              {{ formatAmount(acc.balance) }}
            </div>
          </div>
          <div class="text-right">
            <div class="text-[10px] text-wf-text-muted">
              {{ acc.deleted_transaction_count || 0 }} txns
            </div>
            <div v-if="acc.deleted_at" class="text-[10px] text-wf-text-muted">
              Deleted {{ formatDeletedDate(acc.deleted_at) }}
            </div>
          </div>
        </div>
      </WfCard>
    </div>

    <!-- Empty State -->
    <div v-else-if="!loading" class="text-center py-14">
      <div class="w-14 h-14 rounded-full bg-wf-surface-variant text-wf-text-muted flex items-center justify-center mx-auto mb-3">
        <Trash2 :size="26" class="opacity-40" />
      </div>
      <h3 class="text-sm font-bold text-wf-text-primary">
        {{ deletedAccounts.length === 0 ? 'No deleted accounts' : 'No matching deleted accounts' }}
      </h3>
      <p class="text-xs text-wf-text-muted mt-1">
        {{ deletedAccounts.length === 0
          ? 'Any bank account, card, deposit, PF, or loan you delete will appear here for recovery.'
          : 'Try clearing your search or changing the type filter.' }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import {
  Trash2,
  RotateCcw,
  RefreshCw,
  Search,
  X,
  Landmark,
  CreditCard,
  Wallet,
  PiggyBank,
  Shield,
  HandCoins,
  TrendingUp
} from 'lucide-vue-next'
import { financeApi } from '@/api/client'
import { useCurrency } from '@/composables/useCurrency'
import { useNotificationStore } from '@/stores/notification'
import { useAuthStore } from '@/stores/auth'
import WfCard from '@/components/ui/WfCard.vue'
import WfButton from '@/components/ui/WfButton.vue'

const notify = useNotificationStore()
const auth = useAuthStore()
const { formatAmount } = useCurrency()

const deletedAccounts = ref<any[]>([])
const loading = ref(false)
const restoringAccountId = ref<string | null>(null)
const searchQuery = ref('')
const selectedType = ref<string>('ALL')

const typeFilters = [
  { value: 'ALL', label: 'All' },
  { value: 'LIQUID', label: 'Banks & Wallets' },
  { value: 'CREDIT_CARD', label: 'Credit Cards' },
  { value: 'DEPOSITS', label: 'Deposits' },
  { value: 'PROVIDENT_FUND', label: 'PF' },
  { value: 'LOAN', label: 'Loans' },
]

const filteredAccounts = computed(() => {
  let list = deletedAccounts.value

  if (selectedType.value === 'LIQUID') {
    list = list.filter(a => ['BANK', 'WALLET', 'CASH'].includes(a.type))
  } else if (selectedType.value === 'DEPOSITS') {
    list = list.filter(a => ['FIXED_DEPOSIT', 'RECURRING_DEPOSIT'].includes(a.type))
  } else if (selectedType.value !== 'ALL') {
    list = list.filter(a => a.type === selectedType.value)
  }

  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase().trim()
    list = list.filter(a =>
      (a.name && a.name.toLowerCase().includes(q)) ||
      (a.account_mask && a.account_mask.toLowerCase().includes(q)) ||
      (a.type && a.type.toLowerCase().includes(q))
    )
  }

  return list
})

function getAccountTypeLabel(type: string) {
  const labels: Record<string, string> = {
    BANK: 'Bank Account',
    CREDIT_CARD: 'Credit Card',
    WALLET: 'Wallet',
    CASH: 'Cash',
    INVESTMENT: 'Investment',
    LOAN: 'Loan',
    FIXED_DEPOSIT: 'Fixed Deposit',
    RECURRING_DEPOSIT: 'Recurring Deposit',
    PROVIDENT_FUND: 'Provident Fund',
  }
  return labels[type] || type
}

function getTypeIcon(type: string) {
  switch (type) {
    case 'CREDIT_CARD':
      return CreditCard
    case 'WALLET':
    case 'CASH':
      return Wallet
    case 'FIXED_DEPOSIT':
    case 'RECURRING_DEPOSIT':
      return PiggyBank
    case 'PROVIDENT_FUND':
      return Shield
    case 'LOAN':
      return HandCoins
    case 'INVESTMENT':
      return TrendingUp
    default:
      return Landmark
  }
}

function formatDeletedDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  } catch {
    return ''
  }
}

async function fetchDeletedAccounts() {
  loading.value = true
  try {
    const res = await financeApi.getDeletedAccounts(auth.selectedMemberId || undefined)
    deletedAccounts.value = res.data || []
  } catch (err: any) {
    notify.error(err.response?.data?.detail || 'Failed to load deleted accounts')
  } finally {
    loading.value = false
  }
}

async function restoreAccount(account: any) {
  restoringAccountId.value = account.id
  try {
    const res = await financeApi.restoreAccount(account.id)
    const restoredTxns = res.data?.restored_transactions || 0
    notify.success(
      restoredTxns > 0
        ? `Restored ${account.name} (${restoredTxns} transactions)`
        : `Restored ${account.name}`
    )
    await fetchDeletedAccounts()
  } catch (err: any) {
    notify.error(err.response?.data?.detail || 'Restore failed')
  } finally {
    restoringAccountId.value = null
  }
}

watch(() => auth.selectedMemberId, fetchDeletedAccounts)
onMounted(fetchDeletedAccounts)
</script>
