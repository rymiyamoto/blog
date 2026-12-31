<template>
  <div ref="root" class="x-post">
    <blockquote v-show="!embedded" class="x-post-text">
      <p :lang="data.lang || undefined" dir="auto" class="x-post-body">
        <template v-for="(part, index) in data.body" :key="index">
          <template v-if="typeof part === 'string'">{{ part }}</template>
          <a v-else :href="part.url" target="_blank" rel="noopener noreferrer">{{ part.text }}</a>
        </template>
      </p>
      <p class="x-post-author">
        {{ data.name }} (@{{ data.handle }})
        <a :href="`https://x.com/${data.handle}/status/${id}`" target="_blank" rel="noopener noreferrer">{{ data.date }}</a>
      </p>
    </blockquote>
    <div ref="frame" class="x-post-frame"></div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'
import type { XPost } from '../../../../scripts/lib/x-post.ts'
import { loadXWidgets } from '@/utils/xWidgets'

const props = defineProps<{
  id: string
  /** XPost の JSON */
  post: string
}>()

const data = computed<XPost>(() => JSON.parse(props.post))
const { isDark } = useData()
const root = ref<HTMLElement>()
const frame = ref<HTMLElement>()
const isNear = ref(false)
const embedded = ref(false)

let requested = ''
let latest = 0
let observer: IntersectionObserver | undefined

async function embed() {
  const theme = isDark.value ? 'dark' : 'light'
  const request = `${props.id} ${theme}`
  if (!isNear.value || request === requested) return
  requested = request
  const turn = ++latest

  const twttr = await loadXWidgets()
  const target = frame.value
  if (!twttr || turn !== latest || !target) return

  const holder = document.createElement('div')
  target.append(holder)
  const widget = await twttr.widgets
    .createTweet(props.id, holder, { theme, lang: 'ja', dnt: true })
    .catch(() => undefined)
  // 待つ間にテーマやページが変わっていたら、後から始めた方に任せる
  if (!widget || turn !== latest) {
    holder.remove()
    return
  }
  // 前のテーマの埋め込みは、高さが一度縮まないよう、新しい方が出てから消す。
  // holder を入れ直すと中の iframe が読み直されるので、動かさずにほかを消す
  for (const child of [...target.children]) {
    if (child !== holder) child.remove()
  }
  embedded.value = true
}

onMounted(() => {
  observer = new IntersectionObserver(
    (entries) => {
      isNear.value = entries.at(-1)!.isIntersecting
    },
    { rootMargin: '600px 0px' },
  )
  observer.observe(root.value!)
})
watch([isNear, isDark, () => props.id], embed)

onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.x-post {
  margin: 1.2rem 0;
}

.x-post-text {
  max-width: 550px;
  margin: 0;
  padding: 14px 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  color: var(--vp-c-text-1);
}

.x-post-text p {
  margin: 0;
  font-size: 0.95rem;
  overflow-wrap: anywhere;
}

.x-post-body {
  white-space: pre-line;
}

.x-post-text .x-post-author {
  margin-top: 8px;
  font-size: 0.8rem;
  color: var(--vp-c-text-2);
}

/* 埋め込みの中は常に light なので、ページの dark と食い違うと角の外側が白く塗られる */
.x-post-frame {
  color-scheme: light;
}
</style>
