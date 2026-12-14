import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../core/problem.dart';
import '../../data/ask_repository.dart';
import '../../domain/capture.dart';
import '../../widgets/common.dart';
import '../../widgets/rich_content.dart';
import '../shell/app_shell.dart';
import '../shell/section_header.dart' show ShellScanButton;
import 'voice.dart';
import 'voice_orb.dart';
import 'voice_turns.dart';
import '../../widgets/pick_photo.dart';

/// Ask: a question answered from the workspace's records, typed or spoken, as a conversation
/// (the web's Ask page). The lookups behind each answer are shown, so the person sees which
/// records it rests on; an answer that was cut short says so.
///
/// Hands-free: answers are read aloud and, after one is read, the app listens for the next
/// question, until the person says nothing or turns it off.
///
/// Opened from a record ([contextUid], with the server and workspace it was opened in), the record is the
/// conversation's context: shown, removable, loaded from the server — never named from the link — and referred to
/// in each question by its uid, key and name. It is a reference for the assistant, not a filter on what it may
/// look up.
class AskScreen extends ConsumerStatefulWidget {
  const AskScreen({super.key, this.contextUid, this.contextWorkspace, this.contextServer});

  final String? contextUid;
  final String? contextWorkspace;
  final String? contextServer;

  @override
  ConsumerState<AskScreen> createState() => _AskScreenState();
}

class _AskScreenState extends ConsumerState<AskScreen> with WidgetsBindingObserver {
  final _input = TextEditingController();
  final _scroll = ScrollController();
  final _turns = <AskTurn>[];
  String? _conversationId;
  StreamSubscription<AskEvent>? _answering;
  bool _listening = false;
  int? _speaking; // the turn being read aloud
  String? _preparing; // a recording being transcribed, a photo being read
  final _files = <AskFile>[]; // photos and screenshots read for the next question

  /// The conversation now on screen: what arrives for an earlier one (an answer, a file being read, a context
  /// being loaded) is dropped.
  int _epoch = 0;

  /// The record asked about: requested ([_contextUid]), then loaded and checked ([_context]), or why not.
  String? _contextUid;
  ({String uid, String key, String name})? _context;
  String? _contextError;

  /// Ask is on screen: its tab chosen and nothing over it.
  bool get _visible => mounted && TickerMode.valuesOf(context).enabled && (ModalRoute.of(context)?.isCurrent ?? true);

  late final Voice _voice;
  /// Hands-free: the turns of a spoken conversation (voice_turns.dart), shown by the orb.
  late final VoiceTurns _hands;

  bool get _handsFree => _hands.active;

  @override
  void initState() {
    super.initState();
    _voice = ref.read(voiceProvider);
    final locale = WidgetsBinding.instance.platformDispatcher.locale.languageCode;
    _hands = VoiceTurns(voice: _voice, ask: _askAloud, onShowSource: _showSources, language: locale == 'it' ? 'it' : 'en')
      ..addListener(_handsChanged);
    WidgetsBinding.instance.addObserver(this);
    if (widget.contextUid != null) _setContext(widget.contextUid);
  }

  @override
  void didUpdateWidget(AskScreen old) {
    super.didUpdateWidget(old);
    // Opened again from another record: a new conversation about it.
    if (widget.contextUid != null &&
        (widget.contextUid != old.contextUid || widget.contextWorkspace != old.contextWorkspace ||
            widget.contextServer != old.contextServer)) {
      _setContext(widget.contextUid);
    }
  }

  /// Ask about a record (null: about nothing in particular) — a new conversation either way.
  Future<void> _setContext(String? uid) async {
    _newConversation();
    final epoch = _epoch;
    setState(() {
      _contextUid = uid;
      _context = null;
      _contextError = null;
    });
    if (uid == null) return;
    final session = ref.read(sessionProvider).value;
    final server = Uri.tryParse(ref.read(activeConfigProvider).apiBase)?.host;
    String? refused;
    if (widget.contextServer != null && widget.contextServer != server) {
      refused = 'This record was opened on another ARGUS server.';
    } else if (widget.contextWorkspace != null && widget.contextWorkspace != session?.workspaceId) {
      refused = 'This record was opened in another workspace: switch to it to ask about it.';
    }
    if (refused != null) {
      setState(() => _contextError = refused);
      return;
    }
    try {
      final a = await ref.read(assetRepositoryProvider).detail(uid);
      if (!mounted || epoch != _epoch || _contextUid != uid) return;
      setState(() => _context = (uid: a.uid, key: a.key, name: a.name));
    } on Problem catch (p) {
      if (mounted && epoch == _epoch && _contextUid == uid) {
        setState(() => _contextError = p.code == ProblemCode.notFound ? 'This record cannot be found here.' : p.message);
      }
    }
  }

