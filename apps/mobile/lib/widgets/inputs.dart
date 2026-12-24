/// Fields to fill in.
library;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../app/theme.dart';
import '../domain/basics.dart';
import '../domain/dates.dart';
import '../domain/words.dart';
import '../i18n/day_names.dart';
import '../i18n/texts.dart';
import 'basics.dart';

/// A field with its name above and a word of help, or what is wrong with it, below.
class Field extends StatelessWidget {
  const Field(this.label, {super.key, required this.child, this.help, this.hint, this.error});
  final String label;
  final Widget child;
  final String? help;

  /// Said at the end of the line of the name: "opcjonalnie".
  final String? hint;
  final String? error;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Row(
          children: [
            Expanded(
              // Said once, by the field itself.
              child: ExcludeSemantics(
                child: Text(
                  label,
                  style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
                ),
              ),
            ),
            if (hint != null) Text(hint!, style: context.tiny),
          ],
        ),
      ),
      Semantics(label: label, child: child),
      if (error ?? help case final below?)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Text(below, style: context.smallMuted.copyWith(fontSize: 13, color: error == null ? null : context.colors.error)),
        ),
    ],
  );
}

/// A line or more of text. It keeps what is typed by itself; [onChanged] tells about every change.
class TextBox extends StatefulWidget {
  const TextBox({
    super.key,
    required this.value,
    required this.onChanged,
    this.onSubmitted,
    this.placeholder,
    this.lines = 1,
    this.maxLines,
    this.maxLength,
    this.keyboard,
    this.autofill,
    this.secret = false,
    this.readOnly = false,
    this.autofocus = false,
    this.suffix,
    this.prefixIcon,
    this.capitalise = TextCapitalization.sentences,
    this.semanticLabel,
    this.action,
    this.trailing,
    this.private = false,
    this.forMore = false,
  });
  final String value;
  final ValueChanged<String> onChanged;
  final ValueChanged<String>? onSubmitted;
  final String? placeholder;
  final int lines;
  final int? maxLines;
  final int? maxLength;
  final TextInputType? keyboard;
  final List<String>? autofill;
  final bool secret;
  final bool readOnly;
  final bool autofocus;
  final String? suffix;
  final IconData? prefixIcon;
  final TextCapitalization capitalise;
  final String? semanticLabel;
  final TextInputAction? action;
  final Widget? trailing;

  /// The keyboard is asked not to learn from what is written here.
  final bool private;

  /// The keyboard stays after [onSubmitted], for the next thing to write.
  final bool forMore;

  @override
  State<TextBox> createState() => _TextBoxState();
}

class _TextBoxState extends State<TextBox> {
  late final _controller = TextEditingController(text: widget.value);
  late bool _hidden = widget.secret;

  @override
  void didUpdateWidget(TextBox old) {
    super.didUpdateWidget(old);
    // Changed from outside: a form that was cleared, a suggestion that was taken.
    if (widget.value != _controller.text) {
      _controller.value = TextEditingValue(
        text: widget.value,
        selection: TextSelection.collapsed(offset: widget.value.length),
      );
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final plain = widget.secret || widget.keyboard == TextInputType.emailAddress || widget.keyboard == TextInputType.url;
    final field = TextField(
      controller: _controller,
      onChanged: widget.onChanged,
      onSubmitted: widget.onSubmitted,
      onEditingComplete: widget.forMore ? () {} : null,
      minLines: widget.lines,
      maxLines: widget.secret ? 1 : (widget.maxLines ?? widget.lines),
      inputFormatters: widget.maxLength == null ? null : [LengthLimitingTextInputFormatter(widget.maxLength)],
      keyboardType: widget.keyboard ?? (widget.lines > 1 || (widget.maxLines ?? 1) > 1 ? TextInputType.multiline : null),
      textInputAction: widget.action,
      textCapitalization: plain ? TextCapitalization.none : widget.capitalise,
      autofillHints: widget.readOnly ? null : widget.autofill,
      obscureText: _hidden,
      autocorrect: !plain,
      enableSuggestions: !plain,
      enableIMEPersonalizedLearning: !plain && !widget.private,
      readOnly: widget.readOnly,
      autofocus: widget.autofocus,
      style: context.body.copyWith(color: widget.readOnly ? context.colors.muted : context.colors.highlighted),
      decoration: InputDecoration(
        hintText: widget.placeholder,
        suffixText: widget.suffix,
        prefixIcon: widget.prefixIcon == null ? null : Icon(widget.prefixIcon, size: 18, color: context.colors.muted),
        suffixIcon: widget.secret
            ? IconButton(
                icon: Icon(_hidden ? LucideIcons.eye : LucideIcons.eyeOff, size: 18),
                tooltip: t(_hidden ? 'common.showPassword' : 'common.hidePassword'),
                onPressed: () => setState(() => _hidden = !_hidden),
              )
            : widget.trailing,
      ),
    );
    return widget.semanticLabel == null ? field : Semantics(label: widget.semanticLabel, child: field);
  }
}

/// A number typed by a person, with a comma or a dot. The value is taken when the field is left,
/// and with [live] also while it is typed.
class NumberBox extends StatefulWidget {
  const NumberBox({
    super.key,
    required this.value,
    required this.onChanged,
    required this.label,
    this.placeholder,
    this.integer = false,
    this.min = 0,
    this.max = 100000,
    this.enabled = true,
    this.live = true,
    this.suffix,
    this.align = TextAlign.start,
    this.dense = false,
    this.autofocus = false,
  });
  final double? value;
  final ValueChanged<double?> onChanged;

