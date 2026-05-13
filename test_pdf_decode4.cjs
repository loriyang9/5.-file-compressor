const { decodePDFRawStream } = require('pdf-lib');
console.log(decodePDFRawStream({ dict: { lookup: () => undefined }, contents: new Uint8Array([1, 2, 3]) }));
