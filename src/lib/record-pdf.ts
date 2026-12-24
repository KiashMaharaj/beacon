import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { type Packet } from './intake';
import { purposes } from './pack';

export async function recordPDF(packet: Packet) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.24, 0.21),
    muted = rgb(0.27, 0.36, 0.34),
    green = rgb(0.08, 0.32, 0.26);
  const title = packet.purpose ? purposes[packet.purpose].title : 'Pet records';
  doc.setTitle('Beacon | ' + title);
  let y = 0;
  function newPage() {
    const pg = doc.addPage([595, 842]);
    pg.drawRectangle({ x: 0, y: 751, width: 595, height: 91, color: green });
    pg.drawText('BEACON    /    PET RECORDS', {
      x: 42,
      y: 808,
      size: 10,
      font: bold,
      color: rgb(0.83, 0.94, 0.86),
    });
    pg.drawText(title, { x: 42, y: 773, size: 25, font: bold, color: rgb(1, 1, 1) });
    pg.drawText('Owner supplied. Review original documents with the provider.', {
      x: 42,
      y: 29,
      size: 10,
      font: regular,
      color: muted,
    });
    pg.drawText(String(doc.getPageCount()), { x: 533, y: 29, size: 10, font: bold, color: ink });
    y = 720;
    return pg;
  }
  let page = newPage();
  function write(value: string, size = 12, strong = false, shade = ink) {
    const font = strong ? bold : regular;
    const draw = (line: string) => {
      if (y < 64) page = newPage();
      page.drawText(line, { x: 42, y, size, font, color: shade });
      y -= size + 6;
    };
    for (const paragraph of value.replace(/\t/g, '    ').split(/\r?\n/)) {
      let line = '';
      for (const token of paragraph.split(/(\s+)/)) {
        if (font.widthOfTextAtSize(line + token, size) > 509 && line) {
          draw(line.trimEnd());
          line = '';
        }
        for (const char of token) {
          if (font.widthOfTextAtSize(line + char, size) > 509) {
            draw(line);
            line = '';
          }
          line += char;
        }
      }
      draw(line);
    }
  }
  function label(name: string) {
    y -= 12;
    if (y < 118) page = newPage();
    write(name, 12, true, green);
  }
  write(packet.pet, 20, true);
  for (const a of packet.answers ?? []) {
    label(a.item);
    write(a.answer);
  }
  if (packet.details.length) {
    label('Pet details');
    packet.details.forEach((d) => write(d));
  }
  if (packet.dates.length) {
    label('Care timeline');
    packet.dates.forEach((d) => write(d));
  }
  if (packet.note) {
    label('Message from the owner');
    write(packet.note);
  }
  if (packet.photos.length) {
    label('Attachments');
    packet.photos.forEach((p, i) => write(i + 1 + '. ' + p.title));
  }
  for (const photo of packet.photos) {
    page = newPage();
    write(photo.title, 15, true);
    const image = await doc.embedJpg(photo.image);
    const { width, height } = image.scaleToFit(511, y - 65);
    page.drawImage(image, { x: (595 - width) / 2, y: y - height - 7, width, height });
  }
  return new File(
    [new Uint8Array(await doc.save())],
    'Beacon-' + title.replaceAll(' ', '-') + '.pdf',
    { type: 'application/pdf' },
  );
}
