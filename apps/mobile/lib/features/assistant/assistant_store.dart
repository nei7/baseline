import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/assistant.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../habits/habits_data.dart';
import '../kitchen/recipes_store.dart';
import '../kitchen/shopping_store.dart';
import '../nutrition/nutrition_store.dart';
import '../plan/planner_store.dart';
import '../reminders/week_ready.dart';
import '../today/today_store.dart';
import '../training/training_store.dart';
import 'event_stream.dart';

final assistantProvider = personalStore(AssistantStore.new);

/// The answer being written: what has arrived of it so far.
class Writing {
  String text = '';

  /// The tool the assistant is looking something up with, until words come again.
  String? tool;
  List<AssistantAction> actions = [];
  bool crisis = false;
}

/// How often to look whether an answer that is being written elsewhere is ready.
const _pollEvery = Duration(seconds: 3);

/// The assistant. Conversations live on the server only and need a connection: nothing said here
/// is kept on the phone.
class AssistantStore extends PersonalStore {
  AssistantStore(super.ref) : _ref = ref;
  final Ref _ref;

  /// null until the server has said whether there is an assistant at all.
  AssistantState? state;
  List<Conversation> conversations = const [];
  AssistantSummaries summaries = const AssistantSummaries(day: null, week: null);

  /// The weeks that have a review, the latest first. The reviews themselves are read when asked for.
  List<WeekListed> weeks = const [];

  Conversation? conversation;
  List<AssistantMessage> messages = const [];
  Writing? writing;

  /// Why the last answer did not come.
  String? failure;

  /// Which conversation is on the screen: answers to an earlier one must not land in a later one.
  String _shown = '';
  Timer? _poll;

  /// Ends the answers being read when the person logs out.
  final _gone = Completer<void>();

  bool get ready => state != null && state!.available && state!.enabled;

  /// The last question is still without an answer, and nobody is writing one.
  bool get unanswered => writing == null && messages.lastOrNull?.role == MessageRole.user;

  /// What the server says of the assistant. The phone that tells of a written review learns from it
  /// whether one is written by itself.
  void _took(AssistantState fresh) {
    state = fresh;
    changed();
    unawaited(_ref.read(weekReadyProvider).took(fresh));
  }

  Future<void> loadState() async {
    try {
      _took(await api.getAssistant());
    } on Object {
      // What was known stays; the screens of the assistant say themselves when there is no connection.
    }
  }

  Future<void> saveSettings(AssistantSettingsInput input) async => _took(await api.putAssistantSettings(body: input));

  /// Whether the review of the week is written by itself on Monday, and from which hour.
  Future<void> saveWeekly(AssistantWeekly weekly) async => _took(await api.putAssistantWeekly(body: weekly));

  /// The front page: earlier conversations, the summaries of today and this week, and the weeks reviewed before.
  Future<void> loadFront() async {
    final (list, written) = (api.listConversations(), api.getAssistantSummaries(date: currentDate));
    // Together: the first to fail says why, in its own words.
    await Future.wait<void>([list, written, loadWeeks(), loadState()]);
    conversations = (await list).items;
    summaries = await written;
    changed();
  }

  Future<void> loadWeeks() async {
    weeks = (await api.listAssistantWeeks()).items;
    changed();
  }

  /// The review of the week a day belongs to; null when nobody wrote one.
  Future<WeekReview?> loadWeek(LocalDate date) async {
    try {
      return await api.getAssistantWeek(date: date);
    } on ApiProblem catch (error) {
      if (error.code == 'not_found') return null;
      rethrow;
    }
  }

  /// Has the review of a week written, in place of an earlier one, and answers with it. [to] is the
  /// last day it counts: today in the week that goes on, the Sunday of one that is over.
  Future<WeekReview?> writeWeek(LocalDate to) async {
    final short = await api.putAssistantSummary(kind: SummaryKind.week, date: to);
    // The card of this week on the front page is the short form of the same review.
    if (startOfIsoWeek(to) == startOfIsoWeek(currentDate)) summaries = summaries.copyWith(week: short);
    changed();
    unawaited(loadState());
    unawaited(loadWeeks().catchError((Object _) {}));
    return loadWeek(to);
  }

  void _show(ConversationView view) {
    conversation = view.conversation;
    messages = view.messages;
    _poll?.cancel();
    if (view.running) {
      // Written by a request that lost its listener: wait for it here.
      writing = Writing();
      _poll = Timer(_pollEvery, () => unawaited(open(view.conversation.id).catchError((Object _) {})));
    } else {
      writing = null;
    }
    changed();
  }

  /// Puts a conversation on the screen.
  Future<void> open(String id) async {
    if (_shown != id) {
      _shown = id;
      conversation = null;
      messages = const [];
      writing = null;
      failure = null;
      changed();
    }
    final view = await api.getConversation(id: id);
    if (_shown == id && !isGone) _show(view);
  }

  void leave() => _poll?.cancel();

  /// An empty conversation; it comes to be on the server with its first question.
  String begin() {
    _poll?.cancel();
    _shown = newId();
    conversation = null;
    messages = const [];
    writing = null;
    failure = null;
    changed();
    return _shown;
  }

