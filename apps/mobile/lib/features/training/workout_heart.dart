import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/load.dart';
import '../../domain/scores.dart';
import '../../domain/signals.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/day_chart.dart';
import '../../widgets/more.dart';
import '../../widgets/zone_bar.dart';
import '../nights/nights_store.dart';
import '../nights/strap_store.dart';
import '../scores/score_parts.dart';

/// The pulse right now, from the strap of this phone, for as long as this is on the screen. Nothing is
/// there without a strap. With one, a dash stands for a pulse that is not heard: an old number would
/// pass for the one now.
class PulseNow extends ConsumerStatefulWidget {
  const PulseNow({super.key});

  @override
  ConsumerState<PulseNow> createState() => _PulseNowState();
}

class _PulseNowState extends ConsumerState<PulseNow> with WidgetsBindingObserver {
  late final StrapStore _strap;

  @override
  void initState() {
    super.initState();
    _strap = ref.read(strapProvider);
    WidgetsBinding.instance.addObserver(this);
    _strap.follow().ignore();
  }

  /// With the app out of sight the strap is let go, for the hourly visit and for the battery. It goes
  /// on writing the pulse down by itself.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _strap.follow().ignore();
    if (state == AppLifecycleState.paused) _strap.unfollow().ignore();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _strap.unfollow().ignore();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (ref.watch(strapProvider.select((store) => store.strap == null))) return const SizedBox.shrink();
    return ValueListenableBuilder(
      valueListenable: _strap.pulse,
      builder: (context, beats, _) => Semantics(
        label: t('signals.workout.now'),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 4,
          children: [
            Icon(LucideIcons.heartPulse, size: 16, color: context.colors.muted),
            Text(
              beats == null ? '–' : '$beats/min',
              style: context.small.copyWith(fontWeight: FontWeight.w600, color: context.colors.highlighted, fontFeatures: tabular),
            ),
          ],
        ),
      ),
    );
  }
}

/// The pulse of a finished workout, with the moments its sets were ticked off, and the load worked out
/// from that pulse, on its scale of 0 to 21 with the word for where it lies there. It comes from the
/// memory of the strap and may arrive hours later, so a workout without it says nothing about it. The
/// load knows nothing of sets and weights, and the card says so.
class WorkoutHeartCard extends ConsumerStatefulWidget {
  const WorkoutHeartCard(this.workout, {super.key});
  final Workout workout;

  @override
  ConsumerState<WorkoutHeartCard> createState() => _WorkoutHeartCardState();
}

class _WorkoutHeartCardState extends ConsumerState<WorkoutHeartCard> with Reloading {
  WorkoutHeart? _heart;

  /// Whether the server said anything of a load, even that it is not known. An older one does not,
  /// and then neither does the card.
  bool _knowsLoad = false;

  @override
  Future<void> load() async {
    try {
      final answer = await ref.read(apiProvider).send('GET', ApiPath.getWorkoutHeart(id: widget.workout.id)) as Json;
      final heart = WorkoutHeart.fromJson(answer);
      if (!mounted || heart.average == null) return;
      if (!ref.read(nightsProvider).loaded) await ref.read(nightsProvider).load();
      if (!mounted) return;
      setState(() {
        _heart = heart;
        _knowsLoad = answer.containsKey('load');
      });
    } on Object catch (error) {
      // Without a connection the workout itself is still here, and that is what the page is about.
      debugPrint('The pulse of the workout could not be read: $error');
    }
  }

  @override
  Widget build(BuildContext context) {
    final heart = _heart;
    if (heart == null) return const SizedBox.shrink();
    final every = heart.everySec / 60;
    final minutes = heart.beats.length * every;
    final nights = ref.watch(nightsProvider);
    final content = ref.watch(contentProvider);
    final WorkoutHeart(:load, :zoneMin, :strain, :strainBand) = heart;
    return AppCard(
      child: Gaps(12, [
        Heading(t('signals.workout.title'), hint: heart.trackers.map(nights.nameOf).join(', ')),
        Row(
          children: [
            Expanded(child: Figure(t('signals.heart.average'), '${heart.average}/min')),
            Expanded(child: Figure(t('signals.heart.highest'), '${heart.highest}/min')),
          ],
        ),
        DayChart(
          heart.beats,
          every: every,
          mark: DayMark.line,
          color: context.colors.strength,
          label: t('signals.workout.title'),
          unit: t('signals.heart.unit'),
          tableEvery: (1 / every).round().clamp(1, 60),
          tickEvery: [5, 10, 15, 30, 60, 120].firstWhere((step) => minutes / step <= 5, orElse: () => 240),
          timeText: (minute) => minute == minute.roundToDouble() ? '${minute.round()} min' : formatClock((minute * 60).round()),
          moments: [
            for (final minute in setMinutes(widget.workout.exercises, widget.workout.startedAt))
              if (minute >= 0 && minute <= minutes) minute,
          ],
          momentsLabel: t('signals.workout.sets'),
        ),
        Text(t('signals.workout.note'), style: context.smallMuted),
        Fold(t('signals.workout.source'), child: Sources([content.source('moghaddam2026')])),
        if (_knowsLoad) ...[
          const Divider(),
          if (load != null && zoneMin != null) ...[
            MergeSemantics(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(t('signals.load.workout.title'), style: context.smallMuted),
                  // On the scale of 0 to 21, with the word for it. A server from before the scale says only the sum.
                  if (strain == null)
                    Text(amountText(load), style: context.title.copyWith(fontFeatures: tabular))
                  else ...[
                    Text(t('scores.outOf', {'value': formatDecimal(strain, 1), 'most': strainMost}), style: context.title.copyWith(fontFeatures: tabular)),
                    if (strainBand != null)
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        spacing: 6,
                        children: [
                          Dot(context.colors.strain(strainBand), size: 8),
                          Text(strainWord(strainBand), style: context.small),
                        ],
                      ),
                    Text(t('signals.load.raw', {'load': amountText(load)}), style: context.tiny),
                  ],
                ],
              ),
            ),
            ZoneBar(zoneMin),
            Text(t('signals.load.workout.note'), style: context.smallMuted),
            Fold(t('signals.load.workout.source'), child: Sources([content.source('zhang2020')])),
          ] else
            Gaps(4, [
              Text(t('signals.load.workout.title'), style: context.smallMuted),
              Text(t('signals.load.workout.missing'), style: context.smallMuted),
              Align(
                alignment: Alignment.centerLeft,
                child: Btn(t('signals.load.workout.more'), look: Look.link, tone: Tone.neutral, small: true, onPressed: () => context.push('/mind/signals')),
              ),
            ]),
        ],
      ]),
    );
  }
}
