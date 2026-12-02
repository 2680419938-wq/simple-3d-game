# 简单 3d 游戏

一个可以直接进引擎的 3D 角色资产工程 + three.js 网页预览。

**当前主角**：异形（Alien）——12 万三角、189 根骨（96 根驱动骨 + 93 根 scaleCompensation 辅助骨）、
Reallusion Character Creator 标准人形骨架、**自带走路动作（10 个循环）+ 脚本生成的待机 + Mixamo 重定向的跳跃**，2K 贴图版 25.1 MB。

**已清出仓库**：早期主角 Q 版龙人武士（DragonMan，T/A-Pose 双版、四档 LOD、重建管线 `dragon-men-rebuild/`）已删除，历史仍留在 git 里（`git log -- dragon-men-rebuild` 可取回）；未进仓库的原始素材（`异形/`、`dragon-men-gameready/`、`dragon-men-game/`）搬到了仓库外的 `D:/ai/建模_源素材/`。

## 异形主角（当前默认模型）

| 指标 | 数值 |
| --- | --- |
| 文件 | `dragon-man-final/Alien_Walk_Jump_2k.glb`（25.1 MB） |
| 原始素材 | `D:/ai/建模_源素材/异形/character_alien_3d_model_by_oscar_creativo.glb`（437 MB，4K 贴图，仓库外保存） |
| 三角数 / 网格 | 120,818 三角 / 12 个 skinned mesh |
| 材质 / 贴图 | 12 个 PBR 材质，每个 BaseColor + ORM + Normal；导出时 4096 → 2048 WebP(q80) |
| 骨骼 | 189 根（`CC_Base_*` 命名 + `_scaleCompensation` 辅助骨），96 根参与蒙皮 |
| 动作 A | `Walk` 15.17 s = **10 个完整走路循环**（36.44 帧/循环 @24 fps，原地循环、无根位移） |
| 动作 B | `Idle` 3.00 s，脚本生成（脊柱呼吸 + 头部微摆 + 髋部 6 mm 起伏），腿部保持站立 |
| 动作 C | `Jump` 1.92 s（46 帧 @24 fps，Mixamo `Jumping.fbx` 重定向）——起跳蓄力 → 腾空收腿（髋部升 0.56 m）→ 落地缓冲，原地无根位移，逐帧贴地（最低点 0.002 m） |
| 动作 D | `Run` 0.542 s（13 帧 @24 fps，Mixamo `Fast Run.fbx` 重定向）——真冲刺循环：重心前压、膝抬高、双脚交替支撑，原地无根位移 |
| 动作 E | `Crouch` 4.13 s（99 帧 @24 fps，Mixamo `Crouching.fbx` 重定向）——从站姿下蹲到低伏（髋部 1.07→0.53 m），片尾停住不循环；起身用 0.35 s 交叉淡出回 Idle |
| 动作 F | `CrouchWalk` 3.04 s（73 帧 @24 fps，Mixamo `Crouch Walk.fbx` 重定向）——蹲走；预览里只取 **49..73 帧（1.0 s）** 当循环：原片前 43 帧两脚位移 < 3 cm（几乎不动），真正的迈步在 49 帧之后，取错区间会看起来“腿不动”。支撑脚实测 0.44 m/16 帧 与 0.34 m/13 帧 → 蹲走速度取 0.8 m/s |
| 步速 | 走：单脚支撑位移 0.50 m / 17–19 帧 → **0.66 m/s**；跑：支撑脚后退 0.22 m/帧 @24fps → **5.3 m/s**。预览里 `WALK_SPEED` / `RUN_SPEED` 与实测对齐，播放速率按真实速度反算，脚不打滑 |
| 朝向 / 单位 | 面向 +Z，Y-up，1 单位 = 1 米，脚底 y≈0（逐帧最低点 0.005 m） |

**关于那个动画**：素材自带的 15 秒动画原名 `6521517516544_TempMotion`，看着像待机，实测是走路——
双脚交替支撑、髋部起伏 3.7 cm、脚踝抬升 16 cm、髋部前后位移为 0（原地循环），10 个循环首尾相接。
所以直接当走路用，另用脚本生成了一个真正的待机（`异形/build_walk_idle.py`）。

**关于「跑步」**：`Run` 是 Mixamo `Fast Run` 重定向来的真冲刺循环（0.542 s / 2 步 = 3.7 步/秒，5.3 m/s）。
重定向用 `AnimLib/alien_clip_add.py --mode world`：**直接复制世界朝向**，因为源绑定是 T-pose、异形绑定是 A-pose，
按「相对绑定偏差」搬运会把这段静态差叠加成 68° 的固定偏移（手臂会甩到身后交叉）。
贴地分两步：先整段平移到「全片最低点 = 0.002 m」，再逐帧只抬升兜住个别穿地帧——不能逐帧压平，否则腾空相就没了。
预览里按住 Shift：`RUN_SPEED = 5.3` m/s，播放速率按 `speed / RUN_SPEED` 反算；
另外整身随速度前倾最多 8.6°（`LEAN_MAX = 0.15` rad，在 0.66→5.3 m/s 之间线性插值，走路时倾角为 0）。

**关于跳跃**：`AnimLib/alien_jump_build.py` 把 Mixamo 的 Jumping 动作重定向到 CC_Base 骨架，
逐帧把最低顶点抬到 ≥0.002 m（蓄力下蹲时最多抬 0.23 m，落地帧最低点 0.002 m），导出时保留 Idle / Walk / Jump 三条 action，
并清掉了导入时 Mixamo 的临时骨架与模型里的一颗无用 Icosphere。预览里按 **空格** 触发一次（timeScale 1.35）。

**为什么落地时手臂会交叉（已修）**：Mixamo 的绑定姿势是 **T-pose**（手臂水平），异形的绑定姿势是 **A-pose**（手臂下垂 68°），
而重定向公式 `D = P_m · (MWM · matrix_local)⁻¹` 会把「T→A 的放下量」当成动画内容逐帧施加一遍——
实测上臂恒偏 67.9°、前臂 68.9°，两只手因此甩到身后交叉。修法是**中立帧归一化**：
以源动作第一帧为中立帧，预先算 `DN = (P_m · base⁻¹)⁻¹`，烘焙时用 `D · DN` 只保留相对中立帧的运动。
这条已默认启用（`--no-neutral` 可关），所以任何 T-pose 源动作搬到 A-pose 目标上都不会再出现这种固定偏转。

## 目录

| 路径 | 内容 |
| --- | --- |
| `dragon-man-final/` | **成品 GLB**：异形 `Alien_Walk_Jump_2k.glb` + 森林 `Forest_Morning.glb` |
| `异形/` | 异形原始 437 MB 素材（4K 原版，本地保留，不进仓库） |
| `AnimLib/` | **素材验收**：`inspect_fbx.py`（丢进来的 Mixamo FBX 先过这一关：版本 7100+ / 帧率 / 骨架 / 动作时长 / 髋部水平漂移，判定能不能进管线）。**动作导入器**：`retarget_import.py`（Mixamo → 龙人）、`mixamo_retarget.py`（Mixamo → 异形 CC 骨架，含中立帧归一化/去根位移/逐帧贴地）、`style_run.py`（前倾/低头/收肘风格化）、`ground_run.py`（逐帧抬升防穿地）、`alien_jump_build.py`（重定向 Jumping.fbx → Idle/Walk/Jump 打包）、`alien_clip_add.py`（往主 GLB 追加任意 Mixamo 动作：中立帧/world 模式、根位移、整段+逐帧贴地、前倾风格化）、`zombiegirl_build.py`（Mixamo With Skin 角色 → 网页用敌人 GLB：贴图去重降 1K、烘 NLA 动作轨） |
| `web-preview/` | three.js 网页预览 + **玩法原型**（零依赖 `node tools/serve.mjs`）：动作播放、关卡碰撞、跳跃、随机道具，`test/` 下有 node 测试 |
| `启动预览.cmd` | 一键起本地预览服务 |
| `同步到gitee.cmd` | 一键提交并推送 |

## 素材验收（Mixamo）

