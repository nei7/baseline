import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/coding_view.dart';
import '../../domain/dates.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import 'coding_store.dart';

/// The first answer after a link is not the last word: the server goes on reading, the hours of the
/// days first and then older days, a week a minute. So a link is asked about again as often while
/// the card is on the screen, and whenever the person comes back to the app.
const lookAgain = Duration(minutes: 1);

/// Pasting a token, undoing the link, or removing the days that stayed after it was undone.
enum _Step { link, unlink, forget }

/// The link with WakaTime, which counts the time spent in an editor. The person pastes a token of
/// their own account; the server keeps it sealed and reads the days with it, and nothing ever shows
/// it again. Here is also how the last reading went, and the way to undo the link, with or without
/// the days that were read. A server from before WakaTime has no such card at all.
class CodingCard extends ConsumerStatefulWidget {
  const CodingCard({super.key});

  @override
  ConsumerState<CodingCard> createState() => _CodingCardState();
}

class _CodingCardState extends ConsumerState<CodingCard> with Reloading {
  /// The last time the link was asked about, no answer came and there was none from before.
  bool _failed = false;
  bool _refreshing = false;
  late final Timer _again;

  @override
  void initState() {
    super.initState();
    _again = Timer.periodic(lookAgain, (_) => _look());
  }

  @override
  void dispose() {
    _again.cancel();
    super.dispose();
  }

  /// Only a link is read on, and only an app in front has somebody looking at it.
  void _look() {
    final inFront = switch (WidgetsBinding.instance.lifecycleState) {
      null || AppLifecycleState.resumed => true,
      _ => false,
    };
    final store = ref.read(codingProvider);
    if (inFront && (store.link?.linked ?? false)) unawaited(store.load());
  }

  @override
  Future<void> load() async {
    final found = await ref.read(codingProvider).load();
    if (mounted) setState(() => _failed = !found);
  }

  Future<void> _refresh() async {
    setState(() => _refreshing = true);
    try {
      final link = await ref.read(codingProvider).refresh();
      // What went wrong with the reading itself is in the link, and the card says it.
      if (link.linked && link.problem == null) toast(t('coding.refresh.done'), icon: LucideIcons.check);
    } on Object catch (error) {
      // Asked for again too soon is no failure: the days were read a moment ago.
      if (error is ApiProblem && error.code == 'rate_limited') {
        toast(t('coding.refresh.wait'));
      } else {
        toastProblem(error);
      }
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  void _show(_Step step, CodingLink link) {
    final (title, lead) = switch (step) {
      _Step.link => (t(link.linked ? 'coding.link.changeTitle' : 'coding.link.title'), t('coding.how')),
      _Step.unlink => (t('coding.unlink.title'), t('coding.unlink.lead')),
      _Step.forget => (t('coding.forget.title'), t('coding.forget.lead')),
    };
    unawaited(showSheet<void>(context, title: title, description: lead, builder: (_) => _CodingForm(step)));
  }

  /// The days there is any coding for: one, or from when to when. null: none.
  String? _days(CodingLink link, LocalDate today) {
    final CodingLink(:days, :firstDay, :lastDay) = link;
    if (days == 0 || firstDay == null || lastDay == null) return null;
    // The year is said of a day that is not in this one.
    String day(LocalDate date) => date.substring(0, 4) == today.substring(0, 4) ? dayMonth(date) : dayMonthYear(date);
    return days == 1 ? t('coding.state.oneDay', {'day': day(firstDay)}) : t('coding.state.days', {'n': days, 'first': day(firstDay), 'last': day(lastDay)});
  }

  /// How the link stands, a line for each thing. Somebody who never linked it has nothing to be told.
  List<String> _state(CodingLink link, {required LocalDate today, required String timeZone}) {
    final days = _days(link, today);
    if (!link.linked) return days == null ? const [] : [t('coding.state.off'), days];
    final read = switch (link.lastAt) {
      null => t('coding.state.never'),
      final at => t('coding.state.read', {'when': momentText(at, timeZone)}),
    };
    return ['${t('coding.state.on')} $read', days ?? t('coding.state.noDays'), if (!link.hours) t('coding.noHours')];
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(codingProvider);
    final session = ref.watch(sessionProvider);
    final link = store.link;
    // Nothing until the server has said that it knows of WakaTime: an older one never does, and a
    // card that came and went again would only be in the way.
    if (store.known == false || (link == null && !_failed)) return const SizedBox.shrink();
    final problem = problemKey(link?.problem);
    return AppCard(
      label: t('coding.title'),
      child: Gaps(12, [
        Heading(
          t('coding.title'),
          trailing: link == null || link.linked
              ? null
              : Btn(t('coding.link.open'), icon: LucideIcons.link, look: Look.soft, small: true, onPressed: () => _show(_Step.link, link)),
        ),
        // Under both, at its full width: it is too long to stand in a column next to the button.
        Text('${t('coding.lead')} ${t('coding.sealed')}', style: context.smallMuted),
        if (link == null)
          Notice(
            t('coding.failed'),
            icon: LucideIcons.circleAlert,
            tone: Tone.warning,
            actions: [Btn(t('common.retry'), onPressed: load, look: Look.outline, tone: Tone.neutral, small: true)],
          )
        else ...[
          for (final line in _state(link, today: session.today(), timeZone: session.timeZone)) Text(line, style: context.small),
          if (problem != null) Notice(t(problem), icon: LucideIcons.triangleAlert, tone: Tone.warning),
          if (link.linked)
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                Btn(
                  t('coding.refresh.label'),
                  icon: LucideIcons.refreshCw,
                  look: Look.outline,
                  tone: Tone.neutral,
                  small: true,
                  loading: _refreshing,
                  onPressed: _refresh,
                ),
                Btn(t('coding.link.change'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => _show(_Step.link, link)),
                Btn(t('coding.unlink.open'), look: Look.ghost, tone: Tone.neutral, small: true, onPressed: () => _show(_Step.unlink, link)),
              ],
            )
          else if (link.days > 0)
            Align(
              alignment: Alignment.centerLeft,
              child: Btn(t('coding.forget.open'), look: Look.link, tone: Tone.neutral, small: true, onPressed: () => _show(_Step.forget, link)),
            ),
        ],
      ]),
    );
  }
}

/// What one of the three windows of the card asks for, and what came of it.
class _CodingForm extends ConsumerStatefulWidget {
  const _CodingForm(this.step);
  final _Step step;