  /// Asking about nothing in particular again: a new conversation, and the link without the record.
  void _clearContext() {
    _setContext(null);
    if (widget.contextUid != null) context.go('/ask');
  }

  /// A question about the record waits for it to be loaded and checked.
  bool get _blocked => _contextUid != null && _context == null;

  /// The reference a question about the record carries, and shows.
  String? get _reference => _context == null
      ? null
      : 'the record "${_context!.name}" (key ${_context!.key}, uid ${_context!.uid})';

  void _handsChanged() {
    if (mounted) setState(() {});
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Another tab, or a page over this one: Ask's own listening and speaking stop — it never listens to a screen
    // nobody sees. Audio another screen started is not Ask's to stop.
    if (!TickerMode.valuesOf(context).enabled) _stopOwnAudio();
  }

  /// Stop what Ask itself started: hands-free, a dictation, an answer being read aloud.
  void _stopOwnAudio() {
    if (_hands.active) _hands.stop();
    if (_listening) {
      _voice.stopListening();
      _listening = false;
    }
    if (_speaking != null) {
      _voice.quiet();
      _speaking = null;
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) _stopOwnAudio();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _hands
      ..removeListener(_handsChanged)
      ..dispose();
    _answering?.cancel();
    if (_listening) _voice.stopListening();
    if (_speaking != null) _voice.quiet();
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  /// A spoken question, asked like a typed one (it joins the conversation on screen, with its lookups), with
  /// the answer's text for the voice once it is complete.
  Future<String> _askAloud(String question) {
    final done = Completer<String>();
    _send(question, done);
    return done.future;
  }

  /// "Show the source": where the last answer comes from, over the conversation.
  void _showSources() {
    final turn = _turns.lastWhere((t) => t.finished, orElse: () => AskTurn(question: ''));
    final links = turn.recordLinks;
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (sheet) => SafeArea(
        child: ListView(key: const Key('ask-sources'), shrinkWrap: true, padding: const EdgeInsets.all(16), children: [
          Text('Sources of the last answer', style: Theme.of(sheet).textTheme.titleMedium),
          const SizedBox(height: 8),
          if (links.isEmpty && turn.lookups.isEmpty) const Text('This answer was not built from records.'),
          for (final e in links.entries)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.link),
              title: Text(e.key),
              onTap: () {
                Navigator.pop(sheet);
                context.push(e.value);
              },
            ),
          for (final l in turn.lookups)
            ListTile(
              contentPadding: EdgeInsets.zero,
              dense: true,
              leading: const Icon(Icons.manage_search),
              title: Text(l.summary ?? l.tool.replaceAll('_', ' ')),
            ),
        ]),
      ),
    );
  }

  bool get _busy => _answering != null;

  void _toBottom() => WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scroll.hasClients) {
          _scroll.animateTo(_scroll.position.maxScrollExtent,
              duration: const Duration(milliseconds: 200), curve: Curves.easeOut);
        }
      });

  void _send([String? text, Completer<String>? done]) {
    final question = (text ?? _input.text).trim();
    // Spoken turns never carry the files waiting in the composer.
    final files = done == null ? List<AskFile>.of(_files) : const <AskFile>[];
    if ((question.isEmpty && files.isEmpty) || _busy) {
      done?.completeError(const AskFailure(TurnError.answer, 'Another question is being answered.'));
      return;
    }
    if (_contextUid != null && _context == null) {
      // About a record not loaded (yet, or at all): not asked as if about nothing.
      done?.completeError(const AskFailure(TurnError.answer, 'The record is not available yet.'));
      return;
    }
    _input.clear();
    final about = _reference;
    final turn = AskTurn(question: question, files: files, about: about);
    final sent = about == null ? question : 'About $about: $question';
    final epoch = _epoch;
    setState(() {
      _turns.add(turn);
      if (files.isNotEmpty) _files.clear();
    });
    _toBottom();
    _answering = ref
        .read(askRepositoryProvider)
        .ask(sent, conversationId: _conversationId, voice: done != null, files: files)
        .listen(
      (e) => epoch != _epoch || !mounted ? null : setState(() {
        switch (e) {
          case AskConversationStarted(:final id):
            _conversationId = id;
          case AskText(:final text):
            turn.answer += text;
          case AskTextReset():
            turn.answer = '';
          case AskLookup(:final index):
            final at = turn.lookups.indexWhere((l) => l.index == index);
            at < 0 ? turn.lookups.add(e) : turn.lookups[at] = e;
          case AskDone(:final answer, :final stopped, :final error):
            turn
              ..answer = answer.isEmpty ? turn.answer : answer
              ..stopped = stopped
              ..error = error;
        }
        _toBottom();
      }),
      onError: (Object e) {
        if (mounted && epoch == _epoch) {
          setState(() {
            _answering = null; // cancelOnError: onDone does not follow
            turn
              ..stopped = 'failed'
              ..error = e is Problem ? e.message : e.toString();
          });
        }
        if (done != null && !done.isCompleted) {
          final offline = e is Problem && e.code == ProblemCode.offline;
          done.completeError(AskFailure(offline ? TurnError.network : TurnError.answer, offline ? '' : turn.error ?? ''));
        }
      },
      onDone: () {
        if (mounted && epoch == _epoch) {
          setState(() {
            _answering = null;
            turn.stopped ??= 'failed';
          });
        }
        if (done == null || done.isCompleted) return;
        if (turn.stopped == 'failed' || turn.answer.trim().isEmpty) {
          done.completeError(AskFailure(TurnError.answer, turn.error ?? ''));
        } else {
          done.complete(turn.answer);
        }
      },
      cancelOnError: true,
    );
  }

  void _stop() {
    _answering?.cancel();
    setState(() {
      _answering = null;
      if (_turns.isNotEmpty) _turns.last.stopped ??= 'cancelled';
    });
  }

  Future<void> _readAloud(AskTurn turn) async {
    final i = _turns.indexOf(turn);
    if (_speaking == i) {
      await _voice.quiet();
      if (mounted) setState(() => _speaking = null);
      return;
    }
    setState(() => _speaking = i);
    await _voice.speak(spoken(turn.answer));
    if (mounted && _speaking == i) setState(() => _speaking = null);
  }

  Future<void> _listen() async {
    if (_listening) {
      await _voice.stopListening();
      return;
    }
    if (!await _voice.canListen()) {
      if (mounted && _visible) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('Speech recognition is not available. Allow the microphone for ARGUS Field in the '
                "phone's settings.")));
      }
      return;
    }
    // The permission may have been asked meanwhile: Ask may no longer be the screen in front.
    if (!_visible) return;
    if (_speaking != null) await _voice.quiet();
    if (!_visible) return;
    setState(() {
      _listening = true;
      _speaking = null;
    });
    await _voice.listen((words, last) {
      if (!mounted) return;
      setState(() {
        _input.text = words;
        if (last) _listening = false;
      });
      if (last && words.trim().isNotEmpty) _send(words);
    });
  }

  Future<void> _toggleHandsFree() async {
    if (_hands.active) {
      await _hands.stop();
      return;
    }
    if (_listening) await _voice.stopListening();
    if (_speaking != null) await _voice.quiet();
    if (!_visible) return;
    setState(() {
      _listening = false;
      _speaking = null;
    });
    await _hands.start();
    // Its microphone permission may have been asked meanwhile, and Ask left: it never listens unseen.
    if (!_visible && _hands.active) await _hands.stop();
  }

  void _newConversation() {
    _epoch++;
    if (_busy) _stop();
    if (_speaking != null) _voice.quiet();
    _hands.reset();
    setState(() {
      _turns.clear();
      _files.clear();
      _preparing = null;
      _conversationId = null;
      _speaking = null;
    });
  }

  Future<void> _history() async {
    final picked = await showModalBottomSheet<AskConversationSummary>(
      context: context,
      showDragHandle: true,
      builder: (_) => const _History(),
    );
    if (picked == null || !mounted) return;
    final epoch = _epoch;
    try {
      final turns = await ref.read(askRepositoryProvider).conversation(picked.id);
      if (!mounted || epoch != _epoch) return;
      // An earlier conversation is about what it was about: the record context goes.
      _newConversation();
      _contextUid = null;
      _context = null;
      _contextError = null;
      setState(() {
        _turns
          ..clear()
          ..addAll(turns);
        _conversationId = picked.id;
      });
      _toBottom();
    } on Problem catch (p) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(p.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final available = ref.watch(askAvailabilityProvider);
    return Scaffold(
      appBar: AppBar(
        leading: const ShellMenuButton(),
        title: const Text('Ask ARGUS'),
        actions: [
          IconButton(
            key: const Key('ask-handsfree'),
            tooltip: _handsFree ? 'End hands-free' : 'Hands-free: talk with ARGUS',
            isSelected: _handsFree,
            icon: const Icon(Icons.headset_off_outlined),
            selectedIcon: const Icon(Icons.headset_mic),
            onPressed: _blocked && !_handsFree ? null : _toggleHandsFree,
          ),
          IconButton(
              key: const Key('ask-history'),
              tooltip: 'Earlier conversations',
              icon: const Icon(Icons.history),
              onPressed: _history),
          const ShellScanButton(),
          IconButton(
              key: const Key('ask-new'),
              tooltip: 'New conversation',
              icon: const Icon(Icons.add_comment_outlined),
              // A new conversation keeps the record asked about; removing the record starts one too.
              onPressed: _turns.isEmpty ? null : _newConversation),
        ],
      ),
      body: available.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ProblemView(e, onRetry: () => ref.invalidate(askAvailabilityProvider)),
        data: (a) => !a.usable
            ? Center(
                child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Icon(Icons.smart_toy_outlined, size: 48, color: Theme.of(context).colorScheme.outline),
                  const SizedBox(height: 12),
                  Text('The assistant is not available', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 8),
                  Text(a.reason ?? '', key: const Key('ask-unavailable'), textAlign: TextAlign.center),
                ]),
              ))
            : Column(children: [
                Expanded(
                  child: _turns.isEmpty
                      ? const _Hint()
                      : ListView.builder(
                          controller: _scroll,
                          padding: const EdgeInsets.fromLTRB(12, 12, 12, 24),
                          itemCount: _turns.length,
                          itemBuilder: (_, i) => _TurnView(
                            turn: _turns[i],
                            speaking: _speaking == i,
                            onReadAloud: () => _readAloud(_turns[i]),
                            onRate: _conversationId == null ? null : (rating) => _rate(i, rating),
                          ),
                        ),
                ),
                _hands.active ? _HandsFreePanel(hands: _hands) : _composer(context),
              ]),
      ),
    );
  }

  /// Besides asking: registering equipment, writing a document by voice or from a photo, and asking about a
  /// photo or a screenshot.
  Future<void> _actions() async {
    final action = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheet) => SafeArea(
        child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final (k, icon, title, sub) in const [
            ('register-photo', Icons.add_a_photo_outlined, 'Register equipment from a photo',
                'Its nameplate is read and the form filled in'),
            ('scan', Icons.qr_code_scanner, 'Find or register by its label', 'QR code, barcode, serial or printed text'),
            ('doc-voice', Icons.mic_none, 'Write a document by voice',
                "Dictate it: transcribed, then written up with the type's template for you to review"),
            ('doc-photo', Icons.document_scanner_outlined, 'Write a document from a photo',
                'A page, a sign, a whiteboard: its text is read'),
            ('ask-photo', Icons.photo_camera_outlined, 'Ask about a photo',
                'A configuration page, a label, a screen: what it shows goes with your question'),
            ('ask-image', Icons.image_search, 'Ask about a screenshot or a picture',
                'Chosen from the phone: what it shows goes with your question'),
          ])
            ListTile(
              key: Key('ask-action-$k'),
              leading: Icon(icon),
              title: Text(title),
              subtitle: Text(sub),
              onTap: () => Navigator.pop(sheet, k),
            ),
        ])),
      ),
    );
    if (action == null || !mounted) return;
    switch (action) {
      case 'register-photo':
        context.push('/register?photo=1');
      case 'scan':
        context.push('/scan');
      case 'doc-voice':
        // Dictated, transcribed and reworked with the type's template, to review (documents/document_reshape_screen).
        context.push('/documents/reshape?dictate=1');
      case 'doc-photo':
        final reader = ref.read(textReaderProvider);
        if (!reader.available) {
          _say('Reading text from a photo needs the app on a phone.');
          return;
        }
        final photo = await pickPhoto(context, ref, title: 'Photo of the page');
        if (photo == null || !mounted) return;
        await _startDocument('Reading the text…', 'photo', photo, () => reader.read(photo));
      case 'ask-photo' || 'ask-image':
        if (_files.length >= 3) {
          _say('A question takes up to three files.');
          return;
        }
        final photo = await ref.read(photoSourceProvider).take(fromGallery: action == 'ask-image');
        if (photo == null || !mounted) return;
        final epoch = _epoch;
        setState(() => _preparing = 'Reading what it shows…');
        try {
          final file = await ref.read(askRepositoryProvider).readFile(photo);
          // Read for the conversation it was chosen in: not one started since.
          if (mounted && epoch == _epoch) setState(() => _files.add(file));
        } on Problem catch (p) {
          if (mounted && epoch == _epoch) _say(p.message);
        } finally {
          if (mounted && epoch == _epoch) setState(() => _preparing = null);
        }
    }
  }

  /// The new-document editor, started from what was said or read — or a word that nothing could be.
  Future<void> _startDocument(String working, String from, PickedPhoto original, Future<String> Function() read) async {
    setState(() => _preparing = working);
    try {
      final text = (await read()).trim();
      if (!mounted) return;
      if (text.isEmpty) {
        _say(from == 'recording' ? 'Nothing could be heard in the recording.' : 'No text could be read in the photo.');
        return;
      }
      context.push('/documents/new',
          extra: DocumentSeed(title: firstLineOf(text), body: text, original: original, from: from));
    } on Problem catch (p) {
      _say(p.message);
    } finally {
      if (mounted) setState(() => _preparing = null);
    }
  }

  void _say(String message) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));

  /// Rate an answer: up at once; down after asking, optionally, what was wrong.
  Future<void> _rate(int index, String rating) async {
    final turn = _turns[index];
    final conversationId = _conversationId;
    if (conversationId == null || turn.rating != null) return;
    String? comment;
    if (rating == 'down') {
      comment = await showDialog<String>(context: context, builder: (_) => const _FeedbackDialog());
      if (comment == null || !mounted) return;
    }
    try {
      final reported = await ref.read(askRepositoryProvider).rate(conversationId, index, rating, comment: comment);
      if (!mounted) return;
      setState(() => turn.rating = rating);
      _say(reported ? 'Thanks — sent, without your name, to the people who improve Ask ARGUS.' : 'Thanks!');
    } on Problem catch (p) {
      if (!mounted) return;
      if (p.message.contains('rated already')) setState(() => turn.rating = rating);
      _say(p.message);
    }
  }

  Widget _composer(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          if (_preparing != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(children: [
                const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2)),
                const SizedBox(width: 8),
                Text(_preparing!, key: const Key('ask-preparing')),
              ]),
            ),
          if (_contextUid != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Align(
                alignment: Alignment.centerLeft,
                child: InputChip(
                  key: const Key('ask-context'),
                  avatar: _context == null && _contextError == null
                      ? const SizedBox.square(dimension: 14, child: CircularProgressIndicator(strokeWidth: 2))
                      : Icon(_contextError != null ? Icons.error_outline : Icons.memory, size: 16),
                  label: Text(
                    _context != null
                        ? 'About ${[_context!.key, _context!.name].where((x) => x.isNotEmpty).join(' — ')}'
                        : _contextError ?? 'Loading the record…',
                    overflow: TextOverflow.ellipsis,
                  ),
                  deleteButtonTooltipMessage: 'Ask about nothing in particular',
                  onDeleted: _clearContext,
                ),
              ),
            ),
          if (_files.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Wrap(spacing: 6, runSpacing: 6, children: [
                for (final (i, f) in _files.indexed)
                  InputChip(
                    key: Key('ask-file-$i'),
                    avatar: const Icon(Icons.attach_file, size: 16),
                    label: Text(f.name, overflow: TextOverflow.ellipsis),
                    onDeleted: () => setState(() => _files.removeAt(i)),
                  ),
              ]),
            ),
          Row(children: [
          IconButton(
            key: const Key('ask-actions'),
            tooltip: 'Register equipment, write a document…',
            icon: const Icon(Icons.add_circle_outline),
            onPressed: _busy || _preparing != null ? null : _actions,
          ),
          Expanded(
            child: TextField(
              key: const Key('ask-input'),
              controller: _input,
              minLines: 1,
              maxLines: 4,
              textInputAction: TextInputAction.send,
              onSubmitted: (_) => _blocked ? null : _send(),
              decoration: InputDecoration(
                hintText: _listening ? 'Listening…' : 'Ask about equipment, tickets, procedures',
                border: const OutlineInputBorder(),
              ),
            ),
          ),
          const SizedBox(width: 4),
          IconButton.filledTonal(
            key: const Key('ask-mic'),
            tooltip: _listening ? 'Stop listening' : 'Speak',
            style: _listening ? IconButton.styleFrom(backgroundColor: scheme.errorContainer) : null,
            icon: Icon(_listening ? Icons.mic : Icons.mic_none),
            onPressed: _busy || _blocked ? null : _listen,
          ),
          _busy
              ? IconButton.filled(
                  key: const Key('ask-stop'), tooltip: 'Stop', icon: const Icon(Icons.stop), onPressed: _stop)
              : IconButton.filled(
                  key: const Key('ask-send'), tooltip: 'Ask', icon: const Icon(Icons.send),
                  onPressed: _blocked ? null : _send),
          ]),
        ]),
      ),
    );
  }
}

