/// Stock item from GET /products. Categories and labels match the web app
/// (web/src/utils/itemCategories.js).
const productCategoryLabels = {
  'vegetable': 'ผลผลิต',
  'seed': 'เมล็ดพันธุ์',
  'fertilizer': 'ปุ๋ย',
  'chemical': 'สารเคมี',
  'blend': 'วัสดุผสม',
  'other': 'อื่น ๆ',
};

/// The three filter chips on the stock screen.
enum ProductGroup {
  produce('ผัก'),
  input('ปุ๋ย/ยา'),
  material('วัสดุ');

  const ProductGroup(this.label);
  final String label;
}

enum StockLevel { normal, low, negative }

class Product {
  const Product({
    required this.id,
    required this.name,
    required this.category,
    required this.unit,
    required this.onHand,
    this.reorderPoint,
    this.isLow = false,
    this.isNegative = false,
    this.isMasked = false,
    this.decryptFailed = false,
  });

  final int id;
  final String name, category, unit;
  final double onHand;
  final double? reorderPoint;
  final bool isLow, isNegative;

  /// True for the developer role: [name] is ciphertext.
  final bool isMasked;
  final bool decryptFailed;

  factory Product.fromJson(Map<String, dynamic> json) => Product(
    id: (json['id'] as num?)?.toInt() ?? 0,
    name: (json['name'] ?? '').toString(),
    category: (json['category'] ?? 'other').toString(),
    unit: (json['unit'] ?? '').toString(),
    onHand: (json['on_hand'] as num?)?.toDouble() ?? 0,
    reorderPoint: (json['reorder_point'] as num?)?.toDouble(),
    isLow: json['is_low'] == true,
    isNegative: json['is_negative'] == true,
    isMasked: json['is_masked'] == true,
    decryptFailed: json['decrypt_failed'] == true,
  );

  bool get nameHidden => isMasked || decryptFailed;

  String get categoryLabel => productCategoryLabels[category] ?? category;

  ProductGroup get group => switch (category) {
    'vegetable' => ProductGroup.produce,
    'fertilizer' || 'chemical' || 'blend' => ProductGroup.input,
    _ => ProductGroup.material,
  };

  StockLevel get level => isNegative
      ? StockLevel.negative
      : isLow
      ? StockLevel.low
      : StockLevel.normal;
}

/// 1234.5 -> "1,234.5"; up to three decimals, no trailing zeros.
String formatQuantity(double v) {
  var s = v.abs().toStringAsFixed(3).replaceFirst(RegExp(r'\.?0+$'), '');
  final dot = s.indexOf('.');
  final whole = dot < 0 ? s : s.substring(0, dot);
  final grouped = whole.replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => ',');
  s = dot < 0 ? grouped : '$grouped${s.substring(dot)}';
  return v < 0 && s != '0' ? '-$s' : s;
}
