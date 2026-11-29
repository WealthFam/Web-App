<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import {
  ShieldCheck,
  FolderPlus,
  Upload,
  Home,
  ChevronRight,
  Search,
  X,
  FolderOpen,
  LayoutGrid,
  List,
  FileText,
  Folder,
  Receipt,
  Scale,
  Fingerprint,
  Clock,
  Users,
  Link2,
  Download,
  Trash2,
  ArrowLeft,
  Eye,
  FileSpreadsheet,
  FileImage,
  FileCode,
  FileArchive,
  Presentation,
  Music,
  FileVideo,
  HardDrive,
  AlertTriangle
} from 'lucide-vue-next'
import { financeApi } from '@/api/client'
import MainLayout from '@/layouts/MainLayout.vue'
import { useConfirmStore } from '@/stores/confirm'
import { useNotificationStore } from '@/stores/notification'
import WfButton from '@/components/ui/WfButton.vue'
import WfCard from '@/components/ui/WfCard.vue'
import WfSelect from '@/components/ui/WfSelect.vue'
import WfPagination from '@/components/ui/WfPagination.vue'
import VaultItemCard from '@/components/vault/VaultItemCard.vue'
import UploadDocModal from '@/components/vault/UploadDocModal.vue'
import CreateFolderModal from '@/components/vault/CreateFolderModal.vue'
import FilePreviewModal from './vault/FilePreviewModal.vue'

const notification = useNotificationStore()
const confirmDialog = useConfirmStore()

// Navigation & State
const currentFolderId = ref<string | null>(null)
const currentPathName = ref('Vault')
const breadcrumbs = ref<{ id: string; name: string }[]>([])
const items = ref<any[]>([])
const loading = ref(false)
const search = ref('')
const filterType = ref('ALL')
const sortBy = ref<'newest' | 'oldest' | 'name_asc' | 'name_desc'>('newest')
const viewMode = ref<'grid' | 'list'>('grid')

// Pagination
const currentPage = ref(1)
const pageSize = ref(24)
const pageSizeOptions = [12, 24, 48, 96]

// Modals
const showUploadModal = ref(false)
const showFolderModal = ref(false)
const submitting = ref(false)
const folderName = ref('')
const uploadForm = ref({ file_type: 'OTHER', is_shared: true })

const showPreviewModal = ref(false)
const selectedDoc = ref<any>(null)
const isPreviewEdit = ref(false)

const filterCategories = [
  { label: 'All Items', value: 'ALL' },
  { label: 'Bills', value: 'BILL' },
  { label: 'Invoices', value: 'INVOICE' },
  { label: 'Policies', value: 'POLICY' },
  { label: 'Tax Docs', value: 'TAX' },
  { label: 'Identity', value: 'IDENTITY' }
]

const filterCategoriesItems = filterCategories.map(c => ({ title: c.label, value: c.value }))
const sortOptions = [
  { title: 'Sort: Newest', value: 'newest' },
  { title: 'Sort: Oldest', value: 'oldest' },
  { title: 'Sort: A-Z', value: 'name_asc' },
  { title: 'Sort: Z-A', value: 'name_desc' }
]

// Stats Computation
const totalDocsCount = computed(() => items.value.filter(i => !i.is_folder).length)
const totalFoldersCount = computed(() => items.value.filter(i => i.is_folder).length)
const linkedDocsCount = computed(() => items.value.filter(i => !i.is_folder && (i.transaction_id || i.transaction)).length)
const sharedDocsCount = computed(() => items.value.filter(i => !i.is_folder && i.is_shared).length)

// Per-user Storage Quota (200 MB limit, 80% / 160 MB warning)
const storageUsage = ref<{
  used_bytes: number
  quota_bytes: number
  used_mb: number
  quota_mb: number
  percent_used: number
  is_exceeded: boolean
} | null>(null)

async function fetchStorageUsage() {
  try {
    const res = await financeApi.getVaultStorageUsage()
    storageUsage.value = res.data
  } catch {
    // Non-blocking storage meter
  }
}

function handleVaultRefresh() {
  fetchItems()
  fetchStorageUsage()
}

// Fetching
async function fetchItems() {
  loading.value = true
  const params: any = {
    parent_id: currentFolderId.value || 'ROOT',
    limit: 500
  }
  if (search.value) params.search = search.value
  if (filterType.value !== 'ALL') params.file_type = filterType.value

  try {
    const res = await financeApi.getDocuments(params)
    items.value = res.data.data || []

    if (showPreviewModal.value && selectedDoc.value) {
      const fresh = items.value.find(i => i.id === selectedDoc.value.id)
      if (fresh) selectedDoc.value = fresh
    }
  } catch (error) {
    notification.error('Failed to load vault items')
  } finally {
    loading.value = false
  }
}

