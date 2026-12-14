/// What the screens work with. Transfer objects (generated from the API contract) and local
/// persistence records are mapped to these at the repository boundary (flutter-app-design §4.1).
library;

import 'package:latlong2/latlong.dart';

class WorkspaceChoice {
  const WorkspaceChoice({required this.id, required this.name, required this.canCreate, required this.canReadTickets});

  final String id;
  final String name;
  final bool canCreate;
  final bool canReadTickets;
}

enum RecordKind { asset, position, installation, document, ticket, review }

/// Where a link, a scanned label or a search hit leads.
class LinkTarget {
  const LinkTarget(
      {required this.kind,
      required this.uid,
      this.title,
      this.subtitle,
      this.recordUid,
      this.workspaceId,
      this.key,
      this.matchedPart,
      this.matchedCode,
      this.viaPort});

  final RecordKind kind;
  final String uid;
  final String? title;
  final String? subtitle;
  final String? recordUid; // for a review item: the record it is about
  final String? workspaceId; // the workspace it is opened in, when the server said
  final String? key; // its key or code, shown beside the title when keys are shown
  /// Found by a piece of a scanned code (the serial inside a manufacturer's code), not by the whole code:
  /// the piece, and the whole code — which can be remembered on the record as its label.
  final String? matchedPart;
  final String? matchedCode;
  /// Found by a MAC: the network port (name, MAC) the record was found through.
  final String? viaPort;

  String get route => inWorkspace(switch (kind) {
        RecordKind.asset || RecordKind.position => '/asset/$uid',
        RecordKind.installation => '/asset/${recordUid ?? uid}',
        RecordKind.document => '/document/$uid',
        RecordKind.ticket => '/ticket/$uid',
        RecordKind.review => '/asset/${recordUid ?? uid}',
      }, workspaceId);
}

/// A record's route that opens it in its own workspace (`?ws=`): the app moves there when it is another.
String inWorkspace(String route, String? workspaceId) =>
    workspaceId == null || workspaceId.isEmpty ? route : '$route?ws=${Uri.encodeQueryComponent(workspaceId)}';

class SearchResults {
  const SearchResults({this.assets = const [], this.tickets = const [], this.documents = const []});

  final List<LinkTarget> assets;
  final List<LinkTarget> tickets;
  final List<LinkTarget> documents;

  bool get isEmpty => assets.isEmpty && tickets.isEmpty && documents.isEmpty;
}

/// A temporal value as ARGUS stores it (revision §8.2): a nominal instant and its precision.
class When {
  const When(this.nominal, this.precision);

  final DateTime? nominal;
  final String precision; // instant | day | month | year | open

  static When? fromJson(Object? v) {
    if (v is! Map) return null;
    if (v['kind'] == 'open') return const When(null, 'open');
    final nominal = v['nominal'] is String ? DateTime.tryParse(v['nominal'] as String) : null;
    return When(nominal, (v['precision'] ?? 'instant').toString());
  }
}

/// The other side of an Installation, as briefly as the record screen needs it.
class RecordBrief {
  const RecordBrief({this.uid, this.key, this.name, this.type, this.restricted = false, this.schemaUid});

  final String? uid; // null when restricted
  final String? key;
  final String? name;
  final String? type;
  final bool restricted;
  final String? schemaUid;

  String get label => restricted ? 'Restricted record' : [key, name].whereType<String>().join(' · ');
}

class InstallationInfo {
  const InstallationInfo({
    required this.uid,
    required this.status,
    required this.temporalState,
    this.certainty,
    this.position,
    this.asset,
    this.from,
    this.until,
  });

  final String uid;
  final String status; // Proposed | Confirmed | Rejected
  final String temporalState; // Planned | Current | Future | Ended
  final String? certainty; // definite | possible
  final RecordBrief? position;
  final RecordBrief? asset;
  final When? from;
  final When? until;

  bool get current => temporalState == 'Current';
}

class TicketSummary {
  const TicketSummary({required this.uid, required this.title, required this.state, this.priority, this.open = true});

