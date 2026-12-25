import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/kitchen.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import '../today/sync_notice.dart';
import 'kitchen_text.dart';
import 'shopping_lists.dart';
import 'shopping_store.dart';

/// The shopping lists, one at a time, in the order of a shop. What is in the basket moves to the end.
class ShoppingPage extends ConsumerStatefulWidget {
  const ShoppingPage({super.key, this.list});

  /// The list the address names, such as from "Otwórz listę": an id or [mainList]. Without one it is the one that was open last.
  final String? list;

  @override
  ConsumerState<ShoppingPage> createState() => _ShoppingPageState();
}

class _ShoppingPageState extends ConsumerState<ShoppingPage> with Reloading {
  String _typed = '';

  /// The list still to be opened because the address names it. Only once: coming back to the app must
  /// not take the person away from the one they have chosen since.
  late String? _asked = widget.list;

  @override
  void didUpdateWidget(ShoppingPage old) {
    super.didUpdateWidget(old);
    if (old.list == widget.list) return;
    _asked = widget.list;
    // Not during the build: the screen watches what this changes.
    scheduleMicrotask(() {
      if (mounted) unawaited(load());
    });
  }

  @override
  Future<void> load() async {
    final store = ref.read(shoppingProvider);
    await store.restore();
    // At once when the phone knows it; one begun elsewhere comes with the answer.
    if (store.loaded && (_asked == mainList || store.has(_asked))) _open(_asked);
    await store.load();
    if (store.loaded && _asked != null) _open(_asked);
  }

  void _open(String? id) {
    _asked = null;
    if (mounted) unawaited(ref.read(shoppingProvider).open(id));
  }

  void _add() {
    final name = _typed.trim();
    if (name.isEmpty) return;
    setState(() => _typed = '');
    ref.read(shoppingProvider).add(name);
  }

  /// The list as text, to send to whoever does the shopping.
  Future<void> _copy(Iterable<ShoppingItem> items) async {
    String line(ShoppingItem item) {
      final amount = amountText(item.grams, item.measure);
      return amount.isEmpty ? '- ${item.name}' : '- ${item.name}: $amount';
    }

    await Clipboard.setData(ClipboardData(text: items.map(line).join('\n')));
    toast(t('common.copied'), icon: LucideIcons.check);
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(shoppingProvider);
    final basket = [...store.items.where((item) => item.done)];
    final aisles = {
      for (final aisle in Aisle.values) aisle: [...store.items.where((item) => !item.done && aisleOf(item.name, item.category) == aisle)],
    }..removeWhere((_, items) => items.isEmpty);
    return PageBody(
      title: t('shopping.title'),
      description: t('shopping.lead'),
      onRefresh: load,
      children: [
        ShoppingLists(onOpen: _open),
        Row(
          spacing: 8,
          children: [
            Expanded(
              child: TextBox(
                value: _typed,
                onChanged: (value) => _typed = value,
                onSubmitted: (_) => _add(),
                action: TextInputAction.done,
                forMore: true,
                placeholder: t('shopping.add'),
                semanticLabel: t('shopping.add'),
                maxLength: 120,
              ),
            ),
            Btn(t('shopping.addButton'), icon: LucideIcons.plus, onPressed: _add),
          ],
        ),
        const SyncNotice(),
        if (!store.loaded) Waiting(errorKey: store.errorKey, onRetry: load) else if (store.items.isEmpty) Text(t('shopping.empty'), style: context.smallMuted),
        for (final MapEntry(key: aisle, value: items) in aisles.entries) _group(t('shopping.aisles.${aisle.name}'), items),
        if (basket.isNotEmpty) ...[
          _group(t('shopping.basket'), basket),
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(
              t('shopping.clear'),
              icon: LucideIcons.trash2,
              look: Look.outline,
              tone: Tone.neutral,
              small: true,
              onPressed: () => store.remove(basket.map((item) => item.id)),
            ),
          ),
        ],
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (aisles.isNotEmpty)
              Btn(
                t('shopping.copy'),
                icon: LucideIcons.copy,
                look: Look.outline,
                tone: Tone.neutral,
                onPressed: () => _copy(aisles.values.expand((items) => items)),
              ),
            Btn(
              t('shopping.toRecipes'),
              icon: LucideIcons.cookingPot,
              look: Look.outline,
              tone: Tone.neutral,
              onPressed: () => context.push('/nutrition/recipes'),
            ),
          ],
        ),
      ],
    );
  }

  Widget _group(String title, List<ShoppingItem> items) => Semantics(
    container: true,
    explicitChildNodes: true,
    label: title,
    child: Gaps(2, [
      ExcludeSemantics(
        child: Text(title, style: context.smallMuted.copyWith(fontWeight: FontWeight.w500)),
      ),
      Rows([for (final item in items) _Item(item, key: ValueKey(item.id))], gap: 0),
    ]),
  );
}

class _Item extends ConsumerWidget {
  const _Item(this.item, {super.key});
  final ShoppingItem item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final store = ref.read(shoppingProvider);
    final amount = amountText(item.grams, item.measure);
    return Row(
      children: [
        Expanded(
          child: Semantics(
            container: true,
            button: true,
            toggled: item.done,
            label: t(item.done ? 'shopping.putBack' : 'shopping.take', {'name': item.name}),
            excludeSemantics: true,
            onTap: () => store.setDone(item, done: !item.done),
            child: InkWell(
              onTap: () => store.setDone(item, done: !item.done),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 52),
                child: Row(
                  spacing: 12,
                  children: [
                    Container(
                      width: 28,
                      height: 28,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: item.done ? c.primary : null,
                        border: Border.all(width: 2, color: item.done ? c.primary : c.accented),
                      ),
                      child: item.done ? Icon(LucideIcons.check, size: 16, color: c.onPrimary) : null,
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            item.name,
                            style: context.body.copyWith(
                              color: item.done ? c.muted : c.highlighted,
                              decoration: item.done ? TextDecoration.lineThrough : null,
                              decorationColor: c.muted,
                            ),
                          ),
                          if (amount.isNotEmpty) Text(amount, style: context.smallMuted.copyWith(fontFeatures: tabular)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        IconBtn(LucideIcons.x, size: 18, label: t('shopping.remove', {'name': item.name}), onPressed: () => store.remove([item.id])),
      ],
    );
  }
}
