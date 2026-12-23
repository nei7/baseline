import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/assistant.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../help/crisis_lines.dart';
import 'assistant_parts.dart';
import 'assistant_store.dart';

const _ideas = ['day', 'week', 'habit', 'meal'];

/// The front page of the assistant: the first time, what it is and the question of consent; later
/// a place to ask, the summaries of today and this week, and earlier conversations.
class AssistantPage extends ConsumerStatefulWidget {
  const AssistantPage({super.key});

  @override
  ConsumerState<AssistantPage> createState() => _AssistantPageState();
}

class _AssistantPageState extends ConsumerState<AssistantPage> with Reloading {
  String? _errorKey;
  bool _loaded = false;
  bool _saving = false;

  @override
  Future<void> load() async {
    String? errorKey;
    try {
      final store = ref.read(assistantProvider);
      await store.loadFront();
      if (store.state == null) throw ApiProblem.network;
    } on Object catch (error) {
      errorKey = problemMessageKey(error);
    }
    if (mounted) {
      setState(() {
        _errorKey = errorKey;
        _loaded = _loaded || errorKey == null;
      });
    }
  }

  Future<void> _agree(AssistantAllow allow) async {
    setState(() => _saving = true);
    try {
      await ref.read(assistantProvider).saveSettings(AssistantSettingsInput(enabled: true, allow: allow.sent));
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _ask(String text) {
    final store = ref.read(assistantProvider);
    final id = store.begin();
    unawaited(store.ask(text));
    _visit(id);
  }

  /// Opens a conversation; back here, the list and summaries are read again,
  /// since the conversation may be new or gone.
  void _visit(String id) {
    unawaited(
      context.push('/assistant/$id').then((_) {
        if (mounted) unawaited(load());
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(assistantProvider);
    final state = store.state;
    return PageBody(
      title: t('assistant.title'),
      description: t('assistant.lead'),
      onRefresh: load,
      actions: [
        if (store.ready) IconBtn(LucideIcons.slidersHorizontal, label: t('assistant.settings.title'), onPressed: () => context.push('/assistant/settings')),
      ],
      children: [
        if (!_loaded || state == null)
          Waiting(errorKey: _errorKey, onRetry: load)
        else if (!state.available)
          Notice(t('assistant.off.title'), body: t('assistant.off.body'), icon: LucideIcons.plugZap)
        else if (!state.enabled)
          AppCard(
            child: Gaps(12, [
              Semantics(header: true, child: Text(t('assistant.consent.title'), style: context.strong.copyWith(fontSize: 18))),
              AssistantSettingsForm(
                state: state,
                submitLabel: t('assistant.consent.agree'),
                loading: _saving,
                onSubmit: _agree,
                onChangeWeekly: () => context.push('/assistant/settings'),
              ),
            ]),
          )
        else ...[
          Composer(placeholder: t('assistant.composer.first'), onSend: _ask),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final idea in _ideas)
                Btn(t('assistant.ideas.$idea'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => _ask(t('assistant.ideas.$idea'))),
            ],
          ),
          const SummaryCard(SummaryKind.day),
          const SummaryCard(SummaryKind.week),
          if (store.conversations.isNotEmpty)
            Gaps(4, [
              Semantics(header: true, child: Text(t('assistant.earlier'), style: context.strong)),
              Rows(gap: 0, [
                for (final conversation in store.conversations)
                  LinkRow(
                    title: conversation.title,
                    trailing: Text(dayMonth(localDateAt(conversation.lastMessageAt)), style: context.smallMuted),
                    onTap: () => _visit(conversation.id),
                  ),
              ]),
            ]),
        ],
      ],
    );
  }

  String localDateAt(String instant) => ref.read(sessionProvider).today(DateTime.parse(instant));
}

/// A conversation: what was said, the answer as it is written, proposals as cards, and a place to go on.
class ConversationPage extends ConsumerStatefulWidget {
  const ConversationPage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<ConversationPage> createState() => _ConversationPageState();
}

class _ConversationPageState extends ConsumerState<ConversationPage> {
  final _scroll = ScrollController();
  late final AssistantStore _store = ref.read(assistantProvider);
  String? _errorKey;

  /// The newest words stay in view, unless the person scrolled up to read.
  bool _atEnd = true;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() => _atEnd = !_scroll.hasClients || _scroll.position.extentAfter < 160);
    _store.addListener(_follow);
    // Just begun on the front page: the first answer is already on its way.
    scheduleMicrotask(() {
      if (_store.messages.isEmpty || _store.writing == null) unawaited(_load());
      if (_store.state == null) unawaited(_store.loadState());
    });
    ref.listenManual(resumedProvider, (_, _) {
      if (_store.writing == null && _store.failure == null) unawaited(_load());
    });
  }

  Future<void> _load() async {
    String? errorKey;
    try {
      await _store.open(widget.id);
    } on Object catch (error) {
      errorKey = problemMessageKey(error);
    }
    if (mounted) setState(() => _errorKey = errorKey);
  }

  void _follow() {
    if (!_atEnd) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent);
    });
  }

  @override
  void dispose() {
    _store
      ..removeListener(_follow)
      ..leave();
    _scroll.dispose();
    super.dispose();
  }

  void _send(String text) {
    _atEnd = true;
    unawaited(_store.ask(text));
  }

  Future<void> _remove() async {
    if (!await confirm(context, title: t('assistant.remove.title'), body: t('assistant.remove.body'), yes: t('assistant.remove.confirm'))) return;
    try {
      await _store.removeConversation(widget.id);
      if (mounted) context.pop();
    } on Object catch (error) {
      toastProblem(error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(assistantProvider);
    final writing = store.writing;
    final closed = store.conversation != null && !store.conversation!.open;
    // Any word of danger in the conversation keeps the numbers on the screen.
    final crisis = (writing?.crisis ?? false) || store.messages.any((message) => message.crisis);
    final tool = writing?.tool;
    final activity = t(switch (tool) {
      null || 'show_crisis_resources' => 'assistant.writing.thinking',
      _ when tool.startsWith('propose_') => 'assistant.writing.proposing',
      _ => 'assistant.writing.looking',
    });

    return PageBody(
      controller: _scroll,
      title: store.conversation?.title,
      actions: [if (store.conversation != null) IconBtn(LucideIcons.trash2, label: t('assistant.remove.open'), onPressed: _remove)],
      footer: closed
          ? null
          : _Footer(
              child: Gaps(8, [
                Composer(placeholder: t('assistant.composer.next'), disabled: writing != null, onSend: _send),
                Text(t('assistant.notAPerson'), style: context.tiny),
              ]),
            ),
      children: [
        if (_errorKey != null) Notice(t(_errorKey!), icon: LucideIcons.wifiOff, tone: Tone.error, actions: [_retry(_load)]),
        Semantics(
          container: true,
          label: t('assistant.conversation'),
          child: Gaps(20, [
            for (final message in store.messages) _Message(message),
            if (writing != null)
              Gaps(12, [
                if (writing.text.isNotEmpty) _Words(writing.text, role: MessageRole.assistant),
                for (final action in writing.actions) ActionCard(action),
                if (writing.text.isEmpty || tool != null)
                  Semantics(
                    liveRegion: true,
                    child: Row(
                      spacing: 8,
                      children: [
                        SizedBox.square(dimension: 14, child: CircularProgressIndicator(strokeWidth: 2, color: context.colors.muted)),
                        Text(activity, style: context.smallMuted),
                      ],
                    ),
                  ),
              ]),
          ]),
        ),
        // Shown by the app itself, at once, whatever the assistant answers.
        if (crisis)
          Semantics(
            container: true,
            label: t('assistant.crisis.title'),
            child: Gaps(12, [
              Semantics(header: true, child: Text(t('assistant.crisis.title'), style: context.strong.copyWith(fontSize: 18))),
              Text(t('assistant.crisis.body'), style: context.body),
              const CrisisLines(),
            ]),
          ),
        if (store.failure != null || store.unanswered)
          Notice(
            store.failure != null ? t(store.failure!) : t('assistant.unanswered'),
            icon: LucideIcons.circleAlert,
            actions: [
              if (store.unanswered && !closed) Btn(t('assistant.askAgain'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: store.retry),
            ],
          ),
        if (closed)
          Gaps(12, [
            Text(t('assistant.closed'), style: context.smallMuted),
            Align(
              alignment: Alignment.centerLeft,
              child: Btn(t('assistant.startNew'), icon: LucideIcons.plus, onPressed: () => context.pop()),
            ),
          ]),
      ],
    );
  }

  Widget _retry(VoidCallback onTap) => Btn(t('common.retry'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: onTap);
}

/// The place to type, over the bottom of the screen.
class _Footer extends StatelessWidget {
  const _Footer({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: context.colors.background,
      border: Border(top: BorderSide(color: context.colors.border)),
    ),
    child: Padding(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
      child: Center(
        child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 720), child: child),
      ),
    ),
  );
}

class _Message extends StatelessWidget {
  const _Message(this.message);
  final AssistantMessage message;

  @override
  Widget build(BuildContext context) => Gaps(12, [
    if (message.text.isNotEmpty) _Words(message.text, role: message.role),
    for (final action in message.actions) ActionCard(action),
    if (message.stopped case final stopped?) Text(t('assistant.stopped.${stopped.wire}'), style: context.smallMuted),
  ]);
}

/// What was said: the person's words in a bubble at the right, the assistant's plain at the left.
class _Words extends StatelessWidget {
  const _Words(this.text, {required this.role});
  final String text;
  final MessageRole role;

  @override
  Widget build(BuildContext context) {
    final mine = role == MessageRole.user;
    final words = Semantics(
      label: '${t('assistant.from.${role.wire}')}$text',
      child: ExcludeSemantics(
        child: SelectableText(text, style: context.body.copyWith(color: mine ? context.colors.highlighted : context.colors.text)),
      ),
    );
    if (!mine) return words;
    return Align(
      alignment: Alignment.centerRight,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.85),
        child: DecoratedBox(
          decoration: BoxDecoration(color: context.colors.elevated, borderRadius: BorderRadius.circular(18)),
          child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10), child: words),
        ),
      ),
    );
  }
}

