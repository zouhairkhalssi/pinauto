/**
 * Run this on your computer to analyze images with AI and add them to the queue.
 * Usage: node generate-pins.js
 * It will ask you for your Etsy URL, then process all images in the 'uploads' folder.
 */

const fetch    = require('node-fetch');
const fs       = require('fs');
const path     = require('path');
const readline = require('readline');

const PINS_FILE    = path.join(__dirname, 'queue',   'pins.json');
const UPLOADS_DIR  = path.join(__dirname, 'uploads');
const CONFIG_FILE  = path.join(__dirname, 'queue',   'config.json');

function getPins()      { try { return JSON.parse(fs.readFileSync(PINS_FILE, 'utf8'));  } catch { return []; } }
function getConfig()    { try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));} catch { return {}; } }
function savePins(p)    { fs.writeFileSync(PINS_FILE,  JSON.stringify(p, null, 2)); }
function saveConfig(c)  { fs.writeFileSync(CONFIG_FILE, JSON.stringify(c, null, 2)); }
function nextId(pins)   { return pins.length ? Math.max(...pins.map(p => p.id)) + 1 : 1; }

function ask(rl, q) {
  return new Promise(resolve => rl.question(q, resolve));
}

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let cfg  = getConfig();

  console.log('\n🧶 Pinterest Pin Generator\n');

  // Get/confirm API key
  if (!cfg.anthropicKey) {
    cfg.anthropicKey = await ask(rl, 'Anthropic API key (sk-ant-...): ');
    saveConfig(cfg);
  }

  const etsyUrl    = await ask(rl, 'Etsy listing URL: ');
  const productDesc = await ask(rl, 'Product description (optional, press Enter to skip): ');
  const intervalHrs = parseFloat((await ask(rl, 'Hours between pins? (default 4): ')) || '4');
  rl.close();

  // Find images in uploads/
  const validExts = ['.jpg', '.jpeg', '.png', '.webp'];
  const files = fs.readdirSync(UPLOADS_DIR)
    .filter(f => validExts.includes(path.extname(f).toLowerCase()))
    .filter(f => !f.startsWith('.'));

  if (!files.length) {
    console.log('\n❌ No images found in the uploads/ folder.');
    console.log('   Add your .jpg / .png images there and run again.\n');
    process.exit(1);
  }

  console.log(`\nFound ${files.length} image(s). Generating pins with AI...\n`);

  const pins = getPins();
  const now  = Math.floor(Date.now() / 1000);
  const latestScheduled = pins
    .filter(p => p.status === 'ready' && p.scheduledAt)
    .reduce((max, p) => Math.max(max, p.scheduledAt), now);
  const batchStart = Math.max(latestScheduled, now) + 60;

  for (let i = 0; i < files.length; i++) {
    const file    = files[i];
    const imgPath = path.join(UPLOADS_DIR, file);
    const imgB64  = fs.readFileSync(imgPath).toString('base64');
    const ext     = file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

    process.stdout.write(`  [${i+1}/${files.length}] ${file} ... `);

    let title = '', description = '', hashtags = [], status = 'ready';

    try {
      const prompt = `You are a Pinterest SEO expert for an Etsy crochet pattern shop.
Analyze this crochet image and write a unique Pinterest pin.

Etsy listing URL: ${etsyUrl}
${productDesc ? 'Product context: ' + productDesc : ''}
Image ${i + 1} of ${files.length} — make this pin unique from others (vary angle, hook, audience, benefit).

Respond ONLY with valid JSON (no markdown, no code fences):
{"title":"compelling title max 100 chars","description":"description max 480 chars, include Etsy URL near end, warm crochet tone","hashtags":["10","to","15","tags","without","hash"]}`;

      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type':      'application/json',
          'x-api-key':         cfg.anthropicKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model:      'claude-sonnet-4-20250514',
          max_tokens: 1000,
          messages: [{ role: 'user', content: [
            { type: 'image', source: { type: 'base64', media_type: ext, data: imgB64 } },
            { type: 'text', text: prompt }
          ]}]
        })
      });

      const data = await r.json();
      if (!r.ok) throw new Error(data.error?.message || 'API error');
      const json = JSON.parse(data.content[0].text.replace(/```json|```/g,'').trim());
      title       = json.title       || '';
      description = json.description || '';
      hashtags    = json.hashtags    || [];
      console.log('✅');
    } catch (e) {
      console.log('❌ ' + e.message);
      title  = 'Error: ' + e.message;
      status = 'error';
    }

    const allIds = [...pins, ...pins.slice(-i)];
    const pin = {
      id:          nextId([...pins]),
      imagePath:   'uploads/' + file,
      etsyUrl,
      title,
      description,
      hashtags,
      status,
      error:       status === 'error' ? title : null,
      pinId:       null,
      createdAt:   now,
      scheduledAt: batchStart + i * intervalHrs * 3600,
      postedAt:    null
    };
    pins.push(pin);
  }

  savePins(pins);

  console.log(`\n✅ Done! ${files.length} pins added to queue/pins.json`);
  console.log('\nNow commit and push everything to GitHub:');
  console.log('  git add .');
  console.log('  git commit -m "Add new pins"');
  console.log('  git push\n');
  console.log('GitHub Actions will post them automatically on schedule!');
  console.log('You can also trigger manually: GitHub → Actions → Post Pinterest Pin → Run workflow\n');
}

main().catch(e => { console.error(e); process.exit(1); });
