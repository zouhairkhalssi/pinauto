const fetch    = require('node-fetch');
const FormData = require('form-data');
const fs       = require('fs');
const path     = require('path');

const PINS_FILE = path.join(__dirname, 'queue', 'pins.json');

function getPins() {
  try { return JSON.parse(fs.readFileSync(PINS_FILE, 'utf8')); }
  catch { return []; }
}
function savePins(pins) {
  fs.writeFileSync(PINS_FILE, JSON.stringify(pins, null, 2));
}

async function run() {
  const pins = getPins();
  const now  = Math.floor(Date.now() / 1000);

  // Find next pin that is ready and due
  const idx = pins.findIndex(p => p.status === 'ready' && p.scheduledAt <= now);

  if (idx === -1) {
    console.log('No pins due right now. Next check in 4 hours.');
    const next = pins.filter(p => p.status === 'ready').sort((a,b) => a.scheduledAt - b.scheduledAt)[0];
    if (next) {
      const diff = next.scheduledAt - now;
      const h = Math.floor(diff/3600), m = Math.floor((diff%3600)/60);
      console.log(`Next pin due in ${h}h ${m}m: "${next.title}"`);
    }
    return;
  }

  const pin = pins[idx];
  console.log(`Posting pin ${pin.id}: "${pin.title}"`);

  // Read image file
  const imgPath = path.join(__dirname, pin.imagePath);
  if (!fs.existsSync(imgPath)) {
    console.error('Image file not found:', imgPath);
    pins[idx].status = 'error';
    pins[idx].error  = 'Image file not found: ' + pin.imagePath;
    savePins(pins);
    return;
  }

  const imgB64 = fs.readFileSync(imgPath).toString('base64');

  // 1 — Upload image to ImgBB
  let imageUrl = '';
  try {
    const form = new FormData();
    form.append('key',   process.env.IMGBB_KEY);
    form.append('image', imgB64);
    const r = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: form });
    const d = await r.json();
    if (!d.success) throw new Error(d.error?.message || 'ImgBB upload failed');
    imageUrl = d.data.url;
    console.log('Image uploaded to ImgBB:', imageUrl);
  } catch (e) {
    console.error('ImgBB error:', e.message);
    pins[idx].status = 'error';
    pins[idx].error  = 'ImgBB: ' + e.message;
    savePins(pins);
    process.exit(1);
  }

  // 2 — Post to Pinterest
  try {
    const hashStr = (pin.hashtags || []).map(t => '#' + t).join(' ');
    const body = {
      title:        pin.title,
      description:  pin.description + '\n\n' + hashStr,
      board_id:     process.env.BOARD_ID,
      link:         pin.etsyUrl,
      media_source: { source_type: 'image_url', url: imageUrl }
    };
    const r = await fetch('https://api.pinterest.com/v5/pins', {
      method:  'POST',
      headers: {
        Authorization:  'Bearer ' + process.env.PINTEREST_TOKEN,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.message || 'Pinterest error ' + r.status);

    pins[idx].status   = 'done';
    pins[idx].pinId    = d.id;
    pins[idx].postedAt = now;
    savePins(pins);
    console.log('✅ Pin posted! Pinterest ID:', d.id);
  } catch (e) {
    console.error('Pinterest error:', e.message);
    pins[idx].status = 'error';
    pins[idx].error  = 'Pinterest: ' + e.message;
    savePins(pins);
    process.exit(1);
  }
}

run().catch(e => { console.error(e); process.exit(1); });
