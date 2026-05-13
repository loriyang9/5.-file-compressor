const { PDFDocument, PDFName, PDFRawStream, PDFDict } = require('pdf-lib');
async function run() {
  const doc = await PDFDocument.create();
  const dict = doc.context.obj({ Subtype: 'Image' });
  const stream = PDFRawStream.of(dict, new Uint8Array([1, 2, 3]));
  console.log('contents type:', typeof stream.contents);
}
run();
