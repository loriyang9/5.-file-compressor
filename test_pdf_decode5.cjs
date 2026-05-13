const { decodePDFRawStream } = require('pdf-lib');
const s = decodePDFRawStream({ dict: { lookup: () => undefined }, contents: new Uint8Array([1, 2, 3]) });
console.log(typeof s.getBytes);
