import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
// R10c 分块：Home 是首屏保持静态导入；About/NotFound 非首屏，改路由懒加载
// 移出主包，按需加载（行为等价，仅加载时机后移）
const NotFound = () => import('../views/NotFound.vue')
const About = () => import('../views/About.vue')
import { generateRoutes, getToolByPath, totalToolCount } from './tools-config'
import { useToolPrefs } from '../composables/useToolPrefs'
import { APP_VERSION } from '../config/version'

// 基础路由
const baseRoutes = [
  {
    path: '/',
    name: 'Home',
    component: Home,
    meta: {
      title: '开发者工具箱 - 免费在线开发工具集合',
      description: '提供JSON格式化、Base64编解码、URL编解码、时间戳转换等常用开发工具'
    }
  },
  {
    path: '/about',
    name: 'About',
    component: About,
    meta: {
      title: '关于我们 - 极速开发工具箱',
      description: '了解极速开发工具箱的开发初衷、技术栈和开源信息。一个为提高开发效率而生的在线工具集合。',
      keywords: '关于,开发工具,开源项目,Vue3,Vite,AI辅助开发'
    }
  }
]

// 从配置生成工具路由
const toolRoutes = generateRoutes()

// 兜底路由 - 未知路径一律落 404 页（R9ao）：旧版二段路径落「工具开发中」
// 占位页会把不存在误报成未上线，且占位页读错参数名（params.id 对 toolId）
// 永远显示「未知工具」；一段/三段以上路径则无任何路由命中、主区域白屏。
// 现统一 catch-all 到 NotFound，任何形状的未知路径都有明确出口。
const fallbackRoutes = [
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: NotFound,
    meta: {
      title: '页面不存在 - 极速开发工具箱',
      description: `访问的页面不存在，返回首页或搜索 ${totalToolCount} 个在线开发工具。`
    }
  }
]

// 合并所有路由
const routes = [...baseRoutes, ...toolRoutes, ...fallbackRoutes]

// 系统「减少动态效果」偏好（R9am）：全局 CSS 的减动效规则只能压缩 CSS
// 动画/过渡，管不到 JS 指定的平滑滚动——减动效时锚点滚动必须瞬时完成，
// 否则大幅平滑滚动仍会给前庭敏感用户带来不适（与 Danmaku 同口径）
const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    } else if (to.hash) {
      // 支持hash锚点跳转。页面过渡是 out-in 模式：滚动行为执行时新页面
      // 还没挂载、锚点元素不存在，vue-router 会直接放弃滚动（旧版点
      // 「支持」链接到关于页后停在页首、#support 区根本不滚）。返回
      // Promise 等元素出现后再定位，最多等 1 秒，等不到则回页首。
      const behavior = prefersReducedMotion() ? 'auto' : 'smooth'
      return new Promise((resolve) => {
        const started = Date.now()
        const tick = () => {
          let found = false
          try {
            found = !!document.querySelector(to.hash)
          } catch {
            found = false
          }
          if (found) {
            resolve({ el: to.hash, behavior, top: 80 }) // 偏移量，避免被header遮挡
          } else if (Date.now() - started > 1000) {
            resolve({ top: 0 })
          } else {
            setTimeout(tick, 30)
          }
        }
        tick()
      })
    } else {
      return { top: 0 }
    }
  }
})

// 站点正式域名（canonical / og:url 的基准，与 index.html 静态值同口径）
const SITE_ORIGIN = 'https://tools.morijiu.cn'

// 把某个 meta 的 content 同步到所有已存在的同名标签（index.html 的
// twitter 标签标准写法是 name=（R12j 已把 index.html 静态标签从
// property= 改正），但历史残留可能两种都有，两种都得更新，否则
// 会留一份旧值被平台优先读到）；一个都没有时按默认属性新建。
const setMetaAll = (name, content, defaultAttr = 'property') => {
  const found = document.querySelectorAll(
    `meta[property="${name}"], meta[name="${name}"]`
  )
  if (!found.length) {
    const el = document.createElement('meta')
    el.setAttribute(defaultAttr, name)
    el.setAttribute('content', content)
    document.head.appendChild(el)
    return
  }
  found.forEach((el) => el.setAttribute('content', content))
}

const removeMetaAll = (name) => {
  document
    .querySelectorAll(`meta[property="${name}"], meta[name="${name}"]`)
    .forEach((el) => el.remove())
}

