import 'dart:math';

import 'package:flutter/material.dart';

import '../app/theme.dart';
import '../domain/scores.dart';
import '../domain/words.dart';
import '../i18n/texts.dart';

/// One score as a ring: a track, and an arc as long as the score is of its most. The number stands in
/// the middle in the colour of text, with the name of the score and the word of its band below. The
/// colour of the arc is a step of one hue and says the same as the word, never more. A score that is
/// not there has an empty track and a few words on why.
class ScoreRing extends StatelessWidget {
  const ScoreRing({
    super.key,
    required this.name,
    required this.value,
    required this.most,
    this.digits = 0,
    this.band,
    this.color,
    this.reason,
    this.size = 84,
    this.named = true,
  });

  /// What the score is called.
  final String name;

  /// null: there is none, and [reason] says why.
  final num? value;

  /// The most the score can be.
  final num most;

  /// How many decimal places the number is written with.
  final int digits;

  /// The word of the band the score is in, and the colour of that band.
  final String? band;
  final Color? color;
  final String? reason;

  /// How wide the ring is at most. It is smaller where there is less room.
  final double size;

  /// Whether the name stands under the ring. Under a heading that says it already, it does not.
  final bool named;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final value = this.value;
    final written = value == null ? null : formatDecimal(value, digits);
    return Semantics(
      container: true,
      label: written == null
          ? t('scores.ringEmpty', {'name': name, 'reason': reason ?? ''})
          : t('scores.ring', {'name': name, 'value': written, 'most': most, 'band': band ?? ''}),
      child: ExcludeSemantics(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            LayoutBuilder(
              builder: (context, box) {
                final wide = min(size, box.maxWidth);
                final line = wide / 10;
                return SizedBox.square(
                  dimension: wide,
                  child: CustomPaint(
                    painter: _Painter(share: ringShare(value, most), color: color ?? c.mind, track: c.elevated, line: line),
                    child: Padding(
                      padding: EdgeInsets.all(line * 1.8),
                      child: Center(
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(
                            written ?? '–',
                            maxLines: 1,
                            style: context.title.copyWith(
                              fontSize: 22,
                              letterSpacing: 0,
                              color: written == null ? c.muted : c.highlighted,
                              fontFeatures: tabular,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                );
              },
            ),
            const SizedBox(height: 6),
            if (named)
              Text(
                name,
                textAlign: TextAlign.center,
                style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
              ),
            Text((written == null ? reason : band) ?? '', textAlign: TextAlign.center, style: named ? context.tiny : context.small),
          ],
        ),
      ),
    );
  }
}

class _Painter extends CustomPainter {
  const _Painter({required this.share, required this.color, required this.track, required this.line});
  final double share;
  final Color color;
  final Color track;
  final double line;

  @override
  void paint(Canvas canvas, Size size) {
    final box = Offset.zero & size;
    final round = box.deflate(line / 2);
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = line
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(round, 0, 2 * pi, false, pen..color = track);
    // From the top, the way a clock goes.
    if (share > 0) canvas.drawArc(round, -pi / 2, 2 * pi * share, false, pen..color = color);
  }

  @override
  bool shouldRepaint(_Painter old) => old.share != share || old.color != color || old.track != track || old.line != line;
}