丢进 `D:\浏览器·\` 之前先确认这几项，否则白下：

| 项 | 要求 | 为什么 |
| --- | --- | --- |
| Format | FBX Binary | 管线只认 FBX；glTF 也行但要另写导入 |
| Skin | 动作 Without Skin / 角色 With Skin | 动作套现有骨架，角色要网格贴图 |
| FPS | 24（30 也接受） | 管线按时间重采样到 24 |
| Keyframe Reduction | none | 减帧会毁掉攻击动作的起始相位 |
| In Place | 有根位移的动作（walk/run/冲刺攻击）**勾上** | 省掉后期去根位移，游戏里位移由代码驱动 |
| FBX 版本 | 7100+ | Blender 5.x 打不开 6100 这类老格式 |

下载后先跑验收：

```
blender -b --python AnimLib/inspect_fbx.py -- "D:\浏览器·\xxx.fbx"
```

输出形如 `OK standing walk forward.fbx v7700 24fps 骨37(mixamorig:) 网格0 动作1` + `clip … 1.17s 原地`。版本过低会直接 `FAIL`（打包资源包里常见）。

## 快速上手

**一键启动（推荐）**：双击仓库根目录的 `启动游戏.cmd`。**只需要装 Node.js 18+，不需要 `npm install`**——`dist` 是提交在仓库里的成品，直接起服务开浏览器（5199 端口没服务就以隐藏进程拉起 `web-preview/tools/serve.mjs`，已有服务则复用）。只有改过 `src` / `index.html`（`dist` 过期）时才自动装依赖并重新构建。想换端口：`set PORT=5200` 后再双击。已经有服务在跑时不会重复起（跑完 `Get-CimInstance Win32_Process` 里只有一个 `serve.mjs`）。想换端口：`set PORT=5200` 后再双击。

- 实现：`web-preview/tools/launch.mjs`（Node，纯 `node:` 模块，无新依赖）；`.cmd` 只是 ASCII 包装层（**batch 里的中文会按 ANSI 解码成乱码并破坏 `if (...)` 解析**，所以日志一律由 Node 打印）。
- **必须先解压再双击**：直接在压缩包的预览窗口里双击 `启动游戏.cmd` 只会把那个 `.cmd` 单独解到临时目录，找不到 `web-preview/tools/`（现在脚本会明确提示「先右键解压」而不是闪一下就关）。
- 命令行入口：`node web-preview/tools/launch.mjs`（`--no-open` 或 `PREVIEW_NOOPEN=1` 不弹浏览器）。
- **交作业打包**：只带能跑的东西——`dist`（含模型/贴图/音频）、`src`、`test`、`tools`、`public`、`index.html`、`package.json`、`dragon-man-final`（两个成品 GLB）、`AnimLib`、`_shots` 与三个 `.cmd`；**排除 `.git`（历史 544 MB）、`node_modules`、`AnimSource`（Mixamo 源 FBX，只有重烘动作才用）**，237 MB 解压即双击可玩。

**看模型**：双击 `启动预览.cmd`，浏览器打开 http://127.0.0.1:5199/
带参数（`?glb=/Alien_Walk_Jump_2k.glb` 换模型、`?yaw=45&pitch=10&dist=4` 定视角、`?jump=1` 自动起跳）。
按键：WASD 移动、Shift 跑（真 Run，5.3 m/s）、**空格跳跃**、**C 蹲下/起身**、**R 重开**、鼠标左键拖动转视角、滚轮缩放。
蹲下后仍可移动（`CrouchWalk`，0.9 m/s），按一下 C 又站起来；蹲下时不能跳。

**进引擎**：把 `dragon-man-final/Alien_Walk_Jump_2k.glb` 拖进 Unity / Unreal / Godot / Blender。
12 万三角、12 个材质、96 蒙皮骨、六个动作（Walk / Idle / Jump / Run / Crouch / CrouchWalk）。

## 场景：晨雾森林（默认）

游戏跑在你自己做的那片森林里（`D:/ai/数据分析/blender-mcp/forest_birds2.blend` → `dragon-man-final/Forest_Morning.glb`）。

- 原 Blender 场景 113 个网格 / 185 万三角 / 全程序化材质（Bark 噪波、Leaf+Grass 顶点色、体积雾），无法直接当游戏资源，
  管线是：删灯光相机与体积雾网格 → **Draco 压缩导出**（33.4 MB → **4.7 MB**）→ three.js 里重建光照。
- 光照按原场景参数复现：低角度晨光（sun_elevation 0.175 → 太阳仰角约 10°，长投影）、`FogExp2` 0.024 的冷灰雾、
  天空穹顶用 `ShaderMaterial` 做水平渐变（地平 #dcd8cb → 天顶 #8fb0c8，太阳方向加暖色辉光）、曝光 0.94。
- 材质按名字重映射（原材质是节点程序化的，glTF 只剩名字）：Bark 深褐、Ground 灰绿、GrassM 绿、Leaf 用自带顶点色
  `leafcol`（GLB 里是 COLOR_0）、BirdSil 近黑；体积雾 `MorningFog` 网格直接丢弃，改由 three.js 的 fog 代替。
  GLB 里 **images 0 / textures 0**，材质只剩名字，所以单色材质凑近看就是白模——Bark/Ground 现在改由运行时程序化贴图接管（见下节）。
- 碰撞：加载后遍历 `*_Br_` 枝干网格，取 y<1.3 m 的顶点算 XZ 包围盒当树干（45 棵，中位宽 1.17 m），玩家圆半径 0.55 m，
  所以贴着树走会被挡住；树林无高低差，站台逻辑不参与。
- 地面道具不再预摆固定点位（见「玩法原型」的道具段），改由 spawner 随机投放在空地上，所以森林里也不会再出现「球埋在树干里」。
- 另外新增 `?pickup=heal@x,z;xp@x,z` 调试参数，用来在指定位置摆道具（截图用）；`?pt=<秒>` 快进道具补位、`?pickmax= / ?pickint=` 临时改上限与间隔。
- `?scene=arena` 可回到木箱场地测跳跃与踩台面。

### 地表细节（程序化贴图 + 散布物）

GLB 里没有任何贴图（node 读 JSON 块确认 images 0 / textures 0），原来按材质名给单色，凑近看树皮是一根光溜的深褐圆柱。现在加了两层零素材的细节：

- **程序化贴图**（`web-preview/src/textures.js`，纯 canvas，不载入任何图片）：
  `valueNoise`（格点取模 → 无缝平铺）叠 `fbm` 出 512² 灰度高度图，再 Sobel 差分 + 环绕取样生成切线空间法线贴图。
  地面 = 大块苔藓（`m = clamp((patch-0.40)*3.2)`）+ 落叶 + 碎石颗粒，明暗跨度 `shade = 0.66 + 0.62*grain`；
  树皮 = 竖向裂纹 + 苔痕 + 宽棱，并给每行加低频横向抖动 `wob = (v[...]-0.5)*0.06`——不加抖动就是整齐的「灯芯绒」直条纹。
- **实测数值**（`?texpreview=1` 截图 + Pillow 统计）：地面 mean (112,110,94) / std 38.6；树皮首版 mean (37,31,26) / std 9.5，
  太暗太平，改 `k = 0.30 + 0.95*n` 与深沟因子 `0.55 + 0.65*crack` 才有明暗层次。
- **散布物**（`web-preview/src/forestDetail.js` 的 `scatterForest(scene, { boxes, radius: 26 })`，定种随机，每次进游戏一样）：
  岩石 44 / 草簇 220 / 蘑菇 34 / 倒木 7 / 树桩 5 / 萤火虫 150；岩石与草用 InstancedMesh（3 个几何变体），
  放置用拒绝采样避开树干 AABB（`boxes` 来自 `loadForest` 的碰撞盒），萤火虫是 `THREE.Points` + AdditiveBlending 并做漂移明灭。
- **叶片色差**：Leaf/GrassM 按网格名 hash 取固定色调偏移（`t = 0.82 + (h%100)/100*0.34`），原来整片森林只有一种绿。
- **同机位对照**：`?flat=1` 退回装饰前的单色材质且不撒散布物（同一份代码内的 before 开关，避免拿旧构建当对照——
  旧截图里 HUD 还是底栏按键条，根本不是一个版本）；`?texpreview=1` 把两张程序化贴图铺在屏幕上直接看。
  证据 `_shots/skills/CMP_forest.png`（2×2，左 `?flat=1` 右默认，两种机位）。

### 大气与后处理

- **光柱软遮挡**（`web-preview/src/atmo.js` + `web-preview/src/postfx.js`）：12 根交叉面片光柱 + 3 层贴地雾片是自定义
  `ShaderMaterial`，片元着色器采样一张**半分辨率场景深度图**，用 `sceneDist` 与自身距离比较得到 `occ`——光柱被树干挡住就淡出，
  贴着树干前表面时逐渐显现（软粒子写法）。原来的光柱是贴纸式叠加，树干再亮也压不住它，所以看着假。
  深度图由一次 `overrideMaterial = MeshBasicMaterial({colorWrite:false})` 的 pass 渲出；光柱/雾片在 `camera.layers` 的
  layer 1 上，渲深度时 `camera.layers.set(0)` 排除掉它们自己。
- **Bloom**：`EffectComposer`（HalfFloat + 4× MSAA）+ `UnrealBloomPass(strength 0.60, radius 0.55, threshold 0.70)` + `OutputPass`。
  阈值 0.90 时几乎不出效果（>225 的像素只有个位数），0.55 时整帧洗白（mean 131.8 → 173.0），0.70 只有高光和收集球的边缘发光、
  整体均值不变。上一版屏幕空间 god rays（`godrays.js`）已删除：28 层径向累加会把远处雾一起点亮，代价换不来收益。
- **调色**：地平/雾由冷白改暖灰（`forest.js` 的 `SKY_HOR` #dcd8cb、`FOG` #c6c2b2），曝光 0.94，暗角由 `index.html` 的 `#vig` 叠。
- **亮度标定**：线性空间里加色比原来在 sRGB canvas 上直接加色亮约 4 倍，所以光柱/雾片的基准不透明度统一乘
  `ATMO_SCALE = 0.25`（`main.js:10`）；同机位实测 mean 121.9 vs 旧 117.8，观感对齐。
- **调试参数**：`?bloom=0` 关辉光、`?soft=0` 关软遮挡（此时深度采样退回全远纹理，光柱正常但不遮挡）、`?fogx=` 光柱强度倍数、
  `?bs=`/`?bt=` 辉光强度/阈值、`?sun=<秒>` 冻结太阳位置——太阳默认跟着 `performance.now()` 漂移，不冻结的话两次截图亮度不可比。

## 玩法原型（three.js，进行中）

20 × 20 的场地里打**无限波次的僵尸**，地上随机刷**两种道具**（回血 / 经验），走过去自动拾取；左上角显示血量、等级、波次、道具计数和计时，按 R 重开。原来「收集 12 个青球 → 通关」的玩法已经去掉：它和无限波次的 roguelite 循环冲突（12 个球一收完就没得捡了）。

