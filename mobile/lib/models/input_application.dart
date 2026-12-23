import 'cycle_record.dart';

class InputItemRecord {
  final int id;
  final String itemName;
  final String quantity;
  final String unit;
  final bool isMasked;

  /// The activity's whole amount when it is shared with other cycles; [quantity] is then this cycle's part.
  final String? sharedTotal;

  const InputItemRecord({
    required this.id,
    required this.itemName,
    required this.quantity,
    required this.unit,
    required this.isMasked,
    this.sharedTotal,
  });

  InputItemRecord forShare(double share) {
    final amount = double.tryParse(quantity);
    if (isMasked || amount == null || share >= 1) return this;
    return InputItemRecord(
      id: id,
      itemName: itemName,
      quantity: formatAmount(amount * share),
      unit: unit,
      isMasked: isMasked,
      sharedTotal: formatAmount(amount),
    );
  }

  factory InputItemRecord.fromJson(Map<String, dynamic> json) {
    return InputItemRecord(
      id: (json['id'] as num?)?.toInt() ?? 0,
      itemName: (json['item_name'] ?? '').toString(),
      quantity: (json['quantity'] ?? '').toString(),
      unit: (json['unit'] ?? '').toString(),
      isMasked: json['is_masked'] == true,
    );
  }
}

class InputApplication {
  final int id;
  final int cycleId;
  final String appliedDate;
  final String category;
  final String? note;
  final bool isMasked;
  final List<InputItemRecord> items;

  const InputApplication({
    required this.id,
    required this.cycleId,
    required this.appliedDate,
    required this.category,
    required this.items,
    this.note,
    this.isMasked = false,
  });

  /// A fertilize or spray activity from /activities, shown the way this screen expects.
  /// When the activity covers several cycles, amounts are cut down to [cycleId]'s share.
  factory InputApplication.fromActivity(Map<String, dynamic> json, int cycleId) {
    final rawItems = json['items'];
    final masked = json['is_masked'] == true;
    final share = shareFor(json, cycleId);
    return InputApplication(
      id: (json['id'] as num?)?.toInt() ?? 0,
      cycleId: cycleId,
      appliedDate: (json['done_on'] ?? json['planned_date'] ?? '').toString(),
      category: (json['title'] ?? '').toString(),
      note: json['note']?.toString(),
      isMasked: masked,
      items: rawItems is List
          ? rawItems
                .map((item) => InputItemRecord.fromJson({...Map<String, dynamic>.from(item as Map), 'is_masked': masked}).forShare(share))
                .toList()
          : const [],
    );
  }

  static int firstCycleId(Map<String, dynamic> json) {
    final targets = json['targets'];
    if (targets is List) {
      for (final target in targets) {
        final id = (target as Map)['crop_cycle_id'];
        if (id is num) return id.toInt();
      }
    }
    return 0;
  }

  factory InputApplication.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    return InputApplication(
      id: (json['id'] as num?)?.toInt() ?? 0,
      cycleId: (json['cycle_id'] as num?)?.toInt() ?? 0,
      appliedDate: (json['applied_date'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      note: json['note']?.toString(),
      isMasked: json['is_masked'] == true,
      items: rawItems is List
          ? rawItems.map((item) => InputItemRecord.fromJson(Map<String, dynamic>.from(item as Map))).toList()
          : const [],
    );
  }
}
