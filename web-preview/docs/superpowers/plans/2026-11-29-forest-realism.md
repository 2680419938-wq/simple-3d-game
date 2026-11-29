# Forest Realism Enhancement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将现有森林升级为低灰雾、真实 PBR 地表/树皮/岩石、轻风植被和可切换接触阴影的写实场景，不改变玩法。

**Architecture:** 保留 `forest.js` / `forestDetail.js` 的场景与碰撞结构；新增独立 PBR 加载/配置模块和植被材质模块，通过现有工厂注入。后处理仍在 `postfx.js` 内组合 GTAO → Bloom → Output，避免改 `main.js` 的渲染循环结构。

**Tech Stack:** three.js 0.187.0、Vite 8.3.7、Node `node:test`、Edge CDP、Poly Haven CC0 2K WebP/HDR。

**Spec:** `docs/superpowers/specs/2026-11-29-forest-realism-design.md`

## Global Constraints
- 不改玩法、数值、AI、可行走区域、树干碰撞和 HUD；不改主角 GLB。
- 不新增运行时 npm 依赖；本地素材只用上述 CC0 来源，材质保持 2K，HDR 为 1K。
- 保留既有 `http://127.0.0.1:5199/`，浏览器验收不得强制 SwiftShader。
- 每个新函数先写失败测试并确认 RED，再写最小实现；最终运行完整 `node --test test/*.mjs` 与 `npm run build`。
- 最终删除一次性脚本、profile、原始下载和调试图，只保留最终 WebP/HDR、授权清单及前后预览。

## Review Focus
- 材质请求失败或图片解码失败：单套回退，不阻止游戏就绪；由 Task 2 注入失败测试和浏览器网络检查覆盖。
- 同一贴图在 120m 主地面与 GLB 地面使用不同 repeat：克隆贴图，禁止串改；由 Task 2 隔离测试覆盖。
- GTAO 把 VFX/光柱深度误算进 AO：AO 只读取 layer 0，特效仍可发光；由 Task 4 配置测试和技能截图覆盖。
- `?ao=0`、`?flat=1` 对照路径不得失效：由 Task 4 单元测试和两种 URL 验收覆盖。
- 新增植被不得挡住树干碰撞或大幅增加 draw calls：沿用 InstancedMesh 和固定种子；由 Task 3 计数/确定性测试覆盖。

---

### Task 1: 同机位基准与光影校正

**Files:**
- Create: `test/scene.mjs`
- Modify: `src/forest.js:8-66`、`src/postfx.js:8-29`、`src/main.js:19-28,53-57,220-229`
- Create: `D:\ai\建模\_shots\scene-before.png`
- Create: `public/materials/forest_slope_1k.hdr`

**Interfaces:**
- Produces: `setupForestLook(scene, renderer)` 初始基准为 exposure 0.86、fog density 0.014、sun 2.10、hemi 0.35。
- Produces: `BLOOM_DEFAULTS = { strength: 0.32, radius: 0.38, threshold: 1.05 }`。

- [ ] 用既有 5199 页面和固定 `?still=1&sun=0&foes=0&nolock=1&mute=1` 拍默认异形 1280×720 基准，记录 120 帧 rAF 帧间隔、`postfx.info` 和网络/控制台。
- [ ] 在 `test/scene.mjs` 写失败测试，实例化真实 `THREE.Scene` 调用 `setupForestLook`，断言上述新基准及导出 `BLOOM_DEFAULTS`。
- [ ] 运行 `node --test test/scene.mjs`，确认因旧值 0.94/0.025/2.35/0.55 和缺少导出而失败。
- [ ] 下载已核实的 `forest_slope_1k.hdr` 到本地；实现光照/Bloom 最小修改，以 RGBELoader 加载 `/materials/forest_slope_1k.hdr` 替换森林的 RoomEnvironment，environmentIntensity 初始 0.42，加载失败保留 RoomEnvironment，arena 始终不变。
- [ ] 重跑测试和默认页面，确认 GREEN；保存调试对照，依据角色可读性微调并记录最终值。
- [ ] 提交 `feat: establish realistic forest lighting baseline`。

### Task 2: 本地 CC0 PBR 材质

**Files:**
- Create: `src/pbr.js`、`test/pbr.mjs`
- Create: `public/materials/{ground,bark,rock}/{color,normal,orm}.webp`
- Create: `public/materials/LICENSES.json`（包含 Task 1 的 HDR 与 Task 2 的三套材质）
- Modify: `src/main.js`、`src/forest.js`、`src/forestDetail.js`

**Interfaces:**
- `configurePbrTexture(texture, { srgb = false, repeat = [1, 1], anisotropy = 4 })` 返回原 texture，设置色彩空间、RepeatWrapping、repeat 和各向异性。
- `createPbrMaterial(maps, options = {})` 返回 `THREE.MeshStandardMaterial`，连接 map/normalMap/roughnessMap/aoMap，orm 同图读取 R=AO、G=roughness。
- `PbrMaps = { color: Texture, normal: Texture, orm: Texture }`。
- `loadForestPbr(loader = new THREE.TextureLoader())` 返回 `Promise<{ground: PbrMaps|null,bark: PbrMaps|null,rock: PbrMaps|null}>`；单套失败不影响其它套。
- `clonePbrMaps(maps: PbrMaps, repeat: [number,number])` 返回独立 repeat 的贴图克隆并共享 image。

