# 代码优化盘点（R10a，2026-11-28）

R10 代码优化阶段的起点盘点：摸清重复逻辑、大组件、产物基线与死代码，为后续收敛定序。所有优化以**行为等价**为前提，每批迁移都要有回归冒烟与体积对比证据。

## 规模基线

- `src` 代码文件 170 个、约 38,084 行；工具组件 72 个、合计 17,624 行（均 245 行）。
- 最大文件：`src/router/tools-config.js` 1,172 行（工具元数据，属数据文件）；其后是 ImageConverter 1,010 行、ImageCompress 908 行、QrcodeGenerator 859 行、HashCalculator 742 行、UnitConverter 673 行、Header 647 行、TimestampConverter 626 行、AesEncryption 589 行、MarkdownEditor 561 行、PasswordGenerator 560 行、ColorConverter 555 行。
- 产物基线（2026-11-28 test 构建，exit=0）：dist 共 1,979,129 B / 178 个文件；JS 1,370,961 B / 88 个分块，CSS 240,726 B / 78 个文件。最大分块：QrcodeDecoder 145,546 B（jsQR，已按路由懒加载）、vue-vendor 99,794 B、主包 index 90,940 B（gzip 约 28.5 KB）。

## 重复逻辑清单（R10b 对象）

1. **状态消息自管**：71/72 个工具各自维护 `statusMessage`/`statusType` 两个 ref；展示层已统一用 ToolStatusMessage 组件，但状态写入与「2 秒后只清自己这条消息」的守卫写法（先存 `ownMsg` 再在 setTimeout 里比对）在各工具手抄多份（ColorConverter 一文件内就出现 3 处）。→ 抽 `useStatusMessage()` composable 统一提供 `showSuccess/showError/info` 与守卫式自动清除。
2. **复制逻辑自管**：69 个文件直调 `navigator.clipboard.writeText`（共 74 处），55 个工具各自定义 copy/copyText 函数，try/catch 后写状态消息的骨架高度同构；全仓无 execCommand 回退（失败统一提示手动复制，口径一致，保持）。→ 抽 `useClipboard()`（或 `copyText(text, okMsg)` 工具函数）与 useStatusMessage 组合，迁移后删除各工具手抄骨架。
3. **下载逻辑自管**：9 个文件用 `URL.createObjectURL` + 临时 `<a download>` + click + revoke 的同构写法（共 10 处），ImageCompress/ImageConverter 还各自维护批量下载定时器数组。→ 抽 `downloadBlob/downloadText` 工具函数收敛。
4. **防抖/定时器零散**：setTimeout 共 31 处分布在 20 个文件（输入防抖、状态守卫、时钟、弹幕、批量下载间隔），命名各异（debounceTimer/inputTimer/liveTimer 等）。状态守卫部分随第 1 项收敛；输入防抖视 R10d 核查结果再决定是否抽 `useDebouncedRef` 类工具，不强行统一时钟/动画类定时器。

## 重复 CSS（R10e 对象）

- 72 个工具的 scoped 样式合计 5,047 行；`h1` 与 `.description` 两条规则在 72 个工具里逐个重复定义（标题字号/居中/描述文案样式同构），容器 `.xxx { max-width: 1400px; margin: 0 auto; padding: 20px; }` 亦大面积同构。→ 公共版式规则上收到全局样式，工具内只留差异样式；迁移时逐页截图比对防视觉漂移。

## 死代码与导出面

- **死文件：无。** 按静态 import + 动态 import + `@` 别名解析全仓 import 图，169 个代码文件全部被引用。
- **导出面偏宽**：utils 各模块约 238 个导出符号未被任何其他模块引用，多为模块内部常量（如各类 MAX_* 上限）与内部辅助函数。它们不是死代码（模块内部在用），但对外暴露面过大。→ R10e 时逐个核实，确认仅内部使用的改为模块私有（去掉 export），降低误用面；此项低优先、无行为变化。

## 运行时关注点（R10d 对象）

- Danmaku 弹幕渲染（定时器/动画帧与 DOM 数量）、MarkdownEditor 的多处 setTimeout、HashCalculator 大文本哈希、ImageCompress/ImageConverter 的批量处理与定时器清理，逐项核查后再定优化动作。

## 定序（R10 后续台阶）

- **R10b1**：新增 `useStatusMessage` + `useClipboard`，试点迁移含守卫写法的代表工具（JsonFormatter、ColorConverter、PasswordGenerator、BaseConverter、HashCalculator、MarkdownEditor），冒烟验证等价后合入。
- **R10b2**：迁移 converter 组其余工具的 status + copy。
- **R10b3**：迁移 text 组其余工具的 status + copy。
- **R10b4**：迁移 crypto/generator/image 组；`downloadBlob/downloadText` 收敛 9 个文件的下载写法。
- **R10c**：产物优化——主包 90.9 KB 构成分析（tools-config 元数据与首屏代码同包问题）、按分析结果调整分块，给出优化前后体积对比。
- **R10d**：运行时性能核查（见上「运行时关注点」），逐项给结论或修复。
- **R10e**：重复 CSS 上收与导出面收敛收尾，逐页截图比对。

## R10b1 落地（2026-11-28）

- 新增 `src/composables/useStatusMessage.js`：统一 `statusMessage/statusType` 与守卫式自动清除（存 ownMsg、到期比对仍是自己这条才清文本、类型不动；不取消先前待发定时器，与旧手抄行为一致；卸载时清理待发定时器）。
- 新增 `src/composables/useClipboard.js`：统一 `copyToClipboard`（只返回布尔）与 `copyText`（复制并按旧文案回写成功/失败状态、可选守卫清除）；不加 execCommand 回退，保持全仓失败提示口径。
- 试点迁移 6 个工具：JsonFormatter、ColorConverter、PasswordGenerator、BaseConverter、HashCalculator、MarkdownEditor。各工具专属的错误原文留存与 aria 关联计算（inputErrorText/genError/compErrorText/fileErrorText 等）保持原样，只替换状态写入与复制骨架；迁移后 6 文件已无直调 `navigator.clipboard`。
- 等价口径：成功/失败文案逐字保留；原本带 2 秒守卫清除的消息继续带、原本常驻的消息继续常驻；ColorConverter 复制失败文案「✗ 复制失败」与 HashCalculator 的同名文案通过 failMsg 参数保留，未被统一文案覆盖。

## R10b2 落地（2026-11-28）

- converter 组其余 25 个工具全部迁移到 `useStatusMessage` + `useClipboard`：Chmod、Cidr、ColorContrast、Cron、CssBoxShadow、CssFormatter、CssGradient、CssUnit、DataSize、DateCalculator、DockerRun、EnvJson、HtmlFormatter、IpAddress、JsonCsv、JsonToTypescript、RmbCapital、Semver、SqlFormatter、Timestamp、Timezone、TomlJson、Unit、XmlFormatter、YamlJson。迁移后 converter 组已无直调 `navigator.clipboard` 的文件。
- 等价口径：成功/失败文案逐字保留——时区转换的无符号文案（已复制到剪贴板/复制失败，请手动选择复制）、时间戳与单位换算的 2 秒守卫清除 + 短失败文案（✗ 复制失败）、Semver 初始 statusType=info 均通过参数或初始值保留；各工具专属错误原文留存与 aria 关联（setInputError 等）原样保留。
- 体积：test 构建 dist 1,977,626 B / 179 文件（R10b1 后 1,978,599 B，−973 B）。

## R10b4 落地（2026-11-28）

- crypto/generator/image 三组其余 16 个工具全部迁移到 `useStatusMessage` + `useClipboard`：Aes、Hmac、JwtDecoder、JwtEncoder、PasswordStrength、Lorem、Nanoid、QrcodeGenerator、RandomNumber、Ulid、UuidGenerator、UuidParser、ImageCompress、ImageConverter、QrcodeDecoder，以及双状态区的 Snowflake（解析/生成各用一个 useStatusMessage 实例、互不干扰）。至此全仓工具已无直调 `navigator.clipboard.writeText`、无手抄 statusMessage/statusType 双 ref（QrcodeDecoder 的 clipboard.read 读剪贴板图片属功能本身，保留）。
- 新增 `src/composables/useDownload.js`（downloadBlob/downloadText/downloadUrl），收敛 9 个文件的下载写法共 10 处：Lorem、UuidGenerator、PasswordGenerator、QrcodeGenerator（data URL）、ImageCompress、ImageConverter、JsonFormatter、MarkdownEditor（两处）、TextDiff。QrcodeDecoder 的图片预览 createObjectURL 非下载用途，保留原样。
- 等价口径：文案逐字保留——无符号文案组（已复制到剪贴板/复制失败，请手动选择复制）经 failMsg 保留、AES 复制的 2 秒守卫清除与短失败文案、UUID 的 2500ms 成功守卫清除（本地 showStatus 改为 composable 薄包装）、Lorem 复制失败静默（只用底层 copyToClipboard 返回布尔、不回写失败状态）、各工具 setInputError 与专属错误原文/aria 关联原样保留。
- 体积：test 构建 dist 1,976,755 B / 180 文件（R10b3 后 1,976,928 B / 179 文件，−173 B / +1 文件为 useDownload 分块）。

## R10c 落地（2026-11-28）

- 主包构成分析（基线 main@8fef36c test 构建，入口 index 91,233 B / vite 报告 gzip 29.15 kB）：入口静态图含 App/MainLayout/Header/Footer/Home + tools-config 元数据（首屏必需）之外，还混入了非首屏代码——About（512 行）、NotFound（123 行）两个路由页被 router 静态导入、默认隐藏的 CommandPalette（395 行）被 MainLayout 静态导入，三者及其 CSS 全压在首屏入口里。
- 调整：About/NotFound 改路由懒加载（`() => import()`，与 72 个工具页同口径）；CommandPalette 改 `defineAsyncComponent` 异步组件（布局渲染时即并行加载分块，挂载仅后移一个分块往返，Ctrl+K/`/`/Header 按钮唤起行为不变）。Home 为首屏保持静态；tools-config 元数据被首页/Header/搜索同步依赖，拆独立 chunk 不减首屏字节、只增往返，结论是不拆。
- 体积对比：入口 index 91,233 → 78,440 B（−12,793 B / −14.0%），vite 报告 gzip 29.15 → 25.29 kB（−13.2%）；新增 About 6,965 B、CommandPalette 5,405 B、NotFound 1,408 B 三个按需 JS 分块及各自 CSS 分块。dist 总量 1,976,755 → 1,979,390 B（+2,635 B / +6 文件）——分块包装与 CSS 拆分开销，换首屏入口净减，属预期取舍。
- 等价证据：无头 Chrome 冒烟 11/11（脚本 edt-r10c-smoke.js：首页渲染/无溢出、Ctrl+K 打开面板、输 json 首项与 Enter 跳转、/about 渲染与标题、未知深路径落 404 页、工具页正常、320px 无溢出、无 pageerror）。

## R10d 落地（2026-11-28，运行时性能逐项核查）

- **Danmaku（有问题，已改）**：渲染方式本身已是 CSS transform 动画（无 JS 逐帧改样式），问题在 DOM 量——每行把全部 72 个工具重复 3 遍、三行 × 两份无缝复制共 1,296 个链接。单份 72 个工具宽度已远超容器，无缝滚动只需两份相同内容，重复 3 遍纯属多余。改每份只放 1 遍：链接 1,296 → 432（−66%）；行宽缩为 1/3、动画时长同步除以 3，滚动线速度不变。另把弹幕项 `transition: all` 收窄到 hover 实际变化的四个属性。
- **MarkdownEditor（有问题，已改）**：台账所说「多处 setTimeout」已不存在——状态消息定时器在 R10b1 已收敛到 useStatusMessage，本文件只剩同步滚动的 requestAnimationFrame（防回环、合理，保留）。真正开销是预览无防抖：每敲一键全量 renderMarkdown 并整块替换预览 DOM。改 120ms 防抖渲染（连续输入只渲染最终文本，停顿后结果与旧版逐字一致）；复制/导出 HTML 改按当前文本现算，不用可能滞后的预览值；卸载清理防抖定时器。
- **HashCalculator（有问题，已改）**：`digestAll` 旧版逐个 await 串行算各算法，改 Promise.all 并发、按入参顺序组装（键序与值经 Node 独立向量核对与串行版/Node crypto 完全一致，含 100k 字符大文本）；`textStats` 旧版每敲一键都把全文 encode 一遍只为取字节数，改按码点算术求 UTF-8 字节长，免去整份分配（孤立代理项等边界已与 TextEncoder 核对）。已有的 250ms 输入防抖与序号防竞态守卫核查无误，保留。
- **ImageCompress / ImageConverter（有问题，已改）**：① 预览旧版用 FileReader 读成 base64 data URL（比原文件大约 1/3 的字符串常驻内存），改 `URL.createObjectURL(file)` 引用式预览，解码与压缩/转换结果不变；ObjectURL 在条目移除、清空、组件卸载、探针加载失败时配对 revoke。② 批量下载定时器旧版只在「再次下载全部」与卸载时清理，移除/清空不清——到期会按旧下标取图，列表变短取到 undefined 报错、变位下错图；两工具现统一抽 `clearDownloadTimers()` 供下载全部/移除/清空/卸载共用，`downloadImage` 加空守卫。③ 批量压缩/转换的逐张串行 await 核查合理（并行会同时解码多张大图、内存峰值更高），保留不动。

## R10e1 落地（2026-11-28，重复 CSS 上收）

- 盘点复核：72 个工具的四组规则逐字同构——外层容器 `max-width: 1400px; margin: 0 auto; padding: 20px`、标题 `h1`、`.description`、`.tool-container` 基础规则；响应式 `h1 2rem` + `.tool-container padding 20px` 在 66 个工具里同为 640px 断点，另 5 个工具为 760/768px 断点（Unit/ImageCompress/ImageConverter/Encoding/Morse），QrcodeGenerator 无响应式组。
- 上收：四组基础规则 + 640px 响应式组移入 `src/style.css` 一份，工具页 scoped 中删除（72 文件共删 727 行量级）。全局选择器以工具页共同结构定位（主内容区直下、含 `.tool-container` 子元素的根元素），首页/关于/404 根元素无此子元素、不受影响；祖先段用 `:where()` 压低优先级，使 5 个保留在 scoped 里的 760/768px 响应式规则仍能覆盖全局 640px 规则，断点行为与上收前逐字一致。
- R10e 拆分：本轮为 R10e1（CSS 上收）；utils 导出面收敛列为 R10e2 下一轮（逐个核实仅内部使用的导出改私有，低优先、无行为变化）。
- 等价证据：test 构建 exit=0，dist 1,979,911 → 1,946,107 B（−33,804 B，文件数 186 不变，CSS 重复消除）。无头 Chrome 计算样式冒烟 12/12（脚本 edt-r10e-smoke.js）：桌面工具页 h1 40px/居中/mb10、描述 17.6px/mb30、卡 padding 30px/圆角 12px、外层 padding 20px/max-width 1400px 与上收前一致；700px 时 640 断点工具回到桌面尺寸、768 断点 Unit 工具仍 32px/padding 20px（scoped 宽断点规则胜出）；390px 两类均为 32px/padding 20px；首页 h1 保持 36px 未被上收规则污染；无溢出、无 pageerror。
- 一处刻意的一致性修正：QrcodeGenerator 原是 72 个工具里唯一没有响应式组的，上收后它在 ≤640px 也获得与其余 71 个工具相同的 h1 32px / 卡 padding 20px（桌面无变化）。

## R10e2 落地（2026-11-28，utils 导出面收敛）

- 精确审计（静态 import 图，含 `@` 别名与 utils 内部相对路径 import）：utils 共 609 个导出符号，307 个被外部引用，282 个仅模块内部使用，20 个无处使用。审计中途修正一处口径——相对路径跨模块 import（如 dockerRun 引 curlParse 的 tokenizeShell、多个模块引 jsonFormat 的 parseJsonDetailed）最初漏计，险些误伤 8 个跨模块符号，修正后定版。
- 仅内部使用 282 个：去掉 `export` 改模块私有（含 cssShadow 的 re-export 列表移除 formatCssColor 一项，parseCssColor 的对外转发保留）。变换后复查：导出 307 个且全部被外部引用，仅内部/无处使用均为 0。
- 无处使用 20 个：均为从未被任何代码调用的小包装/常量（baseConvert.convertAll、ulid.generateUlid 与 isValidUlid、uuidGenerate.generateUuidV7、semver.isValidSemver、urlCodec.URL_ENCODE_MODES 等），连同定义一并删除（同名符号在其他模块的同名导出经逐文件核实不受影响，如 unitConvert.convertAll 仍在用、保留）。
- 等价证据：构建期 Rollup 对缺失 import 名会直接报错，test 构建 exit=0 即证明 307 个保留导出与全部 import 对齐；dist 1,946,107 B / 186 文件与 R10e1 逐字相同（未用导出原本就被 tree-shaking 剔除，去 export 不改变产物）。Node 直载 72 个 utils 模块全成功，关键向量 8/8（进制 255→ff、命名转换、JSON/CSV 往返、SemVer 比较、ULID 批量、UUID 解析、单位换算、Luhn 校验）；无头 Chrome 页面冒烟 12/12、无 pageerror。
- R10e 至此收官（CSS 上收 + 导出面收敛）；R10 代码优化队列全部完成，后续新台阶待定（新功能继续暂停，遵阶段口径）。

## R10f 盘点续项（2026-11-28，composables/views 层与 tools-config）

R10e 收官后对剩余优化面再盘点（脚本 r10f-inventory，台账存档）：src 共 172 个代码文件、36,978 行；工具组件 72 个、16,789 行（R10a 时 17,624 行，R10b–R10e 累计净减约 835 行）。

- **composables 层已收敛到位**：现有 6 个 composable（useStatusMessage/useClipboard/useDownload/useSeo/useTheme/useToolPrefs）覆盖状态、复制、下载、SEO、主题与收藏。工具内 `setTimeout` 只剩 9 个文件 10 处（批量下载间隔、二维码生成防抖、摩尔斯播放、时间戳时钟等），语义各异且多已在 R10d 核查合理，硬抽 `useDebouncedRef` 收益低、风险高，结论**不做**。输入错误关联（aria-invalid/describedby）在 66 个工具出现 606 处，但每处绑定各自的字段与错误原文，属 R9az–R9bk 的逐字段口径，不存在可安全共享的骨架，结论**不抽象**。
- **第二波重复 CSS（R10g 对象）**：R10e1 上收基础版式后，工具 scoped 样式仍有 4,310 行，其中 38 条规则在 ≥5 个工具里逐字重复——`.btn` 基础样式 20 处、`.btn.ghost` 23 处、`.error` 21 处、`.chip` 14 处、`.block` 12 处、`.panes` 双栏布局 11 处等。注意全局样式已有 `.btn` 兜底（R9av），scoped 里的同名规则多为冗余复写；逐条核对与全局同值者删除、仅数值不同者保留，并按规则族分两批做（按钮/错误族一批、布局/表格族一批），每批以计算样式冒烟保等价。
- **tools-config 数据体积（R10h 对象）**：配置源文件 57,851 B（gzip 13,650 B），其中每工具的 `meta`（title/description/keywords）共 72 段、14,965 B，约占 26%；`aliases` 4,267 B。meta 只在进入对应工具页设置 SEO 时才需要，首页、Header 与搜索同步依赖的是 id/name/path/description/aliases。R10h 先做拆分原型并实测入口收益（当前入口 78,425 B / gzip 25,276 B）：若 meta 改为按 id 的独立映射并在路由守卫里查表，源数据仍在同一文件则无收益，必须评估独立分块 + 守卫同步可达的组织方式；收益不足 5% 或需改异步守卫则放弃并记录结论，不为拆而拆。
- **大组件拆分暂缓**：ImageConverter 990 行、ImageCompress 892 行、QrcodeGenerator 835 行主要是模板+样式+单一职责逻辑，拆子组件纯结构搬家、回归面大且无用户收益，暂缓；待后续真要改这三个工具时顺带拆，不单独立项。
- **定序**：R10g1 按钮/错误族重复 CSS 收敛 → R10g2 布局/表格族重复 CSS 收敛 → R10h tools-config meta 拆分评估（原型 + 实测 + 结论） → R10i R10 收官核查（全量构建体积对比 R10a 基线、冒烟总回归、OPTIMIZATION.md 总结）。新功能继续暂停，遵阶段口径。

## R10g1 落地（2026-11-28，按钮/错误族重复 CSS 收敛）

- 上收三族逐字重复规则到 `src/style.css`（锚点与 R10e 同口径、只作用于工具页）：`.btn.ghost`（23 个工具）、`.error`（21 个）、`.chip`（14 个），工具 scoped 内共删除 68 条（另含 `.btn:disabled` 10 条，见下）。异值定义的工具（Chmod 的 `.chip`、HashCalculator 的 `.error` 等 15 处）保留 scoped、优先级高于上收规则，行为不变；全仓核查三族均无「模板使用但未定义」的文件，上收不改变任何现存元素外观。
- `.btn.ghost` 的锚点祖先段不用 `:where()`：需压过同文件保留的 scoped `.btn` 基础式（data-v 属性选择器同为 (0,2,0) 时靠加载顺序会输），实测幽灵按钮底色与上收前一致。
- `.btn:disabled` 逐字副本（10 个）与全局 `.btn:disabled` 同值、直接删除；但带 scoped `.btn` 的工具里分块 CSS 靠后加载使 `.btn` 的 `cursor: pointer` 压过全局 disabled 规则，补一条锚定强化规则 `button.btn:disabled`（特异性 (0,2,1)，高于 scoped `.btn`、低于个别工具保留的异值 scoped `.btn:disabled`），禁用光标与删除前一致。
- `.btn` 基础式（20 个工具逐字）**不上收**：另有 44 个工具未定义 `.btn`、靠全局兜底 + `.btn-primary` 等变体色（或 ToolToolbar 的 :deep 规则），全局改成强调底基础式会污染其外观（如颜色转换「解析」钮的尺寸与底色），收益不抵风险，维持现状并记录结论。
- 等价证据：基线与新构建两轮无头 Chrome 计算样式探针（脚本 edt-r10g1-probe.js，合成元素复制根元素 data-v 属性以命中 scoped 规则）——4 个全中工具页（JsonEscape/Timezone/Luhn/QrcodeDecoder）五项探针与真实 `.btn.ghost`/`.chip` 元素计算样式逐项一致；对照页（Chmod 异值 chip、ColorConverter 全局兜底、JsonFormatter 工具栏）真实元素零变化（剩余差异仅为对照页模板从不使用的类的合成元素，属上收规则的预期覆盖面）；另 8 路由 × 桌面/390px 巡检无溢出、无 pageerror。
- 体积：test 构建 exit=0，dist 1,946,107 → 1,940,082 B（−6,025 B，186 文件不变）。
- 下一步 R10g2：布局/表格族重复 CSS 收敛（`.panes`/`.row`/`.text-input`/`table`/`.kv` 等）。

## R10g2 落地（2026-11-28，布局/表格族重复 CSS 收敛）

- 精确统计（脚本逐条比对 scoped 规则块）：布局/表格族逐字重复 ≥5 工具的有 `.panes` 11（+640px 响应式 11）、`.block` 12、`.row` 居中变体 10、`.text-input` 9、`.table-wrap` 两变体各 6、`.kv th/td` 合并规则 5、`.kv code` 5、`.stats` 顶距变体 5 等。
- 实际上收三族到 `src/style.css`（锚点与 R10e 同口径、`:where()` 压低优先级）：`.panes`（11 工具，含响应式）、`.table-wrap` 无边距变体（6 工具）、`.kv code`（5 工具），工具 scoped 内共删除 33 条。全仓核查三族均无「模板使用但未定义」的工具页；`.table-wrap` 带 margin 变体（6 工具）声明的 overflow-x 与全局同值、margin 未被全局声明，不受影响；其余 3 个 `.kv` 工具的表格内无 code 元素。
- **五族经探针实证后撤下、不上收**（与 R10g1 对 `.btn` 基础式的处理同口径）：`.row`/`.block`/`.stats` 的异值变体是「少声明属性」的部分变体，全局规则多出的属性会加法漏入——AsciiTable 真实 `.row` 元素探针 margin-bottom 0→10px 实证（flex-end 变体不声明 margin-bottom），DateCalculator 的 `.block` 只有 margin-bottom: 20px、JsonToTypescript 的 `.stats` 只有 margin-left/color，同理会被漏入 flex/字号/顶距；`.kv th/td` 的 border 会漏入 QrcodeDecoder/LuhnChecker/UlidTool 的无边框键值表（三者 scoped 单元格规则均不声明 border）；`.text-input` 另有 4 个工具在 ToolEditorPanel 内以 `:deep(.text-input)` 使用同名类，全局 border-radius 等非冲突属性会漏入面板上下文。`textarea`/`table` 元素规则使用面远超定义面（44/多工具），同样不上收。均维持现状并记录结论。
- 等价证据：基线与新构建两轮无头 Chrome 计算样式探针（脚本 edt-r10g2-probe.js，12 路由 × 桌面/390px）——真实元素计算样式 diff 为 0（含回滚三族的对照页 AsciiTable 真实 `.row`、DateCalculator 真实 `.block`、JsonToTypescript 真实 `.stats`、QrcodeDecoder 真实 `.kv th/td`）；全中工具的合成探针（CssFormatter/JsonCsv/LineTools 的 `.panes` 桌面双栏与 390px 单栏、Timezone/AsciiTable 的 `.table-wrap`、Cidr/CurlParser 的 `.kv code`）逐项一致；剩余合成差异仅出现在模板从不使用该类的页面，属上收规则的预期覆盖面（同 R10g1 口径）；12 路由双视口无溢出、无 pageerror。
- 体积：test 构建 exit=0，dist 1,940,082 → 1,938,245 B（−1,837 B，186 文件不变）。
- 下一步 R10h：tools-config meta 拆分评估（原型 + 实测 + 结论）。

## R10h 评估（2026-11-28，tools-config meta 拆分：放弃，记录结论）

按 R10f 预设标准做原型实测：收益不足 5% 或需改异步守卫则放弃。基线（main@56fc755，test 构建 exit=0）：入口 `index` 78,425 B / gzip 24,798 B，dist 1,938,245 B / 186 文件。原型脚本把 72 段 `meta`（title/description/keywords）抽成按 id 索引的独立模块 `tools-meta.js`（24,027 B 源文件），分别实测三种组织方式，原型分支已丢弃、不合入：

- **静态同图拆文件**：meta 独立文件但仍被路由静态导入，Rollup 直接内联回入口——入口 79,066 B（+641 B / +0.8%），gzip 26,315 B（+6.1%）。按 id 索引多出一层键名开销，拆文件本身无收益。
- **manualChunks 强制分块 + 同步导入**：入口降至 56,227 B，但 meta 分块 23,145 B 为入口的静态依赖，浏览器执行入口前必须先加载它；首屏合计 79,372 B（+947 B / +1.2%）、gzip 合计 26,341 B（+6.2%），还多一次请求。入口文件变小只是账面搬家，首屏字节不减反增。
- **异步守卫拆分**：路由守卫改为 `async` + 动态导入 meta 分块后，入口单独降至 56,055 B（−28.5%）/ gzip 18,962 B（−23.5%），仅首页访问受益；但任何工具页导航都要先等 meta 分块（23,156 B）加载完才放行，工具访问合计反而 +786 B / gzip +1,564 B，并串行延迟工具组件的加载；且 `searchTools` 同步依赖 `meta.keywords` 做搜索命中——344 个关键词词条中有 194 个只出现在 meta.keywords 里（72 个工具全部受影响），异步化要么丢这部分搜索命中、要么把 keywords 留在主配置里（收益随之缩水）；meta 分块加载失败时 SEO 信息还会静默缺失。此方案命中预设的「需改异步守卫」放弃条件。

结论：**不拆分，维持现状**。meta 与工具配置同文件同步可达是当前组织下的最优解；入口体积若再优化，应从其他构成入手而非 meta。下一步 R10i：R10 收官核查（全量构建体积对比 R10a 基线、冒烟总回归、本文件总结）。

## R10i 收官核查（2026-11-28，R10 总结）

R10 代码优化阶段（R10a–R10i，PR #204–#217）至此收官。本轮只做核查与总结、不改行为代码：全量构建体积对比 R10a 基线、72 工具总回归冒烟、各项收敛结论复查。

### 体积对比（test 构建，exit=0）

| 指标 | R10a 基线 | R10i 收官 | 变化 |
| --- | --- | --- | --- |
| dist 总量 | 1,979,129 B / 178 文件 | 1,938,245 B / 186 文件 | −40,884 B（−2.1%） |
| JS 总量 | 1,370,961 B / 88 分块 | 1,371,688 B / 93 分块 | +727 B（共享 composable 与懒加载分块开销） |
| CSS 总量 | 240,726 B / 78 文件 | 199,115 B / 81 文件 | −41,611 B（−17.3%，重复 CSS 上收净收益） |
| 入口主包 | 90,940 B（gzip 约 28.5 KB） | 78,425 B（gzip 25,269 B） | −12,515 B（−13.8%） |
| 源码（vue/js 口径） | 170 文件 / 约 38,084 行 | 172 文件 / 36,879 行 | 文件 +2（新 composable 等）、行数 −1,205 |
| 工具组件 | 72 个 / 17,624 行 | 72 个 / 16,762 行 | −862 行 |
| 工具 scoped CSS | 5,047 行 | 4,211 行 | −836 行（另有基础上收规则移入全局一份） |

dist 文件数增加是 R10c 懒加载拆分（About/NotFound/CommandPalette 按需分块）的预期取舍：首屏入口净减、总量仍下降。

### 收敛结论复查

- **共享逻辑**：`navigator.clipboard.writeText` 全仓只剩 `useClipboard.js` 一处实现（QrcodeDecoder 的 `clipboard.read` 读图属功能本身保留）；状态消息、下载分别收敛到 `useStatusMessage` / `useDownload`，72 工具已无手抄 status 双 ref。
- **导出面**：utils 共 307 个导出符号、全部被外部引用，仅内部使用与无处使用均为 0（R10e2 审计脚本复查一致）。
- **重复 CSS**：已上收的规则族（基础版式、`.btn.ghost` / `.error` / `.chip`、`.panes` / `.table-wrap` / `.kv code`）维持一份全局定义；剩余逐字重复 ≥5 的 30 条均为已实证不上收者（`.btn` 基础式、`.row` / `.block` / `.stats` 等部分变体、`.kv th/td`、`.text-input` 等，理由见 R10g1/R10g2 记录），维持现状是结论而非遗漏。
- **明确放弃项**：tools-config meta 拆分（R10h 三原型实测首屏不减反增）、防抖 composable 硬抽与大组件拆分（R10f 评估收益低、风险高），均已记录结论、不再重复尝试。

### 总回归证据

- 无头 Chrome 总回归冒烟 9/9（脚本 edt-r10i-smoke.js）：首页含 72 工具与 Danmaku 432 链接（R10d 口径）、72 工具桌面 h1 与无溢出全扫、72 工具 390px 移动无溢出全扫、Ctrl+K 命令面板、About 与 404 懒加载页渲染、全程无 pageerror。
- R10 期间各批的等价冒烟（R10b1–R10b4 共 68 项、R10c 11 项、R10d 16 项、R10e 24 项、R10g 计算样式探针）均已在各批记录，本轮总回归与之互证。

### R10 阶段结论

行为等价前提下，R10 共完成：共享逻辑收敛（b1–b4）、入口分块优化（c）、运行时性能四项修复（d）、重复 CSS 两波上收与导出面收敛（e/g）、两轮盘点与一项实测放弃（f/h）。后续若再优化，应基于新的实测瓶颈立项，不再做无证据的搬家式重构；新功能继续按产品阶段口径等待拍板。

## R11a 落地（2026-11-28，About 赞赏码图片按展示尺寸优化）

R10 收官后小盘点发现的图片权重问题：About 页两张赞赏码图展示尺寸仅 160px（移动端 180px），源图却为 668×668 / 464×464，合计 196,993 B，是 About 懒加载页最重的资产。

- 处理：两图等比缩到 360×360（展示尺寸的 2 倍，覆盖高清屏），JPEG quality 88 重编码。zfb-qr.jpg 152,766 → 44,333 B，wx-qr.jpg 44,227 → 38,768 B，合计 196,993 → 83,101 B（−113,892 B / −57.8%）。
- 等价证据（扫码内容不变是硬条件）：用项目自身依赖 jsQR（与站内二维码解码工具同一解码器）对优化前后四张图逐一解码，两张码的解码文本长度与内容逐字一致；尺寸外无任何代码/样式改动，About 页渲染与布局不变。
- 未动项：og-image.png / twitter-image.png 为 1200×630 社交分享标准尺寸且两文件内容相同属不同 URL 的预期副本，保留；其余分块体积维持 R10i 收官基线，无新瓶颈。
- 后续 R11 候选（有实测瓶颈再立项）：大组件拆分仍暂缓（R10f 结论）；新功能继续按阶段口径等待拍板。

## R11b 落地（2026-11-28，零引用死资产清理）

R11 小盘点续项：逐个核查 `public/` 与 `src/assets/` 静态资产的引用情况，发现三个自初始提交起从未被任何代码引用的文件。

- 删除 `public/logo.svg`（2,806 B）：全仓源码、`index.html` 与 git 全部历史中均无引用；站内 Header/Footer 的品牌图标实际使用的是 `/favicon.svg`，该文件只是随 `public/` 原样拷贝进 dist 发布。
- 删除 `public/vite.svg`（1,497 B）与 `src/assets/vue.svg`（496 B）：Vite/Vue 脚手架默认残留，全仓零引用（`vue.svg` 未被 import、不进产物；`vite.svg` 随 `public/` 进 dist）。
- 等价证据：删除前以文件名对全仓（含 `index.html`、全部 `.vue`/`.js`/`.css`）与 `git log --all -S` 历史检索，三文件引用数均为 0；删除后 test 构建 exit=0，dist 由 1,824,353 B / 186 文件降至 1,820,050 B / 184 文件（−4,303 B，与两张 public 死图字节数逐字吻合），`favicon.svg`、`apple-touch-icon.png`、`og-image.png` 等在用资产仍在产物中，页面冒烟无异常。三文件均可从 git 历史随时恢复。
- 后续 R11 候选（有实测瓶颈再立项）：大组件拆分仍暂缓（R10f 结论）；新功能继续按阶段口径等待拍板。

## R11c 落地（2026-11-28，移除首页弹幕手动暂停按钮）

产品决定项：首页弹幕的「暂停滚动 / 继续滚动」手动按钮用处不大，予以移除。

- 删除 `Danmaku.vue` 的切换按钮（含 `aria-pressed` / `aria-label` 与点击状态）、`paused` 状态 ref、行上的 `is-paused` 类绑定，以及 `.danmaku-toggle` 与 `.danmaku-row.is-paused` 两组样式。
- 保留两条暂停通道不变：桌面 `(hover: hover) and (pointer: fine)` 悬停自动暂停、`prefers-reduced-motion: reduce` 时 `animation: none` 直接静止；弹幕行数、每行内容与动画时长逻辑未动，链接仍为 432 个。
- 同步修订 `docs/DESIGN.md`「自动移动内容的暂停通道」约定：手动开关口径改为已移除、不要再加回。

## R11d 落地（2026-11-28，删除从未生效的 .htaccess 死配置）

R11 小盘点续项：核查 `public/` 随产物发布的文件时，发现一份只对 Apache 服务器生效的 `.htaccess`。

- 删除 `public/.htaccess`（1,955 B）：自初始提交起随 `public/` 原样拷贝进 dist 发布，但本站的托管与回源环境均不读取 Apache 配置，其中的 SPA 回退、缓存与安全响应头规则从未生效（这些行为由实际托管侧配置承担），留着只会误导后来者以为改它能改变线上行为。
- 等价证据：删除前以文件名与内容关键词对全仓（含 `index.html`、全部源码与文档）与 `git log --all -S` 历史检索，引用数为 0、历史仅初始提交引入；删除后 test 构建 exit=0，dist 由 1,819,080 B / 184 文件降至 1,817,125 B / 183 文件（−1,955 B，与该文件字节数逐字吻合），其余资产与分块不变，页面冒烟无异常。该文件可从 git 历史随时恢复。
- 后续 R11 候选（有实测瓶颈再立项）：大组件拆分仍暂缓（R10f 结论）；新功能继续按阶段口径等待拍板。

## R11e 落地（2026-11-28，分享图与触摸图标无损重压缩）

R11 小盘点续项：`public/` 里三张 PNG 均为解码像素层面的无损可压缩对象，源文件并非最优编码。

- 处理：对 `og-image.png` / `twitter-image.png`（1200×630）与 `apple-touch-icon.png`（180×180）用 zopfli 做无损重压缩，只重写 DEFLATE 编码、不动任何像素。og/twitter 两图内容相同，优化后仍逐字相同。
- 体积：og-image 68,674 → 58,943 B、twitter-image 68,674 → 58,943 B、apple-touch-icon 6,443 → 5,173 B，合计 143,791 → 123,059 B（−20,732 B / −14.4%）。
- 等价证据：优化前后三图逐一解码比对——尺寸一致、全部像素 RGBA 值逐项 identical（True），属真无损，页面与分享卡片显示不可能有任何差异；尺寸外无代码/样式改动。
- 放弃项：调色板量化（256 色）可再省约一半，但会改动约 1.6% 像素的色值、属有损，不取；PIL optimize 重编码与原文件同大小，无收益。
- 后续 R11 候选（有实测瓶颈再立项）：大组件拆分仍暂缓（R10f 结论）；新功能继续按阶段口径等待拍板。

## R11 收官盘点（2026-11-28，R11a–R11e 总结与候选实测结论）

R11 阶段（PR #218–#222）以「有实测瓶颈才立项」为口径，共落地五项：About 赞赏码按展示尺寸重编码（−113,892 B）、零引用死资产清理（−4,303 B）、移除首页弹幕手动暂停按钮（产品决定，−970 B）、删除从未生效的 .htaccess 死配置（−1,955 B）、分享图与触摸图标无损重压缩（−20,732 B）。dist 总量由 R10 收官的 1,938,245 B 降至 1,796,393 B（−141,852 B / −7.3%，186 → 183 文件），入口主包与 index.html 哈希在此期间未变（R11c 除外，为弹幕代码删除的预期变化）。

收官盘点对剩余候选逐项实测，结论均为不立项：