class _Hint extends StatelessWidget {
  const _Hint();

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Text(
            'Ask a question, typed or spoken: “how is the vacuum pump on this line reset?”, '
            '“what failed on this position last month?”.\n\n'
            'Answers come from this workspace’s records, and name the ones they rest on. '
            'Check them before acting.',
            textAlign: TextAlign.center,
            style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant),
          ),
        ),
      );
}

/// What was wrong with an answer, optionally: the text (maybe empty) to send it, null to cancel.
class _FeedbackDialog extends StatefulWidget {
  const _FeedbackDialog();

  @override
  State<_FeedbackDialog> createState() => _FeedbackDialogState();
}

class _FeedbackDialogState extends State<_FeedbackDialog> {
  final _comment = TextEditingController();

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Not useful'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          TextField(
            key: const Key('ask-feedback-comment'),
            controller: _comment,
            autofocus: true,
            maxLines: 4,
            maxLength: 5000,
            decoration: const InputDecoration(hintText: 'What was wrong or missing? (optional)'),
          ),
          Text('Sent without your name: the question, the answer and how it was found (workspace, model, lookups).',
              style: Theme.of(context).textTheme.bodySmall),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
          FilledButton(
              key: const Key('ask-feedback-send'),
              onPressed: () => Navigator.pop(context, _comment.text),
              child: const Text('Send')),
        ],
      );
}

