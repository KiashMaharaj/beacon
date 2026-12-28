// Run from the repo root before the Deno tests. Only generated pixels in a fresh directory.
const sharp = require('sharp'), fs = require('node:fs');
(async () => {
  const root = fs.mkdtempSync('/tmp/beacon-images-');
  for (const format of ['jpeg', 'png', 'webp']) {
    await sharp({ create: { width: 1600, height: 800, channels: 3, background: 'green' } })
      .withMetadata({
        orientation: 6,
        exif: {
          IFD0: { Artist: 'private fixture' },
          IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 2/1 3/1' },
        },
      })
      .toFormat(format).toFile(root + '/' + format);
  }
  const phone = require('node:crypto').randomBytes(4032*3024*3);
  for (const [name,quality] of [['camera-low',9],['camera-high',62]]) {
    await sharp(phone,{raw:{width:4032,height:3024,channels:3}})
      .withMetadata({orientation:6,exif:{IFD0:{Artist:'private fixture'}}})
      .jpeg({quality}).toFile(root+'/'+name);
  }
  for (const [name,width,height] of [['over-pixels',4096,3200],['over-width',4200,1600],['large-png',3000,2000],['progressive',4032,3024]]) {
    const image = sharp({create:{width,height,channels:3,background:'green'}});
    await (name==='large-png'?image.png():image.jpeg({progressive:name==='progressive'})).toFile(root+'/'+name);
  }
  const pixels = require('node:crypto').randomBytes(3468 * 4624 * 3);
  for (const [name,width,height] of [['portrait16',3468,4624],['landscape16',4624,3468]]) {
    await sharp(pixels,{raw:{width,height,channels:3}})
      .withMetadata({orientation:1,exif:{IFD0:{Artist:'private fixture'}}})
      .jpeg({quality:43}).toFile(root+'/'+name);
  }
  for (const [name,width,height] of [['near16',3469,4624],['taller16',3468,4625],['png16',3468,4624],['progressive16',3468,4624]]) {
    const image=sharp({create:{width,height,channels:3,background:'green'}});
    await (name==='png16'?image.png():image.jpeg({progressive:name==='progressive16'})).toFile(root+'/'+name);
  }
  console.log(root);
})();
