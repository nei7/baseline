import 'dart:math';

import 'package:flutter/material.dart';

import '../api/schema.g.dart';
import '../app/theme.dart';
import '../domain/load.dart';
import '../i18n/texts.dart';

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
        Semantics(
          container: true,
          image: true,
          label: '$title: ${[for (final part in parts) '${part.name} ${part.time}'].join(', ')}',
          child: SizedBox(
            height: 12,
            child: CustomPaint(
              painter: _Painter([
                for (final part in parts)
                  if (part.minutes > 0) (color: part.color, minutes: part.minutes),
              ], empty: c.elevated),
            ),
          ),
        ),
        Wrap(
          spacing: 16,
          runSpacing: 4,
          children: [
            for (final part in parts)
              MergeSemantics(
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 6,
                  children: [
                    Container(
                      width: 10,
                      height: 10,
                      decoration: BoxDecoration(color: part.color, borderRadius: BorderRadius.circular(3)),
                    ),
                    Text(part.name, style: context.tiny),
                    Text(
                      part.time,
                      style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: c.text, fontFeatures: tabular),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ],
    );
  }
}

class _Painter extends CustomPainter {
  const _Painter(this.parts, {required this.empty});

  /// The zones with any minutes, in their order.
  final List<({Color color, double minutes})> parts;

  /// The colour of a bar nothing is in.
  final Color empty;

  /// A part is never narrower than this, so that a few minutes are still seen.
  static const _least = 4.0;

  /// The surface between neighbours.
  static const _between = 2.0;

  /// How wide each part is in [room]: by its minutes, but none narrower than the least. What the
  /// short ones take is taken from the others.
  List<double> _widths(double room) {
    final widths = List.filled(parts.length, _least);
    final open = {for (var index = 0; index < parts.length; index++) index};
    var left = room;
    while (open.isNotEmpty) {
      final all = open.fold(0.0, (sum, index) => sum + parts[index].minutes);
      final short = {
        for (final index in open)
          if (left * parts[index].minutes / all < _least) index,
      };
      if (short.isEmpty) {
        for (final index in open) {
          widths[index] = left * parts[index].minutes / all;
        }
        break;
      }
      open.removeAll(short);
      left = max(0, left - _least * short.length);
    }
    return widths;
  }

  @override
  void paint(Canvas canvas, Size size) {
    void piece(double from, double width, Color color) =>
        canvas.drawRRect(RRect.fromLTRBR(from, 0, from + width, size.height, const Radius.circular(4)), Paint()..color = color);
    if (parts.isEmpty) return piece(0, size.width, empty);
    var from = 0.0;
    for (final (index, width) in _widths(size.width - _between * (parts.length - 1)).indexed) {
      piece(from, width, parts[index].color);
      from += width + _between;
    }
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
