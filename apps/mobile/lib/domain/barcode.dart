/// Barcodes of products in shops. The same as packages/shared/src/domain/barcode.ts.
library;

/// A barcode in the one form it is kept and looked up in, 8 or 13 digits, or null when these digits
/// are no barcode. The last digit is worked out from the others, so a misread or mistyped code
/// shows itself here and never leads to somebody else's product.
String? barcodeOf(String text) {
  var code = text.replaceAll(RegExp(r'[\s-]'), '');
  if (!RegExp(r'^[0-9]{8,14}$').hasMatch(code) || RegExp(r'^0+$').hasMatch(code)) return null;
  if (code.length == 14 && code.startsWith('0')) code = code.substring(1);
  if (code.length == 12) code = '0$code';
  if (code.length != 8 && code.length != 13) return null;
  // From the end: every other digit counts three times, and the whole has to be a round number.
  var sum = 0;
  for (var index = 0; index < code.length; index++) {
    sum += int.parse(code[code.length - 1 - index]) * (index.isEven ? 1 : 3);
  }
  return sum % 10 == 0 ? code : null;
}
