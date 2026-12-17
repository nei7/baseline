import 'package:url_launcher/url_launcher.dart';

/// Opens the dialler with a number, or a page in the browser.
Future<void> openLink(String url) async {
  try {
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  } on Exception {
    // Nothing on this phone opens it (a tablet without a dialler); the number stays on the screen.
  }
}

Future<void> call(String number) => openLink('tel:$number');
