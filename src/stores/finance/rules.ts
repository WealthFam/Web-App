import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { financeApi } from '@/api/client'
import { useNotificationStore } from '@/stores/notification'
import { useAttentionStore } from '@/stores/attention'


export interface Rule {
    id: string
    name: string
    category: string
    keywords: string[]
    priority: number
    is_transfer: boolean
    to_account_id?: string
    exclude_from_reports?: boolean
    is_valid?: boolean
    validation_error?: string
    hit_count?: number
    last_hit_at?: string
}

export interface RuleSuggestion {
    name: string
    category: string
    keywords: string[]
    count?: number
    reason?: string
    confidence_level?: string
}

export interface RuleStats {
    total_rules: number
    total_hits: number
    rules_with_zero_hits: number
    avg_hit_rate: number
    top_rules: { name: string; hit_count: number; category: string }[]
    pending_triage?: number
}

export interface TriageScanResult {
    rule_id: string
    rule_name: string
    category: string
    matching_count: number
    preview: any[]
}

export interface TriageScanSummary {
    total_pending: number
    total_matches: number
    rules_with_matches: TriageScanResult[]
}

export const useRulesStore = defineStore('rules', () => {
    // State
    const rules = ref<Rule[]>([])
    const suggestions = ref<RuleSuggestion[]>([])
    const loading = ref(false)
    const error = ref<string | null>(null)
    const searchQuery = ref('')
    const categoryFilter = ref('all')
    const matchingCount = ref(0)
    const matchingPreview = ref<any[]>([])
    const previewLoading = ref(false)
    const overrideExisting = ref(false)
    
    // Pagination State
    const currentPage = ref(1)
    const totalRules = ref(0)
    const pageSize = ref(50)
    
    const previewPage = ref(1)
    const previewLimit = 5

    // Triage Detection State
    const ruleStats = ref<RuleStats | null>(null)
    const triageScanResults = ref<TriageScanSummary | null>(null)
    const triageScanLoading = ref(false)
    const triageApplyLoading = ref(false)
    
    // Analysis State
    const analysisResult = ref<any>(null)
    const analysisLoading = ref(false)

    const notify = useNotificationStore()

    // Getters
    const filteredRules = computed(() => rules.value)

    const emptyRulesMsg = computed(() => searchQuery.value ? 'No rules match your search.' : 'No rules found. Define rules to automate categorization.')

    // Actions
    async function fetchRules(page: number = 1) {
        loading.value = true
        error.value = null
        currentPage.value = page
        
        try {
            const skip = (page - 1) * pageSize.value
            const res = await financeApi.getRules({ 
                skip, 
                limit: pageSize.value,
                category: categoryFilter.value !== 'all' ? categoryFilter.value : undefined,
                search: searchQuery.value || undefined
            })
            
            // Standard #67 requires pagination envelope {"data": [...], "total": N}
            rules.value = res.data.data
            totalRules.value = res.data.total
        } catch (e: any) {
            console.error("Failed to fetch rules", e)
            error.value = e.message || "Failed to load rules"
            notify.error("Failed to load rules")
        } finally {
            loading.value = false
        }
    }

    async function fetchSuggestions() {
        try {
            const res = await financeApi.getRuleSuggestions()
            suggestions.value = res.data
        } catch (e: any) {
            console.error("Failed to fetch suggestions", e)
        }
    }

    async function createRule(data: Partial<Rule>) {
        try {
            await financeApi.createRule(data)
            notify.success("Rule created")
            await fetchRules(currentPage.value)
            return true
        } catch (e: any) {
            console.error("Failed to create rule", e)
            if (e.response && e.response.data && e.response.data.detail) {
                notify.error(e.response.data.detail)
            } else {
                notify.error("Failed to create rule")
            }
            return false
        }
    }

    async function updateRule(id: string, data: Partial<Rule>) {
        try {
            await financeApi.updateRule(id, data)
            notify.success("Rule updated")
            await fetchRules(currentPage.value)
            return true
        } catch (e: any) {
            console.error("Failed to update rule", e)
            if (e.response && e.response.data && e.response.data.detail) {
                notify.error(e.response.data.detail)
            } else {
                notify.error("Failed to update rule")
            }
            return false
        }
    }

    async function deleteRule(id: string, migrateTo?: string) {
        try {
            await financeApi.deleteRule(id, migrateTo)
            if (migrateTo) {
                notify.success(`Rule deleted and transactions migrated to ${migrateTo}`)
            } else {
                notify.success("Rule deleted")
            }
            await fetchRules(currentPage.value)
            return true
        } catch (e: any) {
            console.error("Failed to delete rule", e)
            notify.error("Failed to delete rule")
            return false
        }
    }

    async function ignoreSuggestion(suggestion: RuleSuggestion) {
        try {
            const pattern = suggestion.keywords ? suggestion.keywords.join(',') : suggestion.name
            await financeApi.ignoreSuggestion({ pattern })

            notify.success("Suggestion ignored")
            // Remove locally to avoid refetch
            suggestions.value = suggestions.value.filter(s => s !== suggestion)
        } catch (e: any) {
            console.error("Failed to ignore suggestion", e)
            notify.error("Failed to ignore suggestion")
        }
    }

    async function approveSuggestion(suggestion: RuleSuggestion) {
        return suggestion
    }

    async function applyRuleRetrospectively(ruleId: string) {
        try {
            const res = await financeApi.applyRuleRetrospectively(ruleId, overrideExisting.value)
            const count = res.data.affected || 0
            notify.success(`Successfully updated ${count} past transactions`)
            return count
        } catch (e: any) {
            console.error("Failed to apply rule", e)
            notify.error("Failed to apply rule")
            return false
        }
    }



    async function fetchMatchPreview(keywords: string[], page: number = 1) {
        previewLoading.value = true
        previewPage.value = page
        try {
            const onlyUncategorized = !overrideExisting.value
            const [countRes, previewRes] = await Promise.all([
                financeApi.getMatchCount(keywords, onlyUncategorized),
                financeApi.getMatchPreview(keywords, onlyUncategorized, page, previewLimit)
            ])
            matchingCount.value = countRes.data.count
            matchingPreview.value = previewRes.data
        } catch (e: any) {
            console.error("Failed to fetch match preview", e)
        } finally {
            previewLoading.value = false
        }
    }

    async function exportRules() {
        try {
            const res = await financeApi.exportRules()
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' })
            const url = window.URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `rules_export_${new Date().toISOString().split('T')[0]}.json`
            a.click()
            window.URL.revokeObjectURL(url)
            notify.success("Rules exported successfully")
        } catch (e: any) {
            console.error("Failed to export rules", e)
            notify.error("Failed to export rules")
        }
    }

    async function importRules(file: File) {
        try {
            const reader = new FileReader()
            reader.onload = async (e) => {
                const content = e.target?.result as string
                const data = JSON.parse(content)
                await financeApi.importRules(data)
                notify.success("Rules imported successfully")
                await fetchRules()
            }
            reader.readAsText(file)
            return true
        } catch (e: any) {
            console.error("Failed to import rules", e)
            notify.error("Failed to import rules")
            return false
        }
    }

    // --- Triage Detection Actions ---

    async function fetchRuleStats() {
        try {
            const res = await financeApi.getRuleStats()
            ruleStats.value = res.data
        } catch (e: any) {
            console.error("Failed to fetch rule stats", e)
        }
    }

    async function syncTriageRules() {
        triageScanLoading.value = true
        try {
            const syncRes = await financeApi.syncTriageRules()
            const scanRes = await financeApi.scanAllTriage()
            triageScanResults.value = scanRes.data
            await Promise.all([
                fetchRuleStats(),
                useAttentionStore().fetchSummary(),
            ])
            const matched = syncRes.data?.distinct_matched_pending ?? scanRes.data?.total_matches ?? 0
            const rulesCount = syncRes.data?.rules_with_matches ?? scanRes.data?.rules_with_matches?.length ?? 0
            if (matched > 0) {
                notify.success(`Synced: ${matched} Review Hub item${matched === 1 ? '' : 's'} matched across ${rulesCount} rule${rulesCount === 1 ? '' : 's'}`)
            } else {
                notify.success('Rule sync complete — no pending Review Hub matches found')
            }
            return syncRes.data
        } catch (e: any) {
            console.error("Failed to sync triage rules", e)
            notify.error("Failed to run rule sync")
            return null
        } finally {
            triageScanLoading.value = false
        }
    }

    async function scanAllTriage() {
        triageScanLoading.value = true
        try {
            const res = await financeApi.scanAllTriage()
            triageScanResults.value = res.data
            return res.data
        } catch (e: any) {
            console.error("Failed to scan triage", e)
            notify.error("Failed to scan triage queue")
            return null
        } finally {
            triageScanLoading.value = false
        }
    }

    async function scanTriageForRule(ruleId: string) {
        triageScanLoading.value = true
        try {
            const res = await financeApi.scanTriageForRule(ruleId)
            return res.data
        } catch (e: any) {
            console.error("Failed to scan triage for rule", e)
            notify.error("Failed to scan triage for rule")
            return null
        } finally {
            triageScanLoading.value = false
        }
    }

    async function applyRuleToTriage(ruleId: string) {
        triageApplyLoading.value = true
        try {
            const res = await financeApi.applyRuleToTriage(ruleId)
            const count = res.data.affected || 0
            notify.success(`Moved ${count} transactions from triage to ledger`)
            return res.data
        } catch (e: any) {
            console.error("Failed to apply rule to triage", e)
            notify.error("Failed to apply rule to triage")
            return null
        } finally {
            triageApplyLoading.value = false
        }
    }

    async function fetchRuleAnalysis() {
        analysisLoading.value = true
        try {
            const res = await financeApi.analyzeRules()
            analysisResult.value = res.data
        } catch (e: any) {
            console.error("Failed to analyze rules", e)
        } finally {
            analysisLoading.value = false
        }
    }

    return {
        rules,
        suggestions,
        loading,
        error,
        searchQuery,
        categoryFilter,
        filteredRules,
        emptyRulesMsg,
        fetchRules,
        fetchSuggestions,
        createRule,
        updateRule,
        deleteRule,
        ignoreSuggestion,
        approveSuggestion,
        applyRuleRetrospectively,
        fetchMatchPreview,
        matchingCount,
        matchingPreview,
        previewLoading,
        overrideExisting,
        currentPage,
        totalRules,
        pageSize,
        previewPage,
        previewLimit,
        exportRules,
        importRules,
        // Triage Detection
        ruleStats,
        triageScanResults,
        triageScanLoading,
        triageApplyLoading,
        fetchRuleStats,
        syncTriageRules,
        scanAllTriage,
        scanTriageForRule,
        applyRuleToTriage,
        analysisResult,
        analysisLoading,
        fetchRuleAnalysis
    }
})