// JSON-LD 结构化数据按页同步（R12e）：index.html 的静态 JSON-LD 恒指
// 首页——渲染型爬虫执行 JS 后读到的仍是这份，各工具页全被描述成
// 首页的 WebApplication（url/description 都是首页的）。与 canonical
// 同口径按当前路由改写 url/description；404 页移除整段（不给不存在
// 的页面宣称结构化数据），离开 404 时用首次捕获的原文模板恢复。
// R12bl 续：softwareVersion 同步改写为构建注入的 APP_VERSION（package.json
// 的 version）——index.html 里硬写的值靠 R12at 的人工同步纪律防漂移，
// 升版本时漏改即与页脚版本徽标不一致；现以构建注入值为唯一口径自动同步。
// R12bm 续：featureList 末尾的工具总数同样改写为 tools-config 的
// totalToolCount——index.html 里硬写的总数靠 R12aw 的人工复核纪律防漂移，
// 增删工具时漏改即与首页统计（同样取 totalToolCount）不一致；现自动同步，
// 代表性工具清单本身仍为人工维护文案、不在改写范围。
let jsonLdTemplate = null
const syncJsonLd = (to, url) => {
  let el = document.querySelector('#edt-jsonld, script[type="application/ld+json"]')
  if (el && jsonLdTemplate === null) jsonLdTemplate = el.textContent
  if (to.name === 'NotFound') {
    el?.remove()
    return
  }
  if (!el) {
    if (jsonLdTemplate === null) return
    el = document.createElement('script')
    el.id = 'edt-jsonld'
    el.type = 'application/ld+json'
    el.textContent = jsonLdTemplate
    document.head.appendChild(el)
  }
  try {
    const data = JSON.parse(el.textContent)
    data.url = url
    data.softwareVersion = APP_VERSION
    if (typeof data.featureList === 'string') {
      data.featureList = data.featureList.replace(
        /等\d+个工具/,
        `等${totalToolCount}个工具`
      )
    }
    if (to.meta.description) data.description = to.meta.description
    el.textContent = JSON.stringify(data, null, 2)
  } catch {
    // 模板损坏时保持原文，不阻断导航
  }
}

// 面包屑结构化数据按页同步（R12dg）：本站此前只有一份 WebApplication
// JSON-LD，没有 BreadcrumbList——渲染型爬虫与搜索结果无从得知工具页在
// 站内的层级（首页 › 工具），只能把每个工具页当孤立页面。分类没有独立
// 页面（首页 chips 只是筛选、无分类 URL），不硬造中间层链接，只给
// 两级：首页 › 当前页（工具名取 tools-config、关于页为「关于」）。
// 首页本身与 404 不挂面包屑（首页无上级、404 不给不存在的页面宣称
// 层级，与 R12b/R12e 移除口径一致）；独立 script#edt-breadcrumb 存放，
// 不进 WebApplication 那份 JSON-LD 的按页改写范围。
const syncBreadcrumb = (to, url) => {
  const tool = url ? getToolByPath(to.path) : null
  const pageName = tool ? tool.name : to.name === 'About' ? '关于' : null
  let el = document.querySelector('#edt-breadcrumb')
  if (!pageName || !url) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('script')
    el.id = 'edt-breadcrumb'
    el.type = 'application/ld+json'
    document.head.appendChild(el)
  }
  el.textContent = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '首页',
          item: SITE_ORIGIN + '/'
        },
        { '@type': 'ListItem', position: 2, name: pageName, item: url }
      ]
    },
    null,
    2
  )
}

// 按当前路由同步 canonical 与 og:url（R12b）：旧版守卫只更新标题/描述，
// canonical 恒为 index.html 写死的首页地址——各工具页在爬虫眼里全是
// 首页的重复页，可能被合并索引。404 页则移除这两项：给不存在的 URL
// 写 canonical 等于宣称它有规范版本，同样误导爬虫。
// R12c 续：同一守卫再同步分享文案 og:title/og:description、
// twitter:title/twitter:description/twitter:url 与 meta[name=title]——
// 旧版它们同样恒为首页写死值（或 SPA 跳转前的上一页残留），分享任何
// 工具页出去，卡片标题与摘要全是首页的。
// robots 指令按页同步（R12g）：index.html 写死 index, follow，守卫此前
// 从不改它——SPA 兜底让未知路径也以 200 返回 404 页内容（软 404），
// 顶着 index, follow 等于明确邀请爬虫收录不存在的页面，与 R12b 给
// 404 移除 canonical 同族。已知路由保持 index, follow，404 改 noindex。
const syncRobots = (to) => {
  let robotsMeta = document.querySelector('meta[name="robots"]')
  if (!robotsMeta) {
    robotsMeta = document.createElement('meta')
    robotsMeta.setAttribute('name', 'robots')
    document.head.appendChild(robotsMeta)
  }
  robotsMeta.setAttribute(
    'content',
    to.name === 'NotFound' ? 'noindex, follow' : 'index, follow'
  )
}