  Future<void> _stream(String conversationId, AssistantMessage question) async {
    final chunks = api.stream(
      'POST',
      ApiPath.askAssistant(id: conversationId),
      AssistantAsk(id: question.id, text: question.text, date: currentDate).toJson(),
      until: _gone.future,
    );
    await for (final data in readEvents(chunks)) {
      final event = AssistantEvent.fromJson(jsonDecode(data) as Json);
      if (event is AssistantEventFailed) throw ApiProblem(event.code.wire, 0);
      if (_shown != conversationId || isGone) {
        if (event is AssistantEventDone) return;
        continue;
      }
      if (event is AssistantEventDone) {
        messages = [...messages, event.message];
        writing = null;
        changed();
        return;
      }
      final draft = writing;
      if (draft == null) continue;
      switch (event) {
        case AssistantEventText(:final text):
          draft
            ..text += text
            ..tool = null;
        case AssistantEventTool(:final name):
          draft.tool = name;
        case AssistantEventAction(:final action):
          draft.actions = [...draft.actions, action];
        case AssistantEventCrisis():
          draft.crisis = true;
        case AssistantEventDone() || AssistantEventFailed():
          break;
      }
      changed();
    }
    // The connection ended before the answer did.
    if (!isGone) throw ApiProblem.network;
  }

  Future<void> _answerTo(String conversationId, AssistantMessage question) async {
    failure = null;
    writing = Writing();
    changed();
    try {
      await _stream(conversationId, question);
      unawaited(loadState());
      // The first answer: the conversation now exists and has a title.
      if (conversation == null && _shown == conversationId) await open(conversationId).catchError((Object _) {});
    } on Object catch (error) {
      if (_shown != conversationId || isGone) return;
      // The server writes to the end even when the line breaks: look whether it still does, or is done.
      final lost = error is ApiProblem && (error.isNetwork || error.code == 'conflict');
      if (lost) {
        try {
          await open(conversationId);
          if (writing != null || messages.lastOrNull?.role == MessageRole.assistant) return;
        } on Object {
          // Still no connection: say so below.
        }
      }
      if (_shown != conversationId || isGone) return;
      writing = null;
      failure = problemMessageKey(error);
      changed();
    }
  }

  /// Asks a question in the conversation on the screen.
  Future<void> ask(String text) async {
    final conversationId = _shown;
    final question = AssistantMessage(
      id: newId(),
      role: MessageRole.user,
      text: text,
      actions: const [],
      crisis: mentionsSelfHarm(text),
      stopped: null,
      createdAt: DateTime.now().toUtc().toIso8601String(),
    );
    messages = [...messages, question];
    changed();
    await _answerTo(conversationId, question);
  }

  /// Asks the last question again. The server goes on where it stopped and never answers twice.
  Future<void> retry() async {
    final question = messages.lastOrNull;
    if (question?.role == MessageRole.user) await _answerTo(_shown, question!);
  }

  /// Accepts or rejects a proposal, and lets the rest of the app see what it changed.
  Future<void> decide(AssistantAction action, {required bool accept}) async {
    final decided = await api.decideAssistantAction(
      id: action.id,
      body: ActionDecision(accept: accept, date: currentDate),
    );
    List<AssistantAction> replaced(List<AssistantAction> actions) => [for (final other in actions) other.id == decided.id ? decided : other];
    messages = [for (final message in messages) message.copyWith(actions: replaced(message.actions))];
    writing?.actions = replaced(writing!.actions);
    changed();
    if (decided.status != ActionStatus.accepted || isGone) return;
    switch (decided.proposal) {
      case AssistantProposalPlan():
        unawaited(_ref.read(plannerProvider).load());
      case AssistantProposalHabit():
        _ref.invalidate(habitsProvider);
        unawaited(_ref.read(todayProvider).load());
      case AssistantProposalMeal(:final date):
        unawaited(_ref.read(nutritionProvider).load(date));
      case AssistantProposalShopping():
        unawaited(_ref.read(shoppingProvider).load());
      case AssistantProposalRecipe():
        unawaited(_ref.read(recipesProvider).load());
      case AssistantProposalExercise() || AssistantProposalProgram():
        unawaited(_ref.read(trainingProvider).reload());
    }
  }

  Future<void> removeConversation(String id) async {
    await api.deleteConversation(id: id);
    conversations = [...conversations.where((other) => other.id != id)];
    if (_shown == id) begin();
    changed();
  }

  Future<void> writeSummary(SummaryKind kind) async {
    final written = await api.putAssistantSummary(kind: kind, date: currentDate);
    summaries = kind == SummaryKind.day ? summaries.copyWith(day: written) : summaries.copyWith(week: written);
    changed();
    unawaited(loadState());
    if (kind == SummaryKind.week) unawaited(loadWeeks().catchError((Object _) {}));
  }

  @override
  void dispose() {
    _poll?.cancel();
    if (!_gone.isCompleted) _gone.complete();
    super.dispose();
  }
}
