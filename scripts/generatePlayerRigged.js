import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'models');

const TEXT_TO_3D_API = 'https://api.meshy.ai/openapi/v2/text-to-3d';
const RIGGING_API = 'https://api.meshy.ai/openapi/v1/rigging';
const POLL_INTERVAL_MS = 10_000;

/**
 * Dual-Protagonist Rigged Character Specs (Boy 1.30m & Girl 1.25m, Formal HK Uniform)
 * Usage:
 *   node scripts/generatePlayerRigged.js --only=boy
 *   node scripts/generatePlayerRigged.js --only=girl
 *   node scripts/generatePlayerRigged.js --only=boy --force
 *   node scripts/generatePlayerRigged.js
 */
const PLAYER_SPECS = [
  {
    id: 'boy',
    label: '男主角（正式校服）',
    heightMeters: 1.30,
    walkFile: 'student_player_boy_walk.glb',
    runFile: 'student_player_boy_run.glb',
    prompt:
      'Realistic Hong Kong junior academy male student 3D game character standing in strict symmetrical neutral A-pose, neat short dark brown-black hair, friendly smiling face, wearing a crisp white long-sleeve collared uniform dress shirt with a colorful emblem badge and blue-green plaid trim on the left chest pocket, a dark navy blue necktie with two diagonal orange stripes, tailored dark navy blue long uniform trousers, and black leather formal school shoes, clean game-ready topology, realistic fabric PBR textures',
  },
  {
    id: 'girl',
    label: '女主角（正式格仔裙校服）',
    heightMeters: 1.25,
    walkFile: 'student_player_girl_walk.glb',
    runFile: 'student_player_girl_run.glb',
    prompt:
      'Realistic Hong Kong junior academy female student 3D game character standing in strict symmetrical neutral A-pose, neat dark brown-black hair tied in twin braids, friendly smiling face, wearing a crisp white collared uniform blouse with rounded collar and sleeve cuffs edged in blue-green plaid trim, a colorful emblem badge on the left chest, a blue-green-white tartan plaid ribbon bow tie, a modest knee-length pleated A-line tartan plaid uniform skirt in blue, green, and white with thin red lines, white socks, and black leather Mary Jane school shoes, clean game-ready topology, realistic fabric PBR textures',
  },
  {
    id: 'boy_pe',
    label: '男主角（紫色運動服）',
    heightMeters: 1.30,
    walkFile: 'student_player_boy_pe_walk.glb',
    runFile: 'student_player_boy_pe_run.glb',
    prompt:
      'A realistic 8-year-old Hong Kong primary school boy standing in strict symmetrical A-pose, neat short dark brown-black hair, friendly smiling face, wearing a purple short-sleeve primary school PE sports polo shirt with a small colorful school crest badge on the left chest, dark navy blue athletic PE shorts, white ankle socks, and white sports sneakers, arms slightly away from body, legs slightly apart, clean low-poly game-ready topology, realistic fabric PBR textures',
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
    console.log(`  [${stageLabel}] #${attempt} status=${task.status} (${task.progress ?? 0}%)`);
    if (task.status === 'SUCCEEDED') return task;
    if (['FAILED', 'EXPIRED', 'CANCELED'].includes(task.status)) {
      throw new Error(`${stageLabel} 失敗 (${task.status}): ${JSON.stringify(task.task_error || {})}`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

async function downloadFile(url, destPath, label, force) {
  if (!url) return;
  if (!force && fs.existsSync(destPath)) {
    const sizeMB = (fs.statSync(destPath).size / (1024 * 1024)).toFixed(2);
    console.log(`⏭️  跳過 ${path.basename(destPath)}（已存在，${sizeMB} MB）`);
    return;
  }
  console.log(`   ⬇️  下載 ${label} -> ${path.basename(destPath)}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`下載 ${label} 失敗: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buf);
  console.log(`   ✅ 已儲存 ${destPath} (${(buf.length / (1024 * 1024)).toFixed(2)} MB)`);
}

async function createPreviewAPose(prompt) {
  const payload = {
    mode: 'preview',
    prompt,
    art_style: 'realistic',
    pose_mode: 'a-pose',
    should_remesh: true,
    target_polycount: 8000,
    target_polycount: 10000,
  };
  try {
    const data = await meshyRequest(TEXT_TO_3D_API, { method: 'POST', body: JSON.stringify(payload) });
    return data.result;
  } catch (err) {
    if (err.status === 400 || err.status === 422) {
      delete payload.pose_mode;
      const data = await meshyRequest(TEXT_TO_3D_API, { method: 'POST', body: JSON.stringify(payload) });
      return data.result;
    }
    throw err;
  }
}

async function generateOnePlayer(spec, { force }) {
  const walkDest = path.join(OUTPUT_DIR, spec.walkFile);
  const runDest = path.join(OUTPUT_DIR, spec.runFile);

  if (!force && fs.existsSync(walkDest) && fs.existsSync(runDest)) {
    console.log(`⏭️  跳過 ${spec.id} (${spec.label})：${spec.walkFile} 與 ${spec.runFile} 均已存在。`);
    return;
  }

  console.log(`\n🚀 開始生成主角：${spec.id} — ${spec.label} (height: ${spec.heightMeters}m)`);
  console.log('   Step 1/4: 建立 Preview 任務 (realistic, a-pose)...');
  const previewTaskId = await createPreviewAPose(spec.prompt);
  console.log(`   Preview Task ID: ${previewTaskId}`);
  await pollTask(`${TEXT_TO_3D_API}/${previewTaskId}`, `${spec.id} Preview`);

  console.log('   Step 2/4: 建立 Refine 任務 (enable_pbr: true)...');
  const refineRes = await meshyRequest(TEXT_TO_3D_API, {
    method: 'POST',
    body: JSON.stringify({ mode: 'refine', preview_task_id: previewTaskId, enable_pbr: true }),
  });
  const refineTaskId = refineRes.result;
  console.log(`   Refine Task ID: ${refineTaskId}`);
  await pollTask(`${TEXT_TO_3D_API}/${refineTaskId}`, `${spec.id} Refine`);

  console.log(`   Step 3/4: 呼叫 Auto-Rigging API (height_meters: ${spec.heightMeters})...`);
  const rigRes = await meshyRequest(RIGGING_API, {
    method: 'POST',
    body: JSON.stringify({ input_task_id: refineTaskId, height_meters: spec.heightMeters }),
  });
  const rigTaskId = rigRes.result;
  console.log(`   Rigging Task ID: ${rigTaskId}`);
  const rigTask = await pollTask(`${RIGGING_API}/${rigTaskId}`, `${spec.id} Auto-Rigging`);

  const anims = rigTask.result?.basic_animations || {};
  console.log('   Step 4/4: 下載帶骨架行走與跑步動畫...');
  await downloadFile(anims.walking_glb_url || rigTask.result?.rigged_character_glb_url, walkDest, 'Walk GLB', force);
  await downloadFile(anims.running_glb_url, runDest, 'Run GLB', force);
}

async function main() {
  const { only, force } = parseArgs(process.argv.slice(2));
  if (!process.env.MESHY_API_KEY?.trim()) {
    console.error('❌ 找不到環境變數 MESHY_API_KEY，請確認根目錄 .env 設定。');
    process.exit(1);
  }
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  let targets = PLAYER_SPECS;
  if (only) {
    targets = PLAYER_SPECS.filter((s) => s.id === only);
    if (targets.length === 0) {
      console.error(`❌ 無效參數 --only=${only}，請使用 --only=boy 或 --only=girl`);
      process.exit(1);
    }
  }

  for (const spec of targets) {
    await generateOnePlayer(spec, { force });
  }
  console.log('\n🎉 雙主角骨架與動畫生成完畢！重新整理 http://localhost:5173/ 即可體驗。');
}

main().catch((err) => {
  console.error(`\n❌ 執行失敗：${err.message}`);
  process.exit(1);
});
