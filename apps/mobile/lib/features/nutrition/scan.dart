import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/camera.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/barcode.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import 'food_add.dart';
import 'nutrition_store.dart';

/// Finds a food by the barcode on its packaging. One the person saved before is there at once. A new
/// one becomes their own product, once they have looked over what Open Food Facts says about it, or
/// typed it in from the label.
Future<Food?> scanFood(BuildContext context) => showSheet<Food>(context, title: t('scan.title'), description: t('scan.lead'), builder: (_) => const _Scan());

class _Scan extends ConsumerStatefulWidget {
  const _Scan();

  @override
  ConsumerState<_Scan> createState() => _ScanState();
}

class _ScanState extends ConsumerState<_Scan> {
  /// null until Android, or the person, has answered.
  bool? _allowed;
  bool _failed = false;
  bool _light = false;
  bool _looking = false;

  /// A code was read: the camera rests until it is asked for again. Otherwise the packet still in
  /// front of it would be found over and over.
  bool _resting = false;
  BarcodeLookup? _answer;
  Object? _problem;
  String _typed = '';
  bool _invalid = false;

  BarcodeCamera get _camera => ref.read(cameraProvider);

  @override
  void initState() {
    super.initState();
    unawaited(_allow(_camera.ask()));
    // Back from the settings of the phone, perhaps with another answer.
    ref.listenManual(resumedProvider, (_, _) {
      if (_allowed == false) unawaited(_allow(_camera.allowed()));
    });
  }

  Future<void> _allow(Future<bool> answer) async {
    final allowed = await answer;
    if (mounted) setState(() => _allowed = allowed);
  }

  void _again() => setState(() {
    _resting = false;
    _failed = false;
    _answer = null;
    _problem = null;
  });

  void _seen(String text) {
    // A glimpse that does not add up is read again in the next picture.
    final barcode = barcodeOf(text);
    if (barcode == null || _resting) return;
    unawaited(HapticFeedback.mediumImpact());
    unawaited(_look(barcode));
  }

  void _find() {
    final barcode = barcodeOf(_typed);
    setState(() => _invalid = barcode == null);
    if (barcode == null || _looking) return;
    FocusScope.of(context).unfocus();
    unawaited(_look(barcode));
  }

  Future<void> _look(String barcode) async {
    setState(() {
      _resting = true;
      _looking = true;
      _light = false;
      _answer = null;
      _problem = null;
    });
    BarcodeLookup? answer;
    Object? problem;
    try {
      answer = await ref.read(nutritionProvider).byBarcode(barcode);
    } on Object catch (error) {
      problem = error;
    }
    if (!mounted) return;
    // Nothing more to say here: the window closes as it is.
    if (answer?.food case final food?) return Navigator.pop(context, food);
    setState(() {
      _looking = false;
      _answer = answer;
      _problem = problem;
    });
    if (answer?.product != null) await _make();
  }

  Future<void> _make() async {
    final made = await makeFood(context, scanned: _answer);
    if (made != null && mounted) Navigator.pop(context, made);
  }

  @override
  Widget build(BuildContext context) => Gaps(16, [
    ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: ColoredBox(
        color: context.colors.elevated,
        child: SizedBox(height: 240, child: _window()),
      ),
    ),
    ?_word(),
    if (!_looking)
      Field(
        t('scan.type'),
        error: _invalid ? t('scan.invalid') : null,
        child: Row(
          spacing: 8,
          children: [
            Expanded(
              child: TextBox(
                value: _typed,
                onChanged: (value) => _typed = value,
                onSubmitted: (_) => _find(),
                keyboard: TextInputType.number,
                action: TextInputAction.search,
                maxLength: 20,
                semanticLabel: t('scan.type'),
              ),
            ),
            Btn(t('scan.find'), look: Look.outline, tone: Tone.neutral, onPressed: _find),
          ],
        ),
      ),
  ]);

  /// What the camera sees, or why it sees nothing.
  Widget _window() {
    if (_looking) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          spacing: 12,
          children: [
            const CircularProgressIndicator(),
            Text(t('scan.looking'), style: context.smallMuted),
          ],
        ),
      );
    }
    if (_resting || _failed) {
      return Center(
        child: Btn(t('scan.again'), icon: LucideIcons.scanBarcode, look: Look.outline, tone: Tone.neutral, onPressed: _allowed ?? false ? _again : null),
      );
    }
    if (_allowed != true) {
      return Center(child: Icon(_allowed == null ? LucideIcons.camera : LucideIcons.cameraOff, size: 32, color: context.colors.dimmed));
    }
    return Stack(
      fit: StackFit.expand,
      children: [
        _camera.view(onCode: _seen, onFailed: () => setState(() => _failed = true), light: _light),
        Positioned(
          right: 8,
          bottom: 8,
          child: DecoratedBox(
            decoration: BoxDecoration(color: context.colors.background, borderRadius: BorderRadius.circular(8)),
            child: IconBtn(
              _light ? LucideIcons.flashlightOff : LucideIcons.flashlight,
              label: t(_light ? 'scan.lightOff' : 'scan.light'),
              onPressed: () => setState(() => _light = !_light),
            ),
          ),
        ),
      ],
    );
  }

  Widget? _word() {
    final fromLabel = Btn(t('scan.fromLabel'), icon: LucideIcons.pencil, small: true, onPressed: _make);
    if (_problem case final problem?) {
      final offline = problem is ApiProblem && problem.isNetwork;
      return Notice(
        t(offline ? 'scan.offline' : problemMessageKey(problem)),
        icon: offline ? LucideIcons.wifiOff : LucideIcons.circleAlert,
        tone: Tone.warning,
      );
    }
    if (_answer case final answer?) {
      // Known, and its window was closed without saving: the way back to it.
      if (answer.product != null) {
        return Align(
          alignment: Alignment.centerLeft,
          child: Btn(t('scan.check'), small: true, onPressed: _make),
        );
      }
      return Notice(
        t('scan.outcomes.${answer.outcome.wire}'),
        body: t('scan.outcomes.${answer.outcome.wire}Body'),
        icon: LucideIcons.scanBarcode,
        actions: [fromLabel],
      );
    }
    if (_failed) return Notice(t('scan.failed'), body: t('scan.failedBody'), icon: LucideIcons.cameraOff);
    if (_allowed == false) {
      return Notice(
        t('scan.denied'),
        body: t('scan.deniedBody'),
        icon: LucideIcons.cameraOff,
        actions: [Btn(t('scan.settings'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: _camera.openSettings)],
      );
    }
    return null;
  }
}
