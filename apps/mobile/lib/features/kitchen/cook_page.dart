import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/stay_on.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../pictures/pictures.dart';
import 'kitchen_text.dart';
import 'kitchen_timers.dart';
import 'recipe_pages.dart';
import 'recipe_parts.dart';

/// Cooking with the phone on the counter: the ingredients first, then one step at a time in letters
/// that can be read from above the pot, with a timer where there is something to wait for. Where one
/// is stays in the address, so a timer leads back to its step.
class CookPage extends ConsumerStatefulWidget {
  const CookPage(this.id, {super.key, this.portions, this.step = 0});
  final String id;
  final int? portions;

  /// 0: getting the ingredients out. 1 and on: the steps. One past the last: done.
  final int step;

  @override
  ConsumerState<CookPage> createState() => _CookPageState();
}

class _CookPageState extends ConsumerState<CookPage> with OneRecipe {
  final Set<int> _checked = {};
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    // Hands are wet: the screen stays on.
    unawaited(stayOn(on: true));
    Future.microtask(() => openRecipe(widget.id));
  }

  @override
  void didUpdateWidget(CookPage old) {
    super.didUpdateWidget(old);
    if (old.step != widget.step && _scroll.hasClients) _scroll.jumpTo(0);
  }

  @override
  void dispose() {
    unawaited(stayOn(on: false));
    _scroll.dispose();
    super.dispose();
  }

  String _address(int portions, int step) => '/nutrition/recipes/${widget.id}/cook?portions=$portions&step=$step';

  @override
  Widget build(BuildContext context) {
    final recipe = this.recipe;
    if (recipe == null) {
      return PageBody(
        children: [Waiting(errorKey: errorKey, onRetry: () => openRecipe(widget.id))],
      );
    }
    final total = recipe.steps.length;
    final at = widget.step.clamp(0, total + 1);
    final portions = (widget.portions ?? recipe.servings).clamp(1, 50);
    final factor = portions / recipe.servings;
    void go(int step) => context.replace(_address(portions, step));
    return PopScope(
      // The back gesture turns one page back; the arrow at the top leaves the cooking.
      canPop: at == 0 || at > total,
      onPopInvokedWithResult: (left, _) {
        if (!left) go(at - 1);
      },
      child: PageBody(
        controller: _scroll,
        gap: 20,
        children: [
          Text(recipe.name, style: context.smallMuted, maxLines: 1, overflow: TextOverflow.ellipsis),
          if (at == 0) ...[
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 4,
              children: [
                Semantics(header: true, child: Text(t('recipes.cook.prepare'), style: context.title)),
                Text('${t('recipes.portions', const {}, portions)}. ${t('recipes.cook.prepareLead')}', style: context.smallMuted),
              ],
            ),
            RecipeIngredients(
              recipe.ingredients,
              factor: factor,
              checked: _checked,
              onCheck: (index, {required on}) => setState(() => on ? _checked.add(index) : _checked.remove(index)),
            ),
            Btn(t('recipes.cook.start'), trailing: LucideIcons.arrowRight, block: true, onPressed: () => go(1)),
          ] else if (at <= total)
            ..._step(recipe, at, portions: portions, go: go)
          else ...[
            const SizedBox(height: 16),
            Semantics(
              header: true,
              child: Text(t('recipes.cook.done'), style: context.title, textAlign: TextAlign.center),
            ),
            Text(
              t('recipes.cook.doneLead'),
              style: context.body.copyWith(color: context.colors.muted),
              textAlign: TextAlign.center,
            ),
            Btn(t('recipes.toDiary'), icon: LucideIcons.notebookPen, onPressed: () => logDish(context, recipe)),
            Btn(
              t('recipes.cook.backToRecipe'),
              look: Look.outline,
              tone: Tone.neutral,
              // Opened by a timer there may be no recipe underneath.
              onPressed: () => context.canPop() ? context.pop() : context.go('/nutrition'),
            ),
          ],
        ],
      ),
    );
  }

  List<Widget> _step(Recipe recipe, int at, {required int portions, required void Function(int step) go}) {
    final (step, total) = (recipe.steps[at - 1], recipe.steps.length);
    final address = _address(portions, at);
    final runs = ref.watch(kitchenTimersProvider.select((kitchen) => kitchen.timers.any((timer) => timer.path == address)));
    final progress = t('recipes.cook.progress', {'n': at, 'total': total});
    return [
      Gaps(8, [
        Semantics(
          header: true,
          child: Text(progress, style: context.smallMuted.copyWith(fontWeight: FontWeight.w500)),
        ),
        ExcludeSemantics(child: Bar(at / total, height: 6)),
      ]),
      ConstrainedBox(
        constraints: BoxConstraints(minHeight: step.pictureId == null ? 150 : 0),
        child: Semantics(
          liveRegion: true,
          child: Text(step.text, style: context.body.copyWith(fontSize: 23, height: 1.55, color: context.colors.highlighted)),
        ),
      ),
      if (step.pictureId case final id?) OwnPicture(id, key: ValueKey(id), height: 320, label: t('recipes.stepPhotoOf', {'n': at})),
      if (step.timerMin case final minutes?)
        if (runs)
          Text(t('recipes.cook.timerRunning'), style: context.smallMuted)
        else
          Btn(
            t('recipes.cook.setTimer', {'time': timeText(minutes)}),
            icon: LucideIcons.timer,
            look: Look.outline,
            tone: Tone.neutral,
            onPressed: () =>
                ref.read(kitchenTimersProvider).start(label: t('recipes.timers.name', {'n': at, 'dish': recipe.name}), path: address, minutes: minutes),
          ),
      Row(
        spacing: 12,
        children: [
          Expanded(
            child: Btn(t('recipes.cook.back'), icon: LucideIcons.arrowLeft, look: Look.outline, tone: Tone.neutral, block: true, onPressed: () => go(at - 1)),
          ),
          Expanded(
            child: Btn(
              t(at == total ? 'recipes.cook.finish' : 'recipes.cook.next'),
              trailing: at == total ? LucideIcons.check : LucideIcons.arrowRight,
              block: true,
              onPressed: () => go(at + 1),
            ),
          ),
        ],
      ),
      const Divider(),
      Fold(t('recipes.cook.ingredients'), child: RecipeIngredients(recipe.ingredients, factor: portions / recipe.servings)),
    ];
  }
}
