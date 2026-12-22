/// Links to films on YouTube, the one site a person can point to. The same as
/// packages/shared/src/domain/youtube.ts.
library;

const _hosts = {'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'};

/// The first value under [name], null when there is none. By hand, because [Uri.queryParameters]
/// takes the last one, and throws when any part of the link is badly escaped.
String? _asked(Uri url, String name) {
  for (final pair in url.query.split('&')) {
    final at = pair.indexOf('=');
    if ((at < 0 ? pair : pair.substring(0, at)) == name) return at < 0 ? '' : pair.substring(at + 1);
  }
  return null;
}

/// "90", "90s" or "1h2m3s" in seconds; null when it is none of these.
int? _secondsOf(String? time) {
  final parts = RegExp(r'^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,6})s?)?$').firstMatch(time ?? '');
  int part(int group) => int.parse(parts?.group(group) ?? '0');
  final seconds = part(1) * 3600 + part(2) * 60 + part(3);
  return seconds == 0 ? null : seconds;
}

/// The address of a film in the one form it is kept in, or null when this is no link to a film.
/// Takes what people paste: from the address bar, from the "share" button, of a Short. Of the rest
/// of the link only the moment it starts at stays: the other parts say who shared it.
String? youtubeLink(String text) {
  final typed = text.trim();
  final url = Uri.tryParse(RegExp('^https?://', caseSensitive: false).hasMatch(typed) ? typed : 'https://$typed');
  if (url == null) return null;
  final path = [...url.path.split('/').where((part) => part.isNotEmpty)];
  final (first, second) = (path.firstOrNull, path.elementAtOrNull(1));
  final id = url.host == 'youtu.be'
      ? first
      : !_hosts.contains(url.host)
      ? null
      : first == 'watch'
      ? _asked(url, 'v')
      : const {'shorts', 'embed', 'live', 'v'}.contains(first)
      ? second
      : null;
  if (id == null || !RegExp(r'^[\w-]{11}$').hasMatch(id)) return null;
  final start = _secondsOf(_asked(url, 't') ?? _asked(url, 'start'));
  return 'https://www.youtube.com/watch?v=$id${start == null ? '' : '&t=${start}s'}';
}
