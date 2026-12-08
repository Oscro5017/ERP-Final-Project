import 'package:flutter/material.dart';

import '../models/crop_cycle.dart';
import '../models/input_application.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/app_ui.dart';
import '../widgets/input_application_card.dart';
import 'input_application_form_sheet.dart';

/// Fertilizer/spray records for one crop cycle at a time.
class InputApplicationsScreen extends StatefulWidget {
  const InputApplicationsScreen({super.key});

  @override
  State<InputApplicationsScreen> createState() => _InputApplicationsScreenState();
}

class _InputApplicationsScreenState extends State<InputApplicationsScreen> {
  bool _isLoading = true;
  List<CropCycle> _cycles = [];
  CropCycle? _selectedCycle;
  List<InputApplication> _inputs = [];
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadCycles();
  }

  Future<void> _loadCycles() async {
    if (mounted) setState(() => _isLoading = true);
    try {
      final cycles = await ApiService.getCropCycles();
      if (!mounted) return;
      // Cycles still on a table first, newest first.
      cycles.sort((a, b) {
        if (a.isActive != b.isActive) return a.isActive ? -1 : 1;
        return b.nurseryStart.compareTo(a.nurseryStart);
      });
      setState(() {
        _cycles = cycles;
        _selectedCycle = cycles.isEmpty ? null : cycles.first;
        _error = null;
      });
      if (_selectedCycle != null) {
        await _loadInputs(_selectedCycle!.id);
      } else if (mounted) {
        setState(() {
          _inputs = [];
          _isLoading = false;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = error.toString().replaceFirst('Exception: ', '');
          _isLoading = false;
        });
      }
    }
  }

  Future<void> _loadInputs(int cycleId) async {
    if (mounted) setState(() => _isLoading = true);
    try {
      final inputs = await ApiService.getInputApplications(cycleId);
      if (mounted) {
        setState(() {
          _inputs = inputs..sort((a, b) => b.appliedDate.compareTo(a.appliedDate));
          _error = null;
          _isLoading = false;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() {
          _inputs = [];
          _error = error.toString().replaceFirst('Exception: ', '');
          _isLoading = false;
        });
      }
    }
  }

  Future<void> _showAddInputForm() async {
    final cycle = _selectedCycle;
    if (cycle == null) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => InputApplicationFormSheet(
        cycleLabel: cycle.cycleCode,
        onSave: (body) async {
          await ApiService.createInputApplication(cycle.id, body);
          await _loadInputs(cycle.id);
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final selected = _selectedCycle;

    return RefreshIndicator(
      onRefresh: () => selected == null ? _loadCycles() : _loadInputs(selected.id),
      color: t.primary,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          if (_cycles.isNotEmpty) ...[
            DropdownButtonFormField<int>(
              initialValue: selected?.id,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'รอบการผลิต'),
              items: [
                for (final cycle in _cycles)
                  DropdownMenuItem(
                    value: cycle.id,
                    child: Text(
                      'โต๊ะ ${cycle.tableNumber} · ${cycle.cropTypeName} · ${cycle.cycleCode}'
                      '${cycle.isActive ? '' : ' (เก็บแล้ว)'}',
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
              ],
              onChanged: (id) {
                final match = _cycles.where((c) => c.id == id).firstOrNull;
                if (match == null) return;
                setState(() {
                  _selectedCycle = match;
                  _error = null;
                });
                _loadInputs(match.id);
              },
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: Text(
                    selected == null ? 'บันทึก' : '${_inputs.length} บันทึกในรอบนี้',
                    style: text.titleLarge?.copyWith(fontSize: 18),
                  ),
                ),
                FilledButton.icon(
                  onPressed: _isLoading || selected == null ? null : _showAddInputForm,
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
          ],
          if (_isLoading)
            const Padding(
              padding: EdgeInsets.all(48),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (_error != null)
            ErrorCard(message: _error!, onRetry: selected == null ? _loadCycles : () => _loadInputs(selected.id))
          else if (selected == null)
            _empty(context, 'ยังไม่มีรอบการผลิต', 'เพิ่มรอบปลูกในแท็บฟาร์มก่อน จึงจะบันทึกปุ๋ย/ยาได้')
          else if (_inputs.isEmpty)
            _empty(context, 'ยังไม่มีบันทึกในรอบนี้', 'กด "บันทึก" เพื่อจดการให้ปุ๋ยหรือพ่นยาครั้งแรก')
          else
            for (final application in _inputs)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: InputApplicationCard(application: application),
              ),
        ],
      ),
    );
  }

  Widget _empty(BuildContext context, String title, String body) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 28),
      decoration: BoxDecoration(
        color: t.surface,
        borderRadius: AppRadius.card,
        border: Border.all(color: t.border),
      ),
      child: Column(
        children: [
          CircleAvatar(
            radius: 26,
            backgroundColor: t.sand,
            child: Icon(Icons.science_outlined, color: t.sandInk),
          ),
          const SizedBox(height: 10),
          Text(title, style: text.titleMedium),
          const SizedBox(height: 4),
          Text(body, style: text.bodySmall, textAlign: TextAlign.center),
        ],
      ),
    );
  }
}