- **favicon.svg 空白/注释压缩**：1,349 → 1,171 B，仅 −178 B，绝对收益过小，且源文件可读性是后续改图标时的维护成本，不做。
- **赞赏码 JPEG 无损再优化**：两图除 JFIF 段外无 EXIF 等可剥离元数据；Huffman 重优化需要 jpegtran 类工具链，解码后重编码则属有损、会改变二维码像素，不做（扫码内容零容忍，R11a 口径）。
- **og-image / twitter-image 内容重复**：两图逐字相同（各 58,943 B），但 Open Graph 与 Twitter 卡片分别引用各自 URL，属不同地址的预期副本，删任一都会让对应平台分享卡片缺图，不做（R11a 已记此结论，本轮复核维持）。
- **sitemap.xml 空白压缩**：标签间空白剥除可省 1,956 B（13,547 → 11,591 B），但 sitemap 为手工维护文件（每新增工具追加一条），压成一行后增改与 diff 审查成本远高于这点传输收益（且该文件仅爬虫低频抓取），不做。
- **browser 分块（23,711 B）**：为二维码生成/解码两工具共享的 `qrcode` 库分块，仅在进入这两个懒加载工具时才请求，不占首屏，无瓶颈，不做。
- **大组件拆分**：维持 R10f 暂缓结论（纯结构搬家、回归面大、无用户收益），待日后真改这三个工具时顺带处理。

结论：R11 阶段至此收官。后续优化仍遵循同一口径——基于新的实测瓶颈立项，不做无证据的搬家式重构；新功能继续按产品阶段口径等待拍板。

## R12a 落地（2026-11-28，SEO 可信度与可渲染性清理）

R11 收官后小盘点发现两处 SEO 文件与本站实际不符的问题，均会误导搜索引擎而非用户：

- **虚假评分结构化数据**：`index.html` 的 JSON-LD 里写有 `aggregateRating` 4.8 分 / 1000 条评价，本站从无评价系统、无任何评分来源，属无依据的结构化数据，可能被搜索引擎判定为作弊标记。删除该段，其余 WebApplication 字段（名称/描述/免费 offers/作者）保留，JSON-LD 仍可正常解析。
- **robots.txt 屏蔽渲染资源 + 无效指令**：旧 robots 对全部爬虫 `Disallow: /js/` 与 `/css/`，而本站构建产物正是这两个目录、且是纯前端应用——爬虫拿不到 JS/CSS 就无法渲染页面。另有六组按爬虫拆分的 `Crawl-delay`（Google/Bing 等并不支持该指令）与已废弃的 `Host:` 指令（且文件末尾无换行）。改为单一 `User-agent: * / Allow: /` + Sitemap 一行，709 → 347 B。
- 等价证据：改后 JSON-LD 经解析校验字段完整且无 aggregateRating；robots 全仓已无 Disallow /js//css/、Crawl-delay、Host；页面渲染与功能代码未动，构建产物仅 index.html 与 robots.txt 两文件变化。

## R12b 落地（2026-11-28，canonical 与 og:url 按页同步）

R12 小盘点续项：路由守卫（`src/router/index.js`）此前只按页更新标题/描述/关键词，`canonical` 与 `og:url` 从未更新——两者的值恒为 `index.html` 里写死的首页地址。纯前端应用靠渲染后 DOM 给爬虫读元信息，等于 72 个工具页与关于页全部宣称「我的规范地址是首页」，可能被搜索引擎合并索引、工具页难以独立收录。

- 处理：守卫新增 `syncCanonical(to)`，进入每个已知路由时把 canonical 与 og:url 同步为 `https://tools.morijiu.cn` + 当前路径（首页为根路径，与静态值同口径）；NotFound 路由则移除这两项——给不存在的 URL 写 canonical 等于宣称它有规范版本，同样误导爬虫。
- 边界：canonical 只取路径、不带查询串与锚点（同页不同参数不另立规范地址）；Home 的 `useSeo` 传入的 canonical 与守卫结果一致，不冲突；About 的 `useSeo` 未传 canonical、原先会把 og:url 写成当前页地址，与守卫口径一致。
- 等价证据：无头 Chrome 冒烟逐页核对——首页 canonical/og:url 为根地址、工具页为各自路径、关于页为 /about、未知路径两项均已移除，且页面标题与无溢出检查无回归。

## R12c 落地（2026-11-28，分享文案 og/twitter 按页同步）

R12 小盘点续项：R12b 只同步了 canonical 与 og:url，路由守卫对 og:title / og:description、twitter:title / twitter:description / twitter:url 与 meta[name=title] 从未更新——它们恒为 index.html 写死的首页文案；SPA 内跳转时还会残留上一页的值（Home/About 的 useSeo 只在各自页面挂载时写）。分享任何工具页出去，卡片标题与摘要全是首页的，与 R12b 的按页 URL 也不配套。

- 处理：守卫新增 setMetaAll/removeMetaAll 辅助函数，syncCanonical 内一并按当前路由的 meta.title / meta.description 同步上述分享文案，twitter:url 与 canonical 同步为当前页地址；NotFound 时分享文案写 404 页自身的标题/描述（避免残留上一页），三个 URL 类标签一并移除。
- 边界：index.html 的 twitter 标签用 property=、useSeo 创建的用 name=，setMetaAll 两种属性的同名标签全部更新、一个都没有时才新建，避免留一份旧值被平台优先读到；Home/About 挂载后 useSeo 仍会以其专属长文案覆盖首页/关于页的分享标题（与 document.title 的既有口径一致），工具页无此覆盖、守卫值即最终值。
- 等价证据：无头 Chrome 冒烟 23/23——工具页 og/twitter 标题与摘要逐字等于该页 title/description、twitter:url 为各自路径，SPA 跳转跟随且无上一页残留，首页/关于页正常，404 三个 URL 标签移除且分享文案为 404 自身，桌面/390px 无溢出、无 pageerror。

## R12d 落地（2026-11-28，sitemap lastmod 按真实变更校准）

R12 小盘点续项：`public/sitemap.xml` 共 74 条 URL（72 工具 + 首页 + 关于），条目齐全、与路由配置逐项一致，但 `lastmod` 已全面失准——19 条仍停在 2025-12-05（hxd 接手前的最后一次提交日），其余 55 条停在各自工具的上线日 2026-11-26/27。

- 失准证据：2026-11-26 起每一页都发生过实质变更——R2–R5 的全站搜索/收藏/暗色模式/命令面板、R7–R9 的逐工具打磨、R10e 的全局 CSS 上收，以及 2026-11-28 当天落地的 R12b/R12c（每个页面渲染出的 canonical 与分享文案都已改变）。没有任何一页的内容还停留在其 lastmod 所写日期；搜索引擎对长期不准的 lastmod 会整体忽略，该字段等于白写。
- 处理：74 条 lastmod 统一更新为 2026-11-28，即全站最近一次逐页变更（R12b/R12c 合入日）；loc 集合、顺序、changefreq 与 priority 一字未动。
- 评估未动项：changefreq/priority 主流搜索引擎已明确忽略，删除无收益、保留亦无害，为缩小 diff 不动；sitemap 仍为手工维护（新增工具时追加条目并更新其 lastmod），后续若再有全站级变更，同步批量刷新 lastmod。
- 等价证据：改后 XML 解析通过、74 条 loc 与改前逐项相同、仅 lastmod 行变化（74 增 74 删）；页面代码未动，构建产物仅 sitemap.xml 变化。

## R12e 落地（2026-11-28，JSON-LD 结构化数据按页同步）

R12 小盘点续项：R12b/R12c 已把 canonical、og:url 与分享文案按页同步，但 `index.html` 的静态 JSON-LD 从未更新——url 与 description 恒为首页值。渲染型爬虫执行 JS 后读到的结构化数据，等于 72 个工具页全被描述成首页的 WebApplication，与按页 URL 自相矛盾。

- 处理：路由守卫新增 `syncJsonLd(to, url)`，在 `syncCanonical` 内一并调用——已知路由把 JSON-LD 的 url 改写为当前页规范地址、description 改写为当前页描述，其余字段（@type/name/offers/author）保留站点级口径；NotFound 移除整段 script（不给不存在的页面宣称结构化数据），离开 404 时用首次捕获的原文模板恢复重建。`index.html` 的 script 补 `id="edt-jsonld"` 便于稳定定位（按 type 兜底查询保留）。
- 边界：模板解析失败时保持原文、不阻断导航；恢复模板取首次同步前捕获的原文，后续改写不污染模板。
- 等价证据：无头 Chrome 冒烟逐页核对——工具页 JSON-LD url/description 为该页值且其余字段完整、首页为根地址、404 时整段移除、从 404 返回首页后恢复且 url 为根地址，桌面/390px 无溢出、无 pageerror。

## R12f 落地（2026-11-28，keywords 按页同步防残留）

R12 小盘点续项：R12b/R12c/R12e 已把 canonical、分享文案与 JSON-LD 按页同步，但路由守卫对 `meta[name=keywords]` 仍是「有才写、无则不动」——72 个工具页与关于页都有各自 keywords，首页 route meta 与 NotFound 没有。从工具页 SPA 跳转到未知路径时，404 页会残留上一个工具的关键词（如在 JSON 页点到坏链接，404 顶着「JSON格式化,…」），与 R12c 修过的分享文案残留同族；直接打开 404 时则是 index.html 的首页关键词，同样不是 404 自身的。

- 处理：守卫 keywords 分支补 else——目标路由无 keywords 时移除该 meta 标签，不给无关键词的页面顶着上一页的值。
- 边界：首页 route meta 虽无 keywords，但 Home 挂载后 useSeo 会按其专属口径重新写入首页关键词（守卫在挂载前运行、移除后由 useSeo 新建，最终值与旧版一致）；工具/关于页由守卫直接写入各自 keywords 不变。
- 等价证据：无头 Chrome 冒烟逐页核对——工具页 keywords 为该页值、SPA 跳另一工具跟随、跳 404 后 keywords 标签已移除且标题/描述为 404 自身、从 404 回首页后 keywords 恢复为首页专属值、桌面/390px 无溢出、无 pageerror。

## R12g 落地（2026-11-28，404 页 robots 改 noindex）

R12 小盘点续项：R12b/R12c/R12e/R12f 已把 canonical、分享文案、JSON-LD 与 keywords 按页同步，但 `meta[name=robots]` 仍恒为 index.html 写死的 `index, follow`，路由守卫从不改它。本站是纯前端 SPA：静态托管对未知路径以 SPA 兜底返回应用页（软 404），404 页顶着 `index, follow` 等于明确邀请爬虫收录不存在的页面，与 R12b 给 404 移除 canonical 是同一类问题。

- 处理：守卫新增 `syncRobots(to)`，在 `syncCanonical` 内一并调用——已知路由保持 `index, follow`（与 index.html 静态值一致），NotFound 改为 `noindex, follow`（不收录、但仍跟随页内链接回正常页面）；标签不存在时新建。
- 边界：useSeo 不写 robots、无覆盖冲突；从 404 返回已知路由时守卫恢复 `index, follow`，不残留 noindex。
- 等价证据：无头 Chrome 冒烟逐页核对——首页/工具页/关于页 robots 为 `index, follow`、SPA 跳 404 后为 `noindex, follow`、从 404 回首页恢复 `index, follow`，桌面/390px 无溢出、无 pageerror。

## R12h 落地（2026-11-28，useSeo 元标签同步修复）

R12 小盘点续项：R12b/R12c 让路由守卫按页同步 canonical/og:url 与分享文案，但 Home/About 挂载后运行的 `useSeo` 会再改一轮，且有两处与守卫冲突——实测（本地静态服务 + 无头 Chrome 探针）复现：

- **About 的 og:url 被当前地址覆盖**：About 调用 useSeo 时未传 canonical，旧版回退 `window.location.href`，挂载后 og:url 变成当前地址（本地探针为 `http://127.0.0.1:<端口>/about`；线上即测试/生产域名 + 实际路径，还会带查询串/锚点），把守卫刚写好的正式域名地址覆盖掉，与同页 canonical 自相矛盾。
- **twitter 标签出现两份且值分叉**：index.html 的 twitter 标签用 `property=`，useSeo 旧版按 `name=` 查询、查不到就新建一份。首页实测 twitter:title 同时存在 property 版（守卫写的路由标题）与 name 版（useSeo 的专属长标题）两份、值不一致，twitter:card/description/image 同样成双，平台读到哪份不确定。

- 处理（仅改 `src/composables/useSeo.js`）：①`setMetaTag` 改为同时查询 `property=` 与 `name=` 两种同名标签、全部同步为同一值，历史残留两份时只保留第一份删多余，一个都没有时才按指定属性新建（与守卫 setMetaAll 同口径）；②og:url 未传 canonical 时回退为正式域名 + 当前路由路径（只取路径），不再用 `window.location.href`。
- 边界：Home/About 挂载后以专属长文案覆盖分享标题的既有口径不变（R12c），只是不再产生第二份标签；工具页不走 useSeo、守卫值即最终值，不受影响。
- 等价证据：无头 Chrome 冒烟逐页核对——首页/关于页 og:url 为正式域名对应路径、twitter:title/card/description/image 均为单份且首页 twitter:title 与 og:title 一致、SPA 首页→关于 og:url 仍为正式域名、工具页无回归，桌面/390px 无溢出、无 pageerror。

## R12i 落地（2026-11-28，index.html 无效 meta 清理）

R12 小盘点续项：`index.html` 还留着两条不被任何主流搜索引擎采用的 meta——`revisit-after`（Google/Bing 均明确表示忽略，爬虫回访节奏由 sitemap 与服务器响应决定，写了也不会按 7 天回来）与 `name="language"`（非标准标签，语言信息已由 `<html lang="zh-CN">` 与 `og:locale=zh_CN` 以标准方式表达）。与 R12a 删除虚假 aggregateRating、清理 robots.txt 无效指令同族：留着无收益，还会让后来维护者误以为它们在起作用。

- 处理：删除上述两行；`author`/`robots`/`title` 等其余 meta 未动（robots 由 R12g 守卫按页同步、title 由 R12c 守卫同步，均在实际生效链路上）。
- 边界：全仓检索确认无代码读取这两条 meta，删除不影响任何运行时行为；页面语言声明走 html lang 这一标准位置，不受影响。
- 等价证据：构建产物 index.html 中两条 meta 清零、其余 meta 逐项不变；无头 Chrome 冒烟核对首页/工具页/404 的标题、canonical、robots 与 JSON-LD 同步无回归。

## R12j 落地（2026-11-28，twitter 元标签改标准 name 属性）

R12 小盘点续项：`index.html` 的五条 twitter:* 元标签（card/url/title/description/image）一直用 Open Graph 的 `property=` 属性写，而 Twitter 卡片规范写法是 `name=`（og:* 才用 property=）。不执行 JS 的分享爬虫按规范以 name= 读取时可能读不到这五条，卡片只能退回 og:* 兜底；R12h 已让运行时代码同时兼容两种属性，但静态 HTML 本身仍是非标准写法。

- 处理：index.html 五条 twitter:* 统一改 `name=`；路由守卫在 404 移除 twitter:url 后重建该标签时，新建属性同步改 `name=`（此前默认 property=，会把刚改正的写法又写回去）。守卫与 useSeo 的查询仍同时覆盖 property/name 两种，历史残留不会漏同步。
- 边界：og:* 的 property= 是其规范写法，未动；标签的 content 值一字未改。
- 等价证据：构建产物中 twitter:* 的 property= 形式清零、name= 形式五条齐全；无头 Chrome 冒烟逐页核对——首页/工具页 twitter:* 均为 name= 单份且值随页同步、404 时 twitter:url 移除、从 404 返回后以 name= 重建，桌面/390px 无溢出、无 pageerror。

## R12k 落地（2026-11-28，分享图结构化属性补全）

R12 小盘点续项：`index.html` 的分享图只有 `og:image` / `twitter:image` 两个 URL，没有尺寸、类型与替代文本。实测两张图均为 1200×630 的 PNG（R11e 已无损重压缩、像素未动，尺寸可直接采信）；Open Graph 规范为 og:image 定义了结构化属性 `og:image:type` / `og:image:width` / `og:image:height` / `og:image:alt`，Twitter 卡片对应 `twitter:image:alt`。缺失时，分享爬虫必须回源抓图本体才能知道尺寸与类型，部分平台在抓取完成前无法预排版大图卡片，图片加载失败时也没有任何替代文本。

- 处理：`og:image` 后按规范顺序紧跟四条结构化属性（type=image/png、width=1200、height=630、alt=站点标题文案），`twitter:image` 后补一条 `twitter:image:alt`（同文案）。两张图全站共用、尺寸与内容不随页面变化，这些属性是站点级常量，无需路由守卫或 useSeo 按页同步——它们既不被守卫改写、也不会残留上一页的值。
- 边界：og:image 与 twitter:image 的 URL、content 一字未改；若将来更换分享图尺寸或格式，必须同步更新这四条属性（已在本节留痕）。
- 等价证据：构建产物中五条新属性齐全且值与实测图属性一致；无头 Chrome 冒烟逐页核对——首页/工具页/404 后新属性均为单份且值不变、原分享文案按页同步无回归，桌面/390px 无溢出、无 pageerror。

## R12l 落地（2026-11-28，og:image 补 secure_url）

R12 小盘点续项：R12k 已给 `og:image` 补 type/width/height/alt 四条结构化属性，但 Open Graph 规范为 https 页面还定义了 `og:image:secure_url`——内容须为该图的 https 地址，供在 https 页面下抓取分享图的平台优先使用。本站页面与分享图均为 https，`og:image` 本身已是 https 地址，却没有声明 secure_url，严格按规范读取结构化属性的爬虫拿不到这一项。

- 处理：`og:image` 后、其余结构化属性之前，按规范顺序补一条 `og:image:secure_url`，值与 `og:image` 逐字相同（同一张图的 https 地址）。该图全站共用、地址不随页面变化，属站点级常量，无需路由守卫或 useSeo 按页同步。
- 边界：`og:image` 与 R12k 四条属性的 URL、content 一字未改；twitter:image 无对应的 secure_url 规范项，未动。若将来分享图改走 http 地址或更换 URL，必须同步更新本条。
- 等价证据：构建产物中该属性单条齐全且值与 og:image 一致；无头 Chrome 冒烟逐页核对——首页/工具页/404 后该属性均为单份且值不变、原分享文案与结构化属性按页同步无回归，桌面/390px 无溢出、无 pageerror。

## R12m 落地（2026-11-28，doctype 回到文件首字节）

R12 小盘点续项：`index.html` 文件开头有一段编辑器自动生成的模板注释（作者/日期/「Do not edit」/Windows 风格的 `\easy-dev-tools\index.html` 路径），位于 `<!doctype html>` 之前。HTML 规范要求 doctype 位于文档最前面以确保标准渲染模式；现代解析器对 doctype 前的注释尚能容忍，但严格解析器、校验工具与部分旧引擎存在被前置内容影响渲染模式判定的风险，且这段注释对访客与维护均无信息价值、还随构建产物逐字发给每一位访客（185 B）。

- 处理：整段删除该模板注释，文件首字节即 `<!doctype html>`；注释之后的全部内容（head 元标签、主题防闪脚本、正文）一字未动。
- 边界：作者署名仍在仓库提交历史与站点页脚等正式位置，本删除不影响任何版权口径；文件内其余注释（Primary Meta Tags 等分节注释）均在 doctype 之后、属正常文档注释，未动。
- 等价证据：构建产物 index.html 首字节为 doctype、模板注释清零；无头 Chrome 冒烟逐页核对 document.compatMode 仍为 CSS1Compat（标准模式）、标题与按页元标签同步无回归，桌面/390px 无溢出、无 pageerror。

## R12n 落地（2026-11-28，noscript 无 JS 兜底）

R12 小盘点续项：本站是纯前端 SPA，`index.html` 的 body 只有一个空的 `#app` 挂载点——禁用 JavaScript 的浏览器、脚本被拦截/加载失败的环境、以及不执行 JS 的抓取工具打开任何页面都只会看到一片空白，连「本站是什么、为什么打不开」都无从得知。与 R12a 修 robots 屏蔽渲染资源同族，都是页面在非常规读取方式下不可达的问题。

- 处理：body 内 `#app` 后补一段 `<noscript>` 静态兜底——标题说明本站需要启用 JavaScript、正文列明工具均在本地运行需 JS 才能工作、并重申数据不上传服务器的产品口径，引导用户启用 JS 后刷新。样式全部内联（无 JS 时本站的 JS 注入样式链路不可靠依赖），不依赖任何外部资源。
- 边界：JS 正常启用时 `<noscript>` 内容不渲染、不占布局，对现有用户零影响；文案为站点级说明、不随页面变化，无需路由守卫按页同步。
- 等价证据：无头 Chrome 双模式冒烟——禁用 JS 时兜底文案可见且页面非空白；启用 JS 时首页/工具页正常渲染、noscript 不显示、标题与按页元标签同步无回归，桌面/390px 无溢出、无 pageerror。

## R12o 落地（2026-11-28，图标 link sizes 声明补全）

R12 小盘点续项：`index.html` 的两条图标 link 都没有 `sizes` 声明——`apple-touch-icon` 指向的实测为 180×180 PNG（R11e 已无损重压缩、尺寸可直接采信），`favicon.svg` 是可任意缩放的 SVG。HTML 规范用 `sizes` 让浏览器在下载/解析前就知道图标的适用尺寸：位图缺声明时浏览器只能先取回文件才知道它是不是自己需要的尺寸，SVG 缺 `sizes="any"` 时则没有「任意尺寸可用」的明确声明。与 R12k 给分享图补尺寸结构化属性同族，都是把实测尺寸写回声明。

- 处理：`apple-touch-icon` 补 `sizes="180x180"`（与实测尺寸逐字一致），SVG favicon 补 `sizes="any"`；两条 link 的 href 与 type 一字未改。
- 边界：图标文件本身未动；若将来更换 apple-touch-icon 尺寸，必须同步更新本声明（已在本节留痕）。全仓无代码读取这两条 link 的 sizes，不影响任何运行时行为。
- 等价证据：构建产物中两条 sizes 声明齐全且值与实测一致；无头 Chrome 冒烟逐页核对——首页/工具页图标 link 声明正确、标题与按页元标签同步无回归，桌面/390px 无溢出、无 pageerror。

## R12p 落地（2026-11-28，显式 referrer 策略）

R12 小盘点续项：`index.html` 没有声明 `meta[name=referrer]`，页面跳转外站时发送多少 Referer 完全取决于各浏览器的默认策略——现代 Chromium 默认已是 strict-origin-when-cross-origin，但其他引擎与旧版本默认值并不一致，可能把工具页的完整路径（用户正在用哪个工具）随 Referer 发给外链站点。本站卖点是本地处理、数据不上传，来源信息也不应靠浏览器默认兜底。

- 处理：补一条 `<meta name="referrer" content="strict-origin-when-cross-origin" />`——同源请求保留完整地址、跨源只发源（协议+域名）、降级到 http 时不发送，与主流现代浏览器的推荐默认值逐字一致，显式化后全引擎口径统一。
- 边界：全站外链已有 `rel="noopener noreferrer"`（单链接级已不发送），本条是页面级兜底，覆盖将来新增的普通链接与导航，不改变任何现有链接行为；该策略为站点级常量、不随页面变化，无需路由守卫按页同步。
- 等价证据：构建产物中该 meta 单条齐全且值正确；无头 Chrome 冒烟逐页核对——首页/工具页/404 该 meta 均为单份且值不变、标题与按页元标签同步无回归，桌面/390px 无溢出、无 pageerror。

## R12q 落地（2026-11-28，补 favicon.ico 默认图标）

R12 小盘点续项：站点只声明了 SVG favicon 与 apple-touch-icon，`public/` 里没有 `favicon.ico`。实测线上（tools.test）请求 `/favicon.ico` 返回 200 但 Content-Type 是 text/html、内容是 SPA 兜底页（5,687 B）——不支持 SVG 图标的旧浏览器、以及只按默认路径 `/favicon.ico` 取图标的收藏夹/聚合/抓取服务，拿到的是一页 HTML 而不是图标，轻则无图标、重则解析报错。

- 处理：由现有 `favicon.svg` 原图渲染生成 `public/favicon.ico`（16×16 / 32×32 / 48×48 三尺寸 PNG 条目，4,891 B），放在站点根路径供默认请求命中；`index.html` 的图标 link 未动——现代浏览器继续用 SVG（矢量任意尺寸更清晰），ICO 只兜底默认路径与旧引擎。
- 边界：ICO 画面与 favicon.svg 为同一设计（紫色渐变圆角底 + 白色工具箱 + 黄色闪电，渲染后逐像素核对覆盖完整）；若将来更换 favicon.svg 设计，必须同步重渲染本文件（已在本节留痕）。
- 等价证据：ICO 文件头与三尺寸条目经解析校验齐全、各尺寸画面非空且底部/中心采样与原图一致；构建产物根目录含 favicon.ico 且字节与源文件一致；无头 Chrome 冒烟核对首页/工具页标题与按页元标签同步无回归、双视口无溢出；部署后线上 `/favicon.ico` 返回 image/x-icon 且哈希与本地一致（验收结果见台账）。

## R12r 落地（2026-11-28，README 工具列表与特性同步）

R12 小盘点续项：仓库 `README.md` 自初始提交后未随产品演进更新——工具列表仍只列最初的 15 个工具（文本 4 / 格式转换 3 / 生成器 4 / 加密 2 / 图片 2），而站内实际已有 72 个工具，公开仓访客从 README 得到的产品规模与能力图景只有真实情况的约两成；特性一节同样缺 R2–R5 已上线的首页搜索、收藏/最近使用、命令面板与暗色模式。与 R12a 删除无来源的虚假评分同族，都是对外陈述与产品实际不符，只是这次是少报而非虚报。

- 处理：工具列表按 `src/router/tools-config.js` 全量重写——五组分别标注数量（文本处理 27 / 格式转换 27 / 生成器 9 / 加密解密 6 / 图片工具 3，合计 72），组内逐个列出工具名并注明以该配置文件为准；特性补搜索发现、收藏/最近使用、Ctrl+K 命令面板与暗色三态四项；技术栈的二维码库由只写 qrcode 补为 qrcode / jsQR（生成与解码各一，与 package.json 依赖一致）。
- 边界：README 不进构建产物，本项不改变任何运行时行为；工具名逐字取自 tools-config，后续新增工具时应同步本列表（已在本节留痕）。快速开始、项目结构、许可证与作者等其余章节核对无误、未动。
- 等价证据：脚本以 tools-config 为准逐名核对 README，72 个工具名缺失为 0、分组计数与配置一致；test 构建 exit=0 且产物与改前同哈希（README 不入产物），页面冒烟无回归（验收结果见台账）。

## R12s 落地（2026-11-28，补 Web App Manifest）

R12 小盘点续项：站点没有任何 Web App Manifest——`index.html` 无 `rel="manifest"` 链接、`public/` 无 manifest 文件。移动端浏览器「添加到主屏幕」与桌面浏览器的安装入口只能靠页面标题与图标临场拼凑：主屏幕名称取长标题、图标只能挑到 favicon 或 apple-touch-icon（尺寸/用途未按 manifest 规范声明），主题色与启动背景也无从得知。与 R12o 给图标 link 补 sizes 同族，都是把站点身份信息按规范声明完整。

- 处理：新增 `public/site.webmanifest`（name=极速开发工具箱、short_name=开发工具箱、lang=zh-CN、start_url/scope 为根路径、display=standalone、theme_color/background_color 与亮色主题色 `#f8f9fa` 一致）；图标由现有 `favicon.svg` 原图渲染生成 192×192 与 512×512 两档 PNG（`public/icons/`），连同 SVG 本体一并写入 icons 数组，purpose 只声明 any（圆角透明底未经 maskable 安全区设计，不冒充 maskable）；`index.html` 补一条 `rel="manifest"` 链接。
- 边界：本项只补声明文件，不引入 Service Worker、不做离线缓存，不改变任何页面运行时行为；若将来更换 favicon 设计或亮色主题色，必须同步重渲染两档 PNG 与 theme_color（已在本节留痕）。
- 等价证据：manifest 经 JSON 解析校验、图标条目与实际文件尺寸逐项一致；构建产物含 manifest 与两档图标且字节与源文件一致；无头 Chrome 冒烟核对 manifest 可达且可解析、首页/工具页标题与按页元标签同步无回归（验收结果见台账）。

## R12t 落地（2026-11-28，Web App Manifest 标准 MIME 对齐）

R12 小盘点续项：R12s 上线后实测发现，测试环境返回 `/site.webmanifest` 时 Content-Type 为 `application/octet-stream`——站点服务器的默认 MIME 表没有 `.webmanifest` 扩展名映射。浏览器抓取 manifest 时虽可凭内容嗅探勉强解析，但按 Web App Manifest 规范，清单应以 `application/manifest+json` 返回；类型不符时部分浏览器的安装提示与清单校验工具会直接判不合格，嗅探行为也不保证跨引擎一致。

- 处理：测试环境站点配置为 `/site.webmanifest` 精确路径补 `default_type application/manifest+json`，配置校验通过后平滑 reload；仓库内的 manifest 文件内容与 `index.html` 的 `rel="manifest"` 链接一字未改。本节即本项在仓内的留痕。
- 边界：仅测试环境站点配置变更，生产环境未动；若将来把站点迁到其他静态托管，须确认新环境对 `.webmanifest` 的 MIME 映射同样为 `application/manifest+json`（已在本节留痕）。
- 等价证据：修复后实测 `/site.webmanifest` 返回 200 且 Content-Type 为 `application/manifest+json`、内容与源文件一致；首页/关于/工具页/图标/robots/sitemap 等其余路径状态码与类型无变化（验收结果见台账）。

## R12u 落地（2026-11-28，iOS 主屏幕 Web App 声明补全）

R12 小盘点续项：R12s 已补标准 Web App Manifest（display=standalone、short_name=开发工具箱），但 iOS Safari 不读取 manifest 的 display/short_name——它只认 Apple 私有的 `apple-mobile-web-app-*` 元标签。实测 index.html 这组标签为零：iPhone「添加到主屏幕」后打开仍带 Safari 浏览器界面、主屏幕名称只能取页面长标题，与 Android/桌面端已声明的 standalone 体验不一致。

- 处理：index.html 在 manifest 链接后补四条声明——`mobile-web-app-capable=yes`（标准/Chromium 口径）、`apple-mobile-web-app-capable=yes`（iOS 以 Web App 模式打开）、`apple-mobile-web-app-title=开发工具箱`（与 manifest short_name 逐字一致）、`apple-mobile-web-app-status-bar-style=default`（状态栏用默认样式，与亮色背景 `#f8f9fa` 协调；暗色模式下系统状态栏仍由页面 color-scheme 影响，本条不冒充 black-translucent）。
- 边界：manifest 文件一字未改；这四条是站点级常量、不随页面变化，无需路由守卫或 useSeo 按页同步。若将来改 manifest short_name，必须同步 apple-mobile-web-app-title。
- 等价证据：构建产物中四条标签单份齐全且标题与 short_name 一致；无头 Chrome 冒烟逐页核对——首页/工具页四条均为单份且值不变、标题与按页元标签同步无回归，桌面/390px 无溢出、无 pageerror（iOS 真机主屏幕模式待 morijiu 有空时确认）。

## R12v 落地（2026-11-28，Manifest 补 maskable 图标）

R12 小盘点续项：R12s 补 Web App Manifest 时，图标 purpose 只声明了 `any`——当时留痕「圆角透明底未经 maskable 安全区设计，不冒充 maskable」。但这也意味着 Android 自适应图标（圆形/水滴等系统遮罩裁切）拿不到专为裁切设计的图：现有 512 图四角透明、图形顶到画面边缘，被圆形遮罩裁切后会露透明边、边缘的速度线与闪电还可能被切掉。本轮把当时缺的设计真正补上，而不是改个声明了事。

- 处理：以 `favicon.svg` 为源做 maskable 变体——背景改为满幅渐变（去掉圆角、四角不透明），工具箱/闪电/速度线整体绕中心按 0.8 缩放收进中央 80% 直径的安全区，渲染为 `public/icons/icon-maskable-512.png`（512×512）；manifest icons 追加一条 `purpose: "maskable"` 条目，原有三条 `any` 图标一字未动。
- 边界：图形设计与配色和 favicon 完全同源，只是构图为裁切留白；安全区口径按 W3C maskable 规范（中央 80% 直径圆内须含全部关键图形）。若将来更换 favicon 设计，必须同步按本口径重渲染本文件（已在本节留痕）。
- 等价证据：渲染产物逐项程序校验——四角与四边中点像素均为不透明渐变色、全图白色/黄色图形像素采样无一落在安全区圆外、中心为工具箱白色；manifest 经 JSON 解析校验且新条目尺寸与实际文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、首页/工具页标题与按页元标签同步无回归（验收结果见台账）。

## R12w 落地（2026-11-28，maskable 图标无损重压缩）

R12 小盘点续项：R12v 新增的 `public/icons/icon-maskable-512.png`（40,018 B）由浏览器渲染截图落盘，PNG 编码未做优化；同批其余图标（icon-192/icon-512、og 图等）此前已是优化编码。实测同一像素数据以 PNG 优化编码（compress_level 9 + optimize）重写可降到 23,541 B（−16,477 B / −41.2%），且逐像素解码比对完全一致——与 R11e 给分享图做无损重压缩同族，只是这次对象是新图标的编码效率、不是像素或设计问题。

- 处理：仅重写该 PNG 的编码字节，像素、尺寸（512×512）、模式（RGB）与 manifest 中的 maskable 条目一字未改；R12v 的安全区校验结论因像素逐点一致而原样成立。
- 边界：其余图标同法实测无收益（icon-192/icon-512 重编码字节不变、apple-touch-icon 已是更优编码），未动；若将来重渲染 maskable 图标，落盘后须再做一次无损优化编码（已在本节留痕）。
- 等价证据：重压缩前后逐像素 RGB 比对全部 identical；构建产物中该图标字节与源文件一致、manifest 解析与 maskable 条目无回归；无头 Chrome 冒烟核对首页/工具页无回归（验收结果见台账）。

## R12x 落地（2026-11-28，补 LICENSE 使 MIT 声明落地）

R12 小盘点续项：`README.md` 的许可证一节自初始提交起就写着「MIT License」，但仓库里从来没有 `LICENSE` 文件、`package.json` 也没有 `license` 字段（`git log --all -- LICENSE` 为空、全仓检索无许可证全文）。公开仓访客与 GitHub 的许可证识别都无从落地：仓库页不会显示 MIT 标识，想按 README 声明使用代码的人也找不到授权全文与版权归属。与 R12a 删除无来源的虚假评分、R12r 补齐少报的工具列表同族，都是对外陈述与仓库实际不符，只是这次缺的是法律文本。

- 处理：新增仓库根 `LICENSE`——MIT 标准全文，版权行为 `Copyright (c) 2025 morijiu`（年份取初始提交年 2025、持有人取 README 作者 morijiu）；`package.json` 补 `"license": "MIT"` 与之对齐。README 的许可证一节原文即为 MIT、无需改动，本轮是给既有声明补齐依据而非变更许可口径。
- 边界：LICENSE 不进构建产物，本项不改变任何运行时行为；若将来变更许可证，须同步改 LICENSE 全文、package.json 的 license 字段与 README 一节三处。
- 等价证据：LICENSE 为 MIT 标准文本（与 SPDX MIT 模板逐段一致）；test 构建 exit=0 且产物与改前逐字相同（LICENSE/package.json 的 license 字段均不入产物）；页面冒烟无回归（验收结果见台账）。

## R12y 落地（2026-11-28，Manifest any 图标 zopfli 无损重压缩）

R12 小盘点续项：R12s 新增的 `public/icons/icon-512.png`（35,995 B）与 `icon-192.png`（10,674 B）由浏览器渲染截图落盘。R12w 当时以 PIL 优化编码实测这两图「重编码字节不变」，但那只是 PIL 编码器的结论；本轮改用 zopfli（与 R11e 给分享图重压缩同一工具）实测：icon-512 可降到 21,423 B（−14,572 B / −40.5%）、icon-192 可降到 8,982 B（−1,692 B / −15.9%），合计 −16,264 B。apple-touch-icon 与 og-image 同法实测为 0 收益，未动。

- 处理：仅以 zopfli 重写两图 PNG 编码字节，像素、尺寸（512×512 / 192×192）、模式（RGBA）与 manifest 中的 any 条目一字未改。
- 边界：maskable 图标已在 R12w 用 PIL 优化过，本轮未重复处理；若将来重渲染这两档图标，落盘后须再做一次 zopfli 无损重压缩（PIL optimize 对渲染截图的结论不可外推，已在本节留痕）。
- 等价证据：重压缩前后逐像素 RGBA 解码比对全部 identical、尺寸不变；构建产物中两图字节与源文件一致、manifest 解析与图标条目无回归；无头 Chrome 冒烟核对首页/工具页无回归（验收结果见台账）。

## R12z 落地（2026-11-28，Manifest maskable 图标 zopfli 无损重压缩）

R12 小盘点续项：R12v 新增的 maskable 图标在 R12w 只用 PIL 优化编码从 40,018 B 降到 23,541 B；R12y 已证明 PIL 的结论不可外推——any 图标 PIL 实测无收益、换 zopfli 却降了 40.5%/15.9%，但当时 maskable 图标未用 zopfli 复测。本轮补测：zopfli 对 maskable 图标可再降到 16,145 B（−7,396 B / −31.4%），其余五张 PNG（icon-512/icon-192/apple-touch-icon/og-image/twitter-image）同法实测均为 0 收益、未动。

- 处理：仅以 zopfli 重写 `public/icons/icon-maskable-512.png` 的 PNG 编码字节，像素、尺寸（512×512）、模式（RGB）与 manifest 中的 maskable 条目一字未改。
- 边界：R12v 的安全区校验结论因像素逐点一致而原样成立；若将来重渲染 maskable 图标，落盘后须依次做 PIL 优化与 zopfli 无损重压缩两步（已在本节留痕）。
- 等价证据：重压缩前后逐像素 RGB 解码比对全部 identical、尺寸不变；构建产物中该图标字节与源文件一致、manifest 解析与 maskable 条目无回归；无头 Chrome 冒烟核对首页/工具页无回归（验收结果见台账）。

## R12aa 落地（2026-11-28，favicon.svg 删除未引用渐变定义）

R12 小盘点续项：`public/favicon.svg` 的 `<defs>` 里定义了两条线性渐变，但全图只有背景矩形引用 `grad1`（`fill="url(#grad1)"`），`grad2`（青蓝渐变）在 favicon 内无任何引用、全仓检索也无其他文件引用它——是一条从未生效的死定义，随 favicon 逐字发给每一位访客（230 B，占该文件 17.0%）。

- 处理：仅删除 `grad2` 的 `<linearGradient>` 定义块，文件由 1,349 B 降到 1,119 B；`grad1`、全部图形、尺寸与 viewBox 一字未改，SVG 经 XML 解析校验通过。
- 边界：由 favicon.svg 派生渲染的 favicon.ico 与各档 PNG 图标（icon-192/icon-512/maskable/apple-touch-icon）因渲染像素逐点不变而原样成立，无需重渲染；若将来启用青蓝渐变，须按需重新定义，不得凭记忆假定 grad2 仍在。
- 等价证据：删除前后以无头 Chrome 把 favicon 以 512×512 渲染截图，逐像素比对全部 identical（像素数据 sha256 一致）；test 构建 exit=0、产物 favicon 与源文件一致；无头 Chrome 冒烟核对首页/工具页无回归（验收结果见台账）。

