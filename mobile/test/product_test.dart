import 'package:erp_oganic_farm/models/product.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, dynamic> row({String category = 'vegetable', Object onHand = 18.5, Object? low = false, bool negative = false}) => {
  'id': 7,
  'category': category,
  'name': 'กรีนโอ๊ค',
  'unit': 'กก.',
  'reorder_point': 5,
  'on_hand': onHand,
  'is_low': low,
  'is_negative': negative,
  'is_masked': false,
  'decrypt_failed': false,
};

void main() {
  test('reads an API row', () {
    final p = Product.fromJson(row(onHand: 12));
    expect(p.id, 7);
    expect(p.onHand, 12.0);
    expect(p.reorderPoint, 5.0);
    expect(p.isLow, isFalse);
  });

  test('groups API categories into the three filter chips', () {
    ProductGroup group(String c) => Product.fromJson(row(category: c)).group;
    expect(group('vegetable'), ProductGroup.produce);
    for (final c in ['fertilizer', 'chemical', 'blend']) {
      expect(group(c), ProductGroup.input);
    }
    expect(group('seed'), ProductGroup.material);
    expect(group('other'), ProductGroup.material);
  });

  test('negative wins over low', () {
    expect(Product.fromJson(row()).level, StockLevel.normal);
    expect(Product.fromJson(row(low: true)).level, StockLevel.low);
    expect(Product.fromJson(row(low: true, negative: true)).level, StockLevel.negative);
    expect(Product.fromJson(row(low: null)).level, StockLevel.normal);
  });

  test('formats quantities with up to three decimals and thousands separators', () {
    expect(formatQuantity(18.5), '18.5');
    expect(formatQuantity(2), '2');
    expect(formatQuantity(1234.5), '1,234.5');
    expect(formatQuantity(-3), '-3');
    expect(formatQuantity(0.1234), '0.123');
  });
}