class _TurnView extends StatelessWidget {
  const _TurnView({required this.turn, required this.speaking, required this.onReadAloud, this.onRate});

  final AskTurn turn;
  final bool speaking;
  final VoidCallback onReadAloud;
  /// Rate the answer (up | down); null while the conversation is not saved yet.
  final void Function(String rating)? onRate;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final notice = switch (turn.stopped) {
      'exhausted' => 'The search was cut short: this answer may be incomplete.',
      'cancelled' => 'Stopped.',
      'failed' => turn.error ?? 'The assistant could not answer.',
      _ => null,
    };
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Align(
        alignment: Alignment.centerRight,
        child: Container(
          margin: const EdgeInsets.only(left: 48, bottom: 8),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(color: scheme.primaryContainer, borderRadius: BorderRadius.circular(16)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            if (turn.about != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text('About ${turn.about}',
                    key: const Key('ask-turn-about'),
                    style: theme.textTheme.bodySmall?.copyWith(color: scheme.onPrimaryContainer)),
              ),
            if (turn.question.isNotEmpty) Text(turn.question, style: TextStyle(color: scheme.onPrimaryContainer)),
            for (final f in turn.files)
              Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(Icons.attach_file, size: 14, color: scheme.onPrimaryContainer),
                Flexible(child: Text(f.name, style: TextStyle(color: scheme.onPrimaryContainer, fontSize: 12))),
              ]),
          ]),
        ),
      ),
      if (turn.lookups.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Wrap(spacing: 6, runSpacing: 6, children: [
            for (final l in turn.lookups)
              Chip(
                visualDensity: VisualDensity.compact,
                avatar: l.done
                    ? Icon(l.error == null ? Icons.manage_search : Icons.error_outline, size: 16)
                    : const SizedBox.square(dimension: 14, child: CircularProgressIndicator(strokeWidth: 2)),
                label: Text(l.summary ?? _toolLabel(l.tool), style: theme.textTheme.labelSmall),
              ),
          ]),
        ),
      if (turn.answer.isNotEmpty)
        Container(
          padding: const EdgeInsets.fromLTRB(14, 10, 4, 4),
          decoration: BoxDecoration(color: scheme.surfaceContainerHighest, borderRadius: BorderRadius.circular(16)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            SelectionArea(
              child: RichContent(turn.answer,
                  key: const Key('ask-answer'),
                  selectable: false,
                  codeLink: turn.finished ? turn.recordLinks : const {},
                  onLink: (path) => context.push(path)),
            ),
            if (turn.finished)
              Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                if (onRate != null && turn.rating == null) ...[
                  IconButton(
                    key: const Key('ask-rate-up'),
                    tooltip: 'Useful',
                    icon: const Icon(Icons.thumb_up_outlined),
                    onPressed: () => onRate!('up'),
                  ),
                  IconButton(
                    key: const Key('ask-rate-down'),
                    tooltip: 'Not useful',
                    icon: const Icon(Icons.thumb_down_outlined),
                    onPressed: () => onRate!('down'),
                  ),
                ] else if (turn.rating != null)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    child: Icon(turn.rating == 'up' ? Icons.thumb_up : Icons.thumb_down,
                        size: 18, color: scheme.outline),
                  ),
                IconButton(
                  key: const Key('ask-read-aloud'),
                  tooltip: speaking ? 'Stop reading' : 'Read aloud',
                  icon: Icon(speaking ? Icons.stop_circle_outlined : Icons.volume_up_outlined),
                  onPressed: onReadAloud,
                ),
              ]),
          ]),
        )
      else if (!turn.finished)
        const Padding(
          padding: EdgeInsets.all(8),
          child: Align(alignment: Alignment.centerLeft, child: Text('Looking it up…')),
        ),
      if (notice != null)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: NoticeBar(icon: Icons.info_outline, text: notice),
        ),
      const SizedBox(height: 16),
    ]);
  }

  static String _toolLabel(String tool) => tool.replaceAll('_', ' ');
}

