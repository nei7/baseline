import 'package:flutter/material.dart';

import '../api/schema.g.dart';
import '../app/theme.dart';
import '../domain/load.dart';
import '../i18n/texts.dart';
import 'parts_bar.dart';

/// The minutes in the four zones of effort as one bar, the lightest effort first, and the same as a
/// list. The zones have an order, so the bar and the list keep it: where a part lies is the second
/// sign next to its colour. Colour fills the marks only; names and minutes are in the colours of text.
class ZoneBar extends StatelessWidget {
  const ZoneBar(this.zoneMin, {super.key});
  final ZoneMinutes zoneMin;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final parts = [
      for (final (:zone, :minutes, share: _) in zoneParts(zoneMin))
        (
          color: c.zones[zone.index],
          minutes: minutes,
          name: t('signals.load.zones.${zone.name}'),
          time: t('signals.load.zones.minutes', {'n': amountText(minutes)}),
        ),
    ];
    final title = t('signals.load.zones.title');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 8,
      children: [
        Text(title, style: context.smallMuted),
        PartsBar([
          for (final part in parts) (color: part.color, amount: part.minutes),
        ], label: '$title: ${[for (final part in parts) '${part.name} ${part.time}'].join(', ')}'),
        Wrap(spacing: 16, runSpacing: 4, children: [for (final part in parts) PartKey(part.name, part.time, color: part.color)]),
      ],
    );
  }
}
