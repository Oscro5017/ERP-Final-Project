// Everything recorded for one crop cycle, built from the activities that cover it.
// An activity can cover several cycles; each cycle then owns only its share of the materials.
// Mirrors web/src/utils/cycleRecord.js.

double? _number(Object? value) => value is num ? value.toDouble() : double.tryParse('${value ?? ''}');

double _round(double value) => (value * 1000).roundToDouble() / 1000;

/// Shows 6.0 as "6" and 2.5 as "2.5".
String formatAmount(double value) {
  final text = _round(value).toString();
  return text.endsWith('.0') ? text.substring(0, text.length - 2) : text;
}

/// This cycle's share of an activity's targets (1 when it covers this cycle alone).
double shareFor(Map<String, dynamic> activity, int cycleId) {
  final targets = activity['targets'];
  if (targets is List) {
    for (final target in targets) {
      final row = target as Map;
      if (row['crop_cycle_id'] == cycleId) return _number(row['share']) ?? 1;
    }
  }
  return 1;
}

bool coversCycle(Map<String, dynamic> activity, int cycleId) {
  final targets = activity['targets'];
  return targets is List && targets.any((target) => (target as Map)['crop_cycle_id'] == cycleId);
}

int cycleCount(Map<String, dynamic> activity) {
  final targets = activity['targets'];
  return targets is List ? targets.where((target) => (target as Map)['crop_cycle_id'] != null).length : 0;
}

class CycleItem {
  final String name;
  final String unit;
  final bool isMasked;

  /// This cycle's amount, and the activity's whole amount (they differ when the activity is shared).
  final double? quantity;
  final double? total;
  final String rawQuantity;

  const CycleItem({
    required this.name,
    required this.unit,
    required this.isMasked,
    required this.quantity,
    required this.total,
    required this.rawQuantity,
  });
}

class CycleActivity {
  final int id;
  final String kind;
  final String title;
  final String status;
  final String date;
  final bool isMasked;
  final bool shared;
  final List<CycleItem> items;

  const CycleActivity({
    required this.id,
    required this.kind,
    required this.title,
    required this.status,
    required this.date,
    required this.isMasked,
    required this.shared,
    required this.items,
  });

  bool get isDone => status == 'done';

  factory CycleActivity.fromJson(Map<String, dynamic> json, int cycleId) {
    final masked = json['is_masked'] == true;
    final share = shareFor(json, cycleId);
    final rawItems = json['items'];
    return CycleActivity(
      id: (json['id'] as num?)?.toInt() ?? 0,
      kind: (json['kind'] ?? 'general').toString(),
      title: (json['title'] ?? '').toString(),
      status: (json['status'] ?? '').toString(),
      date: (json['done_on'] ?? json['planned_date'] ?? '').toString(),
      isMasked: masked,
      shared: cycleCount(json) > 1,
      items: rawItems is List
          ? rawItems.map((raw) {
              final item = Map<String, dynamic>.from(raw as Map);
              final itemMasked = masked || item['is_masked'] == true;
              final total = itemMasked ? null : _number(item['quantity']);
              return CycleItem(
                name: (item['item_name'] ?? '').toString(),
                unit: (item['unit'] ?? '').toString(),
                isMasked: itemMasked,
                total: total,
                quantity: total == null ? null : _round(total * share),
                rawQuantity: (item['quantity'] ?? '').toString(),
              );
            }).toList()
          : const [],
    );
  }
}

class MaterialTotal {
  final String name;
  final String unit;
  final double quantity;
  final int times;

  const MaterialTotal(this.name, this.unit, this.quantity, this.times);
}

/// Materials this cycle used: done activities only, summed by name and unit, this cycle's share only.
/// Returns the totals and whether some rows were masked and so left out.
(List<MaterialTotal>, bool) materialsFor(List<CycleActivity> activities) {
  final totals = <String, MaterialTotal>{};
  var masked = false;
  for (final activity in activities.where((row) => row.isDone)) {
    for (final item in activity.items) {
      if (item.isMasked || item.quantity == null) {
        masked = true;
        continue;
      }
      final key = '${item.name}\u0000${item.unit}';
      final current = totals[key];
      totals[key] = MaterialTotal(
        item.name,
        item.unit,
        _round((current?.quantity ?? 0) + item.quantity!),
        (current?.times ?? 0) + 1,
      );
    }
  }
  final rows = totals.values.toList()..sort((a, b) => a.name.compareTo(b.name));
  return (rows, masked);
}

class HarvestEntry {
  final int id;
  final String harvestedOn;
  final double quantityKg;
  final bool voided;

  const HarvestEntry({required this.id, required this.harvestedOn, required this.quantityKg, required this.voided});

  factory HarvestEntry.fromJson(Map<String, dynamic> json) => HarvestEntry(
    id: (json['id'] as num?)?.toInt() ?? 0,
    harvestedOn: (json['harvested_on'] ?? '').toString(),
    quantityKg: _number(json['quantity_kg']) ?? 0,
    voided: json['voided_at'] != null,
  );
}

/// Harvest entries still in force, oldest first, and their total.
(List<HarvestEntry>, double) harvestSummary(List<HarvestEntry> entries) {
  final rows = entries.where((entry) => !entry.voided).toList()
    ..sort((a, b) {
      final byDate = a.harvestedOn.compareTo(b.harvestedOn);
      return byDate != 0 ? byDate : a.id.compareTo(b.id);
    });
  return (rows, _round(rows.fold(0.0, (sum, entry) => sum + entry.quantityKg)));
}