  /// What the number is, for somebody who hears the screen.
  final String label;
  final String? placeholder;
  final bool integer;
  final double min;
  final double max;
  final bool enabled;
  final bool live;
  final String? suffix;
  final TextAlign align;
  final bool dense;
  final bool autofocus;

  @override
  State<NumberBox> createState() => _NumberBoxState();
}

class _NumberBoxState extends State<NumberBox> {
  late final _controller = TextEditingController(text: formatDecimal(widget.value));
  late final _focus = FocusNode()..addListener(_onFocus);
  late double? _told = widget.value;

  /// The number the text stands for; NaN for text that is not a number.
  double? _read() {
    final parsed = parseDecimal(_controller.text);
    if (parsed == null || parsed.isNaN) return parsed;
    return clampNum(widget.integer ? jsRound(parsed) : jsRound(parsed * 100) / 100, widget.min, widget.max);
  }

  void _tell(double? value) {
    if (value == _told) return;
    _told = value;
    widget.onChanged(value);
  }

  void _onFocus() {
    if (_focus.hasFocus) {
      _controller.selection = TextSelection(baseOffset: 0, extentOffset: _controller.text.length);
    } else {
      _take();
    }
  }

  void _take() {
    final typed = _read();
    // Text that is not a number goes back to what was there.
    final next = typed != null && typed.isNaN ? widget.value : typed;
    _controller.text = formatDecimal(next);
    _tell(next);
  }

  @override
  void didUpdateWidget(NumberBox old) {
    super.didUpdateWidget(old);
    if (widget.value == _told) return;
    _told = widget.value;
    final typed = _read();
    // What is being typed already says this number, in the person's own way ("12," or "12.0").
    if (_focus.hasFocus && typed == widget.value) return;
    _controller.text = formatDecimal(widget.value);
  }

  @override
  void dispose() {
    _focus.dispose();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    label: widget.label,
    child: TextField(
      controller: _controller,
      focusNode: _focus,
      enabled: widget.enabled,
      autofocus: widget.autofocus,
      onChanged: (_) {
        if (!widget.live) return;
        final typed = _read();
        if (typed == null || !typed.isNaN) _tell(typed);
      },
      onSubmitted: (_) => _take(),
      keyboardType: TextInputType.numberWithOptions(decimal: !widget.integer, signed: widget.min < 0),
      textInputAction: TextInputAction.done,
      textAlign: widget.align,
      style: context.body.copyWith(color: context.colors.highlighted, fontFeatures: tabular),
      decoration: InputDecoration(
        hintText: widget.placeholder,
        suffixText: widget.suffix,
        contentPadding: widget.dense ? const EdgeInsets.symmetric(horizontal: 6, vertical: 10) : null,
      ),
    ),
  );
}

/// Leaves the field being typed in, so that a number still in it is told to the screen. Done before
/// anything that reads what was typed.
Future<void> leaveField() async {
  FocusManager.instance.primaryFocus?.unfocus();
  await Future<void>.delayed(Duration.zero);
}

/// One of several things, chosen from a list that opens.
class Choice<T> extends StatelessWidget {
  const Choice({super.key, required this.value, required this.options, required this.onChanged, this.label, this.enabled = true, this.depths = const {}});
  final T value;
  final Map<T, String> options;
  final ValueChanged<T> onChanged;
  final String? label;
  final bool enabled;