- **碰撞**：玩家按半径 0.55 m 的圆在 XZ 平面推挤，箱子侧面和边界墙都挡人；顶面高度单独算，所以能站上去，走出边缘会掉下来。
- **跳跃**：`JUMP_V = 5.4`、`GRAV = 16.3` → 顶点 0.85 m、滞空 0.65 s，和 Jump 动作的离地/落地帧对齐；起跳冲量在蓄力 0.38 s 之后才给，避免「动画还在下蹲、人已经飞了」。
- **可达性**：0 → 0.5 → 1.05 → 1.6 m 的梯级、0.45 / 0.9 / 1.35 m 三级台阶，跳一级的上限是 0.85 m，所以台面都上得去。道具的随机落点会先查 `groundAt`，台面高于 1.6 m 的点直接重掷——不会出现「刷在够不着的台顶」。
- **地面道具（两种）**：**回血**=绿色晶体 + 绿环，恢复 `BALANCE.pickupHeal = 8`；**经验**=紫色晶体 + 紫环，给 `BALANCE.pickupXp = 2` 点经验（1 次击杀 = 1 点，所以一个紫球等于两只僵尸）。两者都是**随机类型**：每 4.5 s 补一个，地面最多同时 3 个（开场先摆 2 个），离玩家至少 3.0 m、半径 4.5–8.8 m 的环带里随机取点。`?pickmax= / ?pickint= / ?pt=<秒>` 可临时改上限、间隔、快进累计过程（同一份代码拍修前修后对比用）。拾取走 `world.tick()`（半径 1.15 m），命中后 `out` 里带 `kind`，`main.js` 的 `collectPickup()` 按类型结算。
- **道具不涨内存**：拾取过的道具进 `world` 的复用池（`free`），下次 `spawnPickup()` 直接换材质/坐标复用同一个 mesh——无限波次跑一小时也只有 3 组 mesh、11 个 draw 以内。
- **回调**：经验道具只加经验（`addXp()`），**不顺带触发击杀回血**；回血道具只回血，不推进等级——两条路径分开，免得「喝血瓶升了级」这种手感。
- **代码**：`web-preview/src/world.js`（关卡、碰撞、拾取、`stepVertical` 竖直积分）、`web-preview/src/main.js`（第三人称控制、动画状态机、重力）。
- **测试**：`cd web-preview && node test/world.mjs && node test/physics.mjs` —— 撞墙停在墙前、台面高度、两种道具的投放/类型回传/拾取去重/复用池/重置、跳跃顶点/滞空、走空掉落，17 + 5 项全通过；可破坏道具另见 `test/destruct.mjs`（22 项）。
- **调试参数**：`?pos=x,z` 指定落点、`?dist=`/`?pitch=`/`?yaw=`/`?fov=` 定视角、`?nolock=1` 关指针锁定（无头截图用）、`?jump=1&jd=<ms>` 自动起跳。

### 地图与破坏（可破坏道具）

场地原来是纯静态的：11 个不可破坏的箱体和台面，打不烂也推不动。现在在竞技场里摆了 **9 个可破坏道具**，打碎后连碰撞体一起消失，人和僵尸都能从缺口穿过去——因为敌人和玩家走的是同一套 `resolve` / `groundAt`，摘掉 AABB 就够了，不需要任何导航数据。

| 道具 | 尺寸 | 血量 | 打碎后 | 数量 |
| --- | --- | --- | --- | --- |
| 木箱 | 1.15 × 1.15 × 1.15 m（可站、可挡） | 60 | 18 块碎木 + 0.4 s 落地烟 | 5 |
| 爆炸桶 | 0.90 × 1.10 m 圆柱 | 24 | 14 块锈铁 + **3.6 m 半径 45 伤爆炸** | 4 |

- **谁能打碎**：玩家挥击（身前 1.05 m 圆，`ATTACK.dmg`）、任何直线/球状技能（沿射线按半径插值判定，每个道具每次施法只结算一次，tick 技能按 tick 重复）、以及别的桶炸过来（连锁伤害 80，半径 ×0.85）。
- **爆炸越近越疼**：`45 × (0.6 + 0.4 × (1 − d/r))`，贴脸 45、边缘 27，够炸死第 1 波僵尸（30 HP）；第 3 波以后炸不死满血怪，所以它不会替玩家一路清场。爆炸同时给镜头抖动、屏闪、橙色碎块，并**连锁引爆 3.6 m 内的其它桶**。
- **碎块是复用的**：`vfx.debris` 是一个 96 实例的 `InstancedMesh`，`spawnDebris()` 只改实例矩阵与颜色（重力 16.3、落地反弹 0.34、末 22% 寿命缩没），跑一小时也不会新增 draw call。
- **摆位的坑**：箱子最初放在 `(6.6, 0.2)`，正好挡住 `test/world.mjs` 里「沿 +x 走到边界墙 x=9.15」那条直线（实际停在 5.47）→ 挪到 `(6.6, 2.4)` 后 17 项全过。给场地加障碍一定要重跑 world 测试。
- **代码**：`web-preview/src/world.js`（`PROP` 表、`addProp` / `hitProp` / `killProp`、`damageAt` / `damageLine`、导出 `props`）、`web-preview/src/vfx.js`（`makeDebris` / `spawnDebris`）、`web-preview/src/main.js`（`handleWorldHits` / `updateBooms` / `BOOM = { dmg: 45, chain: 0.85, shake: 0.55, flash: 0.85 }`）。
- **测试**：`node test/destruct.mjs` 22 项全 PASS——9 个道具的构成与血量、箱顶参与 `groundAt`（y=0 不算地、站上去算地）、半伤不碎、打碎后从 `props` 与 `colliders` 一起摘除（不再推人、不再提供台面）、桶半伤不爆炸、打爆回报 3.6 m 半径、平台吃 500 伤 0 命中、`damageLine` 沿轴只结算一次（60−25=35）且偏离 0.9 m 的细线打不到、森林地图没有这套道具。
- **调试参数**：`?noprops=1` 不放道具（拍修前对照）、`?boom=x,z` 开局直接引爆该点、`&boomhold=<秒>` 定格在爆炸后那一刻、`?who=1` 让 HUD 追加 `· 箱 5 桶 4`。
- **证据图**：`_shots/skills/CMP_map.png`（同机位三格：无道具 / 5 箱 4 桶 / 打爆桶的瞬间）。

### 事件特效

三个事件各有反馈（`web-preview/src/vfx.js`，全部是程序化生成，没有额外贴图文件）：

- **拾取**：两圈地面扩散环（冷青 `0x9fe4ff` + 白色快闪）+ 球心一团上飘的细尘。环挂在**地面高度**、闪光挂在球的真实坐标，两者分开传参。
- **落地**：按落地竖直速度决定强度（`-impactVy / JUMP_V` 夹到 0.35..1.5）——环从 0.22 扩到 0.85+0.35·s、0.34 s 内淡出，暖土色 `0xd9c49a`（和拾取的冷光区分开），同时踢起 8–23 颗扬尘。
- **冲刺**：贴地拖尾条带（宽 1.15 m，尾部按弧长收窄 55%）+ 每 0.07 s 一撮脚步扬尘；速度掉到 `RUN_SPEED × 0.55` 以下后 0.5 s 内淡出。

实现要点：

- **条带朝向**：`side = tangent × up`（水平面片）。最初照搬参考实现的 `side = tangent × (camera - point)`（billboard），但本项目的追尾镜头几乎**沿切线**看，两者叉积趋零，条带退化成一条线、帧里完全看不见；改成水平面片后从背后就能看到两侧的尾迹。切线用中心差分、UV 按累计弧长参数化，点间距不均时不会被拉伸。
- **不在深度 pass 里**：光柱的软遮挡要靠半分辨率深度图，特效挂在 `camera.layers` 的 **layer 2**，深度 pass 用 `camera.layers.set(0)` 渲染时自然排除，否则地面光环会把自己写进深度图、把光柱挡掉。
- **池化**：环（10 个）/ 扬尘（120 颗）都是预分配 + `DynamicDrawUsage`，每帧只重写用到的那部分；拖尾是固定 48 段的三角条带，用 `setDrawRange` 控制绘制量，不新建几何体。
- **奔跑黑屏（已修）**：拖尾片元原本写 `pow(1.0 - vUv.x, 1.7)`，插值到条带边界会出现 `vUv.x = 1.0000001`，GLSL 里 `pow(负数, 小数)` 是 NaN；NaN 像素被 `UnrealBloomPass` 的低频 mip 抹开后与底图相加，得到整屏 NaN → 全黑。现在两处都 `clamp` 到 `[0,1]`：

  ```glsl
  float across = clamp(1.0 - abs(vSide), 0.0, 1.0);
  float along  = pow(clamp(1.0 - vUv.x, 0.0, 1.0), 1.7);
  float a      = clamp(across * across * along * uOpacity * 0.60, 0.0, 1.0);
  ```

  复现与二分方法：静止不黑、`?demo=run` 必黑 → `?bloom=0` 正常（说明是后处理链路）→ 逐个关特效定位到拖尾。证据图 `_shots/fx/CMP_black.png`（左：修复前全黑，右：修复后）。
