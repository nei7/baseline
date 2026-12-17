import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';

const moodFaces = [LucideIcons.frown, LucideIcons.annoyed, LucideIcons.meh, LucideIcons.smile, LucideIcons.laugh];

/// The daily check-in. One tap on a face saves the mood and that is enough; the rest is optional
/// and opens underneath.
class CheckinCard extends StatefulWidget {
  const CheckinCard({super.key, required this.checkin, required this.onSave});
  final Checkin? checkin;
  final ValueChanged<CheckinInput> onSave;

  @override
  State<CheckinCard> createState() => _CheckinCardState();
}

class _CheckinCardState extends State<CheckinCard> {
  bool _editing = false;
  int? _energy;
  int? _stress;
  double? _sleepHours;
  int? _sleepQuality;
  String _note = '';

  void _fill() {
    final known = widget.checkin;
    _energy = known?.energy;
    _stress = known?.stress;
    _sleepHours = known?.sleepHours;
    _sleepQuality = known?.sleepQuality;
    _note = known?.note ?? '';
  }

  void _save(int mood) => widget.onSave(
    CheckinInput(
      mood: mood,
      energy: _energy,
      stress: _stress,
      sleepHours: _sleepHours,
      sleepQuality: _sleepQuality,
      tags: widget.checkin?.tags ?? const [],
      note: _note.trim().isEmpty ? null : _note.trim(),
    ),
  );

  void _pick(int mood) {
    final first = widget.checkin == null;
    if (!_editing) _fill();
    _save(mood);
    // The first tap of the day offers the details once; nobody has to fill them in.
    if (first) setState(() => _editing = true);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final checkin = widget.checkin;
    return AppCard(
      child: Gaps(12, [
        Heading(
          t(checkin == null ? 'checkin.question' : 'checkin.done'),
          trailing: checkin != null && !_editing
              ? Btn(
                  t('checkin.details'),
                  look: Look.ghost,
                  tone: Tone.neutral,
                  small: true,
                  onPressed: () => setState(() {
                    _fill();
                    _editing = true;
                  }),
                )
              : null,
        ),
        Gaps(4, [
          Row(
            spacing: 8,
            children: [
              for (final (index, face) in moodFaces.indexed)
                Expanded(
                  child: Semantics(
                    container: true,
                    label: t('checkin.moods.${index + 1}'),
                    selected: checkin?.mood == index + 1,
                    button: true,
                    child: Material(
                      color: checkin?.mood == index + 1 ? c.primary.withValues(alpha: 0.1) : Colors.transparent,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(radius),
                        side: BorderSide(color: checkin?.mood == index + 1 ? c.primary : c.border),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () => _pick(index + 1),
                        child: SizedBox(height: 48, child: Icon(face, color: checkin?.mood == index + 1 ? c.primary : c.muted)),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          Ends(t('checkin.moods.1'), t('checkin.moods.5')),
        ]),
        if (_editing && checkin != null) ...[
          const Padding(padding: EdgeInsets.symmetric(vertical: 8), child: Divider()),
          Gaps(20, [
            ScaleInput(
              label: t('checkin.energy'),
              low: t('checkin.energyLow'),
              high: t('checkin.energyHigh'),
              value: _energy,
              onChanged: (value) => setState(() => _energy = value),
            ),
            ScaleInput(
              label: t('checkin.stress'),
              low: t('checkin.stressLow'),
              high: t('checkin.stressHigh'),
              value: _stress,
              onChanged: (value) => setState(() => _stress = value),
            ),
            Field(
              t('checkin.sleepHours'),
              child: Align(
                alignment: Alignment.centerLeft,
                child: SizedBox(
                  width: 140,
                  child: NumberBox(
                    value: _sleepHours,
                    onChanged: (value) => _sleepHours = value,
                    label: t('checkin.sleepHours'),
                    max: 24,
                    suffix: t('checkin.hours'),
                  ),
                ),
              ),
            ),
            ScaleInput(
              label: t('checkin.sleepQuality'),
              low: t('checkin.sleepLow'),
              high: t('checkin.sleepHigh'),
              value: _sleepQuality,
              onChanged: (value) => setState(() => _sleepQuality = value),
            ),
            Field(
              t('checkin.note'),
              hint: t('common.optional'),
              child: TextBox(value: _note, onChanged: (value) => _note = value, lines: 2, maxLines: 6, maxLength: 500),
            ),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              spacing: 8,
              children: [
                Btn(t('checkin.skipDetails'), look: Look.ghost, tone: Tone.neutral, onPressed: () => setState(() => _editing = false)),
                Btn(
                  t('common.save'),
                  onPressed: () {
                    _save(checkin.mood);
                    setState(() => _editing = false);
                  },
                ),
              ],
            ),
          ]),
        ],
      ]),
    );
  }
}