  @override
  ConsumerState<_CodingForm> createState() => _CodingFormState();
}

class _CodingFormState extends ConsumerState<_CodingForm> {
  /// The token while it is typed. It is a secret: the field hides it, it is never written down or
  /// logged, and it is gone from here as soon as the server has answered about it.
  final _token = TextEditingController();
  bool _withDays = false;
  bool _busy = false;

  /// What went wrong with the last try, and under it what that means for the person.
  ({String title, String? body})? _problem;

  @override
  void initState() {
    super.initState();
    // A token the server would not even try is not sent: the button follows what is typed.
    _token.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _token.dispose();
    super.dispose();
  }

  Future<void> _attempt(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _problem = null;
    });
    try {
      await action();
    } on Object catch (error) {
      if (mounted) setState(() => _problem = (title: t(problemMessageKey(error), {'min': 10}), body: null));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _link() => _attempt(() async {
    final token = codingToken(_token.text);
    if (token == null) return;
    final store = ref.read(codingProvider);
    final answer = await store.saveToken(token);
    if (!mounted) return;
    // The server has it now, or would not have it: either way it is of no more use here.
    _token.clear();
    final why = refusalKey(answer.problem);
    if (why != null) {
      // What the answer says is about the token that was pasted, not about the link: the card behind the window stays as it was.
      // A link that was there, with nothing wrong at the last look, goes on working with the token it has.
      final works = answer.linked && store.link != null && store.link!.problem == null;
      setState(() => _problem = (title: t('coding.link.notKept'), body: [t(why), if (works) t('coding.link.stillWorks')].join(' ')));
      return;
    }
    Navigator.pop(context);
    toast(t('coding.link.done'), body: t('coding.link.more'), icon: LucideIcons.check);
  });

  Future<void> _unlink() => _attempt(() async {
    final forget = widget.step == _Step.forget;
    final days = forget || _withDays;
    await ref.read(codingProvider).unlink(withDays: days);
    if (!mounted) return;
    Navigator.pop(context);
    toast(
      t(
        forget
            ? 'coding.forget.done'
            : days
            ? 'coding.unlink.doneWithDays'
            : 'coding.unlink.done',
      ),
      icon: LucideIcons.check,
    );
  });

  @override
  Widget build(BuildContext context) {
    final step = widget.step;
    final linking = step == _Step.link;
    final sendable = codingToken(_token.text) != null;
    final days = ref.watch(codingProvider).link?.days ?? 0;
    return Gaps(16, [
      if (linking)
        Field(
          t('coding.link.token'),
          child: TextField(
            controller: _token,
            // Hidden, and nothing learns it: not the keyboard, and not what fills in passwords.
            obscureText: true,
            autocorrect: false,
            enableSuggestions: false,
            enableIMEPersonalizedLearning: false,
            autofillHints: const <String>[],
            keyboardType: TextInputType.visiblePassword,
            textCapitalization: TextCapitalization.none,
            textInputAction: TextInputAction.done,
            inputFormatters: [LengthLimitingTextInputFormatter(tokenMaxLength)],
            enabled: !_busy,
            onSubmitted: (_) {
              if (sendable) unawaited(_link());
            },
            style: context.body.copyWith(color: context.colors.highlighted),
          ),
        ),
      if (step == _Step.unlink && days > 0) CheckRow(t('coding.unlink.withDays'), value: _withDays, onChanged: (on) => setState(() => _withDays = on)),
      if (_problem case (:final title, :final body)?) Notice(title, body: body, tone: Tone.error),
      Btn(
        t(
          linking
              ? 'coding.link.submit'
              : step == _Step.unlink
              ? 'coding.unlink.submit'
              : 'coding.forget.submit',
        ),
        tone: linking ? Tone.primary : Tone.error,
        loading: _busy,
        block: true,
        onPressed: linking && !sendable ? null : (linking ? _link : _unlink),
      ),
    ]);
  }
}
