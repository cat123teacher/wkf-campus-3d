import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'models');

const API_BASE = 'https://api.meshy.ai/openapi/v2/text-to-3d';
const POLL_INTERVAL_MS = 10_000;

/**
 * 校園核心 3D 模型生成清單（Meshy AI Text-to-3D v2: Preview -> Refine + PBR）
 */
const MODEL_LIST = [
  {
    name: 'atrium_trophy_cabinet',
    prompt:
      'Realistic school wooden glass trophy display cabinet, warm oak frame, transparent glass doors, filled with shiny gold and silver trophies, modern Hong Kong school style, PBR textures',
  },
  {
    name: 'stanchion_rope',
    prompt:
      'Single realistic brushed silver stainless steel stanchion post with a draped gold braided velvet barrier rope, metallic PBR textures',
  },
  {
    name: 'soccer_goal',
    prompt:
      'Realistic standard handball and mini soccer goal frame, white aluminum posts with white nylon mesh net, outdoor sports equipment, PBR textures',
  },
  {
    name: 'student_desk_set',
    prompt:
      'Realistic Hong Kong primary school student single wooden desk with light maple top, grey metal frame, paired with a blue plastic chair, PBR textures',
  },
  {
    name: 'library_bookshelf',
    prompt:
      'Realistic modern primary school double-sided low wooden library bookshelf, light birch wood, neatly filled with colorful children books, PBR textures',
  },
  {
    name: 'student_player',
    prompt:
      'A realistic 7-year-old Hong Kong primary school girl in A-pose, wearing a purple short-sleeve sports t-shirt, dark navy blue athletic shorts, white sneakers, and a school backpack, game-ready character, PBR textures',
  },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs(argv) {
  let only = null;
  let force = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--only=')) {
      only = arg.slice('--only='.length).trim();
    } else if (arg === '--only' && argv[i + 1]) {
      only = argv[++i].trim();
    } else if (arg === '--force') {
      force = true;
    }
  }
  return { only, force };
}

async function meshyRequest(url, options = {}) {
  const apiKey = process.env.MESHY_API_KEY?.trim();
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    throw new Error(`Meshy API HTTP ${res.status}: ${data.message || data.error || text}`);
  }
  return data;
}

async function createPreviewTask(prompt) {
  const data = await meshyRequest(API_BASE, {
    method: 'POST',
    body: JSON.stringify({
      mode: 'preview',
      prompt,
      art_style: 'realistic',
      should_remesh: true,
    }),
  });
  return data.result;
}

async function createRefineTask(previewTaskId) {
  const data = await meshyRequest(API_BASE, {
    method: 'POST',
    body: JSON.stringify({
      mode: 'refine',
      preview_task_id: previewTaskId,
      enable_pbr: true,
    }),
  });
  return data.result;
}

async function pollTaskUntilDone(taskId, stageLabel) {
  let attempt = 0;
  while (true) {
    attempt += 1;
    const task = await meshyRequest(`${API_BASE}/${taskId}`, { method: 'GET' });
    const status = task.status;
    const progress = task.progress ?? 0;

    console.log(`  [${stageLabel}] #${attempt} status=${status} (${progress}%)`);

    if (status === 'SUCCEEDED') {
      return task;
    }
    if (status === 'FAILED' || status === 'EXPIRED' || status === 'CANCELED') {
      const reason = task.task_error?.message || JSON.stringify(task.task_error || {});
      throw new Error(`${stageLabel} 任務失敗 (${status}): ${reason}`);
    }

    await sleep(POLL_INTERVAL_MS);
  }
}

async function downloadGlb(glbUrl, destPath) {
  const res = await fetch(glbUrl);
  if (!res.ok) {
    throw new Error(`下載 GLB 失敗: HTTP ${res.status}`);
  }
  const arrayBuffer = await res.arrayBuffer();
  fs.writeFileSync(destPath, Buffer.from(arrayBuffer));
}

async function processModel(item, { force }) {
  const destPath = path.join(OUTPUT_DIR, `${item.name}.glb`);

  // 防重複扣點檢查
  if (!force && fs.existsSync(destPath)) {
    const sizeKB = (fs.statSync(destPath).size / 1024).toFixed(1);
    console.log(`⏭️  跳過 ${item.name}：檔案已存在 (${destPath}, ${sizeKB} KB)`);
    return;
  }

  console.log(`\n🚀 開始生成模型：${item.name}`);
  console.log(`   Prompt: ${item.prompt}`);

  // Stage 1: Preview
  console.log('   Step 1/3: 建立 Preview 任務 (art_style: realistic)...');
  const previewTaskId = await createPreviewTask(item.prompt);
  console.log(`   Preview Task ID: ${previewTaskId}`);
  await pollTaskUntilDone(previewTaskId, 'Preview');

  // Stage 2: Refine with PBR
  console.log('   Step 2/3: 建立 Refine 任務 (enable_pbr: true)...');
  const refineTaskId = await createRefineTask(previewTaskId);
  console.log(`   Refine Task ID: ${refineTaskId}`);
  const refinedTask = await pollTaskUntilDone(refineTaskId, 'Refine');

  // Stage 3: Download GLB
  const glbUrl = refinedTask.model_urls?.glb;
  if (!glbUrl) {
    throw new Error(`Refine 完成但未回傳 model_urls.glb: ${JSON.stringify(refinedTask.model_urls)}`);
  }

  console.log('   Step 3/3: 下載 .glb 模型中...');
  await downloadGlb(glbUrl, destPath);
  const sizeMB = (fs.statSync(destPath).size / (1024 * 1024)).toFixed(2);
  console.log(`✅ 完成！已儲存至 ${destPath} (${sizeMB} MB)`);
}

async function main() {
  const { only, force } = parseArgs(process.argv.slice(2));

  if (!process.env.MESHY_API_KEY || !process.env.MESHY_API_KEY.trim()) {
    console.error('❌ 找不到環境變數 MESHY_API_KEY！');
    console.error('   請在專案根目錄的 .env 檔案中加入：');
    console.error('   MESHY_API_KEY=msy_你的API金鑰');
    process.exit(1);
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  let targets = MODEL_LIST;
  if (only) {
    targets = MODEL_LIST.filter((m) => m.name === only);
    if (targets.length === 0) {
      console.error(`❌ 找不到名為 "${only}" 的模型。可用模型清單：`);
      MODEL_LIST.forEach((m) => console.error(`   - ${m.name}`));
      process.exit(1);
    }
    console.log(`🎯 單一測試模式：僅生成 ${only}`);
  } else {
    console.log(`📦 批量模式：共檢查 ${targets.length} 個校園 3D 模型`);
  }

  for (const item of targets) {
    try {
      await processModel(item, { force });
    } catch (err) {
      console.error(`❌ 生成 ${item.name} 發生錯誤：${err.message}`);
      if (only) process.exit(1);
    }
  }

  console.log('\n🎉 腳本執行完畢！重新整理瀏覽器 (http://localhost:5173/) 即可載入新模型。');
}

main();