// hreflang 语言版本按页同步（R12ct）：index.html 静态写死两条
// hreflang（zh-CN 与 x-default）恒指首页，与 R12b 修过的 canonical
// 同病——各工具页的语言版本声明全指向首页地址，爬虫会把工具页的
// zh-CN 版本误认成首页；404 页更不该宣称语言版本。已知路由时把
// 两条同步为当前页 URL（本站单语言，两条取值与 canonical 一致），
// 404 时移除，离开 404 时按固定语言清单重建。
const HREFLANGS = ['zh-CN', 'x-default']
const syncHreflang = (to, url) => {
  if (to.name === 'NotFound' || !url) {
    document
      .querySelectorAll('link[rel="alternate"][hreflang]')
      .forEach((el) => el.remove())
    return
  }
  HREFLANGS.forEach((lang) => {
    let el = document.querySelector(
      `link[rel="alternate"][hreflang="${lang}"]`
    )
    if (!el) {
      el = document.createElement('link')
      el.setAttribute('rel', 'alternate')
      el.setAttribute('hreflang', lang)
      document.head.appendChild(el)
    }
    el.setAttribute('href', url)
  })
}

const syncCanonical = (to) => {
  syncRobots(to)
  let linkElement = document.querySelector('link[rel="canonical"]')
  let ogUrlMeta = document.querySelector('meta[property="og:url"]')
  // 分享文案跟随当前页（含 404 页自身的标题/描述，避免残留上一页）
  if (to.meta.title) {
    setMetaAll('og:title', to.meta.title)
    setMetaAll('twitter:title', to.meta.title, 'name')
    setMetaAll('title', to.meta.title, 'name')
  }
  if (to.meta.description) {
    setMetaAll('og:description', to.meta.description)
    setMetaAll('twitter:description', to.meta.description, 'name')
  }
  if (to.name === 'NotFound') {
    linkElement?.remove()
    ogUrlMeta?.remove()
    removeMetaAll('twitter:url')
    syncHreflang(to)
    syncJsonLd(to)
    syncBreadcrumb(to)
    return
  }
  const url = SITE_ORIGIN + (to.path === '/' ? '/' : to.path)
  syncHreflang(to, url)
  syncJsonLd(to, url)
  syncBreadcrumb(to, url)
  if (!linkElement) {
    linkElement = document.createElement('link')
    linkElement.setAttribute('rel', 'canonical')
    document.head.appendChild(linkElement)
  }
  linkElement.setAttribute('href', url)
  if (!ogUrlMeta) {
    ogUrlMeta = document.createElement('meta')
    ogUrlMeta.setAttribute('property', 'og:url')
    document.head.appendChild(ogUrlMeta)
  }
  ogUrlMeta.setAttribute('content', url)
  setMetaAll('twitter:url', url, 'name')
}

// 全局路由守卫 - 设置页面标题和描述
router.beforeEach((to, from, next) => {
  syncCanonical(to)
  // 设置页面标题
  if (to.meta.title) {
    document.title = to.meta.title
  }
  
  // 设置页面描述
  if (to.meta.description) {
    let descriptionMeta = document.querySelector('meta[name="description"]')
    if (!descriptionMeta) {
      descriptionMeta = document.createElement('meta')
      descriptionMeta.name = 'description'
      document.head.appendChild(descriptionMeta)
    }
    descriptionMeta.content = to.meta.description
  }
  
  // 设置关键词（R12f）：无关键词的路由（首页 route meta 与 NotFound）
  // 旧版「有才写、无则不动」会残留上一页工具的关键词——从工具页 SPA
  // 跳到 404，404 页会顶着上个工具的关键词（与 R12c 修过的分享文案
  // 残留同族）。现无关键词时移除该标签；首页挂载后 useSeo 会按其
  // 专属口径重新写入首页关键词，工具/关于页则由本守卫直接写入。
  if (to.meta.keywords) {
    let keywordsMeta = document.querySelector('meta[name="keywords"]')
    if (!keywordsMeta) {
      keywordsMeta = document.createElement('meta')
      keywordsMeta.name = 'keywords'
      document.head.appendChild(keywordsMeta)
    }
    keywordsMeta.content = to.meta.keywords
  } else {
    document.querySelector('meta[name="keywords"]')?.remove()
  }
  
  next()
})

// 访问工具页时记录「最近使用」（本地存储，不上传）
router.afterEach((to) => {
  if (getToolByPath(to.path)) {
    useToolPrefs().recordVisit(to.path)
  }
})

export default router
