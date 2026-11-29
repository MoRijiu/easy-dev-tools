<template>
  <header class="header">
    <div class="container">
      <div class="logo-section">
        <router-link to="/" class="logo">
          <img src="/favicon.svg" alt="" class="logo-icon" />
          <span class="logo-text">极速开发工具箱</span>
        </router-link>
        <div
          ref="dropdownRef"
          class="tools-dropdown"
          @mouseenter="handleMouseEnter"
          @mouseleave="handleMouseLeave"
          @focusout="handleFocusOut"
          @keydown.esc="closeDropdown(true)"
        >
          <button
            ref="triggerRef"
            class="tools-trigger"
            type="button"
            aria-label="全部工具"
            aria-haspopup="true"
            :aria-expanded="showDropdown"
            aria-controls="tools-dropdown-menu"
            title="全部工具"
            @click="toggleDropdown"
          >
            <span class="tools-text">全部工具</span>
          </button>
          <div v-show="showDropdown" id="tools-dropdown-menu" class="dropdown-menu" @mouseenter="handleMouseEnter" @mouseleave="handleMouseLeave">
            <div class="dropdown-content">
              <div v-for="group in toolGroups" :key="group.id" class="tool-group">
                <div class="group-header">
                  <span class="group-icon" aria-hidden="true">{{ group.icon }}</span>
                  <span class="group-name">{{ group.name }}</span>
                </div>
                <div class="group-tools">
                  <router-link
                    v-for="tool in group.tools"
                    :key="tool.id"
                    :to="tool.path"
                    class="tool-item"
                    :class="{ active: isCurrentTool(tool.path) }"
                    @click="closeDropdown(false)"
                  >
                    <span class="tool-icon" aria-hidden="true">{{ tool.icon }}</span>
                    <span class="tool-name">{{ tool.name }}</span>
                  </router-link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <nav class="nav" aria-label="主导航">
        <button
          class="palette-trigger"
          type="button"
          title="搜索工具（Ctrl+K）"
          aria-label="打开命令面板搜索工具，快捷键 Ctrl 加 K"
          @click="openPalette"
        >
          <span aria-hidden="true">⌕</span>
          <span class="palette-trigger-text">搜索工具</span>
          <kbd class="palette-trigger-kbd">Ctrl K</kbd>
        </button>
        <button
          class="theme-toggle"
          type="button"
          :title="`主题：${themeLabel}（点击切换）`"
          :aria-label="`切换主题，当前${themeLabel}`"
          @click="cycle"
        >
          {{ themeIcon }}
        </button>
        <router-link to="/" class="nav-link">首页</router-link>
        <router-link to="/about" class="nav-link">关于</router-link>
        <router-link to="/about#support" class="nav-link support-link">
          <span class="support-icon" aria-hidden="true">☕</span>
          <span>赞赏</span>
        </router-link>
      </nav>
    </div>
  </header>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { toolGroups } from '../router/tools-config'
import { useTheme } from '../composables/useTheme'

const route = useRoute()
const { mode, cycle } = useTheme()
const themeIcon = computed(() => (mode.value === 'dark' ? '🌙' : mode.value === 'light' ? '☀️' : '🖥️'))
const themeLabel = computed(() =>
  mode.value === 'dark' ? '暗色' : mode.value === 'light' ? '亮色' : '跟随系统'
)
const showDropdown = ref(false)
// pinned：点击/键盘打开后钉住，鼠标离开也不关；悬停打开未钉住时移开即关
const pinned = ref(false)
const dropdownRef = ref(null)
const triggerRef = ref(null)
let hideTimeout = null

const clearHideTimeout = () => {
  if (hideTimeout) {
    clearTimeout(hideTimeout)
    hideTimeout = null
  }
}

const handleMouseEnter = () => {
  // 清除之前的隐藏定时器
  clearHideTimeout()
  showDropdown.value = true
}

const handleMouseLeave = () => {
  if (pinned.value) return
  // 焦点仍在下拉内（键盘用户）时不因鼠标离开而关闭
  if (dropdownRef.value?.contains(document.activeElement)) return
  // 延长延迟时间，给用户更多时间移动到下拉菜单
  clearHideTimeout()
  hideTimeout = setTimeout(() => {
    showDropdown.value = false
  }, 300)
}