  final String uid;
  final String title;
  final String state;
  final String? priority;
  final bool open;
}

class DocumentSummary {
  const DocumentSummary({required this.uid, required this.code, required this.title, this.state, this.reviewOverdue = false});

  final String uid;
  final String code;
  final String title;
  final String? state;
  final bool reviewOverdue;
}

/// Everything the record screen shows about Equipment or a Position.
class AssetDetail {
  const AssetDetail({
    required this.uid,
    required this.key,
    required this.name,
    required this.type,
    required this.typePath,
    required this.recordStatus,
    required this.attributes,
    required this.isPosition,
    this.installations = const [],
    this.tickets = const [],
    this.documents = const [],
    this.relations = const [],
    this.processing = false,
    this.restricted,
    this.avatarIconUid,
    this.version,
    required this.schemaUid,
    this.isGlobal = false,
    this.inboundRelationUids = const [],
    this.outboundRelationUids = const [],
  });

  final String uid;
  final String key;
  final String name;
  final String type;
  final List<String> typePath;
  final String recordStatus;
  final Map<String, Object?> attributes;
  final bool isPosition;
  final List<InstallationInfo> installations;
  final List<TicketSummary> tickets;
  final List<DocumentSummary> documents;
  /// What this record points at, and what points at it (flutter-app-design: a smaller twin of the web's
  /// relation graph — one hop, enough to see what is connected and jump to it).
  final List<RelationItem> relations;
  final bool processing;
  final String? restricted;
  final String? avatarIconUid;
  /// The record version, for editing it (If-Match).
  final int? version;
  final String schemaUid;
  final bool isGlobal;
  /// The raw relation-cache uids the record carries (not the enriched [relations] above, which is a
  /// merged view for display): an edit must send these back unchanged, along with [isGlobal] and
  /// [avatarIconUid] — the server treats the whole PUT body as the record's display/caching state, not
  /// a diff of only the fields the client means to change, and a generated client can't omit a field
  /// it didn't set (it serializes null/empty instead), so leaving these out would clear them.
  final List<String> inboundRelationUids;
  final List<String> outboundRelationUids;

  List<InstallationInfo> get current => installations.where((i) => i.current && i.status != 'Rejected').toList();
  List<RelationItem> get outbound => relations.where((r) => r.direction == 'out').toList();
  List<RelationItem> get inbound => relations.where((r) => r.direction == 'in').toList();
}

/// One edge of the relation graph, already resolved to the neighbour's name (hub.neighbours on the server).
class RelationItem {
  const RelationItem({
    required this.uid,
    required this.key,
    required this.name,
    required this.type,
    required this.relation,
    required this.direction, // 'in' | 'out'
  });

  final String uid;
  final String key;
  final String name;
  final String type;
  final String relation;
  final String direction;
}

/// One entry of an object's imported or recorded history (not the live ledger audit — the migrated trail
/// and anything added by hand, the same list the web app shows under "History").
class HistoryEntry {
  const HistoryEntry({required this.uid, required this.type, required this.author, required this.details, this.at});

  final String uid;
  final String type;
  final String author;
  final String details;
  final DateTime? at;
}

class TicketDetail {
  const TicketDetail({
    required this.uid,
    required this.title,
    required this.state,
    this.description,
    this.priority,
    this.assetUid,
    this.occurredFrom,
    this.version = 1,
    this.attributes = const {},
    this.schemaUid,
  });

  final String uid;
  final String title;
  final String state;
  final String? description;
  final String? priority;
  final String? assetUid;
  /// The ticket's type, whose attributes the edit form offers.
  final String? schemaUid;
  final When? occurredFrom;
  final int version; // sent back as If-Match with a change (flutter-app-design §3.3)
  final Map<String, Object?> attributes;

  /// A closure proposed from the field, waiting for a person online (A70).
  Map<String, Object?>? get proposedTransition {
    final p = attributes['argus_proposed_transition'];
    return p is Map ? p.map((k, v) => MapEntry(k.toString(), v)) : null;
  }

