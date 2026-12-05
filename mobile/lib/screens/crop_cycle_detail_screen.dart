import 'package:flutter/material.dart';

import '../models/crop_cycle.dart';
import '../models/input_application.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../theme/motion.dart';
import '../widgets/app_ui.dart';
import '../widgets/input_application_card.dart';
import 'input_application_form_sheet.dart';

const _statuses = ['nursery', 'bushed', 'ready_to_harvest', 'harvesting', 'harvested'];

class CropCycleDetailScreen extends StatefulWidget {
  final CropCycle cycle;
  const CropCycleDetailScreen({super.key, required this.cycle});

  @override
  State<CropCycleDetailScreen> createState() => _CropCycleDetailScreenState();
}

class _CropCycleDetailScreenState extends State<CropCycleDetailScreen> {
  late CropCycle _cycle;
  late final TextEditingController _harvestQuantityController;
  bool _isLoading = true;
  bool _isSaving = false;
  List<InputApplication> _inputs = [];
  String? _inputError;

  @override
  void initState() {
    super.initState();
    _cycle = widget.cycle;
    _harvestQuantityController = TextEditingController(text: _cycle.harvestQuantityKg?.toString() ?? '');
    _loadInputs();
  }

  @override
  void dispose() {
    _harvestQuantityController.dispose();
    super.dispose();
  }

  Future<void> _loadInputs() async {
    if (mounted) setState(() => _isLoading = true);
    try {
      final inputs = await ApiService.getInputApplications(_cycle.id);
      if (mounted) {
        setState(() {
          _inputs = inputs..sort((a, b) => b.appliedDate.compareTo(a.appliedDate));
          _inputError = null;
          _isLoading = false;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() {
          _inputs = [];
          _inputError = error.toString().replaceFirst('Exception: ', '');
          _isLoading = false;
        });
      }
    }
  }

  Future<void> _showAddInputForm() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => InputApplicationFormSheet(
        cycleLabel: _cycle.cycleCode,
        onSave: (body) async {
          await ApiService.createInputApplication(_cycle.id, body);
          await _loadInputs();
        },
      ),
    );
  }

  void _snack(String message) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _updateStatus(String status) async {
    if (status == _cycle.status || _isSaving) return;
    setState(() => _isSaving = true);
    try {
      final updated = await ApiService.updateCropCycle(_cycle.id, {'status': status});
      if (mounted) setState(() => _cycle = updated);
      _snack('เปลี่ยนเป็น "${cycleStatusLabel(status)}" แล้ว');
    } catch (error) {
      _snack('เปลี่ยนสถานะไม่สำเร็จ: $error');
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  Future<void> _saveHarvestQuantity() async {
    if (_isSaving) return;
    final raw = _harvestQuantityController.text.trim();
    final quantity = raw.isEmpty ? null : double.tryParse(raw);
    if (raw.isNotEmpty && (quantity == null || quantity < 0)) {
      _snack('กรอกน้ำหนักเก็บเกี่ยวเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() => _isSaving = true);
    try {
      final updated = await ApiService.updateCropCycle(_cycle.id, {'harvest_quantity_kg': quantity});
      if (mounted) setState(() => _cycle = updated);
      _snack('บันทึกน้ำหนักเก็บเกี่ยวแล้ว');
    } catch (error) {
      _snack('บันทึกไม่สำเร็จ: $error');
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final statusIndex = _statuses.indexOf(_cycle.status);
    final showHarvest = statusIndex >= 2 || _cycle.harvestQuantityKg != null;

    return AppBackground(
      child: Scaffold(
        appBar: AppBar(title: Text('รอบ ${_cycle.cycleCode}')),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
          children: [
            Appear(child: _SummaryCard(cycle: _cycle)),
            const SizedBox(height: 12),
            AppCard(
              padding: const EdgeInsets.fromLTRB(12, 16, 12, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Row(
                      children: [
                        Expanded(child: Text('ขั้นการปลูก', style: text.titleMedium)),
                        if (_isSaving) const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2)),
                      ],
                    ),
                  ),
                  const SizedBox(height: 2),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Text('แตะขั้นเพื่อเปลี่ยนสถานะ', style: text.bodySmall),
                  ),
                  const SizedBox(height: 12),
                  _StageStepper(current: statusIndex, enabled: !_isSaving, onPick: (i) => _updateStatus(_statuses[i])),
                ],
              ),
            ),
            if (showHarvest) ...[
              const SizedBox(height: 12),
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text('ผลผลิตที่เก็บได้', style: text.titleMedium),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _harvestQuantityController,
                            enabled: !_isSaving,
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                            style: const TextStyle(fontFamily: AppFonts.display, fontSize: 20, fontWeight: FontWeight.w600),
                            decoration: const InputDecoration(labelText: 'น้ำหนัก', suffixText: 'กก.'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        FilledButton(
                          onPressed: _isSaving ? null : _saveHarvestQuantity,
                          style: FilledButton.styleFrom(minimumSize: const Size(88, 52)),
                          child: const Text('บันทึก'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 22),
            Row(
              children: [
                Expanded(child: Text('บันทึกปุ๋ย/ยา', style: text.titleLarge?.copyWith(fontSize: 18))),
                FilledButton.icon(
                  onPressed: _showAddInputForm,
                  icon: const Icon(Icons.add, size: 20),
                  label: const Text('บันทึก'),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(44, 44),
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (_isLoading)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_inputError != null)
              ErrorCard(message: _inputError!, onRetry: _loadInputs)
            else if (_inputs.isEmpty)
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: t.surface,
                  borderRadius: AppRadius.card,
                  border: Border.all(color: t.border),
                ),
                child: Column(
                  children: [
                    CircleAvatar(
                      radius: 22,
                      backgroundColor: t.sand,
                      child: Icon(Icons.science_outlined, color: t.sandInk),
                    ),
                    const SizedBox(height: 8),
                    Text('ยังไม่มีบันทึกปุ๋ย/ยาในรอบนี้', style: text.titleMedium),
                  ],
                ),
              )
            else
              for (final application in _inputs)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: InputApplicationCard(application: application),
                ),
          ],
        ),
      ),
    );
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({required this.cycle});

  final CropCycle cycle;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final start = DateTime.tryParse(cycle.nurseryStart);
    final day = start == null ? null : DateTime.now().difference(start).inDays + 1;
    final active = cycle.isActive;

    return AppCard(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(cycle.cropTypeName.isEmpty ? 'รอบการผลิต' : cycle.cropTypeName, style: text.headlineSmall),
                    Text('โต๊ะ ${cycle.tableNumber} · แบตช์ ${cycle.batchNumber}', style: text.bodySmall),
                  ],
                ),
              ),
              StatusBadge(status: cycle.status),
            ],
          ),
          if (active && day != null && day > 0) ...[
            const SizedBox(height: 12),
            Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text: 'วันที่ ',
                    style: TextStyle(fontSize: 14, color: t.muted),
                  ),
                  TextSpan(
                    text: '$day',
                    style: TextStyle(
                      fontFamily: AppFonts.display,
                      fontSize: 40,
                      fontWeight: FontWeight.w700,
                      letterSpacing: -1,
                      color: t.accent,
                    ),
                  ),
                  TextSpan(
                    text: ' ของรอบ',
                    style: TextStyle(fontSize: 14, color: t.muted),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 14),
          Row(
            children: [
              _DateTile(label: 'เริ่มเพาะ', iso: cycle.nurseryStart),
              const SizedBox(width: 8),
              _DateTile(label: 'ย้ายปลูก', iso: cycle.transplantDate),
              const SizedBox(width: 8),
              _DateTile(label: 'เก็บเกี่ยว', iso: cycle.harvestDate),
            ],
          ),
          if (cycle.harvestQuantityKg != null) ...[
            const SizedBox(height: 10),
            Text(
              'ผลผลิต ${cycle.harvestQuantityKg} กก.',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: t.accent),
            ),
          ],
        ],
      ),
    );
  }
}

