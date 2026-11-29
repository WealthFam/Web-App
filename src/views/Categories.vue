<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Tag, Sparkles } from 'lucide-vue-next'
import MainLayout from '@/layouts/MainLayout.vue'
import CategoriesTab from '@/views/categories/CategoriesTab.vue'
import RulesTab from '@/views/categories/RulesTab.vue'
import { useCategoriesStore } from '@/stores/finance/categories'

const route = useRoute()
const activeTab = ref<'categories' | 'rules'>('categories')
const categoriesStore = useCategoriesStore()

const RULE_QUERY_TABS = new Set(['rules', 'triage', 'suggestions', 'hygiene', 'aliases'])

watch(
    () => route.query.tab,
    (tab) => {
        const t = String(tab || '').toLowerCase()
        if (RULE_QUERY_TABS.has(t)) {
            activeTab.value = 'rules'
        } else if (t === 'categories') {
            activeTab.value = 'categories'
        }
    },
    { immediate: true }
)

onMounted(() => {
    categoriesStore.fetchCategories()
})
</script>

<template>
    <MainLayout>
        <div class="space-y-4 pb-8">
            <!-- HEADER: Title & Segmented Tab Switcher -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-wf-border-subtle">
                <div class="flex items-center gap-2.5">
                    <div class="w-9 h-9 rounded-wf-md bg-wf-surface-variant flex items-center justify-center text-wf-primary border border-wf-border-subtle shadow-2xs shrink-0">
                        <Tag class="w-4 h-4 text-wf-primary" />
                    </div>
                    <div>
                        <div class="flex items-center flex-wrap gap-2">
                            <h1 class="text-lg sm:text-xl font-bold tracking-tight text-wf-text-primary leading-tight">
                                Categories & Classification Rules
                            </h1>
                            <span class="inline-flex items-center px-1.5 py-0.5 rounded-wf-pill text-[10px] font-bold bg-wf-primary-light text-wf-primary border border-indigo-200 dark:border-indigo-900/50 shrink-0">
                                {{ categoriesStore.categoryStats.total }} Items
                            </span>
                        </div>
                        <p class="text-xs text-wf-text-secondary">
                            Manage spending taxonomies, parent-child hierarchies, and automated triage rules.
                        </p>
                    </div>
                </div>

                <!-- Segmented Control Switcher -->
                <div class="flex items-center p-0.5 bg-wf-surface-variant/80 border border-wf-border rounded-wf-md shadow-2xs self-start sm:self-auto">
                    <button
                        type="button"
                        @click="activeTab = 'categories'"
                        class="px-3 py-1 rounded-wf-sm text-xs font-semibold transition-all duration-150 flex items-center gap-1.5"
                        :class="[
                            activeTab === 'categories'
                                ? 'bg-wf-surface text-wf-primary shadow-xs border border-wf-border/60'
                                : 'text-wf-text-secondary hover:text-wf-text-primary'
                        ]"
                    >
                        <Tag class="w-3.5 h-3.5" />
                        <span>Categories</span>
                    </button>

                    <button
                        type="button"
                        @click="activeTab = 'rules'"
                        class="px-3 py-1 rounded-wf-sm text-xs font-semibold transition-all duration-150 flex items-center gap-1.5"
                        :class="[
                            activeTab === 'rules'
                                ? 'bg-wf-surface text-wf-primary shadow-xs border border-wf-border/60'
                                : 'text-wf-text-secondary hover:text-wf-text-primary'
                        ]"
                    >
                        <Sparkles class="w-3.5 h-3.5" />
                        <span>Rules & Triage</span>
                    </button>
                </div>
            </div>

            <!-- TAB CONTENT -->
            <transition name="fade" mode="out-in">
                <CategoriesTab v-if="activeTab === 'categories'" />
                <RulesTab v-else />
            </transition>
        </div>
    </MainLayout>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
    transition: opacity 0.15s ease;
}

.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}
</style>
