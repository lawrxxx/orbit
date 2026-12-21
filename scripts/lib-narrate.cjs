// Cuts the kept scenes out of a recording one at a time (low memory), joins them,
// and places each voice line at the start of its scene. Used by demo-video-vo.cjs.
//   node scripts/lib-narrate.cjs <video.webm> <segments.json> <vo dir> <out.mp4>
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function narrate(video, segs, VO, mp4) {
  const dir = path.resolve(path.dirname(mp4), 'parts');
  fs.mkdirSync(dir, { recursive: true });
  const list = [];
  let at = 0;
  segs.forEach((s, i) => {
    const f = path.join(dir, `p${String(i).padStart(2, '0')}.mp4`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', s.start.toFixed(3), '-to', s.end.toFixed(3), '-i', video,
      '-vf', 'fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-an', f]);
    const d = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
    s.at = at; at += d;
    list.push(`file '${f}'`);
  });
  fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n'));
  const joined = path.join(dir, 'joined.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-c', 'copy', joined]);

  const inputs = ['-i', joined];
  let af = '', mix = '', n = 0;
  for (const s of segs) {
    const w = path.join(VO, s.key + '.wav');
    if (!fs.existsSync(w)) continue;
    inputs.push('-i', w); n++;
    const ms = Math.round((s.at + 0.3) * 1000);
    af += `[${n}:a]adelay=${ms}|${ms}[a${n}];`; mix += `[a${n}]`;
  }
  const dl = segs.find((s) => s.key === 'deadline');
  const font = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
  const label = dl ? `[0:v]drawtext=fontfile=${font}:text='2-minute wait cut':x=(w-tw)/2:y=h*0.06:fontsize=34:fontcolor=0x183d32:box=1:boxcolor=0xf6f3ea@0.92:boxborderw=14:enable='between(t,${dl.at.toFixed(2)},${(dl.at + 2.5).toFixed(2)})'[v];` : '[0:v]null[v];';
  const fc = `${label}${af}${mix}amix=inputs=${n}:normalize=0:duration=longest,apad,loudnorm=I=-16:TP=-1.5[a]`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-t', at.toFixed(2),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', mp4]);
  return at;
}
module.exports = { narrate };
if (require.main === module) {
  const [video, segsFile, VO, out] = process.argv.slice(2);
  console.log('written', out, narrate(video, JSON.parse(fs.readFileSync(segsFile, 'utf8')), VO, out).toFixed(1) + 's');
}
