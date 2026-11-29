# web-preview · three.js 第三人称验证

用途：把 `dragon-men-game` 交付的三个 GLB 丢进实时渲染器，验证资产在真实引擎条件下是否成立
（比例、朝向、材质、动画、LOD 档位、第三人称相机），不是游戏本体。

## 跑起来

```
cd web-preview
pnpm install
pnpm dev            # http://localhost:5199
```

## 操作

- `WASD` / 方向键：移动（相机相对方向）
- `Shift`：跑（6 m/s），松开为走（2.2 m/s）
- 鼠标左键拖拽：转视角；滚轮：拉近拉远

## URL 参数（截图/证据用）

| 参数 | 作用 |
|---|---|
| `?demo=walk` | 自动前进，输出 WALK 状态 |
| `?demo=run` | 自动奔跑 |
| `?lod=1` / `?lod=2` | 装载 LOD1 / LOD2 替换 LOD0 |
| `?mute=1` | 静音（总线拉到 0，仍会建图） |
| `?amb=0` | 关掉森林环境音 |
| `?voice=alan-greeting-01` | 首次点击/按键后播这句 NPC 台词（试听配音） |
| `?audiotest=1` | 走真实 `play()` 路径并显示读数：ready/state/played/rejected/live/**mp3 加载数**/环境音 |

## 音频：mp3 优先，合成兜底

- 音效原本全部是 `src/audio.js` 里 WebAudio 现场合成的（`SOUNDS` 23 键 + `amb_forest_day/night` 环境音）。
  现在**同一个 `play(name)` 先找 `public/audio/sfx/<name>.mp3`**：文件在播文件，没导出、404 或解码失败就落回合成，
  调用方（`main.js`）一行都不用改。
- 文件由 `D:\ai\建模\audio-gen` 生成（ElevenLabs 免费档音效 + Edge 神经语音配音），导出命令：

  ```
  cd D:\ai\建模\audio-gen
  python scripts/export_game_audio.py       # 复制到 web-preview/public/audio
  python scripts/export_game_audio.py --clean --take 2   # 重来一遍，优先用 take2
  ```

  当前已导出 **27 条音效 + 24 条台词（3 个 NPC），1.6 MB**，索引在 `public/audio/index.json`。
- 环境音在首次点击/按键（AudioContext 解锁）时淡入 2.5s 循环播放 `amb_forest_day`（0.18 增益）。
- NPC 台词：`gameAudio.speak(npc, line)`，line 就是文件名（不含 .mp3）。控制台里可直接试：

  ```js
  gameAudio.speak('alan', 'alan-greeting-01')   // 守林人·阿岚
  gameAudio.speak('lu', 'lu-trade-03')          // 拾荒铁匠·老鲁
  gameAudio.speak('seer', 'seer-death-07')      // 预兆者
  gameAudio.startAmbience('amb_forest_night', { gain: 0.22 })
  gameAudio.stopAmbience()
  gameAudio.stats()                             // { files: {loaded, failed, dead}, ambience, voiceLines, ... }
  ```

  一条台词同一时刻只响一条（新的会打断上一条），距离衰减与音效同口径。游戏本体还没有 NPC 系统，
  所以这里只接线到 API 层，等 NPC 落地时直接调。
- 回归：`node test/audio.mjs`（30 项，含假 AudioContext + 假 fetch 覆盖「文件在/文件 404/未导出」三种路径）。

## 已验证

- `DragonMan_Game.glb` / `_LOD1` / `_LOD2` 三个文件都能加载、播放 `Idle_Lively`（4.03s）、阴影正常
- 朝向 +Z、脚底 y=0、站立身高 2.010 m（旧版 2.7 m 是卷起尾巴的顶端），导入即站立在地面，无需改坐标系或缩放
- 角色移动时模型朝移动方向转身（`Object3D.lookAt` 系 +Z 语义，与资产朝向一致）
- LOD0 53,012 三角 / LOD2 11,655 三角（HUD 里 tri 数是渲染三角形数，含阴影 pass，约为面数 ×2）

## 已知限制（不是 bug，是这版验证的范围）

- **只有 Idle 动画**：走/跑是位移驱动，没有 walk/run 动作，所以腿是滑的（这也是当前资产最大的缺口）
- **没有物理**：地面是平面，没有重力、碰撞、斜坡、台阶
- **尾巴挡镜头**：尾巴向 -Z 伸 1.6m、整体占地约 2.5 × 2.7m，默认相机（后左 3/4、距离 4.9m、俯角 15°）
  在转身时会被尾巴扫到画面；正式第三人称相机需要更高、更远，或加弹簧臂碰撞
- 没有 LOD 自动切换、没有后处理、没有动画状态机（`AnimationMixer` 直接播单条 clip）

截图：`shot-idle.png` / `shot-run.png` / `shot-lod2.png`（Edge headless，1600×900，SwiftShader 软渲染）