## R12ab 落地（2026-11-28，Manifest 补显式 id 稳定应用身份）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起就没有 `id` 字段。按 Web App Manifest 规范，`id` 是已安装 Web App 的身份标识；缺省时浏览器以 `start_url` 推导身份——将来若调整 `start_url`（例如改为某个常用工具页或带参数的入口），已安装应用会被当成另一个新应用（图标重复、安装状态与存储归属错位），用户与浏览器都无从知道它们是同一个应用。与 R12s/R12v 补齐 manifest 声明同族，这次缺的是身份稳定性声明。

- 处理：manifest 补 `"id": "/"`（与现有 `scope`、`start_url` 逐字一致，取根路径为稳定身份），文件 667→676 B（+9 B）；其余字段、图标条目与 `index.html` 的 `rel="manifest"` 链接一字未改。
- 边界：`id` 选定后即为应用身份锚点，若将来改 `start_url` 必须保留本 `id` 不变、不得随之改动（已在本节留痕）；本项不引入 Service Worker、不改任何运行时行为。
- 等价证据：manifest 经 JSON 解析校验通过且除 `id` 外字段与改前逐项相同；test 构建 exit=0、产物 manifest 与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、图标条目无回归、首页/工具页无回归（验收结果见台账）。

## R12ac 落地（2026-11-28，Manifest 补常用工具快捷方式）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起没有 `shortcuts` 字段，已安装应用的长按/右键菜单只能回到首页再找工具，高频工具没有直达入口。与 R12s/R12v/R12ab 补齐 manifest 能力同族，这次缺的是已安装应用的快捷方式声明。

- 处理：manifest 补 `shortcuts` 四条——JSON格式化（`/text/json-formatter`）、Base64编解码（`/text/base64`）、时间戳转换（`/converter/timestamp`）、UUID生成器（`/generator/uuid`），名称与站内工具名逐字一致、URL 与 sitemap/路由逐项核对一致；每条图标复用现有 `/icons/icon-192.png`（192×192 PNG），不新增图标文件。文件 676→1,205 B（+529 B），其余字段与图标条目未改。
- 边界：快捷方式只对已安装应用的系统菜单生效，不改任何页面内导航与运行时行为；将来工具改名或改路径时须同步改本字段（已在本节留痕）。
- 等价证据：manifest 经 JSON 解析校验通过、四条 URL 均在 sitemap 中存在；test 构建 exit=0、产物 manifest 与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、四条快捷方式齐全、四目标页可达且无回归（验收结果见台账）。

## R12ad 落地（2026-11-28，Manifest 补 categories 分类声明）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起没有 `categories` 字段。按 Web App Manifest 规范，`categories` 是应用所属分类列表，供应用商店、安装界面与系统分类展示使用；缺省时平台只能靠名称/描述猜测归类，开发者工具箱这类工具型应用容易被归到无关类别。与 R12s/R12ab/R12ac 补齐 manifest 声明同族，这次缺的是分类声明。

- 处理：manifest 补 `"categories": ["utilities", "productivity"]`（两项均为 W3C 规范登记的标准分类值：utilities 对应工具类、productivity 对应效率类，与本站定位逐项吻合），文件 1,205→1,247 B（+42 B）；其余字段、图标与 shortcuts 条目一字未改。
- 边界：categories 只供平台分类展示，不改任何页面内导航与运行时行为；将来产品定位变更时须同步复核本字段（已在本节留痕）。不使用未登记的自造分类值（如 developer 不在标准登记表中，未采用）。
- 等价证据：manifest 经 JSON 解析校验通过且除 categories 外字段与改前逐项相同；test 构建 exit=0、产物 manifest 与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、categories 两项齐全、图标/shortcuts 无回归、首页/工具页无回归（验收结果见台账）。

## R12ae 落地（2026-11-28，Manifest 补 dir 文本方向声明）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起有 `lang: "zh-CN"`，但没有 `dir` 字段。按 Web App Manifest 规范，`dir` 声明清单文本（name/short_name/description）的书写方向，供安装界面与平台展示清单文本时使用；缺省时平台只能靠语言标签猜测方向，个别展示端对中文文本的双向算法处理并不一致。与 R12ab 补 id、R12ac 补 shortcuts、R12ad 补 categories 同族，这次缺的是文本方向声明。

- 处理：manifest 补 `"dir": "ltr"`（中文为从左到右书写，与 `lang: "zh-CN"` 逐项吻合），文件 1,247→1,259 B（+12 B）；其余字段、图标与 shortcuts 条目一字未改。
- 边界：dir 只影响平台对清单文本的展示方向，不改任何页面内布局与运行时行为；将来若产品改为 RTL 语言版本，须同步改本字段（已在本节留痕）。
- 等价证据：manifest 经 JSON 解析校验通过且除 dir 外字段与改前逐项相同；test 构建 exit=0、产物 manifest 与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、dir 为 ltr、categories/icons/shortcuts 无回归、首页/工具页无回归（验收结果见台账）。

## R12af 落地（2026-11-28，Manifest 补 display_override 显示回退链）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起只有 `display: "standalone"`，没有 `display_override` 字段。按 Web App Manifest 规范，`display` 是单值声明：当运行平台不支持 standalone 时，浏览器只能按规范默认顺序（fullscreen → standalone → minimal-ui → browser）逐级回退，开发者无法表达自己的回退偏好——对本站而言，standalone 不可用时直接退到带完整浏览器界面的 browser 模式，已安装应用的沉浸感会断崖式丢失，而 minimal-ui（保留少量导航控件）才是更合适的次选。与 R12ab 补 id、R12ac 补 shortcuts、R12ad 补 categories、R12ae 补 dir 同族，这次缺的是显示模式回退链声明。

- 处理：manifest 在 `display` 后补 `"display_override": ["standalone", "minimal-ui"]`（首项与 display 一致、二项为次选 minimal-ui，均为规范登记的显示模式值），文件 1,259→1,306 B（+47 B）；其余字段、图标与 shortcuts 条目一字未改。
- 边界：display_override 只影响不支持首选模式的平台如何回退，不改支持 standalone 平台上的任何表现与运行时行为；将来若 display 改值，须同步复核本链首项（已在本节留痕）。
- 等价证据：manifest 经 JSON 解析校验通过且除 display_override 外字段与改前逐项相同；test 构建 exit=0、产物 manifest 与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、display_override 两项齐全、dir/categories/icons/shortcuts 无回归、首页/工具页无回归（验收结果见台账）。

## R12ag 落地（2026-11-28，Manifest 补 prefer_related_applications 显式声明）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起没有 `prefer_related_applications` 字段。按 Web App Manifest 规范，该字段声明是否希望平台优先推荐关联的原生应用；缺省时虽默认为 false，但安装提示与平台推荐逻辑在不同实现里对「未声明」的处理并不一致，本站并无任何关联原生应用，继续留空等于让平台替本站猜测。与 R12ab 补 id、R12ac 补 shortcuts、R12ad 补 categories、R12ae 补 dir、R12af 补 display_override 同族，这次缺的是关联应用偏好声明。

- 处理：manifest 补 `"prefer_related_applications": false`（明确不优先推荐原生应用、Web App 本身即正式入口），文件 1,306→1,342 B（+36 B）；其余字段、图标与 shortcuts 条目一字未改（脚本逐项比对除新增项外零变更）。
- 边界：该字段不引入任何原生应用关联（`related_applications` 仍不声明、无从填写平台与 id），不改任何页面内行为；将来若真推出关联原生应用，须同时补 `related_applications` 并把本字段改为 true，两处一并复核（已在本节留痕）。
- 等价证据：manifest 经 JSON 解析校验通过且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 manifest 与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、新字段为 false、dir/categories/display_override/icons/shortcuts 无回归、首页/工具页无回归（验收结果见台账）。

## R12ah 落地（2026-11-28，Manifest 补 screenshots 安装展示截图）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起没有 `screenshots` 字段。按 Web App Manifest 规范，`screenshots` 是已安装应用在安装提示与应用商店式展示中使用的预览图；缺省时平台只能拿图标与名称/描述拼凑安装界面，用户在点「安装」前看不到应用长什么样。与 R12s/R12v/R12ac 补齐 manifest 声明同族，这次缺的是安装展示截图声明。

- 处理：以 test 构建产物本地渲染首页真实截图两张——桌面 1280×720（`form_factor: "wide"`）与移动 390×844（`form_factor: "narrow"`），存 `public/screenshots/home-wide.png` / `home-narrow.png`，manifest 补 `screenshots` 两条（sizes/type/form_factor/label 齐全，label 注明桌面/移动首页）；其余字段、图标与 shortcuts 条目一字未改（脚本逐项比对除新增项外零变更）。
- 体积口径：截图为渐变背景的整页渲染，原图 464,424 / 191,091 B 过重，故以 256 色调色板量化（Floyd–Steinberg 抖动）压到 221,931 / 80,796 B，合计 302,727 B；截图仅在安装提示时按需抓取、不进页面加载路径。量化后肉眼与原图无可辨差异（渐变平滑、文字清晰），但它不是逐像素无损——与图标类的无损重压缩（R12w/R12y/R12z）口径不同，本节如实留痕。
- 边界：截图内容为首页当前形态（72 工具口径、弹幕与工具卡）；将来首页视觉大改后须按本口径重截并同步 sizes（已在本节留痕）。本项不引入 Service Worker、不改任何页面运行时行为。
- 等价证据：manifest 经 JSON 解析校验通过且除 `screenshots` 外字段与改前逐项相同、两条截图 sizes 与实际文件尺寸逐项一致；test 构建 exit=0、产物中 manifest 与两张截图字节与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、截图可达且尺寸正确、首页/工具页无回归（验收结果见台账）。

## R12ai 落地（2026-11-28，Manifest screenshots 截图 zopfli 无损重压缩）

R12 小盘点续项：R12ah 新增的两张安装展示截图 `public/screenshots/home-wide.png`（221,931 B）与 `home-narrow.png`（80,796 B）由 256 色调色板量化落盘，量化时只用了 PIL 编码；R12y/R12z 已证明 PIL 编码结论不可外推——图标类 PNG 换 zopfli 后又降了 15.9%–40.5%，但截图自 R12ah 落地起从未用 zopfli 复测。本轮补测：home-wide 可降到 201,736 B（−20,195 B / −9.1%）、home-narrow 可降到 72,960 B（−7,836 B / −9.7%），合计 −28,031 B（−9.3%）。

- 处理：仅以 zopfli 重写两张截图的 PNG 编码字节，尺寸（1280×720 / 390×844）、调色板模式（P）与 manifest 中的 screenshots 条目（sizes/type/form_factor/label）一字未改；zopfli 会重排调色板顺序，故逐像素比对口径为渲染后的 RGB（与 R12y/R12z 同口径）。
- 边界：截图本身在 R12ah 已做有损量化（256 色），本轮重压缩相对量化后版本为无损、不得把本项说成整链无损；截图仅在安装提示时按需抓取、不进页面加载路径，本项收益在安装展示抓取体积。若将来重截截图，落盘后须依次做量化与 zopfli 无损重压缩（已在本节留痕）。
- 等价证据：重压缩前后逐像素 RGB 解码比对全部 identical、尺寸不变；manifest 经 JSON 解析校验且 screenshots 条目无回归；test 构建 exit=0、产物中两张截图字节与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、截图可达且尺寸正确、首页/工具页无回归（验收结果见台账）。

## R12aj 落地（2026-11-28，Manifest 补 launch_handler 启动处理声明）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起没有 `launch_handler` 字段。按 Web App Manifest 规范，`launch_handler` 决定已安装应用被再次启动（点图标、点 shortcuts 快捷方式、系统分享/协议唤起等）时如何处理窗口；缺省时各平台按默认策略处理，Chromium 的默认行为可能为每次启动新开一个窗口，用户从快捷方式直达某个工具时会攒出一排重复的工具箱窗口。与 R12ab 补 id、R12af 补 display_override、R12ag 补 prefer_related_applications 同族，这次缺的是启动处理声明。

- 处理：manifest 补 `"launch_handler": {"client_mode": "navigate-existing"}`（已有窗口时把该窗口导航到本次启动 URL 并聚焦，不再新开窗口；快捷方式直达工具的语义因此是「在现有窗口里打开该工具」），文件 1,653→1,706 B（+53 B）；其余字段、图标、screenshots 与 shortcuts 条目一字未改（脚本逐项比对除新增项外零变更）。
- 边界：launch_handler 目前由 Chromium 系浏览器实现，不支持的平台忽略该字段、按原默认策略启动，不产生负面影响；它不改任何页面内导航与运行时行为，也不引入 Service Worker。将来若产品形态改为希望每次启动都开新窗口，须同步改本字段（已在本节留痕）。
- 等价证据：manifest 经 JSON 解析校验通过且除 launch_handler 外字段与改前逐项相同；test 构建 exit=0、产物 manifest 与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、新字段值正确、icons/screenshots/shortcuts 与四目标页无回归（验收结果见台账）。

## R12ak 落地（2026-11-28，Manifest 补 handle_links 链接处理声明）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起没有 `handle_links` 字段。按 Web App Manifest 规范，`handle_links` 声明指向应用作用域内 URL 的链接应如何处理；缺省时平台自行决定，已安装应用的用户点开站内工具链接时可能仍在普通浏览器标签里打开、绕过已安装的 standalone 窗口，与 R12aj 刚补的「再次启动复用已有窗口」口径不衔接。与 R12ab 补 id、R12af 补 display_override、R12ag 补 prefer_related_applications、R12aj 补 launch_handler 同族，这次缺的是链接处理偏好声明。

- 处理：manifest 补 `"handle_links": "preferred"`（作用域内链接优先由已安装应用接管），文件 1,706→1,733 B（+27 B）；其余字段、图标、screenshots 与 shortcuts 条目一字未改（脚本逐项比对除新增项外零变更）。
- 边界：handle_links 目前主要由 Chromium 系浏览器实现，不支持的平台忽略该字段、按原默认策略打开链接，不产生负面影响；它不改任何页面内导航与运行时行为，也不引入 Service Worker。将来若希望站内链接一律留在浏览器，须同步改本字段为 not-preferred。
- 等价证据：manifest 经 JSON 解析校验通过且除 handle_links 外字段与改前逐项相同；test 构建 exit=0、产物 manifest 与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、新字段值正确、icons/screenshots/shortcuts 与四目标页无回归（验收结果见台账）。

## R12al 落地（2026-11-28，Manifest 补 orientation 方向声明）

R12 小盘点续项：`public/site.webmanifest` 自 R12s 新增起没有 `orientation` 字段。按 Web App Manifest 规范，`orientation` 声明已安装应用偏好的屏幕方向；缺省时平台按自身默认处理，部分平台对已安装应用会按设备自然方向或首选方向锁定，用户横屏使用桌面级工具（如双栏 Diff、宽表格类工具）时可能被迫竖屏。与 R12ae 补 dir、R12af 补 display_override、R12ak 补 handle_links 同族，这次缺的是方向偏好声明，且本站工具在横竖屏下均有完整布局（全站已过 320px 窄屏与桌面双视口冒烟），没有任何工具需要锁定方向。

- 处理：manifest 补 `"orientation": "any"`（明确任意方向均可、不锁定横竖屏，为规范登记值），文件 1,733→1,753 B（+20 B）；其余字段、图标、screenshots 与 shortcuts 条目一字未改（脚本逐项比对除新增项外零变更）。
- 边界：orientation 只是偏好声明，不改任何页面内布局与运行时行为，不支持的平台忽略该字段；将来若某个形态明确只适合横屏或竖屏，须同步改本字段（已在本节留痕）。
- 等价证据：manifest 经 JSON 解析校验通过且除 orientation 外字段与改前逐项相同；test 构建 exit=0、产物 manifest 与源文件一致；无头 Chrome 冒烟核对 manifest 可达可解析、新字段值正确、icons/screenshots/shortcuts 与四目标页无回归（验收结果见台账）。

## R12am 落地（2026-11-28，已安装 PWA 刘海屏安全区适配）

R12 小盘点续项：Manifest 已声明 `display: standalone`，应用可被安装到主屏幕全屏运行，但 `index.html` 的 viewport 没有 `viewport-fit=cover`、全站 CSS 也没有任何 `env(safe-area-inset-*)`——在刘海/圆角屏设备上，已安装应用要么被系统保守地避开整个刘海区域留出不对称空白，要么（在允许延伸的平台上）顶栏与页脚内容可能被刘海/手势条遮挡。与 R12s 以来补齐 PWA 声明同族，这次缺的是安全区布局适配。

- 处理：viewport 补 `viewport-fit=cover`（允许页面延伸到全屏、由页面自己负责避让）；`Header.vue` 追加安全区规则块——顶栏 `padding-top: env(safe-area-inset-top)`、容器左右以 `max(原间距, env(safe-area-inset-left/right))` 取大（桌面 24px / ≤768px 12px / ≤420px 8px 三档与既有间距逐档对应）；`Footer.vue` 同理追加——容器底部 `calc(原间距 + env(safe-area-inset-bottom))`（桌面 24px / ≤640px 20px）、左右 max() 同口径。追加规则用 `.header .container` / `.footer .container` 更高特异性书写，确保不被既有媒体查询里的 padding 简写覆盖。
- 边界：无安全区的设备（桌面浏览器、普通安卓）env() 恒为 0，max()/calc() 结果与改前逐像素一致、零视觉变化；本项只适配常驻的顶栏与页脚两处全宽元素，页面主体为居中限宽容器（左右各有 ≥16px 内边距且不贴边固定），不在本轮扩围。将来新增贴边固定元素（如底部导航条）时须按本口径补其安全区内边距（已在本节留痕）。
- 等价证据：无头 Chrome 实测改前/改后桌面 1280 与移动 390 两视口下顶栏高度、容器左右内边距、页脚底部内边距的计算值逐项一致且无溢出（验收结果见台账）；test 构建 exit=0、产物 index.html 含 viewport-fit=cover、CSS 产物含 safe-area-inset 规则。

## R12an 落地（2026-11-28，index.html 补 color-scheme 元声明）

R12 小盘点续项：本站自 R4a 起支持亮/暗双主题，`src/style.css` 已按主题在根元素上声明 CSS `color-scheme: light / dark`，首屏脚本也会同步 `documentElement.style.colorScheme`；但 `index.html` 的 head 里从没有 `<meta name="color-scheme">`。该 meta 是浏览器在 CSS 加载与执行之前就能读到的配色方案声明：缺省时浏览器只能按默认亮色渲染原生控件、滚动条与页面初始背景，暗色用户在首屏瞬间可能先看到亮色原生 UI 再切换，且部分平台的自动深色处理（强制变暗）无法得知本站已原生支持暗色。与 R12i/R12u 补齐 head 声明同族，这次缺的是配色方案元声明。

- 处理：index.html 在 theme-color 后补 `<meta name="color-scheme" content="light dark" />`（顺序与 CSS 声明口径一致：默认亮色、同时声明支持暗色），文件 5,860→5,914 B（+54 B）；其余 head 标签、首屏主题脚本与 style.css 的逐主题 color-scheme 一字未改。
- 边界：meta 只声明「本站同时支持亮与暗」，具体用哪一种仍由既有主题机制（edt:theme + 首屏脚本 + CSS 变量）决定，不新增主题逻辑、不改任何运行时行为；将来若取消暗色支持，须同步把本 meta 改为仅 light（已在本节留痕）。
- 等价证据：改后 head 经解析核对 meta 存在且值为 light dark、theme-color 与首屏脚本无回归；test 构建 exit=0、产物 index.html 含本 meta；无头 Chrome 冒烟核对亮/暗两主题下根元素 computed colorScheme 与改前一致、首页/工具页无回归（验收结果见台账）。

## R12ao 落地（2026-11-28，index.html 补 format-detection 禁自动识别）

R12 小盘点续项：`index.html` 从没有 `<meta name="format-detection">`。iOS Safari 默认会把页面文本里长得像电话号码、日期、地址、邮箱的字符串自动改成可点链接——本站工具的输出区恰恰满是这类内容：时间戳转换的日期、常用端口与状态码的数字串、IP/CIDR 结果、文本统计的数字、示例里的邮箱样式文本，都可能被自动加链，轻则样式被改（变蓝带下划线）、重则点一下跳去拨号/日历，打断工具使用。与 R12an 补 color-scheme 同族，这次缺的是禁止自动识别声明。

- 处理：index.html 在 color-scheme 后补 `<meta name="format-detection" content="telephone=no, date=no, address=no, email=no" />`（四类自动识别全关），文件 5,914→6,005 B（+91 B）；其余 head 标签与页面内真实链接（页脚/导航等显式 `<a>`）一字未改——本声明只关浏览器自动猜测加链，不影响任何显式链接。
- 边界：format-detection 主要由 iOS Safari（及部分安卓 WebView）实现，不支持的引擎忽略该字段、行为不变；它不改任何运行时逻辑。将来若某页确实希望电话/邮箱可点，应在该处用显式 `<a href="tel:/mailto:">` 实现，不得删本声明放开自动识别（已在本节留痕）。
- 等价证据：改后 head 经解析核对 meta 存在且四项值正确、color-scheme/theme-color 无回归；test 构建 exit=0、产物 index.html 含本 meta；无头 Chrome 冒烟核对首页/工具页标题与按页元标签同步无回归、双视口无溢出、无 pageerror（验收结果见台账；iOS 真机自动识别关闭效果待 morijiu 有空时确认）。

## R12ap 落地（2026-11-28，JSON-LD 补 inLanguage 语言声明）

R12 小盘点续项：本站语言在各处都已声明——`<html lang="zh-CN">`、`og:locale` 为 `zh_CN`、Manifest 有 `lang: "zh-CN"`，唯独 `index.html` 的 JSON-LD（WebApplication 结构化数据）没有 `inLanguage`。按 Schema.org 规范，`inLanguage` 声明该应用内容所用语言；缺省时搜索引擎与结构化数据消费方只能靠页面其他信号猜测本站语言，与 R12e「JSON-LD 按页同步」同族，这次缺的是站点级语言字段本身。

- 处理：JSON-LD 在 `name` 后补 `"inLanguage": "zh-CN"` 一行（与 html lang / Manifest lang 逐字一致），index.html 6,005→6,034 B（+29 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写 url/description、经 JSON 解析后回写，其余字段（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：inLanguage 是站点级声明、不随路由变化（全站均为中文），不进 syncJsonLd 的按页改写范围；将来若推出其他语言版本，须按多语言形态改本字段（数组或按页同步），不得只改 html lang 了事（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 inLanguage 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12aq 落地（2026-11-28，index.html 补 application-name 标准应用名声明）

R12 小盘点续项：本站应用名在各平台专用通道都已声明——Manifest 有 `name: "极速开发工具箱"`、iOS 有 `apple-mobile-web-app-title`（短名「开发工具箱」），唯独 `index.html` 的 head 里没有标准的 `<meta name="application-name">`。该 meta 是 HTML 规范登记的应用名声明，供浏览器固定站点、收藏与部分系统集成读取应用正式名称；缺省时这些消费方只能拿页面 `<title>`（含一长串工具枚举的 SEO 标题）当应用名，截断后既不完整也不稳定。与 R12u 补 iOS 主屏幕声明同族，这次缺的是标准通道的应用名本身。

- 处理：index.html 在 manifest 链接后、mobile-web-app-capable 前补 `<meta name="application-name" content="极速开发工具箱" />`（与 Manifest `name` 逐字一致，用正式全名而非 iOS 短名），文件 6,034→6,103 B（+69 B）；其余 head 标签、Manifest 与 iOS 专用标题一字未改。
- 边界：application-name 只是名称声明，不改任何页面标题、导航与运行时行为，不支持的浏览器忽略该字段；将来产品改名时须与 Manifest `name`、`og:site_name` 与本字段一并同步（已在本节留痕）。
- 等价证据：改后 head 经解析核对 meta 单份且值与 Manifest name 逐字一致、apple-mobile-web-app-title 与 theme-color 无回归；test 构建 exit=0、产物 index.html 含本 meta；无头 Chrome 冒烟核对首页/工具页应用名在位、按页标题同步无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12ar 落地（2026-11-28，index.html 补 sitemap 链接发现声明）

R12 小盘点续项：本站 sitemap 的发现通道只有一条——`public/robots.txt` 末尾的 `Sitemap:` 行（R12a 整理后保留）；`index.html` 里从没有 `<link rel="sitemap">`。`rel="sitemap"` 是登记在册的链接关系类型，head 里的这条 link 是爬虫与站点工具发现站点地图的第二条标准通道；缺省时只读页面 head、不读 robots.txt 的消费方无从得知 sitemap 位置，与 R12d「sitemap 内容校准」同族，这次缺的是 head 侧的发现声明本身。

- 处理：index.html 在 canonical 后补 `<!-- Sitemap -->` 分节与 `<link rel="sitemap" type="application/xml" title="Sitemap" href="https://tools.morijiu.cn/sitemap.xml" />` 一行，href 与 robots.txt 的 Sitemap 行逐字一致（正式域名绝对地址），文件 6,103→6,235 B（+132 B）；其余 head 标签与 sitemap.xml 内容一字未改。
- 边界：本声明只是发现提示，不改 sitemap 内容、抓取规则与任何运行时行为；将来 sitemap 改名或拆分多文件时，须与 robots.txt 的 Sitemap 行一并同步（已在本节留痕）。
- 等价证据：改后 head 经解析核对 link 单份且 href/type 正确、canonical 与 application-name 无回归；test 构建 exit=0、产物 index.html 含本 link；无头 Chrome 冒烟核对首页/工具页/404 该 link 在位且指向的 /sitemap.xml 可达可解析、双视口无溢出、无 pageerror（验收结果见台账）。

## R12as 落地（2026-11-28，JSON-LD 补 browserRequirements 浏览器需求声明）

R12 小盘点续项：本站是纯前端工具站，全部工具都靠 JavaScript 在本地运行——R12n 已为此在 index.html 加了 noscript 兜底（禁用 JS 时只剩说明文案）。但结构化数据里没有对应的机器可读声明：JSON-LD（WebApplication）只有 operatingSystem: "Any"，没写 Schema.org 为 WebApplication 定义的 browserRequirements，搜索引擎与结构化数据消费方无从得知「这个应用必须有 JavaScript 才能用」，可能把工具页当成普通静态文档页理解。与 R12ap 补 inLanguage 同族，这次缺的是站点级运行需求字段本身。

- 处理：JSON-LD 在 operatingSystem 后补 `"browserRequirements": "Requires JavaScript"` 一行，index.html 6,235→6,287 B（+52 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写 url/description、经 JSON 解析后回写，其余字段（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：browserRequirements 是站点级声明、不随路由变化（全站工具均需 JS），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为，将来若推出无需 JS 的静态工具页，须同步复核本字段表述（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 browserRequirements 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12at 落地（2026-11-28，JSON-LD 补 softwareVersion 软件版本声明）

R12 小盘点续项：本站有真实且在用的版本口径——`package.json` 的 `version: "1.0.0"` 经 vite 构建注入、页脚版本徽标按环境显示（生产裸版本、测试 `_test`、开发 `_dev`）；但 `index.html` 的 JSON-LD（WebApplication 结构化数据）没有 Schema.org 为软件应用定义的 `softwareVersion`，结构化数据消费方无从得知当前应用版本。与 R12ap 补 inLanguage、R12as 补 browserRequirements 同族，这次缺的是站点级版本字段本身。

- 处理：JSON-LD 在 `browserRequirements` 后补 `"softwareVersion": "1.0.0"` 一行（与 `package.json` 的 version 逐字一致、取裸版本号不带环境后缀——环境后缀是本站展示口径、不是版本本身），index.html 6,287→6,321 B（+34 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写 url/description、经 JSON 解析后回写，其余字段（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：softwareVersion 是站点级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。**版本同步纪律（留痕）：今后升 `package.json` 的 version 时，须一并同步本字段**，两处不一致即以 package.json 为准修正本字段。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、softwareVersion 与 package.json 逐字一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 softwareVersion 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12au 落地（2026-11-28，JSON-LD 补 isAccessibleForFree 免费访问声明）

R12 小盘点续项：本站全部工具免费使用，JSON-LD 里已有 `offers.price: "0"` 表达价格，但没有 Schema.org 为 CreativeWork/WebApplication 定义的 `isAccessibleForFree` 布尔声明——该字段是结构化数据消费方判断「内容/应用是否可免费访问（无付费墙）」的直接机器可读信号，缺省时只能靠 offers 价格间接推断。与 R12ap 补 inLanguage、R12as 补 browserRequirements、R12at 补 softwareVersion 同族，这次缺的是站点级免费访问字段本身。

- 处理：JSON-LD 在 `softwareVersion` 后补 `"isAccessibleForFree": true` 一行，index.html 6,321→6,356 B（+35 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写 url/description、经 JSON 解析后回写，其余字段（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：isAccessibleForFree 是站点级声明、不随路由变化（全站工具均免费、无付费墙），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来若引入付费功能或付费墙，须同步把本字段改为 false 或按页区分，并同步复核 offers 表述（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、isAccessibleForFree 为布尔 true 且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 isAccessibleForFree 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12av 落地（2026-11-28，JSON-LD 补 screenshot 截图声明）

R12 小盘点续项：本站已有真实截图——R12ah 为 Manifest 安装展示截了首页桌面截图 `public/screenshots/home-wide.png`（实测 1280×720），但 `index.html` 的 JSON-LD（WebApplication 结构化数据）没有 Schema.org 为软件应用定义的 `screenshot`，结构化数据消费方无从得知该应用的界面截图，只能靠 og:image 的分享图间接代替，而分享图是品牌宣传图、不是真实界面。与 R12ap 补 inLanguage、R12as 补 browserRequirements、R12at 补 softwareVersion、R12au 补 isAccessibleForFree 同族，这次缺的是站点级截图字段本身。

- 处理：JSON-LD 在 `isAccessibleForFree` 后补 `"screenshot": "https://tools.morijiu.cn/screenshots/home-wide.png"` 一行（正式域名绝对地址，指向 Manifest screenshots 已在用的同一张桌面首页截图），index.html 6,356→6,430 B（+74 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写 url/description、经 JSON 解析后回写，其余字段（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：screenshot 是站点级声明、不随路由变化（截图为首页形态），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来首页视觉大改、按 R12ah 口径重截 Manifest 截图时，须同步复核本字段仍指向现行截图（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、screenshot 与 Manifest 桌面截图地址逐字一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 screenshot 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12aw 落地（2026-11-28，JSON-LD 补 featureList 功能清单声明）

R12 小盘点续项：本站有 72 个工具，但 `index.html` 的 JSON-LD（WebApplication 结构化数据）只有一段笼统的 `description`，没有 Schema.org 为软件应用定义的 `featureList`——结构化数据消费方无从以机器可读方式得知这个应用具体提供哪些功能，只能从描述 prose 里自行拆词。与 R12ap 补 inLanguage、R12at 补 softwareVersion、R12av 补 screenshot 同族，这次缺的是站点级功能清单字段本身。

- 处理：JSON-LD 在 `screenshot` 后补 `"featureList"` 一行，列明 JSON格式化、Base64编解码、URL编解码、时间戳转换、UUID生成、二维码生成与解码、密码生成、哈希计算、AES加密、图片压缩与格式转换、Cron解析、正则测试、文本对比等代表性工具，并注明共 72 个工具、全部在浏览器本地运行（工具名与总数与站内 tools-config 逐项核对），index.html 6,430→6,721 B（+291 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写 url/description、经 JSON 解析后回写，其余字段（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：featureList 是站点级声明、不随路由变化（清单为全站代表性功能而非单页工具），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来工具总数或代表性工具清单变化时，须同步复核本字段的总数与列名（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、featureList 与站内工具名/总数逐项一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 featureList 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12ax 落地（2026-11-28，JSON-LD 补 author 组织 url）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）里 `author` 是一个 Organization 对象，但只有 `@type` 与 `name`、没有 `url`——这是整段 JSON-LD 里唯一只有名称、没有地址的实体：顶层 `url`、`screenshot`、`offers` 等其余引用均为正式域名绝对地址，结构化数据消费方拿到作者组织名后无从定位其官网。与 R12ap 补 inLanguage、R12av 补 screenshot、R12aw 补 featureList 同族，这次缺的是作者实体的地址字段本身。

- 处理：JSON-LD 的 author 对象补 `"url": "https://tools.morijiu.cn/"` 一行（与顶层 `url`、canonical 逐字一致的正式域名根地址），index.html 6,721→6,765 B（+44 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，嵌套 author 对象（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：author.url 是站点级声明、不随路由变化（全站作者为同一组织），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来作者主体或官网地址变化时，须与顶层 url、canonical 一并同步（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、author.url 与顶层 url 逐字一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 author 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12ay 落地（2026-11-28，JSON-LD offers 补 availability 可用性声明）

R12 小盘点续项：`index.html` 的 JSON-LD 里 `offers` 是一个 Offer 对象，只有 `price: "0"` 与 `priceCurrency: "CNY"`、没有 Schema.org 为 Offer 定义的 `availability`——结构化数据消费方知道价格是免费，却无从得知该应用当前是否可获取（InStock / OutOfStock / Discontinued 等状态须靠猜）。本站全部工具在线可用、无下线计划，与 R12au 补 isAccessibleForFree、R12ax 补 author.url 同族，这次缺的是报价实体的可用性字段本身。

- 处理：JSON-LD 的 offers 对象补 `"availability": "https://schema.org/InStock"` 一行（Schema.org 规范登记的 ItemAvailability 枚举 URL），index.html 6,765→6,819 B（+54 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，嵌套 offers 对象（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：offers.availability 是站点级声明、不随路由变化（全站工具均在线可用），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来若站点停服或某形态下线，须同步把本字段改为 Discontinued/OutOfStock 并复核 offers 其余表述（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、offers.availability 为规范枚举 URL 且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 offers 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12az 落地（2026-11-28，JSON-LD 补 installUrl 安装地址声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）有顶层 `url`，但没有 Schema.org 为 SoftwareApplication 定义的 `installUrl`——结构化数据消费方无从以机器可读方式得知该 Web 应用的安装/访问入口，只能把普通网址字段当作入口猜测。本站为可安装的 Web 应用（已配 Manifest 与安装图标），其安装入口即正式域名根地址。与 R12ap 补 inLanguage、R12av 补 screenshot、R12ax 补 author.url 同族，这次缺的是应用安装入口字段本身。

- 处理：JSON-LD 在顶层 `url` 后补 `"installUrl": "https://tools.morijiu.cn/"` 一行（与顶层 `url`、canonical 逐字一致的正式域名根地址），index.html 6,819→6,868 B（+49 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，其余字段（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：installUrl 是站点级声明、不随路由变化（各工具页的安装入口仍是站点根地址，安装后经 Manifest shortcuts/路由进入具体工具），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来站点根地址或安装形态变化时，须与顶层 url、canonical 一并同步（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、installUrl 与顶层 url 逐字一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 installUrl 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12ba 落地（2026-11-28，JSON-LD 补 publisher 发布者声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）有 `author`（含 @type/name/url，R12ax 补齐），但没有 Schema.org 为 CreativeWork/WebApplication 定义的 `publisher`——author 表示内容创作者、publisher 表示发布该应用的组织，二者是消费方区分「谁做的」与「谁发布的」的两个独立字段；缺 publisher 时发布主体只能靠 author 间接猜测。与 R12ax 补 author.url 同族，这次缺的是发布者实体本身。

- 处理：JSON-LD 在 `author` 后补 `publisher` 对象（`@type: Organization`、`name: 极速开发工具箱`、`url: https://tools.morijiu.cn/`，与 author 对象逐字一致——本站创作与发布为同一主体），index.html 6,868→7,015 B（+147 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，嵌套 publisher 对象原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：publisher 是站点级声明、不随路由变化（全站发布者为同一组织），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来发布主体与创作主体分离时，须分别复核 author 与 publisher，不得默认二者永远一致（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、publisher 与 author 逐字一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 publisher 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bb 落地（2026-11-28，JSON-LD publisher 补 logo 声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）里 `publisher` 是一个 Organization 对象，R12ba 新增时只有 `@type`/`name`/`url`、没有 Schema.org 为 Organization 定义的 `logo`——结构化数据消费方与搜索结果的组织展示拿到发布者名称与官网后，仍无从得知其标志图，只能靠 favicon 或 og:image 猜测，而 favicon 是小尺寸站点图标、og:image 是分享宣传图，都不是组织标志本身。与 R12ax 补 author.url、R12ba 补 publisher 同族，这次缺的是发布者实体的标志字段本身。

- 处理：JSON-LD 的 publisher 对象补 `"logo": "https://tools.morijiu.cn/icons/icon-512.png"` 一行（正式域名绝对地址，指向 Manifest icons 已在用的同一枚 512×512 PNG 应用图标，实测尺寸 512×512 与声明用途吻合），index.html 7,015→7,078 B（+63 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，嵌套 publisher 对象（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：publisher.logo 是站点级声明、不随路由变化（全站发布者为同一组织），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来应用图标更换时，须同步复核本字段仍指向现行图标，并与 Manifest icons 一并核对（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、publisher.logo 与 Manifest 512 图标地址逐字一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 publisher.logo 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bc 落地（2026-11-28，JSON-LD author 补 logo 声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）里 `author` 与 `publisher` 是同一个 Organization（R12ba 留痕：本站创作与发布为同一主体、两对象逐字一致），但 R12bb 只给 publisher 补了 `logo`，author 仍只有 `@type`/`name`/`url`——同一组织在同一段结构化数据里一处有标志、一处没有，消费方从作者实体仍无从得知其标志图，只能靠 favicon 或 og:image 猜测。与 R12ax 补 author.url、R12bb 补 publisher.logo 同族，这次缺的是作者实体的标志字段本身。

- 处理：JSON-LD 的 author 对象补 `"logo": "https://tools.morijiu.cn/icons/icon-512.png"` 一行（与 publisher.logo 逐字一致，指向 Manifest icons 已在用的同一枚 512×512 PNG 应用图标，实测尺寸 512×512），index.html 7,078→7,141 B（+63 B，与 R12bb 同字段增量一致）；其余字段一字未改，改后 author 与 publisher 两对象恢复逐字一致。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，嵌套 author 对象（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：author.logo 是站点级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来应用图标更换时，须与 publisher.logo、Manifest icons 三处一并同步复核（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、author.logo 与 publisher.logo 及 Manifest 512 图标地址逐字一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 author.logo 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bd 落地（2026-11-28，JSON-LD 补 dateModified 修改日期声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）没有任何日期字段，但本站的真实变更日期在另一处已有校准口径——R12d 已把 sitemap 全部 74 条 URL 的 lastmod 校准为 2026-11-28（当天 R2–R5 全站能力与 R12 系列逐页变更落地之日，git 提交记录可查）。结构化数据消费方从 sitemap 能得知页面修改日期、从 JSON-LD 却无从得知应用本身的修改日期，两条标准通道口径不一致。与 R12ap 补 inLanguage、R12at 补 softwareVersion、R12av 补 screenshot 同族，这次缺的是站点级日期字段本身。