  /// How far in an option stands on the open list, when some belong under others.
  final Map<T, int> depths;

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    label: label,
    child: InputDecorator(
      decoration: const InputDecoration(contentPadding: EdgeInsets.symmetric(horizontal: 12)),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<T>(
          value: value,
          isExpanded: true,
          menuMaxHeight: 400,
          borderRadius: BorderRadius.circular(radius),
          dropdownColor: Theme.of(context).colorScheme.surfaceContainerHigh,
          icon: Icon(LucideIcons.chevronDown, size: 18, color: context.colors.muted),
          style: context.body.copyWith(color: context.colors.highlighted),
          // Chosen, it stands by itself and not under anything.
          selectedItemBuilder: depths.isEmpty
              ? null
              : (_) => [
                  for (final text in options.values)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Text(text, overflow: TextOverflow.ellipsis),
                    ),
                ],
          items: [
            for (final MapEntry(:key, value: text) in options.entries)
              DropdownMenuItem(
                value: key,
                child: Padding(
                  padding: EdgeInsets.only(left: 16.0 * (depths[key] ?? 0)),
                  child: Text(text, overflow: TextOverflow.ellipsis),
                ),
              ),
          ],
          onChanged: enabled ? (next) => onChanged(next as T) : null,
        ),
      ),
    ),
  );
}

