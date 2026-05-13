const { PDFDocument, PDFName, PDFRawStream } = require('pdf-lib');
async function run() {
  const doc = await PDFDocument.create();
  const dict = doc.context.obj({ Subtype: 'Image' });
  console.log(typeof dict.get);
  console.log(typeof dict.lookup);
}
run();
