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
  console.log(root);
})();