- **参数标定过程**：第一版环贴图渐变从 0.26 铺到 0.5，加色叠在灰白雾地上糊成一团白雾；收紧到 0.62 才开始透、0.84 达到 0.85 的窄亮环后才读得出「冲击环」的形状。扬尘的 alpha 也从 0.55 降到 0.30，否则落地像爆了个白球。
- **调试参数**：`?fx=land|pickup` 循环触发、`&fxhold=<秒>` 推进到指定相位后定格（无头截图对比用）、`?still=1` 冻结雾片漂移、`?demo=run` 自动冲刺。证据图 `_shots/fx/CMP_fx.png`。
- 条带朝向与弧长 UV 的思路来自 MIT 许可的 [achrefelouafi/LinearAbiltyCastingThreeJS](https://github.com/achrefelouafi/LinearAbiltyCastingThreeJS)（`src/effects/RibbonGeometry.js`），实现按本项目的事件循环重写。

### 战斗

僵尸动作来自 Mixamo「Scary Zombie Pack」（见上面素材验收），挑 5 条转存到 `web-preview/public/models/zombie/`：`idle / walk / run / attack / death`（FBX，共 1.49 MB，现在只在 GLB 加载失败时作为兜底路径）。

**三种敌人**：外观、身高、血量、速度、伤害、碰撞半径各不相同，同一波里混着出（同框证据 `_shots/skills/CMP_types.png`）：

| 体型 | 源模型（Mixamo With Skin） | GLB | 原模型高 | 游戏内高 | 血量 | 移动 | 伤害 | 半径 | 权重 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 僵尸 walker | `Zombiegirl W Kurniawan.fbx`（7448 tri） | `enemy/walker.glb` 4.46 MB | 1.82 m | 1.82 m | ×1.00 | ×1.00 | ×1.00 | 1.0 | 1.00 |
| 疾行者 runner | `Yaku J Ignite.fbx`（8144 tri） | `enemy/runner.glb` 4.53 MB | 1.72 m | 1.72 m | ×0.72 | ×1.35（走=跑） | ×0.80 | 0.9 | 0.85 |
| 变异体 brute | demo 的 `Mutant Walking.fbx`（24564 tri） | `enemy/brute.glb` 4.53 MB | **1.18 m** | 2.40 m | ×2.30 | ×0.78 / ×0.82 | ×1.70 | 1.2 | 0.45（第 2 波起） |

- 旧的 `public/models/zombie/zombiegirl.glb`（4.46 MB）已删除，同一份网格现在叫 `public/models/enemy/walker.glb`，三种体型统一放在 `enemy/` 目录。
- **一条命令烘一个**（`AnimLib/zombiegirl_build.py` 已改成通用脚本）：
  ```bash
  blender -b --python AnimLib/zombiegirl_build.py -- 'AnimSource/enemy/Yaku J Ignite.fbx' --out public/models/enemy/runner.glb
  ```
  脚本做四件事：贴图按 filepath 去重、降到 1K；断开 Principled 的 Specular 输入（省掉 `KHR_materials_specular` 那张 1.3 MB 的贴图）；删掉模型自带的动作；把 5 条僵尸动作当作 **NLA 轨**挂到角色骨架上一起导出，于是 GLB 里直接带 5 条 glTF animation（每条 189 通道 = 63 骨 × 3，烘焙报告 `missingBones 0`）。
- **三个源模型的单位不一样**：变异体原模型只有 1.18 m 高（在 demo 里就是个中等身材），所以 `TYPES[key].height` 存的是**目标身高**，加载时量出头顶世界高度再 `scale = height / 量出来的高度`。不归一的话，变异体进游戏会比普通僵尸还矮。
- **踩过的坑：`D:\浏览器·\Mutant Punch.fbx` 当不了第三个角色**——它的网格就是 Zombiegirl 本身（节点名 `ZombieGirl_Body`、7448 tri），烘出来与 walker.glb **逐字节相同**（MD5 都是 `4200F308…`），只有血量差没有外观差。换用 demo 里的 `Mutant Walking.fbx` 才是真变异体；`test/enemyglb.mjs` 现在有一条「三份 GLB 必须三个不同网格」的回归盯着这件事。
- **为什么非要在 Blender 里烘**：three 直接读那份 FBX 得到的骨架，和 Blender 转出来的 GLB 骨架，**每根骨的局部坐标系不一样**（FBX 里 hips 的局部平移是 `(0, 92.5, 0)` 那套轴；转成 GLB 后是 `(0, -0.29, -107.59)`，因为 0.01 缩放和 -90° X 旋转落在 Armature 节点上）。把 FBX 里的 clip 直接套到 GLB 骨架上实测：髋部掉到 0.00、头到 -0.25 —— 整个人躺在地上。所以动作必须与骨架在同一个坐标系里生成，不能跨管线拼。
- **运行期加载**：`loadEnemyVariants()` 并行读三份 GLB（`assets.scale = 1`，0.01 已经烘在 Armature 节点上），任一失败则整体退回旧路——无蒙皮 FBX 骨架 + `buildPuppet()` 用贴在骨段上的盒子拼的占位体格（`assets.scale = 0.01`）。指骨没有动作轨道，会保持绑定姿势。
- **为什么能直接用**：`three/addons/loaders/FBXLoader.js` 能读这些 FBX（37 根 `mixamorig` 骨，`obj.animations` 里就是动作），所以不需要 Blender 转 GLB。注意骨架单位是**厘米**（髋高 92.555），实例要整体 ×0.01；模型自身朝 +Z（左脚步在 +X 侧）。
- **数值**（`enemy.js` 的 `ENEMY` 基线 × `TYPES` 倍率 × 波次表）：血量 = `BALANCE.hpBase = 44` × `wavePlan(wave).hpMul`（见「一局的闭环」）再乘体型血量倍率；走 0.90 m/s、跑 3.0 m/s、视野 15 m、攻击距离 1.9 m（也乘体型半径）、9 伤、攻击冷却 1.5 s、死亡 2.6 s 后隐藏。僵尸攻击片段 2.62 s 太长，用 2× 速播到 1.31 s。伤害/半径/速度全部走每只的 `e.stats`，玩家挥击判定与僵尸咬人也读它，所以打变异体要更靠前一点（半径 1.2 → 1.9+0.54 m）。
- **调试参数**：`?etype=brute` 强制整波同体型；`?etyset=walker,runner,brute` 按顺序指定这一波每只的体型（同框截图用）；`?foe=x,z;x,z` 一次摆多只；`?who=1` 在 HUD 打印 `P=<主角模型>` 与每只的 `<key>@x,z sx<屏幕横坐标%>`。
- **玩家攻击**：`J` 键。动作是 Mixamo「Mutant Punch」重定向到异形 CC 骨架上的一段真片段（源片 34 帧 @30 fps = 1.13 s，导出后取第 3–19 帧 = 0.67 s，播放 1.10 倍速 → 0.61 s），不再是「只有弧光的前冲」：
  ```bash
  blender -b --python AnimLib/alien_clip_add.py -- --fbx 'AnimSource/mutant_punch/Mutant Punch.fbx' \
          --name Attack --src dragon-man-final/Alien_Walk_Jump_2k.glb --out <out.glb> --inplace
  ```
  时间轴按片段自己的节奏对齐：源片第 11 帧（导出片段第 8 帧，`(8-3)/24 = 0.21 s ÷ 1.10` = **0.19 s**）右爪甩到最前——离髋 0.61 m、肩到掌 0.577 m（等于静止时的满伸长度，手臂是直的）→ `startup 0.19 / active 0.16 / recovery 0.26`，命中判定与身前那道斜向弧光（`vfx.slash`）都在这一刻触发。前冲 2.2 m/s 只跑 startup+active 两段，且**贴到僵尸身上就停**（角色与僵尸之间没有碰撞体，否则会冲进去穿模）。
  命中范围：前伸 1.9 m + 敌人半径、只打正面朝向点积 ≥ 0.35（±70°）；20 伤、冷却 0.30 s。攻击期间 locomotion 让出权重（`if (atkT > 0)` 跳过 `setAnim`），片段播完由 `setAnim(want, 0.18)` 混回走/跑/站。
- **为什么要裁帧 + 变速**：源片是「架势 → 甩臂掠过身前 → 慢慢收势」，尾巴占了 1/3 的时长（第 23 帧后基本回到起点），直接播会拖到没法打。只留第 3–19 帧再去掉长尾，1.10 倍速压到 0.61 s。逐帧量的是「肩到掌距离 + 掌相对髋的前后位移」：第 8 帧前后位移 0.61 m 且手臂满伸，是最前的一刻。
- **源 FBX 带蒙皮怎么办**：`Mutant Punch.fbx` 是 With Skin 下载（63 骨 + 3 个网格 + 4 张 2K 贴图）。`alien_clip_add.py` 在导入后先删掉除 mixamo 骨架外的所有对象，否则整套网格会被一起导进主 GLB；`inspect_fbx.py` 报「网格 3(7448 tri)」就是这个信号。
- **僵尸动作的连贯性（已修）**：四条症状与根因——
  1. **走路/跑步会「重置」**：烘出来的片段带着 Mixamo 根位移（走一个周期髋部前移 1.28 m、跑 2.30 m），播到最后一帧瞬移回起点。`stripRootDrift()` 按线性斜坡把净位移扣掉（左右摆动与上下起伏都留着），同时返回片段自己的「设计地速」（走 0.31 m/s、跑 2.75 m/s），播放速率取 `移动速度 / 设计地速` 对齐脚——原来的 `walkSpeed 1.25` 对 0.31 m/s 的片段是 4 倍打滑，现已降到 0.90 m/s（≈2.9 倍速播放）。没用 `crossFadeTo(..., warp=true)`：它会在淡入结束把 timeScale 覆回 1，脚又开始滑。
  2. **打几下就彻底不动**：攻击片段是 `LoopOnce + clampWhenFinished`，播完是 `paused` + 定格在末帧；而 `play()` 见到 `cur === name` 就直接 return，于是第二次起手只是把同一段已结束的 action 再 `play()` 一次——永远定格。现在 `play()` 对 once 片段判 `!isRunning()` 就 `reset()` 重播，并且攻击结束、贴脸等冷却时补播 `idle`，不留上一刀的定格姿势。
  3. **走来走去像卡带**：走/跑在 6 m 边界上、`idle/walk` 在 1.71 m 线上都会逐帧互切，而每次切换都 `reset()` 片段。现在走/跑之间留 5.5–7 m 滞回带，贴脸停步线在「已在走」时放宽到 1.43 m。
  4. **改成原地抽搐**：第 1 条修完后，GLB 里的走/跑变成疯狂抖动。根因是设计地速按 `Math.hypot(dx, dz)` 算的净位移——原始 FBX 里 Mixamo 的根位移落在髋骨轨道的 **z** 分量上，烘进 GLB 后髋骨朝向不同，同一段位移跑到轨道的 **y** 分量上，于是 `dz ≈ 0`、设计地速算成 2.7e-8 m/s，播放速率 `0.90 / 2.7e-8` 变成三千万倍速，每帧跳几百个循环。现在三个分量一起取模（`Math.hypot(dx, dy, dz)`），并把速率夹在 0.25–4 之间兜底；`test/enemyglb.mjs` 直接对 GLB 片段断言设计地速 0.31 / 2.75 m/s、`walkSpeed / 设计地速 < 4`、剥离后整周期髋部无单帧瞬移（循环接缝 2.7 cm）。
  前三条都在 `test/enemy.mjs` 留了回归（现 24 项）。修之前实测：连打时 515/720 帧动作停住、抖动带里 239 次逐帧切换、循环接缝处髋部每帧跳 124.2 cm；修完三项均为 0。
- **主角受击动作**：Mixamo「Zombie Reaction Hit」重定向到异形骨架（源片 53 帧 @24 fps = 2.17 s，取第 9–33 帧 = 1.0 s，播 1.9 倍速 → 0.53 s）：
  ```bash
  blender -b --python AnimLib/alien_clip_add.py -- --fbx 'AnimSource/hit_react/Zombie Reaction Hit.fbx' \
          --name Hurt --src dragon-man-final/Alien_Walk_Jump_2k.glb --out <out.glb> --inplace
  ```
  状态机优先级是 **attack > hurt > jump > locomotion**：受击时立刻交叉淡入（0.05 s），挥击中不打断（`atkT > 0` 时跳过受击片段，只扣血），片段播完用 `setAnim(want, 0.22)` 混回走/跑/站。受击期间不能出刀。
- **为什么受击必须加 `--inplace`**：这条动作在 Mixamo 页面勾了 In Place，实测**没去掉**——逐帧量 hips 从 y=0.01 漂到 0.80（向后退了 0.8 m），于是 `inspect_fbx.py` 的「原地」判定也漏掉了它（只看部分分量，别拿它当唯一依据）。`alien_clip_add.py` 的 `--inplace` 在算完 `TWN` 之后把根位移的 x/y 归零、保留竖直起伏；重定向后逐帧量 `CC_Base_Hip_02` 的水平漂移 = **0.000**，头高 1.746 → 1.580（第 25 帧弯到最低）→ 1.731。
- **受击与波次**：玩家 100 HP，被打 9 点（见「数值平衡」）、0.6 s 无敌帧（同时是受击片段的播放窗口）、归零进结算面板（不再原地满血）；一波清空 2.2 s 后刷下一波，**无限波次**（只数由波次表定：2 只起、第 10 波 7 只、之后保持 7 只）。
- **HUD**（`src/hud.js`，DOM 面板而不是 canvas 文本）：左上作战遥测（波次/感染体/任务时间/威胁等级）、左下 XENO 体征（等级/生命/进化同步率）、底部四槽技能（图标 + 冷却环）、顶部首领血条（只在有首领时出现），HP 归零换成结算面板。调试用的 `#state` 行仍可读数（`?dbg=1` 或 `?who=1`）。
- **测试**：`node test/enemyglb.mjs`（14 项）验烘好的 GLB——根节点 scale 为 1、5 条 clip 齐全、每条 ≥150 条轨道、3 个网格拆成 7 个蒙皮图元共 7448 三角、rest pose 髋 1.08 m / 头 1.82 m，并且逐条播一遍确认躯干仍竖直（防「套错坐标系整个人躺倒」这类回归）。`node test/enemy.mjs`（16 项）走回退路径：骨数、占位体格高度与脚底、动作确实在驱动骨骼（手臂骨四元数与 rest pose 的夹角 > 0.05）、追击位移、20 伤存活 / 再 20 伤阵亡播 death、2.6 s 后隐藏。跑法与 `world.mjs`、`physics.mjs` 一样在 `web-preview` 下 `node test/xxx.mjs`。node 里 GLTFLoader 没有 DOM/ImageBitmap，测试先用 20 行把 GLB 的纹理解析掉再喂给它。
- **调试参数**：`?foe=x,z` 把第一只僵尸摆到指定坐标（截图用，默认在 `SPAWNS` 里）；`?atk=1` 自动连挥（HUD 额外显示 `cur / atkT / hit / 僵尸数`，用来验状态机）；`?noatk=1` 退回旧版「无片段，只有弧光 + 前冲」，专门拍前后对照；`?hurt=1` 每 0.6 s 循环播一次受击（扣 0 HP，截图用），配合 `&clip=hurt&freeze=<秒>` 可以定格看单帧。
- **贴图与过曝**：真贴图下敌人的受击闪白会整只过曝成橙色，`setFlash` 的 emissive 增量从 0.7 收到 0.34、强度从 1.6 收到 0.8、衰减从 4/s 提到 6/s（0.17 s），现在只是「亮一下」。
- **已知缺口**：主角借的是变异体的勾拳——手臂在胸前横扫、不是直线刺出，从正前方看会读成「双爪抱在胸前」，从追尾镜头看是「爪子扫过身前」；换更直的动作只需换 `--fbx` 与裁剪帧号。还没有关卡化（出生点/出口/开门条件）。
- **证据图**：`_shots/combat/CMP_hurt.png`（起手 / 头后甩 / 上身后仰 / 与僵尸同框四格）、`_shots/combat/CMP_attack.png`（上排旧 vs 新同机位，下排 4 个关键帧）、`_shots/combat/CMP_zombie.png`（占位体格 vs 真蒙皮网格）。

### 技能特效（demo 移植）

技能视觉来自 [ThreeJSVFX-Demo](https://github.com/mohamedachrefelouafi)（MIT，见「许可与署名」）：33 个文件整块复制到 `web-preview/src/fx/`，并保持 demo 的相对目录层级，所以 import 路径一行都不用改。只搬了管线需要的部分（`abilities/` 10 个技能 + `materials/` 10 个材质 + `particles/` + `effects/` + `core/` + `gameplay/abilityProfiles.js`），demo 的 App / 编辑器 / 世界没有搬。

- **接线**：`web-preview/src/skills.js` 装配 demo 每个技能都要的共享服务（`ParticleEngine / LightPool / DecalSystem / FissureSystem / BurstSystem / CameraShake / ScreenFlash`），适配层 `Combat` 照抄 demo 的 `beginCast / onAbilityImpact / updateAbility / endCast` 语义，只把命中查询从 demo 的 EnemyManager 换成我们的僵尸数组（`_sphere` 与「点到线段距离 + 半径按 t 插值」的 `_line`），扣血走 `enemy.hurt()`。伤害数值不再用 demo 自带的那张表，改由 `progression.js` 的 `BALANCE.damage` 覆盖（见「数值平衡」），`abilityProfiles.js` 只剩命中形状（线形/范围、半径、tick 间隔）还在用。
- **四个必须踩的坑**（缺一个效果就不出现）：
  1. `environment.registerShadowCasterWithPatch()` **不能是空实现**。demo 的 Environment 里它只做一件事——把补丁串到材质的 `onBeforeCompile` 上。我们一开始传了 no-op，结果 `createIceMaterial` 的整段补丁（体色、裂纹、边缘辉光、透明）全被丢掉，晶体渲染成不透明白塑料。现在按 demo 的 `patchOnBeforeCompile` 链式挂载，并给每个材质一个唯一的 `customProgramCacheKey`（three 默认用 `onBeforeCompile.toString()` 当键，两个闭包源码相同就会被合并成同一个程序）。
  2. 特效挂在 `LAYER.VFX`(1) 上，而 `camera.layers.enable(1)` 原来只写在 `useForest` 分支里 → 竞技场里闪电、粒子、地面贴花全部隐形。现在在 `main.js:31` 无条件打开。
  3. 所有特效材质的软边都靠 `softFade(frame.uSceneDepth, ...)`。本项目还没有打包深度的 prepass，`uSceneDepth` 为 null 时采样到 `(0,0,0,0)` → `unpackRGBAToDepth(0)=0` → 判成「被遮挡」→ alpha 恒为 0。占位贴图**必须解包出深度 1.0**：`DataTexture([255,0,0,0])` 刚好是 1.0；给 `[255,255,255,255]` 会算出 1.0039，`perspectiveDepthToViewZ` 翻成正数，软边又变成 0。
  4. 森林的 `FogExp2` 会把 10 m 外的特效洗成白色（demo 场景没有雾），所以每次 `cast` 之后对技能子树做一遍 `noFog()`。
- **十个技能全部可用**（`ice 冰枪 / thunder 雷枪 / beam 光柱 / phoenix 凤凰 / void 虚空 / singularity 奇点 / worldtree 世界树 / snare 电笼 / glacier 冰川冠 / meteor 陨石`）。之前记过「`snare / glacier / meteor` 只出地面白烟、主体几何不出现」，那是**测量错误**：当时用默认 `reach=12`，效果生成在 12 m 外，而无头截图只能推进 0.4 s 的应用时间，画面里只剩脚下的地面烟。换成 `&reach=6` 并配合 `&skillhold=<秒>` 定格到中段后，十个技能全部正常。教训：无头截图判「效果坏了」之前，先把效果拉到镜头能拍到的距离。
- **每个技能有自己的施法距离**：`progression.js` 的 `RANGE`（近战型短、光柱长）：冰枪 11 / 雷枪 12 / 光柱 13 / 凤凰 6 / 虚空 9 / 奇点 8 / 世界树 6 / 电笼 7 / 冰川冠 7 / 陨石 10 米，`?reach=` 仍可覆盖。
- **调试参数**：`?skill=<元素>` 进场自动放一次；`&skillhold=<秒>` 先按 60 Hz 手动推进到该相位再冻结（无头截图只能推进 0.4 s，靠它拍中段）；`?reach=<米>` 改距离；`?skills=a,b,c,d` 指定四槽；`?unlock=1` 按池顺序填满四槽；`?cards=2` 摆一张选卡界面；`?xp=<n>` 预置经验。
- **证据图**：`_shots/skills/SHEET_skills10.jpg`（2×5 全部十个技能，同机位 `?yaw=1.57&pitch=0.25&dist=7&reach=6`）、`_shots/skills/cards10.png`（升级选卡：十选三）、`_shots/skills/slots10.png`（四槽 HUD `[1] 电笼 就绪 · [2] 冰川冠 0.1s · [3] 陨石 就绪 · [4] 虚空 就绪` 与冰川冠实拍）；旧的 `_shots/skills/CMP_skills.png`、`pg_cards.png`、`pg_slots.png` 是四技能时代的图。

### 成长与技能槽（roguelite）

割草循环：**击杀 → 升级 → 抽 3 张卡 → 技能变强 / 解锁新技能 → 无限波次的僵尸**。逻辑在 `web-preview/src/progression.js`（纯数据层，不 import three，node 能直接测），`main.js` 只做接线，选卡界面是 `index.html` 里的 `#cards` 覆盖层。

- **等级**：升到下一级要 `needFor(level) = 6 + 2 × level` 个击杀（1 → 2 级 8 个），余量保留。**试玩按键**：`L` 直接升一级并弹卡、`K` 免费解锁下一个技能（不计击杀，随时可用）。升级时整个世界暂停（`update()` 直接 return），抽 3 张卡，按 `1 / 2 / 3` 或点鼠标选一张；一次多杀连升多级会排队，选完一张接着弹下一张。
- **技能槽**：4 个，**起手一个技能都没有**（只有近战），第一次升级从十个技能里随机抽三个让玩家自己选。`1–4` 对应槽位，HUD 尾部按槽位显示 `[1] 电笼 就绪 · [2] 冰川冠 0.1s · [3] 空`，不用记哪个键对哪个技能；屏幕底部有常驻按键条（`index.html` 的 `#keys`）。
- **卡池（分两段，见 `rollCards`）**：**还有空槽时，三张卡全是解锁**（从没拥有的技能里随机抽三个，所以第一次升级就是十选三）；**四槽满了以后，三张卡全是强化**——单体伤害 +25% / 单体冷却 ×0.85 / 全体伤害 +12% / 全体冷却 ×0.90，且**保证至少一张伤害卡**（避免连续抽到只有冷却的牌）。冷却乘子有下限 `CARD.minCooldown = 0.55`（最狠也只压到 55%，防止后期无 CD 连发）。
- **乘子怎么生效**：伤害乘子在 `cast()` 那一刻写进 `combat.dmgMul[element]`（`skills.js`），所以已经在飞的技能不会被之后的卡强化；冷却乘子乘在 `BALANCE.cooldown[element]` 上，算出绝对秒数再交给 `skills.cast()` 的第 5 个参数（`cast` 不再读 demo settings 里的 0.4–2.4 s）。
- **无限波次**：只数 / 血量 / 伤害全部来自波次表 `WAVES`（见下一节「一局的闭环」），清场 2.2 s 后刷下一波——原来「最多 3 波」的上限已去掉。按 R 重开会连成长一起重置。
- **测试**：`node test/progression.mjs` 26 项全 PASS（十池齐全且每个都有名称/说明/距离、起手零技能、第一次抽卡三张全是解锁且来自池内、抽卡真的随机而不是固定前三个、有空槽只出解锁、满槽只出强化且必有伤害且只含已拥有元素、乘子叠加与下限、卡面文案、`reset` 清空）；`node test/audio.mjs` 13 项（十个元素都有 cast/impact 音效）；`node test/balance.mjs` 22 项（见「数值平衡」）；全套现值：world 17 / physics 5 / enemy 24 / enemyglb 81 / balance 22 / progression 26 / audio 30 / camera 27 / destruct 22 / hud 36 / waves 26。
- **还没做的**：更多卡种（范围 / 暴击 / 吸血 / 移速）、敌人多样化（远程吐酸 / 冲锋）、击中顿帧与浮动伤害数字、地图变体。

### 一局的闭环（难度表 / 首领 / 结算）

原来这一局没有开始也没有结束：血量按 `hpBase × 1.13^(wave-1)` 指数涨（第 8 波 104 血、第 15 波 264 血，而技能伤害涨得慢，后期变成纯消耗），HP 归零直接满血回原点（失败零代价），也没有「打到哪算哪」的收尾。

- **难度表**（`progression.js` 的 `WAVES` + `wavePlan(wave)`）：前 10 波手调（只数 2→7、血量 1.00→2.70、伤害 1.00→1.50），第 5、10 波带 `boss`；10 波之后每波 **血量 +6%**（上限 ×9）、**伤害 +0.03**（上限 ×2.2）、只数停在第 10 波的 7 只、每 5 波一个首领。手调而不是继续指数，是因为指数曲线下第 5 波就已经要 3 发冰枪，而玩家那时候通常只有 2 个技能。
- **首领**（`BOSS = { hp: 4.5, scale: 1.25, speed: 0.8, dmg: 1.6, radius: 1.35, heal: 0.25 }`）：默认用 brute 放大 1.25 倍（身高 2.40 → 3.00 m），血量 = 当波血量 × 体型血量(2.3) × 4.5（第 5 波实测 **774**），走跑 ×0.8、伤害 ×1.6、半径 ×1.35（攻击距离跟着半径走）。击杀必得一张强化卡（`cardQueue += 1` 并立刻弹卡）、回 25% 最大生命——首领的设计目标是「打得久」而不是「打不死」，所以给了看得见的补偿。
- **结算面板**（`hud.js` 的 `runSummary`，纯函数）：HP 归零 → 冻结世界、退出指针锁定、弹出 `#over`：存活时间 / 到达波次 / 清除感染体 / 进化等级 / 累计伤害，加四槽各自的伤害与冷却乘子，评级按波次 S(≥12) / A(≥8) / B(≥5) / C(≥2) / D。按 `R` 或点面板任意处重开（`resetGame()` 连成长、波次、统计一起清）。
- **统计从哪来**：所有击杀收口到 `onEnemyKilled(e)`（近战、技能 `onHit`、爆炸三处），它 `runStats.kills++` 并 `gainXp(1)`；技能伤害由 `onHit(e, killed, element, dmg)` 的第 4 个参数累加，近战按 `ATTACK.dmg` 累加。实测一局 28 s 自动挥击：`清除感染体 6`、`累计伤害 702`、波次从 2 打到 5，和数值对得上（6 杀 = 6 经验 < 8，所以仍显示 Lv 1）。
- **调试参数**：`?wave=9` 直接从第 9 波起（重开也回到这一波）、`?boss=1` 强插首领 / `?noboss=1` 关掉、`?bosstype=runner` 换首领体型、`?god=1` 免伤、`?die=<秒>` 到点自动结算、`?ff=<秒>` 开局按 60 fps 快进（无头截图只推进 0.1 s，靠它才能拍到「打到第 5 波」这种累计状态）。
- **测试**：`node test/waves.mjs` 26 项全 PASS（波次表 10 行与单调性、只数不下降、第 10 波仍单发可活、首领只在 5 的倍数、表外血量单调且封顶 9×、伤害封顶 2.2×、只数停在最后一行、`wavePlan` 夹住 0/负数/NaN/小数、首领更肉更疼更慢且半径不超过体型 ×1.2、回血是比例不是满血、第 5 波首领不是一发秒、`runSummary` 五行/时间格式/波次/伤害取整/技能行/评级/空输入/负数夹 0）；`test/hud.mjs` 36 项（新增首领条：普通波次 `boss: null`、首领点名与比例、比例夹 1、`#boss`/`#over` 的 DOM id 齐全、`.boss-active #boss` 只在该显示时显示）；`test/balance.mjs` 的波次血量改读 `wavePlan`（22 项）。
- **证据图**：`_shots/skills/CMP_run.png`（2036x574 三格：普通波次没有首领条 / 第 5 波首领条 774 / 结算面板 B 级 28 秒 6 杀 702 伤害）。

### 数值平衡（已做）

第一版能打但没难度曲线，诊断出三个问题：**技能一发必杀**（僵尸 30 HP，最轻的冰枪 80 伤，血量按 ×1.22 涨到第 9 波才追平 80）、**冷却无下限**（冷却用的是 demo settings 的 0.4–2.4 s，升级卡还能把它乘到 35%）、**玩家没有回复手段**（只有死亡重生满血，8 只僵尸贴脸 60 DPS，1.7 s 就倒，而死亡本身零代价）。

改法是把所有可调数字收进一处：`web-preview/src/progression.js` 的 `BALANCE`。改这一张表就能重做整条曲线，`test/balance.mjs` 在越界时会报错。

| 技能 | 单发总伤 | 冷却 | 施法 DPS | 命中形 |
|---|---|---|---|---|
| 冰枪 ice | 60 | 1.6 s | 37.5 | 直线 |
| 雷枪 thunder | 58 | 1.8 s | 32.2 | 直线 |
| 光柱 beam | 9 × 10 tick = 90 | 2.6 s | 34.6 | 直线 |
| 凤凰 phoenix | 90 | 3.0 s | 30.0 | 范围 |
| 虚空 void | 70 | 2.4 s | 29.2 | 直线 |
| 奇点 singularity | 14 × 7 tick = 98 | 3.2 s | 30.6 | 范围 |
| 世界树 worldtree | 85 | 3.0 s | 28.3 | 范围 |
| 电笼 snare | 14 × 7 tick = 98 | 2.8 s | 35.0 | 范围 |
| 冰川冠 glacier | 95 | 2.4 s | 39.6 | 范围 |
| 陨石 meteor | 120 | 3.6 s | 33.3 | 范围 |

- **僵尸血量**：`hpBase 44 × wavePlan(wave).hpMul` → 第 1 波 44（冰枪一发带走，新手期手感是「打中就死」）、第 2 波 50、第 5 波 75（冰枪 80 伤仍能一发，但同级僵尸要 4 只一起压上来）、第 9 波 110、第 10 波 119；10 波之后每波 +6%（第 15 波约 174、第 20 波约 233），封顶 396。原来的 `hpScale = 1 + 0.22 × (wave - 1)` 线性、以及后来的 `1.13^(wave-1)` 指数都被这张表替掉了：指数第 15 波就 264 血，而技能伤害涨得慢，后期只剩消耗战。
- **技能之间不许一枝独秀**：十技能的施法 DPS 全部落在 26–42，最强/最弱 ≤ 1.6×；单发最重的是陨石（120），冷却最长的也是它（3.6 s）。冷却带 1.3–4 s，乘上 `CARD.minCooldown = 0.55` 之后最狠也只到 0.88 s，不会连发到失去节奏。
- **玩家**：血量 100；近战挥击 20 → **26** 伤（`main.js` 的 `ATTACK.dmg`）；**击杀回 2 血**、**每升一级回 20% 最大生命**（`BALANCE.killHeal / levelHeal`，都接在 `gainXp()` 里，两处击杀点都走这条路）——这是唯一的回复手段，量级是「清一波回七八点」，够续命不够无敌。
- **道具**：回血球 8 点（= 4 次击杀的回血量，但不用冒险）、经验球 2 点（= 2 次击杀）。两个数在 `BALANCE.pickupHeal / pickupXp`，`test/balance.mjs` 卡在「回血 > 3 倍击杀回血且 ≤ 25」「经验 1–3 且小于一级所需」。
- **道具投放量（已收窄）**：用户反馈「地上道具太多、太影响平衡」。原先是地上最多 7 个、每 1.6 s 补一个（≈ 37 个/分钟），现在 **最多 3 个、每 4.5 s 补一个（≈ 13 个/分钟）**，回血 12 → 8。实测同一机位快进 14 s：修前 `地上 7 个`、修后 `地上 3 个`（`?who=1` 会在 HUD 打地面数量）；`test/balance.mjs` 新增三条回归卡住「最多 ≤ 4 个」「间隔 ≥ 3.5 s」「每分钟 < 20 个」。证据图 `_shots/skills/CMP_pick.png`（左修前右修后，同机位 `?pt=14`）。
- **僵尸**：单次咬 12 → **9** 伤、攻击间隔 1.6 → **1.5 s**（`enemy.js` 的 `ENEMY.dmg / attackCD`）。三只贴脸 ≈ 18 DPS，满血能站 5.5 s，够放两三个技能再撤；8 只围住仍然必死，后期压力交给技能与冷却。
- **为什么伤害表放在 `progression.js` 而不是 `abilityProfiles.js`**：后者是 demo 的原始文件，`damage` 与命中形状混在一起；`skills.js` 现在只从它取形状/半径/tick 间隔，伤害走 `setBaseDamage(BALANCE.damage)` 覆盖（`_apply` 里 `this.baseDmg?.[element] ?? profile.damage`）。这样改数值不碰移植进来的 demo 代码，将来 demo 更新也能整块替换。
- **测试**：`node test/balance.mjs` 22 项——十技能数值齐全、第 1 波任何直线技能一发必杀、第 1 波任何 tick 技能单次施法内打死、第 5 波冰枪一发打不死、血量单调增长、单发落在 55–130、DPS 落在 26–42、极差 ≤ 1.6×、陨石单发最重、冷却 1.3–4 s、满级冷却 ≥ 0.7 s、击杀回血 ≤ 4、升级回血 ≤ 30% 最大生命、近战 20–35、僵尸 7–12 伤 / 1.2–2 s、三只僵尸杀满血玩家要 > 3 s、地面道具 ≤ 4 个 / 间隔 ≥ 3.5 s / 每分钟 < 20 个；跑完顺带打印上表与血量表。`ENEMY` / `ATTACK` 在 import three 的模块里，node 侧用源码正则断言（改错就红）。
- **实战验证**：`?scene=arena&unlock=1&foes=1&foe=0.5,5&skill=ice&skillhold=1.2&still=1&sun=40&yaw=1.57&pitch=0.18&dist=6&nolock=1` —— 第 1 波的单只僵尸被一发冰枪清掉，HUD 读 `僵尸 0 活`。证据图 `_shots/skills/bal_wave1.png`。
- **道具证据**：`_shots/skills/pick_two.png`（`?pickup=heal@2.2,-2.6;xp@-2.4,-2.2`：左边紫经验球、右边绿回血球，各带同色地面环）、`_shots/skills/pick_xp.png`（`?pickup=xp@0.35,0.35` 放在脚下被自动拾取：HUD 读 `Lv 1 2/8` 与 `道具 血×0 经验×1`，脚边青色扩散环是 `vfx.pickup`）。

### 视角与操控（已优化）

原来看起来「不方便」是三件事叠在一起：视野窄（fov 48）、必须按住左键才能转视角（松手就停）、贴着树干时镜头钻进树皮。全部在 `web-preview/src/main.js`：

- **视野** 48° → **60°**，追尾镜头下侧后方来的僵尸不再被切出画面。
- **指针锁定**：点画面即锁定鼠标，之后直接移动鼠标转视角，按 `Esc` 退出；没锁定前仍可按住左键拖拽（对截图/触摸也留了这条路）。`?nolock=1` 关掉锁定，自动化截图必须带它。
- **滚轮缩放**：`rig.dist` 2.2–10 m。
- **俯仰范围**放宽到 −0.22（略仰视）…1.15 rad，原来只能俯视，看不到远处的怪。
- **跑起来镜头自动拉远**：`dist + min(speed, 5) × 0.32`，冲刺时最多多 1.6 m。
- **遮挡避让**：从角色胸口沿相机方向打一条射线，打到树干/高箱体就把相机收到命中点前 0.12 m；缩立即生效（否则一帧就穿进树干），放回用 `dt × 2.5` 慢插值避免抖动。矮箱子（顶面 < 1.4 m）不参与——站上去时它的顶面不该把镜头顶到角色背上。
- **抖动**：技能镜头抖动（`skills.shakeRig`）叠在平滑后的基准位姿上，不参与插值，所以不会累积漂移。
- **代码/测试**：遮挡数学抽到 `web-preview/src/camera.js`（`rayBox` / `clearDistance`，纯函数不 import three），`node test/camera.mjs` 15 项全 PASS：空场不缩距离、树干在近面截断、超出视距忽略、矮箱子不挡、偏轴不挡、斜向命中、相机半径影响、起点在盒内返回 ~0、多树取最近、仰视越过矮树不挡。
- **软锁定（战斗镜头）**：站定不动或正在出手时，镜头缓缓转向 11 m 内最近的活僵尸；一按 WASD 就交还控制权（避免镜头替你拐弯）。手动转视角后 1.2 s 内完全不抢。权重按 `dt × 2.4` 爬升，转动速度上限 `2.6 rad/s × 权重`，走最短弧（`approachAngle`），因此是「跟过去」而不是「瞬移对准」。出手瞬间如果锁定的那只在 4 m 内，角色会先转向它再挥（`startAttack` 里的 `modelYaw`），不会朝空气挥。HUD 出现 `· 锁定` 表示正在生效。`?aim=<倍率>` 调快慢、`?noaim=1` 关掉、`?foes=<n>` 覆盖每波数量（截图摆位用）。注意无头 Edge 的 `--virtual-time-budget` 只推进 0.1–0.5 s 应用时间，拍对比图时用 `?aim=60` 让它在这么短的时间里收敛，实机是 2.6 rad/s。
- **证据图**：`_shots/skills/CMP_cam.png`（同一机位、同一场景，左 fov 48 右 fov 60）、`_shots/skills/CMP_aim.png`（同一机位，左无软锁定右有，僵尸在 90° 侧后方）。

### 音效（程序化合成）

原来整个项目里**一个音频文件都没有**（全仓 `*.mp3/ogg/wav/m4a/flac` 匹配 0 个，代码里也没有 `AudioContext`），技能、挥击、脚步全是静音的。现在补上，做法是**全部用 WebAudio 现场合成**，不引入任何音频素材：零授权风险、零体积、不依赖网络（本项目其它素材都要从 Mixamo 下来再烘，音效不必），也和「特效全程序化」的路线一致。

- **代码**：`web-preview/src/audio.js`。上半是纯数据 + 纯函数（`SOUNDS` 表、`castSound`/`impactSound` 映射、`attenuation`/`panFor`、`VOICES` 并发上限），可被 node 直接测；下半 `createAudio()` 懒建 `AudioContext`（浏览器自动播放策略：首次点击/按键才建），无 `AudioContext` 的环境（node、老浏览器）所有调用退化成空操作。
- **31 个音效**：`jump` `land` `step` `swing` `hit` `hurt` `die` `growl` `pickup` `levelup` `click` + `cast_/impact_` × 十个元素。其中 `void / singularity / worldtree` 有独立声部（次声撕开+逆扫噪声 / 上扬口哨+塌陷 / 木裂+叶噪+392 Hz 钟），`snare / glacier / meteor` 走 `ALIAS` 借用同族（电笼→雷、冰川冠→冰、陨石→凤凰），避免为每个元素硬造一套。声部用固定种子噪声（`noiseBuffer` 的 LCG）+ 正弦/三角/锯齿振荡器 + 包络拼：冰是高频 ring + 冷气扫 + 碎冰五连击，雷是噼啪 + 低频轰鸣，光柱是锯齿上升 + 带通，凤凰是火焰上扬噪声，受击用 210/233 Hz 微失谐出痛感，升级是 523/659/784/1046 琶音。
- **混音**：master(0.55) → `DynamicsCompressor`(−12 dB, 6:1) → 输出，留足余量。距离衰减 `1/(1+0.09d)`，声像 `clamp(dx/12, ±1)`（听者取相机位置与 yaw，右向量 `(cos yaw, −sin yaw)` 与 `update()` 里的 `right` 同式）。
- **防糊**：`VOICES` 给同名音效设并发上限（`land` 2 / `hit` 4 / `growl` 3 / `die` 4 / `step` 2 / `pickup` 3，其余 6）；同名最小间隔 `step` 0.06 s、其余 0.02 s，一屏僵尸同时倒地不会叠成噪音。
- **接线点**（全在 `main.js`）：起跳 `jump`、落地 `land`（`rate` 按落速 0.45–1.4）、脚步 `step`（间隔 `clamp(0.62 − speed×0.055, 0.22, 0.6)`）、挥击 `swing`、命中 `hit` + 击杀 `die`、玩家受击 `hurt`、僵尸咬人 `growl`、拾取 `pickup`、升级 `levelup`、选卡 `click`、施法 `castSound(element)`、技能命中 `impactSound(element)`。
- **音量平衡（实测峰值，同 play() 口径）**：`hit` 0.195 / `impact_thunder` 0.212 / `land` 0.164 / `cast_thunder` 0.174 最响，`jump` 0.069、`step` 0.035、`swing` 0.026 最轻——**频繁音故意压低**（脚步每 0.3 s 一次、挥击每 0.6 s 一次，和命中同响会很快听累）。全部 < 0.25，没有削波。调音时的两处修正：`jump` 原来比落地小 7 倍（起跳基本听不见，声部峰值 0.25 → 0.70）、`renderProbe` 原来漏乘 `SOUNDS.gain`（读数偏高，和实际混音口径不一致）。
- **操作**：`M` 静音（HUD 显示 `· 静音(M)`）；`?mute=1` 启动即静音。
- **验证**：`node test/audio.mjs` 13 项 PASS（每个音效 dur/gain 合法且 gain ≤ 0.7、十个元素的 cast/impact 都在、`ALIAS` 命中、三个新元素是独立声部、未知元素回落 `swing`/`hit`、衰减单调、声像夹紧、`panFor(6) = 0.5`、并发上限存在）。另外两个只给自动化用的参数：`?audioprobe=1` 用 `OfflineAudioContext` 把 19 个音效离线渲一遍，把时长/峰值/RMS 打到屏幕左上（`#probe`）；`?audiotest=1` 走真实 `play()` 路径打 `ready/state/played/rejected/live`。无头 Edge 里要加 `--autoplay-policy=no-user-gesture-required`，否则 `AudioContext` 一直是 `suspended`、探针读数全是 0。
- **证据**：`_shots/audio/final.png`（1000×760：19 行探针读数 + 右下 `audiotest ready=true state=running played=6 rejected=0`）。

### 打击反馈（顿帧 / 伤害数字 / 击杀下沉 / 受击红晕）

打中了要有回音，否则再准的判定也只是「血条跳了一下」。四项都是本地实现，没有任何外部资源：

- **顿帧**（`web-preview/src/feedback.js`）：命中瞬间把**世界时间**压到 10%（`STOP_SCALE = 0.1`），相机、UI、伤害数字照走真实时间，所以不会连带把镜头和手感拖慢。时长表 `HITSTOP = { melee: 0.055, skill: 0.045, kill: 0.09, boom: 0.12, hurt: 0.07, boss: 0.07 }`，60 fps 下普攻约 3–4 帧、击杀约 5–6 帧。`add()` **取最大值不累加**——一屏十只僵尸同时被冰枪命中时，累加会把世界冻住半秒。
- **浮动伤害数字**（`web-preview/src/damage.js`，DOM 层而不是 Sprite）：预建 40 个 `div.dmg`（超出上限复写最老的），每帧把世界坐标投影成屏幕坐标，`translate3d + scale` 交给 GPU 合成。寿命 0.75 s：上浮 0.95 m（`1 − (1−t)^2.2` 缓出）、前 18% 由 1.35 缩到 1、前 55% 不透明之后淡出。颜色按来源分 14 种（普攻白 / 爆炸橙 / 受击红 / 治疗绿 / 冰 #9fe8ff / 雷 #ffe066 / 凤凰 #ffa04d / 虚空 #c07bff …），三位数伤害字号 ×1.25、首领 ×1.3 且加粗；相机背后的数字直接置透明（`v.z` 超出 ±1 不画）。
- **击杀下沉**：`Enemy.die()` 记下落点 `dieY` 与原始缩放 `baseScale`，死亡后 0.9 s 内下沉 34 cm、缩到 93%（`k = min(1, deadT/0.9)`），2.6 s 后 `visible = false`。原来僵尸倒地后**和站着一样高**，看不出「已经死了」。
- **受击红晕**：`#hurt` 是一层 `radial-gradient` 边缘红光（中心 52% 透明），`hurtPlayer()` 时 `hurtFlash = 1` 并以 2.6/s 衰减，最大不透明度 0.7。和技能 `ScreenFlash`（`#flash` 全屏叠色）分开：一个是「我被打」，一个是「我放大招」。

调试参数：`?dmg=0` 关掉伤害数字、`?dmgfreeze=1` 冻住数字寿命、`?dmgdump=1` 把数字池/顿帧/敌我距离写进 `#probe`、`?feed=<秒>` 到点强制结算一次普攻（无头截图拍不到挥击时序）、`?hurtv=<0..1>&hurtfreeze=1` 直接点亮红晕拍对照图、`?halt=<世界秒>` 到点冻住世界（对照图两侧背景才接近）。

- **验证**：`node test/feedback.mjs` 31 项 PASS——顿帧时长量级、`add` 取最大、冻结帧 `world = raw × 0.1` 而 `ui = raw`、55 ms 在 60 fps 下 3–5 帧走完、十四个伤害来源各有颜色、未知来源回落白、字号 18–31 px、数字上限 40、上浮/缩放/透明度曲线，外加源码断言（五处 `stop(HITSTOP.*)`、`numbers.spawn(` 恰好三处、`?dmg` 开关、`dieY/baseScale` 下沉）。
- **证据**：`_shots/feel/CMP_feel.png`（1612×1200，2×2：无数字 / 命中弹 `26`、无红晕 / 边缘红晕；机位 `?scene=arena&sun=40&nolock=1&still=1&god=1&feed=0.25&dmgfreeze=1&halt=0.40&foes=1&foe=1.5,1.7&yaw=0.5&pitch=0.26&dist=4.4`）。
- **两个连锁 bug（都是这轮才暴露的）**：`?feed` 第一次跑出「零命中」，查下来是 `?foe=` 只写进 `SPAWNS[0]`，而刷怪取的是 `SPAWNS[(wave*2 + i) % 6]`——**指定的僵尸根本没上场**；现在 `?foe` 存在时改用 `i % SPAWNS.length` 顺序取。另外把 `tick()` 里的 `dt` 改名 `raw` 时漏改了下面的 `acc += dt`，每帧抛 `ReferenceError`，页面只剩标题、`#probe` 里全是旧值——无头环境看不到 console，最后靠 `document.title = "ERR " + message + "@文件:行:列"` 配合 `--dump-dom` 读 `<title>` 才定位到。

## 同步

仓库：https://gitee.com/lilhand/simple-3d-game （仓库名「简单3d游戏」）

每改一次就推一次：双击 `同步到gitee.cmd`（或 `同步到gitee.cmd "改动说明"`）。
它做三件事：`git add -A` → 有变化就提交 → `git push gitee main`。

## 许可与署名

- **异形主角**：*Character Alien 3d model* by **Oscar Creativo**（Sketchfab），授权 **CC BY-NC 4.0**
  （署名 + 非商用）。出处：https://sketchfab.com/3d-models/character-alien-3d-model-by-oscar-creativo-d25e65efd50c4ba691e1d5dfa1551ccc
  本项目对该素材做了贴图降采样（4096→2048 WebP）与 GLB 重导出，**未减面**。
- **龙人（已从仓库移除的历史资产）**：*Dragon men Character for game* by ohmmi5955，CC-BY 4.0。
- **技能特效**：*ThreeJSVFX-Demo* by **mohamedachrefelouafi**，授权 **MIT**（许可原文见 `web-preview/src/fx/LICENSE`）。`web-preview/src/fx/` 是该项目 `src/` 的部分文件逐字复制，本项目新增的只有接线层 `web-preview/src/skills.js`。

使用本项目时请保留以上两行署名。