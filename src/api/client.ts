import axios, { type AxiosInstance } from 'axios'
import { useNotificationStore } from '@/stores/notification'
import { telemetry, scrubRoutePath } from '@/services/telemetry'

declare module 'axios' {
    export interface AxiosRequestConfig {
        skipNotification?: boolean;
    }
}

// --- CONNECTION HUB ---
// All microservice URLs are defined here for easy management

// 1. Main Backend Client
const apiClient: AxiosInstance = axios.create({
    baseURL: import.meta.env.VITE_API_URL || '/api/v1',
    headers: { 'Content-Type': 'application/json' },
})

// -----------------------

// Request interceptor for API calls
const authInterceptor = async (config: any) => {
    const token = localStorage.getItem('access_token')
    if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`
    }
    return config
}

apiClient.interceptors.request.use(authInterceptor, (error) => Promise.reject(error))

// Response interceptor for API calls
apiClient.interceptors.response.use(
    (response) => {
        const method = response.config.method?.toLowerCase()
        if (['post', 'put', 'delete'].includes(method || '')) {
            // Show success for some non-GET requests if needed, 
            // but usually specific components handle success messages.
            // We'll focus on global error handling for now.
        }
        return response
    },
    async (error) => {
        const notification = useNotificationStore()

        // Track API error in anonymous client telemetry
        try {
            telemetry.enqueueEvent(
                'api_error',
                scrubRoutePath(error.config?.url || 'unknown_api'),
                undefined,
                'error',
                {
                    status: error.response?.status || 0,
                    method: error.config?.method?.toUpperCase() || 'GET',
                }
            )
        } catch {
            // Never fail caller on telemetry error
        }

        // Handle 401 Unauthorized (e.g., token expired)
        if (error.response && error.response.status === 401) {
            // Clear token, cached financial stores, and redirect to login
            localStorage.removeItem('access_token')
            Object.keys(localStorage).forEach((k) => {
                if (k.startsWith('wf_cache_')) localStorage.removeItem(k)
            })
            window.location.href = '/login'
            notification.error('Session expired. Please login again.')
        } else if (error.response) {
            // Check for skipNotification in the config
            // Axios 1.x uses error.config, but we also check error.response.config for safety
            const config = error.config || error.response.config
            if (config?.skipNotification) {
                return Promise.reject(error)
            }

            const message = error.response.data?.detail || error.response.data?.message || 'Server error occurred'
            notification.error(message)
        } else {
            notification.error('Network error or server unreachable')
        }
        return Promise.reject(error)
    }
)

export default apiClient

export interface AccountCreate {
    name: string;
    type: string;
    currency: string;
    account_mask?: string;
    balance?: number;

}

export interface AccountUpdate {
    name?: string;
    type?: string;
    currency?: string;
    account_mask?: string;
    import_config?: string;
}

export interface TransactionUpdate {
    description?: string;
    recipient?: string;
    category_id?: string;
    category?: string;
    category_type?: 'income' | 'expense' | 'investment' | 'transfer';
    amount?: number;
    date?: string;
    account_id?: string;
    is_transfer?: boolean;
    to_account_id?: string;
    linked_transaction_id?: string;
    exclude_from_reports?: boolean;
    is_emi?: boolean;
    loan_id?: string;
    expense_group_id?: string;
}

export const financeApi = {
    getAccounts: (userId?: string, includeUnverified?: boolean) => apiClient.get('/finance/accounts', { params: { user_id: userId, include_unverified: includeUnverified } }),
    getDeletedAccounts: (userId?: string) => apiClient.get('/finance/accounts/deleted', { params: { user_id: userId } }),
    restoreAccount: (id: string) => apiClient.post(`/finance/accounts/${id}/restore`),
    globalSearch: (q: string, userId?: string) => apiClient.get('/finance/search', { params: { q, user_id: userId } }),
    createAccount: (data: AccountCreate) => apiClient.post('/finance/accounts', data),
    updateAccount: (id: string, data: AccountUpdate) => apiClient.put(`/finance/accounts/${id}`, data),
    deleteAccount: (id: string) => apiClient.delete(`/finance/accounts/${id}`),
    getAccountTransactionCount: (id: string) => apiClient.get(`/finance/accounts/${id}/transaction-count`),
    overrideAccountBalance: (id: string, data: { balance: number, credit_limit?: number | null, timestamp: string, source?: string }) =>
        apiClient.put(`/finance/accounts/${id}/balance`, { ...data, account_id: id }),
    recalculateAccountBalance: (id: string) =>
        apiClient.post(`/finance/accounts/${id}/recalculate-balance`),
    getTransactions: (accountId?: string, page: number = 1, limit: number = 20, startDate?: string, endDate?: string, search?: string, category?: string, sortBy: string = 'date', sortOrder: string = 'desc', userId?: string, excludeTransfers?: boolean, excludeFromReports?: boolean, expenseGroupId?: string) =>
        apiClient.get('/finance/transactions', { params: { account_id: accountId, page, limit, start_date: startDate, end_date: endDate, search, category, sort_by: sortBy, sort_order: sortOrder, user_id: userId, exclude_transfers: excludeTransfers, exclude_from_reports: excludeFromReports, expense_group_id: expenseGroupId } }),
    getTransaction: (id: string) => apiClient.get(`/finance/transactions/${id}`),
    searchTransactions: (q: string, limit: number = 10) =>
        apiClient.get('/finance/transactions', { params: { search: q, limit, page: 1, sort_by: 'date', sort_order: 'desc' } }),
    createTransaction: (data: any) => apiClient.post('/finance/transactions', data),
    updateTransaction: (id: string, data: TransactionUpdate) => apiClient.put(`/finance/transactions/${id}`, data),
    smartCategorize: (data: { transaction_id: string, category: string, create_rule: boolean, apply_to_similar: boolean, exclude_from_reports?: boolean }) =>
        apiClient.post('/finance/transactions/smart-categorize', data),
    bulkDeleteTransactions: (ids: string[]) => apiClient.post('/finance/transactions/bulk-delete', { transaction_ids: ids }),
    getMetrics: (accountId?: string, startDate?: string, endDate?: string, userId?: string, period?: string) => apiClient.get('/finance/analytics/metrics', { params: { account_id: accountId, start_date: startDate, end_date: endDate, user_id: userId, period } }),
    getDetailedAnalytics: (accountId?: string, startDate?: string, endDate?: string, userId?: string, category?: string, period?: string) => apiClient.get('/finance/analytics/spending/detailed', { params: { account_id: accountId, start_date: startDate, end_date: endDate, user_id: userId, category, period } }),
    getRules: (params?: { skip?: number, limit?: number, category?: string, search?: string }) => apiClient.get('/finance/rules', { params }),
    getRuleSuggestions: () => apiClient.get('/finance/rules/suggestions'),
    createRule: (data: any) => apiClient.post('/finance/rules', data),
    ignoreSuggestion: (data: { pattern: string }) => apiClient.post('/finance/rules/suggestions/ignore', data),
    updateRule: (id: string, data: any) => apiClient.put(`/finance/rules/${id}`, data),
    deleteRule: (id: string, migrateTo?: string) => apiClient.delete(`/finance/rules/${id}`, { params: { migrate_to: migrateTo } }),
    analyzeRules: () => apiClient.get<any>('/finance/rules/analysis'),
    applyRuleRetrospectively: (id: string, override: boolean = false) => apiClient.post(`/finance/transactions/rules/${id}/apply-retrospective`, null, { params: { override } }),
    getMatchCount: (keywords: string[], onlyUncategorized: boolean = true) => apiClient.post('/finance/transactions/match-count', { keywords, only_uncategorized: onlyUncategorized }),
    getMatchPreview: (keywords: string[], onlyUncategorized: boolean = true, page: number = 1, limit: number = 5) => apiClient.post('/finance/transactions/match-preview', { keywords, only_uncategorized: onlyUncategorized }, { params: { page, limit } }),
    importRules: (data: any[]) => apiClient.post('/finance/rules/import', data),
    exportRules: () => apiClient.get<any[]>('/finance/rules/export'),

    // Triage Detection
    syncTriageRules: () => apiClient.post('/triage-rules/sync'),
    scanTriageForRule: (id: string) => apiClient.post(`/finance/rules/${id}/scan-triage`),
    applyRuleToTriage: (id: string) => apiClient.post(`/finance/rules/${id}/apply-triage`),
    scanAllTriage: () => apiClient.post('/finance/rules/scan-all-triage'),
    getRuleStats: () => apiClient.get('/finance/rules/stats'),

    getCategories: (tree: boolean = false) => apiClient.get('/finance/categories', { params: { tree } }),
    createCategory: (data: any) => apiClient.post('/finance/categories', data),
    updateCategory: (id: string, data: any) => apiClient.put(`/finance/categories/${id}`, data),
    deleteCategory: (id: string) => apiClient.delete(`/finance/categories/${id}`),
    getCategoryUsage: (id: string) => apiClient.get(`/finance/categories/${id}/usage`),
    importCategories: (data: any[]) => apiClient.post('/finance/categories/import', data),
    exportCategories: () => apiClient.get<any[]>('/finance/categories/export'),

    getExpenseGroups: (userId?: string) => apiClient.get('/finance/expense-groups', { params: { user_id: userId } }),
    createExpenseGroup: (data: any) => apiClient.post('/finance/expense-groups', data),
    updateExpenseGroup: (id: string, data: any) => apiClient.put(`/finance/expense-groups/${id}`, data),
    deleteExpenseGroup: (id: string) => apiClient.delete(`/finance/expense-groups/${id}`),
    linkExpenseGroupTransactions: (groupId: string, transactionIds: string[]) => apiClient.post(`/finance/expense-groups/${groupId}/transactions`, { transaction_ids: transactionIds }),

    getBudgets: (year?: number, month?: number, userId?: string) => apiClient.get('/finance/budgets', { params: { year, month, user_id: userId } }),
    getBudgetOverview: (year?: number, month?: number, userId?: string) => apiClient.get('/finance/budgets/overview', { params: { year, month, user_id: userId } }),
    getBudgetsInsights: (year?: number, month?: number, userId?: string, forceRefresh?: boolean) => apiClient.get('/finance/budgets/insights', { params: { year, month, user_id: userId, force_refresh: forceRefresh } }),
    setBudget: (data: any) => apiClient.post('/finance/budgets', data),
    deleteBudget: (id: string) => apiClient.delete(`/finance/budgets/${id}`),
    getBudgetRecommendation: (category: string, forceRefresh: boolean = false) => 
        apiClient.get(`/finance/budgets/recommendation/${encodeURIComponent(category)}`, { params: { force_refresh: forceRefresh } }),
    getVendorStats: (vendorName: string, skip: number = 0, limit: number = 10) => apiClient.get('/finance/transactions/stats/vendor', { params: { vendor_name: vendorName, skip, limit } }),

    // Recurring Transactions
    getRecurringTransactions: (userId?: string) => apiClient.get('/finance/recurring', { params: { user_id: userId } }),
    createRecurringTransaction: (data: any) => apiClient.post('/finance/recurring', data),
    updateRecurring: (id: string, data: any) => apiClient.put(`/finance/recurring/${id}`, data),
    deleteRecurring: (id: string) => apiClient.delete(`/finance/recurring/${id}`),
    processRecurring: () => apiClient.post('/finance/recurring/process'),
    getForecast: (accountId?: string, days: number = 30, userId?: string) =>
        apiClient.get('/finance/analytics/forecast', { params: { account_id: accountId, days, user_id: userId } }),
    getNetWorthTimeline: (days: number = 30, userId?: string) =>
        apiClient.get('/finance/analytics/net-worth-timeline', { params: { days, user_id: userId } }),
    getSpendingTrend: (userId?: string) =>
        apiClient.get('/finance/analytics/spending-trend', { params: { user_id: userId } }),
    getSpendingForecast: (startDate?: string, endDate?: string, userId?: string) =>
        apiClient.get('/finance/analytics/spending-forecast', { params: { start_date: startDate, end_date: endDate, user_id: userId } }),
    getBudgetHistory: (months: number = 6, userId?: string, accountId?: string) =>
        apiClient.get('/finance/analytics/budget-history', { params: { months, user_id: userId, account_id: accountId } }),
    getHeatmapData: (
        startDate?: string,
        endDate?: string,
        userId?: string,
        filters?: {
            period?: string
            categoryIds?: string[]
            accountId?: string
            expenseGroupId?: string
            minAmount?: number
            maxAmount?: number
            search?: string
        }
    ) =>
        apiClient.get('/finance/analytics/heatmap', {
            params: {
                start_date: startDate || undefined,
                end_date: endDate || undefined,
                user_id: userId || undefined,
                period: filters?.period || undefined,
                category_ids: filters?.categoryIds?.length ? filters.categoryIds.join(',') : undefined,
                account_id: filters?.accountId || undefined,
                expense_group_id: filters?.expenseGroupId || undefined,
                min_amount: filters?.minAmount ?? undefined,
                max_amount: filters?.maxAmount ?? undefined,
                search: filters?.search?.trim() || undefined,
            }
        }),
    getMerchantBreakdown: (category?: string, startDate?: string, endDate?: string, userId?: string) =>
        apiClient.get('/finance/analytics/merchant-breakdown', { params: { category, start_date: startDate, end_date: endDate, user_id: userId } }),
    getFamilyWealth: () => apiClient.get('/finance/analytics/family-wealth'),
    getRecurringSuggestions: () => apiClient.get('/finance/recurring/suggestions'),
    ignoreRecurringSuggestion: (pattern: string) => apiClient.post('/finance/recurring/suggestions/ignore', { pattern }),

    // Document Vault
    uploadDocument: (formData: FormData) => apiClient.post('/finance/vault/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    uploadVersion: (id: string, formData: FormData) => apiClient.post(`/finance/vault/${id}/version`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    createFolder: (formData: FormData) => apiClient.post('/finance/vault/folders', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getDocuments: (params?: { transaction_id?: string, parent_id?: string, file_type?: string, search?: string, skip?: number, limit?: number }) =>
        apiClient.get('/finance/vault', { params }),
    updateDocument: (id: string, formData: FormData) => apiClient.put(`/finance/vault/${id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    listVersions: (id: string) => apiClient.get(`/finance/vault/${id}/versions`),
    deleteDocument: (id: string) => apiClient.delete(`/finance/vault/${id}`),
    batchDeleteDocuments: (ids: string[]) => apiClient.post('/finance/vault/batch-delete', { document_ids: ids }),
    linkDocToTransaction: (docId: string, transactionId: string | null) =>
        apiClient.patch(`/finance/vault/${docId}/link-transaction`, { transaction_id: transactionId }),
    getDocument: (id: string) => apiClient.get(`/finance/vault/${id}`),
    issueTicket: () => apiClient.post<{ ticket: string; expires_in: number }>('/auth/ticket'),

    getDocumentDownloadUrl: (id: string, ticket?: string, version?: number) => {
        let url = `${apiClient.defaults.baseURL}/finance/vault/${id}/download`
        const params = new URLSearchParams()
        if (ticket) params.append('ticket', ticket)
        if (version) params.append('version', String(version))
        const q = params.toString()
        return q ? `${url}?${q}` : url
    },
    getDocumentViewUrl: (id: string, ticket?: string, version?: number) => {
        let url = `${apiClient.defaults.baseURL}/finance/vault/${id}/view`
        const params = new URLSearchParams()
        if (ticket) params.append('ticket', ticket)
        if (version) params.append('version', String(version))
        const q = params.toString()
        return q ? `${url}?${q}` : url
    },
    getDocumentThumbnailUrl: (id: string, ticket?: string, version?: number) => {
        let url = `${apiClient.defaults.baseURL}/finance/vault/${id}/thumbnail`
        const params = new URLSearchParams()
        if (ticket) params.append('ticket', ticket)
        if (version) params.append('version', String(version))
        const q = params.toString()
        return q ? `${url}?${q}` : url
    },
    getDocumentBlob: (id: string, version?: number) => {
        let url = `/finance/vault/${id}/view`
        if (version) url += `?version=${version}`
        return apiClient.get(url, { responseType: 'blob', skipNotification: true })
    },
    getDocumentThumbnailBlob: (id: string, version?: number) => {
        let url = `/finance/vault/${id}/thumbnail`
        if (version) url += `?version=${version}`
        return apiClient.get(url, { responseType: 'blob', skipNotification: true })
    },

    // Ingestion
    analyzeCsv: (formData: FormData) => apiClient.post('/ingestion/csv/analyze', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    parseCsv: (formData: FormData) => apiClient.post('/ingestion/csv/parse', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    importCsv: (data: any) => apiClient.post('/ingestion/csv/import', data),

    // Email Automations
    getEmailConfigs: () => apiClient.get('/ingestion/email/configs'),
    createEmailConfig: (data: any) => apiClient.post('/ingestion/email/configs', data),
    deleteEmailConfig: (id: string) => apiClient.delete(`/ingestion/email/configs/${id}`),
    updateEmailConfig: (id: string, data: any) => apiClient.put(`/ingestion/email/configs/${id}`, data),
    getEmailSyncLogs: (id: string) => apiClient.get(`/ingestion/email/configs/${id}/logs`),
    syncEmailConfig: (id: string) => apiClient.post(`/ingestion/email/sync/${id}`),
    getEmailSyncItemLogs: (logId: string) => apiClient.get(`/ingestion/email/logs/${logId}/items`),

    // Tenants / Management
    getTenants: () => apiClient.get('/auth/tenants'),
    updateTenant: (id: string, data: any) => apiClient.put(`/auth/tenants/${id}`, data),
    logoutAll: () => apiClient.post('/auth/logout-all'),

    // Triage
    getTriage: (params?: { limit?: number, skip?: number, sort_by?: string, sort_order?: string }) => apiClient.get('/ingestion/triage', { params }),
    approveTriage: (id: string, data: { category?: string, is_transfer?: boolean, to_account_id?: string, create_rule?: boolean, exclude_from_reports?: boolean }) => apiClient.post(`/ingestion/triage/${id}/approve`, data),
    rejectTriage: (id: string, createIgnoreRule: boolean = false) => apiClient.delete(`/ingestion/triage/${id}`, { params: { create_ignore_rule: createIgnoreRule } }),
    bulkRejectTriage: (ids: string[], createIgnoreRules: boolean = false) => apiClient.post('/ingestion/triage/bulk-reject', { pending_ids: ids, create_ignore_rules: createIgnoreRules }),
    getEmailLogs: (params?: { limit?: number, skip?: number, config_id?: string }) => apiClient.get('/ingestion/email/logs', { params }),
    getIngestionActivity: (params?: {
        start_date?: string,
        end_date?: string,
        source?: string,
        outcome?: string,
        user_id?: string,
        device_id?: string,
        config_id?: string,
        account_id?: string,
        search?: string,
        skip?: number,
        limit?: number
    }) => apiClient.get('/ingestion/activity', { params }),
    getIgnoreRules: () => apiClient.get('/ingestion/ignore-rules'),
    createIgnoreRule: (data: { source?: string, sender?: string | null, subject?: string | null, pattern?: string | null }) =>
        apiClient.post('/ingestion/ignore-rules', data),
    deleteIgnoreRule: (id: string) => apiClient.delete(`/ingestion/ignore-rules/${id}`),
    bulkDeleteIgnoreRules: (data: { rule_ids?: string[], rule_kind?: string, clear_all?: boolean }) =>
        apiClient.post('/ingestion/ignore-rules/bulk-delete', data),
    previewAnonymizedAlert: (data: { raw_content: string, sender_or_header?: string, source_type?: string }) =>
        apiClient.post('/ingestion/anonymize-preview', data),
    reportUnrecognizedAlert: (data: { source_type?: string, sender_or_header?: string, raw_or_anonymized_content: string, user_consented: boolean }) =>
        apiClient.post('/ingestion/report-unrecognized', data),

    // User Management
    getMe: () => apiClient.get<any>('/auth/me'),
    getUsers: () => apiClient.get<any[]>('/auth/users'),
    createUser: (data: any) => apiClient.post('/auth/users', data),
    updateUser: (id: string, data: any) => apiClient.put(`/auth/users/${id}`, data),

    // Mutual Funds
    searchFunds: (query?: string, category?: string, amc?: string, limit: number = 20, offset: number = 0, sortBy: string = 'relevance') =>
        apiClient.get('/finance/mutual-funds/search', { params: { q: query, category, amc, limit, offset, sort_by: sortBy } }),

    getMarketIndices: (period: string = '1d') => apiClient.get('/finance/mutual-funds/indices', { params: { period } }),
    getPortfolio: (userId?: string) => apiClient.get('/finance/mutual-funds/portfolio', { params: { user_id: userId } }),
    getMutualFundSyncStatus: () => apiClient.get('/finance/mutual-funds/sync/status'),
    triggerMutualFundSync: () => apiClient.post('/finance/mutual-funds/sync/refresh'),
    getMutualFundPortfolioInsights: (userId?: string, forceRefresh: boolean = false) => 
        apiClient.post('/finance/mutual-funds/portfolio/insights', {}, { params: { user_id: userId, force_refresh: forceRefresh } }),
    getHoldingInsights: (id: string, forceRefresh: boolean = false) => 
        apiClient.get(`/finance/mutual-funds/holdings/${id}/insights`, { params: { force_refresh: forceRefresh } }),
    getHoldingDetails: (id: string) => apiClient.get(`/finance/mutual-funds/holdings/${id}`),
    getSchemeDetails: (schemeCode: string) => apiClient.get(`/finance/mutual-funds/schemes/${schemeCode}/details`),
    getSchemeInfo: (schemeCode: string) => apiClient.get(`/finance/mutual-funds/schemes/${schemeCode}/info`),
    updateHolding: (id: string, data: any) => apiClient.patch(`/finance/mutual-funds/holdings/${id}`, data),
    getAnalytics: (userId?: string) => apiClient.get('/finance/mutual-funds/analytics', { params: { user_id: userId } }),
    getPerformanceTimeline: (period: string = '1y', granularity: string = '1w', userId?: string, schemeCode?: string, holdingId?: string) =>
        apiClient.get('/finance/mutual-funds/analytics/performance-timeline', { params: { period, granularity, user_id: userId, scheme_code: schemeCode, holding_id: holdingId } }),
    deleteCacheTimeline: () => apiClient.delete('/finance/mutual-funds/analytics/cache'),
    cleanupDuplicateOrders: () => apiClient.post('/finance/mutual-funds/cleanup-duplicates'),
    recalculateHoldings: () => apiClient.post('/finance/mutual-funds/recalculate-holdings'),
    createFundTransaction: (data: any) => apiClient.post('/finance/mutual-funds/transaction', data),
    editFundTransaction: (id: string, data: any) => apiClient.put(`/finance/mutual-funds/transactions/${id}`, data),
    bulkDeleteFundTransactions: (ids: string[]) => apiClient.post('/finance/mutual-funds/transactions/bulk-delete', { transaction_ids: ids }),
    delete: (url: string) => apiClient.delete(url), // Generic delete helper or specific method
    deleteHolding: (id: string) => apiClient.delete(`/finance/mutual-funds/holdings/${id}`),
    
    // Benchmark Rules
    getBenchmarkRules: () => apiClient.get('/finance/mutual-funds/benchmarks/rules'),
    saveBenchmarkRule: (data: any, ruleId?: string) => 
        apiClient.post('/finance/mutual-funds/benchmarks/rules', data, { params: { rule_id: ruleId } }),
    deleteBenchmarkRule: (id: string) => apiClient.delete(`/finance/mutual-funds/benchmarks/rules/${id}`),
    syncBenchmarks: () => apiClient.post('/finance/mutual-funds/benchmarks/rules/sync'),
    importCAS: (formData: FormData) => apiClient.post('/finance/mutual-funds/import-cas', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    importCASEmail: (formData: FormData) => apiClient.post('/finance/mutual-funds/import-cas-email', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    previewCAS: (formData: FormData) => apiClient.post('/finance/mutual-funds/preview-cas-pdf', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    previewCASEmail: (formData: FormData) => apiClient.post('/finance/mutual-funds/preview-cas-email', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    confirmImport: (transactions: any[], userId?: string) => apiClient.post('/finance/mutual-funds/confirm-import', transactions, {
        params: { user_id: userId }
    }),
    getNav: (schemeCode: string) => apiClient.get(`/finance/mutual-funds/${schemeCode}/nav`),
    getMFTaxOptimization: (userId?: string) =>
        apiClient.get('/finance/mutual-funds/intelligence/tax-optimization', { params: { user_id: userId } }),
    getMFPortfolioOverlap: (userId?: string) =>
        apiClient.get('/finance/mutual-funds/intelligence/overlap', { params: { user_id: userId } }),
    getMFSectorHeatmap: (userId?: string) =>
        apiClient.get('/finance/mutual-funds/intelligence/sector-heatmap', { params: { user_id: userId } }),
    getMFSipIntelligence: (userId?: string) =>
        apiClient.get('/finance/mutual-funds/intelligence/sip', { params: { user_id: userId } }),
    updateMFSip: (sipId: string, payload: any) =>
        apiClient.patch(`/finance/mutual-funds/intelligence/sip/${sipId}`, payload),
    deleteMFSip: (sipId: string) =>
        apiClient.delete(`/finance/mutual-funds/intelligence/sip/${sipId}`),
    getMFPeerComparison: (userId?: string) =>
        apiClient.get('/finance/mutual-funds/intelligence/peer-comparison', { params: { user_id: userId } }),

    getLoans: (userId?: string) => apiClient.get('/finance/loans', { params: { user_id: userId } }),
    getLoanDetails: (id: string) => apiClient.get(`/finance/loans/${id}`),
    getLoanInsights: (id: string) => apiClient.post(`/finance/loans/${id}/insights`, {}),
    getPortfolioInsights: (userId?: string) => apiClient.post('/finance/loans/portfolio/insights', {}, { params: { user_id: userId } }),
    createLoan: (data: any) => apiClient.post('/finance/loans', data),
    updateLoan: (id: string, data: any) => apiClient.put(`/finance/loans/${id}`, data),
    recordLoanRepayment: (loanId: string, data: any) => apiClient.post(`/finance/loans/${loanId}/repayment`, data),
    simulateLoanPrepayment: (loanId: string, data: { extra_monthly_payment: number, one_time_prepayment: number }) => 
        apiClient.post(`/finance/loans/${loanId}/simulate`, data),

    // Merchant Aliases
    getAliases: () => apiClient.get('/ingestion/aliases'),
    createAlias: (data: any) => apiClient.post('/ingestion/aliases', data),
    updateAlias: (id: string, data: any) => apiClient.put(`/ingestion/aliases/${id}`, data),
    deleteAlias: (id: string) => apiClient.delete(`/ingestion/aliases/${id}`),
    previewAliasImpact: (pattern: string) => apiClient.post('/ingestion/aliases/preview', { pattern }),

    // Investment Goals
    getInvestmentGoals: (userId?: string) => apiClient.get('/finance/investment-goals', { params: { user_id: userId } }),
    createInvestmentGoal: (data: any) => apiClient.post('/finance/investment-goals', data),
    updateInvestmentGoal: (id: string, data: any) => apiClient.put(`/finance/investment-goals/${id}`, data),
    deleteInvestmentGoal: (id: string) => apiClient.delete(`/finance/investment-goals/${id}`),
    linkHoldingToGoal: (goalId: string, holdingId: string) => apiClient.post(`/finance/investment-goals/${goalId}/holdings/${holdingId}`),
    unlinkHoldingFromGoal: (goalId: string, holdingId: string) => apiClient.delete(`/finance/investment-goals/${goalId}/holdings/${holdingId}`),
    addGoalAsset: (goalId: string, data: any) => apiClient.post(`/finance/investment-goals/${goalId}/assets`, data),
    removeGoalAsset: (assetId: string) => apiClient.delete(`/finance/investment-goals/assets/${assetId}`),
    payCreditCardBill: (id: string, data: { source_account_id: string, amount: number, date: string, description?: string }) => 
        apiClient.post(`/finance/accounts/${id}/pay-bill`, data),
    getCreditIntelligence: (userId?: string) => apiClient.get('/finance/analytics/credit-intelligence', { params: { user_id: userId } }),

    // Dedicated Credit Cards
    getCreditCards: (userId?: string) => apiClient.get('/finance/credit-cards', { params: { user_id: userId } }),
    getCreditCard: (id: string) => apiClient.get(`/finance/credit-cards/${id}`),
    createCreditCard: (data: any) => apiClient.post('/finance/credit-cards', data),
    updateCreditCard: (id: string, data: any) => apiClient.put(`/finance/credit-cards/${id}`, data),
    deleteCreditCard: (id: string) => apiClient.delete(`/finance/credit-cards/${id}`),
    getCreditCardCycleTransactions: (id: string, params?: { cycle?: string, start_date?: string, end_date?: string, limit?: number, offset?: number }) => 
        apiClient.get(`/finance/credit-cards/${id}/cycle-transactions`, { params }),
    payCardBill: (id: string, data: { source_account_id: string, amount: number, date: string, description?: string }) => 
        apiClient.post(`/finance/credit-cards/${id}/pay-bill`, data),
    getCreditCardPaymentCandidates: (id: string, params?: { amount?: number, window_days?: number }) =>
        apiClient.get(`/finance/credit-cards/${id}/payment-candidates`, { params }),
    markCreditCardPaid: (id: string, data: {
        mode: 'NEW_TRANSFER' | 'LINK_EXISTING' | 'NO_SOURCE_ACCOUNT',
        amount: number,
        date: string,
        source_account_id?: string | null,
        existing_transaction_id?: string | null,
        description?: string,
        force_duplicate?: boolean,
    }) => apiClient.post(`/finance/credit-cards/${id}/mark-paid`, data),

    // Fixed & Recurring Deposits
    getFixedDeposits: (userId?: string) => apiClient.get('/finance/fixed-deposits', { params: { user_id: userId } }),
    getFixedDeposit: (id: string) => apiClient.get(`/finance/fixed-deposits/${id}`),
    createFixedDeposit: (data: any) => apiClient.post('/finance/fixed-deposits', data),
    updateFixedDeposit: (id: string, data: any) => apiClient.put(`/finance/fixed-deposits/${id}`, data),
    deleteFixedDeposit: (id: string) => apiClient.delete(`/finance/fixed-deposits/${id}`),

    // Provident Funds & Retirement (EPF, PPF, NPS)
    getProvidentFunds: (userId?: string) => apiClient.get('/finance/provident-funds', { params: { user_id: userId } }),
    getProvidentFund: (id: string) => apiClient.get(`/finance/provident-funds/${id}`),
    createProvidentFund: (data: any) => apiClient.post('/finance/provident-funds', data),
    updateProvidentFund: (id: string, data: any) => apiClient.put(`/finance/provident-funds/${id}`, data),
    deleteProvidentFund: (id: string) => apiClient.delete(`/finance/provident-funds/${id}`),

    // Cross-Account Transfers & Pairing Hub
    getTransferCandidates: (lookbackDays: number = 90) => apiClient.get('/finance/transfers/candidates', { params: { lookback_days: lookbackDays } }),
    scanTransfers: (lookbackDays: number = 90) => apiClient.post('/finance/transfers/scan', null, { params: { lookback_days: lookbackDays } }),
    pairTransfer: (data: { source_txn_id: string, target_txn_id: string, notes?: string }) => apiClient.post('/finance/transfers/pair', data),
    batchPairTransfers: (pairs: Array<{ source_txn_id: string, target_txn_id: string }>) => apiClient.post('/finance/transfers/batch-pair', { pairs }),
    unpairTransfer: (txnId: string) => apiClient.post(`/finance/transfers/unpair/${txnId}`),
    createTransferCounterpart: (data: { source_txn_id: string, to_account_id: string, credited_amount?: number }) => apiClient.post('/finance/transfers/create-counterpart', data),
    ignoreTransferCandidate: (data: { source_txn_id: string, target_txn_id?: string, reason?: string }) => apiClient.post('/finance/transfers/ignore', data),
    getTransferHistory: (params?: { limit?: number, offset?: number }) => apiClient.get('/finance/transfers/history', { params }),

    getStatements: (params?: { skip?: number, limit?: number, search?: string, status?: string, statement_type?: string, is_attended?: boolean }) => apiClient.get('/finance/statements', { params }),
    getStatement: (id: string) => apiClient.get(`/finance/statements/${id}`),
    getStatementTransactions: (id: string, params?: { skip?: number, limit?: number, search?: string }) => apiClient.get(`/finance/statements/${id}/transactions`, { params }),
    uploadStatement: (formData: FormData) => apiClient.post('/finance/statements/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    deleteStatement: (id: string, params?: { delete_vault_file?: boolean, create_ignore_rule?: boolean }) => apiClient.delete(`/finance/statements/${id}`, { params }),
    bulkDeleteStatements: (data: { statement_ids: string[], delete_vault_file?: boolean, create_ignore_rules?: boolean }) => apiClient.post('/finance/statements/bulk-delete', data),
    ignoreStatement: (id: string, data: { match_type: 'sender' | 'subject' | 'pattern', value?: string, delete_matching?: boolean, delete_vault_file?: boolean }) => apiClient.post(`/finance/statements/${id}/ignore`, data),
    updateStatement: (id: string, data: { account_id?: string | null, filename?: string, statement_type?: string }) => apiClient.patch(`/finance/statements/${id}`, data),
    syncStatements: (sinceDate?: string) => apiClient.post('/finance/statements/sync', null, { params: { since_date: sinceDate } }),
    reconcileStatement: (id: string) => apiClient.post(`/finance/statements/${id}/reconcile`),
    reprocessStatement: (id: string, password?: string) => apiClient.post(`/finance/statements/${id}/reprocess`, password ? { password } : {}),
    getZkKeyBundle: () => apiClient.get('/auth/zk/key-bundle'),
    saveZkKeyBundle: (data: { kdf_salt: string, kdf_iterations: number, wrapped_dek: string, key_version?: number }) => apiClient.post('/auth/zk/key-bundle', data),
    lockTenantVault: () => apiClient.post('/auth/lock-vault'),
    ingestStatementTransaction: (id: string, category?: string) => apiClient.post(`/finance/statements/transactions/${id}/ingest`, null, { params: { category } }),
    bulkIngestStatementTransactions: (data: { items: { transaction_id: string, category: string | null, create_rule: boolean, exclude_from_reports: boolean }[], account_id?: string }) => apiClient.post('/finance/statements/transactions/bulk-ingest', data),
    reconcileCasStatement: (statementId: string, transactionIds: string[], userId?: string) => apiClient.post(`/finance/statements/${statementId}/reconcile-cas`, { transaction_ids: transactionIds, user_id: userId }),
    markStatementAttended: (id: string, is_attended: boolean) => apiClient.patch(`/finance/statements/${id}/attend`, { is_attended }),
    updateStatementRetention: (id: string, keep_pdf: boolean) => apiClient.patch(`/finance/statements/${id}/retention`, { keep_pdf }),
    getVaultStorageUsage: () => apiClient.get('/finance/vault/storage-usage'),
    getAttentionSummary: (userId?: string) => apiClient.get('/finance/statements/attention-summary', { params: { user_id: userId } }),
}

export const mobileApi = {
    getDevices: () => apiClient.get('/mobile/devices'),
    toggleApproval: (id: string, is_approved: boolean) => apiClient.patch(`/mobile/devices/${id}/approve`, { is_approved }),
    toggleEnabled: (id: string, is_enabled: boolean) => apiClient.patch(`/mobile/devices/${id}/enable`, null, { params: { enabled: is_enabled } }),
    toggleIgnored: (id: string, is_ignored: boolean) => apiClient.patch(`/mobile/devices/${id}/ignore`, null, { params: { ignored: is_ignored } }),
    assignUser: (id: string, userId: string | null) => apiClient.patch(`/mobile/devices/${id}/assign`, { user_id: userId }),
    updateDevice: (id: string, data: { device_name?: string, is_enabled?: boolean, is_ignored?: boolean, user_id?: string | null }) =>
        apiClient.patch(`/mobile/devices/${id}`, data),
    testNotification: (id: string) => apiClient.post(`/mobile/devices/${id}/test-notification`),
    deleteDevice: (id: string) => apiClient.delete(`/mobile/devices/${id}`),
    getAlerts: () => apiClient.get<any[]>('/mobile/alerts'),
}

export interface BrandLogo {
    id: string;
    slug: string;
    brand_name: string;
    category: string;
    regex_pattern: string;
    priority: number;
    filename: string;
    mime_type: string;
    accent_color: string;
    is_active: boolean;
    logo_url: string;
}

export function resolveBrandLogoUrl(logoUrl?: string): string {
    if (!logoUrl) return ''
    if (logoUrl.startsWith('http://') || logoUrl.startsWith('https://')) return logoUrl
    const baseURL = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '')
    const cleanPath = logoUrl.startsWith('/') ? logoUrl : `/${logoUrl}`
    if (cleanPath.startsWith('/api/v1/')) {
        return `${baseURL}${cleanPath.replace('/api/v1', '')}`
    }
    return `${baseURL}${cleanPath}`
}

export const brandsApi = {
    getCatalog: () => apiClient.get<{ total: number; brands: BrandLogo[] }>('/brands/catalog'),
}