- 处理：JSON-LD 顶层补 `"dateModified": "2026-11-28"` 一行（Schema.org 为 CreativeWork 定义的修改日期字段，WebApplication 继承之），取值与 sitemap 现行 lastmod 逐字一致，index.html 7,141→7,177 B（+36 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，本字段原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：dateModified 是站点级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。未补 datePublished——本站初始上线日期无可靠留痕，不编造。将来全站级变更落地时，须与 sitemap lastmod 同步更新本字段（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、dateModified 与 sitemap lastmod 逐字一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 dateModified 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12be 落地（2026-11-28，JSON-LD offers 补 url 报价地址声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）里 `offers` 是一个 Offer 对象，有 `price`/`priceCurrency`/`availability`（R12ay 补），但没有 Schema.org 为 Offer 定义的 `url`——这是整段 JSON-LD 里最后一个只有属性、没有地址的嵌套实体：顶层有 `url`/`installUrl`，`author`/`publisher` 两组织均有 `url`（R12ax/R12ba），唯独报价本身不指向任何获取地址，结构化数据消费方知道价格与可用性，却无从得知该报价在哪里兑现。与 R12ax 补 author.url、R12ay 补 offers.availability 同族，这次缺的是报价实体的地址字段本身。

- 处理：JSON-LD 的 offers 对象补 `"url": "https://tools.morijiu.cn/"` 一行（与顶层 `url`、`installUrl`、canonical 逐字一致的正式域名根地址——本站报价的兑现入口即站点根地址），index.html 7,177→7,221 B（+44 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，嵌套 offers 对象（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：offers.url 是站点级声明、不随路由变化（各工具页的报价入口仍是站点根地址），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来站点根地址变化时，须与顶层 url、installUrl、canonical 一并同步（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、offers.url 与顶层 url/installUrl 逐字一致且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 offers.url 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bf 落地（2026-11-28，JSON-LD 补 @id 应用实体标识声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）有 `@context`/`@type`/`url`/`installUrl` 等字段，但没有 `@id`——`@id` 是 JSON-LD 为实体声明稳定标识符的关键字，消费方跨页面、跨抓取合并同一实体时靠它认出「这是同一个应用」，缺省时只能靠 `url` 猜测实体身份，而 `url` 在本站会经 syncJsonLd 按页改写为当前工具页地址（每页都不同），恰恰不能充当稳定标识。与 R12ab 给 Manifest 补 `id` 稳定应用身份同族，这次缺的是结构化数据侧的实体标识本身。

- 处理：JSON-LD 顶层在 `@type` 后补 `"@id": "https://tools.morijiu.cn/#webapplication"` 一行（正式域名根地址加固定片段，与顶层 `url` 同源、但不随路由变化），index.html 7,221→7,278 B（+57 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，本字段原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：@id 是站点级实体标识、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来应用实体拆分或根地址变化时，须与顶层 url、Manifest id 一并复核（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、@id 与顶层 url 同源且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 @id 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bg 落地（2026-11-28，JSON-LD 组织实体补 @id 标识声明）

R12 小盘点续项：`index.html` 的 JSON-LD 顶层应用实体已有 `@id`（R12bf 补 `https://tools.morijiu.cn/#webapplication`），但嵌套的 `author` 与 `publisher` 两个 Organization 对象都没有 `@id`——同一组织在同一段结构化数据里出现两次（创作与发布为同一主体、两对象逐字一致），消费方跨页、跨抓取合并组织实体时只能靠 `name`/`url` 猜测身份，而 `url` 是官网地址、不是实体标识。与 R12bf 补顶层 @id 同族，这次缺的是组织实体本身的稳定标识。

- 处理：JSON-LD 的 author 与 publisher 对象各补 `"@id": "https://tools.morijiu.cn/#organization"` 一行（与顶层 `@id` 同源、片段不同，两组织对象共用同一 @id 以表明是同一实体，改后两对象仍逐字一致），index.html 7,278→7,392 B（+114 B，即两行各 +57 B，与顶层 @id 行增量一致）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，嵌套组织对象（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：组织 @id 是站点级实体标识、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来创作主体与发布主体分离时，须给两对象分配不同 @id 并分别复核，不得再默认共用（已在本节留痕）；根地址变化时须与顶层 @id、url 一并复核。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、author 与 publisher 的 @id 相同且两对象仍逐字一致、除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的组织 @id 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bh 落地（2026-11-28，JSON-LD 组织实体补 sameAs 声明）

R12 小盘点续项：`index.html` 的 JSON-LD 里 `author` 与 `publisher` 两个 Organization 对象已有 `@id`/`name`/`url`/`logo`（R12ax–R12bg 逐项补齐），但没有 Schema.org 为组织/个人定义的 `sameAs`——该字段专指该实体在其他平台的公开主页地址，消费方靠它把组织与外部平台账号关联起来。本站 About 页「联系我」一节公开展示了 GitHub 主页 `https://github.com/MoRijiu`（与 About 页链接逐字一致、可核查），但结构化数据里从未声明这层关联。与 R12ax 补 author.url、R12bg 补组织 @id 同族，这次缺的是组织实体的外部主页关联本身。

- 处理：JSON-LD 的 author 与 publisher 对象各补 `"sameAs": ["https://github.com/MoRijiu"]` 一行（数组形式、单元素，与 About 页公开链接逐字一致，改后两对象仍逐字一致），index.html 7,392→7,492 B（+100 B，两处各 +50 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，嵌套组织对象（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：sameAs 是站点级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。只收录 About 页已公开的主页型链接，未把联系邮箱写进结构化数据（sameAs 指公开主页、非联系方式）；将来组织新增/变更公开平台主页时，须与 About 页联系方式一并同步复核（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、author 与 publisher 的 sameAs 相同且两对象仍逐字一致、除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 sameAs 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bi 落地（2026-11-28，JSON-LD 组织实体补 description 声明）

R12 小盘点续项：`index.html` 的 JSON-LD 里 `author` 与 `publisher` 两个 Organization 对象已有 `@id`/`name`/`url`/`logo`/`sameAs`（R12ax–R12bh 逐项补齐），但没有 Schema.org 为组织定义的 `description`——结构化数据消费方拿到组织名称、官网、标志与外部主页后，仍无从得知这个组织是做什么的，只能靠顶层应用的 description 间接猜测，而组织与应用是两个独立实体。与 R12ax 补 author.url、R12bh 补组织 sameAs 同族，这次缺的是组织实体的简介字段本身。

- 处理：JSON-LD 的 author 与 publisher 对象各补 `"description"` 一行，文案与 `public/site.webmanifest` 的 `description` 逐字一致（「提供JSON格式化、Base64编解码、UUID生成器等丰富的在线开发工具，全部在浏览器本地运行。」——Manifest 里对同一主体的现行简介，不另造文案），index.html 7,492→7,784 B（+292 B，两处各 +146 B）；其余字段一字未改，改后两对象仍逐字一致。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，嵌套组织对象（含本字段）原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：组织 description 是站点级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来 Manifest 简介文案变更时，须同步复核本字段保持两处逐字一致（已在本节留痕）；创作主体与发布主体分离时（R12ba 留痕）须分别复核两对象的 description。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、author 与 publisher 的 description 相同且与 Manifest description 逐字一致、两对象仍逐字一致、除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的组织 description 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bj 落地（2026-11-28，JSON-LD 顶层补 image 声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）有 `screenshot`（R12av 补，真实界面截图），但没有 Schema.org 为 CreativeWork 定义的 `image`——该字段指该应用的代表图，消费方在卡片与结果展示里取图时靠它，而本站的代表图早已存在且口径固定：head 里的 `og:image` 指向 `og-image.png`（实测 1200×630，与 og:image:width/height 声明一致）。结构化数据消费方目前只能从 Open Graph 通道取这张图、从 JSON-LD 通道取不到。与 R12av 补 screenshot 同族，这次缺的是顶层实体的代表图字段本身；`screenshot` 与 `image` 语义不同（真实界面 vs 代表图），不互相替代。

- 处理：JSON-LD 顶层在 `screenshot` 后补 `"image": "https://tools.morijiu.cn/og-image.png"` 一行（与 og:image、og:image:secure_url 逐字一致的正式域名绝对地址），index.html 7,784→7,840 B（+56 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description、经 JSON 解析后回写，本字段原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：image 是站点级声明、不随路由变化（代表图为站点级品牌图、非单页截图），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来 og 分享图更换时，须与 og:image、og:image:secure_url、twitter:image 一并同步复核本字段（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、image 与 og:image 逐字一致、目标图实测 1200×630 且除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 image 保留且顶层 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bk 落地（2026-11-28，About 页版权口径统一）

R12 小盘点续项：全站页脚（Footer.vue）自 R5 起版权口径已统一为动态年份的 `© {{ currentYear }} morijiu.cn · 极速开发工具箱`，但 About 页底部「页脚声明」区的版权行仍是接手前硬写的 `© 2025 极速开发工具箱 | Made with ❤️ and ☕`——年份写死（2026 年起即过期显示）、主体与分隔口径与全站页脚不一致，同一站点两处版权两种写法。全仓检索确认这是唯一一处硬写版权（其余 © 均为工具示例数据）。

- 处理：About.vue 版权行改为 `© {{ currentYear }} morijiu.cn · 极速开发工具箱 | Made with ❤️ and ☕`（年份与主体/分隔对齐 Footer 现行口径，保留 About 自有的 Made with 后缀），script setup 补 `const currentYear = new Date().getFullYear()`（与 Footer 同写法）；其余内容一字未改。
- 边界：只统一版权行，年份改为运行时动态计算、今后跨年自动更新，不再需要逐年手改；不改任何其他文案与布局。
- 等价证据：改后全仓检索硬写年份版权清零；test 构建 exit=0；无头 Chrome 冒烟核对 About 页版权行渲染为当前年份 + morijiu.cn 口径、页脚版权无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bl 落地（2026-11-28，JSON-LD softwareVersion 改构建版本自动同步）

R12 小盘点续项：`index.html` 的 JSON-LD 里 `softwareVersion: "1.0.0"` 是硬写值（R12at 补入），与 `package.json` 的 `version` 靠人工同步纪律保持一致（R12at 留痕：升 version 时须一并同步本字段）——而本站的真实版本已有构建注入的唯一口径：vite 把 `package.json` 的 version 注入 `__APP_VERSION__`、页脚版本徽标即由此渲染。硬写值一旦在升版本时漏改，结构化数据里的版本就会与页脚徽标、与实际构建不一致，且无任何机制能发现。与 R12e 的 JSON-LD 按页同步同族，这次缺的是版本字段与构建口径的自动对齐本身。

- 处理：路由守卫 `syncJsonLd` 在改写 url/description 时一并把 `softwareVersion` 写为 `src/config/version.js` 导出的 `APP_VERSION`（即构建注入的裸版本号、不带 `_test`/`_dev` 环境后缀，与 R12at 口径一致）；`index.html` 静态值保持 `1.0.0` 不变（与当前 package.json 一致，首屏未执行 JS 前读到的仍是正确值）。其余字段一字未改，404 移除与模板恢复逻辑不受影响（恢复后首次同步即写入当前构建版本）。
- 边界：R12at 的人工同步纪律自此由自动同步取代——今后升 `package.json` 的 version 无需再手改 index.html 的本字段，静态值仅作首屏兜底；它不改任何其他运行时行为。
- 等价证据：当前 package.json 与 index.html 均为 1.0.0，改后 JSON-LD 经无头 Chrome 冒烟核对工具页/首页的 softwareVersion 均为构建版本且与页脚徽标裸版本一致、url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；test 构建 exit=0。

## R12bm 落地（2026-11-28，JSON-LD featureList 与 404 描述的工具总数改配置自动同步）

R12 小盘点续项：本站工具总数已有唯一口径——`tools-config` 的 `totalToolCount`（首页统计即由此渲染），但仍有两处用户可见文案把总数硬写为 72：`index.html` JSON-LD 的 `featureList` 末尾「等72个工具」（R12aw 补入，靠「工具总数变化须同步复核」的人工纪律防漂移），与路由守卫里 404 页 meta description 的「搜索 72 个在线开发工具」。增删工具时任一处漏改，就会与首页统计自相矛盾，且无任何机制能发现。与 R12bl 把 softwareVersion 改构建版本自动同步同族，这次缺的是工具总数与配置口径的自动对齐本身。

- 处理：`syncJsonLd` 在改写 url/description/softwareVersion 时，一并把 `featureList` 中「等N个工具」的数字段改写为 `totalToolCount`（正则只替换计数段，代表性工具清单文案本身不动）；404 路由 meta 的 description 改为模板字符串直接引用 `totalToolCount`。`index.html` 静态 featureList 保持现值不变（与当前配置一致，首屏未执行 JS 前读到的仍是正确值）。其余字段一字未改，404 移除与模板恢复逻辑不受影响。
- 边界：R12aw 的人工复核纪律自此收窄为「代表性工具清单变化时复核清单本身」，总数不再需要手改；README/docs 里的工具数仍为文档人工维护口径，不在自动同步范围。它不改任何其他运行时行为。
- 等价证据：当前 totalToolCount 与两处硬写值均为 72，改后文案与改前逐字一致；test 构建 exit=0；无头 Chrome 冒烟核对工具页/首页 featureList 总数与配置一致、404 页 description 含配置总数、softwareVersion 与 url/description 按页同步无回归、404 移除 JSON-LD 无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bn 落地（2026-11-28，JSON-LD 顶层补 sameAs 应用源码仓声明）

R12 小盘点续项：`index.html` 的 JSON-LD 里 `author` 与 `publisher` 两个 Organization 对象已有 `sameAs`（R12bh 补，指向组织在 GitHub 的个人主页），但顶层 WebApplication 实体本身没有 `sameAs`——该字段专指该实体在其他平台的公开页面地址，消费方靠它把实体与外部平台页面关联起来。本站应用的公开源码仓地址早已在站内公开展示：页脚与 About 页均链接 `https://github.com/MoRijiu/easy-dev-tools`（与本节处理逐字一致，且经 gh 核实该仓为 PUBLIC），但结构化数据里从未声明这层应用级关联。与 R12bh 补组织 sameAs 同族，这次缺的是应用实体本身的外部页面关联；组织 sameAs 指向个人主页、应用 sameAs 指向源码仓，二者指向不同页面、不互相替代。

- 处理：JSON-LD 顶层在 `featureList` 后补 `"sameAs": ["https://github.com/MoRijiu/easy-dev-tools"]` 一行（数组形式、单元素，与页脚/About 公开链接逐字一致），index.html 7,840→7,903 B（+63 B）；其余字段一字未改。路由守卫的 syncJsonLd 只改写顶层 url/description/softwareVersion/featureList、经 JSON 解析后回写，本字段原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：sameAs 是站点级声明、不随路由变化（全站应用为同一实体、源码仓为同一地址），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来应用源码仓迁移或新增应用级公开页面时，须与页脚/About 的仓库链接一并同步复核（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、顶层 sameAs 与页脚/About 公开链接逐字一致且与组织 sameAs 指向不同页面、除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的顶层 sameAs 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bo 落地（2026-11-28，JSON-LD screenshot 补移动窄图声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）里 `screenshot` 只有桌面宽图一条（R12av 补入，指向 `screenshots/home-wide.png`），但本站的真实截图早已是两张——R12ah 为 Manifest 安装展示截了桌面 1280×720（wide）与移动 390×844（narrow）两张，Manifest `screenshots` 两条齐全，JSON-LD 通道却只声明了桌面形态，结构化数据消费方无从得知该应用在移动端的界面形态。与 R12av 补 screenshot、R12ah 补 Manifest 双图同族，这次缺的是 JSON-LD 侧的第二种形态声明本身；Schema.org 的 `screenshot` 可取多值，JSON-LD 数组即其标准表达。

- 处理：JSON-LD 顶层 `screenshot` 由单字符串改为双元素数组 `["https://tools.morijiu.cn/screenshots/home-wide.png", "https://tools.morijiu.cn/screenshots/home-narrow.png"]`（顺序与 Manifest screenshots 一致：wide 在前、narrow 在后，两地址均为正式域名绝对地址、与 Manifest 的 src 逐项对应），index.html 7,903→7,961 B（+58 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，screenshot 数组原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：screenshot 是站点级声明、不随路由变化（两张均为首页形态），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来首页视觉大改按 R12ah 口径重截 Manifest 截图时，须同步复核本数组仍与 Manifest screenshots 逐项对应（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、screenshot 数组与 Manifest screenshots 逐项一致、两张图实测尺寸与 Manifest sizes 声明一致（1280×720 / 390×844）、除本字段外其余字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本数组；无头 Chrome 冒烟核对工具页 JSON-LD 的 screenshot 数组保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bp 落地（2026-11-28，JSON-LD 补 license 许可证声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）里从未声明许可证，但本站的许可证早已落地——R12x 补入仓库根目录 `LICENSE`（MIT），README 与仓库主页均据此展示 MIT 许可，结构化数据通道却没有这层声明，消费方无从从结构化数据得知该应用的授权条款。与 R12bn 补顶层 sameAs 指向源码仓同族，这次缺的是应用实体本身的许可证声明本身；Schema.org 的 `license` 即指「适用于该内容的许可文档，通常以 URL 指明」。

- 处理：JSON-LD 顶层在 `sameAs` 后补 `"license": "https://github.com/MoRijiu/easy-dev-tools/blob/main/LICENSE"` 一行（正式仓库 main 分支上 LICENSE 文件的公开地址，与 R12x 落地的 MIT LICENSE 逐字对应），index.html 7,961→8,041 B（+80 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，license 原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：license 是站点级声明、不随路由变化（全站应用为同一实体、同一许可证），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来许可证变更或 LICENSE 文件迁移时，须与仓库 LICENSE 与 README 的许可声明一并同步复核（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、license 地址指向的 LICENSE 文件实测为 MIT 且与仓库一致、除新增项外其余字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 license 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bq 落地（2026-11-28，JSON-LD 顶层补 alternateName 英文名声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）顶层只有中文 `name`「极速开发工具箱」，但本站的英文名早已公开并用——仓库 `README.md` 与 `docs/DESIGN.md`、`docs/REQUIREMENTS.md` 三份文档的标题均为「极速开发工具箱 (Easy Dev Tools)」，仓库名本身也是 easy-dev-tools。结构化数据里从未声明这层别名，消费方按英文名检索/关联该应用时无从匹配。与 R12bn 补顶层 sameAs、R12bp 补 license 同族，这次缺的是应用实体本身的英文别名字段；Schema.org 的 `alternateName` 即指实体的替代名称。

- 处理：JSON-LD 顶层在 `name` 后补 `"alternateName": "Easy Dev Tools"` 一行（与三份文档标题括号内的英文名逐字一致），index.html 8,041→8,082 B（+41 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，alternateName 原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：alternateName 是站点级声明、不随路由变化（全站应用为同一实体、别名唯一），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。组织对象（author/publisher）的名称仍只有中文名——英文名在文档里修饰的是产品/应用本身，未见组织以英文名公开自称，不给组织对象硬加。将来英文名变更时，须与 README/DESIGN/REQUIREMENTS 三份文档标题一并同步复核（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、alternateName 与三份文档标题的英文名逐字一致、除新增项外其余字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 alternateName 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12br 落地（2026-11-28，JSON-LD 顶层补 applicationSubCategory 子分类声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）顶层只有 Schema.org 的 `applicationCategory: "DeveloperApplication"`（宽泛的「开发类应用」大类），从未声明其配套的 `applicationSubCategory`——该字段专指应用在大类之下的细分类别，结构化数据消费方做分类筛选/聚合时靠它把本站与游戏开发、移动开发等其他开发类应用区分开。本站的细分类别口径在站内早已固定：标题与 og:title 为「极速开发工具箱 - 在线开发者工具集合」、meta keywords 含「开发者工具箱」，产品定位即面向开发者的通用工具集合，只是结构化数据通道从未声明这层子分类。与 R12ap 补 inLanguage、R12as 补 browserRequirements 同族，这次缺的是应用实体本身的子分类字段。

- 处理：JSON-LD 顶层在 `applicationCategory` 后补 `"applicationSubCategory": "开发者工具"` 一行（与站内标题/关键词的类别口径一致的中文类别词，与 `inLanguage: "zh-CN"` 同语言口径），index.html 8,082→8,133 B（+51 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，本字段原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：applicationSubCategory 是站点级声明、不随路由变化（全站应用为同一实体、同一子分类），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。取值未用 Manifest 的 categories（utilities/productivity 是应用商店货架分类、与 Schema.org 子分类不是同一套口径，不混用）。将来产品定位变更（如收窄为某一垂直领域工具）时，须同步复核本字段。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、applicationSubCategory 与 applicationCategory 相邻且类别口径与站内标题/关键词一致、除新增项外其余字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的本字段保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bs 落地（2026-11-29，JSON-LD 顶层补 downloadUrl 下载地址声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）顶层有 `url` 与 `installUrl`，但没有 Schema.org 为 SoftwareApplication 定义的 `downloadUrl`——该字段专指应用的下载地址，结构化数据消费方按专用字段取下载入口时取不到，只能靠 `installUrl` 猜测。本站是可安装的 PWA（Manifest 齐全、display=standalone），下载/安装入口即站点根地址，与 `installUrl` 指向同一地址、只是字段语义不同（安装页 vs 下载地址），不互相替代。与 R12be 给 offers 补 url 同族，这次缺的是应用实体本身的下载地址字段。

- 处理：JSON-LD 顶层在 `installUrl` 后补 `"downloadUrl": "https://tools.morijiu.cn/"` 一行（与顶层 `url`、`installUrl`、canonical 逐字一致的正式域名根地址），index.html 8,133→8,183 B（+50 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，本字段原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：downloadUrl 是站点级声明、不随路由变化（全站应用为同一实体、下载入口为同一根地址），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。将来站点根地址变化时，须与顶层 url、installUrl、canonical 一并同步复核（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、downloadUrl 与顶层 url/installUrl 逐字一致、除新增项外其余字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 downloadUrl 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bt 落地（2026-11-29，dateModified 与 sitemap lastmod 同步校准至 2026-11-29）

R12 小盘点续项：R12bd 给 JSON-LD 补 `dateModified` 时留痕——将来全站级变更落地时，须与 sitemap lastmod 同步更新本字段。R12bs（2026-11-29 落地）改动的是全站共享的 `index.html`（JSON-LD 顶层补 downloadUrl，每页渲染都会带上），属全站级变更，但当时 `dateModified` 与 `public/sitemap.xml` 全部 74 条 `lastmod` 仍停在 2026-11-28，两条标准通道的修改日期已落后于最近一次全站变更日，与 R12d 校准 lastmod 同族，这次缺的是变更后的同步动作本身。

- 处理：JSON-LD 顶层 `dateModified` 由 `2026-11-28` 改为 `2026-11-29`（R12bs 合入日，git 提交记录可查）；sitemap 74 条 `lastmod` 统一由 `2026-11-28` 改为 `2026-11-29`。两文件字节数不变（等长日期替换），sitemap 的 loc 集合、顺序、changefreq 与 priority 一字未动，JSON-LD 其余字段一字未改。
- 边界：本次校准的依据是 R12bs 这一全站共享文件的变更，不是逐页内容逐一变更——后续若只有单个工具页变更，不应据此批量刷新全站 lastmod，只更新该页条目；全站级变更（共享 index.html / 全局样式 / 路由守卫等）落地时才按本口径同步两处。syncJsonLd 只改写 url/description/softwareVersion/featureList，dateModified 经 JSON 回写原样保留，404 移除不受影响。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、dateModified 为 2026-11-29 且除该字段外逐项相同；sitemap 经 XML 解析通过、74 条 loc 与改前逐项相同且 lastmod 全为 2026-11-29；test 构建 exit=0、产物含新日期；无头 Chrome 冒烟核对工具页 JSON-LD 的 dateModified 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bu 落地（2026-11-29，补 /.well-known/security.txt 安全联系文件）

R12 小盘点续项：站点没有 RFC 9116 定义的安全联系文件——`public/` 下无 `.well-known/security.txt`，实测请求 `/.well-known/security.txt` 返回 200 但 Content-Type 是 text/html、内容是 SPA 兜底页（8,352 B），安全研究者按标准路径找漏洞报告通道时拿到一页 HTML、无从联系。与 R12q 补 favicon.ico（默认路径被 SPA 兜底成 HTML）同族，这次缺的是标准安全联系文件本身。

- 处理：新增 `public/.well-known/security.txt`（153 B）：`Contact` 用 About 页「联系我」已公开的邮箱（与 About 页逐字一致，不新增任何未公开联系方式）；`Expires` 为 2027-11-28（自落地日起 364 天、满足 RFC 9116「一年以内」要求）；`Preferred-Languages: zh`；`Canonical` 指向正式域名的同一路径。其余可选字段（Policy/Acknowledgments/Encryption/Hiring）本站无对应公开页面或材料，一律不编造、留空不写。
- 边界：security.txt 是独立静态文件、不是页面，不进 sitemap，也不是全站级页面变更——按 R12bt 口径，本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。`Expires` 到期前须续期改日期（已在本节留痕：2027-11-28 前复核）；联系邮箱若在 About 页变更，须同步复核本文件。它不改任何运行时行为。
- 等价证据：文件按 RFC 9116 字段格式逐行校验（字段名/冒号/值、Expires 可解析且在未来一年内、Canonical 与正式域名一致）；test 构建 exit=0 且产物含 `.well-known/security.txt` 并与源文件逐字一致；无头 Chrome 冒烟核对首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 text/plain 且内容与本地一致（验收结果见台账）。

## R12bv 落地（2026-11-29，补 /humans.txt 人类可读站点信息文件）

R12 小盘点续项：站点没有 humans.txt 定义的人类可读站点信息文件——`public/` 下无 `humans.txt`，实测请求 `/humans.txt` 返回 200 但 Content-Type 是 text/html、内容是 SPA 兜底页（8,352 B），按标准路径找站点背后团队与技术信息时拿到一页 HTML。与 R12q 补 favicon.ico、R12bu 补 security.txt（默认/标准路径被 SPA 兜底成 HTML）同族，这次缺的是标准人类信息文件本身。

- 处理：新增 `public/humans.txt`（300 B）：`/* TEAM */` 段写开发者 Mo_Rijiu、其 GitHub 主页与 About 页已公开的联系邮箱（均与 About 页/Footer 逐字一致，不新增任何未公开信息）；`/* SITE */` 段写站点名（中英文）、正式域名、公开源码仓、语言 zh-CN、技术栈 Vue 3/Vite/Vue Router（与 README 技术栈一致）与 MIT 许可证。`index.html` 在 sitemap 链接后补 `<link rel="author" type="text/plain" href="/humans.txt" />` 发现声明（humans.txt 倡议的 link 发现方式），index.html 8,183→8,267 B（+84 B）；其余内容一字未改。
- 边界：humans.txt 是独立静态文件、不是页面，不进 sitemap。本轮虽改了共享 `index.html`（仅加发现链接），但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来开发者、联系方式、源码仓或技术栈变更时，须与 About 页/README 一并同步复核本文件。它不改任何运行时行为。
- 等价证据：文件按 humans.txt 段落格式校验（TEAM/SITE 两段、字段逐项与 About 页/README 公开信息一致）；test 构建 exit=0 且产物含 `humans.txt` 并与源文件逐字一致、产物 index.html 含 author 发现链接；无头 Chrome 冒烟核对首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 text/plain 且内容与本地一致（验收结果见台账）。

## R12bw 落地（2026-11-29，补 OpenSearch 浏览器搜索集成）

R12 小盘点续项：站点没有 OpenSearch 描述文件——`public/` 下无 `opensearch.xml`，浏览器无法把本站添加为自定义搜索引擎；更关键的是首页搜索只认页内输入框、不读 URL 查询参数，即使手写 OpenSearch 模板指向 `/?q=关键词`，落地页也不会执行搜索，是假集成。与 R12bu 补 security.txt、R12bv 补 humans.txt 同族，这次缺的是标准搜索描述文件加上它依赖的落地搜索参数支持本身。

- 处理：新增 `public/opensearch.xml`（597 B，OpenSearch 1.1）：`ShortName`/`Description` 用站名与搜索用途、`InputEncoding` UTF-8、`Image` 指向已有的 192×192 站点图标（正式域名绝对地址、尺寸与图标实测一致）、`Url` 模板为正式域名根地址带 `?q={searchTerms}`、`moz:SearchForm` 指向根地址。`index.html` 在 humans 链接后补 `<link rel="search" type="application/opensearchdescription+xml" title="极速开发工具箱" href="/opensearch.xml" />` 发现声明（index.html 8,267→8,416 B，+149 B）。首页 `Home.vue` 搜索词改为从路由 `q` 参数初始化、并监听该参数变化同步搜索词——浏览器地址栏经本站搜索引擎搜「json」即落地 `/?q=json` 并直接呈现筛选结果；无参数时与改前完全一致（空搜索）。
- 边界：opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap；本轮虽改了共享 `index.html` 与首页，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。搜索参数只取单个字符串 `q`，数组/对象型参数一律忽略回落空搜索；它不改任何工具页行为。将来首页搜索参数名或正式域名变更时，须同步复核本文件模板（已在本节留痕）。
- 等价证据：opensearch.xml 经 XML 解析校验通过（根元素/命名空间/模板/Image 尺寸逐项核对）；test 构建 exit=0 且产物含 `opensearch.xml` 并与源文件逐字一致、产物 index.html 含 search 发现链接；无头 Chrome 冒烟核对 `/?q=json` 落地即筛选出 JSON 相关工具、无参数首页无回归、工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12bx 落地（2026-11-29，JSON-LD 顶层补 potentialAction 搜索动作声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication 结构化数据）从未声明 `potentialAction`——Schema.org 用它声明该实体支持的动作，消费方靠其中的 `SearchAction` 发现站内搜索入口。本站的搜索入口在 R12bw 之前只是假模板：首页不读 URL 参数。R12bw 已落地真实支持——OpenSearch 模板与首页 `?q=` 参数同轮打通（`Home.vue` 从路由 `q` 参数初始化并监听同步），同一模板现在也能如实写进结构化数据：`https://tools.morijiu.cn/?q={search_term_string}` 落地即呈现筛选结果，不是空声明。与 R12bw 补 OpenSearch 同族，这次缺的是 JSON-LD 通道的搜索动作声明本身；OpenSearch 面向浏览器地址栏、SearchAction 面向结构化数据消费方，二者模板同源、不互相替代。

- 处理：JSON-LD 顶层在 `license` 后补 `potentialAction` 一项：`@type: SearchAction`、`target` 为 `EntryPoint` 且 `urlTemplate` 为 `https://tools.morijiu.cn/?q={search_term_string}`（与 OpenSearch 的 `Url` 模板同源、仅占位符名按 Schema.org 约定用 `search_term_string`）、`query-input` 为 `required name=search_term_string`，index.html 8,416→8,683 B（+267 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，potentialAction 原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：potentialAction 是站点级声明、不随路由变化（全站搜索入口为同一根地址模板），不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来首页搜索参数名、参数语义或正式域名变更时，须与 OpenSearch 模板一并同步复核本字段（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、potentialAction 的 urlTemplate 与 OpenSearch 模板同源且占位符/query-input 逐项符合 SearchAction 写法、除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 potentialAction 保留且 url/description 按页同步无回归、`/?q=json` 搜索落地无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12by 落地（2026-11-29，补 favicon.ico 显式图标声明）

R12 小盘点续项：R12q 已补入 `public/favicon.ico`（16/32/48 三尺寸），但当时 `index.html` 的图标 link 未动——页面里只有 SVG 图标与 apple-touch-icon 两条声明，ICO 的发现全靠浏览器按惯例猜默认路径 `/favicon.ico`。只解析 link 标签、不猜默认路径的收藏/聚合/抓取服务拿到不到这层回退图标；且 ICO 内含的三档尺寸从未在声明层面对外说明。与 R12q 补文件本身同族，这次缺的是该文件的显式发现声明本身。

- 处理：`index.html` 在 SVG 图标声明后补 `<link rel="icon" type="image/x-icon" sizes="16x16 32x32 48x48" href="/favicon.ico" />` 一行（sizes 与 ICO 实测三条目 16×16/32×32/48×48 逐项一致），index.html 8,683→8,773 B（+90 B）；SVG 声明仍在前，支持 SVG 的现代浏览器继续优先用 SVG，ICO 只作回退；其余内容一字未改。
- 边界：本声明不改任何运行时行为，favicon.ico 文件本身未动；本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来 ICO 尺寸构成或图标文件变更时，须同步复核本行的 type/sizes（已在本节留痕）。
- 等价证据：改后页面图标 link 共两条且 SVG 在前、ICO 的 sizes 与文件实测条目逐项一致；test 构建 exit=0、产物 index.html 含本声明；无头 Chrome 冒烟核对 ICO 可达且类型/文件头正确、SVG link 与 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12bz 落地（2026-11-29，补 Safari mask-icon 固定标签页图标）

R12 小盘点续项：站点图标声明已有 SVG favicon、favicon.ico 回退与 apple-touch-icon，但从未声明 Safari 固定标签页（Pinned Tab）专用的 `mask-icon`——Safari 显示固定标签时只认该声明，缺失时只能拿普通 favicon 凑数或显示默认字母图标。且现行 `favicon.svg` 是紫色渐变底 + 白色字形 + 黄色闪电的多色图，mask-icon 规范要求单色剪影（浏览器按 color 属性统一上色），直接复用多色图当遮罩形状是错的。与 R12by 补 favicon.ico 显式声明同族，这次缺的是 Safari 专用图标通道及其单色图标文件本身。

- 处理：新增 `public/icons/mask-icon.svg`（746 B）：与 favicon.svg 同一 viewBox（0 0 32 32）与同一工具箱字形几何（箱体/箱盖/提手/闪电/速度线逐项同坐标），去掉渐变背景圆角矩形与全部多色填充，fill/stroke 统一为纯黑单色剪影；`index.html` 在 apple-touch-icon 后补 `<link rel="mask-icon" href="/icons/mask-icon.svg" color="#4f46e5" />` 一行（color 取 favicon 渐变起点色 #4F46E5，Safari 据此给剪影上色），index.html 8,773→8,846 B（+73 B）；其余图标声明一字未改。
- 边界：mask-icon 只被 Safari 固定标签页消费，不改任何页面内行为，其他浏览器继续用既有 SVG/ICO 图标；本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来 favicon 字形或品牌色变更时，须同步复核本图标的剪影几何与 color 值（已在本节留痕）。
- 等价证据：mask-icon.svg 经 XML 解析通过、fill/stroke 集合均为单一 #000 且无渐变定义、字形坐标与 favicon.svg 逐项一致；test 构建 exit=0、产物含 mask-icon 声明与图标文件且与源文件逐字一致；无头 Chrome 冒烟核对图标 link 三条齐全、mask-icon 文件可达、JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12ca 落地（2026-11-29，补 hreflang 语言版本声明）

R12 小盘点续项：站点从未声明 `hreflang` 语言版本——`index.html` 只有 canonical 一条 URL 声明，搜索引擎无从从声明层确认根地址对应的语言版本。本站是单语言站点，语言事实早已多处公开且一致：`<html lang="zh-CN">`、JSON-LD `inLanguage: zh-CN`、`og:locale: zh_CN`、Manifest `lang: zh-CN`。与 R12by 补 favicon.ico 显式声明、R12bz 补 mask-icon 同族，这次缺的是语言版本的显式声明本身；不涉及任何其他语言版本，不编造不存在的翻译页。

- 处理：`index.html` 在 canonical 后补两行 alternate 声明：`hreflang="zh-CN"` 与 `hreflang="x-default"`，href 均与 canonical 逐字一致的正式域名根地址（单语言站点的默认版本即中文版，x-default 指向同一根地址如实成立），index.html 8,846→9,042 B（+196 B）；其余内容一字未改。
- 边界：hreflang 只被搜索引擎消费，不改任何页面内行为；工具页等深路径未逐页加声明——本站语言不随路径变化，根声明已如实覆盖站点语言事实，逐页复制只会增加维护面。本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来若上线其他语言版本或正式域名变更，须同步复核这两行（已在本节留痕）。
- 等价证据：改后两条 alternate 声明的 hreflang 取值与 html lang / JSON-LD inLanguage 逐项对齐（zh-CN，og:locale 的 zh_CN 为同一语言的 OG 写法）、href 与 canonical 逐字一致、JSON-LD 经 JSON 解析校验通过且字段无改动；test 构建 exit=0、产物 index.html 含本声明；无头 Chrome 冒烟核对工具页 alternate 声明保留、JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12cb 落地（2026-11-29，补 /.well-known/gpc.json 全球隐私控制声明）

R12 小盘点续项：站点没有全球隐私控制（GPC）信号资源——`public/.well-known/` 下只有 security.txt，实测请求 `/.well-known/gpc.json` 返回 SPA 兜底页（text/html），支持 GPC 的浏览器/消费方按标准路径确认本站是否出售或共享个人数据时拿到一页 HTML、无从判断。本站的隐私事实早已公开且可核查：纯前端、全部工具在浏览器本地运行、数据不上传服务器（README 与 noscript 文案均如此声明），全仓无统计/广告/追踪脚本——不卖、不共享用户数据本就是本站的实际状态，只是从未在 GPC 标准通道里声明。与 R12bu 补 security.txt 同族，这次缺的是隐私信号资源本身。

- 处理：新增 `public/.well-known/gpc.json`（48 B）：`gpc: true`（如实声明本站尊重 GPC 信号、不出售/共享个人数据）、`lastUpdate: "2026-11-29"`（落地日，GPC 规范的日期格式）。其余字段规范未定义，一律不编造。
- 边界：gpc.json 是独立静态文件、不是页面，不进 sitemap，也不是全站级页面变更——按 R12bt 口径，本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod，本文件自带 lastUpdate 独立维护。将来若本站引入任何统计、广告或数据共享（与现行纯本地口径冲突），须先把本声明改回或删除、不得让声明与实际不符（已在本节留痕）；声明内容变更时同步更新 lastUpdate。它不改任何运行时行为。
- 等价证据：文件经 JSON 解析校验通过、gpc 为布尔 true、lastUpdate 为合法日期且为落地日；test 构建 exit=0 且产物含 `.well-known/gpc.json` 并与源文件逐字一致；无头 Chrome 冒烟核对首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 JSON 且内容与本地一致（验收结果见台账）。

## R12cc 落地（2026-11-29，补 browserconfig.xml 微软磁贴配置）

R12 小盘点续项：站点没有微软磁贴配置——`public/` 下无 `browserconfig.xml`，实测请求 `/browserconfig.xml` 返回 SPA 兜底页（text/html），Windows/Edge 把本站固定到开始屏幕/任务栏时按标准路径取磁贴图与磁贴色无从获取；`index.html` 里也没有 `msapplication-*` 声明。与 R12bz 补 Safari mask-icon 同族（那次缺的是 Safari 专用图标通道），这次缺的是微软专用磁贴通道及其配置文件本身。

