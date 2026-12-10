<template>
  <div class="language-codes">
    <h1>语言代码对照</h1>
    <p class="description">按代码、中文名、英文名或母语名速查 ISO 639-1 / 639-2 / 639-3 语言代码，全程本地、不上传</p>
    <div class="tool-container">
      <div class="controls">
        <input v-model="query" type="search" placeholder="输入代码或语言名，如 zh / zho / 德语 / Japanese" aria-label="搜索语言代码" class="search" spellcheck="false" />
        <div class="chips" role="group" aria-label="按地区筛选">
          <button v-for="c in LANG_REGIONS" :key="c.id" :class="{ active: region === c.id }" :aria-pressed="region === c.id" @click="region = c.id">{{ c.name }} {{ regionCounts[c.id] || 0 }}</button>
        </div>
      </div>
      <div v-if="exactInfo" class="exact">
        <strong>{{ exactInfo.title }}</strong>
        <span>{{ exactInfo.detail }}</span>
      </div>
      <p class="count">对照表共 {{ totalCount }} 种语言（ISO 639-1 全表），当前显示 {{ results.length }} 条 · 三字母列为 ISO 639-2/T（与 639-3 相同），带 /B 的是书目代码、仅老式书目系统在用</p>
      <div v-if="results.length" class="list">
        <article v-for="t in results" :key="t.a1" class="item">
          <div class="head">
            <span class="a1">{{ t.a1 }}</span>
            <code class="a3">{{ t.a3 }}<template v-if="t.a3b"> / {{ t.a3b }}(B)</template></code>
            <span class="zh">{{ t.zh }}</span>
            <span class="en">{{ t.en }}</span>
            <button class="copy" :aria-label="`复制 ${t.zh} 的语言代码`" @click="copyItem(t)">复制</button>
          </div>
          <p class="desc">母语名：{{ t.nativeName }}<template v-if="t.keywords && isNote(t)"> · {{ t.keywords }}</template></p>
        </article>
      </div>
      <p v-else class="empty">没找到匹配的语言，换个关键词试试，如「法语」「fra」「葡萄牙」；注意有些语言只有三字母代码（如粤语 yue），不在 639-1 表内。</p>
      <ToolStatusMessage :message="statusMessage" :type="statusType" />
      <ToolFeatures :features="features" />
      <ToolUsageGuide :steps="usageSteps" />
      <ToolFaq :faqs="faqs" />
    </div>
  </div>