  String? get impact => attributes['argus_impact']?.toString();
}

class DocumentDetail {
  const DocumentDetail({
    required this.uid,
    required this.code,
    required this.title,
    required this.authorityLevel,
    this.revisionState,
    this.revisionNumber,
    this.body,
    this.nextReviewDue,
    this.supersededBy,
    this.steps = const [],
    this.documentTypeUid,
  });

  /// The document's type, placed in the hierarchy on screen.
  final String? documentTypeUid;

  final String uid;
  final String code;
  final String title;
  final String authorityLevel;
  final String? revisionState;
  final int? revisionNumber;
  final String? body;
  final DateTime? nextReviewDue;
  final String? supersededBy;
  final List<String> steps;

  bool get approved => revisionState == 'published' || revisionState == 'approved';
  bool get outdated => supersededBy != null || (nextReviewDue != null && nextReviewDue!.isBefore(DateTime.now()));
}

/// One of a type's attributes, as the schema defines it (mirrors webapp/src/api/types.ts
/// SchemaAttribute — the web app's SchemaAttribute and this stay in step by hand, since the field
/// contract does not expose the admin schema-editing shape).
class AttributeDef {
  const AttributeDef({
    required this.key,
    required this.name,
    required this.type,
    this.required = false,
    this.multiValue = false,
    this.minCardinality,
    this.maxCardinality,
    this.options = const [],
    this.regex,
    this.readOnly = false,
    this.description,
    this.referenceSchemaUid,
    this.includeChildren = false,
    this.referenceType,
  });

  final String key;
  final String name;
  final String type; // string | text | integer | float | boolean | date | datetime | enumeration | reference | ...
  final bool required;
  final bool multiValue;
  final int? minCardinality;
  final int? maxCardinality;
  final List<({String id, String value})> options;
  final String? regex;
  final bool readOnly;
  final String? description;
  final String? referenceSchemaUid;
  final bool includeChildren;

  /// The name of the type a reference points at ("Product Model").
  final String? referenceType;

  /// A unit's product model: searched — the catalogue's models, then its sources' library — rather than listed,
  /// since there may be thousands (docs/netbox-whole-library.md, N2b).
  bool get isProductModel => type == 'reference' && (referenceType == 'Product Model' || key == 'product_model');

  AttributeDef withLabel(String label, {String? note}) => AttributeDef(
        key: key, name: label, type: type, required: required, multiValue: multiValue, minCardinality: minCardinality,
        maxCardinality: maxCardinality, options: options, regex: regex, readOnly: readOnly,
        description: note ?? description, referenceSchemaUid: referenceSchemaUid, includeChildren: includeChildren,
        referenceType: referenceType);

  /// The option value (what is stored) an answer names — by that value or by the option's id
  /// ("service_degraded", as the assistant and packages call it), in any case; null if it names none.
  /// The server reads an answer the same way (attribute_validation.choice_value).
  String? choiceValue(Object? answer) {
    if (answer == null) return null;
    final text = answer.toString().trim().toLowerCase();
    if (text.isEmpty) return null;
    for (final o in options) {
      if (o.value.toLowerCase() == text || o.id.toLowerCase() == text) return o.value;
    }
    return null;
  }

  /// Kinds the field client can edit with a plain field. The rest (attachment, user, current_user,
  /// group) need pickers the web app has and the field app does not yet — shown read-only there,
  /// rather than offering a text box that silently cannot hold a valid value.
  static const editableTypes = {
    'string', 'text', 'integer', 'float', 'boolean', 'date', 'datetime', 'enumeration', 'reference',
  };
  bool get editable => !readOnly && editableTypes.contains(type);
}

/// A ticket in a list: enough to choose one to open.
class TicketListItem {
  const TicketListItem({
    required this.uid,
    required this.title,
    required this.state,
    this.priority,
    this.assignee,
    this.assetUid,
    this.updatedAt,
    this.createdAt,
    this.schemaUid,
    this.closed = false,
  });

