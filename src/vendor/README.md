# Vendored code

`qrcodegen.js` is the compiled output of Project Nayuki's QR Code generator
(TypeScript source: https://www.nayuki.io/page/qr-code-generator-library),
compiled with `tsc --target es2020 --module es2020` and with a single
`export { qrcodegen };` line appended so it can be imported as an ES module.

MIT License. Copyright (c) Project Nayuki. The full licence text is at the top
of `qrcodegen.js`. No other third-party code is used: everything else in this
project is written for the assignment.
