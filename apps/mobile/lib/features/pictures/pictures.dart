/// The person's own photographs on the screen, and choosing one.
library;

import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../app/files.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import 'pictures_store.dart';

/// No phone is so wide that more would be seen, and a photograph straight from the camera has many times more.
const _pixels = 1080;

Widget _photograph(Uint8List bytes, {required String label, BoxFit? fit}) => ClipRRect(
  borderRadius: BorderRadius.circular(radius),
  child: Image.memory(bytes, cacheWidth: _pixels, fit: fit, gaplessPlayback: true, semanticLabel: label, errorBuilder: (_, _, _) => const SizedBox.shrink()),
);

/// The place of a photograph that is on its way.
class _Coming extends StatelessWidget {
  const _Coming();

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(color: context.colors.elevated, borderRadius: BorderRadius.circular(radius)),
    child: const SizedBox.expand(),
  );
}

/// One of the person's photographs, from the phone or from the server. When neither has it, nothing
/// is shown: the words next to it still say what they say.
class OwnPicture extends ConsumerWidget {
  const OwnPicture(this.id, {super.key, required this.label, this.height = 256}) : _across = false;

  /// Across the whole screen, cut to fit there. For a dish, which is no less a dish without its edges.
  const OwnPicture.across(this.id, {super.key, required this.label}) : _across = true, height = null;
  final String id;

  /// What it shows, for somebody who hears the screen.
  final String label;

  /// The room it gets, whichever way up it was taken: what is below does not jump when it comes.
  final double? height;
  final bool _across;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final answer = ref.watch(pictureProvider(id));
    final bytes = answer.valueOrNull;
    if (bytes == null && answer.hasError) return const SizedBox.shrink();
    if (_across) {
      return AspectRatio(
        aspectRatio: 16 / 9,
        child: bytes == null ? const _Coming() : _photograph(bytes, label: label, fit: BoxFit.cover),
      );
    }
    return SizedBox(
      height: height,
      child: bytes == null
          ? const _Coming()
          : Align(
              alignment: Alignment.topLeft,
              child: _photograph(bytes, label: label),
            ),
    );
  }
}

/// One photograph of the person's own: chosen on this phone and sent at once. The form it stands in
/// keeps only its id, so nothing has to be sent again when the form is.
class PicturePicker extends ConsumerStatefulWidget {
  const PicturePicker({super.key, required this.id, required this.what, required this.onChanged, required this.onSending, this.small = false});
  final String? id;

  /// What it shows, for the names of the buttons: there may be many of them in one form.
  final String what;
  final ValueChanged<String?> onChanged;

  /// Whether it is on its way: a form saved then would be saved without it.
  final ValueChanged<bool> onSending;

  /// One of many: a step of a recipe.
  final bool small;

  @override
  ConsumerState<PicturePicker> createState() => _PicturePickerState();
}

class _PicturePickerState extends ConsumerState<PicturePicker> {
  /// What was chosen here, and the id it got once it was sent: there is no need to ask for it then.
  Uint8List? _chosen;
  String? _chosenId;
  bool _sending = false;
  String? _problem;

  void _setSending({required bool on}) {
    if (_sending == on) return;
    setState(() => _sending = on);
    widget.onSending(on);
  }

  void _fail(String problem) {
    if (!mounted) return;
    setState(() {
      _problem = problem;
      _chosen = null;
    });
    _setSending(on: false);
  }

  Future<void> _choose() async {
    final store = ref.read(picturesProvider);
    setState(() => _problem = null);
    final Uint8List picture;
    try {
      final file = await pickPicture();
      if (file == null || !mounted) return;
      _setSending(on: true);
      picture = await readyToSend(file);
    } on Object {
      return _fail('pictures.unreadable');
    }
    if (!mounted) return;
    setState(() => _chosen = picture);
    try {
      final id = await store.send(picture);
      if (!mounted) return;
      _chosenId = id;
      widget.onChanged(id);
      _setSending(on: false);
    } on Object catch (error) {
      // The server does not read every file a phone does.
      _fail(error is ApiProblem && error.status == 422 ? 'pictures.unreadable' : problemMessageKey(error));
    }
  }

  void _remove() {
    setState(() => _problem = _chosen = null);
    widget.onChanged(null);
  }

  Widget _button(String key, IconData icon, VoidCallback onPressed, {Look look = Look.ghost, bool small = true}) => Btn(
    t('pictures.$key'),
    semanticLabel: t('pictures.$key${key == 'add' ? 'To' : 'Of'}', {'what': widget.what}),
    icon: icon,
    look: look,
    tone: Tone.neutral,
    small: small,
    onPressed: onPressed,
  );

  @override
  Widget build(BuildContext context) {
    final id = widget.id;
    final chosen = _sending || _chosenId == id ? _chosen : null;
    final answer = chosen == null && id != null ? ref.watch(pictureProvider(id)) : null;
    final bytes = chosen ?? answer?.valueOrNull;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 6,
      children: [
        if (bytes != null || (answer?.isLoading ?? false))
          ConstrainedBox(
            constraints: BoxConstraints(maxWidth: widget.small ? 128 : 384),
            child: AspectRatio(
              aspectRatio: 4 / 3,
              child: bytes == null
                  ? const _Coming()
                  : Opacity(
                      opacity: _sending ? 0.6 : 1,
                      child: _photograph(bytes, label: widget.what, fit: BoxFit.cover),
                    ),
            ),
          ),
        if (_sending)
          Semantics(liveRegion: true, child: Text(t('pictures.sending'), style: context.smallMuted))
        else if (id == null)
          _button('add', LucideIcons.imagePlus, _choose, look: widget.small ? Look.ghost : Look.outline, small: widget.small)
        else
          Wrap(spacing: 4, children: [_button('change', LucideIcons.imageUp, _choose), _button('remove', LucideIcons.trash2, _remove)]),
        if (_problem case final problem?)
          Semantics(
            liveRegion: true,
            child: Text(t(problem), style: context.smallMuted.copyWith(fontSize: 13, color: context.colors.error)),
          ),
      ],
    );
  }
}