class _History extends ConsumerWidget {
  const _History();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(askConversationsProvider);
    return SizedBox(
      height: MediaQuery.of(context).size.height * 0.6,
      child: list.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ProblemView(e, onRetry: () => ref.invalidate(askConversationsProvider)),
        data: (items) => items.isEmpty
            ? const Center(child: Text('No earlier conversations.'))
            : ListView(children: [
                for (final c in items)
                  ListTile(
                    leading: const Icon(Icons.chat_bubble_outline),
                    title: Text(c.title, maxLines: 2, overflow: TextOverflow.ellipsis),
                    subtitle: c.updatedAt == null ? null : Text(formatWhenDate(c.updatedAt)),
                    onTap: () => Navigator.pop(context, c),
                  ),
              ]),
      ),
    );
  }
}


/// A document's title from its first words: the first line or sentence, at most 80 characters.
String firstLineOf(String text) {
  final first = text.trim().split(RegExp(r'[\n.!?]')).firstWhere((l) => l.trim().isNotEmpty, orElse: () => '').trim();
  final bare = first.replaceFirst(RegExp(r'^#+\s*'), '');
  return bare.length <= 80 ? bare : '${bare.substring(0, 77).trimRight()}…';
}

/// Hands-free, below the conversation: the orb, what ARGUS is doing in words, what it is hearing (shown, not yet
/// sent), and the controls — interrupt an answer, retry after a problem, end the mode.
class _HandsFreePanel extends StatelessWidget {
  const _HandsFreePanel({required this.hands});