- 处理：新增 `public/browserconfig.xml`（222 B，微软 browserconfig 格式）：`square150x150logo` 指向新增的 `public/mstile-150x150.png`（150×150，由已有的 icon-192.png 同设计下采样生成，图形与 favicon/maskable 同源）、`TileColor` 为 `#4f46e5`（与 mask-icon 的 color、favicon 渐变起点色一致）；`index.html` 在 application-name 后补两条声明：`msapplication-TileColor`（同色）与 `msapplication-config` 指向 `/browserconfig.xml`（显式发现，同 R12by 给 favicon.ico 补显式声明口径），index.html 9,042→9,174 B（+132 B）；其余内容一字未改。只声明实际提供的 square150 档，wide310x150/large310x310 无对应图，一律不编造不写。
- 边界：browserconfig 只被 Windows/Edge 固定场景消费，不改任何页面内行为；它是独立静态文件、不是页面，不进 sitemap；本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来品牌色或图标字形变更时，须同步复核 TileColor 两处取值与磁贴图（已在本节留痕）。
- 等价证据：browserconfig.xml 经 XML 解析通过（根元素/磁贴图路径/TileColor 逐项核对）、磁贴图实测 150×150 且与 icon-192 同设计；test 构建 exit=0 且产物含 browserconfig.xml 与磁贴图、与源文件逐字一致、产物 index.html 含两条 msapplication 声明；无头 Chrome 冒烟核对首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12cd 落地（2026-11-29，JSON-LD 顶层补 keywords 关键词声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication）从未声明 Schema.org 的 `keywords`——站点的关键词口径早已存在且固定：`<meta name="keywords">` 自初始版本起维护一份 12 个词的站点级关键词（开发工具、在线工具、JSON格式化、Base64编码、URL编码、时间戳转换、UUID生成器、二维码生成、密码生成器、哈希计算、图片压缩、开发者工具箱），结构化数据消费方却只能从 meta 通道取词、JSON-LD 里没有这层声明。与 R12bq 补 alternateName、R12br 补 applicationSubCategory 同族，这次缺的是同一份既有口径在 JSON-LD 通道的声明本身；不新造词、不改 meta 原值。

- 处理：JSON-LD 顶层在 `description` 后补 `"keywords"` 一行，值与 `<meta name="keywords">` 的 content 逐字一致（半角逗号分隔、无空格，与 meta 原写法相同），index.html 9,174→9,365 B（+191 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，keywords 原样保留、不进按页改写范围（它是站点级口径，不随工具页变化；各工具页自有 keywords 仍由 R12f 的 meta 按页同步负责，两条通道不互替）。
- 边界：keywords 只被结构化数据消费方读取，不改任何页面内行为；本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来站点级关键词口径变更时，须同步复核 meta keywords 与本字段两处（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、keywords 与 meta keywords 逐字一致、除新增项外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 keywords 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12ce 落地（2026-11-29，微软磁贴图 zopfli 无损重压缩）

R12 小盘点续项：R12cc 新增的 `public/mstile-150x150.png`（150×150 微软磁贴图）由 icon-192 以 PIL 下采样落盘、从未用 zopfli 复测——R12y/R12z 已证明 PIL 编码的结论不可外推（any 图标 PIL 实测无收益、zopfli 却降 40.5%/15.9%）。本轮补测：zopfli 对磁贴图可从 13,637 B 降到 11,393 B（−2,244 B / −16.5%）；站内其余 PNG 均已在 R11e/R12y/R12z/R12ai 各轮 zopfli 处理或实测 0 收益，本轮不重复处理。

- 处理：仅以 zopfli 重写 `public/mstile-150x150.png` 的 PNG 编码字节，像素、尺寸（150×150）、模式（RGBA）与 browserconfig.xml 中的磁贴条目一字未改。
- 边界：磁贴图只被 Windows/Edge 固定场景经 browserconfig.xml 消费，不改任何页面内行为；它是独立静态文件、不是页面，不进 sitemap，也不是全站级页面变更——按 R12bt 口径，本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来按 R12cc 口径重生成磁贴图时，落盘后须再做一次 zopfli 无损重压缩（已在本节留痕）。
- 等价证据：优化前后逐像素 RGBA 比对 identical、IHDR 尺寸不变；test 构建 exit=0 且产物磁贴图与源文件逐字一致；无头 Chrome 冒烟核对磁贴图可达且字节一致、browserconfig 与 msapplication 声明无回归、JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 PNG 且内容与本地一致（验收结果见台账）。

## R12cf 落地（2026-11-29，JSON-LD 组织 logo 升级为 ImageObject）

R12 小盘点续项：JSON-LD 里 author/publisher 两个 Organization 的 `logo`（R12bb/R12bc 落地）一直是裸字符串 URL。Schema.org 的 `logo` 期望 `ImageObject`（或 URL，二者皆合法），但裸 URL 不带任何尺寸信息，消费方拿到标志地址后还须自行下载图片才能知道宽高与长宽比，做标志排版/裁剪时无从预判；本站标志的尺寸事实早已实测固定——`public/icons/icon-512.png` 为 512×512（Manifest icons 的 maskable/any 条目与 R12bb 实测一致），只是从未在结构化数据里以 ImageObject 形式声明。与 R12k 给 og:image 补 width/height/type 结构化属性同族，这次缺的是 logo 本身的结构化对象形态。

- 处理：author 与 publisher 两处 `logo` 由字符串改为 ImageObject 对象：`@type: ImageObject`、`url` 与原字符串逐字一致、`width: 512`、`height: 512`（与图标文件实测尺寸逐项一致），index.html 9,365→9,589 B（+224 B，两处各 +112 B）；其余字段一字未改，改后 author 与 publisher 仍逐字一致（R12bc 口径）。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，logo 对象原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：logo 对象是组织级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来图标文件或其尺寸变更时，须与 Manifest icons 一并同步复核两处 logo 的 url/width/height（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、两处 logo 均为 ImageObject 且 url 与改前字符串逐字一致、width/height 与图标实测 512×512 一致、author 与 publisher 仍逐项相同、除 logo 外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含 ImageObject logo；无头 Chrome 冒烟核对工具页 JSON-LD 的 logo 对象保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12cg 落地（2026-11-29，JSON-LD screenshot 升级为 ImageObject）

R12 小盘点续项：JSON-LD 里 WebApplication 的 `screenshot`（R12ah 截图入仓时落地）一直是两条裸字符串 URL 数组。Schema.org 的 `screenshot` 期望 `ImageObject`（或 URL，二者皆合法），但裸 URL 不带尺寸信息，消费方须自行下载才知宽高与横竖版式；本站两张展示截图的尺寸事实早已实测固定——`public/screenshots/home-wide.png` 为 1280×720、`home-narrow.png` 为 390×844（Manifest screenshots 条目与文件 IHDR 一致），只是从未在结构化数据里以 ImageObject 形式声明。与 R12cf 给组织 logo 补 ImageObject 同族，这次缺的是 screenshot 本身的结构化对象形态。

- 处理：`screenshot` 两条由字符串改为 ImageObject 对象：`@type: ImageObject`、`url` 与原字符串逐字一致、`width`/`height` 与截图文件实测尺寸逐项一致（宽图 1280×720、窄图 390×844），index.html 9,589→9,838 B（+249 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，screenshot 对象原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：screenshot 是应用级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来截图文件或其尺寸变更时，须与 Manifest screenshots 一并同步复核两条 screenshot 的 url/width/height（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、两条 screenshot 均为 ImageObject 且 url 与改前字符串逐字一致、width/height 与截图 IHDR 及 Manifest 条目逐项一致、除 screenshot 外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含 ImageObject screenshot；无头 Chrome 冒烟核对工具页 JSON-LD 的 screenshot 对象保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12ch 落地（2026-11-29，JSON-LD 顶层 image 升级为 ImageObject）

R12 小盘点续项：JSON-LD 里 WebApplication 的 `image`（R12bj 落地）一直是裸字符串 URL。Schema.org 的 `image` 期望 `ImageObject`（或 URL，二者皆合法），但裸 URL 不带尺寸信息，消费方须自行下载才知宽高；本站代表图的尺寸事实早已实测固定——`public/og-image.png` 为 1200×630（与 og:image:width/height 声明一致），只是从未在结构化数据里以 ImageObject 形式声明。与 R12cf 给组织 logo、R12cg 给 screenshot 补 ImageObject 同族，这次缺的是顶层 image 本身的结构化对象形态。

- 处理：顶层 `image` 由字符串改为 ImageObject 对象：`@type: ImageObject`、`url` 与原字符串逐字一致、`width: 1200`、`height: 630`（与代表图实测尺寸逐项一致），index.html 9,838→9,941 B（+103 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，image 对象原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：image 是应用级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来代表图文件或其尺寸变更时，须与 og:image 的 width/height 一并同步复核本对象的 url/width/height（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、image 为 ImageObject 且 url 与改前字符串逐字一致、width/height 与代表图实测 1200×630 及 og 声明逐项一致、除 image 外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含 ImageObject image；无头 Chrome 冒烟核对工具页 JSON-LD 的 image 对象保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12ci 落地（2026-11-29，JSON-LD screenshot ImageObject 补 caption 说明）

R12 小盘点续项：JSON-LD 里 WebApplication 的 `screenshot` 两条 ImageObject（R12cg 升级）只有 url/width/height，没有任何文字说明，消费方分不清两张图分别是桌面还是移动形态；同一组截图的文字说明口径早已存在——Manifest `screenshots` 的两条 `label`（R12ah 落地）正是「极速开发工具箱首页（桌面）」「极速开发工具箱首页（移动）」，只是从未在结构化数据通道里声明。与 R12cg 给 screenshot 补尺寸同族，这次缺的是同一组截图的说明文字在 JSON-LD 通道的声明本身；不新造文案、与 Manifest label 逐字一致。

- 处理：`screenshot` 两条 ImageObject 各补 `caption` 一行，值与 Manifest 对应条目的 `label` 逐字一致（宽图桌面、窄图移动，顺序与数组既有顺序一致），index.html 9,941→10,069 B（+128 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，screenshot 对象原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：caption 是应用级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来截图更换或 Manifest label 文案变更时，须同步复核两条 screenshot 的 caption（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、两条 screenshot 仍为 ImageObject 且 url/width/height 与改前逐项一致、caption 与 Manifest label 逐字一致、除 screenshot 外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含 caption；无头 Chrome 冒烟核对工具页 JSON-LD 的 screenshot caption 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12cj 落地（2026-11-29，JSON-LD 顶层 image ImageObject 补 caption 说明）

R12 小盘点续项：JSON-LD 里 WebApplication 的顶层 `image` ImageObject（R12ch 升级）只有 url/width/height，没有任何文字说明，消费方无从从结构化数据得知这张代表图的内容；同一张图的文字说明口径早已存在——`og:image:alt`（R12k 补齐 og 结构化属性时落地）正是「极速开发工具箱 - 在线开发者工具集合」，只是从未在结构化数据通道里声明。与 R12ci 给 screenshot 补 caption 同族，这次缺的是同一张代表图的说明文字在 JSON-LD 通道的声明本身；不新造文案、与 og:image:alt 逐字一致。

- 处理：顶层 `image` ImageObject 补 `caption` 一行，值与 `og:image:alt` 的 content 逐字一致，index.html 10,069→10,143 B（+74 B）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，image 对象原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：caption 是应用级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来代表图更换或 og:image:alt 文案变更时，须同步复核本对象的 caption（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、image 仍为 ImageObject 且 url/width/height 与改前逐项一致、caption 与 og:image:alt 逐字一致、除 image 外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含 caption；无头 Chrome 冒烟核对工具页 JSON-LD 的 image caption 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12ck 落地（2026-11-29，JSON-LD 组织 logo ImageObject 补 caption 说明）

R12 小盘点续项：JSON-LD 里 author/publisher 两个 Organization 的 `logo` ImageObject（R12cf 升级）只有 url/width/height，没有任何文字说明，消费方无从从结构化数据得知这张图是本站标志、还是截图或宣传图；同段结构化数据里 screenshot 与顶层 image 都已在 R12ci/R12cj 补齐 caption，唯独组织标志这一组对象还缺说明。与 R12ci/R12cj 同族，这次缺的是组织标志图的说明文字在 JSON-LD 通道的声明本身。

- 处理：author 与 publisher 两处 `logo` ImageObject 各补 `caption` 一行，值同为「极速开发工具箱标志」（如实描述该图内容：它就是本站组织标志、512×512 应用图标），index.html 10,143→10,247 B（+104 B，两处各 +52 B）；其余字段一字未改，改后 author 与 publisher 仍逐字一致（R12bc 口径）。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，logo 对象原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：caption 是组织级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来标志图更换时，须同步复核两处 logo 的 caption 是否仍如实描述新图（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、两处 logo 仍为 ImageObject 且 url/width/height 与改前逐项一致、caption 两处一致、author 与 publisher 仍逐项相同、除 logo 外字段与改前逐项相同；test 构建 exit=0、产物 index.html 含 caption；无头 Chrome 冒烟核对工具页 JSON-LD 的 logo caption 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12cl 落地（2026-11-29，JSON-LD ImageObject 补 encodingFormat 格式声明）

R12 小盘点续项：JSON-LD 里五处 `ImageObject`（screenshot 两条 R12cg、顶层 image R12ch、author/publisher 的 logo R12cf）已先后补齐 url/width/height/caption（R12ci–R12ck），但从未声明 Schema.org `ImageObject` 的 `encodingFormat`——该字段专指图片的媒体格式（MIME 类型），消费方无从从结构化数据预判图片格式，只能靠扩展名猜测或下载后嗅探。五张图的格式事实早已实测固定且全为 PNG：截图与代表图、标志图的 IHDR/文件类型实测均为 PNG，`og:image:type` 亦已声明代表图为 `image/png`，只是从未在结构化数据通道里逐对象声明。与 R12ci–R12ck 给同一组对象补 caption 同族，这次缺的是同一组对象的格式声明本身。

- 处理：五处 `ImageObject` 各在 `height` 后补 `"encodingFormat": "image/png"` 一行（值与五张图实测文件类型逐项一致，author 与 publisher 两处仍逐字一致），index.html 10,247→10,450 B（+203 B，五处合计）；其余字段一字未改。路由守卫的 syncJsonLd 经 JSON 解析后回写，只改写 url/description/softwareVersion/featureList，ImageObject 对象原样保留，404 移除与模板恢复逻辑不受影响。
- 边界：encodingFormat 是应用/组织级声明、不随路由变化，不进 syncJsonLd 的按页改写范围；它不改任何运行时行为。本轮虽改了共享 `index.html`，但落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来任一图片更换格式（如换 WebP）时，须同步复核对应对象的 encodingFormat（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、五处 ImageObject 的 encodingFormat 均为 image/png 且与文件实测类型逐项一致、url/width/height/caption 与改前逐项相同、author 与 publisher 仍逐项相同、除本字段外其余字段与改前逐项相同；test 构建 exit=0、产物 index.html 含本字段；无头 Chrome 冒烟核对工具页 JSON-LD 的 encodingFormat 保留且 url/description 按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12cm 落地（2026-11-29，OpenSearch 补 Language 语言声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地）有 ShortName/Description/InputEncoding/Image/Url/SearchForm，但从未声明 OpenSearch 1.1 的 `Language` 元素——该元素专指搜索结果的语言（RFC 5646 语言标签），浏览器/消费方把本站添加为搜索引擎时无从从描述文件得知结果语言。本站的语言事实早已多处公开且一致：`<html lang="zh-CN">`、JSON-LD `inLanguage: zh-CN`、Manifest `lang: zh-CN`、hreflang `zh-CN`（R12ca），搜索结果呈现的正是中文工具名与中文说明，只是从未在 OpenSearch 通道里声明。与 R12ca 补 hreflang、R12ae 给 Manifest 补 dir 同族，这次缺的是同一语言事实在搜索描述通道的声明本身。

- 处理：`opensearch.xml` 在 `InputEncoding` 后补 `<Language>zh-CN</Language>` 一行（值与 html lang / JSON-LD inLanguage / Manifest lang 逐字一致），文件 597→626 B（+29 B）；其余元素一字未改，Url 模板与 `?q={searchTerms}` 落地搜索行为不变。
- 边界：Language 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来站点主语言变更时，须与 html lang、Manifest lang、hreflang 一并同步复核本元素（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、Language 为 zh-CN 且与其余语言声明逐项一致、除新增元素外其余元素与改前逐项相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12cn 落地（2026-11-29，OpenSearch 补 OutputEncoding 输出编码声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地）有 `InputEncoding`、R12cm 又补了 `Language`，但从未声明 OpenSearch 1.1 的 `OutputEncoding` 元素——该元素专指搜索结果的字符编码，缺省时消费方只能猜测。本站的输出编码事实早已公开且一致：页面 `<meta charset="UTF-8">`、XML 声明 `encoding="UTF-8"`、输入编码亦为 UTF-8，搜索结果（中文工具名与说明）正是 UTF-8 输出，只是从未在 OpenSearch 通道里声明。与 R12cm 补 Language 同族，这次缺的是同一编码事实在搜索描述通道的输出侧声明本身。

- 处理：`opensearch.xml` 在 `InputEncoding` 后补 `<OutputEncoding>UTF-8</OutputEncoding>` 一行（值与 InputEncoding、页面 charset、XML 声明逐字一致，置于 Language 之前与规范常见顺序一致），文件 626→667 B（+41 B）；其余元素一字未改，Url 模板与 `?q={searchTerms}` 落地搜索行为不变。
- 边界：OutputEncoding 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来站点输出编码变更时，须与 charset、XML 声明、InputEncoding 一并同步复核本元素（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、OutputEncoding 为 UTF-8 且与 InputEncoding 及页面 charset 逐项一致、除新增元素外其余元素与改前逐项相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12co 落地（2026-11-29，OpenSearch 补 16×16 favicon 图标声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地）只有一个 192×192 的 `Image`——OpenSearch 1.1 允许声明多个不同尺寸的 Image，浏览器把本站添加为搜索引擎后在搜索栏/结果等小尺寸场景显示图标时，192 图只能被大幅缩小凑数，没有与之匹配的小尺寸图。本站的小尺寸图标事实早已实测固定：`public/favicon.ico` 内含 16×16、32×32、48×48 三档（ICO 目录实测），`index.html` 的 favicon.ico 声明亦写作 `sizes="16x16 32x32 48x48"`、`type="image/x-icon"`，只是从未在 OpenSearch 通道里声明 16 档。与 R12cm/R12cn 给同一文件补 Language/OutputEncoding 同族，这次缺的是同一图标资产在搜索描述通道的小尺寸声明本身。

- 处理：`opensearch.xml` 在既有 192 Image 前补一行 16×16 Image：`width="16"`、`height="16"`、`type="image/x-icon"`、地址为正式域名下的 `/favicon.ico`（与 ICO 实测最小档及 index.html 的 type 逐项一致），文件 667→764 B（+97 B）；其余元素一字未改，192 Image 与 Url 模板不变。
- 边界：Image 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来 favicon.ico 的内含尺寸或格式变更时，须同步复核本行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、两条 Image 的尺寸/类型与对应文件实测逐项一致（ICO 目录含 16 档、icon-192 为 192×192 PNG）、除新增行外其余元素与改前逐项相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12cp 落地（2026-11-29，补 /llms.txt 大模型站点说明文件）

R12 小盘点续项：站点没有 llms.txt——llmstxt.org 提出的这一约定让站点在根路径放一份 Markdown 格式的站点说明（H1 标题、摘要、按主题分节的链接清单），供大模型与 AI 爬虫快速读懂站点结构；本站此前只有给搜索引擎的 sitemap.xml（纯 URL 清单、无工具说明）与给人读的 humans.txt，实测请求 `/llms.txt` 返回 SPA 兜底页（text/html），AI 消费方按约定路径取说明时拿到一页 HTML。与 R12bu 补 security.txt、R12bv 补 humans.txt、R12cb 补 gpc.json 同族，这次缺的是 AI 说明通道文件本身。

- 处理：新增 `public/llms.txt`（9,437 B），内容由生成脚本（diag-tools/gen-llms.js）从唯一数据源 `src/router/tools-config.js` 直接生成、不手抄：H1 为站名、引用块摘要与 site.webmanifest 的 description 逐字一致、正文先列站点两页（首页/关于），再按 tools-config 的 5 个分组逐节列出全部 72 个工具（名称、正式域名链接、tools-config 的 description 短说明）。
- 边界：llms.txt 是独立静态文件、不是页面，不进 sitemap，也不加无标准的发现 link（该约定本身只要求文件位于根路径）；按 R12bt 口径，本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来增删工具或改分组/说明时，须重跑生成脚本同步本文件、不得手改后与配置漂移（已在本节留痕）。它不改任何运行时行为。
- 等价证据：生成后逐项核对——文件内 74 条链接（72 工具 + 首页 + 关于）与 sitemap.xml 的 74 条 loc 集合完全相等、无多无漏无重复，H2 分节与 tools-config 分组逐项一致，摘要与 Manifest description 逐字一致；test 构建 exit=0 且产物 llms.txt 与源文件逐字一致；无头 Chrome 冒烟核对首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 text/plain 且内容与本地一致（验收结果见台账）。

## R12cq 落地（2026-11-29，OpenSearch 补 32×32 favicon 图标声明）

R12 小盘点续项：`public/opensearch.xml` 在 R12co 补了 16×16 favicon 图标声明，但同一 `favicon.ico` 实测内含 16×16、32×32、48×48 三档，32 档从未在 OpenSearch 通道声明——浏览器在高分屏的小尺寸场景（32 CSS 像素级）显示本站搜索图标时，只能把 192 图大幅缩小或把 16 图放大凑数，没有与之匹配的中间档。与 R12co 同族，这次缺的是同一图标资产在搜索描述通道的 32 档声明本身；48 档属工具栏大图标场景、OpenSearch 小图标场景用不上，不编造式堆满。

- 处理：`opensearch.xml` 在既有 16 Image 后补一行 32×32 Image：`width="32"`、`height="32"`、`type="image/x-icon"`、地址为正式域名下的 `/favicon.ico`（与 ICO 目录实测 32 档及 index.html 的 type 逐项一致），文件 764→861 B（+97 B）；其余元素一字未改，16/192 Image 与 Url 模板不变。
- 边界：Image 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来 favicon.ico 的内含尺寸或格式变更时，须同步复核 16/32 两行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、三条 Image 的尺寸/类型与对应文件实测逐项一致（ICO 目录含 16/32/48 三档、icon-192 为 192×192 PNG）、除新增行外其余元素与改前逐项相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12cr 落地（2026-11-29，security.txt Preferred-Languages 对齐 zh-CN）

R12 小盘点续项：`public/.well-known/security.txt`（R12bu 落地）的 `Preferred-Languages` 写的是泛称 `zh`，是全站唯一一处不带地区码的语言声明——其余通道早已统一为 `zh-CN`：`<html lang="zh-CN">`、JSON-LD `inLanguage`、Manifest `lang`、hreflang、humans.txt 的 `Language` 与 OpenSearch 的 `Language`（R12cm）六处逐字一致。RFC 9116 的 Preferred-Languages 取 RFC 5646 语言标签，`zh` 本身合法但精度低于站点实际的简体中文（中国）口径，安全研究者按此联系时得到的语言预期与站点其余通道不一致。与 R12cm 给 OpenSearch 补 Language 同族，这次缺的是同一语言事实在安全联系通道里的精度对齐本身；不改联系方式、不改有效期。

- 处理：`security.txt` 的 `Preferred-Languages: zh` 改为 `zh-CN`（与上述六处逐字一致），文件 153→156 B（+3 B）；其余三行（Contact/Expires/Canonical）一字未改。
- 边界：Preferred-Languages 只被 security.txt 消费方读取，不改任何运行时行为；security.txt 是独立静态文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。Expires 仍为 2027-11-28、到期前须续期（R12bu 留痕不变）；将来站点主语言变更时，须与 html lang、Manifest lang、hreflang、OpenSearch Language 一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件按 RFC 9116 字段格式逐行校验通过、Preferred-Languages 为 zh-CN 且与六处语言声明逐项一致、Expires 可解析且在未来一年内、除本行外其余行与改前逐字相同；test 构建 exit=0 且产物 security.txt 与源文件逐字一致；无头 Chrome 冒烟核对首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 text/plain 且内容与本地一致（验收结果见台账）。

## R12cs 落地（2026-11-29，humans.txt 补 Last update 日期声明）

R12 小盘点续项：`public/humans.txt`（R12bv 落地）的 SITE 段有 Site/URL/Repository/Language/Technology/License 六项，却没有任何日期——humanstxt.org 的 SITE 段惯例首项即 `Last update`（站点信息最后更新日期），读者与抓取方无从判断这份团队/站点信息的新旧。而全站日期口径刚在 R12bt 校准到同一天：JSON-LD `dateModified` 与 sitemap 全部 `lastmod` 均为 2026-11-29，gpc.json 的 `lastUpdate` 亦为 2026-11-29，唯独 humans.txt 缺这一项。与 R12bt 同族，这次缺的是同一日期事实在 humans 通道的声明本身；不虚构 Standards/Components 等本站未单独维护的字段。

- 处理：SITE 段首行补 `Last update: 2026/11/29`（humanstxt.org 惯例的 YYYY/MM/DD 格式，日期与 R12bt 校准口径一致），文件 300→324 B（+24 B）；TEAM 段与其余六行一字未改。
- 边界：Last update 只被 humans.txt 读者与消费方读取，不改任何运行时行为；humans.txt 是独立静态文件、不是页面，不进 sitemap。按 R12bt 口径，本行日期与 JSON-LD dateModified、sitemap lastmod 同属「站点信息校准日」：将来任一处刷新校准日期时，须同步复核本行，避免三处日期再次漂移（已在本节留痕）。
- 等价证据：改后文件逐行核对除新增行外与改前逐字相同、日期与 dateModified/lastmod/gpc lastUpdate 三处逐项一致（均为 2026-11-29）；test 构建 exit=0 且产物 humans.txt 与源文件逐字一致；无头 Chrome 冒烟核对首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 text/plain 且内容与本地一致（验收结果见台账）。

## R12ct 落地（2026-11-29，hreflang 语言版本按页同步）

R12 小盘点续项：`index.html` 的两条 hreflang（`zh-CN` 与 `x-default`，R12ca 落地）静态写死恒指首页，路由守卫从不改它们——R12b 已把 canonical 按页同步、R12c 已把分享 URL 按页同步，唯独 hreflang 漏网：72 个工具页的语言版本声明全指向首页地址，爬虫会把各工具页的 zh-CN 版本误认成首页；SPA 兜底的 404 页也顶着这两条，等于给不存在的页面宣称语言版本，与 R12b 给 404 移除 canonical 同病。

- 处理：路由守卫新增 `syncHreflang(to, url)` 并接入 `syncCanonical`：已知路由时把两条 hreflang 同步为当前页 URL（本站单语言，两条取值与 canonical 一致，只取路径不带查询串/锚点）；404 时移除两条；离开 404 时按固定语言清单（zh-CN、x-default）重建并写入当前页 URL。`index.html` 静态值一字未改（首屏/无 JS 时仍为首页口径，与 canonical 静态口径一致）。
- 边界：hreflang 只被搜索引擎消费，不改任何页面内行为；本站仍是单语言站点，不编造其他语言版本，两条取值始终相同且等于 canonical。落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来新增真实语言版本时，须改 HREFLANGS 清单与各版本 URL 规则，不得再让多语言共用同一 URL（已在本节留痕）。
- 等价证据：test 构建 exit=0；无头 Chrome 冒烟核对首页两条为根地址、工具页两条为该页地址、SPA 跳转跟随、404 两条移除、离开 404 后恢复为目标页地址、canonical/JSON-LD 无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12cu 落地（2026-11-29，OpenSearch 补 rel=self 自引用声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地，R12cm–R12cq 先后补 Language/OutputEncoding 与 16/32 图标）只有一条 `Url`——`type="text/html"` 的搜索结果模板，从未声明 OpenSearch 1.1 的自引用 `Url`（`type="application/opensearchdescription+xml"`、`rel="self"`）：该元素指向描述文件自身，消费方据此回查描述文件的更新版本；缺了它，已把本站添加为搜索引擎的浏览器无从按约定定位描述文件本身，只能靠当初添加时的缓存。与 R12cm–R12cq 给同一文件补声明同族，这次缺的是同一描述文件在搜索描述通道里的自引用声明本身。

- 处理：`opensearch.xml` 在既有 text/html Url 后补一行自引用 Url：`type="application/opensearchdescription+xml"`、`rel="self"`、`template` 为正式域名下的 `/opensearch.xml`（与 `index.html` 的 `<link rel="search">` 发现声明指向同一文件、同一正式域名口径），文件 861→978 B（+117 B）；其余元素一字未改，搜索结果模板与 `?q={searchTerms}` 落地搜索行为不变。
- 边界：自引用 Url 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来描述文件路径或正式域名变更时，须与 index.html 的 search 发现链接一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、两条 Url 的 type/rel/template 逐项核对（结果模板逐字未变、自引用指向正式域名下同一文件）、其余元素与改前逐项相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12cv 落地（2026-11-29，Manifest 补 related_applications 空数组声明）

R12 小盘点续项：`public/site.webmanifest` 早已声明 `prefer_related_applications: false`（不优先推荐原生应用、留在 Web 应用内），但从未声明该标志所依附的 `related_applications` 本身——W3C Web App Manifest 里 `prefer_related_applications` 只在与 `related_applications` 配套时才有意义：它表示「当存在相关原生应用时是否优先推荐它们」。本站的事实明确且无歧义：本站没有对应的原生应用，相关应用清单就是空清单，只是从未在 Manifest 通道里声明。与 R12 系列给同一事实补齐各通道声明同族，这次缺的是同一「无相关原生应用」事实在 Manifest 里的清单声明本身；不编造任何原生应用条目。

- 处理：`site.webmanifest` 在 `prefer_related_applications` 后补 `"related_applications":[]`（空数组，与 prefer=false 配套：无相关应用可推荐、且即使将来有也不优先），文件 1,753→1,779 B（+26 B）；其余键一字未改、顺序不变。
- 边界：related_applications 只被 PWA 安装/推荐逻辑读取，不改任何运行时行为；site.webmanifest 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来本站真推出原生应用时，须在此数组补真实条目并同步复核 prefer_related_applications 的取值（已在本节留痕）。
- 等价证据：改后文件经 JSON 解析校验通过、related_applications 为空数组且与 prefer_related_applications:false 配套、除新增键外其余键与改前逐项相同；test 构建 exit=0 且产物 site.webmanifest 与源文件逐字一致；无头 Chrome 冒烟核对 Manifest 其余字段无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12cw 落地（2026-11-29，Manifest shortcuts 补 description 说明）

R12 小盘点续项：`public/site.webmanifest` 的 `shortcuts` 四条快捷方式（R12ac 落地）只有 name/url/icons，没有 W3C Web App Manifest 为快捷方式条目定义的 `description`——已安装 PWA 的长按/右键快捷菜单与无障碍消费方只能看到工具名，无从得知每个快捷方式具体做什么。这四个工具的说明事实早已在唯一数据源里固定：`src/router/tools-config.js` 中四者的 `description`（JSON格式化「格式化和验证JSON数据」、Base64编解码「Base64编码和解码工具」、时间戳转换「时间戳与日期时间互转」、UUID生成器「生成UUID/GUID，支持v4随机与v7时间有序」），只是从未在 Manifest 通道里声明。与 R12ci–R12ck 给结构化数据补说明文字同族，这次缺的是同一组工具说明在快捷方式通道的声明本身；不新造文案、与 tools-config 逐字一致。

- 处理：四条 shortcut 各在 `name` 后补 `description` 一行，值与 tools-config 对应工具的 `description` 逐字一致，文件 1,779→1,981 B（+202 B）；其余键与 shortcut 的 name/url/icons 一字未改、顺序不变。
- 边界：description 只被 PWA 快捷菜单与无障碍消费方读取，不改任何运行时行为；site.webmanifest 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来任一工具在 tools-config 改说明或增删快捷方式时，须同步复核对应条目的 description（已在本节留痕）。
- 等价证据：改后文件经 JSON 解析校验通过、四条 description 与 tools-config 逐项逐字一致、除新增 description 外其余键及 shortcut 的 name/url/icons 与改前逐项相同；test 构建 exit=0 且产物 site.webmanifest 与源文件逐字一致；无头 Chrome 冒烟核对 Manifest 其余字段无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）。

## R12cx 落地（2026-11-29，OpenSearch 补 Contact 联系声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地，R12cm–R12cq 先后补 Language/OutputEncoding、16/32 图标与 rel=self 自引用）从未声明 OpenSearch 1.1 定义的 `Contact` 元素——该元素给出搜索描述维护者的联系邮箱，消费方与搜索引擎在描述文件有问题时据此联系维护者。本站维护者邮箱早已在两个公开通道里声明且口径一致：`humans.txt` 的 TEAM 段 `Contact: 1092257069@qq.com` 与 `security.txt` 的 `Contact: mailto:1092257069@qq.com`，唯独搜索描述通道缺这一项。与 R12cm–R12cq 给同一文件补声明同族，这次缺的是同一联系事实在搜索描述通道里的声明本身；不引入任何此前未公开的地址。

- 处理：`opensearch.xml` 在 `Description` 后补一行 `<Contact>1092257069@qq.com</Contact>`（OpenSearch 1.1 的 Contact 取纯邮箱地址、不带 mailto: 前缀，与 humans.txt 写法一致），文件 978→1,017 B（+39 B）；其余元素一字未改，两条 Url 模板、16/32/192 三条 Image 与 Language 不变。
- 边界：Contact 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来维护者邮箱变更时，须与 humans.txt、security.txt 两处一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、Contact 值与 humans.txt/security.txt 两处逐字一致、两条 Url 与三条 Image 与改前逐项相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12cy 落地（2026-11-29，OpenSearch 补 LongName 长名称声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地，R12cm–R12cx 先后补 Language/OutputEncoding、16/32 图标、rel=self 自引用与 Contact）只有 OpenSearch 1.1 的 `ShortName`（极速开发工具箱，限 16 字符），从未声明同规范定义的 `LongName`（限 48 字符）——消费方在空间充足的搜索提供方列表与设置页只能显示短名，无从展示本站的完整名称。本站完整名称早已在多个公开通道里声明且口径一致：`index.html` 的 `og:title` 与 `twitter:title` 均为「极速开发工具箱 - 在线开发者工具集合」（19 字符、在 48 字符上限内），唯独搜索描述通道缺这一项。与 R12cm–R12cx 给同一文件补声明同族，这次缺的是同一完整名称在搜索描述通道里的声明本身；不新造名称。

- 处理：`opensearch.xml` 在 `ShortName` 后补一行 `<LongName>极速开发工具箱 - 在线开发者工具集合</LongName>`（值与 og:title/twitter:title 逐字一致），文件 1,017→1,092 B（+75 B）；其余元素一字未改，两条 Url 模板、三条 Image、Language 与 Contact 不变。
- 边界：LongName 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来站点完整名称变更时，须与 og:title、twitter:title 一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、LongName 值与 og:title/twitter:title 逐字一致且长度 19 在规范 48 字符上限内、其余元素与改前逐项相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12cz 落地（2026-11-29，OpenSearch 补 Developer 开发维护者声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地，R12cm–R12cy 先后补 Language/OutputEncoding、16/32 图标、rel=self 自引用、Contact 与 LongName）从未声明 OpenSearch 1.1 定义的 `Developer` 元素——该元素给出搜索描述的开发维护者名称，消费方与搜索引擎无从从描述文件得知该描述由谁维护。本站开发维护者名称早已公开声明：`humans.txt` 的 TEAM 段 `Developer: Mo_Rijiu`，唯独搜索描述通道缺这一项。与 R12cx 给同一文件补 Contact 同族，这次缺的是同一维护者事实在搜索描述通道里的名称声明本身；不新造名称。

- 处理：`opensearch.xml` 在 `Contact` 后补一行 `<Developer>Mo_Rijiu</Developer>`（值与 humans.txt 的 Developer 逐字一致），文件 1,092→1,126 B（+34 B）；其余元素一字未改，两条 Url 模板、三条 Image、Language、Contact 与 LongName 不变。
- 边界：Developer 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来开发维护者名称变更时，须与 humans.txt 一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、Developer 值与 humans.txt 逐字一致、其余元素与改前逐项相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12da 落地（2026-11-29，OpenSearch 补 Attribution 署名声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地，R12cm–R12cz 先后补 Language/OutputEncoding、16/32 图标、rel=self 自引用、Contact、LongName 与 Developer）从未声明 OpenSearch 1.1 定义的 `Attribution` 元素——该元素给出搜索结果的署名/版权归属，消费方在展示搜索结果时据此标注来源；缺了它，搜索描述通道里只有维护者（Developer）与联系方式（Contact），没有归属声明。本站的版权归属事实早已公开且口径统一：页脚与关于页均为「© <年份> morijiu.cn」，唯独搜索描述通道缺这一项。与 R12cx/R12cz 给同一文件补 Contact/Developer 同族，这次缺的是同一归属事实在搜索描述通道里的署名声明本身；不新造文案。

- 处理：`opensearch.xml` 在 `Developer` 后补一行 `<Attribution>© 2026 morijiu.cn</Attribution>`（值与页脚/关于页的版权口径逐字一致，年份取当前年份 2026），文件 1,126→1,174 B（+48 B）；其余元素一字未改，两条 Url 模板、三条 Image、Language、Contact、LongName 与 Developer 不变。
- 边界：Attribution 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来年份滚动或版权口径变更时，须与页脚/关于页一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、Attribution 值与页脚/关于页版权口径逐字一致、其余元素与改前逐项相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12db 落地（2026-11-29，OpenSearch 补 Tags 标签声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地，R12cm–R12da 先后补 Language/OutputEncoding、16/32 图标、rel=self 自引用、Contact、LongName、Developer 与 Attribution）从未声明 OpenSearch 1.1 定义的 `Tags` 元素——该元素给出与搜索内容关联的空格分隔标签，消费方据此对搜索提供方做主题归类与推荐；缺了它，搜索描述通道里有名称、联系、维护者与署名，唯独没有主题标签。本站的主题关键词事实早已公开且口径统一：`index.html` 的 meta `keywords` 与 JSON-LD 的 `keywords` 均为同一组 12 个词（开发工具/在线工具/JSON格式化/Base64编码/URL编码/时间戳转换/UUID生成器/二维码生成/密码生成器/哈希计算/图片压缩/开发者工具箱），唯独搜索描述通道缺这一项。与 R12cx–R12da 给同一文件补声明同族，这次缺的是同一组主题关键词在搜索描述通道里的标签声明本身；不新造词。

