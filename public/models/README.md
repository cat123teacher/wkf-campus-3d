# 外部 3D 模型（.glb）與 HDRI 替換指南

本專案已內建 **`GLTFLoader` + `DRACOLoader` + `RGBELoader`** 與自動降級機制（Procedural PBR Fallback）。
在尚未放入任何外部 `.glb` 檔案前，系統會自動渲染高精度程式化 PBR 替代模型，**不會報錯**；只要您將 Meshy AI（或 Blender / Sketchfab）生成的 `.glb` 模型依下方檔名放入本資料夾（`/public/models/`），重新整理瀏覽器即會自動無縫替換！

---

## 1. 支援的 `.glb` 模型檔名清單

請將檔案直接放進 `public/models/` 資料夾中：

| 檔名（放置於 `public/models/`） | 對應校園位置與用途 | 建議原始高度 / 尺寸（1 Unit = 1m） |
| :--- | :--- | :--- |
| `student_player.glb` | 主角（穿紫色運動服、深藍短褲、白波鞋、背書包的小學生） | 身高約 `1.45m`，腳底對齊 `Y = 0`，面向 `+Z` |
| `atrium_trophy_cabinet.glb` | 地下中央有蓋中庭 — 橘木色玻璃獎盃展示櫃 | 寬 `3.6m` × 高 `2.7m` × 深 `0.75m` |
| `soccer_goal.glb` | 東面草地足球場 — 南北兩端標準手球/足球龍門架 | 寬 `3.4m` × 高 `2.15m` × 深 `1.15m` |
| `student_desk_set.glb` | 教學樓課室 / 走廊 — 學生課桌椅組 | 寬 `0.7m` × 高 `0.75m` |
| `library_bookshelf.glb` | 一樓圖書館及資源中心 — 木質書架 | 寬 `2.4m` × 高 `2.0m` × 深 `0.45m` |
| `basketball_hoop.glb` | 西面標準戶外籃球場 — 透明玻璃籃板籃球架 | 總高約 `3.9m`，籃圈高 `3.05m` |

### 選配：真實 HDRI 天空環境光反射
- 您亦可放入一張晴天 HDRI（例如從 Poly Haven 下載 1K/2K 解析度），命名為：
  - `public/models/sky_hk.hdr`
- 系統啟動時會自動透過 `RGBELoader` 載入作為全域反射光；若未放入則自動採用程式化香港晴天物理天空（PMREM）。

---

## 2. 如何微調縮放比例（Scale）、高度偏移與朝向？

所有外部模型的載入路徑、縮放與朝向參數都集中管理在：
👉 **`src/modelLoader.js`** 頂部的 `MODEL_CONFIG` 物件：

```js
export const MODEL_CONFIG = {
  student_player: {
    url: '/models/student_player.glb',
    scale: 1.0,       // 若 Meshy AI 模型過大或過小，修改這裡（例如 0.85 或 1.3）
    yOffset: 0,       // 若模型浮空或陷地，調整 Y 軸偏移（單位：公尺）
    rotationY: 0,     // 若角色面向相反，改為 Math.PI
  },
  atrium_trophy_cabinet: {
    url: '/models/atrium_trophy_cabinet.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  // ...其餘模型同理
};
```

## 3. Meshy AI 匯出最佳實踐建議
1. **格式**：選擇 **GLB**（包含嵌入 PBR 貼圖），建議面數控制在 `10k–30k` 三角面以兼顧手機瀏覽器流暢度。
2. **軸心點（Pivot）**：盡量將模型底部中心設在原點 `(0, 0, 0)`；若匯出時中心在模型正中，只要在 `MODEL_CONFIG` 設定 `yOffset`（約為高度的一半）即可完美貼地。
3. **動畫（主角模型）**：若 `student_player.glb` 內含骨骼走路動畫（例如 Mixamo / Meshy Auto-Rigging），程式會自動透過 `THREE.AnimationMixer` 偵測並於主角移動時播放第一個動畫軌道。