const toggleDropdown = () => {
  clearHideTimeout()
  if (!showDropdown.value) {
    showDropdown.value = true
    pinned.value = true
  } else if (pinned.value) {
    showDropdown.value = false
    pinned.value = false
  } else {
    // 悬停已打开时点击是「钉住」，不关（否则移入+点击必定误关）
    pinned.value = true
  }
}

const closeDropdown = (refocus) => {
  clearHideTimeout()
  showDropdown.value = false
  pinned.value = false
  if (refocus) triggerRef.value?.focus()
}

// 焦点离开整个下拉区域时关闭（键盘 Tab 走完最后一个链接后自然收起）
const handleFocusOut = (event) => {
  if (!dropdownRef.value?.contains(event.relatedTarget)) {
    closeDropdown(false)
  }
}

// 点击页面其它区域时关闭
const handleDocumentClick = (event) => {
  if (showDropdown.value && !dropdownRef.value?.contains(event.target)) {
    closeDropdown(false)
  }
}
document.addEventListener('click', handleDocumentClick)

watch(
  () => route.path,
  () => closeDropdown(false)
)

onBeforeUnmount(() => {
  clearHideTimeout()
  document.removeEventListener('click', handleDocumentClick)
})

const isCurrentTool = (path) => {
  return route.path === path
}

const openPalette = () => {
  window.dispatchEvent(new Event('edt:open-command-palette'))
}
</script>

<style scoped>
.header {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 100;
  box-shadow: var(--shadow-sm);
}

.container {
  max-width: 1400px;
  margin: 0 auto;
  padding: 0 24px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 64px;
}

.logo-section {
  display: flex;
  align-items: center;
  gap: 24px;
}

.logo {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 20px;
  font-weight: 600;
  color: var(--text);
  cursor: pointer;
  user-select: none;
  text-decoration: none;
  transition: opacity 0.2s;
}

.logo:hover {
  opacity: 0.8;
}

.logo-icon {
  width: 32px;
  height: 32px;
  object-fit: contain;
}

.logo-text {
  letter-spacing: -0.5px;
}

.nav {
  display: flex;
  gap: 32px;
  align-items: center;
}

.palette-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  font-size: 13px;
  color: var(--text-2);
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: 8px;
  transition: all 0.2s;
  white-space: nowrap;
}

.palette-trigger:hover {
  border-color: var(--accent);
  color: var(--text);
}

.palette-trigger-kbd {
  font-family: inherit;
  font-size: 10px;
  color: var(--text-3);
  background: var(--surface);
  border: 1px solid var(--border);
  border-bottom-width: 2px;
  border-radius: 4px;
  padding: 0 4px;
  line-height: 15px;
}

.theme-toggle {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  line-height: 1;
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: 8px;
  transition: all 0.2s;
}

.theme-toggle:hover {
  border-color: var(--accent);
  transform: translateY(-1px);
}

.nav-link {
  color: var(--text-2);
  text-decoration: none;
  font-size: 15px;
  font-weight: 500;
  transition: color 0.2s;
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: 24px;
}

.nav-link:hover {
  color: var(--text);
}

.nav-link.router-link-active {
  color: var(--accent-text);
}

.nav-link.router-link-active::after {
  content: '';
  position: absolute;
  bottom: -20px;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--accent);
}

.support-link {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  background: linear-gradient(135deg, #ffeaa7 0%, #fdcb6e 100%);
  border-radius: 6px;
  color: var(--text-strong) !important;
  font-weight: 600;
  transition: all 0.3s ease;
}

/* 移除赞赏链接的选中下划线 */
.support-link.router-link-active::after {
  display: none;
}

.support-link:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(253, 203, 110, 0.4);
}

.support-icon {
  font-size: 16px;
}

/* 工具下拉菜单 */
.tools-dropdown {
  position: relative;
}

.tools-trigger {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 14px;
  color: var(--text-2);
  font-weight: 500;
}

.tools-trigger:hover {
  background: var(--accent-solid);
  border-color: var(--accent);
  color: #ffffff;
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.3);
}

.tools-icon {
  font-size: 16px;
  font-weight: bold;
  transition: transform 0.2s;
}

.tools-text {
  font-size: 13px;
  white-space: nowrap;
}

.dropdown-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 50%;
  transform: translateX(-50%);
  background: var(--surface);
  border-radius: 12px;
  box-shadow: var(--shadow-md);
  padding: 20px;
  min-width: 400px;
  max-width: 500px;
  max-height: 600px;
  overflow-y: auto;
  z-index: 1000;
  opacity: 1;
  transition: opacity 0.15s ease;
}

