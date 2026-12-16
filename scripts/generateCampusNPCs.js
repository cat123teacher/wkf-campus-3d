import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'models', 'npcs');

const TEXT_TO_3D_API = 'https://api.meshy.ai/openapi/v2/text-to-3d';
const RIGGING_API = 'https://api.meshy.ai/openapi/v1/rigging';
const POLL_INTERVAL_MS = 10_000;

/**
 * 4 Core Campus NPCs (Strict Symmetrical A-Pose, Realistic PBR, ~8000 polys, No bulky backpack)
 */
const NPC_SPECS = [
  {
    id: 'npc_boy',
    filename: 'npc_boy_walk.glb',
    label: '男學生（正式校服）',
    heightMeters: 1.32,
    prompt:
      'Realistic Hong Kong junior academy male student 3D game character standing in strict symmetrical neutral A-pose, neat dark brown-black hair, wearing a crisp white long-sleeve collared uniform dress shirt with a colorful emblem badge on the left chest pocket, a dark navy blue necktie with two diagonal orange stripes, tailored dark navy blue long uniform trousers, and black leather formal shoes, clean low-poly game-ready topology, realistic fabric PBR textures',
  },
  {
    id: 'npc_girl',
    filename: 'npc_girl_walk.glb',
    label: '女學生（正式格仔裙校服）',
    heightMeters: 1.28,
    prompt:
      'Realistic Hong Kong junior academy female student 3D game character standing in strict symmetrical neutral A-pose, neat dark brown-black hair in twin braids, wearing a crisp white collared uniform blouse with blue-green-white plaid trim on collar and cuffs, a colorful emblem badge on the left chest, a blue-green-white tartan plaid ribbon bow tie at the collar, a modest knee-length pleated A-line tartan plaid uniform skirt in blue green and white with thin red lines, white socks, and black formal Mary Jane shoes, clean low-poly game-ready topology, realistic fabric PBR textures',
  },
  {
    id: 'npc_teacher',
    filename: 'npc_teacher_walk.glb',
    label: '老師',
    heightMeters: 1.65,
    prompt:
      'A realistic Hong Kong primary school female teacher in her 30s standing in strict symmetrical A-pose, neat shoulder-length black hair, wearing a smart casual light blue collared blouse, dark grey trousers, a staff lanyard around her neck, and flat shoes, arms slightly away from body, legs slightly apart, clean game-ready topology, realistic PBR textures',
  },
  {
    id: 'npc_principal',
    filename: 'npc_principal_walk.glb',
    label: '校長',
    heightMeters: 1.72,
    prompt:
      'A realistic friendly Hong Kong primary school principal in his 50s standing in strict symmetrical A-pose, neat short hair with subtle grey temples, wearing a formal dark navy suit blazer over a white dress shirt, dark trousers, and black leather shoes, arms slightly away from body, legs slightly apart, clean game-ready topology, realistic PBR textures',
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
    if (arg.startsWith('--only=')) only = arg.slice('--only='.length).trim();
    else if (arg === '--only' && argv[i + 1]) only = argv[++i].trim();
    else if (arg === '--force') force = true;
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
    const err = new Error(`Meshy API HTTP ${res.status}: ${data.message || data.error || text}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function pollTask(url, stageLabel) {
  let attempt = 0;
  while (true) {
    attempt += 1;
    const task = await meshyRequest(url, { method: 'GET' });
    const status = task.status;
    const progress = task.progress ?? 0;
    console.log(`  [${stageLabel}] #${attempt} status=${status} (${progress}%)`);
    if (status === 'SUCCEEDED') return task;
    if (status === 'FAILED' || status === 'EXPIRED' || status === 'CANCELED') {
      const reason = task.task_error?.message || JSON.stringify(task.task_error || {});
      throw new Error(`${stageLabel} 失敗 (${status}): ${reason}`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

async function createPreviewTask(prompt) {
  const payload = {
    mode: 'preview',
    prompt,
    art_style: 'realistic',
    pose_mode: 'a-pose',
    should_remesh: true,
    target_polycount: 8000,
  };
  try {
    const data = await meshyRequest(TEXT_TO_3D_API, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.result;
  } catch (err) {
    if (err.status === 400 || err.status === 422) {
      console.log('   ℹ️  重試建立 Preview（略過可選參數 pose_mode）...');
      delete payload.pose_mode;
      const data = await meshyRequest(TEXT_TO_3D_API, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return data.result;
    }
    throw err;
  }
}

async function generateOneNPC(spec, { force }) {
  const destPath = path.join(OUTPUT_DIR, spec.filename);
  if (!force && fs.existsSync(destPath)) {
    const sizeMB = (fs.statSync(destPath).size / (1024 * 1024)).toFixed(2);
    console.log(`⏭️  跳過 ${spec.id} (${spec.label})：檔案已存在 (${destPath}, ${sizeMB} MB)`);
    return;
  }

  console.log(`\n🚀 開始生成角色：${spec.id} — ${spec.label} (height: ${spec.heightMeters}m)`);

  // Stage 1: Preview
  console.log('   Step 1/4: 建立 Preview 任務 (realistic, a-pose, ~8000 polys)...');
  const previewTaskId = await createPreviewTask(spec.prompt);
  console.log(`   Preview Task ID: ${previewTaskId}`);
  await pollTask(`${TEXT_TO_3D_API}/${previewTaskId}`, `${spec.id} Preview`);

  // Stage 2: Refine with PBR
  console.log('   Step 2/4: 建立 Refine 任務 (enable_pbr: true)...');
  const refineRes = await meshyRequest(TEXT_TO_3D_API, {
    method: 'POST',
    body: JSON.stringify({
      mode: 'refine',
      preview_task_id: previewTaskId,
      enable_pbr: true,
    }),
  });
  const refineTaskId = refineRes.result;
  console.log(`   Refine Task ID: ${refineTaskId}`);
  await pollTask(`${TEXT_TO_3D_API}/${refineTaskId}`, `${spec.id} Refine`);

  // Stage 3: Auto-Rigging API v1
  console.log(`   Step 3/4: 呼叫 Auto-Rigging API (height_meters: ${spec.heightMeters})...`);
  const rigRes = await meshyRequest(RIGGING_API, {
    method: 'POST',
    body: JSON.stringify({
      input_task_id: refineTaskId,
      height_meters: spec.heightMeters,
    }),
  });
  const rigTaskId = rigRes.result;
  console.log(`   Rigging Task ID: ${rigTaskId}`);
  const rigTask = await pollTask(`${RIGGING_API}/${rigTaskId}`, `${spec.id} Auto-Rigging`);

  // Stage 4: Download walking_glb_url
  const walkUrl =
    rigTask.result?.basic_animations?.walking_glb_url || rigTask.result?.rigged_character_glb_url;
  if (!walkUrl) {
    throw new Error(`Auto-Rigging 未回傳 walking_glb_url: ${JSON.stringify(rigTask.result)}`);
  }

  console.log(`   Step 4/4: 下載帶骨架行走動畫 -> ${spec.filename}...`);
  const res = await fetch(walkUrl);
  if (!res.ok) throw new Error(`下載失敗: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buf);
  const sizeMB = (buf.length / (1024 * 1024)).toFixed(2);
  console.log(`✅ 完成！已儲存至 ${destPath} (${sizeMB} MB)`);
}

async function main() {
  const { only, force } = parseArgs(process.argv.slice(2));

  if (!process.env.MESHY_API_KEY || !process.env.MESHY_API_KEY.trim()) {
    console.error('❌ 找不到環境變數 MESHY_API_KEY，請確認專案根目錄的 .env 設定。');
    process.exit(1);
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  let targets = NPC_SPECS;
  if (only) {
    targets = NPC_SPECS.filter((n) => n.id === only);
    if (targets.length === 0) {
      console.error(`❌ 找不到名為 "${only}" 的角色。可用角色 ID：`);
      NPC_SPECS.forEach((n) => console.error(`   - ${n.id} (${n.label})`));
      process.exit(1);
    }
    console.log(`🎯 單一角色模式：${only}${force ? ' (--force 強制覆蓋)' : ''}`);
  } else {
    console.log(`📦 全校 NPC 批量生成模式：共 ${targets.length} 位角色${force ? ' (--force)' : ''}`);
  }

  for (const spec of targets) {
    try {
      await generateOneNPC(spec, { force });
    } catch (err) {
      console.error(`❌ 生成 ${spec.id} 失敗：${err.message}`);
      if (only) process.exit(1);
    }
  }

  console.log('\n🎉 校園 NPC 角色生成完畢！重新整理 http://localhost:5173/ 即可載入新模型。');
}

main();