// Sorting and Filtering
const sortedItems = computed(() => {
  const list = [...items.value]
  // Always group folders first
  list.sort((a, b) => {
    if (a.is_folder && !b.is_folder) return -1
    if (!a.is_folder && b.is_folder) return 1

    if (sortBy.value === 'newest') {
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    }
    if (sortBy.value === 'oldest') {
      return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
    }
    if (sortBy.value === 'name_asc') {
      return (a.filename || '').localeCompare(b.filename || '')
    }
    if (sortBy.value === 'name_desc') {
      return (b.filename || '').localeCompare(a.filename || '')
    }
    return 0
  })
  return list
})

// Pagination

const paginatedItems = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return sortedItems.value.slice(start, start + pageSize.value)
})

// Multi-selection State
const selectedIds = ref<Set<string>>(new Set())
const tableImgErrors = ref<Set<string>>(new Set())

const isAllPageSelected = computed(() => {
  if (paginatedItems.value.length === 0) return false
  return paginatedItems.value.every(item => selectedIds.value.has(item.id))
})

function toggleSelect(id: string) {
  const next = new Set(selectedIds.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  selectedIds.value = next
}

function toggleSelectAllPage() {
  const next = new Set(selectedIds.value)
  if (isAllPageSelected.value) {
    paginatedItems.value.forEach(item => next.delete(item.id))
  } else {
    paginatedItems.value.forEach(item => next.add(item.id))
  }
  selectedIds.value = next
}

function selectAllItems() {
  selectedIds.value = new Set(sortedItems.value.map(i => i.id))
}

function clearSelection() {
  selectedIds.value = new Set()
}

async function deleteSelected() {
  const count = selectedIds.value.size
  if (count === 0) return

  const isConfirmed = await confirmDialog.prompt(
    `Are you sure you want to permanently delete ${count} selected item${count === 1 ? '' : 's'} and any contents?`,
    'Confirm Batch Delete',
    'Delete All',
    'Cancel'
  )
  if (!isConfirmed) return

  try {
    const ids = Array.from(selectedIds.value)
    await financeApi.batchDeleteDocuments(ids)
    notification.success(`Successfully deleted ${count} item${count === 1 ? '' : 's'}`)
    selectedIds.value = new Set()
    fetchItems()
    fetchStorageUsage()
  } catch (e) {
    try {
      const ids = Array.from(selectedIds.value)
      await Promise.allSettled(ids.map(id => financeApi.deleteDocument(id)))
      notification.success(`Deleted ${count} item${count === 1 ? '' : 's'}`)
      selectedIds.value = new Set()
      fetchItems()
      fetchStorageUsage()
    } catch {
      notification.error('Failed to delete selected items')
    }
  }
}

function canHaveThumbnail(item: any) {
  if (item.is_folder || item.file_missing || tableImgErrors.value.has(item.id)) return false
  if (item.thumbnail_path) return true
  const filename = (item.filename || '').toLowerCase()
  const mt = (item.mime_type || '').toLowerCase()
  return mt.startsWith('image/') || mt === 'application/pdf' || /\.(jpe?g|png|gif|webp|svg|pdf)$/i.test(filename)
}

const tableThumbnails = ref<Map<string, string>>(new Map())

async function loadTableThumbnail(item: any) {
  if (!canHaveThumbnail(item) || tableThumbnails.value.has(item.id)) return
  try {
    const res = await financeApi.getDocumentThumbnailBlob(item.id)
    if (res.status === 204 || !res.data || res.data.size === 0) {
      tableImgErrors.value.add(item.id)
      return
    }
    const url = URL.createObjectURL(res.data)
    tableThumbnails.value.set(item.id, url)
  } catch {
    tableImgErrors.value.add(item.id)
  }
}

watch(items, () => {
  for (const url of tableThumbnails.value.values()) {
    URL.revokeObjectURL(url)
  }
  tableThumbnails.value.clear()
  tableImgErrors.value.clear()
})

watch([viewMode, paginatedItems], ([mode, visibleItems]) => {
  if (mode !== 'list') return
  for (const item of visibleItems) {
    if (canHaveThumbnail(item)) {
      loadTableThumbnail(item)
    }
  }
}, { immediate: true })

onUnmounted(() => {
  for (const url of tableThumbnails.value.values()) {
    URL.revokeObjectURL(url)
  }
  tableThumbnails.value.clear()
})

function navigateTo(id: string | null, name?: string) {
  selectedIds.value = new Set()
  currentPage.value = 1
  if (id === 'ROOT' || !id) {
    currentFolderId.value = null
    currentPathName.value = 'Vault'
    breadcrumbs.value = []
  } else {
    const exists = breadcrumbs.value.find(b => b.id === id)
    if (!exists && name) {
      breadcrumbs.value.push({ id, name })
    } else if (exists) {
      const crumbIdx = breadcrumbs.value.findIndex(b => b.id === id)
      breadcrumbs.value = breadcrumbs.value.slice(0, crumbIdx + 1)
    }
    currentFolderId.value = id
    currentPathName.value = name || 'Folder'
  }
}

function navigateUp() {
  if (breadcrumbs.value.length <= 1) {
    navigateTo('ROOT')
  } else {
    const parent = breadcrumbs.value[breadcrumbs.value.length - 2]
    navigateTo(parent.id, parent.name)
  }
}

function openPreview(item: any, isEdit = false) {
  selectedDoc.value = item
  isPreviewEdit.value = isEdit
  showPreviewModal.value = true
}

function handleCardClick(item: any) {
  if (item.is_folder) {
    navigateTo(item.id, item.filename)
  } else {
    openPreview(item)
  }
}

// Upload & Folder creation
async function handleUpload(file: File) {
  submitting.value = true
  const formData = new FormData()
  formData.append('file', file)
  formData.append('file_type', uploadForm.value.file_type)
  formData.append('is_shared', String(uploadForm.value.is_shared))
  if (currentFolderId.value) formData.append('parent_id', currentFolderId.value)

  try {
    await financeApi.uploadDocument(formData)
    notification.success('File uploaded successfully')
    showUploadModal.value = false
    fetchItems()
    fetchStorageUsage()
  } catch (e: any) {
    // Axios interceptor already displays backend detail (including HTTP 413 storage quota errors)
    if (!e?.response?.data?.detail) {
      notification.error('Upload failed')
    }
  } finally {
    submitting.value = false
  }
}

async function handleCreateFolder() {
  if (!folderName.value.trim()) return
  submitting.value = true
  const formData = new FormData()
  formData.append('name', folderName.value.trim())
  if (currentFolderId.value) formData.append('parent_id', currentFolderId.value)

  try {
    await financeApi.createFolder(formData)
    notification.success('Folder created')
    showFolderModal.value = false
    folderName.value = ''
    fetchItems()
  } catch (e) {
    notification.error('Failed to create folder')
  } finally {
    submitting.value = false
  }
}

// Actions
async function downloadItem(item: any) {
  try {
    const res = await financeApi.getDocumentBlob(item.id)
    const blob = new Blob([res.data], { type: item.mime_type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = item.filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  } catch (e) {
    notification.error('Download failed')
  }
}

async function deleteItem(item: any) {
  const isConfirmed = await confirmDialog.prompt(
    `Delete ${item.is_folder ? 'folder and all its contents' : 'file'}?`,
    'Confirm Delete',
    'Delete',
    'Cancel'
  )
  if (!isConfirmed) return
  try {
    await financeApi.deleteDocument(item.id)
    notification.success('Deleted successfully')
    fetchItems()
    fetchStorageUsage()
  } catch (e) {
    notification.error('Delete failed')
  }
}

function getItemIcon(item: any) {
  if (!item) return FileText
  if (item.is_folder) return Folder
  const filename = (item.filename || '').toLowerCase()
  const mt = (item.mime_type || '').toLowerCase()

  if (item.file_type === 'BILL' || item.file_type === 'INVOICE') return Receipt
  if (item.file_type === 'POLICY') return ShieldCheck
  if (item.file_type === 'TAX') return Scale
  if (item.file_type === 'IDENTITY') return Fingerprint

  if (filename.endsWith('.pdf') || mt === 'application/pdf') return FileText
  if (filename.endsWith('.xls') || filename.endsWith('.xlsx') || filename.endsWith('.csv') || mt.includes('sheet') || mt.includes('excel')) return FileSpreadsheet
  if (filename.endsWith('.ppt') || filename.endsWith('.pptx') || mt.includes('presentation')) return Presentation
  if (filename.endsWith('.doc') || filename.endsWith('.docx') || mt.includes('word')) return FileText

  if (mt.startsWith('image/')) return FileImage
  if (mt.startsWith('video/')) return FileVideo
  if (mt.startsWith('audio/')) return Music
  if (mt.includes('javascript') || mt.includes('json') || mt.includes('html') || mt.includes('css')) return FileCode
  if (mt.includes('zip') || mt.includes('rar') || mt.includes('tar') || mt.includes('archive')) return FileArchive

  return FileText
}

function getItemIconColorClass(item: any) {
  if (item.is_folder) return 'text-wf-primary bg-wf-primary-light border-indigo-200 dark:border-indigo-900/50'
  switch (item.file_type) {
    case 'BILL':
    case 'INVOICE':
      return 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20'
    case 'POLICY':
      return 'text-blue-500 bg-blue-500/10 border-blue-500/20'
    case 'TAX':
      return 'text-rose-500 bg-rose-500/10 border-rose-500/20'
    case 'IDENTITY':
      return 'text-purple-500 bg-purple-500/10 border-purple-500/20'
    default:
      return 'text-wf-text-secondary bg-wf-surface-variant border-wf-border-subtle'
  }
}

function formatDate(dateStr: string) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
}

function formatCategory(type: string) {
  switch (type) {
    case 'BILL': return 'Bill'
    case 'INVOICE': return 'Invoice'
    case 'POLICY': return 'Policy'
    case 'TAX': return 'Tax Doc'
    case 'IDENTITY': return 'Identity'
    default: return 'General'
  }
}

let searchDebounce: any = null
watch(search, () => {
  currentPage.value = 1
  if (searchDebounce) clearTimeout(searchDebounce)
  searchDebounce = setTimeout(() => {
    fetchItems()
  }, 350)
})

watch([filterType, currentFolderId, pageSize], () => {
  currentPage.value = 1
  fetchItems()
})

onMounted(() => {
  fetchItems()
  fetchStorageUsage()
})
</script>

<template>
  <MainLayout>
    <div class="space-y-5 pb-8">
      <!-- 1. PAGE HEADER -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-wf-border-subtle">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-wf-md bg-wf-surface-variant flex items-center justify-center text-wf-primary border border-wf-border-subtle shadow-2xs shrink-0">
            <ShieldCheck class="w-4.5 h-4.5 text-wf-primary" />
          </div>
          <div>
            <div class="flex items-center gap-2">
              <h1 class="text-lg sm:text-xl font-bold tracking-tight text-wf-text-primary">
                Document Vault
              </h1>
              <span class="inline-flex items-center px-2 py-0.5 rounded-wf-pill text-[10px] font-bold bg-wf-primary-light text-wf-primary border border-indigo-200 dark:border-indigo-900/50">
                {{ sortedItems.length }} {{ sortedItems.length === 1 ? 'Item' : 'Items' }}
              </span>
            </div>
            <p class="text-xs text-wf-text-secondary">
              Secure family repository with version history, OCR categorization, and transaction attachments.
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          <WfButton
            variant="secondary"
            size="sm"
            @click="showFolderModal = true"
          >
            <FolderPlus class="w-4 h-4 mr-1.5" />
            <span>New Folder</span>
          </WfButton>

          <WfButton
            variant="primary"
            size="sm"
            @click="showUploadModal = true"
          >
            <Upload class="w-4 h-4 mr-1.5" />
            <span>Upload Document</span>
          </WfButton>
        </div>
      </div>

      <!-- 2. SUMMARY KPI STATS BANNER -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <!-- Metric 1: Vault Storage Usage & Quota -->
        <WfCard variant="flat" padding="md" radius="lg" class="shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0 flex-1">
              <p class="text-[11px] font-bold text-wf-text-muted uppercase tracking-wider">Vault Storage</p>
              <template v-if="storageUsage">
                <p class="text-xl font-bold text-wf-text-primary mt-1">
                  {{ storageUsage.used_mb }} / {{ storageUsage.quota_mb }} MB
                  <span
                    class="text-xs font-semibold ml-1"
                    :class="storageUsage.is_exceeded ? 'text-rose-500' : storageUsage.percent_used >= 80 ? 'text-amber-500' : 'text-wf-text-muted'"
                  >
                    ({{ storageUsage.percent_used }}%)
                  </span>
                </p>
                <div class="w-full h-1.5 bg-wf-surface-variant rounded-full overflow-hidden mt-1.5">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    :class="storageUsage.is_exceeded ? 'bg-rose-500' : storageUsage.percent_used >= 80 ? 'bg-amber-500' : 'bg-indigo-500'"
                    :style="{ width: `${Math.min(100, storageUsage.percent_used)}%` }"
                  />
                </div>
                <p class="text-[11px] text-wf-text-secondary mt-1">{{ totalDocsCount }} Files · {{ totalFoldersCount }} Folders</p>
              </template>
              <template v-else>
                <p class="text-xl font-bold text-wf-text-primary mt-1">{{ totalDocsCount }} Files</p>
                <p class="text-[11px] text-wf-text-secondary mt-0.5">{{ totalFoldersCount }} Folders organized</p>
              </template>
            </div>
            <div
              class="w-10 h-10 rounded-wf-md border flex items-center justify-center shrink-0"
              :class="storageUsage?.is_exceeded
                ? 'bg-rose-500/10 border-rose-500/20 text-rose-500'
                : (storageUsage && storageUsage.percent_used >= 80)
                  ? 'bg-amber-500/10 border-amber-500/20 text-amber-500'
                  : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-500'"
            >
              <HardDrive class="w-5 h-5" />
            </div>
          </div>
        </WfCard>

        <!-- Metric 2: Linked to Transactions -->
        <WfCard variant="flat" padding="md" radius="lg" class="shadow-2xs">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-[11px] font-bold text-wf-text-muted uppercase tracking-wider">Transaction Links</p>
              <p class="text-xl font-bold text-wf-text-primary mt-1">{{ linkedDocsCount }} Linked</p>
              <p class="text-[11px] text-wf-text-secondary mt-0.5">Attached to financial entries</p>
            </div>
            <div class="w-10 h-10 rounded-wf-md bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
              <Link2 class="w-5 h-5" />
            </div>
          </div>
        </WfCard>

        <!-- Metric 3: Shared with Family -->
        <WfCard variant="flat" padding="md" radius="lg" class="shadow-2xs">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-[11px] font-bold text-wf-text-muted uppercase tracking-wider">Family Access</p>
              <p class="text-xl font-bold text-wf-text-primary mt-1">{{ sharedDocsCount }} Shared</p>
              <p class="text-[11px] text-wf-text-secondary mt-0.5">Visible to family members</p>
            </div>
            <div class="w-10 h-10 rounded-wf-md bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500">
              <Users class="w-5 h-5" />
            </div>
          </div>
        </WfCard>
      </div>

      <!-- STORAGE QUOTA WARNING / EXCEEDED BANNER -->
      <div
        v-if="storageUsage && (storageUsage.is_exceeded || storageUsage.percent_used >= 80)"
        class="flex items-start gap-3 p-3.5 rounded-wf-lg border text-xs"
        :class="storageUsage.is_exceeded
          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
          : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200'"
      >
        <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" />
        <div class="flex-1 min-w-0">
          <p class="font-bold">
            {{ storageUsage.is_exceeded
              ? `Storage limit reached (${storageUsage.used_mb} / ${storageUsage.quota_mb} MB)`
              : `Approaching your ${storageUsage.quota_mb} MB storage limit (${storageUsage.used_mb} MB · ${storageUsage.percent_used}% used)` }}
          </p>
          <p class="mt-0.5 opacity-90">
            {{ storageUsage.is_exceeded
              ? 'New uploads are paused until space is freed. Delete unused Vault files or old statements to resume.'
              : 'Delete unused Vault files or review old statement PDFs to keep room for upcoming uploads.' }}
          </p>
        </div>
      </div>

      <!-- 3. SINGLE UNIFIED TOOLBAR -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 bg-wf-surface rounded-wf-lg border border-wf-border shadow-2xs">
        <!-- Left Section: Breadcrumb Trail (when in folder) OR Category Pills (when in root) -->
        <div class="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          <!-- When in a Folder: Show Breadcrumbs + Back Button -->
          <div v-if="currentFolderId" class="flex items-center gap-1.5 text-xs font-semibold">
            <button
              type="button"
              @click="navigateUp"
              title="Up one folder"
              aria-label="Up one folder"
              class="p-1.5 rounded-wf-xs text-wf-text-secondary hover:text-wf-text-primary hover:bg-wf-surface-variant transition-colors border border-wf-border-subtle"
            >
              <ArrowLeft class="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              @click="navigateTo('ROOT')"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-wf-xs text-wf-text-secondary hover:text-wf-text-primary hover:bg-wf-surface-variant font-bold transition-colors"
            >
              <Home class="w-3.5 h-3.5" />
              <span>Vault</span>
            </button>

            <template v-for="(crumb, idx) in breadcrumbs" :key="crumb.id">
              <ChevronRight class="w-3.5 h-3.5 text-wf-text-muted shrink-0" />
              <button
                type="button"
                @click="navigateTo(crumb.id)"
                class="px-2.5 py-1 rounded-wf-xs font-bold transition-colors truncate max-w-[160px]"
                :class="idx === breadcrumbs.length - 1 ? 'bg-wf-primary-light text-wf-primary border border-indigo-200 dark:border-indigo-900/50' : 'text-wf-text-secondary hover:text-wf-text-primary hover:bg-wf-surface-variant'"
              >
                {{ crumb.name }}
              </button>
            </template>
          </div>

          <!-- When in Root: Show Category Filter Pills in Segmented Container -->
          <div v-else class="flex items-center p-1 bg-wf-surface-variant/80 border border-wf-border-subtle rounded-wf-md shadow-2xs overflow-x-auto">
            <button
              v-for="cat in filterCategories"
              :key="cat.value"
              type="button"
              @click="filterType = cat.value"
              class="px-3 py-1.5 rounded-wf-sm text-xs font-semibold transition-all shrink-0"
              :class="filterType === cat.value
                ? 'bg-wf-surface text-wf-primary font-bold shadow-xs border border-wf-border/60'
                : 'text-wf-text-secondary hover:text-wf-text-primary hover:bg-wf-surface/50'"
            >
              {{ cat.label }}
            </button>
          </div>
        </div>

        <!-- Right Section: Search, Category (if in folder), Sort & View Mode Switcher -->
        <div class="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          <!-- Search Input Box -->
          <div class="relative flex items-center h-9 px-3 rounded-wf-md bg-wf-surface-variant/40 border border-wf-border-subtle focus-within:border-wf-primary w-full sm:w-64 shrink-0">
            <Search class="w-3.5 h-3.5 text-wf-text-muted mr-2 shrink-0" />
            <input
              v-model="search"
              type="text"
              placeholder="Search documents..."
              class="w-full bg-transparent text-xs text-wf-text-primary focus:outline-none"
            />
            <button
              v-if="search"
              @click="search = ''"
              type="button"
              class="text-wf-text-muted hover:text-wf-text-primary ml-1"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </div>

          <!-- Category Selector (when inside folder) -->
          <WfSelect
            v-if="currentFolderId"
            size="sm"
            v-model="filterType"
            :items="filterCategoriesItems"
            class="w-36 shrink-0"
          />

          <!-- Sort Dropdown -->
          <WfSelect
            size="sm"
            v-model="sortBy"
            :items="sortOptions"
            class="w-36 shrink-0"
          />

          <!-- View Mode Toggle -->
          <div class="flex items-center p-0.5 bg-wf-surface-variant/70 border border-wf-border-subtle rounded-wf-md shrink-0">
            <button
              type="button"
              @click="viewMode = 'grid'"
              title="Grid View"
              aria-label="Grid View"
              class="p-1.5 rounded-wf-xs transition-colors"
              :class="viewMode === 'grid' ? 'bg-wf-surface text-wf-primary shadow-2xs' : 'text-wf-text-muted hover:text-wf-text-primary'"
            >
              <LayoutGrid class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              @click="viewMode = 'list'"
              title="List / Table View"
              aria-label="List / Table View"
              class="p-1.5 rounded-wf-xs transition-colors"
              :class="viewMode === 'list' ? 'bg-wf-surface text-wf-primary shadow-2xs' : 'text-wf-text-muted hover:text-wf-text-primary'"
            >
              <List class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <!-- Contextual Batch Action Bar when items are selected -->
      <Transition enter-active-class="transition duration-150 ease-out" enter-from-class="opacity-0 -translate-y-1">
        <div
          v-if="selectedIds.size > 0"
          class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-wf-primary/10 border border-wf-primary/25 rounded-wf-lg shadow-2xs"
        >
          <div class="flex items-center gap-3">
            <span class="text-xs font-bold font-mono text-wf-primary">
              {{ selectedIds.size }} selected
            </span>
            <div class="h-4 w-px bg-wf-primary/20"></div>
            <button
              type="button"
              @click="selectAllItems"
              class="text-xs text-wf-text-secondary hover:text-wf-primary underline font-medium"
            >
              Select all {{ sortedItems.length }}
            </button>
            <button
              type="button"
              @click="clearSelection"
              class="text-xs text-wf-text-muted hover:text-wf-text-primary underline"
            >
              Deselect
            </button>
          </div>

          <div class="flex items-center gap-2">
            <WfButton
              variant="danger"
              size="sm"
              @click="deleteSelected"
              class="shadow-xs font-semibold"
            >
              <Trash2 class="w-3.5 h-3.5 mr-1" />
              <span>Delete Selected ({{ selectedIds.size }})</span>
            </WfButton>
          </div>
        </div>
      </Transition>

      <!-- 4. CONTENT VIEW: GRID OR LIST/TABLE -->
      <!-- Loading Skeleton State -->
      <div v-if="loading && items.length === 0" class="py-20 text-center space-y-3">
        <div class="w-10 h-10 border-2 border-wf-primary border-t-transparent rounded-full animate-spin mx-auto" />
        <p class="text-xs font-medium text-wf-text-secondary">Loading vault contents...</p>
      </div>

      <!-- Empty State -->
      <div
        v-else-if="sortedItems.length === 0"
        class="p-12 text-center bg-wf-surface rounded-wf-lg border border-wf-border shadow-2xs space-y-3"
      >
        <div class="w-14 h-14 rounded-full bg-wf-surface-variant flex items-center justify-center text-wf-text-muted mx-auto border border-wf-border-subtle">
          <FolderOpen class="w-7 h-7" />
        </div>
        <div>
          <h3 class="text-sm font-bold text-wf-text-primary">No documents found</h3>
          <p class="text-xs text-wf-text-muted mt-1 max-w-sm mx-auto">
            {{ search ? `No results matching "${search}". Try clearing search filter.` : 'This folder is currently empty. Upload files or create folders to organize your records.' }}
          </p>
        </div>
        <div class="flex items-center justify-center gap-2 pt-2">
          <WfButton
            v-if="search || filterType !== 'ALL'"
            variant="secondary"
            size="sm"
            @click="search = ''; filterType = 'ALL'"
          >
            Reset Filters
          </WfButton>
          <WfButton
            variant="primary"
            size="sm"
            @click="showUploadModal = true"
          >
            <Upload class="w-3.5 h-3.5 mr-1" />
            <span>Upload File</span>
          </WfButton>
        </div>
      </div>

      <!-- A. CARD / GRID VIEW -->
      <div
        v-else-if="viewMode === 'grid'"
        class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4"
      >
        <VaultItemCard
          v-for="item in paginatedItems"
          :key="item.id"
          :item="item"
          :selected="selectedIds.has(item.id)"
          :selection-mode="selectedIds.size > 0"
          @toggle-select="toggleSelect"
          @click="handleCardClick"
          @preview="openPreview"
          @download="downloadItem"
          @delete="deleteItem"
        />
      </div>

      <!-- B. LIST / TABLE VIEW -->
      <div v-else class="overflow-x-auto bg-wf-surface rounded-wf-lg border border-wf-border shadow-2xs">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-wf-border-subtle bg-wf-surface-variant/30 text-[11px] font-bold text-wf-text-muted uppercase tracking-wider">
              <th scope="col" class="w-10 py-3 px-4 text-center">
                <input
                  type="checkbox"
                  :checked="isAllPageSelected"
                  @change="toggleSelectAllPage"
                  class="w-4 h-4 rounded border-wf-border text-wf-primary accent-wf-primary cursor-pointer"
                  aria-label="Select all items on current page"
                />
              </th>
              <th class="py-3 px-4">Name</th>
              <th class="py-3 px-3">Category</th>
              <th class="py-3 px-3">Version</th>
              <th class="py-3 px-3">Linked Transaction</th>
              <th class="py-3 px-3">Access</th>
              <th class="py-3 px-3">Modified</th>
              <th class="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-wf-border-subtle font-normal">
            <tr
              v-for="item in paginatedItems"
              :key="item.id"
              @click="handleCardClick(item)"
              class="transition-colors cursor-pointer group"
              :class="selectedIds.has(item.id) ? 'bg-wf-primary/5 hover:bg-wf-primary/10' : 'hover:bg-wf-surface-variant/40'"
            >
              <!-- Multi-select Checkbox -->
              <td class="w-10 py-3 px-4 text-center" @click.stop>
                <input
                  type="checkbox"
                  :checked="selectedIds.has(item.id)"
                  @change="toggleSelect(item.id)"
                  class="w-4 h-4 rounded border-wf-border text-wf-primary accent-wf-primary cursor-pointer"
                  :aria-label="`Select ${item.filename}`"
                />
              </td>

              <!-- Name & Content Thumbnail -->
              <td class="py-3 px-4">
                <div class="flex items-center gap-3">
                  <div
                    class="w-9 h-9 rounded-wf-md flex items-center justify-center border shrink-0 overflow-hidden relative"
                    :class="getItemIconColorClass(item)"
                  >
                    <img
                      v-if="canHaveThumbnail(item) && tableThumbnails.has(item.id)"
                      :src="tableThumbnails.get(item.id)"
                      alt=""
                      class="w-full h-full object-cover"
                    />
                    <component
                      v-if="!canHaveThumbnail(item) || !tableThumbnails.has(item.id)"
                      :is="getItemIcon(item)"
                      class="w-4 h-4"
                    />
                  </div>
                  <div class="min-w-0">
                    <p class="font-bold text-wf-text-primary truncate max-w-xs md:max-w-md" :title="item.filename">
                      {{ item.filename }}
                    </p>
                    <p class="text-[10px] text-wf-text-muted truncate flex items-center gap-1.5">
                      <span>{{ item.is_folder ? 'Folder' : (item.mime_type || 'Document') }}</span>
                      <span
                        v-if="!item.is_folder && item.file_missing"
                        class="px-1.5 py-0.2 rounded-wf-xs bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-semibold"
                        title="Metadata exists in DB, but the physical file is not on disk"
                      >
                        Not on disk
                      </span>
                    </p>
                  </div>
                </div>
              </td>

              <!-- Category -->
              <td class="py-3 px-3 whitespace-nowrap">
                <span
                  v-if="!item.is_folder"
                  class="inline-flex items-center px-2 py-0.5 rounded-wf-pill text-[10px] font-bold border"
                  :class="getItemIconColorClass(item)"
                >
                  {{ formatCategory(item.file_type) }}
                </span>
                <span v-else class="text-wf-text-muted font-medium text-[11px]">—</span>
              </td>

              <!-- Version -->
              <td class="py-3 px-3 whitespace-nowrap font-mono text-[11px]">
                <span v-if="!item.is_folder" class="px-1.5 py-0.5 rounded-wf-xs bg-wf-surface-variant font-bold text-wf-text-secondary border border-wf-border-subtle">
                  v{{ item.current_version || 1 }}
                </span>
                <span v-else class="text-wf-text-muted">—</span>
              </td>

              <!-- Linked Transaction -->
              <td class="py-3 px-3">
                <div v-if="item.transaction" class="inline-flex items-center gap-1.5 px-2 py-1 rounded-wf-xs bg-wf-primary-light/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 max-w-[200px] truncate">
                  <Link2 class="w-3 h-3 text-wf-primary shrink-0" />
                  <span class="truncate font-semibold text-[11px] text-wf-text-secondary">
                    {{ item.transaction.description }}
                  </span>
                </div>
                <div v-else-if="item.transaction_id" class="text-wf-primary font-semibold text-[11px]">
                  Linked
                </div>
                <span v-else class="text-wf-text-muted text-[11px]">—</span>
              </td>

              <!-- Shared Status -->
              <td class="py-3 px-3 whitespace-nowrap">
                <span
                  v-if="item.is_shared"
                  class="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-500"
                >
                  <Users class="w-3 h-3" />
                  <span>Shared</span>
                </span>
                <span v-else class="text-[11px] text-wf-text-muted">Private</span>
              </td>

              <!-- Date -->
              <td class="py-3 px-3 whitespace-nowrap text-wf-text-secondary text-[11px]">
                <div class="flex items-center gap-1">
                  <Clock class="w-3 h-3 text-wf-text-muted" />
                  <span>{{ formatDate(item.updated_at || item.created_at) }}</span>
                </div>
              </td>

              <!-- Actions -->
              <td class="py-3 px-4 text-right whitespace-nowrap">
                <div class="flex items-center justify-end gap-1" @click.stop>
                  <button
                    v-if="!item.is_folder"
                    type="button"
                    @click="openPreview(item)"
                    title="Preview Document"
                    class="p-1.5 rounded-wf-xs text-wf-text-muted hover:text-wf-primary hover:bg-wf-surface-variant transition-colors"
                  >
                    <Eye class="w-4 h-4" />
                  </button>

                  <button
                    v-if="!item.is_folder"
                    type="button"
                    @click="downloadItem(item)"
                    title="Download File"
                    class="p-1.5 rounded-wf-xs text-wf-text-muted hover:text-emerald-500 hover:bg-wf-surface-variant transition-colors"
                  >
                    <Download class="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    @click="deleteItem(item)"
                    title="Delete"
                    class="p-1.5 rounded-wf-xs text-wf-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- 5. PAGINATION TOOLBAR -->
      <div v-if="sortedItems.length > 0" class="pt-2">
        <WfPagination
          :page="currentPage"
          :page-size="pageSize"
          :total="sortedItems.length"
          :page-sizes="pageSizeOptions"
          @update:page="currentPage = $event"
          @update:page-size="pageSize = $event"
          class="rounded-wf-md border border-wf-border-subtle"
        />
      </div>
    </div>

    <!-- MODALS -->
    <UploadDocModal
      v-model="showUploadModal"
      :current-path-name="currentPathName"
      :submitting="submitting"
      :upload-form="uploadForm"
      @close="showUploadModal = false"
      @upload="handleUpload"
    />

    <CreateFolderModal
      v-model="showFolderModal"
      :submitting="submitting"
      :folder-name="folderName"
      @close="showFolderModal = false"
      @update:folder-name="folderName = $event"
      @create="handleCreateFolder"
    />

    <FilePreviewModal
      v-if="showPreviewModal && selectedDoc"
      v-model="showPreviewModal"
      :item="selectedDoc"
      :initial-edit-mode="isPreviewEdit"
      @close="showPreviewModal = false; selectedDoc = null"
      @refresh="handleVaultRefresh"
    />
  </MainLayout>
</template>
