// CASE-105  GCash Receipt Reference Read by OCR
// Module: Revenue and Coin Purchase    Function: Upload GCash Receipt
//
// Player uploads a screenshot of the GCash receipt.
// Expected: the 13-digit reference number and the amount are read from
// the text, including the digit look-alikes OCR commonly produces, so the
// form can be filled in for the player.

const { extractReference, extractAmount, looksLikeGcash } = require('../services/receiptOcr.service');

const RECEIPT = `GCash
Sent via GCash
JU*N D*** C.
+63 917 *** 4821
Amount 30.00
Total Amount Sent ₱30.00
Ref No. 9012 345 678901 Nov 30, 2026 10:22 PM`;

test('CASE-105: the reference and amount are read from a GCash receipt', () => {
  expect(extractReference(RECEIPT)).toBe('9012345678901');
  expect(extractAmount(RECEIPT)).toBe(30);
  expect(looksLikeGcash(RECEIPT)).toBe(true);
});

test('CASE-105 (b): letters OCR mistakes for digits are corrected inside the reference', () => {
  expect(extractReference('Ref No. 9O12 345 6789Ol')).toBe('9012345678901');
});

test('CASE-105 (c): a reference split onto the next line is still found', () => {
  expect(extractReference('Ref. No.\n5012 876 543210')).toBe('5012876543210');
});

test('CASE-105 (d): nothing is invented when the receipt has no reference', () => {
  expect(extractReference('Sent via GCash\nAmount 30.00')).toBeNull();
});

test('CASE-105 (e): amounts with thousands separators are read whole', () => {
  expect(extractAmount('Total Amount Sent ₱1,200.00')).toBe(1200);
});