- [ ] 先写 `test/pbr.mjs`：验证 sRGB 仅用于颜色、法线/ORM 为 NoColorSpace、repeat 隔离、真实材质通道、单套加载失败返回 null。
- [ ] 运行测试，确认因 `src/pbr.js` 不存在而 RED；实现最小模块并确认 GREEN。
- [ ] 下载已核实的 2K diff/nor_gl/rough/ao 和 1K HDR 到暂存；验证尺寸后转 WebP，将 AO/roughness 打为 R/G 通道，记录原始 URL、源 MD5 和 CC0 链接。
- [ ] 在创建主地面前加载 PBR；ground 使用独立 repeat，bark 增加 normal/ORM，rock 替换纯色材质。任一 null 时保留现有程序化/纯色回退。
- [ ] 重跑 `node --test test/pbr.mjs test/scene.mjs` 和浏览器验收；检查纹理 200、2K 尺寸、默认异形就绪和无应用错误。
- [ ] 提交 `feat: add CC0 PBR forest materials`。

### Task 3: 植被层次、透光近似与风动

**Files:**
- Create: `src/vegetation.js`、`test/vegetation.mjs`
- Modify: `src/forest.js:107-138`、`src/forestDetail.js`

**Interfaces:**
- `createLeafMaterial(color)` 返回粗糙度 0.58、低强度暖绿 emissive 的 DoubleSide 材质，不启用昂贵 transmission。
- `enableGrassWind(material)` 返回 `update(timeSeconds)`；patch `begin_vertex`，按局部高度弯曲顶点，根部保持 0 位移。
- `scatterForest(scene, { ...opts, rockMaps })` 保持既有 8 个左右 draw call 的实例化结构，counts 增加项必须可检查。

- [ ] 写失败测试：叶片材质属性、shader 根部/尖端弯曲、update 改变同一时间 uniform、固定种子散布位置与实例计数可复现。
- [ ] 运行确认 RED；实现材质与风动最小代码，复用现有 tuft geometry，不增加逐叶 Mesh。
- [ ] 在现有安全散布区增加成簇草/蕨和落叶碎屑，不在主路径新增实体碰撞；connect `forestDetail.update(dt)` 到风动时间。
- [ ] 重跑单测与完整浏览器编译检查；同机位确认植被不遮 HUD/准星、不像均匀撒点。
- [ ] 提交 `feat: add layered animated forest vegetation`。

### Task 4: 半分辨率 GTAO 与对照开关

**Files:**
- Modify: `src/postfx.js`、`src/main.js:220-229`
- Modify: `test/scene.mjs`

**Interfaces:**
- `createPostFX(renderer, scene, camera, { ..., ao = true })` 返回对象新增 `aoPass`、`setAOEnabled(on)`。
- `GTAO_DEFAULTS = { radius: 0.25, distanceExponent: 1, thickness: 1, scale: 1 }`，`resolveAOEnabled(params: URLSearchParams)` 仅在 `ao=0` 时返回 false。
- GTAO 使用上述默认值和半分辨率；顺序 RenderPass → GTAO → Bloom → Output。

- [ ] 写失败测试：默认 AO 参数、`ao:false` 不创建/不启用、开关幂等；将 GTAO 参数解析为可单测纯配置，不在 Node 创建 WebGLRenderer。
- [ ] 确认 RED 后接入 three 自带 GTAOPass；resize 时 composer 主目标全分辨率、GTAO 目标半分辨率。
- [ ] 连接 `?ao=0`，分别拍 AO 开/关图并检查 shader 编译、脚/岩石/树根接触层次和技能 Bloom。
- [ ] 重跑相关测试；若 GPU 帧间隔明显回退，先降低 AO 分辨率/采样再复测。
- [ ] 提交 `feat: add scalable forest contact shadows`。

### Task 5: 最终浏览器验收与清理

**Files:**
- Create: `D:\ai\建模\_shots\scene-after.png`
- Create: `D:\ai\建模\_shots\scene-after-detail.png`（仅当近景细节需要单独展示）

- [ ] 用 Task 1 完全相同的机位/参数/窗口拍 after；另测正常默认 URL、四技能冷却和 L 选卡，确保 UI 未回归。
- [ ] 收集前后 120 帧帧间隔、draw calls、三角面数、素材响应和控制台；应用错误必须为 0，本地素材必须无 404。
- [ ] 运行 `node --test test/*.mjs` 与 `npm run build`，记录实际通过数量和仅有警告。
- [ ] 查看最终 diff，核对素材授权与文件体积；删除一次性 CDP 脚本、Edge profile、原始 JPG/下载目录和调试截图并验证。
- [ ] 给用户展示 before/after、实际性能变化、测试/构建结果和仍存在的视觉限制。