/// One of a few things, all in sight.
class Segments<T> extends StatelessWidget {
  const Segments({super.key, required this.value, required this.options, required this.onChanged, this.label});
  final T? value;
  final Map<T, String> options;
  final ValueChanged<T> onChanged;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      label: label,
      container: true,
      explicitChildNodes: true,
      child: Container(
        padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(color: c.elevated, borderRadius: BorderRadius.circular(radius)),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 2,
            children: [
              for (final MapEntry(:key, value: text) in options.entries)
                Expanded(
                  // With many of them, a long word gets more room than a short one.
                  flex: options.length > 3 ? text.length + 5 : 1,
                  child: Semantics(
                    container: true,
                    selected: key == value,
                    inMutuallyExclusiveGroup: true,
                    button: true,
                    child: Material(
                      color: key == value ? c.primary : Colors.transparent,
                      borderRadius: BorderRadius.circular(8),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(8),
                        onTap: () => onChanged(key),
                        child: Container(
                          constraints: const BoxConstraints(minHeight: 40),
                          alignment: Alignment.center,
                          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
                          child: Text(
                            text,
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 14, height: 1.2, fontWeight: FontWeight.w500, color: key == value ? c.onPrimary : c.muted),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Something that is on or off, with words next to it. It can be chosen together with others.
class Chip2 extends StatelessWidget {
  const Chip2(this.label, {super.key, required this.selected, required this.onTap, this.icon});
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      container: true,
      selected: selected,
      button: true,
      child: Material(
        color: selected ? c.primary.withValues(alpha: 0.12) : Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: BorderSide(color: selected ? c.primary : c.accented),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              spacing: 6,
              children: [
                if (icon != null) Icon(icon, size: 15, color: selected ? c.primary : c.muted),
                Flexible(
                  child: Text(
                    label,
                    style: TextStyle(fontSize: 14, height: 1.2, color: selected ? c.primary : c.text, fontWeight: selected ? FontWeight.w500 : FontWeight.w400),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A switch with its name and a word about what it does.
class SwitchRow extends StatelessWidget {
  const SwitchRow(this.label, {super.key, required this.value, required this.onChanged, this.description});
  final String label;
  final String? description;
  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: InkWell(
      onTap: onChanged == null ? null : () => onChanged!(!value),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 2),
        child: Row(
          spacing: 12,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label,
                    style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
                  ),
                  if (description != null) Text(description!, style: context.smallMuted),
                ],
              ),
            ),
            Switch(value: value, onChanged: onChanged),
          ],
        ),
      ),
    ),
  );
}

/// A day, chosen in the calendar of the phone.
class DateBox extends StatelessWidget {
  const DateBox({
    super.key,
    required this.value,
    required this.onChanged,
    this.first = '1900-01-01',
    this.last = '2100-12-31',
    this.start,
    this.placeholder,
    this.clearable = false,
    this.label,
  });
  final LocalDate? value;
  final ValueChanged<LocalDate?> onChanged;
  final LocalDate first;
  final LocalDate last;

  /// Where the calendar opens when no day is chosen.
  final LocalDate? start;
  final String? placeholder;
  final bool clearable;
  final String? label;

  @override
  Widget build(BuildContext context) {
    Future<void> choose() async {
      final open = value ?? start ?? last;
      final picked = await showDatePicker(context: context, initialDate: toUtc(clampDate(open, first, last)), firstDate: toUtc(first), lastDate: toUtc(last));
      if (picked != null) onChanged(dateOf(picked));
    }

    return _PickBox(
      icon: LucideIcons.calendar,
      text: value == null ? (placeholder ?? t('common.noDate')) : dayMonthYear(value!),
      chosen: value != null,
      label: label,
      onTap: choose,
      onClear: clearable && value != null ? () => onChanged(null) : null,
    );
  }
}

LocalDate clampDate(LocalDate date, LocalDate first, LocalDate last) => date < first
    ? first
    : date > last
    ? last
    : date;

/// An hour of a day, `HH:MM`.
class TimeBox extends StatelessWidget {
  const TimeBox({super.key, required this.value, required this.onChanged, this.start = '09:00', this.clearable = false, this.label});
  final String? value;
  final ValueChanged<String?> onChanged;
  final String start;
  final bool clearable;
  final String? label;

  @override
  Widget build(BuildContext context) {
    Future<void> choose() async {
      final open = value ?? start;
      final picked = await showTimePicker(
        context: context,
        initialTime: TimeOfDay(hour: int.parse(open.substring(0, 2)), minute: int.parse(open.substring(3, 5))),
      );
      if (picked != null) onChanged('${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}');
    }

    return _PickBox(
      icon: LucideIcons.clock,
      text: value ?? t('common.noTime'),
      chosen: value != null,
      label: label,
      onTap: choose,
      onClear: clearable && value != null ? () => onChanged(null) : null,
    );
  }
}

/// A field that opens something to choose from, instead of the keyboard.
class _PickBox extends StatelessWidget {
  const _PickBox({required this.icon, required this.text, required this.chosen, required this.onTap, this.onClear, this.label});
  final IconData icon;
  final String text;
  final bool chosen;
  final VoidCallback onTap;
  final VoidCallback? onClear;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      container: true,
      label: label,
      button: true,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(radius),
        child: Container(
          height: 48,
          padding: EdgeInsets.only(left: 12, right: onClear == null ? 12 : 0),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(radius),
            border: Border.all(color: c.accented),
          ),
          child: Row(
            spacing: 8,
            children: [
              Icon(icon, size: 18, color: c.muted),
              Expanded(
                child: Text(
                  text,
                  style: context.body.copyWith(color: chosen ? c.highlighted : c.dimmed, fontFeatures: tabular),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              if (onClear != null) IconBtn(LucideIcons.x, label: t('common.clear'), onPressed: onClear, size: 16),
            ],
          ),
        ),
      ),
    );
  }
}

/// Something to tick off, with its name and a word about it.
class CheckRow extends StatelessWidget {
  const CheckRow(this.label, {super.key, required this.value, required this.onChanged, this.description});
  final String label;
  final String? description;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: InkWell(
      onTap: () => onChanged(!value),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 48),
        child: Row(
          spacing: 4,
          children: [
            Checkbox(value: value, onChanged: (next) => onChanged(next ?? false)),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(label, style: context.body),
                  if (description != null && description!.isNotEmpty) Text(description!, style: context.smallMuted.copyWith(fontFeatures: tabular)),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Two fields next to each other.
class Pair extends StatelessWidget {
  const Pair(this.left, this.right, {super.key, this.flex = (1, 1)});
  final Widget left;
  final Widget right;
  final (int, int) flex;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 12,
    children: [
      Expanded(flex: flex.$1, child: left),
      Expanded(flex: flex.$2, child: right),
    ],
  );
}