  final String uid;
  final String title;
  final String state;
  final String? priority;
  final String? assignee;
  final String? assetUid;
  final DateTime? updatedAt;
  final DateTime? createdAt;
  final String? schemaUid;
  final bool closed;
}

/// A document in a list. [published] is whether it has a revision to work from at all.
class DocumentListItem {
  const DocumentListItem({
    required this.uid,
    required this.code,
    required this.title,
    required this.published,
    this.documentTypeUid,
    this.updatedAt,
    this.createdAt,
    this.retired = false,
    this.shared = false,
    this.workspaceId,
    this.state,
    this.reviewDue,
  });

  final String uid;
  final String code;
  final String title;
  final bool published;
  /// Where it stands in its review, as the web's board: draft, in_review, approved, published or retired.
  final String? state;
  /// When its published revision is due for review.
  final DateTime? reviewDue;

  bool get reviewOverdue {
    if (reviewDue == null) return false;
    final now = DateTime.now();
    return reviewDue!.isBefore(DateTime(now.year, now.month, now.day));
  }
  /// Readable in every workspace; [workspaceId] is the one it belongs to (and the only one that edits it).
  final bool shared;
  final String? workspaceId;
  final String? documentTypeUid;
  final DateTime? updatedAt;
  final DateTime? createdAt;
  final bool retired;
}

/// One revision of a document: drafted, sent for review, approved, then published (the one to work from).
class DocumentRevision {
  const DocumentRevision({
    required this.uid,
    required this.number,
    required this.state,
    this.body,
    this.authoredBy,
    this.approvedBy,
    this.reviewComment,
    this.updatedAt,
  });

  final String uid;
  final int number;
  final String state; // draft | in_review | approved | published | superseded | retired (a rejection: draft again)
  final String? body;
  final String? authoredBy;
  final String? approvedBy;
  final String? reviewComment;
  final DateTime? updatedAt;

  /// Still being written or decided on, so it is where work on the document continues.
  bool get open => state == 'draft' || state == 'in_review' || state == 'approved';
}

/// One line of the cockpit: a record, ticket or document and where it leads.
class CockpitItem {
  const CockpitItem(
      {required this.kind, required this.uid, required this.label, this.sub, this.at, this.count, this.workspaceId,
      this.key});

  final RecordKind kind;
  final String uid;
  final String label;
  final String? sub;
  final DateTime? at;
  final int? count; // a hotspot's open tickets
  final String? workspaceId; // set when it may be in another workspace than the app's
  final String? key; // its key or code, shown when keys are shown

  String get path => inWorkspace(switch (kind) {
        RecordKind.ticket => '/ticket/$uid',
        RecordKind.document => '/document/$uid',
        _ => '/asset/$uid',
      }, workspaceId);
}

/// A row of an advanced query.
class QueryHit {
  const QueryHit({required this.kind, required this.uid, required this.key, required this.title, this.sub,
      this.workspaceId, this.workspaceName});

  final RecordKind kind;
  final String uid;
  final String? key;
  final String title;
  final String? sub;
  final String? workspaceId;
  final String? workspaceName;

  String get route => LinkTarget(kind: kind, uid: uid, workspaceId: workspaceId).route;
}

class QueryResult {
  const QueryResult({required this.total, required this.items, this.capped = false});

  final int total;
  final List<QueryHit> items;
  final bool capped;
}

/// The operations cockpit (the web's home): what is assigned to me, where tickets pile up, what waits for
/// review, and what changed lately across records, tickets and documents. A section the person may not
/// read is absent, not empty.
class Cockpit {
  const Cockpit({
    this.mine = const [],
    this.openTickets,
    this.byState = const {},
    this.hotspots = const [],
    this.awaitingReview = const [],
    this.reviewOverdue = const [],
    this.recent = const [],
    this.totalTickets,
    this.unassigned,
    this.withoutAsset,
    this.inReview,
    this.notLinked,
    this.assets,
  });