- 处理：`opensearch.xml` 在 `Attribution` 后补一行 `<Tags>开发工具 在线工具 JSON格式化 Base64编码 URL编码 时间戳转换 UUID生成器 二维码生成 密码生成器 哈希计算 图片压缩 开发者工具箱</Tags>`（Tags 按规范以空格分隔，词序与取值与 meta keywords/JSON-LD keywords 逐项一致、仅分隔符由逗号改为空格），文件 1,174→1,359 B（+185 B）；其余元素一字未改，两条 Url 模板、三条 Image、Language、Contact、LongName、Developer 与 Attribution 不变。
- 边界：Tags 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来站点 keywords 变更时，须与 index.html 的 meta keywords 与 JSON-LD keywords 一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、Tags 的 12 个词与 meta keywords 逐项逐字一致、除新增行外其余内容与改前逐字相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12dc 落地（2026-11-29，OpenSearch 补 AdultContent 成人内容声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地，R12cm–R12db 先后补 Language/OutputEncoding、16/32 图标、rel=self 自引用、Contact、LongName、Developer、Attribution 与 Tags）从未声明 OpenSearch 1.1 定义的 `AdultContent` 元素——该元素声明搜索结果是否包含成人内容，安全搜索/家庭过滤类消费方据此对搜索提供方做内容分级；缺了它，消费方只能对本站的内容性质自行猜测。本站的事实明确且可核：72 个工具全部是开发工具（格式化/编解码/生成/加密/图片处理等），搜索结果即工具页，不含任何成人内容，取值 `false` 如实。与 R12cm–R12db 给同一文件补声明同族，这次缺的是同一内容性质事实在搜索描述通道里的声明本身；不新造口径。

- 处理：`opensearch.xml` 在 `Tags` 后补一行 `<AdultContent>false</AdultContent>`，文件 1,359→1,396 B（+37 B）；其余元素一字未改，两条 Url 模板、三条 Image、Language、InputEncoding/OutputEncoding、Contact、LongName、Developer、Attribution 与 Tags 不变。
- 边界：AdultContent 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来站点若引入任何成人内容（本站定位下不应发生），须同步改本元素为 true 并复核全站内容分级口径（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、AdultContent 值为 false 且与站点实际内容一致、除新增行外其余内容与改前逐字相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12dd 落地（2026-11-29，OpenSearch 补 Query 示例查询声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地，R12cm–R12dc 先后补 Language/OutputEncoding、16/32 图标、rel=self 自引用、Contact、LongName、Developer、Attribution、Tags 与 AdultContent）从未声明 OpenSearch 1.1 定义的 `Query` 元素——该元素以 `role="example"` 给出一个示例查询词，消费方据此向用户演示该搜索提供方的用法、也可作连通性自检；缺了它，描述文件里有模板与各类声明，唯独没有一个能直接套进模板的真实示例。本站的示例事实早已实测固定：`/?q=json` 落地即筛选出 JSON 相关工具（R12bw 起每轮冒烟都在用这条路径），示例词 `json` 套入搜索模板即可真实工作，不编造。

- 处理：`opensearch.xml` 在 `Language` 后补一行 `<Query role="example" searchTerms="json" />`，文件 1,396→1,442 B（+46 B）；其余元素一字未改，两条 Url 模板、三条 Image、Language、InputEncoding/OutputEncoding、Contact、LongName、Developer、Attribution、Tags 与 AdultContent 不变。
- 边界：Query 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来首页搜索参数名或示例词口径变更时，须与搜索模板 `?q={searchTerms}` 一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、Query 的 role/searchTerms 逐项核对、除新增行外其余内容与改前逐字相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12de 落地（2026-11-29，OpenSearch 补 SyndicationRight 开放分发声明）

R12 小盘点续项：`public/opensearch.xml`（R12bw 落地，R12cm–R12dd 先后补 Language/OutputEncoding、16/32 图标、rel=self 自引用、Contact、LongName、Developer、Attribution、Tags、AdultContent 与 Query）从未声明 OpenSearch 1.1 定义的 `SyndicationRight` 元素——该元素声明搜索结果可否被消费方再分发（取值 open/limited/private/closed），缺省虽为 open，但消费方只能按缺省猜测、无从从描述文件确认本站的公开分发口径。本站的事实明确且可核：站点公开访问、无需登录即可使用全部工具与搜索，搜索结果即公开工具页，取值 `open` 如实。与 R12dc 给同一文件补 AdultContent（同为内容政策类声明的显式化）同族，这次缺的是同一公开性质事实在搜索描述通道里的分发声明本身；不新造口径。至此 OpenSearch 1.1 的元素集（ShortName/LongName/Description/Contact/Developer/Attribution/Tags/AdultContent/SyndicationRight/InputEncoding/OutputEncoding/Language/Query/Image/Url）在本站描述文件中齐全，后续轮次不应再在该文件上编造新声明。

- 处理：`opensearch.xml` 在 `AdultContent` 后补一行 `<SyndicationRight>open</SyndicationRight>`（与 AdultContent 同组、位于内容政策声明区），文件 1,442→1,486 B（+44 B）；其余元素一字未改，两条 Url 模板、三条 Image、Language、Query、InputEncoding/OutputEncoding、Contact、LongName、Developer、Attribution、Tags 与 AdultContent 不变。
- 边界：SyndicationRight 只被 OpenSearch 消费方读取，不改任何运行时行为；opensearch.xml 是独立静态描述文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod。将来站点若改为登录后才可访问或限制结果分发（本站定位下不应发生），须同步改本元素为 limited/private 并复核全站公开口径（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、SyndicationRight 值为 open 且与站点公开访问事实一致、除新增行外其余内容与改前逐字相同；test 构建 exit=0 且产物 opensearch.xml 与源文件逐字一致；无头 Chrome 冒烟核对 `/?q=json` 搜索落地无回归、首页/工具页 JSON-LD 无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 XML 且内容与本地一致（验收结果见台账）。

## R12df 落地（2026-11-29，sitemap 补 xhtml hreflang 语言版本标注）

R12 小盘点续项：`public/sitemap.xml` 的 74 条 URL 只有 loc/lastmod/changefreq/priority，从未按 sitemap 协议的 xhtml 扩展声明各页的语言版本——R12ca 给 HTML 头补了 hreflang、R12ct 又让守卫按页同步，但那两条静态值恒指首页、按页值靠 JS 执行后才成立；只读 sitemap 的爬虫（不跑 JS 的那类）拿不到任何一页的 hreflang。本站是单语言站点，各页的 zh-CN 与 x-default 版本即页面自身（与 R12ct 守卫口径一致：两条取值等于 canonical），事实明确，只是从未在 sitemap 通道里声明。与 R12ct 同族，这次缺的是同一组语言版本事实在站点地图通道里的按页标注本身；不编造其他语言版本。

- 处理：`sitemap.xml` 的 urlset 补 `xmlns:xhtml` 命名空间声明，每条 `<url>` 在 loc 后补两行 `<xhtml:link rel="alternate" hreflang="zh-CN" href="该页 URL"/>` 与 `hreflang="x-default"`（href 与本条 loc 逐字相同），文件 13,547→29,038 B（+15,491 B，149 行纯插入）；loc/lastmod/changefreq/priority 与顺序一字未改。
- 边界：xhtml:link 只被搜索引擎读取，不改任何运行时行为；HTML 头的 hreflang 与守卫按页同步（R12ca/R12ct）不变，三处口径一致（单语言、两条同值、等于 canonical）。将来新增页面时须同步补这两行；将来若真推出多语言版本，须把各版本真实 URL 分别写入、不得再共用同一 URL（已在本节留痕）。按 R12bt 口径，本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod（页面内容未变、仅补通道标注，且 lastmod 本就是 2026-11-29 同日）。
- 等价证据：改后文件经 XML 解析校验通过、74 条 url 每条恰有两条 xhtml:link 且 hreflang/href 与本条 loc 逐项一致、diff 为纯插入（原有行零改动）；test 构建 exit=0 且产物 sitemap.xml 与源文件逐字一致；无头 Chrome 冒烟核对 HTML 通道 hreflang 按页同步无回归、JSON-LD 按页同步/404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上 sitemap 须返回 XML 且内容与本地一致（验收结果见台账）。

## R12dg 落地（2026-11-29，BreadcrumbList 面包屑结构化数据按页同步）

R12 小盘点续项：本站的结构化数据只有一份 WebApplication JSON-LD（R12e 起由守卫按页同步 url/description），从没有 BreadcrumbList——渲染型爬虫与搜索结果无从得知工具页在站内的层级，只能把 72 个工具页当孤立页面。与 R12e 同族，这次缺的是页面层级关系的结构化声明本身。

- 处理：路由守卫新增 `syncBreadcrumb`（在 `syncCanonical` 内、`syncJsonLd` 之后调用）：工具页与关于页生成独立的 `script#edt-breadcrumb`（BreadcrumbList，两级 ListItem——position 1「首页」指向站点根、position 2 为当前页名与当前页规范 URL），工具名取 tools-config 的 `getToolByPath`、关于页固定为「关于」；SPA 跳转时按新页重写，首页与 NotFound 时移除。主 bundle 增量 +512 B（dist 2,172,863→2,173,375 B、198 文件）。
- 边界：分类没有独立页面（首页 chips 只是筛选、无分类 URL），不硬造「首页 › 分类 › 工具」的中间层假链接，只声明真实存在的两级；面包屑是独立 script、不进 WebApplication JSON-LD 的模板恢复逻辑（404 时两份各自移除、离开 404 时各自恢复，冒烟已覆盖该交叉）。本轮改的是运行时守卫而非静态页面内容，按 R12bt 口径不同步刷新 JSON-LD dateModified 与 sitemap lastmod（落地同为 2026-11-29）。将来若分类真有了独立页面，须把面包屑扩为三级并同步复核本节口径。
- 等价证据：无头 Chrome 冒烟 16/16（脚本 diag-tools/edt-r12dg-smoke.js：首页无面包屑、工具页两级逐项正确、SPA 跳 Cron 跟随、关于页为「关于」、404 两份 JSON-LD 均移除、从 404 返回工具页两份均正确恢复且 WebApplication 未被面包屑脚本顶替、回首页面包屑移除、桌面/390px 无溢出、无 pageerror）；test 构建 exit=0（验收结果见台账）；部署后线上主 bundle 须与本地一致（验收结果见台账）。

## R12dh 落地（2026-11-29，index.html 补 rel="license" 许可声明）

R12 小盘点续项：本站的许可事实早已在两个通道里声明——仓库根目录有 MIT 的 `LICENSE` 文件、`humans.txt` 的 SITE 段写明 `License: MIT`、JSON-LD（WebApplication）顶层也有 `license` 字段指向该文件——但 HTML 头里从未有 HTML 标准链接关系 `rel="license"`：只读页面头的版权/许可消费方（权利管理工具、聚合器与部分爬虫）无从从页面本身得知许可与全文地址，只能靠结构化数据通道。与 R12cd 给 JSON-LD 补 keywords、R12da 给 OpenSearch 补 Attribution 同族，这次缺的是同一许可事实在 HTML 头通道里的声明本身；不新造许可口径。

- 处理：`index.html` 在 Humans 段后补 `<!-- License -->` 与一行 `<link rel="license" href="https://github.com/MoRijiu/easy-dev-tools/blob/main/LICENSE" />`（href 与 JSON-LD 的 `license` 字段逐字一致），文件 10,450→10,566 B（+116 B）；其余内容一字未改，JSON-LD 的 license 字段保留（两通道并存、取值一致）。
- 边界：rel="license" 只被许可消费方读取，不改任何运行时行为，路由守卫不碰它、各页（含 404）静态一致，与 canonical 等按页同步项不同族、不进守卫。落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来许可类型或 LICENSE 地址变更时，须与 JSON-LD license 字段、humans.txt 的 License 行一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经核对 rel="license" 恰一份且 href 与 JSON-LD license 逐字一致、JSON-LD 仍可解析、diff 为纯插入；test 构建 exit=0 且产物 index.html 与源文件一致；无头 Chrome 冒烟核对 license 声明在首页/工具页/404 均在位且单份、JSON-LD 与面包屑按页同步无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上 index.html 须与本地一致（验收结果见台账）。

## R12di 落地（2026-11-29，JSON-LD Organization 补 email 联系声明）

R12 小盘点续项：`index.html` 的 JSON-LD（WebApplication）里 `author` 与 `publisher` 两处 Organization（同一 `@id` 的组织实体，R12cf–R12cg 先后补 logo 的 ImageObject 形态与 description）有名称、说明、官网与 logo，唯独没有 Schema.org 为 Organization 定义的 `email`——结构化数据消费方从这份数据里无从得知组织的联系邮箱。本站的联系邮箱早已在五个公开通道里声明且口径一致：关于页与页脚的 `mailto:` 链接、`humans.txt` 的 Contact、`security.txt` 的 Contact 与 OpenSearch 的 Contact（R12cx），唯独结构化数据通道缺这一项。与 R12cx 给 OpenSearch 补 Contact 同族，这次缺的是同一联系事实在 JSON-LD 通道里的声明本身；不引入任何此前未公开的地址。

- 处理：两处 Organization 各在 `url` 后补一行 `"email": "1092257069@qq.com"`（值与上述五处逐字一致），`index.html` 10,566→10,642 B（+76 B，两行纯插入）；其余字段一字未改，两处 Organization 的其余键与顺序不变。
- 边界：email 只被结构化数据消费方读取，不改任何运行时行为；路由守卫的 syncJsonLd 经 JSON 解析后回写、只改写顶层 url/description/softwareVersion/featureList，author/publisher 对象原样保留，404 移除与模板恢复逻辑不受影响。落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来联系邮箱变更时，须与关于页、页脚、humans.txt、security.txt 与 OpenSearch Contact 一并同步复核这两行（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、author 与 publisher 的 email 均与关于页 mailto 逐字一致、diff 为纯插入（2 行新增 0 行删除）；test 构建 exit=0 且产物 index.html 与源文件一致；无头 Chrome 冒烟核对工具页 JSON-LD 的两处 email 保留且 url/description 按页同步无回归、面包屑无回归、404 移除与恢复无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上 index.html 须与本地一致（验收结果见台账）。

## R12dj 落地（2026-11-29，JSON-LD Organization 补 sameAs 仓库地址）

R12 小盘点续项：`index.html` 的 JSON-LD 里 `author` 与 `publisher` 两处 Organization 的 `sameAs` 只有组织维护者的 GitHub 主页一条，没有本站代码仓库——结构化数据消费方从组织实体出发无从定位到仓库。本站仓库地址早已在多个公开通道里声明且口径一致：`humans.txt` 的 Repository、WebApplication 顶层 `sameAs` 与 `license`（指向仓库内 LICENSE），唯独两处 Organization 的 sameAs 缺这一条。与 R12di 给 Organization 补 email 同族，这次缺的是同一仓库事实在组织实体通道里的声明本身；不引入任何此前未公开的地址。

- 处理：两处 Organization 的 `sameAs` 各在 GitHub 主页后补第二条 `"https://github.com/MoRijiu/easy-dev-tools"`（值与 humans.txt Repository 及顶层 sameAs 逐字一致），`index.html` 10,642→10,732 B（+90 B，两行各改一行、纯追加数组元素）；其余字段一字未改。
- 边界：sameAs 只被结构化数据消费方读取，不改任何运行时行为；路由守卫的 syncJsonLd 只改写顶层字段，author/publisher 对象原样保留，404 移除与模板恢复逻辑不受影响。落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来仓库迁移或改名时，须与 humans.txt Repository、顶层 sameAs/license 一并同步复核这两处（已在本节留痕）。
- 等价证据：改后 JSON-LD 经 JSON 解析校验通过、两处 sameAs 均为两条且第二条与 humans.txt Repository 逐字一致、author 与 publisher 仍逐字一致、diff 仅两行；test 构建 exit=0 且产物 index.html 与源文件一致；无头 Chrome 冒烟核对工具页 JSON-LD 的两处 sameAs 保留且 url/description 按页同步无回归、面包屑无回归、404 移除与恢复无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上 index.html 须与本地一致（验收结果见台账）。

## R12dk 落地（2026-11-29，favicon.svg 补 <title> 站名声明）

R12 小盘点续项：`public/favicon.svg` 是全站主图标（index.html 首个 icon 声明、Manifest icons 里 sizes=any 的 SVG 条目均指向它），图形内容齐全却从未有 SVG 标准的 `<title>` 元素——无障碍工具与按图标标题识别来源的消费方读这份 SVG 时拿不到任何名称，只能看到图形。本站站名事实早已在各通道公开且口径一致：index.html 的 title/og:site_name、Manifest 的 name 与 JSON-LD 的 name 均为「极速开发工具箱」，唯独图标文件自身缺这一项。与 R12di/R12dj 给 JSON-LD 补声明同族，这次缺的是同一站名事实在主图标文件里的标题声明本身；不新造文案。`public/icons/mask-icon.svg` 是 Safari 固定标签的单色遮罩、只作剪影使用，不在本轮范围。

- 处理：`favicon.svg` 在根元素后补一行 `<title>极速开发工具箱</title>`（值与上述各通道站名逐字一致），文件 1,119→1,158 B（+39 B，纯插入 1 行）；渐变、图形与尺寸一字未改。
- 边界：`<title>` 只被 SVG 消费方读取，不改图标渲染与任何运行时行为；favicon.svg 是独立静态文件、不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod（落地同为 2026-11-29）。将来站名变更时，须与 index.html title、Manifest name 与 JSON-LD name 一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经 XML 解析校验通过、title 为根元素首个子元素且值与站名逐字一致、diff 为纯插入；test 构建 exit=0 且产物 favicon.svg 与源文件逐字一致；无头 Chrome 冒烟核对首页/工具页 JSON-LD 与面包屑按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 SVG 且内容与本地一致（验收结果见台账）。

## R12dl 落地（2026-11-29，mask-icon.svg 补 <title> 站名声明）

R12 小盘点续项：`public/icons/mask-icon.svg` 是 Safari 固定标签页的遮罩图标（index.html 以 `rel="mask-icon"` 声明），与主图标 favicon.svg（R12dk 已补 `<title>`）同为全站仅有的两份 SVG 图标，它却仍没有 SVG 标准的 `<title>`——无障碍工具与按图标标题识别来源的消费方读这份 SVG 时拿不到任何名称。R12dk 当时只处理了主图标、明确把 mask-icon 留在那一轮范围外，本轮补齐这最后一处。本站站名事实早已在各通道公开且口径一致：index.html 的 title/og:site_name、Manifest 的 name、JSON-LD 的 name 与 favicon.svg 的 `<title>` 均为「极速开发工具箱」，唯独遮罩图标文件自身缺这一项；不新造文案。

- 处理：`mask-icon.svg` 在根元素后补一行 `<title>极速开发工具箱</title>`（值与上述各通道站名逐字一致），文件 746→785 B（+39 B，纯插入 1 行）；单色剪影图形、注释与尺寸一字未改。
- 边界：`<title>` 只被 SVG 消费方读取，Safari 把该文件作单色遮罩剪影使用、渲染不受 title 影响，不改任何运行时行为；mask-icon.svg 是独立静态文件、不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod（落地同为 2026-11-29）。将来站名变更时，须与 index.html title、Manifest name、JSON-LD name 与 favicon.svg 的 `<title>` 一并同步复核本行（已在本节留痕）。至此全站两份 SVG 图标均有 `<title>`，后续轮次不应再在图标文件上编造新声明。
- 等价证据：改后文件经 XML 解析校验通过、title 为根元素首个子元素且值与站名逐字一致、diff 为纯插入；test 构建 exit=0 且产物 mask-icon.svg 与源文件逐字一致；无头 Chrome 冒烟核对 mask-icon title 解析无误、首页/工具页 JSON-LD 与面包屑按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上该路径须返回 SVG 且内容与本地一致（验收结果见台账）。

## R12dm 落地（2026-11-29，humans.txt 技术栈对齐 README）

R12 小盘点续项：`public/humans.txt`（R12bv 落地）的 SITE 段 `Technology` 只列 Vue 3、Vite、Vue Router 三项，与 README 技术栈不一致——README（R12r 已同步）列四项，第四项是二维码生成与解码库 `qrcode / jsQR`，且 `package.json` 的 dependencies 里确有 qrcode 与 jsqr 两个运行时依赖（分别供二维码生成页与二维码解码页使用）。R12bv 落地说明曾称 humans 技术栈「与 README 技术栈一致」，实际漏了这一项；读 humans.txt 了解站点技术构成的消费方会以为本站没有二维码库依赖。与 R12cr 给 security.txt 对齐语言精度同族，这次缺的是同一技术栈事实在 humans 通道里的完整声明本身；不新造技术项。

- 处理：`humans.txt` 的 `Technology: Vue 3, Vite, Vue Router` 改为 `Technology: Vue 3, Vite, Vue Router, qrcode, jsQR`（qrcode/jsQR 写法与 package.json 的依赖名逐字一致），文件 324→338 B（+14 B，单行修改）；其余各行一字未改。
- 边界：Technology 只被 humans.txt 消费方读取，不改任何运行时行为；humans.txt 是独立静态文件、不是页面，不进 sitemap，按 R12bt 口径本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod（落地同为 2026-11-29）。将来增删运行时依赖时，须与 README 技术栈与 package.json 一并同步复核本行（已在本节留痕）。
- 等价证据：改后 Technology 四项与 README 技术栈四项及 package.json 依赖逐项一致、diff 为单行；test 构建 exit=0 且产物 humans.txt 与源文件逐字一致；无头 Chrome 冒烟核对首页/工具页 JSON-LD 与面包屑按页同步无回归、404 移除与恢复、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上 humans.txt 须返回 text/plain 且内容与本地一致（验收结果见台账）。

## R12dn 落地（2026-11-29，meta author 对齐作者名）

R12 小盘点续项：`index.html` 的 `<meta name="author">` 填的是站名「极速开发工具箱」——那是站点名称、已在 application-name/og:site_name/title 等多处声明，并不是作者。本站作者事实早已在四个公开通道里声明且口径一致：页脚「by Mo_Rijiu」、关于页「GitHub：@Mo_Rijiu」、`humans.txt` 的 `Developer: Mo_Rijiu` 与 OpenSearch 的 `<Developer>Mo_Rijiu</Developer>`，唯独 HTML 元数据通道把站名误作作者。与 R12cz 给 OpenSearch 补 Developer 同族，这次缺的是同一作者事实在 meta author 通道里的正确声明本身；不新造名称。

- 处理：`index.html` 的 meta author 由「极速开发工具箱」改为 `Mo_Rijiu`（值与上述四处逐字一致），文件 10,732→10,719 B（−13 B，单行修改）；其余内容一字未改，站名在 application-name/og:site_name 等处的声明保留。
- 边界：meta author 只被元数据消费方读取，不改任何运行时行为；路由守卫不碰它、各页（含 404）静态一致。按 R12bt 口径，本轮不同步刷新 JSON-LD dateModified 与 sitemap lastmod（落地同为 2026-11-29）。将来作者署名变更时，须与页脚、关于页、humans.txt Developer 与 OpenSearch Developer 一并同步复核本行（已在本节留痕）。
- 等价证据：改后 meta author 与四处公开口径逐字一致、diff 为单行；test 构建 exit=0 且产物 index.html 与源文件一致；无头 Chrome 冒烟核对首页/工具页/关于/404 的 meta author 均为 Mo_Rijiu 且单份、JSON-LD 与面包屑按页同步无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上 index.html 须与本地一致（验收结果见台账）。

## R12do 落地（2026-11-29，index.html 补 rel="me" 作者主页声明）

R12 小盘点续项：本站作者的公开主页事实早已在多个通道里声明且口径一致——页脚与关于页均链接 GitHub 主页 `https://github.com/MoRijiu`、JSON-LD 两处 Organization 的 `sameAs` 首条也是该地址——但 HTML 头里从未有 HTML 标准链接关系 `rel="me"`（表示「链接目标是作者本人/作者的身份主页」，身份验证与作者身份消费方据此认领页面归属）：只读页面头的身份消费方无从从页面本身确认作者主页，只能靠正文链接或结构化数据通道。HTML 头已有的 `rel="author"` 指向的是本站 humans.txt 作者信息文件、不是作者的外部身份主页，两者语义不同、不互替。与 R12dh 给同一文件补 rel="license" 同族，这次缺的是同一作者主页事实在 HTML 头链接关系通道里的声明本身；不引入任何此前未公开的地址。

- 处理：`index.html` 在 License 段后补 `<!-- Author Profile -->` 与一行 `<link rel="me" href="https://github.com/MoRijiu" />`（href 与页脚/关于页链接及 JSON-LD Organization sameAs 首条逐字一致），文件 10,719→10,804 B（+85 B，3 行纯插入含空行与注释）；其余内容一字未改，rel="author"（humans.txt）与 rel="license" 保留、三者并存且语义各异。
- 边界：rel="me" 只被身份消费方读取，不改任何运行时行为；路由守卫不碰它、各页（含 404）静态一致，与 canonical 等按页同步项不同族、不进守卫。落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需再刷新日期。将来作者主页变更时，须与页脚、关于页、JSON-LD sameAs 一并同步复核本行（已在本节留痕）。
- 等价证据：改后文件经核对 rel="me" 恰一份且 href 与上述各通道逐字一致、JSON-LD 仍可解析、diff 为纯插入；test 构建 exit=0 且产物 index.html 与源文件一致；无头 Chrome 冒烟核对 rel="me" 在首页/工具页/404 均在位且单份、JSON-LD 与面包屑按页同步无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上 index.html 须与本地一致（验收结果见台账）。

## R12dp 落地（2026-11-29，补 SECURITY.md 并在 security.txt 补 Policy 声明）

R12 小盘点续项：本站的安全报告通道此前只有 `public/.well-known/security.txt`（RFC 9116）里的 `Contact` 邮箱一处事实，仓库里却没有任何安全政策文档：GitHub 的 Security 标签页无从展示报告方式，RFC 9116 定义的 `Policy` 字段（指向安全政策说明）也无目标可指——想按负责任披露流程报告问题的人，只能凭 security.txt 里一个邮箱自行摸索。报告邮箱本身早已在 security.txt、humans.txt、关于页与 OpenSearch Contact 等通道公开，缺的只是把「怎么报告、报告什么、修复口径」成文的政策文档本身；不引入任何此前未公开的联系方式。

- 处理：新增根 `SECURITY.md`（1,016 B：支持版本口径为当前线上版本、报告方式为上述公开邮箱且注明勿公开提 Issue、请附复现步骤/影响范围、本站纯本地运行的背景说明）；`public/.well-known/security.txt` 在 `Canonical` 后补一行 `Policy: https://github.com/MoRijiu/easy-dev-tools/blob/main/SECURITY.md`（与 R12dh 的 rel="license" 同为指向仓库文件的 blob 地址口径），文件 156→228 B（+72 B，纯插入 1 行），Contact/Expires/Preferred-Languages/Canonical 一字未改。
- 边界：SECURITY.md 是仓库文档、不入构建产物（不在 public/ 下），security.txt 的 Policy 只被安全消费方读取，均不改任何运行时行为。落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需刷新日期。将来报告邮箱或披露流程变更时，须与 security.txt Contact、humans.txt 与关于页一并同步复核本文件（已在本节留痕）。
- 等价证据：security.txt 经逐行解析校验通过（五字段齐全、Expires 在未来、Policy 指向的 SECURITY.md 在仓内存在）；test 构建 exit=0 且产物 security.txt 与源逐字一致、SECURITY.md 不在 dist 内；无头 Chrome 冒烟核对首页/工具页 JSON-LD 与面包屑按页同步无回归、404 移除无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上 security.txt 须与本地一致（验收结果见台账）。

## R12dq 落地（2026-11-29，index.html 补不蒜子 CDN 资源提示）

R12 小盘点续项：全仓核查确认本站运行时加载的第三方来源只有一个——页脚 `Footer.vue` 在挂载后动态注入的不蒜子访问统计脚本（`//cdn.busuanzi.cc/busuanzi/3.6.9/busuanzi.min.js`，全站每页必加载）。但 `index.html` 头里没有任何资源提示：浏览器要等应用挂载、页脚注入脚本时才发现这个来源，DNS 解析与 TLS 握手全部串行排在首屏之后，统计脚本的到达被这段握手白白推迟。

- 处理：`index.html` 在 charset 后补 `<!-- Resource Hints -->` 与两行——`<link rel="dns-prefetch" href="//cdn.busuanzi.cc" />`（href 与脚本的协议相对地址同口径）与 `<link rel="preconnect" href="https://cdn.busuanzi.cc" />`（本站为 HTTPS，preconnect 须带协议），文件 10,804→10,950 B（+146 B，3 行纯插入）；不带 `crossorigin`——统计脚本是经典脚本（no-cors 连接池），带上反而会另开一条用不上的连接。
- 边界：脚本本身、版本与注入方式一字未动，仍为页脚挂载后 async 加载；资源提示只提前解析/建连，不新增任何请求与第三方暴露面（该 CDN 本就每页必连）。落地日 2026-11-29 与现行 JSON-LD `dateModified`、sitemap `lastmod` 同日，按 R12bt 口径无需刷新日期。将来若移除不蒜子统计或更换其 CDN，须一并删除这两行提示（已在本节留痕）。
- 等价证据：改后两行提示在产物 index.html 中各恰一份且 href 正确、JSON-LD 仍可解析、diff 为纯插入；test 构建 exit=0 且产物 index.html 与源文件一致；无头 Chrome 冒烟核对提示在首页/工具页/404 均在位且单份、页脚统计脚本仍正常注入、JSON-LD 与面包屑按页同步无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上 index.html 须与本地一致（验收结果见台账）。

## R12dr 收官盘点（2026-11-29，元数据通道审计结论）

R12 小盘点收官：本轮对全站元数据/发现通道做了一次完整复核，逐项实测后确认已无可立项的真实缺口，后续轮次不应再在这些文件上编造新声明；有新事实（新工具、新联系方式、新资产）时按各节留痕口径同步即可。

- 已齐全、勿再堆声明的通道：OpenSearch 1.1 元素集（R12de 已确认齐全）；两份 SVG 图标的 `<title>`（R12dk/R12dl）；JSON-LD 的站点级字段与按页同步（R12e/R12dg 面包屑）；sitemap 的 hreflang 标注（R12df）；security.txt 五字段与 SECURITY.md（R12dp）；Manifest 与 iOS 主屏幕声明（R12s/R12u）。
- 本轮实测复核、维持既有结论不立项的候选：① og-image 与 twitter-image 逐字相同（各 58,943 B、1200×630），属不同平台 URL 的预期副本，删任一会让对应平台分享卡片缺图（R11a/R11f 结论维持）；② favicon.ico 实测含 16/32/48 三档，OpenSearch 只声明 16/32——48 档属工具栏大图标场景、OpenSearch 小图标场景用不上（R12cq 结论维持）；③ Manifest 两张截图已于 R12ai 用 zopfli 重压缩（201,736 B / 72,960 B），无新收益可测；④ llms.txt 按 R12cp 口径只放根路径、不加无标准的发现 link（R12df 复核维持）；⑤ Twitter 卡片无宽高/类型子标签的通行规范，og:image 的 width/height/type 已声明，不编造非标准标签。
- 边界：本节为纯文档盘点，代码与构建产物零改动；新功能继续暂停，下一方向待 morijiu 拍板。

## R12ds 收官盘点（2026-11-29，跨通道一致性审计结论）

R12 小盘点续项：R12dr 已确认元数据/发现通道的声明齐全，本轮换一个维度做完整复核——不看「声明有没有」，看「声明与事实对不对得上」：路由集合、静态文件集合与图片实测尺寸三类事实，逐项与 sitemap、llms.txt、Manifest、OpenSearch、browserconfig、og 与 JSON-LD 里的声明交叉核对。审计脚本逐项断言 16 项，全部通过，确认已无可立项的真实缺口；后续轮次不应为凑改动而改这些已对齐的值，事实变更（增删工具、换图、升版本）时按下列口径同步复核即可。

- 路由与发现文件：`tools-config.js` 的 72 条工具路径 + 首页 + 关于页共 74 条，与 sitemap 的 74 条 `<loc>` 集合完全相等（无多无漏无重复），与 llms.txt 的 74 条链接集合亦完全相等；llms.txt 自述「72 个在线开发工具」与实际工具数一致。
- 静态引用存在性：`index.html` 头引用的 8 个静态文件（favicon.ico/svg、apple-touch-icon.png、mask-icon.svg、opensearch.xml、site.webmanifest、humans.txt、browserconfig.xml）在 `public/` 下全部真实存在，无一指向缺失文件。
- 图片尺寸声明：逐张读 PNG 的 IHDR 实测尺寸核对——Manifest 的 icons 与 screenshots 声明、og:image:width/height（1200×630）、JSON-LD 的 image/logo/screenshot 三组 ImageObject 宽高、apple-touch-icon（180×180）、browserconfig 磁贴图（150×150）全部与实测逐字一致；twitter-image 与 og-image 同尺寸（副本结论 R12dr 已维持）；OpenSearch 的 3 条 Image 声明（16/32 favicon.ico 档 + 192 PNG）与 ICO 内嵌档位及 icon-192 实测一致。
- 组件接线与版本：72 条工具的懒加载 `import()` 路径全部解析到真实组件文件，无失效接线；JSON-LD 静态 `softwareVersion` 与 `package.json` 的 version 均为 1.0.0（运行时由 R12 系列既有机制按构建注入对齐）。
- 边界：本节为纯文档盘点，代码与构建产物零改动；审计脚本为只读核对（逐项 PASS/FAIL 输出、任一不一致即非零退出），结论以脚本全过为准，不凭肉眼抽查。新功能继续暂停，下一方向待 morijiu 拍板。

## R12dt 收官盘点（2026-11-29，外部引用与站内链接一致性审计结论）

R12 小盘点续项：R12dr 看「声明有没有」、R12ds 看「声明与实测对不对得上」，本轮再换一个维度——看「各通道彼此对不对得上」：同一外部事实（联系邮箱、GitHub 仓库/主页、备案号、站点正式源、第三方来源）在页脚、关于页、HTML 头、JSON-LD、humans.txt、security.txt、OpenSearch 与 Manifest 等通道里的取值是否逐字一致，以及站内链接是否全部指向真实存在的路由与锚点。审计脚本逐项断言 20 项，全部通过，确认已无可立项的真实缺口；后续轮次不应为凑改动而改这些已对齐的值，事实变更（换邮箱、仓库迁移、备案变更、新增第三方来源）时按下列口径同步复核即可。

- 联系邮箱：站点级文件（组件/布局/首页/关于页/index.html/public 静态文件）里有且只有一个邮箱地址，页脚与关于页的 `mailto:`、humans.txt 的 Contact、security.txt 的 Contact、OpenSearch 的 Contact 与 JSON-LD 两处 Organization 的 email 六处通道逐字一致。工具示例/预设数据里的示意地址（二维码生成的 mailto 示例输入、正则测试的样例文本）不冒充联系渠道、不在本口径内。
- GitHub 引用：全站 GitHub URL 只有两类——作者主页与本站仓库（及其 /issues、/blob/main/LICENSE 子路径）；页脚、关于页、JSON-LD 顶层 sameAs/license、HTML 头 rel="license"/rel="me" 与两处 Organization sameAs 的指向逐项一致，无写错组织名、旧仓名或多余尾缀。
- 外链安全与提示：Vue 模板内 8 条 `target="_blank"` 链接全部带 `rel="noopener noreferrer"` 与含「在新窗口打开」的 aria-label；Markdown 渲染生成的用户内容链接不强制 aria-label（链接文字即用户原文），但 rel 同样齐全。
- 站内链接：Header/Footer/About 等处的静态 router-link 目标全部落在真实路由集合内，`/about#support` 的 hash 在 About 页有对应 `id="support"` 锚点；Manifest 4 条 shortcuts 全部指向真实工具路由；OpenSearch 的 Url 模板与 JSON-LD SearchAction 的 urlTemplate 同源指向 `/?q=`，且首页确实消费 `route.query.q`（不是空声明）。
- 第三方来源与正式源：运行时动态加载的第三方脚本主机有且只有不蒜子 CDN 一家，index.html 的 dns-prefetch/preconnect 资源提示与该主机逐字对应（R12dq 口径复核无回归）；ICP 备案号全站只有一处取值（页脚）；运行时与 public 文件里无测试环境源泄漏、无 http:// 的本站 URL。
- 边界：本节为纯文档盘点，代码与构建产物零改动；审计脚本为只读核对（逐项 PASS/FAIL 输出、任一不一致即非零退出），初版口径过宽误报的两项（工具示例邮箱、Markdown 生成链接的 aria-label）已按上文类别界定收紧并留痕，不算产品缺口。新功能继续暂停，下一方向待 morijiu 拍板。

## R12du 收官盘点（2026-11-29，时效与日期一致性审计结论）

R12 小盘点续项：R12dr 看「声明有没有」、R12ds 看「声明与实测对不对得上」、R12dt 看「各通道彼此对不对得上」，本轮再换一个维度——看「日期类声明是否同值且仍在有效期内」：全站带日期的声明（sitemap 的 lastmod、JSON-LD 的 dateModified、humans.txt 的 Last update、gpc.json 的 lastUpdate、security.txt 的 Expires 与各处版权年份）逐项交叉核对。审计脚本逐项断言 15 项，全部通过，确认已无可立项的真实缺口；后续轮次不应为凑改动而改这些已对齐的日期，内容变更时按 R12bt 口径刷新对应日期即可。

- 同值性：sitemap 74 条 `<lastmod>` 只有一个 distinct 取值 2026-11-29，与 JSON-LD `dateModified`、humans.txt `Last update`（其斜杠格式 2026/11/29 归一化后）与 gpc.json `lastUpdate` 逐字相等；全量扫描 public 与 index.html 再无第二处取值不同的 dateModified/lastUpdate 类声明。该日期经日历校验为真实日期，且不晚于审计当日（Asia/Shanghai 2026-11-29）。
- 有效期：security.txt 的 `Expires: 2027-11-28T00:00:00.000Z` 可解析、仍在未来，且距共同日期 364 天、在 RFC 9116「有效期宜小于一年」的口径内；到期前须连同 Contact/Policy 一并复核更新（R12dp 留痕口径）。
- 版权年份：页脚与关于页的版权年份均由 `new Date().getFullYear()` 动态渲染、无写死年份（渲染冒烟实测与当前年份一致）；唯一写死年份的静态声明是 OpenSearch 的 Attribution「© 2026 morijiu.cn」，其年份与共同日期年份一致——将来跨年且站点内容再更新时，须随日期刷新一并复核这一处。仓库 LICENSE 的「Copyright (c) 2025 morijiu」是首次发表年份，属历史事实、不在本口径内，不随年份滚动改动。
- 边界：本节为纯文档盘点，代码与构建产物零改动；审计脚本为只读核对（逐项 PASS/FAIL 输出、任一不一致即非零退出），结论以脚本全过为准，不凭肉眼抽查。至此 R12 的四个一致性维度（声明齐全 / 声明对实测 / 通道间互洽 / 时效同值）已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12dv 收官盘点（2026-11-29，全站运行时冒烟一致性审计结论）

R12 小盘点续项：R12dr–R12du 四轮看的都是静态声明（有没有、对不对、互洽不互洽、时效同值），本轮换到运行时维度——此前各轮冒烟只抽样少数页面（首页/JSON 页/当轮改动页），72 个工具页从未在同一构建上逐页跑过一遍。本轮以 tools-config 为唯一数据源生成全部路由（首页 + 关于 + 72 工具 + 404 共 75 条），无头 Chrome 桌面（1280×900）与移动（390×844）双视口逐页加载本地 dist，共 150 次，逐页断言四项：无 pageerror、无本地资源加载失败/本地 4xx、无页面级横向溢出（documentElement.scrollWidth == clientWidth）、标题非空且（404 除外）主标题 h1 存在。全部通过，确认已无可立项的真实缺口。