class _DateTile extends StatelessWidget {
  const _DateTile({required this.label, required this.iso});

  final String label;
  final String? iso;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final has = iso != null && iso!.isNotEmpty;
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        decoration: BoxDecoration(color: has ? t.green1 : t.track, borderRadius: AppRadius.tile),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: TextStyle(fontSize: 12, color: has ? t.primary : t.muted)),
            Text(
              has ? shortThaiDate(iso!) : '–',
              style: TextStyle(
                fontFamily: AppFonts.display,
                fontSize: 15,
                fontWeight: FontWeight.w600,
                color: has ? t.primary : t.muted,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Five stage steps; done steps filled, current one ringed, tap to move.
class _StageStepper extends StatelessWidget {
  const _StageStepper({required this.current, required this.enabled, required this.onPick});

  final int current;
  final bool enabled;
  final ValueChanged<int> onPick;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (var i = 0; i < _statuses.length; i++)
          Expanded(
            child: Semantics(
              button: true,
              selected: i == current,
              label: 'ขั้น ${cycleStatusLabel(_statuses[i])}${i == current ? ' (ปัจจุบัน)' : ''}',
              excludeSemantics: true,
              child: InkWell(
                borderRadius: AppRadius.tile,
                onTap: enabled && i != current ? () => onPick(i) : null,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Column(
                    children: [
                      SizedBox(
                        height: 32,
                        child: Row(
                          children: [
                            Expanded(
                              child: AnimatedContainer(
                                duration: Motion.of(context, Motion.medium),
                                curve: Motion.ease,
                                height: 3,
                                color: i == 0 ? Colors.transparent : (i <= current ? t.accent : t.track),
                              ),
                            ),
                            AnimatedContainer(
                              duration: Motion.of(context, Motion.medium),
                              curve: Motion.ease,
                              width: i == current ? 30 : 24,
                              height: i == current ? 30 : 24,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: i < current ? t.accent : (i == current ? t.surface : t.track),
                                border: i == current ? Border.all(color: t.accent, width: 3) : null,
                              ),
                              child: AnimatedSwitcher(
                                duration: Motion.of(context, Motion.quick),
                                transitionBuilder: (c, a) => ScaleTransition(scale: a, child: c),
                                child: i < current
                                    ? Icon(Icons.check, key: const ValueKey('done'), size: 15, color: t.onAccent)
                                    : (i == current
                                          ? Center(
                                              key: const ValueKey('now'),
                                              child: Container(
                                                width: 10,
                                                height: 10,
                                                decoration: BoxDecoration(color: t.accent, shape: BoxShape.circle),
                                              ),
                                            )
                                          : const SizedBox.shrink(key: ValueKey('todo'))),
                              ),
                            ),
                            Expanded(
                              child: AnimatedContainer(
                                duration: Motion.of(context, Motion.medium),
                                curve: Motion.ease,
                                height: 3,
                                color: i == _statuses.length - 1 ? Colors.transparent : (i < current ? t.accent : t.track),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        cycleStatusLabel(_statuses[i]),
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 12,
                          height: 1.25,
                          fontWeight: i == current ? FontWeight.w700 : FontWeight.w500,
                          color: i <= current ? t.ink : t.muted,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
