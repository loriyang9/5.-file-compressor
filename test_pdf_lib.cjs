const { PDFDocument, PDFName, PDFRawStream } = require('pdf-lib');
async function run() {
  const doc = await PDFDocument.create();
  const dict = doc.context.obj({ Subtype: 'Image' });
  console.log('get:', typeof dict.get);
  console.log('lookup:', typeof dict.lookup);
}
run();