- 运行时错误：150 次加载 pageerror 为 0，本地资源失败与本地 HTTP 4xx/5xx 均为 0——72 个工具的懒加载分块在当前构建上全部可达可执行，无一页因分块缺失、导入错误或初始化异常白屏。
- 布局：双视口下 75 条路由页面级横向溢出为 0（口径同既往：overflow-x-auto 横滑容器内元素与 truncate 截断文本的 rect 超宽是测量假象、不计页面级溢出，本轮判据只看 documentElement 宽高对比）。
- 内容完整性：75 条路由标题均非空；除 404 页外每页均有 h1 主标题。
- 环境噪声界定：每页恰有 1 次外部资源加载失败（双视口各 75 次），为不蒜子统计脚本经沙箱出口代理不可达所致，与 R12dq「全站运行时第三方来源只有不蒜子一家」的口径互证；该失败不阻断页面渲染与功能，不算产品缺口，真实网络环境下以 morijiu 真机为准。
- 边界：本节为纯文档盘点，代码与构建产物零改动（test 构建与 R12du 基线同哈希）；扫描脚本为只读核对（任一断言失败即非零退出），结论以脚本 FAILURES: 0 为准，不凭抽样肉眼判断。至此 R12 五个维度（声明齐全 / 声明对实测 / 通道间互洽 / 时效同值 / 运行时全量冒烟）已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12dw 收官盘点（2026-11-29，品牌与主题色一致性审计结论）

R12 小盘点续项：R12dr–R12dv 五轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值与运行时全量冒烟，本轮换到第六个维度——看「带颜色的声明是否按角色同值」：同一角色（亮/暗主题底色、品牌靛蓝、图标渐变、界面强调色）在 CSS 变量、运行时主题映射、HTML 头、Manifest、browserconfig 与图标文件里的取值是否逐字一致，不同角色之间是否只是分工不同而非互相冲突。审计脚本逐项断言 25 项，全部通过，确认已无可立项的真实缺口；后续轮次不应为凑改动而改这些已对齐的色值，品牌或主题换色时按下列口径一并同步复核即可。

- 主题底色：亮色底 `#f8f9fa` 在六处逐字一致——style.css 亮色 `--bg`、useTheme 的 `THEME_COLORS.light`、index.html 静态 theme-color（亮色默认）、首屏脚本亮色分支、Manifest 的 `theme_color` 与 `background_color`；暗色底 `#0f1115` 在三处逐字一致——style.css 暗色 `--bg`、`THEME_COLORS.dark`、首屏脚本暗色分支。Manifest 与静态 meta 只承载亮色默认、暗色靠运行时改写 theme-color meta，是既定分工不是缺口，暗色值亦未泄漏进 Manifest。
- 品牌靛蓝：`#4f46e5` 共五处声明逐字一致（favicon.svg 渐变起点的 `#4F46E5` 仅大小写差异、按不区分大小写核对）——index.html 的 mask-icon `color` 与 msapplication-TileColor、browserconfig.xml 的 TileColor、favicon.svg 渐变起点、Markdown 渲染链接色；全仓扫描确认该值只出现在这四份文件里、无第六个通道用近似值另立口径。
- 图标渐变与界面强调：favicon 渐变恰两站 `#4f46e5 → #7c3aed`，终点紫只在图标文件里作声明出现；界面强调色 `--accent: #667eea` / `--accent-2: #764ba2` 只在 style.css 变量里单点定义，与图标品牌色数值不同属角色分工（界面强调走 CSS 变量体系、图标品牌走图形资产），不是冲突。审计初版曾把两处工具示例/预设数据误报为声明通道——颜色转换工具的默认示例 `#667EEA`（示例自述「极速工具箱主题蓝」、与 `--accent` 逐字一致）与 Box Shadow 预设「霓虹发光」的采样色 `#7c3aed` 均属工具示例数据、不冒充品牌声明，已按类别界定收紧并留痕，不算产品缺口。
- 边界：本节为纯文档盘点，代码与构建产物零改动；审计脚本为只读核对（逐项 PASS/FAIL 输出、任一不一致即非零退出），结论以脚本 25/25 为准，不凭肉眼抽查。至此 R12 六个维度（声明齐全 / 声明对实测 / 通道间互洽 / 时效同值 / 运行时全量冒烟 / 色值按角色同值）已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12dx 收官盘点（2026-11-29，无障碍一致性审计结论）

R12 小盘点续项：R12dr–R12dw 六轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟与色值按角色同值，本轮换到第七个维度——看「无障碍语义是否全站一致达标」：72 个工具页形态各异（表单、上传、画布、表格、代码区），此前 R5 只在公共层落了焦点环、跳过链接与命令面板语义，从未逐页核对每个控件的可达名称与标题层级。本轮以 tools-config 为唯一数据源生成全部路由（首页 + 关于 + 72 工具 + 404 共 75 条），无头 Chrome 桌面（1280×900）与移动（390×844）双视口逐页加载本地 dist 共 150 次，逐页断言六类：表单控件（input/select/textarea）有可达名称（aria-label / aria-labelledby / 关联 label / title，placeholder 独占不算达标）、按钮有可达名称、链接有可达名称（文字 / aria-label / 内嵌图片 alt）、图片均有 alt 属性、标题层级不跳级且（404 除外）h1 恰一个、无重复 id、html lang 为 zh-CN。150 页全部通过、pageerror 为 0，确认已无可立项的真实缺口；后续新增工具时按下列口径自查即可，不应为凑改动而改这些已达标的语义。

- 可达名称：双视口下全部可见表单控件均有可达名称、无一例仅靠 placeholder 撑名称；全部可见按钮与链接均有名称（纯图标按钮走 aria-label、图片链接走内嵌 img 的 alt）。静态侧互证：src 内 11 处 `<img>` 均带 alt（页眉/页脚标志为装饰图、alt 为空字符串属正确写法，其余均为实义说明），aria-label 共 371 处、`<label>` 共 228 处。
- 标题与结构：每页 h1 恰一个（404 页除外，其无 h1 属既定形态）、标题层级全程不跳级；全站无重复 id（路由守卫注入的 edt-jsonld / edt-breadcrumb 等 id 在 SPA 跳转中始终单份，与 R12dg/R12dh 口径互证）；html lang 双视口恒为 zh-CN，与 R12cr 六处语言声明口径一致。
- 边界：本节为纯文档盘点，代码与构建产物零改动；审计脚本为只读核对（违规逐项汇总输出、任一页加载失败单独计数），结论以脚本 150 页零违规为准，不凭抽样肉眼判断。至此 R12 七个维度（声明齐全 / 声明对实测 / 通道间互洽 / 时效同值 / 运行时全量冒烟 / 色值按角色同值 / 无障碍语义一致）已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12dy 收官盘点（2026-11-29，逐页 SEO 元数据一致性审计结论）

R12 小盘点续项：R12dr–R12dx 七轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值与无障碍语义一致，本轮换到第八个维度——看「每一页的 SEO 元数据是否逐页唯一且跨字段同步」：此前守卫（R12b/R12c/R12f/R12g）逐项修过 canonical、分享文案、关键词残留与 robots 按页同步，但 74 个已知页面从未在同一构建上逐页核对标题/描述/关键词的唯一性与 document.title、meta description、og:*、twitter:*、canonical 之间的逐字一致。审计脚本（只读）以 tools-config 的 meta、router 基础路由 meta 与 Home 的 useSeo 为唯一数据源生成全部 75 条路由（含 404），无头 Chrome 逐页加载本地 dist 核对。全部通过，确认已无可立项的真实缺口；后续新增工具时按下列口径自查即可，不应为凑改动而改这些已对齐的文案。

- 唯一性：74 个已知页面的运行时标题两两不同、描述两两不同（静态侧 tools-config 72 工具 + 首页 + 关于的 title/description/keywords 同样无重复无空缺）——没有一页顶着另一页的标题或摘要被索引，也没有一页缺描述。
- 跨字段同步：每页 document.title、meta[name=title]、og:title 与 twitter:title 逐字相等，meta description、og:description 与 twitter:description 逐字相等；canonical、og:url 与 twitter:url 三者逐字相等且等于正式域名 + 当前路径；工具页与关于页的 keywords 与唯一数据源逐字一致，robots 均为 index, follow。
- 首页特例：首页最终标题/描述/关键词由 Home 的 useSeo 在挂载后按其专属文案写入（与 index.html 静态值一致），与路由守卫的通用 meta 不同属既定分工；审计按 useSeo 文案核对、结果一致，不是漂移。
- 404 口径：404 页标题/分享文案为其自身 meta（不残留上一页），canonical、og:url 与 twitter:url 均移除，keywords 移除，robots 为 noindex, follow——与 R12b/R12f/R12g 的既定口径逐项互证无回归。
- 边界：本节为纯文档盘点，代码与构建产物零改动；审计脚本为只读核对（任一不一致即非零退出），结论以脚本全过为准，不凭抽样肉眼判断。至此 R12 八个维度（声明齐全 / 声明对实测 / 通道间互洽 / 时效同值 / 运行时全量冒烟 / 色值按角色同值 / 无障碍语义一致 / 逐页 SEO 元数据一致）已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12dz 收官盘点（2026-11-29，隐私与纯本地运行一致性审计结论）

R12 小盘点续项：R12dr–R12dy 八轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致与逐页 SEO 元数据一致，本轮换到第九个维度——看「纯本地运行、不上传服务器」这句产品承诺（tools-config 里 57 处工具描述逐字写明）是否与代码和运行时行为逐项对得上：静态侧全仓扫描网络 API、Cookie 与本地存储键，运行时逐页记录全部网络请求并分类。全部通过，确认已无可立项的真实缺口；后续新增工具时按下列口径自查即可，不应为凑改动而改这些已达标的实现。

- 静态网络面：src 全量扫描中网络 API（fetch / XMLHttpRequest / WebSocket / EventSource / sendBeacon / axios）共命中 4 处且全为字符串——cURL 解析工具生成给用户复制的 fetch 示例代码 2 处（文本输出、从不执行）、User Agent 解析识别 HTTP 客户端名的正则 2 处（其中 axios 只是被识别的客户端名）；无任何可执行的网络调用，无其他统计/追踪 SDK 的主机或脚本字符串。审计初版两处误报已按类别界定收紧并留痕：lorem 词表里的 umami 是英文词汇条目、不是同名统计产品；`edt:open-command-palette` 是 CustomEvent 事件名、不是存储键。
- 本地存储面：全站 localStorage 键有且只有三个偏好键——`edt:favorites`（收藏）、`edt:recent`（最近使用）、`edt:theme`（主题），均由 useToolPrefs / useTheme 两个 composable 单点管理；sessionStorage 全站未用，`document.cookie` 全站零访问。工具的输入与输出不落任何存储。
- 运行时请求面：以 tools-config 生成全部 75 条路由逐页加载本地 dist，共记录 1,478 次请求——同源 1,399 次、`data:` 2 次、外部只有不蒜子统计 CDN 77 次（每页页脚计数脚本，与 R12dq/R12dt「运行时第三方来源只有不蒜子一家」口径互证）；全部请求均为 GET，无任何 POST/PUT 等带体请求。在 JSON 格式化工具里输入带唯一标记的示意密钥文本后，标记未出现在任何请求的 URL 或请求体里、未写入 localStorage、未设置任何 Cookie——用户数据确实只在浏览器内处理。唯一外部请求（不蒜子）只发生在页脚计数脚本、与工具输入无关，属既定统计分工，不是数据上传。
- 动态脚本面：全站 `createElement('script')` 只有两处——Footer 注入不蒜子计数脚本（唯一的外部 src），与路由守卫注入的两份内联 `application/ld+json`（JSON-LD 与面包屑，无 src、不发请求，与 R12dg/R12dy 口径互证）。
- 边界：本节为纯文档盘点，代码与构建产物零改动；静态审计脚本（逐项 PASS/FAIL、任一不一致即非零退出）与运行时扫描脚本（任一外部非白名单请求/非 GET/标记泄漏即失败）均为只读核对，结论以脚本全过为准，不凭肉眼抽查。至此 R12 九个维度（声明齐全 / 声明对实测 / 通道间互洽 / 时效同值 / 运行时全量冒烟 / 色值按角色同值 / 无障碍语义一致 / 逐页 SEO 元数据一致 / 隐私与纯本地运行一致）已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ea 收官盘点（2026-11-29，性能与懒加载一致性审计结论）

R12 小盘点续项：R12dr–R12dz 九轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致、逐页 SEO 元数据一致与隐私/纯本地运行一致，本轮换到第十个维度——看「首屏只付首屏的代价、工具代价只在用到时付」是否属实：72 个工具是否全部懒加载、首屏 JS/CSS 体积是否有界、最大的分块是否只在对应工具页按需加载、站内有无外部字体或阻塞型外部脚本。静态审计 17 项与运行时冒烟 11 项全部通过，确认已无可立项的真实缺口；后续新增工具时按下列口径自查即可，不应为凑改动而改这些已达标的分块。

- 懒加载结构：tools-config 中 72 个工具组件全部为动态 `import()`、无一静态引入；路由里 About 与 NotFound 同为懒加载，全站唯一急切加载的视图只有首页 Home。产物侧 JS 分块共 93 个、CSS 分块共 81 个，工具代码与样式均按页拆分。
- 首屏体积：主 bundle 81,195 B、vue-vendor 101,446 B、命令面板分块 5,405 B、主 CSS 30,262 B，首屏 JS+CSS 合计 218,308 B；index.html 无外部脚本 src、无外部字体/样式表链接（不蒜子为页脚挂载后动态注入、不阻塞首屏，与 R12dz 口径互证）。
- 按需加载实测：无头 Chrome 中首页只请求主 bundle、vue-vendor 与 CommandPalette 三个 JS 分块、无任何工具分块；进 JSON 格式化页才加载其 JsonFormatter 分块及共享编辑器分块、且不加载二维码解码分块；全站最大分块 QrcodeDecoder（145,572 B，含 jsQR）只在进二维码解码页时才随 browser 共享分块一同加载——重型依赖没有摊进首屏或其他工具页。
- 边界：本节为纯文档盘点，代码与构建产物零改动；审计与冒烟脚本均为只读核对（任一断言失败即非零退出），结论以脚本全过为准，不凭肉眼抽查。冒烟初版曾把 CommandPalette 误判为工具分块——它是全站命令面板的共享 UI 分块（5,405 B、首页本就提供 Ctrl+K 入口），按类别界定收紧后全过、非产品缺口，已留痕。至此 R12 十个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12eb 收官盘点（2026-11-29，语言与编码一致性审计结论）

R12 小盘点续项：R12dr–R12ea 十轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致、逐页 SEO 元数据一致、隐私/纯本地运行一致与性能/懒加载一致，本轮换到第十一个维度——看「全站语言与字符编码声明是否处处同值、且与文件实际编码对得上」。静态审计 20 项全过，并顺手修掉一处真实不一致：`src/views/tools/text/UrlEncoder.vue` 文件头带 UTF-8 BOM（EF BB BF），是全仓 184 个文本源文件里唯一带 BOM 的一份，本轮移除其 3 字节 BOM 与全仓对齐；构建产物与改前逐字一致（同哈希主 bundle、总体积不变），证明 BOM 本就被编译器剥离、移除零行为变化。

- 语言声明同值：站点语言在九个通道同为 zh-CN——html lang、JSON-LD inLanguage、Manifest lang、OpenSearch Language、sitemap hreflang（74 条 zh-CN + 74 条 x-default）、humans.txt Language、security.txt Preferred-Languages 与 index.html hreflang（zh-CN + x-default）；og:locale 的 zh_CN 是 Open Graph 规范要求的下划线形式、与 zh-CN 同值异写；Manifest dir=ltr 与中文从左到右的书写方向一致。
- 编码声明同值：index.html 的 charset=UTF-8 位于文件前 1024 字节内（规范要求范围内）；sitemap.xml 与 opensearch.xml 的 XML 声明均为 encoding="UTF-8"，OpenSearch 另有 InputEncoding/OutputEncoding 双 UTF-8；browserconfig.xml 写小写 utf-8，按 XML 规范编码名不区分大小写、属同值。
- 实际编码对实测：src 与 public 下 184 个文本源文件全部可被严格 UTF-8 解码、无一处常见乱码模式（如 Ã 开头与 ï¿½ 序列）；U+FFFD 字面量只出现在 6 个文件的说明文案里（讲的正是「非法字节会被替换成 �」这件事本身，属有意字面量、非乱码）；BOM 除本轮修掉的 UrlEncoder.vue 外全仓为零。
- 边界：除 UrlEncoder.vue 的 BOM 移除（3 字节、产物零变化）外，本节为纯文档盘点；审计脚本为只读核对（任一不一致即非零退出），结论以脚本 20/20 为准，不凭肉眼抽查。至此 R12 十一个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ec 收官盘点（2026-11-29，依赖与构建配置一致性审计结论）

R12 小盘点续项：R12dr–R12eb 十一轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致、逐页 SEO 元数据一致、隐私/纯本地运行一致、性能/懒加载一致与语言/编码一致，本轮换到第十二个维度——看「依赖清单与构建配置是否与代码实际用法逐项对得上」：声明的每个依赖是否真被引用、代码引用的每个外部包是否都已声明、锁文件与清单是否同值、构建配置里的每项设置是否真在生效。静态审计 32 项中 28 项直接通过，唯一真实缺口是路径别名：`vite.config.js` 定义了 5 个别名，实际只有 `@` 被全仓使用（626 处），`@components`、`@views`、`@assets`、`@composables` 四个别名自定义以来零引用（源码一律走 `@/...` 或相对路径），属误导后续维护者的死配置，本轮移除这 4 行、只留 `@`。

- 依赖对用法：运行时依赖恰为 jsqr、qrcode、vue、vue-router 四个，且每个都确实在 src 中被 import（vue/vue-router 全站、qrcode 在二维码生成/解码、jsqr 在二维码解码）；src 中出现的裸导入只有这四个包，无任何未声明的外部引用；开发依赖恰为 @vitejs/plugin-vue、terser、vite 三个，分别由 vite.config 的插件导入、`minify: 'terser'`（含 drop_console/drop_debugger）与 dev/build/preview 三条脚本实际使用，无闲置开发依赖。
- 锁文件对清单：package-lock.json（lockfileVersion 3）根节点的 dependencies/devDependencies 与 package.json 逐字相等，七个依赖的锁定版本均在场（vue 3.5.25、vue-router 4.6.3、qrcode 1.5.4、jsqr 1.4.0、vite 5.4.21、@vitejs/plugin-vue 5.2.4、terser 5.44.1，均满足清单的 ^ 范围）；仓库只有 package-lock.json 一份锁文件，无 yarn.lock/pnpm-lock.yaml 并存。
- 构建配置对接线：manualChunks 的 vue-vendor 分块（vue + vue-router）与 optimizeDeps.include 逐字一致；define 注入的 __APP_VERSION__（取 package.json 的 version=1.0.0）与 __APP_ENV__ 均被 src/config/version.js 实际消费，README 技术栈与 humans.txt 的 Technology 与运行时依赖 + Vite 的口径逐字一致（R12dm 结论复核无回归）。
- 边界：别名移除是行为等价改动——被删的四个别名无任何引用，构建产物须与改前基线逐字一致（同哈希主 bundle、总体积不变）才算成立，验收以构建与冒烟结果为准（见台账）；审计脚本为只读核对（任一不一致即非零退出），改后须 32/32 全过。至此 R12 十二个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。将来新增依赖或别名时，按本节口径同步复核：声明必被引用、引用必已声明、锁文件必同值。

## R12ed 落地（2026-11-29，补 .editorconfig 编辑器一致性声明）

R12 小盘点续项：R12dr–R12ec 十二轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致、逐页 SEO 元数据一致、隐私/纯本地运行一致、性能/懒加载一致、语言/编码一致与依赖/构建配置一致，本轮换到第十三个维度——看「仓库的编辑风格有没有成文声明、且与文件实际风格对得上」。审计实测：全仓被跟踪文本文件零 Tab、零 CRLF、dist 与 node_modules 均未入库且 .gitignore 已覆盖，实际风格统一为 UTF-8 / LF / 2 空格缩进；唯独没有任何成文声明——仓库无 .editorconfig（亦无 Prettier/ESLint 配置），换编辑器或新协作者只能靠猜，默认设置（Tab、 CRLF、4 空格）一保存就会制造整文件噪音 diff。

- 处理：新增根 `.editorconfig`（382 B）：`root = true`，全局声明 charset=utf-8、end_of_line=lf、indent_style=space、indent_size=2、insert_final_newline=true、trim_trailing_whitespace=true，取值与上述实测风格逐项一致；Markdown 单独豁免 trim_trailing_whitespace（行尾双空格是换行语法）。不引入格式化工具、不批量重排存量文件（存量个别文件缺末尾换行/带行尾空格属历史遗留，本轮不制造噪音 diff，后续编辑触及时由 EditorConfig 自然收敛）。
- 边界：.editorconfig 是仓库协作配置、不在 public/ 下、不入构建产物，构建产物须与改前基线逐字一致才算成立；不改任何运行时行为。将来若引入 Prettier/ESLint，须与本文件取值一并同步复核。
- 等价证据：审计脚本改前 4/5（仅 .editorconfig 缺失一项 FAIL）、改后须全过；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 十三个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ee 落地（2026-11-29，补 .gitattributes 版本控制一致性声明）

R12 小盘点续项：R12dr–R12ed 十三轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致、逐页 SEO 元数据一致、隐私/纯本地运行一致、性能/懒加载一致、语言/编码一致、依赖/构建配置一致与编辑器一致性声明，本轮换到第十四个维度——看「版本控制层面的行尾与二进制判定有没有成文声明、且与文件实际状态对得上」。审计实测：被跟踪的 209 个文件里 197 个文本文件全部为 LF、零 CRLF，12 个二进制文件（PNG 9、JPG 2、ICO 1）；R12ed 已用 .editorconfig 约束编辑器侧，但仓库无 .gitattributes，Git 侧的行尾归一化与二进制判定全靠各客户端的 core.autocrlf 设置与内容启发式猜测——Windows 客户端在 autocrlf=true 时检出即把文本转 CRLF、一提交又转回 LF，往返噪音与误判风险都在。

- 处理：新增根 `.gitattributes`（272 B）：`* text=auto eol=lf` 全局声明文本归一化为 LF（入库与检出口径一致、与 .editorconfig 的 end_of_line=lf 互证），`*.png`、`*.jpg`、`*.jpeg`、`*.ico` 四行显式声明 binary、不再靠启发式判定。`git add --renormalize` 对存量文件零改动，证明声明与实际状态逐项一致、不制造噪音 diff。
- 边界：.gitattributes 是仓库协作配置、不在 public/ 下、不入构建产物，构建产物须与改前基线逐字一致才算成立；不改任何运行时行为。将来新增二进制格式（如字体、音视频）时须同步在此声明 binary。
- 等价证据：审计脚本改前 3/4（仅 .gitattributes 缺失一项 FAIL）、改后须全过且 `git check-attr` 实测属性真被 Git 应用；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 十四个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ef 落地（2026-11-29，修正 Node 运行时版本声明一致性）

R12 小盘点续项：R12dr–R12ee 十四轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致、逐页 SEO 元数据一致、隐私/纯本地运行一致、性能/懒加载一致、语言/编码一致、依赖/构建配置一致、编辑器一致性声明与版本控制一致性声明，本轮换到第十五个维度——看「运行时的版本要求有没有成文声明、且各处同值」。审计实测发现一处真实错误：README「环境要求」写 Node.js >= 16.0.0，但构建工具链 Vite 5.4 与 @vitejs/plugin-vue 5.2 的 engines 均为 `^18.0.0 || >=20.0.0`，Node 16 根本无法构建，照 README 准备环境必然失败；同时 package.json 无 engines 字段、仓库无 .nvmrc，版本要求只藏在 node_modules 的依赖声明里，npm/nvm 等工具无从校验或自动切换。

- 处理：package.json 补 `engines`（node 与工具链 engines 逐字同值 `^18.0.0 || >=20.0.0`，npm `>=7.0.0` 与 README 既有口径及 lockfileVersion 3 的要求一致，npm 安装时会对不满足的 Node 版本给出明确警告）；新增根 `.nvmrc`（内容 `20`，即 engines 范围内推荐的 LTS 线，nvm 用户可直接 `nvm use`）；README 环境要求把 Node 一行改成与 engines 逐字同值并注明推荐 20 LTS 与 .nvmrc。不收紧到本机实测的 Node 24——那会无故排除 engines 允许的 18/20 用户；也不放宽 README 去迁就旧写法——事实以工具链为准。
- 边界：engines/.nvmrc/README 均为仓库元数据、不入构建产物，构建产物须与改前基线逐字一致才算成立；不改任何运行时行为。将来升级 Vite 大版本时，须按本节口径同步复核三处：工具链 engines、package.json engines 与 README 环境要求须逐字同值，.nvmrc 须落在 engines 范围内。
- 等价证据：审计脚本改前 4/10（engines/.nvmrc 缺失与 README 旧值共六项 FAIL）、改后须 12/12 全过；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 十五个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12eg 落地（2026-11-29，补 .gitignore 环境文件与系统文件忽略一致性）

R12 小盘点续项：R12dr–R12ef 十五轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致、逐页 SEO 元数据一致、隐私/纯本地运行一致、性能/懒加载一致、语言/编码一致、依赖/构建配置一致、编辑器一致性声明、版本控制一致性声明与运行时版本声明一致，本轮换到第十六个维度——看「仓库忽略规则有没有覆盖不该入库的文件」。审计实测（`git check-ignore` 逐项探针）：node_modules、dist、.DS_Store 与 .env.local（靠 `*.local` 兜住）已被忽略，但 `.env`、`.env.production`、`.env.test`、`.env.development` 四类环境文件全部未被忽略——本项目构建靠 VITE_* 环境变量区分环境，环境文件一旦被误提交，里面的任何密钥都会进公开仓历史、删文件也删不掉；同时 Windows 的 Thumbs.db 与 Desktop.ini 未被忽略（.DS_Store 已覆盖 macOS、Windows 侧缺位），Windows 贡献者会带出系统文件噪音。

- 处理：.gitignore 补环境文件段（`.env` + `.env.*`，并以 `!.env.example` 明确保留无密钥的示例模板可入库）与 Windows 系统文件两行（Thumbs.db、Desktop.ini）；其余既有规则不动。
- 边界：.gitignore 是仓库协作配置、不在 public/ 下、不入构建产物，构建产物须与改前基线逐字一致才算成立；不改任何运行时行为。已被跟踪的文件不受 .gitignore 影响，本仓当前无被跟踪的环境文件、无需额外处理；将来若真有环境文件已被跟踪，须先 `git rm --cached` 再谈忽略。
- 等价证据：审计脚本改前 6/12（四类环境文件与两个 Windows 系统文件共六项 FAIL）、改后须 12/12 全过且 `.env.example` 与 `.vscode/extensions.json` 仍可入库；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 十六个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12eh 落地（2026-11-29，补 .env.example 环境变量示例模板）

R12 小盘点续项：R12dr–R12eg 十六轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致、逐页 SEO 元数据一致、隐私/纯本地运行一致、性能/懒加载一致、语言/编码一致、依赖/构建配置一致、编辑器一致性声明、版本控制一致性声明、运行时版本声明一致与忽略规则一致，本轮换到第十七个维度——看「构建用到的环境变量有没有可入库的示例模板」。审计实测：全仓构建实际读取的环境变量有且只有一个 `VITE_APP_ENV`（vite.config.js 读取、未设置时为 dev，取值 prod/test/dev 决定版本徽标后缀，DESIGN.md 已成文）；R12eg 已在 .gitignore 里以 `!.env.example` 为示例模板预留了可入库例外，但仓库里根本没有 `.env.example`——新协作者只能去 DESIGN.md 里找变量名与取值，没有可直接复制的模板。

- 处理：新增根 `.env.example`（496 B）：注释写明复制为 .env 后使用、.env 已被忽略不要提交真实文件、三个取值的徽标口径与「Vite 不加载本模板、不含任何密钥」，正文只有一行 `VITE_APP_ENV=dev`（默认值与代码未设置时的 dev 口径一致）。不声明任何代码未用到的变量，不放任何密钥类占位。
- 边界：.env.example 是仓库协作模板、不在 public/ 下、不入构建产物，且 Vite 只加载 .env / .env.local / .env.[mode] 等文件、不会加载 .env.example，构建产物须与改前基线逐字一致才算成立；不改任何运行时行为。将来新增构建环境变量时，须同步在本模板补一行并在 DESIGN.md 写明取值口径。
- 等价证据：审计脚本改前 7/12（.env.example 缺失驱动五项 FAIL）、改后须 12/12 全过；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 十七个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ei 落地（2026-11-29，README 项目结构补齐 config/utils/docs）

R12 小盘点续项：R12dr–R12eh 十七轮看的分别是声明齐全、声明对实测、通道间互洽、时效同值、运行时全量冒烟、色值按角色同值、无障碍语义一致、逐页 SEO 元数据一致、隐私/纯本地运行一致、性能/懒加载一致、语言/编码一致、依赖/构建配置一致、编辑器一致性声明、版本控制一致性声明、运行时版本声明一致、忽略规则一致与环境变量示例模板，本轮换到第十八个维度——看「README 的项目结构树与仓库实际目录对不对得上」。审计实测：`src/` 下实际有 8 个子目录，README 结构树只列了 6 个，缺 `src/config/`（构建期版本配置，DESIGN.md 已成文记载这一层）与 `src/utils/`（70 余个文件的工具核心纯函数层，是全仓最大的逻辑层）；顶层实际有的 `docs/`（需求/设计/优化台账三份文档）也不在树里。照这棵树找代码的人会找不到版本配置在哪、以为工具逻辑都写在页面组件里。早年一轮盘点曾称项目结构「核对无误」，实际漏了这三处，本轮纠正。

- 处理：README 项目结构树补三行——`docs/`（项目文档（需求 / 设计 / 优化台账））、`src/config/`（构建期静态配置（版本信息））、`src/utils/`（工具核心逻辑（纯函数）），注释口径与 DESIGN.md 对这两层的描述一致；文件 4,093→4,316 B，其余章节一字未改，树里既有条目经审计无一指向不存在的目录（无幻影条目）。
- 边界：README 是仓库文档、不入构建产物，构建产物须与改前基线逐字一致才算成立；不改任何运行时行为。将来新增或删除顶层/`src/` 子目录时，须同步复核本树（已在本节留痕）。
- 等价证据：审计脚本改前 13/16（config/utils/docs 三项 FAIL）、改后 16/16 全过；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 十八个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ej 落地（2026-11-29，DESIGN.md 技术栈补齐 jsqr 依赖）

R12 小盘点续项：R12dr–R12ei 十八轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板与 README 结构，本轮换到第十九个维度——看「设计文档里的技术栈清单与实际依赖对不对得上」。审计实测：`package.json` 的运行时依赖恰为四个（vue、vue-router、qrcode、jsqr），README 技术栈与 humans.txt Technology 均已列全（R12r/R12dm 先后同步），唯独 DESIGN.md 第 1 节「依赖保持精简」只列 `vue`、`vue-router`、`qrcode` 三个、漏了 `jsqr`——而 jsqr 正是二维码解码工具（QrcodeDecoder.vue `import jsQR from 'jsqr'`）的解码库、且是全站最大懒加载分块的来源。照 DESIGN.md 评估依赖面的人会以为本站没有二维码解码库、甚至可能在「精简依赖」时误删它。与 R12dm 给 humans.txt 补同一事实同族，这次缺的是设计文档通道里的完整清单本身。

- 处理：DESIGN.md 该行在 `qrcode` 后补 `jsqr` 一项（写法与 package.json 依赖名逐字一致），文件仅此一处改动；其余章节一字未改。
- 边界：DESIGN.md 是仓库文档、不入构建产物，构建产物须与改前基线逐字一致才算成立；不改任何运行时行为。将来新增或移除运行时依赖时，须同步复核本行与 README/humans.txt 两处技术栈清单（已在本节留痕）。
- 等价证据：审计脚本改前 5/6（仅依赖清单一项 FAIL）、改后须 6/6 全过；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 十九个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ek 落地（2026-11-29，VS Code 推荐补齐 EditorConfig 扩展）

R12 小盘点续项：R12dr–R12ej 十九轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构与 DESIGN 技术栈，本轮换到第二十个维度——看「仓库唯一的工作区编辑器推荐与仓库已落地的编辑器配置对不对得上」。审计实测：`.vscode/extensions.json` 是仓库唯一的工作区推荐（`.gitignore` 专门以 `!.vscode/extensions.json` 放行入库），此前只推荐 `Vue.volar` 一项；但 R12ed 已落地根 `.editorconfig` 作为全仓编辑风格声明，而 VS Code 本体并不原生读取 `.editorconfig`，须装 EditorConfig 扩展才会生效——只照工作区推荐装扩展的协作者，编辑风格声明对他等于不存在，保存时仍可能带出 Tab/CRLF/缩进噪音 diff。

- 处理：`.vscode/extensions.json` 的 recommendations 在 `Vue.volar` 后补 `EditorConfig.EditorConfig` 一项（扩展 ID 与 VS Code 市场发布者.名称逐字一致），文件 39→68 B；既有 Volar 推荐保留、无其他 VS Code 设置文件新增。
- 边界：extensions.json 是仓库协作配置、不在 public/ 下、不入构建产物，构建产物须与改前基线逐字一致才算成立；不改任何运行时行为。将来新增其他编辑器配置（如 Prettier/ESLint 配置文件）时，须同步复核本推荐清单（已在本节留痕）。
- 等价证据：审计脚本改前 7/8（仅 EditorConfig 推荐一项 FAIL）、改后须 8/8 全过；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 二十个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12el 落地（2026-11-29，package.json 补齐 npm 描述性元数据）

R12 小盘点续项：R12dr–R12ek 二十轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈与工作区推荐，本轮换到第二十一个维度——看「`package.json` 的描述性元数据与本站已公开声明的事实对不对得上」。审计实测：`package.json` 此前只有 name/private/version/license/engines/type/scripts 与依赖清单，没有 description、author、homepage、repository、bugs、keywords 六项标准 npm 元数据——但这六项事实全都早已在其他公开通道里声明且口径一致：站点描述在 index.html 的 meta description、作者 morijiu 在 README 作者节与 LICENSE 版权行、正式地址在 canonical 与 README 在线地址、仓库与 Issue 地址在页脚与各处 GitHub 链接、关键词在 meta keywords（12 词）。唯独 npm/工具链读取的这份清单本身缺位：包管理与仓库工具从 package.json 读不到项目是什么、作者是谁、主页与仓库在哪。

- 处理：`package.json` 补六项，取值全部逐字取自上述既有公开通道、不新造任何信息——description 与 meta description 逐字一致；author 为 `morijiu`（与 README 作者节、LICENSE 版权行同值）；homepage 为 `https://tools.morijiu.cn/`（与 canonical 逐字一致）；repository 为 git 类型、url 按 npm 惯例写 `git+https://github.com/MoRijiu/easy-dev-tools.git`；bugs url 与页脚「问题反馈」链接逐字一致（`…/issues`）；keywords 为 meta keywords 按逗号拆分的 12 词、顺序不变。文件 514→1,301 B；既有字段一字未改、依赖清单未动。
- 边界：六项均为描述性元数据、不入构建产物——`vite.config.js` 从 package.json 只消费 `pkg.version` 一项（审计已核），`package-lock.json` 根节点也只镜像 name/version 与依赖清单（license/engines 同样不在锁根节点，先例一致），补描述字段不产生锁文件漂移；构建产物须与改前基线逐字一致才算成立，不改任何运行时行为。将来站点描述、关键词、仓库地址或作者口径变更时，须同步复核本六项（已在本节留痕）。
- 等价证据：审计脚本改前 4/12（六项缺失驱动八项 FAIL）、改后须 12/12 全过；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 二十一个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12em 落地（2026-11-29，补 CONTRIBUTING.md 贡献指南）

R12 小盘点续项：R12dr–R12el 二十一轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐与 npm 元数据，本轮换到第二十二个维度——看「公开仓库的社区健康文件齐不齐、内容与仓库事实对不对得上」。审计实测：GitHub 社区健康文件里 README（>1 KB）、LICENSE（MIT、与 package.json 的 license 字段同值）、SECURITY.md（联系邮箱与 security.txt 的 Contact 逐字一致）三件齐备，唯独缺 `CONTRIBUTING.md`——外部协作者想修 Bug 或加工具时，无处得知本仓的 Node 版本要求、四条 npm 脚本、纯前端/依赖精简口径与新增工具的注册路径，只能靠翻 DESIGN.md 与源码猜。`.github/ISSUE_TEMPLATE`、PR 模板与 CODE_OF_CONDUCT 同样缺失，但无任何仓库通道引用它们、GitHub 亦只作可选建议，本轮不立项、不硬造。

- 处理：新增根 `CONTRIBUTING.md`（2,573 B），内容全部取自既有成文事实、不新造规则——环境一节 Node engines 与 package.json 逐字同值并注明 `.nvmrc` 推荐 20、四条脚本与 scripts 字段逐项对应、`.env.example` 用法与 R12eh 口径一致；项目口径一节写明纯前端本地运行不上传、运行时依赖只四个（与 DESIGN.md「依赖保持精简」同值）、设计规范指向 docs/DESIGN.md；新增工具一节写明 tools-config.js 为唯一数据源、核心逻辑放 src/utils 纯函数、页面放 src/views/tools 分组目录、静态文件须与配置同步；代码风格指向 `.editorconfig`；安全问题按 SECURITY.md 私下报告、不公开提 Issue；贡献以 MIT 授权。
- 边界：CONTRIBUTING.md 是仓库文档、不在 public/ 下、不入构建产物，构建产物须与改前基线逐字一致才算成立；不改任何运行时行为。将来 engines、脚本、依赖面或工具注册路径变更时，须同步复核本文件（已在本节留痕）。
- 等价证据：审计脚本改前 3/14（CONTRIBUTING 缺失驱动十一项 FAIL）、改后须 14/14 全过；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 二十二个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12en 落地（2026-11-29，补 GitHub Actions 构建 CI）

R12 小盘点续项：R12dr–R12em 二十二轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据与社区健康文件，本轮换到第二十三个维度——看「仓库成文的构建门槛有没有自动化校验兜底」。审计实测：`CONTRIBUTING.md` 明文要求「提交前确保 `npm run build` 构建通过」，本项目全部迭代也都以 PR 流程合入，但仓库 `.github/` 目录根本不存在、零自动化校验——构建是否通过全靠提交者手动自证，外部贡献者的 PR 或一时疏忽的改动可以带着构建失败直接合入 main，门槛只是纸面约定。