/// What the assistant may read, whether it writes the review of the week by itself, what it cost
/// this month, and the way to switch it off.
class AssistantSettingsPage extends ConsumerStatefulWidget {
  const AssistantSettingsPage({super.key});

  @override
  ConsumerState<AssistantSettingsPage> createState() => _AssistantSettingsPageState();
}

class _AssistantSettingsPageState extends ConsumerState<AssistantSettingsPage> with Reloading {
  bool _saving = false;
  bool _savingWeekly = false;

  @override
  Future<void> load() => ref.read(assistantProvider).loadState();

  /// Kept at once, like a reminder: there is no button to forget.
  Future<void> _saveWeekly(AssistantWeekly weekly) async {
    setState(() => _savingWeekly = true);
    try {
      await ref.read(assistantProvider).saveWeekly(weekly);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _savingWeekly = false);
    }
  }

  Future<void> _save(AssistantAllow allow, {bool enabled = true}) async {
    setState(() => _saving = true);
    try {
      await ref.read(assistantProvider).saveSettings(AssistantSettingsInput(enabled: enabled, allow: allow.sent));
      toast(t(enabled ? 'assistant.settings.saved' : 'assistant.settings.switchedOff'), icon: LucideIcons.check);
      if (mounted) context.pop();
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(assistantProvider.select((store) => store.state));
    return PageBody(
      title: t('assistant.settings.title'),
      children: [
        if (state == null)
          const Waiting()
        else ...[
          AppCard(
            child: AssistantSettingsForm(state: state, submitLabel: t('common.save'), loading: _saving, onSubmit: _save),
          ),
          // Also with the assistant off, when this was left on: it would start again with the next yes.
          if (state.enabled || state.weekly.on)
            AppCard(
              label: t('assistant.week.title'),
              child: Gaps(12, [
                Heading(t('assistant.week.title')),
                SwitchRow(
                  t('assistant.week.auto.switch'),
                  description: t('assistant.week.auto.when'),
                  value: state.weekly.on,
                  onChanged: _savingWeekly ? null : (on) => _saveWeekly(AssistantWeekly(on: on, time: state.weekly.time)),
                ),
                if (state.weekly.on)
                  Align(
                    alignment: Alignment.centerLeft,
                    child: SizedBox(
                      width: 140,
                      child: TimeBox(
                        value: state.weekly.time,
                        label: t('assistant.week.auto.hour'),
                        onChanged: (time) => _saveWeekly(AssistantWeekly(on: true, time: time ?? state.weekly.time)),
                      ),
                    ),
                  ),
                Text(t('assistant.week.auto.note'), style: context.smallMuted),
              ]),
            ),
          AppCard(
            child: Gaps(6, [
              Heading(t('assistant.settings.cost')),
              Text(
                t('assistant.settings.spent', {'spent': formatDecimal(state.spentUsd), 'budget': formatDecimal(state.budgetUsd)}),
                style: context.body.copyWith(fontFeatures: tabular),
              ),
              Text(t('assistant.settings.costNote', {'model': state.model ?? ''}), style: context.smallMuted),
            ]),
          ),
          if (state.enabled)
            AppCard(
              child: Heading(
                t('assistant.settings.off'),
                hint: t('assistant.settings.offNote'),
                trailing: Btn(
                  t('assistant.settings.offButton'),
                  look: Look.outline,
                  tone: Tone.neutral,
                  small: true,
                  onPressed: _saving ? null : () => _save(state.allow, enabled: false),
                ),
              ),
            ),
        ],
      ],
    );
  }
}