</template>
<script setup>
import { ref, computed } from 'vue';
import ToolFeatures from '@/components/ToolFeatures.vue';
import ToolUsageGuide from '@/components/ToolUsageGuide.vue';
import ToolFaq from '@/components/ToolFaq.vue';
import ToolStatusMessage from '@/components/ToolStatusMessage.vue';
import { useStatusMessage } from '@/composables/useStatusMessage.js';
import { useClipboard } from '@/composables/useClipboard.js';
import { LANG_REGIONS, LANGUAGE_CODES, searchLanguages, getByCode, countByRegion, buildLangSummary, normalizeLangInput } from '@/utils/languageCodes.js';
const totalCount = LANGUAGE_CODES.length; const regionCounts = countByRegion();
const features = [
  { icon: '🔎', title: '多维速查', description: '可按二/三字母代码、中文名、英文名、母语名或国家场景关键词搜索' },
  { icon: '📖', title: '三种代码并列', description: 'ISO 639-1 二字母、639-2/T 与 639-3 三字母一次看清，书目代码 /B 单独标注' },
  { icon: '🌍', title: '地区筛选', description: '按亚洲、欧洲、非洲、美洲、大洋洲与常用语言缩小范围' },
  { icon: '🔒', title: '纯本地处理', description: '数据不离开浏览器，不上传任何服务器' }
];
const usageSteps = ['在搜索框输入语言代码（如 zh、eng）或语言名（如 德语、Japanese）', '或点地区 chips 只看某一地区 / 常用语言', '点任意一条的「复制」带走该语言的完整代码对照'];
const faqs = [
  { question: 'ISO 639-1、639-2、639-3 有什么区别？', answer: '639-1 是二字母代码、只收录 182 种主要语言；639-2 是三字母、约 460 种；639-3 也是三字母、覆盖 7000 多种语言与方言。三字母里 639-2/T（术语代码）与 639-3 完全一致，开发里用这一套即可。' },
  { question: '三字母代码里的 /B 是什么？', answer: '639-2 对 21 种语言另设了书目代码（Bibliographic），源自该语言的英文或本地拼写，如德语 ger（源自 German）对 deu、中文 chi 对 zho。/B 只在图书馆书目等老系统里用，新系统一律用 /T 代码。' },
  { question: 'zh-CN、en-US 这种代码属于哪个标准？', answer: '那是 BCP 47 语言标签：639-1 代码 + 地区（CN/US），还可带文字变体如 zh-Hans（简体）/ zh-Hant（繁体）。做 i18n 时 locale 一般用 BCP 47，本页查的是它前半段的语言代码。' },
  { question: '为什么查不到粤语、四川话？', answer: '639-1 只收主要语言，粤语只有 639-3 代码 yue、吴语 wuu，都没有二字母代码；需要时直接用三字母代码或 BCP 47 的 zh-yue 等写法。' },
  { question: 'iw、in、ji 这些老代码是怎么回事？', answer: '它们是 1989 年前的旧代码：iw→he（希伯来语）、in→id（印尼语）、ji→yi（意第绪语），老 Android 与 Java 资源里还能见到，新项目请用现行代码。摩尔多瓦语 mo 也已废止并入 ro（罗马尼亚语）。' },
  { question: '全角输入（如 ｚｈ）能查吗？', answer: '可以。中文输入法粘来的全角字母会自动转成半角再查询。' }
];
const NOTE_HINTS = ['旧代码', '已废止', '已拆', '宏语言', '是其'];
const isNote = (t) => NOTE_HINTS.some((h) => t.keywords.includes(h));
const query = ref(''); const region = ref('all');
const results = computed(() => searchLanguages(query.value, region.value));
const exactInfo = computed(() => {
  const raw = normalizeLangInput(query.value.trim());
  if (!/^[a-z]{2,3}$/.test(raw)) return null;
  const hit = getByCode(raw);
  if (!hit) return { title: `${raw} 不在 ISO 639-1 表内`, detail: '它可能是仅有 639-3 代码的语言（如粤语 yue），或不是语言代码' };
  const bNote = hit.a3b ? `，书目代码 ${hit.a3b}` : '';
  return { title: `${hit.zh} ${hit.en}`, detail: `639-1：${hit.a1} · 639-2/T·639-3：${hit.a3}${bNote} · 母语名：${hit.nativeName}` };
});
const status = useStatusMessage();
const { statusMessage, statusType } = status;
const clipboard = useClipboard(status);
const copyItem = async (t) => clipboard.copyText(buildLangSummary(t), '✓ 已复制 ' + t.a1);
</script>
<style scoped>
.controls { display: flex; flex-direction: column; gap: 10px; }
.search { padding: 9px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-softer); color: var(--text); font-size: 14px; width: 100%; box-sizing: border-box; }
.chips { display: flex; gap: 6px; flex-wrap: wrap; }
.chips button { padding: 6px 10px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--text); cursor: pointer; font-size: 13px; }
.chips button.active { background: var(--accent-solid); color: #fff; border-color: transparent; }
.exact { margin-top: 12px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-softer); display: flex; gap: 8px; flex-wrap: wrap; font-size: 14px; color: var(--text); }
.count { font-size: 13px; color: var(--text-2); margin: 12px 0 8px; }
.list { display: flex; flex-direction: column; gap: 8px; }
.item { background: var(--bg-softer); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; }
.head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.a1 { font-size: 16px; font-weight: 700; color: var(--text-strong); min-width: 34px; }
.a3 { font-size: 13px; color: var(--text); word-break: break-all; }
.zh { color: var(--text-strong); font-size: 14px; }
.en { color: var(--text-2); font-size: 13px; }
.copy { margin-left: auto; padding: 4px 10px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface); color: var(--text); cursor: pointer; font-size: 12px; }
.desc { margin: 6px 0 0; font-size: 14px; color: var(--text); line-height: 1.55; }
.empty { color: var(--text-2); font-size: 14px; padding: 16px 0; }
</style>