/* 创建一个透明的桥接区域，连接按钮和下拉菜单 */
.dropdown-menu::before {
  content: '';
  position: absolute;
  top: -12px;
  left: 0;
  right: 0;
  height: 12px;
  background: transparent;
}


.dropdown-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.tool-group {
  background: var(--bg-softer);
  border-radius: 8px;
  padding: 12px;
}

.group-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}

.group-icon {
  font-size: 18px;
}

.group-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.group-tools {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tool-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 6px;
  text-decoration: none;
  color: var(--text-2);
  font-size: 14px;
  transition: all 0.2s;
  background: transparent;
}

.tool-item:hover {
  background: var(--surface);
  color: var(--accent-text);
  transform: translateX(4px);
}

.tool-item.active {
  background: var(--accent-solid);
  color: #ffffff;
  font-weight: 500;
}

.tool-item.active .tool-icon {
  transform: scale(1.1);
}

.tool-item .tool-icon {
  font-size: 16px;
  transition: transform 0.2s;
}

.tool-item .tool-name {
  flex: 1;
}

@media (max-width: 768px) {
  .container {
    padding: 0 12px;
    height: 56px;
  }

  .logo-section {
    gap: 10px;
    flex: 1;
    min-width: 0;
  }

  .logo {
    font-size: 15px;
    gap: 6px;
    min-width: 0;
  }

  .logo-icon {
    width: 26px;
    height: 26px;
    flex-shrink: 0;
  }

  .logo-text {
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tools-trigger {
    padding: 5px 10px;
    font-size: 12px;
    flex-shrink: 0;
  }

  .tools-icon {
    font-size: 14px;
  }

  .tools-text {
    font-size: 12px;
  }

  .nav {
    gap: 6px;
    flex-shrink: 0;
  }

  .palette-trigger {
    padding: 0 7px;
    height: 28px;
  }

  .palette-trigger-text,
  .palette-trigger-kbd {
    display: none;
  }

  .nav-link {
    font-size: 13px;
    padding: 4px 6px;
    white-space: nowrap;
  }

  .nav-link.router-link-active::after {
    bottom: -14px;
  }

  .support-link {
    padding: 4px 8px;
    font-size: 12px;
  }

  .support-icon {
    font-size: 14px;
  }

  .support-text {
    display: none;
  }

  .dropdown-menu {
    position: fixed;
    top: 56px;
    left: 8px;
    right: 8px;
    min-width: auto;
    max-width: none;
    transform: none;
    max-height: calc(100vh - 70px);
  }

  .dropdown-content {
    gap: 12px;
  }

  .tool-group {
    padding: 10px;
  }

  .group-header {
    margin-bottom: 8px;
    padding-bottom: 6px;
  }

  .tool-item {
    padding: 6px 10px;
    font-size: 13px;
  }
}

/* 超小屏幕适配 */
@media (max-width: 420px) {
  .container {
    padding: 0 8px;
  }

  .logo-section {
    gap: 6px;
  }

  .logo-text {
    font-size: 12px;
  }

  .tools-trigger {
    padding: 4px 6px;
  }

  .tools-text {
    font-size: 11px;
  }

  .nav {
    gap: 4px;
  }

  .nav-link {
    font-size: 11px;
    padding: 3px;
  }

  .support-link {
    padding: 3px 5px;
  }

  .support-icon {
    font-size: 12px;
  }
}

/* 安全区适配：viewport-fit=cover 后内容可延伸到刘海/圆角区域，顶栏用 env() 避开遮挡；
   无安全区的设备 env() 为 0，max()/加法保持原间距不变 */
.header {
  padding-top: env(safe-area-inset-top, 0px);
}

.header .container {
  padding-left: max(24px, env(safe-area-inset-left, 0px));
  padding-right: max(24px, env(safe-area-inset-right, 0px));
}

@media (max-width: 768px) {
  .header .container {
    padding-left: max(12px, env(safe-area-inset-left, 0px));
    padding-right: max(12px, env(safe-area-inset-right, 0px));
  }
}

@media (max-width: 420px) {
  .header .container {
    padding-left: max(8px, env(safe-area-inset-left, 0px));
    padding-right: max(8px, env(safe-area-inset-right, 0px));
  }
}
</style>