  final List<CockpitItem> mine;
  final int? openTickets; // null: tickets not readable here
  final int? totalTickets;
  final int? unassigned; // open, nobody on it
  final int? withoutAsset; // open, linked to no equipment
  final int? inReview; // revisions waiting for approval; null: documents not readable here
  final int? notLinked; // documents that apply to no equipment or type yet
  final int? assets; // owned by this workspace; null: records not readable here
  final Map<String, int> byState;
  final List<CockpitItem> hotspots;
  final List<CockpitItem> awaitingReview;
  final List<CockpitItem> reviewOverdue;
  final List<CockpitItem> recent;
}


/// A record's place on the map: whether its type may have one, its approved location (with where it came
/// from), and what the field observed (services/spatial on the server).
class AssetLocation {
  const AssetLocation(
      {required this.locatable,
      this.layer,
      this.hidden = false,
      this.maySet = false,
      this.current,
      this.observations = const [],
      this.route,
      this.outline});

  final bool locatable;
  final String? layer;
  final bool hidden; // its type restricts the location from this person
  final bool maySet; // this person may set it directly, rather than send what they see for review
  final PlacedPoint? current;
  final List<LocationObservationItem> observations;
  /// Its route (a cable, a pipe, a beamline) and its outline (a building, hall, room or zone), if it has them.
  final PlaceShape? route;
  final PlaceShape? outline;
}

/// A record's shape on the map, from its GeoJSON: a position (one point), a route (one or more lines) or an
/// outline (one or more areas, each its outer ring and its holes). Heights, length and area as the server says.
class PlaceShape {
  const PlaceShape(
      {required this.role,
      this.points = const [],
      this.lines = const [],
      this.areas = const [],
      this.base,
      this.top,
      this.length,
      this.area});

  final String role; // position | route | outline
  final List<LatLng> points;
  final List<List<LatLng>> lines;
  final List<List<List<LatLng>>> areas; // each: its outer ring, then its holes
  final double? base, top; // metres: with both, an outline is a volume
  final double? length; // metres, a route's
  final double? area; // square metres, an outline's

  /// Every position, to fit a map to it.
  List<LatLng> get all => [...points, ...lines.expand((l) => l), ...areas.expand((a) => a.expand((r) => r))];

  static LatLng _ll(Object? p) {
    final c = p as List;
    return LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble());
  }

  static PlaceShape? fromGeoJson(String role, Object? geometry,
      {double? base, double? top, double? length, double? area}) {
    if (geometry is! Map) return null;
    final c = geometry['coordinates'];
    List<LatLng> line(Object? l) => [for (final p in l as List) _ll(p)];
    List<List<LatLng>> poly(Object? rings) => [for (final r in rings as List) line(r)];
    try {
      return switch (geometry['type']) {
        'Point' => PlaceShape(role: role, points: [_ll(c)]),
        'LineString' => PlaceShape(role: role, lines: [line(c)], length: length),
        'MultiLineString' => PlaceShape(role: role, lines: [for (final l in c as List) line(l)], length: length),
        'Polygon' => PlaceShape(role: role, areas: [poly(c)], base: base, top: top, area: area),
        'MultiPolygon' =>
          PlaceShape(role: role, areas: [for (final p in c as List) poly(p)], base: base, top: top, area: area),
        _ => null,
      };
    } on Object {
      return null; // a geometry this app cannot draw is left off the map, not a crash
    }
  }
}

/// Where a record is inside: the place (a room, a hall) and the places that one is in, its floor, and its
/// point on a plan (pixels of that plan).
class IndoorInfo {
  const IndoorInfo(
      {this.placeUid,
      this.placeName,
      this.levelName,
      this.plan,
      this.x,
      this.y,
      this.chain = const [],
      this.chainUids = const [],
      this.contents = 0});

  final String? placeUid;
  final String? placeName;
  final String? levelName;
  final PlanRef? plan;
  final double? x, y;
  final List<String> chain; // the places it is in, nearest first (its room, the hall, the building)
  final List<String> chainUids;
  final int contents; // for a place: how many records are placed in it

  bool get placed => placeUid != null || plan != null;
}