- 处理：新增 `.github/workflows/build.yml`（585 B）：`push` 到 main 与全部 `pull_request` 时在 `ubuntu-latest` 上跑一条 build 任务——`actions/checkout@v4` 检出、`actions/setup-node@v4` 以 `node-version-file: .nvmrc` 取 Node 版本（与 R12ef 的版本声明单点同源、不在工作流里再写死一份）并启用 npm 缓存、`npm ci` 按 `package-lock.json` 精确装依赖、`npm run build` 构建校验。顶层 `permissions` 只给 `contents: read`；同分支重复触发以 concurrency 取消在途旧跑。
- 边界：工作流只构建、不部署——不引用任何 secrets、不含任何部署/上传步骤，测试与生产环境的发布仍走既有人工流程；不在 public/ 下、不入构建产物，构建产物须与改前基线逐字一致才算成立，不改任何运行时行为。将来 Node 版本口径变更只改 `.nvmrc`（工作流自动跟随）；若新增测试脚本，须在本工作流补对应校验步（已在本节留痕）。
- 等价证据：审计脚本改前 5/15（工作流缺失驱动十项 FAIL）、改后须 15/15 全过；test 构建 exit=0 且产物与基线逐字一致；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror；本轮 PR 的 Actions 检查须真实跑通（验收结果见台账）；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 二十三个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12eo 落地（2026-11-29，存量文件末尾换行与 .editorconfig 声明对齐）

R12 小盘点续项：R12dr–R12en 二十三轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件与构建 CI，本轮换到第二十四个维度——看「R12ed 落地的 `.editorconfig` 里 `insert_final_newline = true` 这条声明，存量文件本身有没有照办」。审计实测：被跟踪的 202 个文本文件里有 9 个缺末尾换行（`public/favicon.svg`、`public/site.webmanifest`、`src/components/Danmaku.vue`、`Footer.vue`、`Header.vue`、`src/layouts/MainLayout.vue`、`src/router/index.js`、`src/views/About.vue`、`src/views/tools/text/JsonFormatter.vue`）——R12ed 当时已留痕「存量个别文件缺末尾换行属历史遗留、触及时自然收敛」，但编辑器只对被打开编辑的文件生效，这 9 个文件若一直没人编辑就会一直与声明不一致，且缺换行会让 `cat`/拼接类工具与部分 diff 工具多出噪音提示。

- 处理：给上述 9 个文件各补一个末尾 LF（每文件恰 +1 字节、其余内容逐字未动，`git diff` 每文件只显示末行「No newline at end of file」标记消失）；不批量处理行尾空格（`trim_trailing_whitespace` 涉及 63 行、含模板属性与 CSS 续行，风险与噪音都更大，留待单独一轮按类别核对后再定，不在本轮范围）。
- 边界：补换行是行为等价改动——Vue/JS 编译器、SVG XML 解析与 Manifest JSON 解析均忽略文件末尾的单个 LF；实测构建产物总文件数不变、总字节仅 +2（`favicon.svg` 与 `site.webmanifest` 两份静态拷贝各 +1），其余每个分块字节数与改前基线逐字相同，内容差异只有两类连锁改名：被改 `.vue` 文件的 scoped 样式 id（`data-v-*`，由文件内容哈希生成）随之变化、且模板属性与 CSS 选择器同步同变，以及引用这些分块的哈希文件名在其他分块里同步更新——渲染效果不变，验收以冒烟结果为准（见台账）。不改任何运行时逻辑。
- 等价证据：审计脚本改前 2/3（仅末尾换行一项 FAIL、9 个文件点名）、改后 3/3 全过；test 构建 exit=0；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror；本轮 PR 的 Actions 检查须真实跑通；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 二十四个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ep 落地（2026-11-29，存量行尾空格与 .editorconfig 声明对齐）

R12 小盘点续项：R12dr–R12eo 二十四轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI 与末尾换行，本轮换到第二十五个维度——看「R12ed 落地的 `.editorconfig` 里 `trim_trailing_whitespace = true` 这条声明，存量文件本身有没有照办」，即 R12eo 明确留待单独一轮的那笔账。审计实测：被跟踪的 202 个文本文件里共有 63 行带行尾空格、分布在 14 个文件（`index.html`、`public/favicon.svg`、`src/App.vue`、`Danmaku.vue`、`Footer.vue`、`ToolExamples.vue`、`src/router/index.js`、`tools-config.js`、`About.vue`、`ColorConverter.vue`、`AesEncryption.vue`、`UuidGenerator.vue`、`JsonFormatter.vue`、`vite.config.js`）；编辑器只对被打开编辑的文件生效，这些存量行尾空格若一直没人触及就会一直与声明不一致，且会让后续 diff 平添噪音。

- 分类核对（动手前逐行看过 63 行的类别）：空行残留空格 41 行、注释行尾空格 2 行（`@Description:`）、CSS 渐变值续行尾空格 5 行（`Footer.vue` 的 `linear-gradient` 多行写法，逗号后换行、空格在值外）、Vue 模板标签/属性续行尾空格 15 行（属性间以换行分隔、空格在引号外）。无一行位于 JS 字符串/模板字面量、`<pre>` 或任何空格有语义的位置，裁剪全部行为等价。`.editorconfig` 对 `*.md` 明确豁免裁剪（Markdown 行尾双空格是换行语法），本轮 63 行无一在 Markdown 文件内，豁免口径未动。
- 处理：对上述 14 个文件逐行裁掉行尾空格/制表符，共 63 行、合计 −154 字节；其余内容逐字未动——已用脚本逐文件验证「原文件逐行 rstrip 后与新文件逐字相等」且 `git diff -w` 为零行，证明纯空白差异。
- 边界：裁剪是行为等价改动——HTML/Vue 模板属性间空白、CSS 值续行空白、JS 空行与注释尾空格均不参与语义；构建产物差异预期只有两类连锁：被改 `.vue` 文件的 scoped 样式 id（`data-v-*`，由文件内容哈希生成）随之变化且模板属性与 CSS 选择器同步同变、引用分块的哈希文件名同步更新，以及 `index.html`/`favicon.svg` 两份静态拷贝按裁剪量变小（验收结果见台账）。不改任何运行时逻辑。
- 等价证据：审计脚本改前 2/3（行尾空格一项 FAIL、63 行/14 文件点名）、改后须 3/3 全过；test 构建 exit=0；无头 Chrome 冒烟核对首页/工具页无回归、双视口无溢出、无 pageerror；本轮 PR 的 Actions 检查须真实跑通；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 二十五个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12eq 落地（2026-11-29，锁文件范围内补丁更新与声明范围对齐）

R12 小盘点续项：R12dr–R12ep 二十五轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行与行尾空格，本轮换到第二十六个维度——看「`package-lock.json` 实际锁定的版本有没有落在 `package.json` 已声明范围内的最新点上」。审计实测（`npm outdated`）：声明范围本身没有问题，但锁文件里有三项直接依赖落后于其 `^` 范围内的 wanted 版本——`vue` 锁定 3.5.25（范围 ^3.4.21 内 wanted 3.5.46）、`vue-router` 锁定 4.6.3（^4.2.5 内 wanted 4.6.5）、`terser` 锁定 5.44.1（^5.44.1 内 wanted 5.51.4）；`vite` 与 `@vitejs/plugin-vue` 的 wanted 与锁定一致，不在本轮范围。锁文件长期不更新等于声明范围白给：补丁修复（含 Vue 运行时/编译器的 3.5.x 累积修复）进不来，而 CI 的 `npm ci` 又是严格按锁文件装的，本地与 CI 都跑旧补丁。

- 处理：`npm update vue vue-router terser` 只更新锁文件（`package.json` 一字未改、声明范围不动），共 21 个包随之更新：三项直接依赖升至上述 wanted 版本，`@vue/*` 九个子包随 vue 同步 3.5.25→3.5.46，`@babel/parser` 等四包、`postcss`、`nanoid`、`csstype`、`entities`、`source-map-js` 等传递依赖按新版直接依赖的要求同步落在各自声明范围内；其余直接依赖（vite 5.4.21、@vitejs/plugin-vue 5.2.4、qrcode 1.5.4、jsqr 1.4.0）锁定版本经审计逐项未动。不做跨大版本升级（vite 8 / vue-router 5 / @vitejs/plugin-vue 6 均不在声明范围内，属另一决策，不在本轮）。
- 边界：本轮是本系列第一次有意让构建产物发生变化的一轮——vue/vue-router 是运行时代码、terser 是压缩器，产物字节与哈希必然与改前基线不同；等价性不靠逐字一致证明，改靠全量冒烟（首页/工具页/二维码生成与解码等关键路径 + 双视口无溢出 + 无 pageerror）与产物规模对比（文件数不变、无异常膨胀）证明行为无回归。将来复核口径：`npm outdated` 里 Current 与 Wanted 不一致的直接依赖应及时以同样方式收敛；Latest 超出声明范围的大版本只记录、不自动跟。
- 等价证据：审计脚本改前 6/9（三项锁定版本 FAIL）、改后须 9/9 全过；test 构建 exit=0；无头 Chrome 冒烟全过；本轮 PR 的 Actions 检查（`npm ci` + build）须真实跑通——它同时验证新锁文件可被干净环境精确复现；部署后线上文件数与字节须与本地一致（验收结果见台账）。至此 R12 二十六个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12er 收官盘点（2026-11-29，图片尺寸声明一致性审计结论）

R12 小盘点续项：R12dr–R12eq 二十六轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格与锁文件新鲜度，本轮换到第二十七个维度——看「全站各通道声明的图片尺寸，与图片文件二进制里的真实尺寸对不对得上」。尺寸声明写错不会让页面报错，只会让浏览器/PWA 安装提示/社交爬虫按错误尺寸预留或裁剪，是典型的静默不一致。审计脚本逐项解析 PNG 的 IHDR 与 ICO 的内嵌帧（脚本 edt-r12er-audit.py），9/9 全过：

- Manifest 三个 PNG 图标（192/512/maskable-512）声明 sizes 与实际逐项相等，SVG 图标条目声明 `sizes: "any"`（矢量无固定尺寸、口径正确）；两张 Manifest 截图（桌面 1280x720 / 移动 390x844）声明与实际相等。
- `index.html` 的 apple-touch-icon 链接声明 180x180 与实际相等；favicon.ico 链接声明 `16x16 32x32 48x48` 与 ICO 内嵌三帧集合逐项相等；`og:image:width/height`（1200/630）与 og-image.png 实际相等，twitter-image.png 实际同为 1200x630、两社交图跨通道一致（twitter 侧无宽高子标签属通行规范、维持 R12dr 结论不编造）。
- browserconfig 的 `square150x150logo` 指向文件实际恰为 150x150（与元素名、文件名三方同值）；`public/` 下全部 9 个 PNG 均可正常解析签名与 IHDR、无损坏文件。

结论：图片尺寸声明通道已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；将来新增或替换任何图片资源时，须同步核对 Manifest/link/OG 三处尺寸声明，以本轮审计脚本复跑为准。至此 R12 二十七个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12es 收官盘点（2026-11-29，工具清单跨通道一致性审计结论）

R12 小盘点续项：R12dr–R12er 二十七轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度与图片尺寸，本轮换到第二十八个维度——看「工具清单这份核心数据，在各个对外通道里报的数与列的项对不对得上」。工具数与清单被写进多处：站点地图给爬虫、llms.txt 给大模型、README 与需求文档给人、Manifest 快捷方式给 PWA；任一处漏加新工具或数字没跟上，就是静默的对外不一致（页面本身不会报错）。审计以 `src/router/tools-config.js` 为唯一权威源（审计脚本 edt-r12es-audit.mjs），13/13 全过：

- 权威源自洽：72 个工具、路径与 id 均唯一、每条路径与其分组前缀一致；五分组计数为文本处理 27 / 格式转换 27 / 生成器 9 / 加密解密 6 / 图片工具 3，与 `totalToolCount` 导出值相等。
- `public/sitemap.xml`：74 条 loc 恰为首页 + 关于 + 72 条工具路径的集合，无缺无多无重复（hreflang 标注的 href 与 loc 逐字相同已在 R12df 核过，本轮不重复）。
- `public/llms.txt`：74 条链接与同一集合逐项相等；声明总数 72 与权威源相等；72 条工具条目的名称与描述与配置逐字一致（该文件自称「链接与站点地图一致」，本轮实测属实）。
- `README.md`：声明总数 72、五分组小节的声明数与逐项条目数均与权威源分组计数相等，72 个工具名在 README 中逐字齐全；`docs/REQUIREMENTS.md`：声明总数 72、表格五分组条目数逐组相等（其工具名为带空格的展示写法、属该文档历来体例，本轮以计数对齐为准，不作逐字通道）。
- `public/site.webmanifest` 的 4 条 shortcuts 是权威源的真子集：url 均在册，对应工具的名称与描述逐字一致。

结论：工具清单跨通道已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；将来新增或下线任何工具时，须同步更新 sitemap、llms.txt、README 与 REQUIREMENTS 四处清单与计数，以本轮审计脚本复跑为准。至此 R12 二十八个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12et 收官盘点（2026-11-29，构建可重复性一致性审计结论）

R12 小盘点续项：R12dr–R12es 二十八轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸与工具清单，本轮换到第二十九个维度——看「同一份源码在同一环境里重复构建，产物是否逐字节完全相同」。构建不可重复会让哈希核对、缓存与问题定位全部失去基准：线上文件与本地构建对不上时，分不清是部署串了版本还是构建本身飘了。审计脚本（edt-r12et-audit.mjs）静态 5 项 + 两次构建逐文件比对 5 项，10/10 全过：

- 构建期注入面干净：`vite.config.js` 的 `define` 只注入 `__APP_VERSION__`（取自 package.json）与 `__APP_ENV__`（取自环境变量）两项，配置内无 `Date.now`/`new Date`/`Math.random` 等时序或随机来源；源码里的同类调用均为运行时逻辑（时间戳工具、随机数工具等），不进构建期。`sourcemap: false`，无路径与时序信息泄进产物；产物文件名模板均为内容哈希 `[name]-[hash]`；index.html 无 `%VITE_%` 环境占位符残留。
- 两次构建逐字一致：以 `VITE_APP_ENV=test` 在同一工作树连续构建两次（间隔约 20 秒、构建耗时分别为 19.74s 与 18.15s），两次产物均为 198 个文件、总计 2,181,142 B；逐文件比对 sha256 与 size 全一致、无一文件漂移，index.html 哈希同为 `0ff4cf7a…`，主 bundle 文件名同为 `js/index-CBubkMHE.js`，且与 R12es 基线逐字相同。

结论：构建可重复性已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；将来引入任何构建期时间戳、随机数、绝对路径注入或开启 sourcemap 时，须以本轮审计脚本复跑两次构建逐文件比对为准。至此 R12 二十九个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12eu 收官盘点（2026-11-29，结构化文件可解析性一致性审计结论）

R12 小盘点续项：R12dr–R12et 二十九轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸、工具清单与构建可重复性，本轮换到第三十个维度——看「全仓机器可读的结构化文件是否每一份都能被标准解析器解析、且根节点形态正确」。这类文件坏掉不会让页面报错，只会让对应的消费方静默失效：锁文件解析失败装不了依赖、Manifest 解析失败装不了 PWA、站点地图解析失败爬虫直接放弃、工作流解析失败 CI 不触发。此前各轮只逐份验过自己改动的那一个文件，从未把全仓结构化文件作为一类横扫。审计脚本（edt-r12eu-audit.py，以重复键即报错的严格口径解析 JSON）18/18 全过：

- JSON 五份独立文件（`package.json`、`package-lock.json`、`public/site.webmanifest`、`public/.well-known/gpc.json`、`.vscode/extensions.json`）全部可解析、无重复键、根均为对象且各自标志键在位；`index.html` 内嵌的 JSON-LD 同样可解析、无重复键、`@type` 为 WebApplication 且带 `@context`。
- XML 三份（`public/sitemap.xml`、`public/opensearch.xml`、`public/browserconfig.xml`）全部可解析、根元素与各自规范逐字相符（urlset / OpenSearchDescription / browserconfig）、均带 XML 声明。
- YAML 一份（`.github/workflows/build.yml`）可解析、build 任务含 4 个 steps；PyYAML 按 YAML 1.1 把裸 `on:` 读成布尔键 True 属解析器口径、GitHub Actions 按自身规范处理触发器，本轮实测留痕、不作缺陷。
- 构建产物侧同类文件（dist 的 Manifest、gpc.json 与三份 XML）拷贝后同样全部可解析，构建过程无损坏。

结论：结构化文件可解析性已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；将来新增或改动任何 JSON/XML/YAML 结构化文件时，须以本轮审计脚本复跑为准。至此 R12 三十个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ev 收官盘点（2026-11-29，引用完整性一致性审计结论）

R12 小盘点续项：R12dr–R12eu 三十轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸、工具清单、构建可重复性与结构化文件可解析性，本轮换到第三十一个维度——看「全仓各处写下的内部引用（路径、路由与懒加载导入），是不是每一个都能落到真实存在的文件或路由上」。引用写错不会让构建报错：静态文件路径错了是静默 404、快捷方式与站点地图指向不存在的路由是静默失效、懒加载导入对不上文件则要到运行时点开那个工具才炸。此前各轮只验过自己改动的那一处引用，从未把全仓引用作为一类横扫。审计脚本（edt-r12ev-audit.py）14/14 全过：

- 工具配置的 72 个懒加载 `import()` 路径逐一落到真实组件文件，且 `src/views/tools/` 下 72 个工具组件无一孤儿（每个都被配置引用、无写了却没注册的死组件）。
- `index.html` 的 7 条本地 `href`/`src`（图标、Manifest、browserconfig、humans、OpenSearch 等，`//` 开头的外部资源提示与 `/src/` 构建入口除外）逐一落到 `public/` 真实文件；内嵌 JSON-LD 的 15 条正式域名绝对地址逐一落到真实文件或真实路由（`#webapplication`/`#organization` 片段标识按根路径计）。
- Manifest 的图标与截图落到真实文件、4 条 shortcuts 的 url 均为在册路由且其图标文件在位、`start_url`/`scope` 均为根路由；browserconfig 的磁贴图、OpenSearch 的 3 条 Image 地址、robots 的 Sitemap 地址、security.txt 的 Canonical 自指地址均与实际文件/路径逐一对得上。
- `sitemap.xml` 的 74 条 loc 与 `llms.txt` 的 74 条链接逐一落到真实路由（与 R12es 的「清单集合相等」互补：那轮验的是各通道列的项彼此一致，本轮验的是这些项本身真实存在）。

结论：引用完整性已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；将来新增工具、静态文件或改动任何一处引用时，须以本轮审计脚本复跑为准。至此 R12 三十一个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ew 收官盘点（2026-11-29，HTML 注入与危险 API 一致性审计结论）

R12 小盘点续项：R12dr–R12ev 三十一轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸、工具清单、构建可重复性、结构化文件可解析性与引用完整性，本轮换到第三十二个维度——看「全站把用户输入变成 HTML 的通道，是不是每一处都先转义或先过白名单，有没有一处能被恶意载荷打穿」。这类缺口不会让页面报错，只会在粘贴不可信文本（别人发来的 Markdown、JSON、二维码内容）时静默执行对方的脚本；此前各轮只验过自己改动的那一处渲染，从未把注入面作为一类横扫。静态审计 16 项、载荷测试 23 项与运行时冒烟 16 项全部通过：

- 注入汇点全量：`src` 里 `v-html` 有且只有两处——Markdown 预览与 JSON 格式化高亮；`eval`、`new Function`、`document.write`、`innerHTML`/`outerHTML` 赋值、`insertAdjacentHTML`、`srcdoc` 全站为零。动态创建的 `<script>` 只有页脚不蒜子计数（固定 src、与 R12dz 口径互证）与路由 JSON-LD 注入两处，后者一律用 `textContent` 赋值、不经 HTML 解析。
- Markdown 通道：渲染器先对原文整体转义（`&`/`<`/`>`/`"`）再做行内规则，代码段与围栏代码块单独转义；链接协议白名单只有 http/https/mailto/tel，图片只有 http/https 与 `data:image/*;base64`（经 `<img>` 加载的 SVG 在浏览器中不执行脚本）。载荷实测：原始 `<script>`/`<img onerror>`、行内与围栏代码里的脚本均只以转义文本出现；`javascript:`（含大小写混合）、`vbscript:`、`data:text/html` 的链接与图片全部降级为纯文本、引号逃逸与实体编码协议均不能打穿 href；合法 https/mailto 链接保持完整且带 `rel="noopener noreferrer"`。
- JSON 高亮通道：高亮计算先转义 `&`/`<`/`>` 再包 `<span>`，span 的 class 只取 key/string/number/boolean/null 五个固定值、不含用户数据。运行时在格式化页输入含 `</code><script>` 与 `<img onerror>` 的 JSON 字符串，输出区无脚本/图片元素生成、载荷只以转义文本出现、未执行。
- 二维码链接通道：解码内容只有被分类为 http/https 网址（或 www 补 https）、mailto、tel、sms、geo 时才产生可点链接，`javascript:`/`data:`/`vbscript:`/`file:` 载荷一律不产生链接，MATMSG 拼出的链接恒以 `mailto:` 为前缀。全站模板与生成 HTML 里所有 `target="_blank"` 均带 `rel="noopener noreferrer"`。

结论：HTML 注入面已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；将来新增任何 `v-html`、富文本渲染或把解码内容变成链接的通道时，须以本轮审计与载荷脚本复跑为准——先转义或先过协议白名单，二者必居其一。至此 R12 三十二个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ex 收官盘点（2026-11-29，本地存储与敏感输入不落盘一致性审计结论）

R12 小盘点续项：R12dr–R12ew 三十二轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸、工具清单、构建可重复性、结构化文件可解析性、引用完整性与 HTML 注入，本轮换到第三十三个维度——看「本站在用户浏览器里到底存了什么、存的东西有没有越界」。本站卖点是纯本地运行、不上传服务器；但若某个工具把用户输入（尤其 AES 密钥、JWT 密钥、生成的密码）顺手写进持久存储，数据虽不出设备，却会在关页后长期留盘，与「用完即走」的预期不符。此前 R12dz 验的是网络侧不外传，从未把存储侧作为一类横扫。审计脚本（edt-r12ex-audit.py）16/16 全过：

- 存储面全量：全仓 `localStorage` 调用只出现在两个 composable（`useTheme` 与 `useToolPrefs`），声明的键恰为三个且均带 `edt:` 前缀——`edt:theme`（主题模式）、`edt:favorites`（收藏的工具 id 列表）、`edt:recent`（最近使用的工具 id 列表，上限 8 条）。存的全是工具 id 与主题枚举，没有任何一份用户输入内容。
- 其他持久化机制为零：`sessionStorage`、`document.cookie`、`indexedDB`、Cache Storage、Service Worker 注册、WebSQL 在 `src` 与 `index.html` 中均为零；运行时冒烟实测应用自身不写任何 Cookie。
- 读写全守卫：两个 composable 的每处读写都在 try/catch 内（隐私模式/禁用存储时静默降级）；收藏与最近的读取走 `JSON.parse` + `Array.isArray` 校验、渲染时再以工具表过滤未知 id，主题读取以 `MODES` 白名单校验；`index.html` 首屏防闪烁脚本读同一个 `edt:theme` 键、同样 try/catch 守卫且异常时回落亮色、只读不写，两处口径一致。运行时冒烟把三个键分别写坏（非法 JSON、数字冒充数组、非法主题值）后首页仍正常渲染、无 pageerror、主题回落到合法值。
- 敏感输入不落盘：`setItem` 只出现在上述两个 composable 的保存路径，72 个工具页（含 AES 加解密、JWT 生成/解码、密码生成、哈希计算）零存储调用；运行时在 AES 页输入探针字符串后，全部存储值中不含该字符串、键集合仍为声明三键的子集。

结论：本地存储面已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；将来新增任何持久化（新键、新存储机制、或给某个工具加「记住输入」）时，须以本轮审计脚本复跑为准——键必须带 `edt:` 前缀、读写必须 try/catch 守卫、读取必须校验形态，密钥与密码类输入默认不落盘。至此 R12 三十三个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ey 工具元数据完整性盘点（2026-11-29，13 个早期工具 SEO 描述补齐）

R12 小盘点续项：R12dr–R12ex 三十三轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸、工具清单、构建可重复性、结构化文件可解析性、引用完整性、HTML 注入与本地存储，本轮换到第三十四个维度——看「72 个工具在 tools-config 里登记的元数据（id/名称/路径/别名/SEO 三件套/懒加载组件），是不是每一项都齐全、唯一且彼此对得上」。审计脚本（edt-r12ey-audit.mjs）14 项断言中 12 项直接通过、1 项为审计口径误报、1 项为真实缺口：

- 齐全与唯一全过：5 个分组、72 个工具与 totalToolCount 三方一致；id、path、name、meta.title、meta.description 五个字段全唯一；每工具 id/name/nameEn/icon/卡片描述/path/component/aliases 与 meta 的 title/description/keywords 十项字段无一缺失、aliases 均非空、keywords 均 ≥3 个；全部 path 均与「/<分组 nameEn>/<工具 nameEn>」逐字吻合；72 条懒加载 import 路径逐一落到真实组件文件（首版审计按相邻行匹配误报 5 个早期工具组件缺失，改按全量 import 路径落盘核对后确认全在，与 R12ev 的引用完整性口径互证）。
- 长度口径一过一缺：meta.title 全部 ≤80 字符（实际 15–45）；meta.description 设 40–200 字符口径后，13 个工具越界——全部是最初的 15 个早期工具（Base64/URL 编解码/Markdown/时间戳/颜色/单位/二维码/密码/Lorem/哈希/AES/图片压缩/图片转换），描述只有 23–35 字符，只写了功能名加一句泛称；而其余 59 个工具均为 50–94 字符的完整口径（功能点列举 + 「纯本地运行不上传服务器」卖点）。早期工具的页面标题与功能早已过多轮增强，唯独这条 SEO 描述停留在首版文案。
- 修复：逐个核对 13 个工具的真实功能（读各工具页的选项与说明，如颜色转换实测支持 HEX/RGB/HSL/HSV/CMYK/HWB 六格式、单位转换实为八大类、哈希实为五算法含文件计算与期望值校验、AES 实为 128/192/256 与 CBC/GCM 等模式）后重写描述，统一到完整口径，全部落在 50–80 字符、保持全唯一；未核实的功能点不写入（如密码生成不宣称强度检测、图片压缩的体积对比经页面汇总行核实后才写）。重跑审计 14/14 全过，meta.description 全站最短由 23 升至 50 字符。
- 别名共享仅记录不立项：60 个别名被两个以上工具共享（如 json 被 7 个 JSON 相关工具共用），属搜索召回的设计取舍——searchTools 按多词 AND 与命中度排序、命令面板同口径，共享别名不构成错误归属，不作缺口处理。

结论：本轮为真实缺口修复（tools-config.js 13 条描述 + 本节入仓），其余元数据维度确认无缺口；将来新增工具时，meta.description 须按 40–200 字符完整口径登记（功能点以工具页实测为准、不预写未实现功能），并以本轮审计脚本复跑为准。至此 R12 三十四个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12ez 收官盘点（2026-11-29，外部链接与新窗口安全一致性审计结论）

R12 小盘点续项：R12dr–R12ey 三十四轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸、工具清单、构建可重复性、结构化文件可解析性、引用完整性、HTML 注入、本地存储与工具元数据，本轮换到第三十五个维度——看「全站打开外部页面的每一处通道，是不是都带齐新窗口安全与无障碍口径，有没有一处裸奔的外链」。`target="_blank"` 缺 `rel="noopener"` 时被打开的页面可经 `window.opener` 反向操纵本站标签页（反向标签页劫持），缺 `noreferrer` 还会把本站地址作为来源泄露给对方；这类缺口不会让页面报错，只会在用户点开不可信链接（尤其工具识别出的第三方链接）时静默生效。此前各轮只验过自己改动的那一处链接，从未把外链面作为一类横扫。审计脚本（edt-r12ez-audit.py）静态 11/11 全过，运行时冒烟另行实测：

- 新窗口链接全带防护：全仓静态模板里 `target="_blank"` 共 8 处（页脚 5 处：仓库/官网/问题反馈/作者主页/备案查询；About 页 2 处：仓库/作者主页；二维码解码页 1 处：识别结果里的链接——这是全站唯一由用户内容决定的外链，同样写死 `rel` 防护），每一处均为 `rel="noopener noreferrer"` 且带含「在新窗口打开」的 `aria-label`；Markdown 渲染生成的链接（`src/utils/markdown.js`）同样写死 `target="_blank" rel="noopener noreferrer"`，其无障碍名即链接文本本身、不另加 `aria-label`。应用代码零 `window.open` 调用（仅 Markdown 编辑器示例字符串中出现一处、不可执行为本站行为）。
- 协议与域名面干净：模板与生成代码中零 `javascript:`/`data:`/`vbscript:` 伪协议 href、零明文 `http://` 外链（全站外链均为 HTTPS）；协议相对地址仅 1 处——`index.html` 对不蒜子统计域名的 `dns-prefetch`（R12 既有资源提示、脚本本体在页脚动态注入且为全站唯一第三方来源，已在性能维度盘点在案）；`src` 与 `index.html` 出现的外部域名恰为已知清单：正式域名、GitHub、备案查询、不蒜子统计、schema.org 命名空间与示例数据里的 example.com/localhost，无清单外域名。
- 站内导航与图片口径一致：模板中零 `<a href="/…">` 绝对路径裸链接（站内跳转一律走路由组件，不整页刷新、不丢 SPA 状态；HTML 格式化工具示例数据里的 `/x` 是示例字符串、非渲染链接）；模板内 `<img>` 均带 `alt`（品牌 Logo 为装饰图、空 alt 且相邻有文字标识，工具图与赞赏码均为描述性 alt）。

结论：外部链接面已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；将来新增任何外链或新窗口打开方式时，须以本轮审计脚本复跑为准——`target="_blank"` 必须同时带 `noopener noreferrer` 与新窗口 `aria-label`（生成内容链接以链接文本为无障碍名），外链只用 HTTPS、新域名须先进本节清单口径复核。至此 R12 三十五个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12fa 收官盘点（2026-11-29，按钮 type 语义一致性审计结论）

R12 小盘点续项：R12dr–R12ez 三十五轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸、工具清单、构建可重复性、结构化文件可解析性、引用完整性、HTML 注入、本地存储、工具元数据与外部链接，本轮换到第三十六个维度——看「全站按钮的 `type` 语义有没有埋雷」：`<button>` 不写 `type` 时默认值为 `submit`，一旦某个按钮将来被包进 `<form>`、或页面引入表单，就会从普通点击悄悄变成提交（整页刷新、状态丢失），这类隐患不会在当下报错，只会在结构变化时静默发作。此前各轮只验过自己触及页面的按钮，从未把按钮类型面作为一类横扫。审计脚本（edt-r12fa-audit.py，多行标签感知）7/7 全过：

- 按钮全量：全仓共 448 个 `<button>`，其中 121 个显式写了 `type` 且取值全部为 `button`（零 `submit`、零 `reset`、零动态 `:type` 绑定），其余 327 个未写 `type`。
- 无表单上下文：全仓零 `<form>` 元素、零 `@submit`/`v-on:submit` 处理、零 `form=`/`formaction` 属性、零 `<input type="submit">`/`<input type="image">` 提交控件——未写 `type` 的按钮没有 form owner，按 HTML 规范其激活行为与普通按钮无异，不存在隐式提交通道；需要回车触发的流程共 8 处，均由输入框上的显式 `@keyup.enter`/`@keydown.enter` 处理器承接，不依赖表单隐式提交。运行时冒烟另行实测：首页与工具页渲染出的每个按钮 `form` 属性均为 `null`、点击不触发导航或刷新。

结论：按钮 type 面已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；不批量给 327 个按钮补 `type="button"`——在零表单现状下那是无行为差异的噪音改动。将来一旦引入任何 `<form>` 元素或提交流程，须以本轮审计脚本复跑为准：表单内的每个按钮必须显式声明 `type`，且提交按钮须是唯一且有意设置的 `type="submit"`。至此 R12 三十六个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12fb 收官盘点（2026-11-29，表单控件 type 语义一致性审计 + AES 密钥框补 autocomplete）

R12 小盘点续项：R12dr–R12fa 三十六轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸、工具清单、构建可重复性、结构化文件可解析性、引用完整性、HTML 注入、本地存储、工具元数据、外部链接与按钮 type，本轮换到第三十七个维度——看「全站表单控件的 `type` 语义与敏感输入口径有没有一处不一致」。审计脚本（edt-r12fb-audit.py，多行标签感知）改前 9/10，唯一 FAIL 为一处真实缺口：

- 控件全量：`src` 模板与 `index.html` 共 199 个 `<input>`（静态 type 195 个：text 46、checkbox 54、number 37、未写 type 默认 text 18、range 14、color 7、search 6、file 5、radio 4、date 3、datetime-local 1；动态 `:type` 4 个），取值全部为合法 HTML 输入类型，零 `submit`/`image`/`reset`/`button` 型输入（与 R12fa 的零表单口径互证）；另有 `<textarea>` 69 个（均无 type 属性）、`<select>` 56 个。`src/utils/markdown.js` 生成的任务列表 checkbox 是 Markdown 输出内容、非本站表单控件，不在口径内。
- 边界口径全过：14 个 `type="range"` 全部同时声明 `min` 与 `max`；5 个 `type="file"` 中 4 个图片类（二维码 Logo、图片压缩、图片转换、二维码解码）全部声明 `accept="image/*"`，哈希计算的 1 个不设 `accept` 属有意口径（任意文件都可计算哈希）。
- 真实缺口与修复：4 个动态 `:type` 全部是密码可见性切换（HMAC 密钥、JWT 签名密钥、密码强度检查、AES 密钥），其中前三者都带 `autocomplete="off"`（防浏览器把密钥/密码存入自动填充），唯独 AES 密钥框缺失。本轮给 AES 密钥框补 `autocomplete="off"` 一处，与其余三者对齐；这是属性补齐、不改任何逻辑，密钥的显隐切换与加解密行为不变。

结论：改后审计须 10/10 全过；将来新增任何密码/密钥类输入时，须以本轮审计脚本复跑为准——动态密码切换必须带 `autocomplete="off"`，range 必须带 min/max，图片类 file 必须带 accept。至此 R12 三十七个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## R12fc 收官盘点（2026-12-10，表单控件标签关联无障碍审计结论）

R12 小盘点续项：R12dr–R12fb 三十七轮先后看过声明齐全、声明对实测、通道间互洽、时效同值、运行时冒烟、色值、无障碍、SEO、隐私、性能、语言编码、依赖与构建配置、编辑器与版本控制声明、运行时版本、忽略规则、环境变量模板、README 结构、DESIGN 技术栈、工作区推荐、npm 元数据、社区健康文件、构建 CI、末尾换行、行尾空格、锁文件新鲜度、图片尺寸、工具清单、构建可重复性、结构化文件可解析性、引用完整性、HTML 注入、本地存储、工具元数据、外部链接、按钮 type 与控件 type，本轮换到第三十八个维度——看「全站每一个表单控件，是不是都有屏幕阅读器能读出的名字」。只有 placeholder 的控件在内容被填入后就失去一切提示，读屏用户更是无从知道自己在填什么；这类缺口不报错、不用读屏就发现不了。此前 R5 与各工具自审只验过局部页面的 aria，从未把标签关联作为一类横扫。审计脚本（edt-r12fc-audit.py，引号感知标签扫描——占位符文本里含原始 `<`/`>` 时不截断标签）全量结果：

- 控件全量：`src` 全部 `.vue` 模板共 324 个表单控件（`<input>`/`<select>`/`<textarea>`，与 R12fb 的 195+69+56 静态口径加动态与新增工具后互为印证），标签关联 324/324 全覆盖：246 个带 `aria-label`/`aria-labelledby`、75 个被 `<label>` 包裹、3 个以 `id` 被 `<label for>` 引用；零仅有 `title`、零无任何关联、零 `type="hidden"` 隐藏控件。
- 同轮抽查互证：`index.html` 的 `lang="zh-CN"` 与 hreflang 声明一致；模板内真实 `<img>` 均带 `alt`（R12ez 已立口径、本轮复核无新增裸图）；每个视图恰一个 `<h1>`（Markdown 编辑器源码中的第二处 `<h1>` 位于示例数据字符串内、非渲染标题）。
- 运行时冒烟另行实测：按 sitemap 全部路由逐页渲染，统计渲染出的每个控件是否具备可访问名（原生 `labels` 关联或 aria 标注），并复核每页 `<h1>` 唯一与双视口无溢出。

结论：表单控件标签关联面已无可立项的真实缺口，本轮为纯文档盘点（仅本节入仓），代码与产物零改动；将来新增任何表单控件时，须以本轮审计脚本复跑为准——每个控件必须有 `aria-label`、`<label>` 包裹或 `for` 引用三者之一，不得只留 placeholder。至此 R12 三十八个维度已全收官，新功能继续暂停，下一方向待 morijiu 拍板；后续轮次继续先小盘点再定台阶、不硬造改动。

## 新功能（2026-12-10，语言代码对照工具上线，工具数 72 → 73）

morijiu 点名新增「语言代码对照」：做 i18n / locale 配置时最常翻的就是 ISO 639 代码表，本工具把 ISO 639-1 二字母全表 182 条与对应的 ISO 639-2/T（=639-3）三字母代码一次并列，21 条书目代码（639-2/B，如德语 ger、中文 chi）单独以「/ xxx(B)」标注并给出说明，避免在老系统代码与现行代码之间踩坑。

- 数据与逻辑：`src/utils/languageCodes.js`——182 条静态数据（代码、中文名、英文名、母语名、地区、常用标记、备注/关键词），搜索按「代码精确 > 代码前缀 > 中英名包含 > 母语名前缀/关键词词首」分级排序；母语名只做前缀匹配，避免 zho 误命中 Brezhoneg（布列塔尼语母语名）这类子串噪声。全角输入自动转半角。
- 页面：`src/views/tools/text/LanguageCodes.vue` 沿用常用端口查询的版式（搜索 + 地区 chips + 精确命中信息卡 + 条目卡一键复制），地区分亚洲/欧洲/非洲/美洲/大洋洲/人工古典六组，另有「常用」组 37 条；输入纯代码时顶部出对照卡。FAQ 覆盖 639-1/2/3 区别、B/T 之争、BCP 47、粤语为何不在表内、iw/in/ji 旧代码与 mo 废止。
- 通道同步：tools-config 注册（文本处理组，/text/language-codes）、sitemap、llms.txt、README 与 index.html JSON-LD 的工具计数 72 → 73 四处同改，首页计数为配置动态生成自动跟随。
- 验收：test 构建 exit=0；新页冒烟 10/10（182 行全表、zho 精确卡含 chi(B)、德语搜索 de 居首、常用筛选 37、首页显示 73、360px 无溢出、零 pageerror）；R12fc 全站冒烟 9/9 无回归。
