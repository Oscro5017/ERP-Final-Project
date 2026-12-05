class Customer {
  final int id;
  final String name;
  final String contact;
  final String? area;

  /// From the API: true for the developer role, when name/contact/area are ciphertext.
  final bool isMasked;
  final bool decryptFailed;

  const Customer({
    required this.id,
    required this.name,
    required this.contact,
    this.area,
    this.isMasked = false,
    this.decryptFailed = false,
  });

  factory Customer.fromJson(Map<String, dynamic> json) => Customer(
    id: (json['id'] as num?)?.toInt() ?? 0,
    name: (json['name'] ?? '').toString(),
    contact: (json['contact'] ?? '').toString(),
    area: json['area']?.toString(),
    isMasked: json['is_masked'] == true,
    decryptFailed: json['decrypt_failed'] == true,
  );
}

/// One customer's posted income in a period. [income]/[sharePct] are null when masked.
class CustomerIncome {
  final int? customerId;
  final double? income;
  final double? sharePct;
  final int rank;

  const CustomerIncome({required this.customerId, required this.income, required this.sharePct, required this.rank});
}

/// Income per customer from GET /finance/customers/revenue, summed on the phone.
/// For the developer role every `income` comes back encrypted with `is_masked`.
class RevenueSummary {
  final double? total; // null when any amount is masked
  final int customerCount;
  final List<CustomerIncome> byCustomer;

  const RevenueSummary({required this.total, required this.customerCount, this.byCustomer = const []});

  bool get isMasked => total == null;

  factory RevenueSummary.fromJson(Map<String, dynamic> json) {
    final items = (json['items'] as List? ?? const []).cast<Map>();
    double sum = 0;
    var masked = false;
    final rows = <CustomerIncome>[];
    double? plain(Object? field) {
      final m = Map<String, dynamic>.from(field as Map? ?? const {});
      if (m['is_masked'] == true) return null;
      return double.tryParse(m['value']?.toString() ?? '');
    }

    for (final item in items) {
      final income = plain(item['income']);
      if (income == null) masked = true;
      sum += income ?? 0;
      rows.add(
        CustomerIncome(
          customerId: (item['customer_id'] as num?)?.toInt(),
          income: income,
          sharePct: plain(item['share_pct']),
          rank: (item['rank'] as num?)?.toInt() ?? rows.length + 1,
        ),
      );
    }
    return RevenueSummary(
      total: masked ? null : sum,
      customerCount: items.where((i) => i['customer_id'] != null).length,
      byCustomer: rows,
    );
  }
}