class PlanRef {
  const PlanRef({required this.uid, required this.name, required this.width, required this.height});

  final String uid;
  final String name;
  final double width, height;
}

/// A floor plan: its picture's size and kind, what it is a plan of, and the records placed on it.
class PlanInfo {
  const PlanInfo(
      {required this.ref,
      required this.mime,
      this.placeUid,
      this.placeName,
      this.levelName,
      this.onMap = false,
      this.northDeg,
      this.centreLat,
      this.centreLon,
      this.placed = const [],
      this.rackOf = const {}});

  final PlanRef ref;
  final String mime; // image/png, image/jpeg or image/svg+xml
  final String? placeUid;
  final String? placeName;
  final String? levelName;
  final bool onMap; // placed on the map: a point on it gives a position too
  final double? northDeg; // where true north points on the picture, clockwise from its top (placed on the map)
  final double? centreLat, centreLon; // its centre on the map: where the compass's declination is taken
  /// What stands on it: placed on it, and — when it is placed on the map — what is placed on the plans of the
  /// rooms it holds (or, for a room's plan, on the building's plan in that room), where it is.
  final List<PlanPin> placed;

  /// The rack each unit shown is in: a unit is found at its rack.
  final Map<String, String> rackOf;
}

/// A record on a plan, at its point of the plan.
class PlanPin {
  const PlanPin({required this.uid, required this.name, required this.x, required this.y, this.type = '',
      this.key, this.onPlan, this.rack = false});

  final String uid;
  final String name;
  final String? key;
  final String type;
  final double x, y;
  /// Placed on the plan of a room it holds (named here), shown where it is.
  final String? onPlan;
  final bool rack;
}

/// A record on the map: what it is and its shape there.
class MapFeatureItem {
  const MapFeatureItem({required this.target, required this.shape, this.layer, this.status});

  final LinkTarget target;
  final PlaceShape shape;
  final String? layer;
  final String? status;
}

class PlacedPoint {
  const PlacedPoint(
      {required this.latitude, required this.longitude, this.accuracy, this.source, this.at, this.reviewer});

  final double latitude;
  final double longitude;
  final double? accuracy;
  final String? source;
  final DateTime? at;
  final String? reviewer;
}

class LocationObservationItem {
  const LocationObservationItem(
      {required this.id, required this.status, required this.latitude, required this.longitude, this.accuracy,
      this.distance, this.observedBy, this.at, this.record, this.approved});

  final int id;
  final String status; // consistent | pending | accepted | rejected
  final double latitude;
  final double longitude;
  final double? accuracy;
  final double? distance; // metres from the approved location
  final String? observedBy;
  final DateTime? at;
  final LinkTarget? record; // in the review queue: what it is about
  final PlacedPoint? approved;
}

/// A record near a point, with how far it is.
class NearbyHit {
  const NearbyHit({required this.target, required this.distance, this.layer});

  final LinkTarget target;
  final double distance;
  final String? layer;
}

/// A Product Model has one vendor: the Vendor record it points at. The type's text `vendor` is that record's name,
/// kept by the server for search and imports (services/model_vendor.py), so a form offers only the reference, called
/// Vendor. A page shows the reference, or the text of an older record not linked yet — as the web does.
List<AttributeDef> oneVendorField(List<AttributeDef> defs, Map<String, Object?> values, {required bool form}) {
  if (!defs.any((d) => d.key == 'vendor') || !defs.any((d) => d.key == 'vendor_ref')) return defs;
  final text = values['vendor']?.toString() ?? '';
  final linked = values['vendor_ref'] != null && values['vendor_ref'] != '';
  final showText = !form && !linked && text.isNotEmpty;
  return [
    for (final d in defs)
      if (d.key != (showText ? 'vendor_ref' : 'vendor'))
        d.key != 'vendor_ref'
            ? d
            : d.withLabel('Vendor',
                note: form && !linked && text.isNotEmpty ? '"$text" is not linked to a vendor record yet: choose it, or add it.' : null),
  ];
}