  final VoiceTurns hands;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final it = hands.language == 'it';
    final label = stateLabel(hands.state, language: hands.language, micOpen: hands.micOpen, active: hands.active);
    final small = MediaQuery.sizeOf(context).height < 640;
    return SafeArea(
      top: false,
      child: Container(
        key: const Key('ask-handsfree-panel'),
        width: double.infinity,
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
        decoration: BoxDecoration(border: Border(top: BorderSide(color: theme.colorScheme.outlineVariant))),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          GestureDetector(
            key: const Key('ask-orb'),
            onTap: hands.state == TurnState.idle ? hands.resume : (hands.state == TurnState.speaking ? hands.interrupt : null),
            child: VoiceOrb(
              state: hands.state,
              level: hands.level,
              words: hands.words,
              size: small ? 112 : 160,
              label: label,
            ),
          ),
          Text(label, key: const Key('ask-handsfree-state'), style: theme.textTheme.titleSmall, textAlign: TextAlign.center),
          if (hands.state == TurnState.listening && hands.partial.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text('“${hands.partial}”',
                  key: const Key('ask-handsfree-partial'),
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyMedium?.copyWith(fontStyle: FontStyle.italic)),
            ),
          if (hands.state == TurnState.error && hands.error != null)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(errorMessage(hands.error!, language: hands.language, detail: hands.errorDetail),
                  key: const Key('ask-handsfree-error'),
                  textAlign: TextAlign.center,
                  style: TextStyle(color: theme.colorScheme.error)),
            ),
          if (hands.detailsOffered && hands.state == TurnState.listening)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(it ? 'Di’ «sì» per i dettagli, o fai un’altra domanda.' : 'Say “yes” for the details, or ask something else.',
                  style: theme.textTheme.bodySmall),
            ),
          const SizedBox(height: 8),
          Wrap(alignment: WrapAlignment.center, spacing: 8, runSpacing: 4, children: [
            if (hands.state == TurnState.speaking)
              FilledButton.tonalIcon(
                key: const Key('ask-handsfree-interrupt'),
                onPressed: hands.interrupt,
                icon: const Icon(Icons.front_hand_outlined),
                label: Text(it ? 'Interrompi' : 'Interrupt'),
              ),
            if (hands.state == TurnState.error)
              FilledButton.icon(
                key: const Key('ask-handsfree-retry'),
                onPressed: hands.retry,
                icon: const Icon(Icons.refresh),
                label: Text(it ? 'Riprova' : 'Retry'),
              ),
            if (hands.state == TurnState.idle)
              FilledButton.tonalIcon(
                key: const Key('ask-handsfree-resume'),
                onPressed: hands.resume,
                icon: const Icon(Icons.mic),
                label: Text(it ? 'Parla' : 'Speak'),
              ),
            OutlinedButton.icon(
              key: const Key('ask-handsfree-close'),
              onPressed: hands.stop,
              icon: const Icon(Icons.close),
              label: Text(it ? 'Termina' : 'End'),
            ),
          ]),
          if (!small)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                it
                    ? 'Puoi dire «ripeti», «più lentamente», «mostra la fonte», «stop».'
                    : 'You can say “repeat”, “slower”, “show the source”, “stop”.',
                style: theme.textTheme.bodySmall,
                textAlign: TextAlign.center,
              ),
            ),
        ]),
      ),
    );
  }
}
