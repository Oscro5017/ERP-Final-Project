/// One posted income or expense line (GET /finance/entries).
class FinanceEntry {
  final int id;
  final String entryDate;
  final String direction;
  final String category;

  /// Number as text for the owner; ciphertext when [isMasked].
  final String amount;
  final String? description;

  /// Set by the API for the developer role: amount and description are ciphertext.
  final bool isMasked;

  const FinanceEntry({
    required this.id,
    required this.entryDate,
    required this.direction,
    required this.category,
    required this.amount,
    this.description,
    this.isMasked = false,
  });

  bool get isIncome => direction == 'income';

  /// The amount as a number, or null when it is hidden or unreadable.
  double? get value => isMasked ? null : double.tryParse(amount);

  factory FinanceEntry.fromJson(Map<String, dynamic> json) {
    final id = json['id'];
    if (id is! num) throw const FormatException('Finance entry id is missing or invalid');
    final description = json['description']?.toString();
    return FinanceEntry(
      id: id.toInt(),
      entryDate: (json['entry_date'] ?? '').toString(),
      direction: (json['direction'] ?? 'expense').toString(),
      category: (json['category'] ?? 'other').toString(),
      amount: (json['amount'] ?? '').toString(),
      description: description == null || description.isEmpty ? null : description,
      isMasked: json['is_masked'] == true,
    );
  }
}

const financeCategoryLabels = {
  'sale': 'ขาย',
  'purchase': 'ซื้อวัตถุดิบ',
  'labor': 'ค่าแรง',
  'utilities': 'สาธารณูปโภค',
  'equipment': 'อุปกรณ์',
  'transport': 'ค่าขนส่ง',
  'other': 'อื่นๆ',
};
